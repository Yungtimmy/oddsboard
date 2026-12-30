import { normalizeDeadlineInput, parseDeadlineKind } from "./deadline";
import { parseReward, shortReward } from "./reward";
import { withListingDefaults } from "./listing-defaults";
import { hostnameOf, listingId, scrapeUrlFor } from "./sources";
import type {
  BountyType,
  Listing,
  PayType,
  SeedAmbassador,
  SeedBounty,
  SeedFile,
  SeedHackathon,
  Snapshot,
  VerifiedCount,
} from "./types";

function hostLabel(url: string, platform: string): string {
  const host = hostnameOf(url);
  if (platform && platform !== "Other" && platform !== "X") return platform;
  return host || platform;
}

function organizerFromName(name: string): { name: string; organizer: string | null } {
  const match = name.match(/^(.*)\s+\(([^)]+)\)\s*$/);
  if (!match) return { name, organizer: null };
  return { name: match[1].trim(), organizer: match[2].trim() };
}

function bountyType(raw: string): BountyType | null {
  if (/video/i.test(raw)) return "Video";
  if (/thread|content/i.test(raw)) return "Content";
  if (/\bdev\b/i.test(raw)) return "Dev";
  if (/\bai\b/i.test(raw)) return "AI";
  return null;
}

function payTypesFromText(text: string): PayType[] {
  const types: PayType[] = [];
  const cashText = text.replace(/\b(?:not|no)\s+cash\b/gi, "");
  if (/\b(cash|usdc|usdt|usd|stipend|commission|salary|paid monthly|\$\d)/i.test(cashText)) {
    types.push("Cash");
  }
  if (/\b(tokens?|points?)\b/i.test(text) && !/not a fixed salary/i.test(text)) {
    types.push("Tokens");
  }
  if (/\bcredits?\b/i.test(text)) types.push("Credits");
  if (/\b(swag|merch|badge|perk|event|grant|recognition|community|access)\b/i.test(text)) {
    types.push("Perks");
  }
  if (
    types.length === 0 ||
    /not publicly disclosed|amount not disclosed|pay not publicly disclosed|not a fixed/i.test(text)
  ) {
    if (!types.includes("Cash") && !types.includes("Tokens") && !types.includes("Credits")) {
      types.push("Undisclosed");
    }
  }
  return types;
}

function companyFromProgram(program: string, url: string): string {
  const cleaned = program
    .replace(/\s+Ambassador(?:s)?(?: Program(?:me)?)?/i, "")
    .replace(/\s+\(.*\)\s*$/, "")
    .trim();
  if (cleaned) return cleaned;
  return hostnameOf(url);
}

function cleanCategory(raw: string): string {
  return raw.replace(/^[^\w]+/, "").trim();
}

export function hackathonFromSeed(row: SeedHackathon): Listing {
  const named = organizerFromName(row.Hackathon);
  const reward = parseReward(row["Prize Pool"]);
  const short = shortReward(row["Prize Pool"]);
  const deadline = normalizeDeadlineInput(row["Deadline (WAT)"]);
  return withListingDefaults({
    id: listingId("hackathon", row.Link),
    category: "hackathon",
    name: named.name,
    organizer: named.organizer,
    host: hostLabel(row.Link, row.Platform),
    url: row.Link,
    applyUrl: null,
    rewardText: short.headline,
    rewardNote: short.note,
    rewardUsd: reward.rewardUsd,
    sharedPool: reward.sharedPool,
    count: null,
    countLabel: null,
    countSource: null,
    countObservedAt: null,
    deadline,
    deadlineKind: parseDeadlineKind(deadline, row["Prize Pool"]),
    format: row.Format ?? null,
    region: regionFromEligibility(row.Eligibility),
    eligibility: row.Eligibility ?? null,
    bountyType: null,
    ambassadorCategory: null,
    payTypes: [],
    paySummary: null,
    requirements: row.Requirements ?? null,
    checkedByFirecrawl: false,
    checkedAt: null,
  });
}

