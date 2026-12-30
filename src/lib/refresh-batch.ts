import { CreditBudget, creditCapFromEnv, JSON_PAGE_CREDITS, selectRefreshTargets } from "./budget";
import { loadKeenableMonthUsage, loadRejectedUrls, saveDiscoveryState, saveKeenableMonthUsage } from "./candidate-store";
import {
  candidateListing,
  conservativeDiscoveredListing,
  discoverCandidates,
  publishableDiscovery,
  selectCandidateSlots,
  type DiscoveryCandidate,
} from "./discover";
import { collectBatchResults, startBatchScrape, type FirecrawlDoc, type FirecrawlRecorder } from "./firecrawl";
import { keenableApiKey, KeenableBudget, type KeenableRecorder } from "./keenable";
import { applyCuratedPatches } from "./curated-overrides";
import { preferPublicCounts } from "./public-counts";
import { applyCheckedDoc, dropExpired, followRulesPage, runRefresh, withListingDefaults, type RefreshResult } from "./refresh";
import { createFirecrawlClient } from "./firecrawl";
import { onlyMainContentFor } from "./sources";
import type { Category, FieldReview, Listing, Snapshot } from "./types";

function docUrl(doc: FirecrawlDoc): string {
  return doc.metadata?.sourceURL ?? doc.metadata?.url ?? "";
}

function publishDiscovered(
  listing: Listing,
  discoveredIds: Set<string>,
  evidence: Map<string, string>,
  now: Date,
  extracted: boolean,
): Listing | null {
  if (!discoveredIds.has(listing.id)) return listing;
  if (!extracted) return null;
  const text = `${evidence.get(listing.id) ?? ""}\n${listing.rewardText}\n${listing.eligibility ?? ""}\n${listing.requirements ?? ""}`;
  if (!publishableDiscovery(listing, text, now)) return null;
  return conservativeDiscoveredListing(listing, text);
}

function withoutUnpublishedDiscoveries(listings: Listing[], discoveredIds: Set<string>, publishedIds: Set<string>): Listing[] {
  return listings.filter((listing) => !discoveredIds.has(listing.id) || publishedIds.has(listing.id));
}

