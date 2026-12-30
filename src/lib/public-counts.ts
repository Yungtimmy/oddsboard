import { countryCodeFromName } from "./countries";
import { hostnameOf, isDevpostUrl, superteamSlug } from "./sources";
import type { FieldReview, Listing } from "./types";

export interface PublicSourceHit {
  count?: number;
  countLabel?: string;
  countSource?: "public-api";
  format?: Listing["format"];
  region?: Listing["region"];
  eligibility?: string | null;
  requirements?: string | null;
  deadline?: string | null;
  rewardUsd?: number | null;
  sharedPool?: boolean;
}

async function fetchJson(url: string, fetchImpl: typeof fetch): Promise<unknown | null> {
  try {
    const response = await fetchImpl(url, { headers: { Accept: "application/json" } });
    if (!response.ok) return null;
    return await response.json();
  } catch {
    return null;
  }
}

function prizeFromHtml(html: string | undefined): number | null {
  if (!html) return null;
  const text = html.replace(/<[^>]+>/g, "").replace(/,/g, "");
  const match = text.match(/\$?\s*(\d+(?:\.\d+)?)/);
  if (!match) return null;
  const value = Number(match[1]);
  return Number.isFinite(value) && value > 0 ? value : null;
}

function regionHit(region: string | null | undefined): Pick<PublicSourceHit, "region" | "eligibility"> {
  if (!region) return {};
  const trimmed = region.trim();
  if (/^(global|worldwide)$/i.test(trimmed)) {
    return { region: "worldwide", eligibility: "Global" };
  }
  return { eligibility: trimmed };
}

export async function fetchDevpostSource(
  listing: Listing,
  fetchImpl: typeof fetch = fetch,
): Promise<PublicSourceHit | null> {
  if (!isDevpostUrl(listing.url)) return null;
  const query = encodeURIComponent(listing.name);
  const body = (await fetchJson(
    `https://devpost.com/api/hackathons?search=${query}&status[]=upcoming&status[]=open`,
    fetchImpl,
  )) as {
    hackathons?: {
      url?: string;
      registrations_count?: number;
      displayed_location?: { location?: string };
      prize_amount?: string;
      invite_only?: boolean;
      eligibility_requirement_invite_only_description?: string | null;
    }[];
  } | null;
  const match = body?.hackathons?.find((item) => item.url === listing.url);
  if (!match) return null;
  const location = match.displayed_location?.location ?? "";
  const hit: PublicSourceHit = {};
  if (typeof match.registrations_count === "number") {
    hit.count = match.registrations_count;
    hit.countLabel = "registrations";
    hit.countSource = "public-api";
  }
  if (/online/i.test(location)) {
    hit.format = "remote";
  } else if (location && !listing.eligibility) {
    hit.eligibility = location;
  }
  if (match.invite_only) {
    hit.requirements = match.eligibility_requirement_invite_only_description || "Invite only";
  }
  const prize = prizeFromHtml(match.prize_amount);
  if (prize != null) hit.rewardUsd = prize;
  return hit;
}

