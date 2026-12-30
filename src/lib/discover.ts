import { isExpired } from "./deadline";
import {
  KEENABLE_TIME_BUDGET_MS,
  KeenableBudget,
  PRESCREEN_SCHEMA,
  keenableFetch,
  keenableSearch,
  type KeenableFetchResult,
  type KeenableRecorder,
} from "./keenable";
import { evidenceSupportsAmount, parseReward } from "./reward";
import { withListingDefaults } from "./listing-defaults";
import { hostnameOf, isPdfUrl, isSkippedHost, listingId } from "./sources";
import type { Category, Listing } from "./types";

export interface DiscoveryCandidate {
  category: Category;
  name: string;
  url: string;
  query: string;
  discoveredAt: string;
  snippet: string | null;
  screenText: string | null;
  screen: Record<string, unknown> | null;
  status: "pending" | "rejected" | "ready";
  reason: string | null;
}

const AGGREGATOR_HOSTS = ["devpost.com", "dorahacks.io", "mlh.io", "devfolio.co", "hackathon.com", "taikai.network"];

const TRACKING_PARAMS = [
  "ref_feature",
  "ref_medium",
  "ref_content",
  "watch",
  "utm_source",
  "utm_medium",
  "utm_campaign",
  "utm_content",
  "utm_term",
];

const STUDENT_OR_AGE =
  /\b(high school|grades?\s*\d|students? only|open to students|student-led|aged?\s*\d+\s*(?:to|-)\s*\d+|ages?\s*\d+|only for students)\b/i;
const REGION_RESTRICTED =
  /\b(ukraine only|united kingdom only|uk only|nigeria only|kenya only|only open for people in|residents of|some countries|eligible countries|specific countries)\b/i;
const PAID = /\b(entry fee|registration fee|paid entry|ticket price|purchase necessary)\b/i;
const IN_PERSON = /\b(in[- ]person only|must attend in person|on[- ]site only)\b/i;
const EXPIRED = /\b(expired|winners announced|submissions closed|no longer accepting)\b/i;
const FREE =
  /\b(entry is free|free to enter|free entry|no cost(?: to join)?|no entry fee|no purchase necessary|sign up free|is there a cost to join\??\s*no)\b/i;
const REMOTE = /\b(online|virtual|remote|fully online)\b/i;
const GLOBAL =
  /\b(worldwide|anywhere|globally|any country|from anywhere|open to people anywhere|anywhere in the world|program is global|anyone with)\b/i;
const OPEN = /\b(apply|applications? (?:are )?open|accepting applications|rolling|submissions? (?:are )?open|open now)\b/i;

export function canonicalListingUrl(raw: string): string | null {
  let parsed: URL;
  try {
    parsed = new URL(raw);
  } catch {
    return null;
  }
  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") return null;
  parsed.hash = "";
  parsed.hostname = parsed.hostname.replace(/^www\./, "").toLowerCase();
  for (const key of TRACKING_PARAMS) parsed.searchParams.delete(key);
  if ([...parsed.searchParams.keys()].length === 0) parsed.search = "";
  let path = parsed.pathname.replace(/\/+$/, "") || "/";
  if (parsed.hostname.endsWith("devpost.com") && path.endsWith("/rules")) {
    path = path.slice(0, -"/rules".length) || "/";
  }
  const dora = path.match(/^\/hackathon\/([^/]+)\/(team|tracks|detail)$/);
  if (parsed.hostname.endsWith("dorahacks.io") && dora) {
    path = `/hackathon/${dora[1]}/detail`;
  }
  parsed.pathname = path;
  const canonical = parsed.toString();
  return canonical.endsWith("/") && path !== "/" ? canonical.slice(0, -1) : canonical.replace(/\/$/, "") || canonical;
}