export async function runProductionRefresh(options: {
  previous: Snapshot;
  apiKey: string;
  now?: Date;
  timeBudgetMs?: number;
  discoveryTimeBudgetMs?: number;
  creditCap?: number;
  fetchImpl?: typeof fetch;
  recorder?: FirecrawlRecorder;
  keenableKey?: string;
  keenableRecorder?: KeenableRecorder;
  enrichPublicCounts?: boolean;
  discover?: boolean;
}): Promise<RefreshResult> {
  const now = options.now ?? new Date();
  const observedAt = now.toISOString();
  const cap = options.creditCap ?? creditCapFromEnv();
  const budget = new CreditBudget(cap);
  const previousListings = dropExpired(applyCuratedPatches(options.previous.listings.map(withListingDefaults)), now);
  const discoveredIds = new Set<string>();
  const publishedIds = new Set<string>();
  const discoveryEvidence = new Map<string, string>();
  const keenableKey = options.keenableKey ?? keenableApiKey();
  const shouldDiscover = options.discover ?? Boolean(keenableKey);
  let discovered: DiscoveryCandidate[] = [];

  if (shouldDiscover && keenableKey) {
    try {
      const rejected = await loadRejectedUrls();
      const month = await loadKeenableMonthUsage(now);
      const keenableBudget = new KeenableBudget(undefined, undefined, month);
      const found = await discoverCandidates({
        listings: previousListings,
        rejectedUrls: rejected,
        now,
        apiKey: keenableKey,
        fetchImpl: options.fetchImpl,
        recorder: options.keenableRecorder,
        timeBudgetMs: options.discoveryTimeBudgetMs,
        budget: keenableBudget,
      });
      discovered = found.candidates;
      await saveDiscoveryState(discovered).catch(() => undefined);
      const usage = keenableBudget.monthUsage();
      if (usage) await saveKeenableMonthUsage(usage).catch(() => undefined);
    } catch {
      discovered = [];
    }
  }

  const queued = selectCandidateSlots(discovered);
  const reservedCandidatePages = queued.length;
  const { targets: existingTargets, skipped } = selectRefreshTargets(
    previousListings,
    Math.max(0, cap - reservedCandidatePages * JSON_PAGE_CREDITS),
  );
  const candidateTargets = queued.map((item) => {
    const listing = candidateListing(item);
    discoveredIds.add(listing.id);
    discoveryEvidence.set(listing.id, item.screenText ?? item.snippet ?? "");
    return { listing, scrapeUrl: listing.url };
  });
  const targets = [...existingTargets, ...candidateTargets];
  const enrich = options.enrichPublicCounts !== false;
  const fetchImpl = options.fetchImpl ?? fetch;

  const updated = new Map(previousListings.map((listing) => [listing.id, listing]));
  for (const target of candidateTargets) updated.set(target.listing.id, target.listing);
  const reviews: FieldReview[] = [];
  if (enrich) {
    for (const listing of previousListings) {
      updated.set(listing.id, await preferPublicCounts(listing, observedAt, fetchImpl, reviews));
    }
  }

  const finish = (listings: Listing[], extra: Omit<RefreshResult, "snapshot" | "reviews"> & { reviews?: FieldReview[] }): RefreshResult => ({
    snapshot: {
      ...options.previous,
      listings: applyCuratedPatches(dropExpired(withoutUnpublishedDiscoveries(listings, discoveredIds, publishedIds), now)),
    },
    creditsUsed: extra.creditsUsed,
    scraped: extra.scraped,
    failed: extra.failed,
    skipped: extra.skipped,
    keptPrevious: extra.keptPrevious,
    reviews: extra.reviews ?? reviews,
  });

  if (targets.length === 0) {
    return finish([...updated.values()], {
      creditsUsed: 0,
      scraped: 0,
      failed: 0,
      skipped: skipped.length,
      keptPrevious: true,
    });
  }

  const started = Date.now();
  const timeBudget = options.timeBudgetMs ?? 240_000;
  const deadlineMs = started + timeBudget;
  const groups = new Map<string, typeof targets>();
  for (const target of targets) {
    const key = `${target.listing.category}:${onlyMainContentFor(target.scrapeUrl) ? "main" : "full"}`;
    const list = groups.get(key) ?? [];
    list.push(target);
    groups.set(key, list);
  }

  let scraped = 0;
  let failed = 0;
  const leftover: typeof targets = [];

  for (const [, group] of groups) {
    if (Date.now() >= deadlineMs) {
      leftover.push(...group);
      continue;
    }
    const reserved = group.length * JSON_PAGE_CREDITS;
    if (!budget.reserve(reserved)) {
      leftover.push(...group);
      continue;
    }

    let submitted = false;
    try {
      const category = group[0].listing.category as Category;
      const id = await startBatchScrape(
        options.apiKey,
        group.map((item) => item.scrapeUrl),
        category,
        fetchImpl,
        options.recorder,
      );
      submitted = true;
      const job = await collectBatchResults(options.apiKey, id, {
        fetchImpl,
        recorder: options.recorder,
        deadlineMs,
      });
      budget.settle(reserved, job.creditsUsed);

      if (job.status === "failed" || job.status === "cancelled" || job.status === "timeout") {
        failed += group.length;
        for (const target of group) {
          if (discoveredIds.has(target.listing.id)) updated.delete(target.listing.id);
        }
        continue;
      }

      const byUrl = new Map(job.data.map((doc) => [docUrl(doc), doc]));
      for (const target of group) {
        const doc = byUrl.get(target.scrapeUrl) ?? byUrl.get(target.listing.url);
        const current = updated.get(target.listing.id) ?? target.listing;
        const applied = await applyCheckedDoc(current, doc, observedAt, {
          enrichPublicCounts: enrich,
          fetchImpl,
          reviews,
        });
        const enriched =
          applied.ok && doc
            ? await followRulesPage(applied.listing, doc, {
                client: createFirecrawlClient(options.apiKey, fetchImpl, options.recorder),
                budget,
                observedAt,
              })
            : applied.listing;
        const published = publishDiscovered(enriched, discoveredIds, discoveryEvidence, now, applied.ok);
        if (published) {
          updated.set(target.listing.id, published);
          if (discoveredIds.has(target.listing.id)) publishedIds.add(target.listing.id);
        } else {
          updated.delete(target.listing.id);
        }
        if (applied.ok && published) scraped += 1;
        else failed += 1;
      }
    } catch {
      if (submitted) budget.settle(reserved, reserved);
      else budget.settle(reserved, 0);
      failed += group.length;
      for (const target of group) {
        if (discoveredIds.has(target.listing.id)) updated.delete(target.listing.id);
      }
    }
  }

  if (leftover.length > 0 && budget.remaining() >= JSON_PAGE_CREDITS && Date.now() < deadlineMs) {
    const sequentialListings = withoutUnpublishedDiscoveries([...updated.values()], discoveredIds, publishedIds);
    for (const target of leftover) {
      if (discoveredIds.has(target.listing.id) && !sequentialListings.some((listing) => listing.id === target.listing.id)) {
        sequentialListings.push(updated.get(target.listing.id) ?? target.listing);
      }
    }
    const sequential = await runRefresh({
      previous: {
        ...options.previous,
        listings: sequentialListings,
      },
      apiKey: options.apiKey,
      now,
      client: undefined,
      creditCap: cap,
      budget,
      timeBudgetMs: Math.max(5_000, deadlineMs - Date.now()),
      enrichPublicCounts: enrich,
      fetchImpl,
      recorder: options.recorder,
    });
    const publishedSequential = sequential.snapshot.listings.map((listing) => {
      if (!discoveredIds.has(listing.id)) return listing;
      const published = publishDiscovered(
        listing,
        discoveredIds,
        discoveryEvidence,
        now,
        listing.checkedByFirecrawl,
      );
      if (published) publishedIds.add(listing.id);
      return published;
    }).filter((listing): listing is Listing => listing != null);
    return {
      snapshot: {
        ...sequential.snapshot,
        listings: applyCuratedPatches(dropExpired(publishedSequential, now)),
      },
      skipped: skipped.length,
      failed: failed + sequential.failed,
      scraped: scraped + sequential.scraped,
      creditsUsed: budget.used,
      keptPrevious: scraped + sequential.scraped === 0,
      reviews: [...reviews, ...sequential.reviews],
    };
  }

  if (scraped === 0) {
    return finish([...updated.values()], {
      creditsUsed: budget.used,
      scraped,
      failed,
      skipped: skipped.length,
      keptPrevious: true,
    });
  }

  return {
    snapshot: {
      version: 1,
      curationVersion: 2,
      kind: "firecrawl",
      generatedAt: observedAt,
      lastCheckedAt: observedAt,
      countsObservedAt: observedAt,
      notice:
        "Listings marked checked were successfully extracted by Firecrawl. Counts appear only when the source published them.",
      listings: applyCuratedPatches(dropExpired(withoutUnpublishedDiscoveries([...updated.values()], discoveredIds, publishedIds), now)),
    },
    creditsUsed: budget.used,
    scraped,
    failed,
    skipped: skipped.length,
    keptPrevious: false,
    reviews,
  };
}
