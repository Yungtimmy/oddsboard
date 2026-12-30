import { isPdfUrl, isSkippedHost, prefersCountHost, scrapeUrlFor } from "./sources";
import type { Category, Listing } from "./types";

export const JSON_PAGE_CREDITS = 5;

export interface RefreshTarget {
  listing: Listing;
  scrapeUrl: string;
}

const CATEGORY_ORDER: Category[] = ["hackathon", "bounty", "ambassador"];

export function creditCapFromEnv(env: NodeJS.ProcessEnv = process.env): number {
  const raw = env.REFRESH_CREDIT_CAP;
  const parsed = raw ? Number(raw) : 150;
  if (!Number.isFinite(parsed) || parsed <= 0) return 150;
  return Math.floor(parsed);
}

export function maxPagesForCap(cap: number): number {
  return Math.max(0, Math.floor(cap / JSON_PAGE_CREDITS));
}

export class CreditBudget {
  used = 0;

  constructor(readonly cap: number) {}

  remaining(): number {
    return Math.max(0, this.cap - this.used);
  }

  canReserve(credits: number): boolean {
    return credits > 0 && this.used + credits <= this.cap;
  }

  reserve(credits: number): boolean {
    if (!this.canReserve(credits)) return false;
    this.used += credits;
    return true;
  }

  settle(reserved: number, reported?: number | null): void {
    if (reported == null || !Number.isFinite(reported) || reported < 0) return;
    this.used = Math.max(0, this.used - reserved + reported);
  }
}

function eligibleTargets(listings: Listing[]): {
  eligible: RefreshTarget[];
  skipped: { url: string; reason: string }[];
} {
  const skipped: { url: string; reason: string }[] = [];
  const eligible: RefreshTarget[] = [];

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
    eligible.push({ listing, scrapeUrl });
  }

  return { eligible, skipped };
}

function rotateSort(a: RefreshTarget, b: RefreshTarget): number {
  const aChecked = a.listing.checkedAt ?? (a.listing.checkedByFirecrawl ? "9999" : "");
  const bChecked = b.listing.checkedAt ?? (b.listing.checkedByFirecrawl ? "9999" : "");
  if (aChecked !== bChecked) return aChecked.localeCompare(bChecked);
  const aCount = prefersCountHost(a.scrapeUrl) ? 0 : 1;
  const bCount = prefersCountHost(b.scrapeUrl) ? 0 : 1;
  if (aCount !== bCount) return aCount - bCount;
  return a.listing.name.localeCompare(b.listing.name);
}

export function categoryQuotas(limit: number): Record<Category, number> {
  const base = Math.floor(limit / 3);
  const remainder = limit - base * 3;
  return {
    hackathon: base + (remainder > 0 ? 1 : 0),
    bounty: base + (remainder > 1 ? 1 : 0),
    ambassador: base,
  };
}

export function selectRefreshTargets(listings: Listing[], cap: number): {
  targets: RefreshTarget[];
  skipped: { url: string; reason: string }[];
} {
  const { eligible, skipped } = eligibleTargets(listings);
  const limit = maxPagesForCap(cap);
  const quotas = categoryQuotas(limit);
  const selected: RefreshTarget[] = [];
  const leftovers: RefreshTarget[] = [];

  for (const category of CATEGORY_ORDER) {
    const group = eligible.filter((item) => item.listing.category === category).sort(rotateSort);
    selected.push(...group.slice(0, quotas[category]));
    leftovers.push(...group.slice(quotas[category]));
  }

  leftovers.sort(rotateSort);
  for (const item of leftovers) {
    if (selected.length >= limit) break;
    selected.push(item);
  }

  return { targets: selected.slice(0, limit), skipped };
}
