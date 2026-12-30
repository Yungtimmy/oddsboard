import { readFile } from "node:fs/promises";
import path from "node:path";
import { buildSeedSnapshot } from "../src/lib/seed";
import { writeCommittedSnapshot } from "../src/lib/store";
import type { SeedFile, VerifiedCount } from "../src/lib/types";

async function main() {
  const root = process.cwd();
  const seed = JSON.parse(await readFile(path.join(root, "data/seed-listings.json"), "utf8")) as SeedFile;
  const counts = JSON.parse(
    await readFile(path.join(root, "data/verified-counts.json"), "utf8"),
  ) as VerifiedCount[];
  const snapshot = buildSeedSnapshot(seed, counts, new Date().toISOString());
  await writeCommittedSnapshot(snapshot);
  console.log(`Wrote data/snapshot.json with ${snapshot.listings.length} seed listings.`);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
