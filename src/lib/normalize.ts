import { resolveDeadline } from "./deadline";
import { isLocked } from "./listing-defaults";
import { parseReward, resolveRewardUsd } from "./reward";
import { hostnameOf, isSkippedHost } from "./sources";
import type { BountyType, FieldReview, HackathonFormat, HackathonRegion, Listing, PayType } from "./types";

function asString(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  return trimmed ? trimmed : null;
}

function asNumber(value: unknown): number | null {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string" && value.trim() && Number.isFinite(Number(value))) {
    return Number(value);
  }
  return null;
}

function asBool(value: unknown): boolean | null {
  if (typeof value === "boolean") return value;
  return null;
}

function formatOf(value: unknown): HackathonFormat | null {
  return value === "remote" || value === "in_person" ? value : null;
}

function regionOf(value: unknown): HackathonRegion | null {
  return value === "africa" || value === "worldwide" ? value : null;
}

function bountyTypeOf(value: unknown): BountyType | null {
  return value === "Content" || value === "Video" || value === "Dev" || value === "AI" ? value : null;
}

function payTypesOf(value: unknown): PayType[] {
  if (!Array.isArray(value)) return [];
  const allowed: PayType[] = ["Cash", "Tokens", "Credits", "Perks", "Undisclosed"];
  return value.filter((item): item is PayType => allowed.includes(item as PayType));
}

function keepApplyUrl(previous: string | null, next: string | null): string | null {
  if (!next) return previous;
  if (isSkippedHost(next)) return previous;
  return next;
}

function historicalCount(evidence: string | null, prizeText: string | null): boolean {
  const text = `${evidence ?? ""} ${prizeText ?? ""}`;
  return /\b(last season|previous season|all seasons)\b/i.test(text);
}

function sameText(left: string | null, right: string | null): boolean {
  return (left ?? "").trim().toLowerCase() === (right ?? "").trim().toLowerCase();
}

function review(
  reviews: FieldReview[] | undefined,
  listing: Listing,
  field: string,
  curated: FieldReview["curated"],
  observed: FieldReview["observed"],
  evidence: string | null,
) {
  if (!reviews) return;
  if (curated === observed) return;
  if (typeof curated === "string" && typeof observed === "string" && sameText(curated, observed)) return;
  reviews.push({
    listingId: listing.id,
    url: listing.url,
    field,
    curated,
    observed,
    source: "firecrawl",
    evidence,
    applied: false,
  });
}

function fillText(previous: string | null, extracted: string | null, evidence: string | null): string | null {
  if (previous) return previous;
  if (extracted && evidence) return extracted;
  return previous;
}

function fillMissingReward(
  listing: Listing,
  prizeText: string | null,
  evidence: string | null,
  extractedUsd: number | null,
): { rewardText: string; rewardNote: string | null; rewardUsd: number | null; sharedPool: boolean } {
  if (isLocked(listing, "rewardUsd") || isLocked(listing, "rewardText")) {
    return {
      rewardText: listing.rewardText,
      rewardNote: listing.rewardNote,
      rewardUsd: listing.rewardUsd,
      sharedPool: listing.sharedPool,
    };
  }
  const curatedText = listing.rewardText && listing.rewardText !== "Not stated" ? listing.rewardText : null;
  if (curatedText || listing.rewardUsd != null) {
    return {
      rewardText: listing.rewardText,
      rewardNote: listing.rewardNote,
      rewardUsd: listing.rewardUsd,
      sharedPool: listing.sharedPool,
    };
  }
  if (!prizeText || !evidence) {
    return {
      rewardText: listing.rewardText,
      rewardNote: listing.rewardNote,
      rewardUsd: listing.rewardUsd,
      sharedPool: listing.sharedPool,
    };
  }
  const resolved = resolveRewardUsd({
    extracted: extractedUsd,
    prizeText,
    evidence,
    previousUsd: null,
  });
  return {
    rewardText: prizeText,
    rewardNote: null,
    rewardUsd: resolved.rewardUsd,
    sharedPool: resolved.sharedPool,
  };
}

export function displayedRewardAgrees(listing: Listing): boolean {
  if (listing.rewardUsd == null) return true;
  const parsed = parseReward([listing.rewardText, listing.rewardNote].filter(Boolean).join(" "));
  return parsed.rewardUsd == null || parsed.rewardUsd === listing.rewardUsd;
}

export function acceptFirecrawlCount(
  previous: number | null,
  extracted: number | null,
  evidence: string | null,
  prizeText: string | null,
): boolean {
  if (extracted == null || !Number.isFinite(extracted) || extracted < 0) return false;
  if (!evidence) return false;
  if (historicalCount(evidence, prizeText)) return false;
  if (previous == null) return true;
  if (extracted < previous) return false;
  if (previous >= 20 && extracted > previous * 3) return false;
  return true;
}

