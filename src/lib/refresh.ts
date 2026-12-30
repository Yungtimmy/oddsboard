import { CreditBudget, creditCapFromEnv, JSON_PAGE_CREDITS, selectRefreshTargets } from "./budget";
import { isExpired } from "./deadline";
import { applyEnrichment, pagesFromMarkdown, type PageText } from "./enrich";
import { mergeEnrichmentDocs, secondaryRulesUrl, usableDoc } from "./enrich-run";
import { extractionFailureReason } from "./extract";
import {
  createFirecrawlClient,
  type FirecrawlClient,
  type FirecrawlDoc,
  type FirecrawlRecorder,
} from "./firecrawl";
import { applyCuratedPatches } from "./curated-overrides";
import { CURATION_VERSION } from "./launch-fixes";
import { withListingDefaults } from "./listing-defaults";
import { applyExtraction } from "./normalize";
import { preferPublicCounts } from "./public-counts";
import type { FieldReview, Listing, Snapshot } from "./types";

export { withListingDefaults };

export interface RefreshResult {
  snapshot: Snapshot;
  creditsUsed: number;
  scraped: number;
  failed: number;
  skipped: number;
  keptPrevious: boolean;
  reviews: FieldReview[];
}

export interface RefreshOptions {
  previous: Snapshot;
  apiKey: string;
  now?: Date;
  creditCap?: number;
  client?: FirecrawlClient;
  timeBudgetMs?: number;
  enrichPublicCounts?: boolean;
  fetchImpl?: typeof fetch;
  recorder?: FirecrawlRecorder;
  budget?: CreditBudget;
}

export function dropExpired(listings: Listing[], now: Date): Listing[] {
  return listings.filter((listing) => !isExpired(listing.deadline, now));
}

export async function applyCheckedDoc(
  listing: Listing,
  doc: Parameters<typeof extractionFailureReason>[0],
  observedAt: string,
  options: {
    enrichPublicCounts: boolean;
    fetchImpl?: typeof fetch;
    reviews?: FieldReview[];
    pages?: PageText[];
  },
): Promise<{ listing: Listing; ok: boolean }> {
  const reason = extractionFailureReason(doc);
  const pages = options.pages ?? pagesFromMarkdown(listing.url, doc && "markdown" in doc ? doc.markdown : null);
  if (reason || !doc?.json) {
    const kept = options.enrichPublicCounts
      ? await preferPublicCounts(listing, observedAt, options.fetchImpl, options.reviews)
      : listing;
    return { listing: kept, ok: false };
  }
  let next = applyExtraction(listing, doc.json, observedAt, options.reviews);
  next = applyEnrichment(next, doc.json, pages);
  if (options.enrichPublicCounts) {
    next = await preferPublicCounts(next, observedAt, options.fetchImpl, options.reviews);
  }
  return { listing: next, ok: true };
}

export async function followRulesPage(
  listing: Listing,
  doc: FirecrawlDoc,
  options: {
    client: FirecrawlClient;
    budget: CreditBudget;
    observedAt: string;
  },
): Promise<Listing> {
  const target = secondaryRulesUrl(listing.url, doc);
  if (!target) return listing;
  if (!options.budget.reserve(JSON_PAGE_CREDITS)) return listing;
  try {
    const rulesDoc = await options.client.scrapeJson(target, listing.category);
    if (!usableDoc(rulesDoc)) return listing;
    const pages = [
      ...pagesFromMarkdown(listing.url, doc.markdown ?? null),
      ...pagesFromMarkdown(target, rulesDoc.markdown ?? null),
    ];
    return applyEnrichment(listing, mergeEnrichmentDocs(doc, rulesDoc), pages);
  } catch {
    return listing;
  }
}

export async function runRefresh(options: RefreshOptions): Promise<RefreshResult> {
  const now = options.now ?? new Date();
  const observedAt = now.toISOString();
  const cap = options.creditCap ?? creditCapFromEnv();
  const budget = options.budget ?? new CreditBudget(cap);
  const client =
    options.client ?? createFirecrawlClient(options.apiKey, options.fetchImpl ?? fetch, options.recorder);
  const previousListings = dropExpired(applyCuratedPatches(options.previous.listings.map(withListingDefaults)), now);
  const { targets, skipped } = selectRefreshTargets(previousListings, budget.remaining());
  const started = Date.now();
  const timeBudget = options.timeBudgetMs ?? 240_000;
  const enrich = options.enrichPublicCounts !== false;

  const updated = new Map(previousListings.map((listing) => [listing.id, listing]));
  const reviews: FieldReview[] = [];
  let scraped = 0;
  let failed = 0;

  for (const listing of previousListings) {
    if (!enrich) break;
    if (listing.category === "hackathon" || listing.category === "bounty") {
      updated.set(listing.id, await preferPublicCounts(listing, observedAt, options.fetchImpl, reviews));
    }
  }

  for (const target of targets) {
    if (Date.now() - started > timeBudget) break;
    if (!budget.reserve(JSON_PAGE_CREDITS)) break;
    try {
      const doc = await client.scrapeJson(target.scrapeUrl, target.listing.category);
      const current = updated.get(target.listing.id) ?? target.listing;
      const applied = await applyCheckedDoc(current, doc, observedAt, {
        enrichPublicCounts: enrich,
        fetchImpl: options.fetchImpl,
        reviews,
      });
      const enriched = applied.ok
        ? await followRulesPage(applied.listing, doc, { client, budget, observedAt })
        : applied.listing;
      updated.set(target.listing.id, enriched);
      if (applied.ok) scraped += 1;
      else failed += 1;
    } catch {
      failed += 1;
    }
  }

  if (scraped === 0) {
    return {
      snapshot: {
        ...options.previous,
        curationVersion: Math.max(options.previous.curationVersion ?? 0, CURATION_VERSION),
        listings: applyCuratedPatches([...updated.values()]),
      },
      creditsUsed: budget.used,
      scraped,
      failed,
      skipped: skipped.length,
      keptPrevious: true,
      reviews,
    };
  }

  const listings = dropExpired([...updated.values()], now);
  const snapshot: Snapshot = {
    version: 1,
    curationVersion: Math.max(options.previous.curationVersion ?? 0, CURATION_VERSION),
    kind: "firecrawl",
    listings: applyCuratedPatches(listings),
    generatedAt: observedAt,
    lastCheckedAt: observedAt,
    countsObservedAt: observedAt,
    notice:
      "Listings marked checked were successfully extracted by Firecrawl. Counts appear only when the source published them.",
  };

  return {
    snapshot,
    creditsUsed: budget.used,
    scraped,
    failed,
    skipped: skipped.length,
    keptPrevious: false,
    reviews,
  };
}

export function shouldRefresh(snapshot: Snapshot, now: Date, intervalHours: number): boolean {
  if (!snapshot.lastCheckedAt) return true;
  const last = new Date(snapshot.lastCheckedAt).getTime();
  if (Number.isNaN(last)) return true;
  return now.getTime() - last >= intervalHours * 3_600_000;
}

export function refreshIntervalHours(env: NodeJS.ProcessEnv = process.env): number {
  const raw = env.REFRESH_INTERVAL_HOURS;
  const parsed = raw ? Number(raw) : 168;
  if (!Number.isFinite(parsed) || parsed <= 0) return 168;
  return parsed;
}
