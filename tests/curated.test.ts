import { describe, expect, it } from "vitest";
import { applyExtraction, displayedRewardAgrees } from "../src/lib/normalize";
import { applyPublicSource } from "../src/lib/public-counts";
import { listing } from "./helpers";

describe("curated fields survive extraction", () => {
  it("does not let Firecrawl replace curated prize, deadline, name, or prize type", () => {
    const reviews: Parameters<typeof applyExtraction>[3] = [];
    const next = applyExtraction(
      listing({
        category: "bounty",
        name: "Flick AI Film Festival 2027",
        rewardText: "$27,500 cash: Best Film $10,000",
        rewardUsd: 27500,
        sharedPool: false,
        deadline: "2027-01-16T07:59:00.000Z",
        bountyType: "AI",
      }),
      {
        name: "Flick AI Film Festival",
        reward_text: "Best Film: $10,000 cash",
        reward_evidence: "Best Film: $10,000 cash",
        cash_usd_total: 10000,
        shared_pool: true,
        bounty_type: "Video",
        deadline_iso: "2027-01-15T23:59:00-08:00",
        deadline_timezone: "PT",
        deadline_evidence: "Submission deadline: January 15, 2027, 11:59 PM PT",
        deadline_rolling: false,
      },
      "2026-12-29T22:28:20.931Z",
      reviews,
    );
    expect(next.name).toBe("Flick AI Film Festival 2027");
    expect(next.rewardUsd).toBe(27500);
    expect(next.rewardText).toContain("$27,500");
    expect(next.sharedPool).toBe(false);
    expect(next.deadline).toBe("2027-01-16T07:59:00.000Z");
    expect(next.bountyType).toBe("AI");
    expect(displayedRewardAgrees(next)).toBe(true);
    expect(reviews?.some((item) => item.field === "rewardUsd" && item.applied === false)).toBe(true);
  });

  it("fills a missing prize only when extraction includes evidence", () => {
    const filled = applyExtraction(
      listing({ rewardText: "Not stated", rewardUsd: null, rewardNote: null }),
      {
        prize_text: "$4,000 cash",
        prize_evidence: "Prize pool: $4,000 cash",
        cash_usd_total: 4000,
      },
    );
    expect(filled.rewardUsd).toBe(4000);
    expect(filled.rewardText).toBe("$4,000 cash");

    const missingEvidence = applyExtraction(
      listing({ rewardText: "Not stated", rewardUsd: null }),
      { cash_usd_total: 4000 },
    );
    expect(missingEvidence.rewardUsd).toBeNull();
  });

  it("keeps a curated prize when the public API reports a different amount", () => {
    const reviews: Parameters<typeof applyPublicSource>[3] = [];
    const next = applyPublicSource(
      listing({ rewardUsd: 10000, rewardText: "$10,000 cash + credits" }),
      { rewardUsd: 12000, count: 10, countLabel: "registrations", countSource: "public-api" },
      "2026-12-29T22:40:00.000Z",
      reviews,
    );
    expect(next.rewardUsd).toBe(10000);
    expect(next.count).toBe(10);
    expect(reviews?.some((item) => item.field === "rewardUsd" && item.source === "public-api")).toBe(true);
  });
});
