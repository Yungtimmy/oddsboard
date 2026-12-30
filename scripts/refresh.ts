import { writeFile } from "node:fs/promises";
import path from "node:path";
import { runProductionRefresh } from "../src/lib/refresh-batch";
import { defaultRawDir, writeRawEvents, writeRawKeenableEvents } from "../src/lib/raw-log";
import { loadSnapshot, persistSnapshot } from "../src/lib/store";
import type { RawFirecrawlEvent } from "../src/lib/firecrawl";
import type { KeenableRecorderEvent } from "../src/lib/keenable";

function wantsRawSave(argv: string[]): boolean {
  if (argv.includes("--save-raw")) return true;
  if (argv.includes("--no-save-raw")) return false;
  return process.env.REFRESH_SAVE_RAW !== "0";
}

async function main() {
  const apiKey = process.env.FIRECRAWL_API_KEY;
  if (!apiKey) {
    console.error("FIRECRAWL_API_KEY is not set. The committed snapshot was left unchanged.");
    process.exit(1);
  }

  const events: RawFirecrawlEvent[] = [];
  const keenableEvents: KeenableRecorderEvent[] = [];
  const saveRaw = wantsRawSave(process.argv.slice(2));
  const previous = await loadSnapshot();
  const rawDir = saveRaw ? defaultRawDir() : null;
  const result = await runProductionRefresh({
    previous,
    apiKey,
    recorder: saveRaw ? (event) => events.push(event) : undefined,
    keenableRecorder: saveRaw ? (event) => keenableEvents.push(event) : undefined,
  });

  let rawFile: string | null = null;
  let keenableRawFile: string | null = null;
  if (saveRaw && rawDir) {
    rawFile = await writeRawEvents(rawDir, events);
    if (keenableEvents.length > 0) {
      keenableRawFile = await writeRawKeenableEvents(rawDir, keenableEvents);
    }
  }

  await writeFile(
    path.join(process.cwd(), "data/review.json"),
    `${JSON.stringify({ generatedAt: new Date().toISOString(), reviews: result.reviews }, null, 2)}\n`,
  );

  if (result.keptPrevious) {
    console.error(
      `Refresh produced no successful scrapes (${result.failed} failed). Last good data was kept.`,
    );
    if (rawFile) console.error(`Raw Firecrawl responses saved to ${rawFile}`);
    if (keenableRawFile) console.error(`Raw Keenable responses saved to ${keenableRawFile}`);
    process.exit(1);
  }

  const stored = await persistSnapshot(result.snapshot, { writeLocal: true });
  console.log(
    JSON.stringify(
      {
        stored,
        scraped: result.scraped,
        failed: result.failed,
        skipped: result.skipped,
        creditsUsed: result.creditsUsed,
        listings: result.snapshot.listings.length,
        rawFile,
        keenableRawFile,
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
