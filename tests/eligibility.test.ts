import { describe, expect, it } from "vitest";
import { cashOnly, receiptCredit, showsAdvertisedSplit } from "../src/lib/catches";
import { screenCandidate } from "../src/lib/discover";
import { canEnter, eligibilityLabel, hiddenCopy, splitByCountry } from "../src/lib/eligibility";
import { applyEnrichment } from "../src/lib/enrich";
import { expectedEnrichCredits, mergeEnrichmentDocs, usableDoc } from "../src/lib/enrich-run";
import { displayQuote, quoteAppearsIn } from "../src/lib/quotes";
import { isUsefulSecondaryUrl, rulesUrlFor } from "../src/lib/rules-link";
import { listing } from "./helpers";

describe("eligibility and receipts", () => {
  it("keeps unknown eligibility visible and never treats it as worldwide", () => {
    const unknown = listing({ eligibility: null, eligibilityScope: "unknown" });
    expect(canEnter(unknown, "NG")).toBe(true);
    expect(eligibilityLabel(unknown)).toBe("Eligibility not stated");
  });

  it("keeps an empty inclusion list visible and unknown", () => {
    const empty = listing({
      eligibilityScope: "include",
      includeCountries: [],
      includeRegions: [],
      eligibility: null,
    });
    expect(canEnter(empty, "NG")).toBe(true);
    expect(eligibilityLabel(empty)).toBe("Eligibility not stated");
  });

  it("hides listings a country cannot enter and counts them", () => {
    const open = listing({
      id: "open",
      eligibilityScope: "include",
      includeCountries: ["NG"],
      eligibility: "Nigeria",
    });
    const closed = listing({
      id: "closed",
      eligibilityScope: "include",
      includeCountries: ["UA"],
      eligibility: "Ukraine",
    });
    const excluded = listing({
      id: "brazil",
      eligibilityScope: "exclude",
      excludeCountries: ["BR", "RU", "CU", "IR", "KP"],
    });
    const split = splitByCountry([open, closed, excluded], "NG");
    expect(split.open.map((item) => item.id)).toEqual(["open", "brazil"]);
    expect(split.hidden.map((item) => item.id)).toEqual(["closed"]);
    expect(hiddenCopy(6, "NG")).toBe("6 hidden for Nigeria");
    expect(canEnter(excluded, "BR")).toBe(false);
  });

  it("matches a quote after markdown and whitespace are normalized", () => {
    const page = "NO PURCHASE   OR PAYMENT NECESSARY TO ENTER OR WIN.\n\n**Ages 18+ only**";
    expect(quoteAppearsIn("NO PURCHASE OR PAYMENT NECESSARY TO ENTER OR WIN.", page)).toBe(true);
    expect(quoteAppearsIn("Ages 18+ only", page)).toBe(true);
    expect(quoteAppearsIn("This sentence is not on the page", page)).toBe(false);
  });

  it("shows advertised totals only when they are larger than cash", () => {
    const split = listing({ rewardUsd: 2000, advertisedUsd: 50000, rewardKinds: ["cash", "credits"] });
    expect(showsAdvertisedSplit(split)).toBe(true);
    expect(cashOnly(split)).toBe(true);
    expect(cashOnly(listing({ rewardUsd: null, rewardKinds: ["credits"] }))).toBe(false);
  });

  it("marks no cost only when the listing says so", () => {
    expect(listing({ noCostToEnter: true }).noCostToEnter).toBe(true);
    expect(listing({ noCostToEnter: null }).noCostToEnter).toBeNull();
  });

  it("does not overwrite curated prize or known eligibility, and drops unverified quotes", () => {
    const current = listing({
      rewardUsd: 2000,
      rewardText: "$2,000 cash",
      eligibility: "Nigeria",
      eligibilityScope: "include",
      includeCountries: ["NG"],
      receipts: [],
    });
    const next = applyEnrichment(
      current,
      {
        cash_usd_total: 50000,
        eligibility_scope: "worldwide",
        eligibility: "Open worldwide",
        eligibility_evidence: "Open worldwide",
        prize_evidence: "The total prize pool is $50K.",
        no_cost_to_enter: true,
        no_cost_evidence: "Registration is free",
      },
      [{ url: current.url, text: "Registration is free. Nigeria only.", source: "firecrawl", sourceName: "Firecrawl" }],
    );
    expect(next.rewardUsd).toBe(2000);
    expect(next.eligibilityScope).toBe("include");
    expect(next.includeCountries).toEqual(["NG"]);
    expect(next.receipts.some((item) => item.quote === "Open worldwide")).toBe(false);
    expect(next.noCostToEnter).toBe(true);
    expect(next.receipts.some((item) => item.field === "no_cost")).toBe(true);
  });

  it("credits Firecrawl only for Firecrawl quotes", () => {
    expect(receiptCredit({ source: "firecrawl", sourceName: "Firecrawl" })).toBe("Read from the source by Firecrawl");
    expect(receiptCredit({ source: "public-api", sourceName: "Superteam Earn API" })).toBe("Read from the Superteam Earn API");
    expect(receiptCredit({ source: "public-page", sourceName: null })).toBe("Read from the source page");
  });

  it("keeps a remote candidate when the country restriction is known", () => {
    expect(
      screenCandidate({
        category: "bounty",
        text: "Free to enter. Fully online. This listing is only open for people in Ukraine. Submissions are open.",
        now: new Date("2026-12-30T00:00:00.000Z"),
      }).status,
    ).toBe("ready");
  });

  it("skips generic terms pages and same-page fragments", () => {
    expect(isUsefulSecondaryUrl("https://dorahacks.io/hackathon/visionpsy/detail", "https://dorahacks.io/legal/terms")).toBe(false);
    expect(isUsefulSecondaryUrl("https://www.piclumen.com/piclumen-happywan-creator-challenge/", "https://www.piclumen.com/piclumen-happywan-creator-challenge/#rules")).toBe(false);
    expect(rulesUrlFor("https://www.kaggle.com/competitions/physical-engineerings-last-exam", "[Rules](https://www.kaggle.com/competitions/physical-engineerings-last-exam/rules)")).toBe(
      "https://www.kaggle.com/competitions/physical-engineerings-last-exam/rules",
    );
    expect(usableDoc({ markdown: "short", metadata: { statusCode: 404 } })).toBe(false);
  });

  it("keeps primary extraction fields when a secondary page returns nulls", () => {
    const merged = mergeEnrichmentDocs(
      { json: { prize_evidence: "2,750 USDT in builder prizes.", eligibility_scope: "worldwide" } },
      { json: { prize_evidence: null, eligibility_scope: null, catches: [{ kind: "kyc", quote: "KYC required" }] } },
    );
    expect(merged.prize_evidence).toBe("2,750 USDT in builder prizes.");
    expect(merged.eligibility_scope).toBe("worldwide");
    expect(merged.catches).toEqual([{ kind: "kyc", quote: "KYC required" }]);
  });

  it("does not store a catch receipt when existing catches are kept", () => {
    const current = listing({
      catches: [{ kind: "kyc", label: "KYC" }],
      receipts: [],
    });
    const next = applyEnrichment(
      current,
      { catches: [{ kind: "entry_fee", quote: "We reserve the right to not select any projects for grants." }] },
      [{ url: current.url, text: "We reserve the right to not select any projects for grants.", source: "firecrawl", sourceName: "Firecrawl" }],
    );
    expect(next.catches).toEqual([{ kind: "kyc", label: "KYC" }]);
    expect(next.receipts.some((item) => item.field === "catch:entry_fee")).toBe(false);
  });

  it("strips a leading answer from a displayed quote", () => {
    expect(displayQuote("No. The program is global.")).toBe("The program is global.");
    expect(displayQuote("Submissions closeJan 12, 2027")).toBe("Submissions close Jan 12, 2027");
    expect(displayQuote("Every track winner: $500 in USDC + 1 year of the CoinStats API Business plan")).toBe(
      "Every track winner: $500 in USDC + 1 year of the CoinStats API Business plan",
    );
    expect(displayQuote("**2nd Prize:** **$20,000**")).toBe("2nd Prize: $20,000");
  });

  it("estimates full enrichment under 500 credits", async () => {
    const snapshot = JSON.parse(await (await import("node:fs/promises")).readFile("data/snapshot.json", "utf8")) as {
      listings: ReturnType<typeof listing>[];
    };
    expect(expectedEnrichCredits(snapshot.listings)).toBeLessThan(500);
  });
});