function looksLikeIndex(url: string): boolean {
  const parsed = new URL(url);
  const host = parsed.hostname.replace(/^www\./, "");
  const path = parsed.pathname.replace(/\/+$/, "") || "/";
  if (path === "/" && AGGREGATOR_HOSTS.some((item) => host === item || host.endsWith(`.${item}`))) return true;
  if (host.endsWith("devpost.com") && (path === "/hackathons" || path.startsWith("/software"))) return true;
  if (host.endsWith("dorahacks.io") && (path === "/hackathon" || path === "/bounty" || path === "/hackathons")) return true;
  if (/\/(jobs?|careers|blog|tag|search|project-gallery)\b/i.test(path)) return true;
  return false;
}

export function isDiscoverableUrl(url: string): boolean {
  const canonical = canonicalListingUrl(url);
  if (!canonical) return false;
  if (isPdfUrl(canonical) || isSkippedHost(canonical)) return false;
  if (looksLikeIndex(canonical)) return false;
  return true;
}

function normalizedName(name: string): string {
  return name.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
}

export function alreadyListed(candidateUrl: string, candidateName: string, listings: Listing[]): boolean {
  const canonical = canonicalListingUrl(candidateUrl);
  const name = normalizedName(candidateName);
  return listings.some((listing) => {
    const existing = canonicalListingUrl(listing.url) ?? canonicalListingUrl(listing.applyUrl ?? "");
    if (canonical && existing && canonical === existing) return true;
    return name.length >= 8 && normalizedName(listing.name) === name;
  });
}

function structuredText(structured: Record<string, unknown> | null | undefined): string {
  if (!structured) return "";
  return ["entry_cost", "location_and_eligibility", "status_evidence", "deadline", "reward"]
    .map((key) => structured[key])
    .filter((item) => typeof item === "string")
    .join("\n");
}

export function screenCandidate(input: {
  category: Category;
  text: string;
  structured?: Record<string, unknown> | null;
  now: Date;
  requireConfirmation?: boolean;
}): { status: "rejected" | "ready" | "pending"; reason: string | null } {
  const structured = input.structured ?? {};
  const blob = [input.text, structuredText(structured)].filter(Boolean).join("\n");

  if (EXPIRED.test(blob)) return { status: "rejected", reason: "expired" };
  if (PAID.test(blob) && !/\bno purchase necessary\b/i.test(blob)) return { status: "rejected", reason: "paid-entry" };
  if (IN_PERSON.test(blob)) return { status: "rejected", reason: "in-person" };
  if (STUDENT_OR_AGE.test(blob)) return { status: "rejected", reason: "not-globally-open" };

  const deadline = typeof structured.deadline === "string" ? structured.deadline : null;
  if (deadline && /^\d{4}-\d{2}-\d{2}/.test(deadline) && isExpired(deadline, input.now)) {
    return { status: "rejected", reason: "expired" };
  }

  const entryCost = String(structured.entry_cost ?? "");
  const free = FREE.test(blob) || /^free$/i.test(entryCost.trim()) || /^no cost\b/i.test(entryCost.trim());
  const remote = REMOTE.test(blob);
  const global = GLOBAL.test(blob);
  const knownRestriction = REGION_RESTRICTED.test(blob);
  const ambassadorOpen = /\b(apply|application|applications|accepting applications|rolling)\b/i.test(blob);

  if (input.category === "ambassador") {
    if (free && (global || knownRestriction) && ambassadorOpen) return { status: "ready", reason: null };
    return { status: "pending", reason: "eligibility-not-confirmed" };
  }

  if (free && remote && (global || knownRestriction)) return { status: "ready", reason: null };
  if (input.requireConfirmation) return { status: "pending", reason: "eligibility-not-confirmed" };
  return { status: "pending", reason: "eligibility-not-confirmed" };
}

