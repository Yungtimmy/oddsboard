import { listingDays } from "./display";
import { eligibilityKnown } from "./eligibility";
import { deadlineSort, splitRanked, type RankedListing } from "./rank";
import type { Listing } from "./types";

export type BoardKind = "hackathon" | "bounty" | "ambassador";

export interface ChipDef {
  key: string;
  label: string;
  match: (listing: Listing, now: Date) => boolean;
}

export interface BoardRow extends RankedListing {
  rank: number | null;
}

export const HACKATHON_CHIPS: ChipDef[] = [
  { key: "cash", label: "Cash only", match: (listing) => listing.rewardUsd != null && listing.rewardUsd > 0 },
  { key: "free", label: "No cost to enter", match: (listing) => listing.noCostToEnter === true },
  { key: "remote", label: "Remote", match: (listing) => listing.format === "remote" },
  { key: "world", label: "Worldwide", match: (listing) => listing.eligibilityScope === "worldwide" || listing.eligibilityScope === "exclude" },
  {
    key: "soon",
    label: "Closing in 14 days",
    match: (listing, now) => {
      const days = listingDays(listing, now);
      return days != null && days <= 14;
    },
  },
  {
    key: "m30",
    label: "Closing in 30 days",
    match: (listing, now) => {
      const days = listingDays(listing, now);
      return days != null && days <= 30;
    },
  },
  {
    key: "big",
    label: "Pool $25,000+",
    match: (listing) => listing.rewardUsd != null && listing.rewardUsd >= 25000,
  },
];

export const BOUNTY_CHIPS: ChipDef[] = [
  { key: "cash", label: "Cash only", match: (listing) => listing.rewardUsd != null && listing.rewardUsd > 0 },
  { key: "free", label: "No cost to enter", match: (listing) => listing.noCostToEnter === true },
  { key: "t-AI", label: "AI", match: (listing) => listing.bountyType === "AI" },
  { key: "t-Video", label: "Video", match: (listing) => listing.bountyType === "Video" },
  { key: "t-Dev", label: "Dev", match: (listing) => listing.bountyType === "Dev" },
  { key: "t-Content", label: "Content", match: (listing) => listing.bountyType === "Content" },
  {
    key: "soon",
    label: "Closing in 14 days",
    match: (listing, now) => {
      const days = listingDays(listing, now);
      return days != null && days <= 14;
    },
  },
  {
    key: "big",
    label: "Reward $10,000+",
    match: (listing) => listing.rewardUsd != null && listing.rewardUsd >= 10000,
  },
];

export const AMBASSADOR_CHIPS: ChipDef[] = [
  { key: "p-Cash", label: "Cash pay", match: (listing) => listing.payTypes.includes("Cash") },
  { key: "p-Credits", label: "Credits", match: (listing) => listing.payTypes.includes("Credits") },
  { key: "p-Perks", label: "Perks", match: (listing) => listing.payTypes.includes("Perks") },
  { key: "p-Tokens", label: "Tokens", match: (listing) => listing.payTypes.includes("Tokens") },
  {
    key: "p-Undisclosed",
    label: "Pay undisclosed",
    match: (listing) => listing.payTypes.includes("Undisclosed"),
  },
  { key: "dated", label: "Has deadline", match: (listing) => listing.deadlineKind === "date" },
  { key: "rolling", label: "Rolling", match: (listing) => listing.deadlineKind === "rolling" },
  {
    key: "africa",
    label: "Africa / Regional",
    match: (listing) => (listing.ambassadorCategory ?? "").startsWith("Africa"),
  },
];

export function chipsFor(kind: BoardKind): ChipDef[] {
  if (kind === "hackathon") return HACKATHON_CHIPS;
  if (kind === "bounty") return BOUNTY_CHIPS;
  return AMBASSADOR_CHIPS;
}

export function haystack(listing: Listing): string {
  return [
    listing.name,
    listing.organizer ?? "",
    listing.host,
    listing.rewardText,
    listing.rewardNote ?? "",
    listing.paySummary ?? "",
    listing.ambassadorCategory ?? "",
    listing.bountyType ?? "",
    listing.eligibility ?? "",
    listing.requirements ?? "",
  ]
    .join(" ")
    .toLowerCase();
}

