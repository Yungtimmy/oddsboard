import { describe, expect, it } from "vitest";
import { splitRanked, withOdds } from "../src/lib/rank";
import { listing } from "./helpers";

describe("ranking", () => {
  it("ranks by reward divided by count", () => {
    const { ranked } = splitRanked([
      listing({ id: "a", name: "A", rewardUsd: 1000, count: 10 }),
      listing({ id: "b", name: "B", rewardUsd: 900, count: 3 }),
    ]);
    expect(ranked.map((row) => row.name)).toEqual(["B", "A"]);
    expect(ranked[0].odds).toBe(300);
  });

  it("puts missing counts in the unranked group", () => {
    const row = withOdds(listing({ count: null }));
    expect(row.rankable).toBe(false);
    expect(row.unrankedReason).toMatch(/not published/i);
  });

  it("treats zero entrants as unranked rather than infinite odds", () => {
    const row = withOdds(listing({ count: 0 }));
    expect(row.rankable).toBe(false);
    expect(row.odds).toBeNull();
    expect(row.unrankedReason).toMatch(/zero entrants/i);
  });

  it("does not rank a reward that cannot be expressed in USD", () => {
    const row = withOdds(listing({ rewardUsd: null, count: 12 }));
    expect(row.rankable).toBe(false);
  });
});
