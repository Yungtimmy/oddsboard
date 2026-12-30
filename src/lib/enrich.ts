import { catchLabel, isCatchKind } from "./catches";
import { countryCodeFromName, STANDARD_EXCLUSIONS } from "./countries";
import { isLocked } from "./listing-defaults";
import { pagesForListing, receiptBelongsToListing } from "./listing-pages";
import { quoteAppearsIn } from "./quotes";
import type {
  CatchFlag,
  EligibilityScope,
  Listing,
  Receipt,
  ReceiptSource,
  RewardKind,
} from "./types";

export interface PageText {
  url: string;
  text: string;
  source: ReceiptSource;
  sourceName: string | null;
}

function asString(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  return trimmed ? trimmed : null;
}

function asNumber(value: unknown): number | null {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  return null;
}

function asBool(value: unknown): boolean | null {
  if (typeof value === "boolean") return value;
  return null;
}

function codesFrom(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  const codes = new Set<string>();
  for (const item of value) {
    if (typeof item !== "string") continue;
    const code = countryCodeFromName(item);
    if (code) codes.add(code);
  }
  return [...codes];
}

function regionsFrom(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  const regions = new Set<string>();
  for (const item of value) {
    if (typeof item !== "string") continue;
    const key = item.trim().toLowerCase();
    if (key === "africa" || key === "eu" || key === "eea") regions.add(key);
  }
  return [...regions];
}

function scopeOf(value: unknown): EligibilityScope | null {
  if (value === "worldwide" || value === "include" || value === "exclude" || value === "unknown") return value;
  return null;
}

function kindsFrom(value: unknown): RewardKind[] {
  if (!Array.isArray(value)) return [];
  const allowed: RewardKind[] = ["cash", "credits", "perks", "tokens", "funding"];
  return value.filter((item): item is RewardKind => allowed.includes(item as RewardKind));
}

function findQuote(quote: string | null, pages: PageText[]): PageText | null {
  if (!quote) return null;
  return pages.find((page) => quoteAppearsIn(quote, page.text)) ?? null;
}

function receiptFor(field: string, quote: string, page: PageText): Receipt {
  return {
    field,
    quote,
    sourceUrl: page.url,
    source: page.source,
    sourceName: page.sourceName,
  };
}

export function mergeReceipts(existing: Receipt[], incoming: Receipt[]): Receipt[] {
  const seen = new Set(existing.map((item) => `${item.field}|${item.quote}|${item.sourceUrl}`));
  const next = [...existing];
  for (const item of incoming) {
    const key = `${item.field}|${item.quote}|${item.sourceUrl}`;
    if (seen.has(key)) continue;
    seen.add(key);
    next.push(item);
  }
  return next;
}

export function geographicEligibility(quote: string): boolean {
  return /worldwide|anywhere|any country|countries|country|resident|citizen|global|africa|nigeria|ukraine|united states|canada|legal|sanction|ofac|except|region/i.test(
    quote,
  );
}

export function eligibilityQuoteSupports(quote: string): boolean {
  if (/join builders online from|tell us about a project|who can apply\?$|only entries that|accepted builders personalize/i.test(quote)) {
    return false;
  }
  return /open|eligible|country|worldwide|anywhere|resident|citizen|global|who can|legal|sanction|18|aged|student|anywhere/i.test(
    quote,
  );
}

function amountInText(text: string, amount: number): boolean {
  const grouped = amount.toLocaleString("en-US");
  const compact = text.replace(/,/g, "");
  return text.includes(grouped) || compact.includes(String(amount)) || compact.includes(String(Math.round(amount)));
}

export function prizeQuoteSupports(quote: string, listing: Listing): boolean {
  if (/\$\s*-\d|prize pool\s*-/i.test(quote)) return false;
  if (!/prize|reward|cash|pool|award|usdc|usdt|usdg|\$|₦|paid|credit|grant/i.test(quote)) return false;
  if (listing.rewardUsd != null && !amountInText(quote, listing.rewardUsd) && !/cash|prize pool|total prize|in cash/i.test(quote)) {
    return false;
  }
  return true;
}

export function deadlineQuoteSupports(quote: string): boolean {
  return /deadline|close|closes|due|january|february|march|april|may|june|july|august|september|october|november|december|jan|feb|mar|rolling|continuously|ongoing|\d{4}|\d{1,2}\/\d{1,2}/i.test(
    quote,
  );
}

export function noCostQuoteSupports(quote: string): boolean {
  if (/free to remix|free to try/i.test(quote)) return false;
  return /free|no purchase|no payment|no cost|no fee|at no cost|no paid/i.test(quote);
}

