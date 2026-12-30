import { readFile } from "node:fs/promises";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { extractionFailureReason } from "../src/lib/extract";
import { applyExtraction } from "../src/lib/normalize";
import { onlyMainContentFor } from "../src/lib/sources";
import { listing } from "./helpers";

interface FixtureDoc {
  json: Record<string, unknown>;
  metadata: { sourceURL: string; statusCode: number; cacheState?: string };
}

async function docs(): Promise<Map<string, FixtureDoc>> {
  const raw = JSON.parse(
    await readFile(path.join(process.cwd(), "tests/fixtures/firecrawl-problem-docs.json"), "utf8"),
  ) as FixtureDoc[];
  return new Map(raw.map((doc) => [doc.metadata.sourceURL, doc]));
}

describe("live Firecrawl regressions", () => {
  it("rejects empty Calen and Cyfrin extractions", async () => {
    const map = await docs();
    expect(extractionFailureReason(map.get("https://calen.finance/ambassadors/apply"))).toBe("empty-extraction");
    expect(extractionFailureReason(map.get("https://cyfrin.typeform.com/ambassadors"))).toBe("empty-extraction");
  });

  it("keeps ContextCon at the listed $10,000 cash total", async () => {
    const map = await docs();
    const doc = map.get("https://www.hackerearth.com/challenges/hackathon/contextcon-remember-everything/")!;
    const next = applyExtraction(
      listing({
        url: doc.metadata.sourceURL,
        rewardUsd: 10000,
        rewardText: "$10,000 cash",
        deadline: "2027-01-18T07:59:00.000Z",
      }),
      doc.json,
      "2026-12-29T22:09:24.834Z",
    );
    expect(next.rewardUsd).toBe(10000);
    expect(next.rewardUsd).toBeGreaterThan(0);
  });

  it("keeps CoinStats cash at 4 x $500 USDC", async () => {
    const map = await docs();
    const doc = map.get("https://coinstats.app/api/hackathon/")!;
    const next = applyExtraction(
      listing({
        url: doc.metadata.sourceURL,
        rewardUsd: 2000,
        rewardText: "$50K advertised; cash is $500 USDC per track winner (4 tracks)",
      }),
      doc.json,
    );
    expect(next.rewardUsd).toBe(2000);
  });

  it("does not treat Colosseum pre-seed funding as the prize", async () => {
    const map = await docs();
    const doc = map.get("https://www.colosseum.com/eternal")!;
    const next = applyExtraction(
      listing({
        url: doc.metadata.sourceURL,
        host: "Colosseum",
        rewardUsd: 25000,
        rewardText: "$25,000 USDC",
      }),
      doc.json,
    );
    expect(next.rewardUsd).toBe(25000);
    expect(next.host).toBe("Colosseum");
  });

  it("keeps the curated Cascade cash total when extraction reports a larger pool", async () => {
    const map = await docs();
    const doc = map.get("https://cascadestudio.ai/competition")!;
    const next = applyExtraction(
      listing({
        category: "bounty",
        url: doc.metadata.sourceURL,
        rewardUsd: 65000,
        rewardText: "$65,000 cash across four winners",
        sharedPool: false,
      }),
      doc.json,
    );
    expect(next.rewardUsd).toBe(65000);
    expect(next.rewardText).toBe("$65,000 cash across four winners");
  });

  it("rejects Chroma historical totals and last-season counts", async () => {
    const map = await docs();
    const doc = map.get("https://www.chromaawards.com/")!;
    const next = applyExtraction(
      listing({
        category: "bounty",
        url: doc.metadata.sourceURL,
        rewardUsd: 25750,
        rewardText: "Season 2 community awards $25,750",
        count: null,
      }),
      {
        ...doc.json,
        count_evidence: "Last season received 6500+ Submissions",
        reward_evidence: "$3M+ in Credits and $700K+ in Cash Given Away Across All Seasons",
      },
    );
    expect(next.rewardUsd).toBe(25750);
    expect(next.count).toBeNull();
  });

  it("does not treat TokenPocket as a shared pool", async () => {
    const map = await docs();
    const doc = map.get("https://superteam.fun/earn/listing/tokenpocket-holiday-creator-challenge")!;
    const next = applyExtraction(
      listing({
        category: "bounty",
        url: doc.metadata.sourceURL,
        host: "Superteam Earn",
        rewardUsd: 1000,
        rewardText: "1,000 USDC across 30 winners (1st 150, 2nd 100, 3rd 70, 4th–10th 40, 20 bonus × 20)",
        sharedPool: false,
        count: 952,
        countSource: "public-api",
        countLabel: "submissions",
      }),
      doc.json,
    );
    expect(next.sharedPool).toBe(false);
    expect(next.count).toBe(952);
    expect(next.host).toBe("Superteam Earn");
  });

  it("keeps verified VisionPsy, Bittensor, and MACHINE AGE deadlines", async () => {
    const map = await docs();
    const vision = applyExtraction(
      listing({
        url: "https://dorahacks.io/hackathon/visionpsy/detail",
        deadline: "2027-01-17T16:00:00.000Z",
      }),
      map.get("https://dorahacks.io/hackathon/visionpsy/detail")!.json,
    );
    expect(vision.deadline).toBe("2027-01-17T16:00:00.000Z");

    const bittensor = applyExtraction(
      listing({
        url: "https://www.hackquest.io/en/hackathons/2026-Bittensor-Global-Hackathon",
        deadline: "2027-01-19T15:59:00.000Z",
      }),
      map.get("https://www.hackquest.io/en/hackathons/2026-Bittensor-Global-Hackathon")!.json,
    );
    expect(bittensor.deadline).toBe("2027-01-19T15:59:00.000Z");

    const machine = applyExtraction(
      listing({
        url: "https://machineage.devpost.com/",
        host: "Devpost",
        deadline: "2027-03-31T23:59:00.000+01:00",
        count: 523,
        countSource: "public-api",
      }),
      map.get("https://machineage.devpost.com/")!.json,
    );
    expect(machine.deadline).toBe("2027-03-31T23:59:00.000+01:00");
    expect(machine.count).toBe(523);
    expect(machine.host).toBe("Devpost");
  });

  it("rejects Elysium's timezone-less deadline and keeps the verified count when extraction returns null", async () => {
    const map = await docs();
    const doc = map.get("https://taikai.network/en/kinetiq/hackathons/ElysiumPrecompilesHackathon/")!;
    expect(doc.json.deadline_iso).toBe("2027-02-04T23:59:00");
    expect(doc.json.entrant_count).toBeNull();
    const next = applyExtraction(
      listing({
        url: doc.metadata.sourceURL,
        host: "TAIKAI",
        count: 652,
        countSource: "public-page",
        deadline: "2027-02-05T04:59:00.000Z",
        rewardUsd: 100000,
        rewardText: "$100,000+ (cash & KNTQ)",
      }),
      doc.json,
    );
    expect(next.deadline).toBe("2027-02-05T04:59:00.000Z");
    expect(next.count).toBe(652);
    expect(next.rewardUsd).toBe(100000);
  });

  it("keeps ComputeSDK's apply page and Context.dev unpublished deadline", async () => {
    const map = await docs();
    const compute = applyExtraction(
      listing({
        category: "ambassador",
        url: "https://www.computesdk.com/ambassadors",
        applyUrl: "https://www.computesdk.com/ambassadors",
        ambassadorCategory: "DevTools / Infra",
        paySummary:
          "$100 sandbox credits to start; monthly top-ups by posts/views: $250/month as Builder, $500/month + co-marketing as Lead.",
        rewardText:
          "$100 sandbox credits to start; monthly top-ups by posts/views: $250/month as Builder, $500/month + co-marketing as Lead.",
        deadlineKind: "unpublished",
        deadline: null,
      }),
      map.get("https://www.computesdk.com/ambassadors")!.json,
    );
    expect(compute.applyUrl).toBe("https://www.computesdk.com/ambassadors");
    expect(compute.ambassadorCategory).toBe("DevTools / Infra");
    expect(compute.paySummary).toMatch(/\$250\/month/);
    expect(compute.deadlineKind).toBe("unpublished");

    const context = applyExtraction(
      listing({
        category: "ambassador",
        url: "https://www.context.dev/ambassadors",
        deadlineKind: "unpublished",
        deadline: null,
      }),
      map.get("https://www.context.dev/ambassadors")!.json,
    );
    expect(context.deadlineKind).toBe("unpublished");
  });

  it("scrapes count hosts with sidebars included", () => {
    expect(onlyMainContentFor("https://taikai.network/en/kinetiq/hackathons/ElysiumPrecompilesHackathon/")).toBe(
      false,
    );
    expect(onlyMainContentFor("https://www.context.dev/ambassadors")).toBe(true);
  });
});
