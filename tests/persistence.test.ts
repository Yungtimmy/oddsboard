import { describe, expect, it } from "vitest";
import { applyCuratedOverrides, applyCuratedPatches, DROP_LISTING_IDS } from "../src/lib/curated-overrides";
import { applyEnrichment } from "../src/lib/enrich";
import { applyExtraction } from "../src/lib/normalize";
import { chooseSnapshot, prepareSnapshot } from "../src/lib/store";
import type { Snapshot } from "../src/lib/types";
import { listing } from "./helpers";

function snapshot(partial: Partial<Snapshot> & { listings: Snapshot["listings"] }): Snapshot {
  return {
    version: 1,
    curationVersion: partial.curationVersion ?? 0,
    kind: "firecrawl",
    generatedAt: "2026-12-30T00:00:00.000Z",
    lastCheckedAt: null,
    countsObservedAt: null,
    notice: "",
    listings: partial.listings,
  };
}

describe("published curation", () => {
  it("serves a newer curated deploy over an older Blob snapshot", () => {
    const committed = snapshot({ curationVersion: 2, listings: [listing({ id: "committed" })] });
    const blob = snapshot({ curationVersion: 1, listings: [listing({ id: "blob" })] });
    expect(chooseSnapshot(committed, blob).listings[0]?.id).toBe("committed");
  });

  it("keeps newer weekly Blob data when the curation version is current", () => {
    const committed = snapshot({ curationVersion: 2, listings: [listing({ id: "committed" })] });
    const blob = snapshot({ curationVersion: 2, listings: [listing({ id: "blob" })] });
    expect(chooseSnapshot(committed, blob).listings[0]?.id).toBe("blob");
  });

  it("drops removed listings and reapplies curated pay text when reading a snapshot", () => {
    const prepared = prepareSnapshot(
      snapshot({
        listings: [
          listing({ id: DROP_LISTING_IDS[0], name: "AI in Action" }),
          listing({
            id: "ambassador:https://www.firecrawl.dev/ambassadors",
            category: "ambassador",
            name: "Firecrawl Ambassadors",
            url: "https://www.firecrawl.dev/ambassadors",
            rewardText: "$150–$1,500 per approved post",
            paySummary: "old",
          }),
        ],
      }),
    );
    expect(prepared.listings.some((item) => item.id === DROP_LISTING_IDS[0])).toBe(false);
    const firecrawl = prepared.listings.find((item) => item.name === "Firecrawl Ambassadors");
    expect(firecrawl?.rewardText).toContain("500K–1M credits/year");
    expect(firecrawl?.paySummary).toContain("500K–1M credits/year");
    expect(firecrawl?.rewardText).not.toContain("per approved post");
  });

  it("does not attach a receipt found only on another listing's page", () => {
    const current = listing({
      id: "hackathon:https://cognizant-agenticweb.devpost.com/",
      url: "https://cognizant-agenticweb.devpost.com/",
      receipts: [],
    });
    const result = applyCuratedOverrides(
      [current],
      [{ url: "https://machineage.devpost.com/", text: "**$10,000** in cash" }],
    );
    expect(result.listings[0]?.receipts.some((item) => item.sourceUrl.includes("machineage.devpost.com"))).toBe(false);
  });

  it("does not refill a locked cash total or a locked unknown eligibility", () => {
    const locked = listing({
      rewardText: "$50,000 prize; other places are Higgsfield credits.",
      rewardUsd: null,
      eligibility: null,
      eligibilityScope: "unknown",
      curatedLocks: ["rewardUsd", "rewardText", "eligibility", "eligibilityScope", "catches"],
      rejectedCatches: ["kyc"],
      catches: [],
    });
    const extracted = applyExtraction(locked, {
      prize_text: "$50,000 cash",
      prize_evidence: "Prize pool: $50,000 cash",
      cash_usd_total: 50000,
    });
    expect(extracted.rewardUsd).toBeNull();
    expect(extracted.rewardText).toContain("$50,000 prize");

    const enriched = applyEnrichment(
      extracted,
      {
        eligibility_scope: "worldwide",
        eligibility: "Open worldwide",
        eligibility_evidence: "Open worldwide",
        catches: [{ kind: "kyc", quote: "KYC required before payout" }],
      },
      [{ url: locked.url, text: "Open worldwide. KYC required before payout.", source: "firecrawl", sourceName: "Firecrawl" }],
    );
    expect(enriched.eligibilityScope).toBe("unknown");
    expect(enriched.catches).toEqual([]);
  });

  it("drops a refreshed receipt that belongs to a different listing", () => {
    const current = listing({
      url: "https://cognizant-agenticweb.devpost.com/",
      receipts: [
        {
          field: "prize",
          quote: "$10,000 in cash",
          sourceUrl: "https://machineage.devpost.com/",
          source: "firecrawl",
          sourceName: "Firecrawl",
        },
      ],
    });
    const next = applyEnrichment(current, { prize_evidence: "$10,000 in cash" }, [
      { url: "https://machineage.devpost.com/", text: "$10,000 in cash", source: "firecrawl", sourceName: "Firecrawl" },
    ]);
    expect(next.receipts.some((item) => item.sourceUrl.includes("machineage"))).toBe(false);
  });

  it("keeps the cleaned Frontier deadline quote after dropping the markdown quote", () => {
    const prepared = prepareSnapshot(
      snapshot({
        listings: [
          listing({
            id: "hackathon:https://luma.com/jdrcdows",
            name: "Frontier Security Hackathon 2027",
            url: "https://luma.com/jdrcdows",
            host: "luma.com",
            receipts: [
              {
                field: "deadline",
                quote: "Sun 17 Jan, 12:00:** submissions close",
                sourceUrl: "https://luma.com/jdrcdows",
                source: "firecrawl",
                sourceName: "Firecrawl",
              },
            ],
          }),
        ],
      }),
    );
    const frontier = prepared.listings[0];
    expect(frontier?.receipts.some((item) => item.quote.includes(":**"))).toBe(false);
    expect(frontier?.receipts.some((item) => item.field === "deadline" && item.quote === "Sun 17 Jan, 12:00: submissions close")).toBe(true);
  });

  it("keeps curated patches when replaying listings", () => {
    const patched = applyCuratedPatches([
      listing({
        id: "bounty:https://higgsfield.ai/contests/arena-zero",
        url: "https://higgsfield.ai/contests/arena-zero",
        rewardUsd: 50000,
        rewardKinds: ["cash"],
        rewardText: "$50,000 cash Grand Prix",
      }),
    ]);
    expect(patched[0]?.rewardUsd).toBeNull();
    expect(patched[0]?.rewardText).toContain("$50,000 prize");
    expect(patched[0]?.rewardKinds).not.toContain("cash");
  });
});
