import { daysLeft, formatDay } from "./deadline";
import { formatUsd } from "./reward";
import { splitRanked, sortRanked, sortUnranked, type RankedListing } from "./rank";
import type { Listing, Snapshot } from "./types";

export function missingCount(listing: Listing): string {
  if (listing.count == null) return "Not published";
  return String(listing.count);
}

export function oddsLabel(row: RankedListing): string {
  if (row.odds == null) {
    if (row.count != null && row.rewardUsd == null) return "No total";
    return "Can't rank";
  }
  return formatUsd(row.odds);
}

export function deadlineLabel(listing: Listing, now: Date): string {
  if (listing.deadlineKind === "rolling") return "Rolling";
  if (!listing.deadline) return "Not published";
  const days = daysLeft(listing.deadline, now);
  const day = formatDay(listing.deadline);
  if (days == null) return day;
  return `${day} · ${days} days left`;
}

export function eligibilityLabel(listing: Listing): string {
  const parts = [listing.eligibility, listing.requirements].filter(Boolean);
  return parts.length ? parts.join(" · ") : "Not stated";
}

export function checkedLabel(snapshot: Snapshot): string {
  if (!snapshot.lastCheckedAt) return "Not checked yet";
  return snapshot.lastCheckedAt;
}

export function rankedBoard(listings: Listing[], sort: string, hideUnranked: boolean) {
  const split = splitRanked(listings);
  const ranked = sortRanked(split.ranked, sort);
  const unranked = hideUnranked ? [] : sortUnranked(split.unranked, sort);
  return { ranked, unranked };
}
