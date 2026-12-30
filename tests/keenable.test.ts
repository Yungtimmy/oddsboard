import { readFile } from "node:fs/promises";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  alreadyListed,
  canonicalListingUrl,
  conservativeDiscoveredListing,
  conservativeRewardUsd,
  discoverCandidates,
  publishableDiscovery,
  screenCandidate,
} from "../src/lib/discover";
import { KeenableBudget, keenableFetch, keenableSearch } from "../src/lib/keenable";
import { stripCredentials } from "../src/lib/raw-log";
import { runProductionRefresh } from "../src/lib/refresh-batch";
import type { Listing, Snapshot } from "../src/lib/types";
import { listing } from "./helpers";

interface SearchSample {
  response: { results: { title: string; url: string; snippet: string }[]; usage?: { paid?: boolean } };
}

interface FetchSample {
  response: {
    results: {
      url: string;
      content?: string;
      structured?: Record<string, unknown> | null;
      status?: string;
    }[];
  };
}

async function sample<T>(name: string): Promise<T> {
  return JSON.parse(await readFile(path.join(process.cwd(), "tests/fixtures/keenable", name), "utf8")) as T;
}

const now = new Date("2026-12-29T22:00:00.000Z");

describe("Keenable samples", () => {
  it("canonicalizes Devpost rules, tracking parameters, and DoraHacks subpages", async () => {
    const devpost = await sample<SearchSample>("search-hackathons-devpost.json");
    const frost = devpost.response.results.find((item) => item.title === "FrostByte");
    const innovart = devpost.response.results.find((item) => item.title.startsWith("InnovArt"));
    const playzy = devpost.response.results.find((item) => item.title.startsWith("Playzy"));
    expect(canonicalListingUrl(frost!.url)).toBe("https://frost-byte.devpost.com");
    expect(canonicalListingUrl(innovart!.url)).toBe("https://innovart2027.devpost.com");
    expect(canonicalListingUrl(playzy!.url)).toBe("https://playzy-games-hackathon.devpost.com");

    const dora = await sample<SearchSample>("search-hackathons-dorahacks.json");
    const satnav = dora.response.results.find((item) => item.url.includes("/satnav/"));
    expect(canonicalListingUrl(satnav!.url)).toBe("https://dorahacks.io/hackathon/satnav/detail");
  });

  it("dedupes search hits that are already listed", async () => {
    const devpost = await sample<SearchSample>("search-hackathons-devpost.json");
    const twilio = devpost.response.results.find((item) => item.title.startsWith("Twilio"))!;
    const existing = [
      listing({
        name: "Twilio Voice AI Hackathon",
        url: "https://twilio.devpost.com/",
      }),
    ];
    expect(alreadyListed(twilio.url, twilio.title, existing)).toBe(true);
  });

  it("rejects restricted, expired, and student-only sample pages and keeps unconfirmed pages pending", async () => {
    const fetched = await sample<FetchSample>("fetch-candidate-prescreen.json");
    const byUrl = new Map(fetched.response.results.map((item) => [item.url, item]));

    const hackout = byUrl.get("https://hackout-branchout.devpost.com/rules")!;
    expect(
      screenCandidate({
        category: "hackathon",
        text: hackout.content ?? "",
        structured: hackout.structured,
        now,
      }).status,
    ).toBe("rejected");

    const frost = byUrl.get("https://frost-byte.devpost.com/rules")!;
    expect(
      screenCandidate({
        category: "hackathon",
        text: frost.content ?? "",
        structured: frost.structured,
        now,
      }),
    ).toMatchObject({ status: "rejected", reason: "not-globally-open" });

    const innovation = byUrl.get("https://innovation-ai.devpost.com/rules")!;
    expect(
      screenCandidate({
        category: "hackathon",
        text: innovation.content ?? "",
        structured: innovation.structured,
        now,
      }).status,
    ).toBe("pending");

    const scribble = byUrl.get("https://scribble.network/bounties/bob-20-bank-of-bitcoin")!;
    expect(
      screenCandidate({
        category: "bounty",
        text: scribble.content ?? "",
        structured: scribble.structured,
        now,
      }),
    ).toMatchObject({ status: "rejected", reason: "expired" });

    const geekflare = byUrl.get("https://geekflare.com/ambassadors/")!;
    expect(
      screenCandidate({
        category: "ambassador",
        text: geekflare.content ?? "",
        structured: geekflare.structured,
        now,
      }).status,
    ).toBe("ready");

    const mistral = byUrl.get("https://docs.mistral.ai/resources/ambassadors")!;
    expect(
      screenCandidate({
        category: "ambassador",
        text: mistral.content ?? "",
        structured: mistral.structured,
        now,
      }).status,
    ).toBe("pending");

    const enter = byUrl.get("https://enter.converge.ai/ambassador")!;
    expect(
      screenCandidate({
        category: "ambassador",
        text: enter.content ?? "",
        structured: enter.structured,
        now,
      }).status,
    ).toBe("pending");
  });

  it("does not trust a prize-shaped Keenable name or an unsupported cash total", async () => {
    const fetched = await sample<FetchSample>("fetch-candidate-prescreen.json");
    const solrouter = fetched.response.results.find((item) => item.url.includes("solrouter"))!;
    expect(solrouter.structured?.name).toBe("500USDC Total Prizes");
    expect(conservativeRewardUsd("50,000 credits", "50,000 credits every month")).toBeNull();
    expect(conservativeRewardUsd("$1,500 USDT", "Prize pool 1,500 USD paid in USDT")).toBe(1500);
    expect(conservativeRewardUsd("$98,382", "Devpost API prize")).toBeNull();

    const doubtful = conservativeDiscoveredListing(
      listing({
        rewardText: "$98,382",
        rewardUsd: 98382,
        rewardNote: null,
      }),
      "FrostByte prizes are $500 cash and $500 credits",
    );
    expect(doubtful.rewardUsd).toBeNull();
  });

  it("matches fetch results by submitted order, including a redirected ambassador URL", async () => {
    const fetched = await sample<FetchSample>("fetch-candidate-prescreen.json");
    const submitted = [
      "https://hackout-branchout.devpost.com/rules",
      "https://frost-byte.devpost.com/rules",
      "https://innovation-ai.devpost.com/rules",
      "https://superteam.fun/earn/listing/solrouter-ship-with-encrypted-ai",
      "https://scribble.network/bounties/bob-20-bank-of-bitcoin",
      "https://geekflare.com/ambassadors",
      "https://docs.mistral.ai/community",
      "https://enter.converge.ai/ambassador",
    ];
    expect(fetched.response.results).toHaveLength(submitted.length);
    expect(fetched.response.results[6].url).toBe("https://docs.mistral.ai/resources/ambassadors");
    expect(canonicalListingUrl(fetched.response.results[6].url)).toBe("https://docs.mistral.ai/resources/ambassadors");
  });

  it("stops Keenable when a sample response reports paid usage", async () => {
    const search = await sample<SearchSample>("search-hackathons-devpost.json");
    const budget = new KeenableBudget(12, 30);
    const fetchImpl = (async () =>
      new Response(JSON.stringify({ ...search.response, usage: { credits: 1, paid: true } }), {
        status: 200,
      })) as typeof fetch;
    await keenableSearch("test-key", { query: "online hackathon" }, {
      fetchImpl,
      sessionId: "test",
      budget,
    });
    expect(budget.stopReason).toBe("paid-balance");
    expect(budget.canSearch()).toBe(false);
  });

  it("records search responses without the API key", async () => {
    const search = await sample<SearchSample>("search-hackathons-devpost.json");
    const events: unknown[] = [];
    const budget = new KeenableBudget();
    const fetchImpl = (async (_input: RequestInfo | URL, init?: RequestInit) => {
      expect(String(init?.headers && (init.headers as Record<string, string>)["X-API-Key"])).toBe("secret-key");
      return new Response(JSON.stringify(search.response), { status: 200 });
    }) as typeof fetch;
    const results = await keenableSearch("secret-key", { query: "online hackathon January 2027" }, {
      fetchImpl,
      sessionId: "test",
      budget,
      recorder: (event) => events.push(stripCredentials(event)),
    });
    expect(results[0]?.url).toContain("devpost.com");
    expect(JSON.stringify(events)).not.toContain("secret-key");
  });
});

