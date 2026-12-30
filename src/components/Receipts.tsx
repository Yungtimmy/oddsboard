import { displayQuote, normalizeQuoteText } from "@/lib/quotes";
import type { Listing, Receipt } from "@/lib/types";

function receiptScore(item: Receipt, listing: Listing): number {
  const quote = item.quote.toLowerCase();
  let score = item.source === "firecrawl" ? 2 : 1;
  if (listing.rewardUsd != null && quote.includes(String(listing.rewardUsd))) score += 3;
  if (item.field === "deadline" && /regist|credit application/.test(quote)) score -= 4;
  if (quote.length > 180) score -= 1;
  return score;
}

function receiptsFor(listing: Listing, field: string, seenQuotes: Set<string>): Receipt[] {
  const items: Receipt[] = [];
  const fieldQuotes = new Set<string>();
  for (const item of listing.receipts) {
    if (item.field !== field || !item.quote.trim()) continue;
    const key = normalizeQuoteText(displayQuote(item.quote));
    if (seenQuotes.has(key) || fieldQuotes.has(key)) continue;
    fieldQuotes.add(key);
    items.push(item);
  }
  const shown = items.sort((a, b) => receiptScore(b, listing) - receiptScore(a, listing)).slice(0, 2);
  for (const item of shown) seenQuotes.add(normalizeQuoteText(displayQuote(item.quote)));
  return shown;
}

export function ReceiptList({ listing, field }: { listing: Listing; field: string }) {
  const items = receiptsFor(listing, field, new Set());
  if (!items.length) return null;
  return (
    <div className="receipts">
      {items.map((item) => (
        <figure key={`${item.field}-${item.sourceUrl}-${item.quote}`} className="receipt">
          <blockquote>“{displayQuote(item.quote)}”</blockquote>
          <figcaption>
            <a href={item.sourceUrl} target="_blank" rel="noopener noreferrer">
              Source page
            </a>
          </figcaption>
        </figure>
      ))}
    </div>
  );
}

export function FactReceipts({ listing }: { listing: Listing }) {
  const fields = [
    ["prize", "Prize"],
    ["advertised", "Advertised total"],
    ["deadline", "Submission deadline"],
    ["registration", "Registration"],
    ["entry_close", "Earlier close"],
    ["eligibility", "Eligibility"],
    ["no_cost", "Cost to enter"],
    ...listing.catches.map((item) => [`catch:${item.kind}`, item.label] as const),
  ] as const;
  const seenQuotes = new Set<string>();
  const shown = fields
    .map(([field, label]) => [field, label, receiptsFor(listing, field, seenQuotes)] as const)
    .filter(([, , items]) => items.length > 0);
  if (!shown.length) return null;
  const firecrawl = listing.receipts.some((item) => item.source === "firecrawl");
  return (
    <div className="d-sec">
      <h3>Receipts</h3>
      {firecrawl ? <p className="receipt-credit receipt-credit-top">Quotes read from the source by Firecrawl.</p> : null}
      {listing.receipts.some((item) => item.source !== "firecrawl") ? (
        <p className="receipt-credit">Other quotes were read from the source page or a public API.</p>
      ) : null}
      {shown.map(([field, label, items]) => (
        <div key={field} className="receipt-fact">
          <b>{label}</b>
          <div className="receipts">
            {items.map((item) => (
              <figure key={`${item.field}-${item.sourceUrl}-${item.quote}`} className="receipt">
                <blockquote>“{displayQuote(item.quote)}”</blockquote>
                <figcaption>
                  <a href={item.sourceUrl} target="_blank" rel="noopener noreferrer">
                    Source page
                  </a>
                </figcaption>
              </figure>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}
