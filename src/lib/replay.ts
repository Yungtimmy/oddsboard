import { applyCuratedPatches } from "./curated-overrides";
import { applyEnrichment, pagesFromMarkdown } from "./enrich";
import { CURATION_VERSION } from "./launch-fixes";
import { mergeEnrichmentDocs, secondaryRulesUrl, usableDoc } from "./enrich-run";
import { applyCheckedDoc, dropExpired, withListingDefaults } from "./refresh";
import { docsFromRawEvents } from "./raw-log";
import { preferPublicCounts } from "./public-counts";
import type { FirecrawlDoc } from "./firecrawl";
import type { RawFirecrawlEvent } from "./firecrawl";
import type { FieldReview, Snapshot } from "./types";

function docUrl(doc: FirecrawlDoc): string {
  return doc.metadata?.sourceURL ?? doc.metadata?.url ?? "";
}

export async function replayRawRefresh(options: {
  previous: Snapshot;
  events: RawFirecrawlEvent[];
  now?: Date;
  enrichPublicCounts?: boolean;
  fetchImpl?: typeof fetch;
}): Promise<{ snapshot: Snapshot; reviews: FieldReview[] }> {
  const now = options.now ?? new Date();
  const observedAt = now.toISOString();
  const docs = docsFromRawEvents(options.events) as FirecrawlDoc[];
  const byUrl = new Map(docs.map((doc) => [docUrl(doc), doc]));
  const listings = [];
  const reviews: FieldReview[] = [];
  const enrich = options.enrichPublicCounts === true;

  for (const listing of dropExpired(applyCuratedPatches(options.previous.listings.map(withListingDefaults)), now)) {
    const doc = byUrl.get(listing.url);
    if (!doc) {
      const next = enrich
        ? await preferPublicCounts(listing, observedAt, options.fetchImpl, reviews)
        : listing;
      listings.push(next);
      continue;
    }
    const applied = await applyCheckedDoc(listing, doc, observedAt, {
      enrichPublicCounts: enrich,
      fetchImpl: options.fetchImpl,
      reviews,
    });
    const rulesUrl = secondaryRulesUrl(listing.url, doc);
    const rulesDoc = rulesUrl ? byUrl.get(rulesUrl) : undefined;
    if (!rulesDoc || !usableDoc(rulesDoc) || !rulesUrl) {
      listings.push(applied.listing);
      continue;
    }
    const pages = [
      ...pagesFromMarkdown(listing.url, doc.markdown ?? null),
      ...pagesFromMarkdown(rulesUrl, rulesDoc.markdown ?? null),
    ];
    listings.push(applyEnrichment(applied.listing, mergeEnrichmentDocs(doc, rulesDoc), pages));
  }

  return {
    snapshot: {
      ...options.previous,
      kind: "firecrawl",
      generatedAt: observedAt,
      lastCheckedAt: observedAt,
      countsObservedAt: observedAt,
      notice:
        "Replayed from saved Firecrawl responses. Curated prize, deadline, name and category values were kept. Counts and eligibility were updated from public APIs where those APIs published them.",
      curationVersion: Math.max(options.previous.curationVersion ?? 0, CURATION_VERSION),
      listings: applyCuratedPatches(dropExpired(listings, now)),
    },
    reviews,
  };
}
