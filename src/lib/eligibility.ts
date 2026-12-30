import { countryName, regionContains } from "./countries";
import type { Listing } from "./types";

export function eligibilityKnown(listing: Listing): boolean {
  if (listing.eligibilityScope === "worldwide") return true;
  if (listing.eligibilityScope === "exclude") return listing.excludeCountries.length > 0;
  if (listing.eligibilityScope === "include") {
    return listing.includeCountries.length > 0 || listing.includeRegions.length > 0;
  }
  return false;
}

/** Unknown eligibility stays visible. A country is hidden only when the listing rules it out. */
export function canEnter(listing: Listing, country: string | null): boolean {
  if (!country) return true;
  const code = country.toUpperCase();
  if (!eligibilityKnown(listing)) return true;
  if (listing.excludeCountries.includes(code)) return false;
  if (listing.eligibilityScope === "worldwide" || listing.eligibilityScope === "exclude") return true;
  if (listing.includeCountries.includes(code)) return true;
  return listing.includeRegions.some((region) => regionContains(region, code));
}

export function confirmedEligible(listing: Listing, country: string | null): boolean {
  return eligibilityKnown(listing) && canEnter(listing, country);
}

export function preferConfirmed<T extends Listing>(listings: T[], country: string | null): T[] {
  if (!country) return listings;
  return [...listings].sort((a, b) => Number(confirmedEligible(b, country)) - Number(confirmedEligible(a, country)));
}

export function eligibilityTag(listing: Listing, country: string | null): string | null {
  if (!eligibilityKnown(listing)) return country ? "Eligibility not stated" : null;
  if (listing.eligibilityScope === "include") {
    if (listing.includeCountries.length === 1 && listing.includeRegions.length === 0) {
      return `${countryName(listing.includeCountries[0])} only`;
    }
    if (listing.includeRegions.includes("africa") && listing.includeCountries.length === 0) return "Africa";
    return "Selected countries";
  }
  if (listing.excludeCountries.length > 0 || listing.eligibilityScope === "exclude") return "Most countries";
  return "Worldwide";
}

export function openBadge(listing: Listing, country: string | null): string {
  if (!eligibilityKnown(listing)) return country ? "Eligibility not stated" : "";
  if (country && canEnter(listing, country)) {
    if (listing.eligibilityScope === "worldwide" && listing.excludeCountries.length === 0) return "Open worldwide";
    return `Open in ${countryName(country)}`;
  }
  if (listing.eligibilityScope === "worldwide" && listing.excludeCountries.length === 0) return "Open worldwide";
  if (listing.eligibilityScope === "exclude" || listing.excludeCountries.length > 0) return "Open in most countries";
  if (listing.includeCountries.length === 1) return `Open in ${countryName(listing.includeCountries[0])}`;
  return "Open in selected countries";
}

export function heroEligibilityNote(listing: Listing, country: string | null): string | null {
  const badge = openBadge(listing, country).toLowerCase();
  const tag = eligibilityTag(listing, country);
  if (tag) return badge.includes(tag.toLowerCase()) ? null : tag;
  const full = listing.eligibility?.trim();
  return full || null;
}

export function eligibilityLabel(listing: Listing): string {
  if (!eligibilityKnown(listing)) {
    return listing.eligibility?.trim() || "Eligibility not stated";
  }
  if (listing.eligibility?.trim()) return listing.eligibility.trim();
  if (listing.eligibilityScope === "worldwide") {
    if (listing.excludeCountries.length) {
      return `Worldwide, except ${listing.excludeCountries.map(countryName).join(", ")}`;
    }
    return "Worldwide";
  }
  const places = [
    ...listing.includeRegions.map((region) => (region === "africa" ? "Africa" : region)),
    ...listing.includeCountries.map(countryName),
  ];
  if (places.length) return places.join(", ");
  if (listing.excludeCountries.length) {
    return `Except ${listing.excludeCountries.map(countryName).join(", ")}`;
  }
  return "Eligibility not stated";
}

export function hiddenCopy(count: number, country: string): string {
  return `${count} hidden for ${countryName(country)}`;
}

export function splitByCountry(listings: Listing[], country: string | null): {
  open: Listing[];
  hidden: Listing[];
} {
  if (!country) return { open: listings, hidden: [] };
  const open: Listing[] = [];
  const hidden: Listing[] = [];
  for (const listing of listings) {
    if (canEnter(listing, country)) open.push(listing);
    else hidden.push(listing);
  }
  return { open, hidden };
}
