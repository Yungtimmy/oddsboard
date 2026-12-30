# Oddsboard

Oddsboard shows hackathons, bounties, and ambassador programs for builders. It tells you which listings you can enter, what the cash prize is, and what the catch is.

Live site: https://oddsboards.vercel.app

## What it does

- Overview, hackathons, bounties, and ambassadors, with search, filters, and sorting.
- A country picker hides listings that rule your country out. Unknown eligibility stays visible.
- Cash is kept separate from credits, perks, and other tokens. USDC, USDT, and USDG count as USD.
- Each key fact can show a source quote and a link to the page it came from.

Visitors never trigger a live scrape. Pages read the stored snapshot.

## How Firecrawl is used

Firecrawl reads public listing pages on a schedule. The server asks Firecrawl for page text and structured fields, then keeps a quote only when it appears in that page text. A refresh stays inside a credit cap. If a refresh fails, the last good snapshot stays in place.

The Firecrawl key stays on the server. It is never sent to the browser.

## Setup

```bash
npm install
npm test
npm run dev
```

Environment variables:

| Name | Purpose |
| --- | --- |
| `FIRECRAWL_API_KEY` | Server-only Firecrawl key. Needed for refresh, not for browsing. |
| `CRON_SECRET` | Bearer token for `/api/cron/refresh`. |
| `BLOB_READ_WRITE_TOKEN` | Optional. Persists refreshed snapshots to Vercel Blob. |
| `KEENABLE_API_KEY` | Optional. Discovers new candidate listings during refresh. |
| `REFRESH_CREDIT_CAP` | Optional. Per-run Firecrawl credit cap. Default `150`. |
| `REFRESH_INTERVAL_HOURS` | Optional. Minimum hours between refreshes. Default `168`. |
| `FIRECRAWL_MAX_AGE_MS` | Optional. Maximum Firecrawl cache age in milliseconds. Default `3600000`. |
| `ENRICH_CREDIT_CAP` | Optional. Hard cap for `npm run enrich`. Default `500`. |

The committed snapshot lives in `data/snapshot.json`. On Vercel, set `FIRECRAWL_API_KEY` and `CRON_SECRET` before enabling the scheduled refresh.
