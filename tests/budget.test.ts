import { describe, expect, it } from "vitest";
import { CreditBudget } from "../src/lib/budget";
import { stripCredentials } from "../src/lib/raw-log";
import { maxAgeFromEnv } from "../src/lib/firecrawl";

describe("credit budget", () => {
  it("shares one cap and settles to reported credits", () => {
    const budget = new CreditBudget(150);
    expect(budget.reserve(65)).toBe(true);
    budget.settle(65, 65);
    expect(budget.reserve(85)).toBe(true);
    budget.settle(85, 20);
    expect(budget.used).toBe(85);
    expect(budget.reserve(70)).toBe(false);
    expect(budget.remaining()).toBe(65);
  });

  it("bounds Firecrawl cache age to one hour by default", () => {
    expect(maxAgeFromEnv({ NODE_ENV: "test" })).toBe(3_600_000);
  });
});

describe("raw response logging", () => {
  it("strips credential fields before saving", () => {
    expect(
      stripCredentials({
        Authorization: "Bearer secret",
        apiKey: "fc-secret",
        url: "https://api.firecrawl.dev/v2/scrape",
      }),
    ).toEqual({ url: "https://api.firecrawl.dev/v2/scrape" });
  });
});
