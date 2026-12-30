import { describe, expect, it } from "vitest";
import { authorizeCron } from "../src/lib/cron-auth";
import { maxPagesForCap, selectRefreshTargets } from "../src/lib/budget";
import { runRefresh } from "../src/lib/refresh";
import { runProductionRefresh } from "../src/lib/refresh-batch";
import type { FirecrawlClient } from "../src/lib/firecrawl";
import type { Snapshot } from "../src/lib/types";
import { listing } from "./helpers";

function snapshot(listings: ReturnType<typeof listing>[]): Snapshot {
  return {
    version: 1,
    curationVersion: 2,
    kind: "seed",
    generatedAt: "2026-12-29T00:00:00.000Z",
    lastCheckedAt: null,
    countsObservedAt: null,
    notice: "seed",
    listings,
  };
}

describe("refresh budget and skips", () => {
  it("caps pages by credit budget", () => {
    expect(maxPagesForCap(150)).toBe(30);
  });

  it("skips x.com, provider-billed hosts, and PDFs", () => {
    const { targets, skipped } = selectRefreshTargets(
      [
        listing({ id: "x", url: "https://x.com/example/status/1" }),
        listing({ id: "pdf", url: "https://example.com/rules.pdf" }),
        listing({ id: "ok", url: "https://dorahacks.io/hackathon/example" }),
      ],
      150,
    );
    expect(targets.map((item) => item.listing.id)).toEqual(["ok"]);
    expect(skipped.map((item) => item.reason).sort()).toEqual(["pdf", "provider-billed-or-skipped-host"]);
  });

  it("gives each category a quota and prefers unchecked listings", () => {
    const listings = [
      ...Array.from({ length: 12 }, (_, i) =>
        listing({
          id: `h${i}`,
          category: "hackathon",
          name: `Hack ${i}`,
          url: `https://example.com/h${i}`,
          checkedAt: i < 2 ? "2026-12-01T00:00:00.000Z" : null,
        }),
      ),
      ...Array.from({ length: 12 }, (_, i) =>
        listing({
          id: `b${i}`,
          category: "bounty",
          name: `Bounty ${i}`,
          url: `https://example.com/b${i}`,
        }),
      ),
      ...Array.from({ length: 12 }, (_, i) =>
        listing({
          id: `a${i}`,
          category: "ambassador",
          name: `Amb ${i}`,
          url: `https://example.com/a${i}`,
        }),
      ),
    ];
    const { targets } = selectRefreshTargets(listings, 150);
    const counts = { hackathon: 0, bounty: 0, ambassador: 0 };
    for (const target of targets) counts[target.listing.category] += 1;
    expect(targets).toHaveLength(30);
    expect(counts.hackathon).toBeGreaterThanOrEqual(10);
    expect(counts.bounty).toBeGreaterThanOrEqual(10);
    expect(counts.ambassador).toBeGreaterThanOrEqual(10);
    expect(targets.filter((item) => item.listing.category === "hackathon").every((item) => item.listing.checkedAt == null)).toBe(
      true,
    );
  });
});

describe("refresh", () => {
  it("keeps the last good snapshot when every scrape fails", async () => {
    const previous = snapshot([listing({})]);
    const client: FirecrawlClient = {
      async scrapeJson() {
        throw new Error("network");
      },
    };
    const result = await runRefresh({
      previous,
      apiKey: "test",
      client,
      enrichPublicCounts: false,
      now: new Date("2026-12-29T00:00:00.000Z"),
    });
    expect(result.keptPrevious).toBe(true);
    expect(result.snapshot.listings[0].checkedByFirecrawl).toBe(false);
  });

  it("applies mocked Firecrawl JSON and does not invent a missing count", async () => {
    const previous = snapshot([listing({})]);
    const client: FirecrawlClient = {
      async scrapeJson() {
        return {
          json: {
            name: "Example",
            organizer: "Org",
            prize_text: "$2,000 cash",
            prize_evidence: "$2,000 cash",
            cash_usd_total: 2000,
            entrant_count: null,
            entrant_count_label: null,
            deadline_iso: "2027-01-10T00:00:00.000Z",
            deadline_timezone: "UTC",
            deadline_evidence: "Deadline 10 January 2027 00:00 UTC",
            deadline_rolling: false,
            format: null,
            region: null,
          },
          metadata: { statusCode: 200 },
        };
      },
    };
    const result = await runRefresh({
      previous,
      apiKey: "test",
      client,
      enrichPublicCounts: false,
      now: new Date("2026-12-29T00:00:00.000Z"),
    });
    expect(result.keptPrevious).toBe(false);
    expect(result.snapshot.kind).toBe("firecrawl");
    expect(result.snapshot.listings[0].rewardUsd).toBe(1000);
    expect(result.snapshot.listings[0].rewardText).toBe("$1,000");
    expect(result.snapshot.listings[0].count).toBeNull();
    expect(result.creditsUsed).toBe(10);
  });

  it("does not mark an empty extraction as checked", async () => {
    const previous = snapshot([listing({ name: "Calen Campus Ambassador Programme" })]);
    const client: FirecrawlClient = {
      async scrapeJson() {
        return {
          json: {
            name: null,
            organizer: null,
            prize_text: null,
            cash_usd_total: null,
            entrant_count: null,
            deadline_iso: null,
            deadline_rolling: null,
          },
          metadata: { statusCode: 200 },
        };
      },
    };
    const result = await runRefresh({
      previous,
      apiKey: "test",
      client,
      enrichPublicCounts: false,
      now: new Date("2026-12-29T00:00:00.000Z"),
    });
    expect(result.keptPrevious).toBe(true);
    expect(result.snapshot.listings[0].checkedByFirecrawl).toBe(false);
    expect(result.failed).toBe(1);
  });

  it("keeps reserved credits when a submitted batch throws", async () => {
    const fetchImpl = (async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.endsWith("/batch/scrape")) {
        return new Response(JSON.stringify({ success: true, id: "batch-1" }), { status: 200 });
      }
      throw new Error("batch status failed");
    }) as typeof fetch;
    const result = await runProductionRefresh({
      previous: snapshot([listing({ url: "https://dorahacks.io/hackathon/example" })]),
      apiKey: "test",
      fetchImpl,
      enrichPublicCounts: false,
      creditCap: 150,
      now: new Date("2026-12-29T00:00:00.000Z"),
    });
    expect(result.creditsUsed).toBe(5);
    expect(result.failed).toBe(1);
  });
});

describe("cron auth", () => {
  it("rejects when CRON_SECRET is unset", () => {
    const request = new Request("https://example.com/api/cron/refresh", {
      headers: { authorization: "Bearer anything" },
    });
    expect(authorizeCron(request, "")).toBe(false);
    expect(authorizeCron(request, undefined)).toBe(false);
  });

  it("accepts only the matching bearer token", () => {
    const request = new Request("https://example.com/api/cron/refresh", {
      headers: { authorization: "Bearer secret-value" },
    });
    expect(authorizeCron(request, "secret-value")).toBe(true);
    expect(authorizeCron(request, "other")).toBe(false);
  });
});