export function matchesListing(
  listing: Listing,
  query: string,
  selected: string[],
  chips: ChipDef[],
  now: Date,
): boolean {
  const q = query.trim().toLowerCase();
  if (q && !haystack(listing).includes(q)) return false;
  return selected.every((key) => {
    const chip = chips.find((item) => item.key === key);
    return chip ? chip.match(listing, now) : true;
  });
}

export function assignRanks(listings: Listing[]): BoardRow[] {
  const split = splitRanked(listings);
  const ranks = new Map(split.ranked.map((row, index) => [row.id, index + 1]));
  return [...split.ranked, ...split.unranked].map((row) => ({
    ...row,
    rank: ranks.get(row.id) ?? null,
  }));
}

function byOdds(a: BoardRow, b: BoardRow): number {
  return (b.odds ?? -1) - (a.odds ?? -1) || a.name.localeCompare(b.name);
}

function byPool(a: BoardRow, b: BoardRow): number {
  return (b.rewardUsd ?? -1) - (a.rewardUsd ?? -1) || a.name.localeCompare(b.name);
}

function byEntrants(a: BoardRow, b: BoardRow): number {
  return (a.count ?? 1e9) - (b.count ?? 1e9) || a.name.localeCompare(b.name);
}

export function sortRankedRows(rows: BoardRow[], sort: string): BoardRow[] {
  const copy = [...rows];
  if (sort === "due") copy.sort(deadlineSort);
  else if (sort === "pool") copy.sort(byPool);
  else if (sort === "entrants") copy.sort(byEntrants);
  else copy.sort(byOdds);
  return copy;
}

export function sortUnrankedRows(rows: BoardRow[], sort: string): BoardRow[] {
  const copy = [...rows];
  if (sort === "pool") copy.sort(byPool);
  else copy.sort(deadlineSort);
  return copy;
}

export function ambassadorOrder(a: Listing, b: Listing, sort: string): number {
  if (sort === "name") return a.name.localeCompare(b.name);
  const rank = (listing: Listing) =>
    listing.deadlineKind === "date" ? 0 : listing.deadlineKind === "rolling" ? 1 : 2;
  return rank(a) - rank(b) || deadlineSort(a, b);
}

export function defaultSort(kind: BoardKind): string {
  void kind;
  return "due";
}

export function sortListings(listings: Listing[], sort: string): Listing[] {
  const copy = [...listings];
  if (sort === "pool") {
    copy.sort((a, b) => (b.rewardUsd ?? -1) - (a.rewardUsd ?? -1) || deadlineSort(a, b));
    return copy;
  }
  copy.sort(deadlineSort);
  return copy;
}

export function featuredAmbassador(listings: Listing[]): Listing | null {
  const concrete = listings.filter((listing) => {
    const pay = `${listing.paySummary ?? ""} ${listing.rewardText}`.toLowerCase();
    const hasPay = Boolean(listing.paySummary?.trim()) && !/not stated|not published|not publicly disclosed/.test(pay);
    return hasPay && (listing.deadlineKind === "date" || listing.deadlineKind === "rolling" || /\$|₦|credit|stipend|prize/.test(pay));
  });
  const dated = concrete
    .filter((listing) => listing.deadlineKind === "date" && listing.deadline)
    .sort((a, b) => new Date(a.deadline!).getTime() - new Date(b.deadline!).getTime());
  return dated[0] ?? concrete[0] ?? listings.find((listing) => listing.deadlineKind !== "unpublished") ?? listings[0] ?? null;
}

export function featuredListing(listings: Listing[]): Listing | null {
  if (!listings.length) return null;
  const ready = listings.filter((listing) => eligibilityKnown(listing) && listing.receipts.length > 0);
  const pool = ready.length ? ready : listings;
  const withPrize = pool.filter((listing) => listing.rewardUsd != null);
  if (withPrize.length) return sortListings(withPrize, "pool")[0] ?? null;
  return sortListings(pool, "due")[0] ?? null;
}

export function hasPublishedCount(listings: Listing[]): boolean {
  return listings.some((listing) => listing.count != null);
}