function regionFromEligibility(eligibility: string | null | undefined): Listing["region"] {
  if (!eligibility) return null;
  if (/^(global|worldwide)$/i.test(eligibility.trim())) return "worldwide";
  if (/africa/i.test(eligibility)) return "africa";
  return null;
}

export function bountyFromSeed(row: SeedBounty): Listing {
  const named = organizerFromName(row.Bounty);
  const reward = parseReward(row.Reward);
  const short = shortReward(row.Reward);
  const deadline = normalizeDeadlineInput(row["Deadline (WAT)"]);
  return withListingDefaults({
    id: listingId("bounty", row.Link),
    category: "bounty",
    name: named.name,
    organizer: named.organizer,
    host: hostLabel(row.Link, row.Platform),
    url: row.Link,
    applyUrl: null,
    rewardText: short.headline,
    rewardNote: short.note,
    rewardUsd: reward.rewardUsd,
    sharedPool: reward.sharedPool,
    count: null,
    countLabel: null,
    countSource: null,
    countObservedAt: null,
    deadline,
    deadlineKind: parseDeadlineKind(deadline),
    format: row.Format ?? null,
    region: regionFromEligibility(row.Eligibility),
    eligibility: row.Eligibility ?? null,
    bountyType: bountyType(row.Type),
    ambassadorCategory: null,
    payTypes: [],
    paySummary: null,
    requirements: row.Requirements ?? null,
    checkedByFirecrawl: false,
    checkedAt: null,
  });
}

export function ambassadorFromSeed(row: SeedAmbassador): Listing {
  const url = scrapeUrlFor(row.Application);
  const deadline = normalizeDeadlineInput(row["Deadline (WAT)"]);
  const rollingText =
    url.includes("heygen.com/geniverse/ambassador-program")
      ? "rolling application"
      : null;
  return withListingDefaults({
    id: listingId("ambassador", row.Application),
    category: "ambassador",
    name: row.Program.replace(/\s+\(.*\)\s*$/, "").trim(),
    organizer: companyFromProgram(row.Program, url),
    host: hostnameOf(url),
    url,
    applyUrl: row.Application,
    rewardText: row["Perks / Pay"],
    rewardNote: null,
    rewardUsd: null,
    sharedPool: false,
    count: null,
    countLabel: null,
    countSource: null,
    countObservedAt: null,
    deadline,
    deadlineKind: parseDeadlineKind(deadline, rollingText),
    format: null,
    region: regionFromEligibility(row.Eligibility),
    eligibility: row.Eligibility ?? null,
    bountyType: null,
    ambassadorCategory: cleanCategory(row.Category),
    payTypes: payTypesFromText(row["Perks / Pay"]),
    paySummary: row["Perks / Pay"],
    requirements: row.Requirements ?? null,
    checkedByFirecrawl: false,
    checkedAt: null,
  });
}

export function applyVerifiedCounts(listings: Listing[], counts: VerifiedCount[]): Listing[] {
  const byUrl = new Map(counts.map((item) => [item.url, item]));
  return listings.map((listing) => {
    const hit = byUrl.get(listing.url);
    if (!hit) return listing;
    return {
      ...listing,
      count: hit.count,
      countLabel: hit.countLabel,
      countSource: hit.countSource,
      countObservedAt: hit.observedAt,
      format: hit.format ?? listing.format,
    };
  });
}

export function buildSeedSnapshot(
  seed: SeedFile,
  counts: VerifiedCount[],
  generatedAt: string,
): Snapshot {
  const listings = applyVerifiedCounts(
    [
      ...seed.hackathons.map(hackathonFromSeed),
      ...seed.bounties.map(bountyFromSeed),
      ...seed.ambassadors.map(ambassadorFromSeed),
    ],
    counts,
  ).map(withListingDefaults);
  const observed = counts[0]?.observedAt ?? null;
  return {
    version: 1,
    curationVersion: 2,
    kind: "seed",
    generatedAt,
    lastCheckedAt: null,
    countsObservedAt: observed,
    notice:
      "Seed data. These listings come from the seed file and have not been checked by Firecrawl. Counts shown were read from public source pages or public APIs and are not Firecrawl extractions.",
    listings,
  };
}