export function conservativeRewardUsd(rewardText: string | null, evidence: string | null): number | null {
  if (!rewardText || !evidence) return null;
  if (/\bcredits?\b/i.test(rewardText) && !/\$\s*[\d,]+(?:\.\d+)?\s*(?:cash|usd)\b/i.test(rewardText) && !/\b(USDC|USDT|USDG)\b/i.test(rewardText)) {
    return null;
  }
  const parsed = parseReward(rewardText);
  if (parsed.rewardUsd == null) return null;
  if (!evidenceSupportsAmount(parsed.rewardUsd, evidence) && !evidenceSupportsAmount(parsed.rewardUsd, rewardText)) {
    return null;
  }
  if (!evidenceSupportsAmount(parsed.rewardUsd, evidence)) return null;
  return parsed.rewardUsd;
}

export function discoveryQueries(now: Date): { category: Category; query: string; site?: string }[] {
  const month = now.toLocaleString("en-US", { month: "long", timeZone: "UTC" });
  const year = now.getUTCFullYear();
  return [
    { category: "hackathon", query: `online hackathon ${month} ${year}`, site: "devpost.com" },
    { category: "hackathon", query: `hackathon virtual submissions ${month} ${year}`, site: "dorahacks.io" },
    { category: "bounty", query: `developer bounty open submissions cash reward ${month} ${year}` },
    { category: "bounty", query: `open bounty USDC global ${month} ${year}`, site: "superteam.fun/earn" },
    { category: "ambassador", query: "developer ambassador program apply now worldwide" },
    { category: "ambassador", query: "Web3 ambassador program applications open" },
  ];
}

function categoryFromUrl(url: string, fallback: Category): Category {
  const host = hostnameOf(url);
  if (host.endsWith("devpost.com") || host.endsWith("dorahacks.io") || host.includes("hackquest")) return "hackathon";
  if (host.endsWith("superteam.fun") || host.includes("scribble.network")) return "bounty";
  if (/ambassador/i.test(url)) return "ambassador";
  return fallback;
}

function usableName(name: string | null | undefined, fallback: string): string {
  if (!name) return fallback;
  if (/^\d+\s*(USDC|USDT|USD|USDG)\b/i.test(name) || /total prizes/i.test(name)) return fallback;
  return name;
}

export function candidateListing(candidate: DiscoveryCandidate): Listing {
  return withListingDefaults({
    id: listingId(candidate.category, candidate.url),
    category: candidate.category,
    name: candidate.name,
    organizer: null,
    host: hostnameOf(candidate.url),
    url: candidate.url,
    applyUrl: candidate.category === "ambassador" ? candidate.url : null,
    rewardText: "Not stated",
    rewardNote: null,
    rewardUsd: null,
    sharedPool: false,
    count: null,
    countLabel: null,
    countSource: null,
    countObservedAt: null,
    deadline: null,
    deadlineKind: "unpublished",
    format: null,
    region: null,
    eligibility: null,
    bountyType: null,
    ambassadorCategory: null,
    payTypes: [],
    paySummary: null,
    requirements: null,
    checkedByFirecrawl: false,
    checkedAt: null,
    eligibilityScope: "unknown",
    includeCountries: [],
    includeRegions: [],
    excludeCountries: [],
    advertisedUsd: null,
    rewardKinds: [],
    catches: [],
    noCostToEnter: null,
    receipts: [],
  });
}

export function selectCandidateSlots(
  candidates: DiscoveryCandidate[],
  perCategory = 2,
  max = 6,
): DiscoveryCandidate[] {
  const usable = candidates.filter((item) => item.status !== "rejected");
  const rank = (item: DiscoveryCandidate) => (item.status === "ready" ? 0 : 1);
  const picked: DiscoveryCandidate[] = [];
  for (const category of ["hackathon", "bounty", "ambassador"] as Category[]) {
    const group = usable
      .filter((item) => item.category === category)
      .sort((a, b) => rank(a) - rank(b) || a.name.localeCompare(b.name));
    picked.push(...group.slice(0, perCategory));
  }
  return picked.slice(0, max);
}

async function readPublicJson(url: string, fetchImpl: typeof fetch): Promise<unknown | null> {
  try {
    const response = await fetchImpl(url, { headers: { Accept: "application/json" }, signal: AbortSignal.timeout(15_000) });
    if (!response.ok) return null;
    return await response.json();
  } catch {
    return null;
  }
}

