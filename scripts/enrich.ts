import { writeFile } from "node:fs/promises";
import path from "node:path";
import { expectedEnrichCredits, replayEnrichment, runEnrichment } from "../src/lib/enrich-run";
import { docsFromRawEvents, readRawEvents, writeRawEvents } from "../src/lib/raw-log";
import { loadSnapshot, persistSnapshot } from "../src/lib/store";
import type { FirecrawlDoc, RawFirecrawlEvent } from "../src/lib/firecrawl";

function argValue(argv: string[], flag: string): string | null {
  const index = argv.indexOf(flag);
  if (index < 0) return null;
  return argv[index + 1] ?? null;
}

function creditCap(argv: string[]): number {
  const raw = argValue(argv, "--cap") ?? process.env.ENRICH_CREDIT_CAP ?? "500";
  const parsed = Number(raw);
  if (!Number.isFinite(parsed) || parsed <= 0) return 500;
  return Math.floor(parsed);
}

async function main() {
  const argv = process.argv.slice(2);
  const previous = await loadSnapshot();
  const replayFrom = argValue(argv, "--replay") ?? argValue(argv, "--from") ?? (argv[0] && !argv[0].startsWith("--") ? argv[0] : null);
  if (replayFrom) {
    const events = await readRawEvents(path.resolve(replayFrom));
    const snapshot = replayEnrichment({
      previous,
      docs: docsFromRawEvents(events) as FirecrawlDoc[],
    });
    await persistSnapshot(snapshot, { writeLocal: true });
    console.log(JSON.stringify({ replayed: events.length, listings: snapshot.listings.length }, null, 2));
    return;
  }

  const apiKey = process.env.FIRECRAWL_API_KEY;
  if (!apiKey) {
    console.error("FIRECRAWL_API_KEY is not set. The snapshot was left unchanged.");
    process.exit(1);
  }

  const cap = creditCap(argv);
  const expected = expectedEnrichCredits(previous.listings);
  console.error(`Enrichment cap ${cap}. Expected cost if every page and rules link succeeds: ${expected} credits.`);
  const events: RawFirecrawlEvent[] = [];
  const stamp = new Date().toISOString().replace(/[:.]/g, "-");
  const rawDir = path.join(process.cwd(), "data", "raw-enrich", stamp);
  const result = await runEnrichment({
    previous,
    apiKey,
    creditCap: cap,
    recorder: (event) => events.push(event),
  });
  const rawFile = await writeRawEvents(rawDir, events);
  await persistSnapshot(result.snapshot, { writeLocal: true });
  await writeFile(
    path.join(process.cwd(), "data", "enrich-review.json"),
    `${JSON.stringify({ generatedAt: new Date().toISOString(), creditsUsed: result.creditsUsed, scraped: result.scraped }, null, 2)}\n`,
  );
  console.log(
    JSON.stringify(
      {
        creditsUsed: result.creditsUsed,
        expectedCredits: expected,
        cap,
        scraped: result.scraped,
        failed: result.failed,
        skipped: result.skipped,
        rulesFollowed: result.rulesFollowed,
        listings: result.snapshot.listings.length,
        rawFile,
      },
      null,
      2,
    ),
  );
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
