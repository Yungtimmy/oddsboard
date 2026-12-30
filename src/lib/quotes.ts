/** Collapse markdown and whitespace so a quote can be checked against fetched page text. */
export function normalizeQuoteText(value: string): string {
  return value
    .replace(/!\[([^\]]*)]\([^)]*\)/g, " $1 ")
    .replace(/\[([^\]]*)]\([^)]*\)/g, "$1")
    .replace(/[`*_>#|]/g, " ")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();
}

export function quoteAppearsIn(quote: string, pageText: string): boolean {
  const needle = normalizeQuoteText(quote);
  if (needle.length < 4) return false;
  const haystack = normalizeQuoteText(pageText);
  if (needle.length >= 8) return haystack.includes(needle);
  return new RegExp(`(?:^|[^a-z0-9])${needle.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?:$|[^a-z0-9])`).test(haystack);
}

export function displayQuote(quote: string): string {
  return quote
    .replace(/^(no|yes)[.,!:]\s+/i, "")
    .replace(/\*\*/g, "")
    .replace(/`/g, "")
    .replace(/([a-z])(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)/g, "$1 $2")
    .replace(/\s+/g, " ")
    .trim();
}

export function firstVerifiedQuote(quotes: Array<string | null | undefined>, pageText: string): string | null {
  for (const quote of quotes) {
    if (quote && quoteAppearsIn(quote, pageText)) return quote.trim();
  }
  return null;
}
