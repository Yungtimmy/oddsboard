import { CreditBudget, JSON_PAGE_CREDITS } from "./budget";
import { applyCuratedPatches } from "./curated-overrides";
import { applyEnrichment, pagesFromMarkdown } from "./enrich";
import { createFirecrawlClient, type FirecrawlClient, type FirecrawlDoc, type FirecrawlRecorder } from "./firecrawl";
import { withListingDefaults } from "./listing-defaults";
import { dropExpired } from "./refresh";
import { isUsefulSecondaryUrl, rulesUrlFor } from "./rules-link";
import { isPdfUrl, isSkippedHost, scrapeUrlFor } from "./sources";
import type { Listing, Snapshot } from "./types";

export interface EnrichResult {
  snapshot: Snapshot;
  creditsUsed: number;
  scraped: number;
  failed: number;
  skipped: number;
  rulesFollowed: number;
}

export function enrichTargets(listings: Listing[]): {
  targets: { listing: Listing; scrapeUrl: string }[];
  skipped: { url: string; reason: string }[];
} {
  const targets: { listing: Listing; scrapeUrl: string }[] = [];
  const skipped: { url: string; reason: string }[] = [];
  for (const listing of listings) {
    const scrapeUrl = scrapeUrlFor(listing.url);
    if (isPdfUrl(scrapeUrl) || isPdfUrl(listing.url)) {
      skipped.push({ url: listing.url, reason: "pdf" });
      continue;
    }
    if (isSkippedHost(scrapeUrl) || isSkippedHost(listing.url)) {
      skipped.push({ url: listing.url, reason: "provider-billed-or-skipped-host" });
      continue;
    }
    targets.push({ listing, scrapeUrl });
  }
  return { targets, skipped };
}

export function expectedEnrichCredits(listings: Listing[]): number {
  const { targets } = enrichTargets(listings);
  const rules = targets.filter((item) => rulesUrlFor(item.scrapeUrl, null)).length;
  return (targets.length + rules) * JSON_PAGE_CREDITS;
}

function urlKey(url: string): string {
  try {
    const parsed = new URL(url);
    parsed.hash = "";
    return parsed.toString().replace(/\/$/, "");
  } catch {
    return url.replace(/\/$/, "");
  }
}

export function usableDoc(doc: FirecrawlDoc | null | undefined): boolean {
  if (!doc) return false;
  const status = doc.metadata?.statusCode;
  if (typeof status === "number" && status >= 400) return false;
  const markdown = doc.markdown?.trim() ?? "";
  if (markdown.length < 200) return false;
  if (markdown.length < 800 && /page not found|404 not found|sign in to continue/i.test(markdown)) return false;
  return true;
}

function isEmptyValue(value: unknown): boolean {
  if (value == null) return true;
  if (typeof value === "string") return value.trim() === "";
  if (Array.isArray(value)) return value.length === 0;
  return false;
}

const COUNTRY_FIELDS = ["eligibility_scope", "include_countries", "include_regions", "exclude_countries", "eligibility", "eligibility_evidence"];

export function mergeEnrichmentDocs(primary: FirecrawlDoc, rules: FirecrawlDoc | null): Record<string, unknown> {
  const out: Record<string, unknown> = { ...(primary.json ?? {}) };
  const secondary = rules?.json ?? {};
  const primaryScope = out.eligibility_scope;
  const secondaryScope = secondary.eligibility_scope;
  const takeSecondaryCountries = isEmptyValue(primaryScope) && !isEmptyValue(secondaryScope);

  for (const [key, value] of Object.entries(secondary)) {
    if (key === "catches") {
      const left = Array.isArray(out.catches) ? out.catches : [];
      const right = Array.isArray(value) ? value : [];
      out.catches = [...left, ...right];
      continue;
    }
    if (COUNTRY_FIELDS.includes(key)) {
      if (takeSecondaryCountries && !isEmptyValue(value)) out[key] = value;
      continue;
    }
    if (isEmptyValue(value)) continue;
    if (isEmptyValue(out[key])) out[key] = value;
  }
  return out;
}

export function secondaryRulesUrl(listingUrl: string, doc: FirecrawlDoc): string | null {
  const fromPage = rulesUrlFor(listingUrl, doc.markdown ?? null);
  if (fromPage && isUsefulSecondaryUrl(listingUrl, fromPage)) return fromPage;
  const extracted = typeof doc.json?.rules_url === "string" ? doc.json.rules_url : null;
  if (extracted && isUsefulSecondaryUrl(listingUrl, extracted)) return extracted;
  return null;
}

