import type { Listing } from "./types";

export interface RankedListing extends Listing {
  odds: number | null;
  rankable: boolean;
  unrankedReason: string | null;
}

export function unrankedReason(listing: Listing): string | null {
  if (listing.count == null) {
    return listing.category === "bounty"
      ? "Submission count not published"
      : "Entrant count not published";
  }
  if (listing.count === 0) {
    return listing.category === "bounty"
      ? "Zero submissions, so reward per submission cannot be worked out"
      : "Zero entrants, so prize per entrant cannot be worked out";
  }
  if (listing.sharedPool) {
    return "Pool is shared rather than awarded to places";
  }
  if (listing.rewardUsd == null) {
    return listing.count != null ? "No USD-comparable total" : "Cannot rank";
  }
  return null;
}

export function withOdds(listing: Listing): RankedListing {
  const reason = unrankedReason(listing);
  const rankable = reason == null && listing.rewardUsd != null && listing.count != null && listing.count > 0;
  return {
    ...listing,
    rankable,
    unrankedReason: reason,
    odds: rankable && listing.rewardUsd != null && listing.count ? listing.rewardUsd / listing.count : null,
  };
}

export function splitRanked(listings: Listing[]): {
  ranked: RankedListing[];
  unranked: RankedListing[];
} {
  const rows = listings.map(withOdds);
  const ranked = rows
    .filter((row) => row.rankable)
    .sort((a, b) => (b.odds ?? 0) - (a.odds ?? 0) || a.name.localeCompare(b.name));
  const unranked = rows
    .filter((row) => !row.rankable)
    .sort((a, b) => deadlineSort(a, b));
  return { ranked, unranked };
}

export function deadlineSort(a: Listing, b: Listing): number {
  if (a.deadline && b.deadline) return new Date(a.deadline).getTime() - new Date(b.deadline).getTime();
  if (a.deadline) return -1;
  if (b.deadline) return 1;
  return a.name.localeCompare(b.name);
}

export function sortRanked(
  rows: RankedListing[],
  sort: string,
): RankedListing[] {
  const copy = [...rows];
  if (sort === "pool" || sort === "reward") {
    copy.sort((a, b) => (b.rewardUsd ?? -1) - (a.rewardUsd ?? -1) || a.name.localeCompare(b.name));
  } else if (sort === "due") {
    copy.sort(deadlineSort);
  } else {
    copy.sort((a, b) => (b.odds ?? -1) - (a.odds ?? -1) || a.name.localeCompare(b.name));
  }
  return copy;
}

export function sortUnranked(rows: RankedListing[], sort: string): RankedListing[] {
  const copy = [...rows];
  if (sort === "pool" || sort === "reward") {
    copy.sort((a, b) => (b.rewardUsd ?? -1) - (a.rewardUsd ?? -1) || deadlineSort(a, b));
  } else {
    copy.sort(deadlineSort);
  }
  return copy;
}