export async function discoverCandidates(options: {
  listings: Listing[];
  rejectedUrls: Set<string>;
  now: Date;
  apiKey?: string;
  fetchImpl?: typeof fetch;
  recorder?: KeenableRecorder;
  timeBudgetMs?: number;
  budget?: KeenableBudget;
}): Promise<{ candidates: DiscoveryCandidate[]; budget: KeenableBudget }> {
  const budget = options.budget ?? new KeenableBudget();
  const fetchImpl = options.fetchImpl ?? fetch;
  const deadline = Date.now() + (options.timeBudgetMs ?? KEENABLE_TIME_BUDGET_MS);
  const found = new Map<string, DiscoveryCandidate>();

  const consider = (category: Category, name: string, url: string, query: string, snippet: string | null) => {
    const canonical = canonicalListingUrl(url);
    if (!canonical || !isDiscoverableUrl(canonical)) return;
    if (options.rejectedUrls.has(canonical)) return;
    if (alreadyListed(canonical, name, options.listings)) return;
    if (found.has(canonical)) return;
    const candidate: DiscoveryCandidate = {
      category: categoryFromUrl(canonical, category),
      name: usableName(name, canonical),
      url: canonical,
      query,
      discoveredAt: options.now.toISOString(),
      snippet,
      screenText: snippet,
      screen: null,
      status: "pending",
      reason: null,
    };
    if (snippet) {
      const screened = screenCandidate({
        category: candidate.category,
        text: snippet,
        now: options.now,
      });
      // Snippets can reject a confirmed restriction. They cannot confirm a listing.
      if (screened.status === "rejected") {
        candidate.status = "rejected";
        candidate.reason = screened.reason;
      }
    }
    found.set(canonical, candidate);
  };

  const superteam = (await readPublicJson("https://superteam.fun/api/listings?status=open&take=100", fetchImpl)) as
    | { title?: string; slug?: string; deadline?: string; region?: string }[]
    | null;
  if (Array.isArray(superteam)) {
    for (const row of superteam) {
      if (!row.slug) continue;
      if (row.deadline && isExpired(row.deadline, options.now)) continue;
      consider(
        "bounty",
        row.title ?? row.slug,
        `https://superteam.fun/earn/listing/${row.slug}`,
        "superteam-api",
        row.region ? `Region: ${row.region}` : null,
      );
    }
  }

  const devpost = (await readPublicJson(
    "https://devpost.com/api/hackathons?status[]=open&status[]=upcoming&per_page=20",
    fetchImpl,
  )) as {
    hackathons?: {
      title?: string;
      url?: string;
      open_state?: string;
      invite_only?: boolean;
      displayed_location?: { location?: string };
    }[];
  } | null;
  if (Array.isArray(devpost?.hackathons)) {
    for (const row of devpost.hackathons) {
      if (!row.url || row.invite_only) continue;
      if (row.open_state && !/open|upcoming/i.test(row.open_state)) continue;
      const location = row.displayed_location?.location ?? "";
      consider("hackathon", row.title ?? row.url, row.url, "devpost-api", location ? `Location: ${location}` : null);
    }
  }

  if (options.apiKey) {
    const sessionId = `oddsboard-${options.now.toISOString()}`;
    for (const item of discoveryQueries(options.now)) {
      if (Date.now() >= deadline || !budget.canSearch()) break;
      try {
        const results = await keenableSearch(
          options.apiKey,
          {
            query: item.query,
            objective: `Find official pages for individual ${item.category} listings that are open on ${options.now.toISOString().slice(0, 10)}. Each should be free, remote, and open worldwide.`,
            ...(item.site ? { site: item.site } : {}),
            mode: "pro",
            max_results: 10,
            snippet_max_length: 500,
            disable_cards: true,
            exclude_domains: ["x.com", "twitter.com", "linkedin.com", "instagram.com", "tiktok.com", "facebook.com"],
          },
          { fetchImpl, recorder: options.recorder, sessionId, budget },
        );
        for (const result of results) {
          if (!result.url) continue;
          consider(item.category, result.title ?? result.url, result.url, item.query, result.snippet ?? null);
        }
      } catch {
        budget.stop("search-failed");
        break;
      }
    }

    const toFetch = [...found.values()].filter((item) => item.status !== "rejected").slice(0, budget.fetchCap);
    for (let index = 0; index < toFetch.length; index += 20) {
      if (Date.now() >= deadline || budget.stopped) break;
      const batch = toFetch.slice(index, index + 20);
      if (!budget.canFetch(batch.length)) break;
      try {
        const results = await keenableFetch(options.apiKey, batch.map((item) => item.url), {
          fetchImpl,
          recorder: options.recorder,
          sessionId,
          budget,
          schema: PRESCREEN_SCHEMA,
          prompt:
            "Determine whether this specific opportunity is open, free to enter, fully remote, and open worldwide. Extract only facts stated on the page. Use null when the page does not say.",
        });
        results.forEach((result: KeenableFetchResult, offset: number) => {
          const candidate = batch[offset];
          if (!candidate) return;
          if (result.error || result.status === "error") {
            candidate.status = "pending";
            candidate.reason = "fetch-failed";
            return;
          }
          const finalUrl = result.url ? canonicalListingUrl(result.url) : candidate.url;
          if (finalUrl && finalUrl !== candidate.url && isDiscoverableUrl(finalUrl)) {
            found.delete(candidate.url);
            candidate.url = finalUrl;
            found.set(finalUrl, candidate);
          }
          candidate.screen = result.structured ?? null;
          candidate.screenText = [candidate.snippet, result.content, structuredText(result.structured)]
            .filter(Boolean)
            .join("\n");
          const screened = screenCandidate({
            category: candidate.category,
            text: candidate.screenText ?? "",
            structured: candidate.screen,
            now: options.now,
          });
          candidate.status = screened.status;
          candidate.reason = screened.reason;
          const screenedName = typeof result.structured?.name === "string" ? result.structured.name : null;
          candidate.name = usableName(screenedName, candidate.name);
        });
      } catch {
        break;
      }
    }
  }

  return { candidates: [...found.values()], budget };
}

