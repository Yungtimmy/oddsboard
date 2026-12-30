import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { applyCuratedOverrides, pagesFromDocs } from "../src/lib/curated-overrides";
import { replayEnrichment } from "../src/lib/enrich-run";
import { docsFromRawEvents, readRawEvents } from "../src/lib/raw-log";
import { quoteAppearsIn } from "../src/lib/quotes";
import type { FirecrawlDoc } from "../src/lib/firecrawl";
import type { Snapshot } from "../src/lib/types";

async function main() {
  const rawPath =
    process.argv[2] ??
    "/tmp/enrich-results/enrich-results/data/raw-enrich/2026-12-30T07-46-11-931Z/firecrawl-events.jsonl";
  const snapshotPath = path.join(process.cwd(), "data", "snapshot.json");
  const previous = JSON.parse(await readFile(snapshotPath, "utf8")) as Snapshot;
  const events = await readRawEvents(path.resolve(rawPath));
  const docs = docsFromRawEvents(events) as FirecrawlDoc[];
  const replayed = replayEnrichment({
    previous,
    docs,
    now: new Date("2026-12-30T08:00:00.000Z"),
  });
  const pages = pagesFromDocs(docs);
  const curated = applyCuratedOverrides(replayed.listings, pages);
  if (curated.missing.length) {
    console.error(curated.missing.join("\n"));
    process.exit(1);
  }
  const unverified = curated.listings.flatMap((listing) =>
    listing.receipts
      .filter((receipt) => receipt.source === "firecrawl")
      .filter((receipt) => !pages.some((page) => quoteAppearsIn(receipt.quote, page.text)))
      .map((receipt) => `${listing.id} :: ${receipt.quote}`),
  );
  if (unverified.length) {
    console.error(unverified.join("\n"));
    process.exit(1);
  }
  const snapshot: Snapshot = {
    ...replayed,
    listings: curated.listings,
    notice:
      "Eligibility, cash, catches and receipts were rebuilt from saved Firecrawl pages, then corrected where the page text supported a fact the extractor missed.",
  };
  await writeFile(snapshotPath, `${JSON.stringify(snapshot, null, 2)}\n`);
  console.log(JSON.stringify({ listings: snapshot.listings.length, pages: pages.length }, null, 2));
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