function applyCommonDeadline(
  listing: Listing,
  json: Record<string, unknown>,
  reviews: FieldReview[] | undefined,
) {
  const extractedIso = asString(json.deadline_iso);
  const evidence = asString(json.deadline_evidence);
  if (listing.deadlineKind !== "unpublished" || listing.deadline) {
    const resolved = resolveDeadline({
      previousDeadline: listing.deadline,
      previousKind: listing.deadlineKind,
      extractedIso,
      extractedRolling: asBool(json.deadline_rolling),
      evidence,
      timezone: asString(json.deadline_timezone),
      rollingEvidence: asString(json.rolling_evidence),
    });
    if (resolved.deadline !== listing.deadline || resolved.deadlineKind !== listing.deadlineKind) {
      review(reviews, listing, "deadline", listing.deadline, resolved.deadline, evidence);
    } else if (extractedIso && listing.deadline && extractedIso !== listing.deadline) {
      review(reviews, listing, "deadline", listing.deadline, extractedIso, evidence);
    }
    return { deadline: listing.deadline, deadlineKind: listing.deadlineKind };
  }
  return resolveDeadline({
    previousDeadline: listing.deadline,
    previousKind: listing.deadlineKind,
    extractedIso,
    extractedRolling: asBool(json.deadline_rolling),
    evidence,
    timezone: asString(json.deadline_timezone),
    rollingEvidence: asString(json.rolling_evidence),
  });
}

export function applyHackathonExtraction(
  listing: Listing,
  json: Record<string, unknown>,
  observedAt: string,
  reviews?: FieldReview[],
): Listing {
  const prizeText = asString(json.prize_text);
  const evidence = asString(json.prize_evidence) ?? prizeText;
  const extractedUsd = asNumber(json.cash_usd_total);
  if (prizeText && listing.rewardText && !sameText(prizeText, listing.rewardText)) {
    review(reviews, listing, "rewardText", listing.rewardText, prizeText, evidence);
  }
  if (extractedUsd != null && listing.rewardUsd != null && extractedUsd !== listing.rewardUsd) {
    review(reviews, listing, "rewardUsd", listing.rewardUsd, extractedUsd, evidence);
  }
  const extractedName = asString(json.name);
  if (extractedName && listing.name && !sameText(extractedName, listing.name)) {
    review(reviews, listing, "name", listing.name, extractedName, extractedName);
  }
  const reward = fillMissingReward(listing, prizeText, evidence, extractedUsd);
  const deadline = applyCommonDeadline(listing, json, reviews);
  const extractedCount = asNumber(json.entrant_count);
  const countEvidence = asString(json.count_evidence);
  const useCount =
    listing.countSource !== "public-api" &&
    acceptFirecrawlCount(listing.count, extractedCount, countEvidence, prizeText);
  if (extractedCount != null && !useCount && listing.countSource !== "public-api") {
    review(reviews, listing, "count", listing.count, extractedCount, countEvidence);
  }
  return {
    ...listing,
    name: listing.name || extractedName || listing.name,
    organizer: listing.organizer ?? asString(json.organizer),
    host: listing.host || hostnameOf(listing.url),
    rewardText: reward.rewardText,
    rewardNote: reward.rewardNote,
    rewardUsd: reward.rewardUsd,
    sharedPool: reward.sharedPool,
    count: useCount ? extractedCount : listing.count,
    countLabel: useCount
      ? asString(json.entrant_count_label) ?? listing.countLabel ?? "entrants"
      : listing.countLabel,
    countSource: useCount ? "firecrawl" : listing.countSource,
    countObservedAt: useCount ? observedAt : listing.countObservedAt,
    deadline: deadline.deadline,
    deadlineKind: deadline.deadlineKind,
    format: listing.format ?? formatOf(json.format),
    region: listing.region ?? regionOf(json.region),
    eligibility: isLocked(listing, "eligibility")
      ? listing.eligibility
      : fillText(listing.eligibility, asString(json.eligibility), asString(json.eligibility_evidence) ?? asString(json.eligibility)),
    requirements: fillText(listing.requirements, asString(json.requirements), asString(json.requirements_evidence) ?? asString(json.requirements)),
    checkedByFirecrawl: true,
    checkedAt: observedAt,
  };
}