export async function fetchSuperteamSource(
  listing: Listing,
  fetchImpl: typeof fetch = fetch,
): Promise<PublicSourceHit | null> {
  const slug = superteamSlug(listing.url);
  if (!slug) return null;
  const body = (await fetchJson(
    "https://superteam.fun/api/listings?status=open&take=100",
    fetchImpl,
  )) as
    | {
        slug?: string;
        deadline?: string;
        rewardAmount?: number;
        token?: string;
        compensationType?: string;
        _count?: { Submission?: number };
      }[]
    | null;
  if (!Array.isArray(body)) return null;
  const match = body.find((item) => item.slug === slug);
  if (!match) return null;
  const detail = (await fetchJson(
    `https://superteam.fun/api/listings/details/${slug}`,
    fetchImpl,
  )) as {
    deadline?: string;
    region?: string;
    rewardAmount?: number;
    token?: string;
    compensationType?: string;
    requirements?: string | null;
  } | null;

  const hit: PublicSourceHit = {};
  const count = match._count?.Submission;
  if (typeof count === "number") {
    hit.count = count;
    hit.countLabel = "submissions";
    hit.countSource = "public-api";
  }
  const deadline = detail?.deadline ?? match.deadline;
  if (deadline && !Number.isNaN(new Date(deadline).getTime())) hit.deadline = new Date(deadline).toISOString();
  Object.assign(hit, regionHit(detail?.region));
  if (detail?.requirements) hit.requirements = detail.requirements;
  const token = detail?.token ?? match.token ?? "";
  const amount = detail?.rewardAmount ?? match.rewardAmount;
  if (typeof amount === "number" && /^(USDC|USDT|USDG|USD)$/i.test(token)) {
    hit.rewardUsd = amount;
  }
  const compensation = detail?.compensationType ?? match.compensationType;
  if (compensation === "fixed") hit.sharedPool = false;
  if (compensation === "range" || compensation === "variable") hit.sharedPool = true;
  return hit;
}

function note(
  reviews: FieldReview[] | undefined,
  listing: Listing,
  field: string,
  curated: FieldReview["curated"],
  observed: FieldReview["observed"],
  applied: boolean,
) {
  if (!reviews || curated === observed) return;
  reviews.push({
    listingId: listing.id,
    url: listing.url,
    field,
    curated,
    observed,
    source: "public-api",
    evidence: null,
    applied,
  });
}

export function applyPublicSource(
  listing: Listing,
  hit: PublicSourceHit,
  observedAt: string,
  reviews?: FieldReview[],
): Listing {
  const next = { ...listing };
  if (typeof hit.count === "number") {
    note(reviews, listing, "count", listing.count, hit.count, true);
    next.count = hit.count;
    next.countLabel = hit.countLabel ?? listing.countLabel;
    next.countSource = "public-api";
    next.countObservedAt = observedAt;
  }
  if (hit.deadline) {
    const applied = hit.deadline !== listing.deadline;
    note(reviews, listing, "deadline", listing.deadline, hit.deadline, applied);
    next.deadline = hit.deadline;
    next.deadlineKind = "date";
  }
  if (hit.format && !listing.format) next.format = hit.format;
  if (hit.region && !listing.region) next.region = hit.region;
  if (hit.eligibility && !listing.eligibility) next.eligibility = hit.eligibility;
  if (hit.region === "worldwide" && listing.eligibilityScope === "unknown") {
    next.eligibilityScope = "worldwide";
    next.region = listing.region ?? "worldwide";
  } else if (hit.eligibility && listing.eligibilityScope === "unknown") {
    const code = countryCodeFromName(hit.eligibility);
    if (code) {
      next.eligibilityScope = "include";
      next.includeCountries = [code];
    }
  }
  if (hit.requirements && !listing.requirements) next.requirements = hit.requirements;
  if (hit.rewardUsd != null) {
    if (listing.rewardUsd == null) {
      next.rewardUsd = hit.rewardUsd;
    } else if (listing.rewardUsd !== hit.rewardUsd) {
      note(reviews, listing, "rewardUsd", listing.rewardUsd, hit.rewardUsd, false);
    }
  }
  if (hit.sharedPool != null && hit.sharedPool !== listing.sharedPool) {
    note(reviews, listing, "sharedPool", listing.sharedPool, hit.sharedPool, false);
  }
  return next;
}

export async function preferPublicCounts(
  listing: Listing,
  observedAt: string,
  fetchImpl: typeof fetch = fetch,
  reviews?: FieldReview[],
): Promise<Listing> {
  if (isDevpostUrl(listing.url)) {
    const hit = await fetchDevpostSource(listing, fetchImpl);
    if (hit) return applyPublicSource(listing, hit, observedAt, reviews);
  }
  if (hostnameOf(listing.url).endsWith("superteam.fun")) {
    const hit = await fetchSuperteamSource(listing, fetchImpl);
    if (hit) return applyPublicSource(listing, hit, observedAt, reviews);
  }
  return listing;
}
