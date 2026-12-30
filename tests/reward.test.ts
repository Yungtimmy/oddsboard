import { describe, expect, it } from "vitest";
import { parseReward, resolveRewardUsd, shortReward } from "../src/lib/reward";

describe("parseReward", () => {
  it("treats cash dollars as USD", () => {
    expect(parseReward("$10,000 cash: Grand $4,000").rewardUsd).toBe(10000);
    expect(
      parseReward("$2,000 cash; cash is $500 USDC per track winner (4 tracks). $50K advertised includes a 1 yr Business API plan").rewardUsd,
    ).toBe(2000);
  });

  it("treats USDC and USDT as USD", () => {
    expect(parseReward("200,000 USDT (50,000 Judges' Pick)").rewardUsd).toBe(200000);
    expect(parseReward("$25,000 USDC").rewardUsd).toBe(25000);
    expect(parseReward("$17,000 USDC").rewardUsd).toBe(17000);
  });

  it("does not rank other tokens or credits as cash", () => {
    expect(parseReward("$100,000 in NOID (5 tracks)").rewardUsd).toBeNull();
    expect(parseReward("PS5 Pro + GTA VI (no cash)").rewardUsd).toBeNull();
  });

  it("does not convert naira into USD", () => {
    expect(parseReward("₦30M season pool").rewardUsd).toBeNull();
  });

  it("uses the stated cash slice when the advertised figure mixes other value", () => {
    expect(
      parseReward("$50K advertised; cash is $500 USDC per track winner (4 tracks) + 1 yr Business API plan")
        .rewardUsd,
    ).toBe(2000);
  });

  it("keeps cash and ignores lumens", () => {
    expect(parseReward("$2,250 cash + 190,000 Lumens ($1,500 grand prize)").rewardUsd).toBe(2250);
  });

  it("marks a shared prize fund", () => {
    const parsed = parseReward(
      "$200,000 prize fund; qualifying videos may share the pool, with virality as the core criterion",
    );
    expect(parsed.sharedPool).toBe(true);
  });

  it("parses an over-$100,000 prize statement", () => {
    expect(parseReward("over $100,000 in prizes").rewardUsd).toBe(100000);
  });

  it("sums Cascade cash awards and ignores the credit-inclusive advertised total", () => {
    expect(
      parseReward("$100K including credits: 1st $30,000, 2nd $20,000, 3rd $10,000, Fan Favourite $5,000")
        .rewardUsd,
    ).toBe(65000);
  });

  it("rejects historical all-season totals", () => {
    expect(parseReward("$3M+ in Credits and $700K+ in Cash Given Away Across All Seasons").rewardUsd).toBeNull();
  });
});

describe("resolveRewardUsd", () => {
  it("rejects ContextCon's negative extracted total and keeps the listed cash awards", () => {
    const resolved = resolveRewardUsd({
      extracted: -937850,
      prizeText:
        "Total prize pool $-937,850\nFive awards. Grand prize $4,000 Runner-up $2,500 Second runner-up $1,500 Best use of shared memory $1,000 People's choice $1,000",
      evidence: "Total prize pool $10,000",
      previousUsd: 10000,
    });
    expect(resolved.rewardUsd).toBe(10000);
  });

  it("does not accept CoinStats $50,000 when the cash awards are 4 x $500 USDC", () => {
    const resolved = resolveRewardUsd({
      extracted: 50000,
      prizeText:
        "$50K across 4 tracks, one winner each. Every track winner: $500 in USDC + 1 year of the CoinStats API Business plan",
      evidence: "Every track winner: $500 in USDC",
      previousUsd: 2000,
    });
    expect(resolved.rewardUsd).toBe(2000);
  });

  it("does not replace Colosseum's $25,000 prize with $250,000 pre-seed funding", () => {
    const resolved = resolveRewardUsd({
      extracted: 250000,
      prizeText:
        "$25,000 non-dilutive prize. Standout startups will also be considered for $250,000 in pre-seed funding.",
      evidence: "$25,000 non-dilutive prize",
      previousUsd: 25000,
    });
    expect(resolved.rewardUsd).toBe(25000);
  });
});

describe("shortReward", () => {
  it("strips markdown and does not split on colons", () => {
    const short = shortReward(
      "**2,750 USDT in builder prizes.** The prize pool on DoraHacks covers the three winning projects.",
    );
    expect(short.headline).not.toMatch(/\*\*/);
    expect(short.headline).toMatch(/2,750 USDT/);
  });
});