export async function runEnrichment(options: {
  previous: Snapshot;
  apiKey: string;
  creditCap: number;
  now?: Date;
  client?: FirecrawlClient;
  fetchImpl?: typeof fetch;
  recorder?: FirecrawlRecorder;
}): Promise<EnrichResult> {
  const now = options.now ?? new Date();
  const budget = new CreditBudget(options.creditCap);
  const client = options.client ?? createFirecrawlClient(options.apiKey, options.fetchImpl ?? fetch, options.recorder);
  const listings = dropExpired(options.previous.listings.map(withListingDefaults), now);
  const { targets, skipped } = enrichTargets(listings);
  const updated = new Map(listings.map((listing) => [listing.id, listing]));
  let scraped = 0;
  let failed = 0;
  let rulesFollowed = 0;

  for (const target of targets) {
    if (!budget.reserve(JSON_PAGE_CREDITS)) break;
    try {
      const doc = await client.scrapeJson(target.scrapeUrl, target.listing.category);
      if (!usableDoc(doc)) {
        failed += 1;
        continue;
      }
      const pages = pagesFromMarkdown(target.scrapeUrl, doc.markdown ?? null);
      let rulesDoc: FirecrawlDoc | null = null;
      const rulesUrl = secondaryRulesUrl(target.scrapeUrl, doc);
      if (rulesUrl && budget.reserve(JSON_PAGE_CREDITS)) {
        try {
          const fetched = await client.scrapeJson(rulesUrl, target.listing.category);
          if (usableDoc(fetched)) {
            rulesDoc = fetched;
            pages.push(...pagesFromMarkdown(rulesUrl, fetched.markdown ?? null));
            rulesFollowed += 1;
          }
        } catch {
          rulesDoc = null;
        }
      }
      const current = updated.get(target.listing.id) ?? target.listing;
      updated.set(target.listing.id, applyEnrichment(current, mergeEnrichmentDocs(doc, rulesDoc), pages));
      scraped += 1;
    } catch {
      failed += 1;
    }
  }

  return {
    snapshot: {
      ...options.previous,
      generatedAt: now.toISOString(),
      listings: applyCuratedPatches(dropExpired([...updated.values()], now)),
      notice:
        "Eligibility, cash, catches and receipts were read from source pages. Curated prize, deadline and name values were kept.",
    },
    creditsUsed: budget.used,
    scraped,
    failed,
    skipped: skipped.length,
    rulesFollowed,
  };
}

export function replayEnrichment(options: {
  previous: Snapshot;
  docs: FirecrawlDoc[];
  now?: Date;
}): Snapshot {
  const now = options.now ?? new Date();
  const byUrl = new Map<string, FirecrawlDoc>();
  for (const doc of options.docs) {
    const url = doc.metadata?.sourceURL ?? doc.metadata?.url;
    if (url) {
      byUrl.set(url, doc);
      byUrl.set(urlKey(url), doc);
    }
  }
  const listings = dropExpired(options.previous.listings.map(withListingDefaults), now).map((listing) => {
    const scrapeUrl = scrapeUrlFor(listing.url);
    const doc = byUrl.get(scrapeUrl) ?? byUrl.get(listing.url) ?? byUrl.get(urlKey(scrapeUrl)) ?? byUrl.get(urlKey(listing.url));
    if (!doc || !usableDoc(doc)) return listing;
    const pages = pagesFromMarkdown(scrapeUrl, doc.markdown ?? null);
    const rulesUrl = secondaryRulesUrl(scrapeUrl, doc);
    const rulesDoc = rulesUrl ? byUrl.get(rulesUrl) ?? byUrl.get(urlKey(rulesUrl)) : undefined;
    const usableRules = rulesDoc && usableDoc(rulesDoc) ? rulesDoc : null;
    if (usableRules && rulesUrl) pages.push(...pagesFromMarkdown(rulesUrl, usableRules.markdown ?? null));
    return applyEnrichment(listing, mergeEnrichmentDocs(doc, usableRules), pages);
  });
  return {
    ...options.previous,
    generatedAt: now.toISOString(),
    listings: applyCuratedPatches(listings),
  };
}
