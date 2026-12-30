import type { Listing } from "./types";

type ListingInput = Omit<
  Listing,
  | "eligibilityScope"
  | "includeCountries"
  | "includeRegions"
  | "excludeCountries"
  | "advertisedUsd"
  | "rewardKinds"
  | "catches"
  | "noCostToEnter"
  | "receipts"
  | "entryCloseAt"
  | "entryCloseLabel"
  | "curatedLocks"
  | "rejectedCatches"
  | "rejectedReceiptQuotes"
> &
  Partial<
    Pick<
      Listing,
      | "eligibilityScope"
      | "includeCountries"
      | "includeRegions"
      | "excludeCountries"
      | "advertisedUsd"
      | "rewardKinds"
      | "catches"
      | "noCostToEnter"
      | "receipts"
      | "entryCloseAt"
      | "entryCloseLabel"
      | "curatedLocks"
      | "rejectedCatches"
      | "rejectedReceiptQuotes"
    >
  >;

export function withListingDefaults(listing: ListingInput): Listing {
  return {
    ...listing,
    countObservedAt: listing.countObservedAt ?? null,
    checkedAt: listing.checkedAt ?? null,
    eligibility:
      listing.eligibility && !/^(online|virtual)$/i.test(listing.eligibility.trim()) ? listing.eligibility : null,
    requirements: listing.requirements ?? null,
    eligibilityScope: listing.eligibilityScope ?? "unknown",
    includeCountries: listing.includeCountries ?? [],
    includeRegions: listing.includeRegions ?? [],
    excludeCountries: listing.excludeCountries ?? [],
    advertisedUsd: listing.advertisedUsd ?? null,
    rewardKinds: listing.rewardKinds ?? (listing.rewardUsd != null ? ["cash"] : []),
    catches: listing.catches ?? [],
    noCostToEnter: listing.noCostToEnter ?? null,
    receipts: listing.receipts ?? [],
    entryCloseAt: listing.entryCloseAt ?? null,
    entryCloseLabel: listing.entryCloseLabel ?? null,
    curatedLocks: listing.curatedLocks ?? [],
    rejectedCatches: listing.rejectedCatches ?? [],
    rejectedReceiptQuotes: listing.rejectedReceiptQuotes ?? [],
  };
}

export function isLocked(listing: Pick<Listing, "curatedLocks">, field: string): boolean {
  return (listing.curatedLocks ?? []).includes(field);
}