export function publishableDiscovery(listing: Listing, evidence: string, now: Date): boolean {
  if (listing.deadline && isExpired(listing.deadline, now)) return false;
  if (listing.format === "in_person") return false;
  const blob = [
    evidence,
    listing.eligibility ?? "",
    listing.requirements ?? "",
    listing.rewardText,
    listing.format === "remote" ? "remote" : "",
    listing.region === "worldwide" ? "worldwide" : "",
    listing.eligibilityScope === "include" ? "eligible countries" : "",
    listing.deadline ? "open" : "",
    listing.deadlineKind === "rolling" ? "rolling" : "",
  ].join("\n");
  const screened = screenCandidate({
    category: listing.category,
    text: blob,
    structured: {
      entry_cost: FREE.test(blob) ? "free" : null,
      location_and_eligibility: listing.eligibility,
      status_evidence: evidence,
    },
    now,
    requireConfirmation: true,
  });
  if (screened.status !== "ready") return false;
  if (listing.category !== "ambassador" && !listing.deadline && listing.deadlineKind !== "rolling") {
    return OPEN.test(blob);
  }
  return true;
}

export function conservativeDiscoveredListing(listing: Listing, evidence: string): Listing {
  const rewardUsd = conservativeRewardUsd(
    [listing.rewardText, listing.rewardNote].filter(Boolean).join(" "),
    evidence,
  );
  if (listing.rewardUsd == null) return { ...listing, rewardUsd };
  if (rewardUsd == null || rewardUsd !== listing.rewardUsd) {
    return { ...listing, rewardUsd: null };
  }
  return listing;
}