export function catchQuoteSupports(kind: string, quote: string): boolean {
  const text = quote.toLowerCase();
  if (kind === "entry_fee") {
    if (/no purchase|no payment|entry is free|free to (enter|submit|join)|not select any projects/.test(text)) return false;
    return /fee|purchase|payment|ticket|must pay|paid entry|registration cost/.test(text);
  }
  if (kind === "real_funds") {
    if (/simulated|no real|devnet/.test(text)) return false;
    return /fund|deposit|wallet|capital|real money|stake/.test(text);
  }
  if (kind === "mainnet_volume") return /mainnet|volume/.test(text);
  if (kind === "in_person") return /in[- ]person|finale|attend|california|on[- ]site|onsite/.test(text);
  if (kind === "travel") return /travel|flight|trip/.test(text);
  if (kind === "students_only") return /student/.test(text);
  if (kind === "age_limit") return /18|age|years old|majority/.test(text);
  if (kind === "team_required") return /team/.test(text) && !/teams? of 1/.test(text);
  if (kind === "kyc") return /kyc|identity|tax information|sanctions verification/.test(text);
  if (kind === "paid_tool") {
    if (/no paid|free/.test(text) && !/subscription required|must (buy|purchase|subscribe)/.test(text)) return false;
    return /subscription|paid|purchase|tool|plan/.test(text);
  }
  if (kind === "unpaid_work") return /unpaid|not a paid role/.test(text);
  if (kind === "no_ai") return /ai-generated|ai tools|ai slop/.test(text);
  if (kind === "follower_minimum") return /follower/.test(text);
  if (kind === "no_vc") return /venture capital|venture funding/.test(text);
  if (kind === "milestones") return /milestone/.test(text);
  return false;
}

export function rewardKindSupported(kind: RewardKind, pageText: string): boolean {
  const text = pageText.toLowerCase();
  if (kind === "cash") return /\bcash\b|usdc|usdt|usdg|\busd\b|\$\s*\d/.test(text);
  if (kind === "credits") return /credit/.test(text);
  if (kind === "tokens") return /token|noid|kntq/.test(text);
  if (kind === "perks") return /perk|swag|merch|ps5|gear|loot/.test(text);
  if (kind === "funding") return /funding|grant|pre-seed|accelerator/.test(text);
  return false;
}

function catchesFrom(value: unknown, pages: PageText[]): { flags: CatchFlag[]; receipts: Receipt[] } {
  if (!Array.isArray(value)) return { flags: [], receipts: [] };
  const flags: CatchFlag[] = [];
  const receipts: Receipt[] = [];
  for (const item of value) {
    if (!item || typeof item !== "object") continue;
    const row = item as Record<string, unknown>;
    const kind = asString(row.kind);
    const quote = asString(row.quote);
    if (!kind || !isCatchKind(kind) || !quote) continue;
    if (!catchQuoteSupports(kind, quote)) continue;
    const page = findQuote(quote, pages);
    if (!page) continue;
    flags.push({ kind, label: asString(row.label) ?? catchLabel(kind) });
    receipts.push(receiptFor(`catch:${kind}`, quote, page));
  }
  return { flags, receipts };
}

function quoteKey(quote: string): string {
  return quote.replace(/\s+/g, " ").trim().toLowerCase();
}

function quoteRejected(listing: Listing, quote: string): boolean {
  const needle = quoteKey(quote);
  return (listing.rejectedReceiptQuotes ?? []).some((item) => quoteKey(item) === needle);
}

export function pruneListingReceipts(listing: Listing): Listing {
  const catchFields = new Set(listing.catches.map((item) => `catch:${item.kind}`));
  const seen = new Set<string>();
  const receipts: Receipt[] = [];
  for (const item of listing.receipts) {
    if (item.field.startsWith("catch:") && !catchFields.has(item.field)) continue;
    if (!receiptBelongsToListing(listing, item.sourceUrl)) continue;
    if (quoteRejected(listing, item.quote)) continue;
    const key = `${item.field}|${item.quote.replace(/\s+/g, " ").trim().toLowerCase()}|${item.sourceUrl}`;
    if (seen.has(key)) continue;
    seen.add(key);
    receipts.push(item);
  }
  const rejected = new Set(listing.rejectedCatches ?? []);
  return {
    ...listing,
    catches: listing.catches.filter((item) => !rejected.has(item.kind)),
    receipts,
  };
}

/**
 * Fill eligibility, cash split, catches and receipts from a verified extraction.
 * Curated prize, deadline, name and an already stated eligibility stay in place.
 * A quote is kept only when it appears in the fetched page text and supports the fact.
 */