export function applyBountyExtraction(
  listing: Listing,
  json: Record<string, unknown>,
  observedAt: string,
  reviews?: FieldReview[],
): Listing {
  const rewardText = asString(json.reward_text);
  const evidence = asString(json.reward_evidence) ?? rewardText;
  const extractedUsd = asNumber(json.cash_usd_total);
  const extractedShared = asBool(json.shared_pool);
  if (rewardText && listing.rewardText && !sameText(rewardText, listing.rewardText)) {
    review(reviews, listing, "rewardText", listing.rewardText, rewardText, evidence);
  }
  if (extractedUsd != null && listing.rewardUsd != null && extractedUsd !== listing.rewardUsd) {
    review(reviews, listing, "rewardUsd", listing.rewardUsd, extractedUsd, evidence);
  }
  if (extractedShared != null && extractedShared !== listing.sharedPool) {
    review(reviews, listing, "sharedPool", listing.sharedPool, extractedShared, evidence);
  }
  const extractedName = asString(json.name);
  if (extractedName && listing.name && !sameText(extractedName, listing.name)) {
    review(reviews, listing, "name", listing.name, extractedName, extractedName);
  }
  const extractedType = bountyTypeOf(json.bounty_type);
  if (extractedType && listing.bountyType && extractedType !== listing.bountyType) {
    review(reviews, listing, "bountyType", listing.bountyType, extractedType, extractedType);
  }
  const reward = fillMissingReward(listing, rewardText, evidence, extractedUsd);
  const deadline = applyCommonDeadline(listing, json, reviews);
  const extractedCount = asNumber(json.submission_count);
  const countEvidence = asString(json.count_evidence);
  const useCount =
    listing.countSource !== "public-api" &&
    acceptFirecrawlCount(listing.count, extractedCount, countEvidence, rewardText);
  if (extractedCount != null && !useCount && listing.countSource !== "public-api") {
    review(reviews, listing, "count", listing.count, extractedCount, countEvidence);
  }
  return {
    ...listing,
    name: listing.name || extractedName || listing.name,
    organizer: listing.organizer ?? asString(json.organizer),
    host: listing.host || hostnameOf(listing.url),
    rewardText: reward.rewardText,
    rewardNote: reward.rewardNote,
    rewardUsd: reward.rewardUsd,
    sharedPool: reward.sharedPool,
    count: useCount ? extractedCount : listing.count,
    countLabel: useCount ? "submissions" : listing.countLabel,
    countSource: useCount ? "firecrawl" : listing.countSource,
    countObservedAt: useCount ? observedAt : listing.countObservedAt,
    deadline: deadline.deadline,
    deadlineKind: deadline.deadlineKind,
    bountyType: listing.bountyType ?? extractedType,
    eligibility: isLocked(listing, "eligibility")
      ? listing.eligibility
      : fillText(listing.eligibility, asString(json.eligibility), asString(json.eligibility_evidence) ?? asString(json.eligibility)),
    requirements: fillText(listing.requirements, asString(json.requirements), asString(json.requirements_evidence) ?? asString(json.requirements)),
    format: listing.format ?? formatOf(json.format),
    checkedByFirecrawl: true,
    checkedAt: observedAt,
  };
}

export function applyAmbassadorExtraction(
  listing: Listing,
  json: Record<string, unknown>,
  observedAt: string,
  reviews?: FieldReview[],
): Listing {
  const deadline = applyCommonDeadline(listing, json, reviews);
  const extractedName = asString(json.name);
  if (extractedName && listing.name && !sameText(extractedName, listing.name)) {
    review(reviews, listing, "name", listing.name, extractedName, extractedName);
  }
  const extractedCategory = asString(json.category);
  if (extractedCategory && listing.ambassadorCategory && !sameText(extractedCategory, listing.ambassadorCategory)) {
    review(reviews, listing, "ambassadorCategory", listing.ambassadorCategory, extractedCategory, extractedCategory);
  }
  const payTypes = payTypesOf(json.pay_types);
  const paySummary = isLocked(listing, "paySummary")
    ? listing.paySummary
    : listing.paySummary ?? asString(json.pay_summary);
  return {
    ...listing,
    name: listing.name || extractedName || listing.name,
    organizer: listing.organizer ?? asString(json.company),
    paySummary,
    rewardText: isLocked(listing, "rewardText")
      ? listing.rewardText
      : listing.rewardText || paySummary || listing.rewardText,
    payTypes: isLocked(listing, "payTypes") || listing.payTypes.length ? listing.payTypes : payTypes,
    requirements: fillText(listing.requirements, asString(json.requirements), asString(json.requirements)),
    ambassadorCategory: listing.ambassadorCategory ?? extractedCategory,
    applyUrl: keepApplyUrl(listing.applyUrl, asString(json.apply_url)),
    eligibility: isLocked(listing, "eligibility")
      ? listing.eligibility
      : fillText(listing.eligibility, asString(json.eligibility), asString(json.eligibility)),
    deadline: deadline.deadline,
    deadlineKind: deadline.deadlineKind,
    checkedByFirecrawl: true,
    checkedAt: observedAt,
  };
}

export function applyExtraction(
  listing: Listing,
  json: Record<string, unknown> | null | undefined,
  observedAt = new Date().toISOString(),
  reviews?: FieldReview[],
): Listing {
  if (!json) return listing;
  if (listing.category === "hackathon") return applyHackathonExtraction(listing, json, observedAt, reviews);
  if (listing.category === "bounty") return applyBountyExtraction(listing, json, observedAt, reviews);
  return applyAmbassadorExtraction(listing, json, observedAt, reviews);
}
