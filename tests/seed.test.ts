import { readFile } from "node:fs/promises";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { buildSeedSnapshot } from "../src/lib/seed";
import type { SeedFile, VerifiedCount } from "../src/lib/types";

describe("seed snapshot", () => {
  it("does not invent counts and labels the snapshot as unchecked by Firecrawl", async () => {
    const seed = JSON.parse(
      await readFile(path.join(process.cwd(), "data/seed-listings.json"), "utf8"),
    ) as SeedFile;
    const counts = JSON.parse(
      await readFile(path.join(process.cwd(), "data/verified-counts.json"), "utf8"),
    ) as VerifiedCount[];
    const snapshot = buildSeedSnapshot(seed, counts, "2026-12-29T00:00:00.000Z");
    expect(snapshot.kind).toBe("seed");
    expect(snapshot.lastCheckedAt).toBeNull();
    expect(snapshot.notice).toMatch(/not been checked by Firecrawl/);
    const machine = snapshot.listings.find((item) => item.url === "https://machineage.devpost.com/");
    expect(machine?.count).toBe(523);
    expect(machine?.countObservedAt).toBeTruthy();
    const cascade = snapshot.listings.find((item) => item.url === "https://cascadestudio.ai/competition");
    expect(cascade?.rewardUsd).toBe(65000);
    const chroma = snapshot.listings.find((item) => item.url === "https://www.chromaawards.com/");
    expect(chroma?.rewardUsd).toBe(25750);
    expect(chroma?.count).toBeNull();
    const token = snapshot.listings.find((item) => item.url.includes("tokenpocket"));
    expect(token?.count).toBe(952);
    expect(token?.sharedPool).toBe(false);
    expect(token?.rewardUsd).toBe(1000);
    expect(machine?.countSource).toBe("public-api");
    const kaggle = snapshot.listings.find((item) => item.url.includes("kaggle.com"));
    expect(kaggle?.count).toBe(12718);
    expect(kaggle?.url).toBe("https://www.kaggle.com/competitions/physical-engineerings-last-exam");
    const context = snapshot.listings.find((item) => item.name.includes("ContextCon"));
    expect(context?.deadline).toBe("2027-01-17T17:30:00.000Z");
    const elysium = snapshot.listings.find((item) => item.name.includes("Elysium"));
    expect(`${elysium?.rewardText} ${elysium?.rewardNote ?? ""}`).toMatch(/cash & KNTQ/);
    expect(elysium?.rewardUsd).toBe(100000);
    const build = snapshot.listings.find((item) => item.url.includes("build-station"));
    expect(build?.requirements).toMatch(/Winter Challenge/);
    expect(snapshot.listings.some((item) => item.url.includes("ai-in-action"))).toBe(false);
    expect(snapshot.listings.some((item) => item.url.includes("superteam-uk"))).toBe(false);
    expect(snapshot.listings.some((item) => item.url.includes("multihopper"))).toBe(false);
    const heygen = snapshot.listings.find((item) => item.name.includes("HeyGen"));
    expect(heygen?.deadlineKind).toBe("rolling");
    const boat = snapshot.listings.find((item) => item.name.includes("Boat"));
    expect(boat?.deadlineKind).toBe("unpublished");
    const bytex = snapshot.listings.find((item) => item.url.includes("bytex-trading-engine"));
    expect(bytex?.rewardUsd).toBe(1500);
    expect(bytex?.deadline).toBe("2027-01-06T23:59:00.000Z");
    expect(bytex?.count).toBeNull();
    expect(bytex?.format).toBe("remote");
    const geekflare = snapshot.listings.find((item) => item.url.includes("geekflare.com/ambassadors"));
    expect(geekflare?.rewardUsd).toBeNull();
    expect(geekflare?.payTypes).toEqual(["Credits", "Perks"]);
    expect(geekflare?.eligibility).toMatch(/anywhere/);
    const claude = snapshot.listings.find((item) => item.url.includes("claude.com/community/ambassadors"));
    expect(claude?.rewardUsd).toBeNull();
    expect(claude?.eligibility).toMatch(/anywhere in the world/);
    expect(snapshot.listings.some((item) => item.url.includes("amplify-your"))).toBe(false);
    expect(snapshot.listings.some((item) => item.url.includes("frost-byte"))).toBe(false);
  });
});
