import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { readRawEvents } from "../src/lib/raw-log";
import { replayRawRefresh } from "../src/lib/replay";
import { buildSeedSnapshot } from "../src/lib/seed";
import { writeCommittedSnapshot } from "../src/lib/store";
import type { SeedFile, VerifiedCount } from "../src/lib/types";

async function main() {
  const fromFlag = process.argv.indexOf("--from");
  const source = fromFlag >= 0 ? process.argv[fromFlag + 1] : process.argv[2];
  if (!source) {
    console.error("Usage: npm run refresh:replay -- --from data/raw-refresh/<stamp>/firecrawl-events.jsonl");
    process.exit(1);
  }

  const root = process.cwd();
  const events = await readRawEvents(path.resolve(source));
  const seed = JSON.parse(await readFile(path.join(root, "data/seed-listings.json"), "utf8")) as SeedFile;
  const counts = JSON.parse(
    await readFile(path.join(root, "data/verified-counts.json"), "utf8"),
  ) as VerifiedCount[];
  const previous = buildSeedSnapshot(seed, counts, new Date().toISOString());
  const enrich = !process.argv.includes("--no-public-api");
  const { snapshot, reviews } = await replayRawRefresh({
    previous,
    events,
    enrichPublicCounts: enrich,
  });
  await writeCommittedSnapshot(snapshot);
  const reviewPath = path.join(root, "data/review.json");
  await writeFile(reviewPath, `${JSON.stringify({ generatedAt: snapshot.generatedAt, reviews }, null, 2)}\n`);
  console.log(
    JSON.stringify(
      {
        replayed: events.length,
        listings: snapshot.listings.length,
        checked: snapshot.listings.filter((item) => item.checkedByFirecrawl).length,
        reviews: reviews.length,
        reviewPath,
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
