import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { applyCuratedPatches, DROP_LISTING_IDS } from "./curated-overrides";
import { applyPublishedSnapshot, CURATION_VERSION } from "./launch-fixes";
import { withListingDefaults } from "./listing-defaults";
import type { Snapshot } from "./types";

function normalizeSnapshot(snapshot: Snapshot): Snapshot {
  return {
    ...snapshot,
    curationVersion: snapshot.curationVersion ?? 0,
    listings: snapshot.listings.map(withListingDefaults),
  };
}

const SNAPSHOT_PATH = path.join(process.cwd(), "data", "snapshot.json");
const BLOB_PATH = "oddsboard/snapshot.json";

export function chooseSnapshot(committed: Snapshot, blob: Snapshot | null): Snapshot {
  if (!blob?.listings?.length) return committed;
  const committedVersion = committed.curationVersion ?? 0;
  const blobVersion = blob.curationVersion ?? 0;
  if (committedVersion > blobVersion) return committed;
  return blob;
}

export function prepareSnapshot(snapshot: Snapshot): Snapshot {
  const normalized = normalizeSnapshot(snapshot);
  const patched = applyCuratedPatches(normalized.listings);
  return applyPublishedSnapshot({ ...normalized, listings: patched }, DROP_LISTING_IDS);
}

export async function readCommittedSnapshot(): Promise<Snapshot> {
  const raw = await readFile(SNAPSHOT_PATH, "utf8");
  return normalizeSnapshot(JSON.parse(raw) as Snapshot);
}

export async function writeCommittedSnapshot(snapshot: Snapshot): Promise<void> {
  await writeFile(SNAPSHOT_PATH, `${JSON.stringify(snapshot, null, 2)}\n`, "utf8");
}

async function readBlobSnapshot(): Promise<Snapshot | null> {
  const token = process.env.BLOB_READ_WRITE_TOKEN;
  if (!token) return null;
  const { list } = await import("@vercel/blob");
  const result = await list({ prefix: BLOB_PATH, token, limit: 1 });
  const blob = result.blobs.find((item) => item.pathname === BLOB_PATH) ?? result.blobs[0];
  if (!blob) return null;
  const response = await fetch(blob.url, { cache: "no-store" });
  if (!response.ok) return null;
  return normalizeSnapshot((await response.json()) as Snapshot);
}

export async function writeBlobSnapshot(snapshot: Snapshot): Promise<boolean> {
  const token = process.env.BLOB_READ_WRITE_TOKEN;
  if (!token) return false;
  const { put } = await import("@vercel/blob");
  await put(BLOB_PATH, JSON.stringify(snapshot), {
    access: "public",
    token,
    addRandomSuffix: false,
    allowOverwrite: true,
    contentType: "application/json",
  });
  return true;
}

export async function loadSnapshot(): Promise<Snapshot> {
  const committed = await readCommittedSnapshot();
  let blob: Snapshot | null = null;
  try {
    blob = await readBlobSnapshot();
  } catch {
    blob = null;
  }
  return prepareSnapshot(chooseSnapshot(committed, blob));
}

export async function persistSnapshot(
  snapshot: Snapshot,
  options: { writeLocal: boolean },
): Promise<"blob" | "local" | "none"> {
  const prepared = prepareSnapshot({
    ...snapshot,
    curationVersion: Math.max(snapshot.curationVersion ?? 0, CURATION_VERSION),
  });
  const wroteBlob = await writeBlobSnapshot(prepared);
  if (options.writeLocal) {
    await writeCommittedSnapshot(prepared);
    return wroteBlob ? "blob" : "local";
  }
  return wroteBlob ? "blob" : "none";
}