describe("discovery and refresh fallback", () => {
  it("continues a normal refresh when the Keenable key is missing", async () => {
    const previous: Snapshot = {
      version: 1,
      curationVersion: 2,
      kind: "seed",
      generatedAt: now.toISOString(),
      lastCheckedAt: null,
      countsObservedAt: null,
      notice: "seed",
      listings: [listing({ url: "https://dorahacks.io/hackathon/example" })],
    };
    const calls: string[] = [];
    const fetchImpl = (async (input: RequestInfo | URL) => {
      const url = String(input);
      calls.push(url);
      if (url.endsWith("/batch/scrape")) {
        return new Response(JSON.stringify({ success: true, id: "batch-1" }), { status: 200 });
      }
      if (url.includes("/batch/scrape/")) {
        return new Response(
          JSON.stringify({
            status: "completed",
            creditsUsed: 5,
            data: [
              {
                json: {
                  name: "Example",
                  prize_text: "$1,000 cash",
                  prize_evidence: "$1,000 cash",
                  cash_usd_total: 1000,
                  entrant_count: null,
                  deadline_iso: "2027-01-10T00:00:00.000Z",
                  deadline_timezone: "UTC",
                  deadline_evidence: "Deadline 10 January 2027 00:00 UTC",
                  deadline_rolling: false,
                  format: "remote",
                  region: "worldwide",
                },
                metadata: { sourceURL: "https://dorahacks.io/hackathon/example", statusCode: 200 },
              },
            ],
          }),
          { status: 200 },
        );
      }
      throw new Error(`unexpected ${url}`);
    }) as typeof fetch;

    const result = await runProductionRefresh({
      previous,
      apiKey: "firecrawl",
      fetchImpl,
      enrichPublicCounts: false,
      now,
      discover: true,
      keenableKey: "",
    });
    expect(calls.some((url) => url.includes("keenable"))).toBe(false);
    expect(result.keptPrevious).toBe(false);
    expect(result.snapshot.listings).toHaveLength(1);
  });

  it("keeps refreshing existing listings when Keenable fails", async () => {
    const previous: Snapshot = {
      version: 1,
      curationVersion: 2,
      kind: "seed",
      generatedAt: now.toISOString(),
      lastCheckedAt: null,
      countsObservedAt: null,
      notice: "seed",
      listings: [listing({ url: "https://dorahacks.io/hackathon/example" })],
    };
    const fetchImpl = (async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes("keenable.ai") || url.includes("superteam.fun") || url.includes("devpost.com/api")) {
        throw new Error("keenable down");
      }
      if (url.endsWith("/batch/scrape")) {
        return new Response(JSON.stringify({ success: true, id: "batch-1" }), { status: 200 });
      }
      if (url.includes("/batch/scrape/")) {
        return new Response(
          JSON.stringify({
            status: "completed",
            creditsUsed: 5,
            data: [
              {
                json: {
                  name: "Example",
                  prize_text: "$1,000 cash",
                  prize_evidence: "$1,000 cash",
                  cash_usd_total: 1000,
                  entrant_count: null,
                  deadline_iso: "2027-01-10T00:00:00.000Z",
                  deadline_timezone: "UTC",
                  deadline_evidence: "Deadline 10 January 2027 00:00 UTC",
                  deadline_rolling: false,
                },
                metadata: { sourceURL: "https://dorahacks.io/hackathon/example", statusCode: 200 },
              },
            ],
          }),
          { status: 200 },
        );
      }
      throw new Error(`unexpected ${url}`);
    }) as typeof fetch;

    const result = await runProductionRefresh({
      previous,
      apiKey: "firecrawl",
      keenableKey: "keen",
      fetchImpl,
      enrichPublicCounts: false,
      discoveryTimeBudgetMs: 5_000,
      now,
    });
    expect(result.keptPrevious).toBe(false);
    expect(result.snapshot.listings[0]?.checkedByFirecrawl).toBe(true);
  });

  it("publishes a discovered listing only after validation", () => {
    const open: Listing = listing({
      name: "Bytex Open-Source Trading Engine Hackathon",
      url: "https://dorahacks.io/hackathon/bytex-trading-engine/detail",
      format: "remote",
      region: "worldwide",
      eligibility: "Anyone with a GitHub account they actually use",
      deadline: "2027-01-06T23:59:00.000Z",
      rewardText: "1,500 USDT",
      rewardUsd: 1500,
    });
    expect(
      publishableDiscovery(
        open,
        "Virtual. Entry is free. Anyone with a GitHub account they actually use. Prize pool 1,500 USD.",
        now,
      ),
    ).toBe(true);

    const student = listing({
      name: "FrostByte",
      format: "remote",
      eligibility: "Open to students in grades 6-12 from anywhere in the world",
      deadline: "2027-01-17T07:45:00.000Z",
    });
    expect(publishableDiscovery(student, "Entry is free. Fully online.", now)).toBe(false);
  });

  it("does not call the public Keenable endpoints", async () => {
    const budget = new KeenableBudget();
    const urls: string[] = [];
    const fetchImpl = (async (input: RequestInfo | URL) => {
      urls.push(String(input));
      return new Response(JSON.stringify({ results: [] }), { status: 200 });
    }) as typeof fetch;
    await keenableFetch("key", ["https://example.com/hack"], { fetchImpl, sessionId: "test", budget });
    expect(urls).toEqual(["https://api.keenable.ai/v1/fetch"]);
  });

  it("leaves discovery unused when search finds only existing listings", async () => {
    const search = await sample<SearchSample>("search-hackathons-dorahacks.json");
    const existing = search.response.results
      .map((item) => canonicalListingUrl(item.url))
      .filter((url): url is string => Boolean(url))
      .map((url, index) => listing({ id: `h${index}`, name: `Listed ${index}`, url }));
    const fetchImpl = (async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes("/v1/search")) {
        return new Response(JSON.stringify(search.response), { status: 200 });
      }
      if (url.includes("superteam.fun") || url.includes("devpost.com/api")) {
        return new Response(JSON.stringify(url.includes("devpost") ? { hackathons: [] } : []), { status: 200 });
      }
      return new Response(JSON.stringify({ results: [] }), { status: 200 });
    }) as typeof fetch;
    const found = await discoverCandidates({
      listings: existing,
      rejectedUrls: new Set(),
      now,
      apiKey: "key",
      fetchImpl,
      timeBudgetMs: 5_000,
    });
    expect(found.candidates.every((item) => !existing.some((listing) => listing.url === item.url))).toBe(true);
  });
});