export function applyEnrichment(
  listing: Listing,
  json: Record<string, unknown> | null | undefined,
  pages: PageText[],
): Listing {
  const ownPages = pagesForListing(listing, pages);
  if (!json || ownPages.length === 0) return pruneListingReceipts(listing);
  const receipts: Receipt[] = [];
  const next: Listing = { ...listing, receipts: [...listing.receipts] };
  const pageText = ownPages.map((page) => page.text).join("\n");
  pages = ownPages;

  const prizeQuote = asString(json.prize_evidence) ?? asString(json.reward_evidence) ?? asString(json.pay_evidence);
  const prizePage = findQuote(prizeQuote, pages);
  if (prizeQuote && prizePage && prizeQuoteSupports(prizeQuote, listing)) {
    receipts.push(receiptFor("prize", prizeQuote, prizePage));
  }

  const deadlineQuote = asString(json.deadline_evidence) ?? asString(json.rolling_evidence);
  const deadlinePage = findQuote(deadlineQuote, pages);
  if (deadlineQuote && deadlinePage && deadlineQuoteSupports(deadlineQuote)) {
    receipts.push(receiptFor("deadline", deadlineQuote, deadlinePage));
  }

  const eligibilityQuote = asString(json.eligibility_evidence) ?? asString(json.eligibility);
  const eligibilityPage = findQuote(eligibilityQuote, pages);
  const eligibilityOk = Boolean(eligibilityQuote && eligibilityPage && eligibilityQuoteSupports(eligibilityQuote));
  if (eligibilityOk && eligibilityQuote && eligibilityPage) {
    receipts.push(receiptFor("eligibility", eligibilityQuote, eligibilityPage));
  }

  const extractedScope = scopeOf(json.eligibility_scope);
  const extractedEligibility = asString(json.eligibility);
  const includeCountries = codesFrom(json.include_countries);
  const includeRegions = regionsFrom(json.include_regions);
  const excludeCountries = codesFrom(json.exclude_countries);
  const scopeUsable =
    extractedScope === "worldwide" ||
    (extractedScope === "include" && (includeCountries.length > 0 || includeRegions.length > 0)) ||
    (extractedScope === "exclude" && excludeCountries.length > 0);

  if (
    !isLocked(listing, "eligibilityScope") &&
    listing.eligibilityScope === "unknown" &&
    extractedScope &&
    scopeUsable &&
    eligibilityOk &&
    eligibilityQuote &&
    geographicEligibility(eligibilityQuote)
  ) {
    next.eligibilityScope = extractedScope;
    next.includeCountries = includeCountries;
    next.includeRegions = includeRegions;
    next.excludeCountries = excludeCountries;
    if (extractedScope === "worldwide" && next.excludeCountries.length === 0 && /\bstandard exceptions\b/i.test(eligibilityQuote)) {
      next.excludeCountries = [...STANDARD_EXCLUSIONS];
      next.eligibilityScope = "exclude";
    }
    if (!listing.eligibility && extractedEligibility) next.eligibility = extractedEligibility;
    if (next.eligibilityScope === "worldwide" || next.eligibilityScope === "exclude") next.region = listing.region ?? "worldwide";
    if (next.includeRegions.includes("africa")) next.region = listing.region ?? "africa";
  } else if (!isLocked(listing, "eligibility") && !listing.eligibility && extractedEligibility && eligibilityOk) {
    next.eligibility = extractedEligibility;
  }

  const advertised = asNumber(json.advertised_usd_total);
  const advertisedQuote = asString(json.advertised_evidence);
  const advertisedPage = findQuote(advertisedQuote, pages);
  if (
    !isLocked(listing, "advertisedUsd") &&
    listing.advertisedUsd == null &&
    advertised != null &&
    advertisedPage &&
    advertisedQuote &&
    listing.rewardUsd != null &&
    advertised > listing.rewardUsd &&
    amountInText(advertisedQuote, advertised)
  ) {
    next.advertisedUsd = advertised;
    receipts.push(receiptFor("advertised", advertisedQuote, advertisedPage));
  }

  const kinds = kindsFrom(json.reward_kinds).filter((kind) => rewardKindSupported(kind, pageText));
  if (!isLocked(listing, "rewardKinds") && listing.rewardKinds.length === 0 && kinds.length) next.rewardKinds = kinds;

  const extracted = catchesFrom(json.catches, pages);
  const rejected = new Set(listing.rejectedCatches ?? []);
  if (!isLocked(listing, "catches") && listing.catches.length === 0 && extracted.flags.length) {
    next.catches = extracted.flags.filter((item) => !rejected.has(item.kind));
    receipts.push(...extracted.receipts.filter((item) => next.catches.some((flag) => item.field === `catch:${flag.kind}`)));
  }

  const noCost = asBool(json.no_cost_to_enter);
  const noCostQuote = asString(json.no_cost_evidence);
  const noCostPage = findQuote(noCostQuote, pages);
  if (
    !isLocked(listing, "noCostToEnter") &&
    listing.noCostToEnter == null &&
    noCost === true &&
    noCostPage &&
    noCostQuote &&
    noCostQuoteSupports(noCostQuote)
  ) {
    next.noCostToEnter = true;
    receipts.push(receiptFor("no_cost", noCostQuote, noCostPage));
  }

  next.receipts = mergeReceipts(listing.receipts, receipts);
  return pruneListingReceipts(next);
}

export function pagesFromMarkdown(
  url: string,
  markdown: string | null | undefined,
  source: ReceiptSource = "firecrawl",
): PageText[] {
  if (!markdown?.trim()) return [];
  return [{ url, text: markdown, source, sourceName: source === "firecrawl" ? "Firecrawl" : null }];
}
