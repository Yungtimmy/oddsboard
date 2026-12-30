import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import type { DiscoveryCandidate } from "./discover";
import { currentKeenableMonth, type KeenableMonthUsage } from "./keenable";

const PENDING_PATH = path.join(process.cwd(), "data", "pending-candidates.json");
const REJECTED_PATH = path.join(process.cwd(), "data", "rejected-candidates.json");
const USAGE_PATH = path.join(process.cwd(), "data", "keenable-usage.json");
const PENDING_BLOB = "oddsboard/pending-candidates.json";
const REJECTED_BLOB = "oddsboard/rejected-candidates.json";
const USAGE_BLOB = "oddsboard/keenable-usage.json";

interface RejectedCandidate {
  url: string;
  reason: string | null;
  rejectedAt: string;
}

async function readLocal<T>(file: string, fallback: T): Promise<T> {
  try {
    return JSON.parse(await readFile(file, "utf8")) as T;
  } catch {
    return fallback;
  }
}

async function readBlob<T>(pathname: string): Promise<T | null> {
  const token = process.env.BLOB_READ_WRITE_TOKEN;
  if (!token) return null;
  try {
    const { list } = await import("@vercel/blob");
    const result = await list({ prefix: pathname, token, limit: 1 });
    const blob = result.blobs.find((item) => item.pathname === pathname) ?? result.blobs[0];
    if (!blob) return null;
    const response = await fetch(blob.url, { cache: "no-store" });
    if (!response.ok) return null;
    return (await response.json()) as T;
  } catch {
    return null;
  }
}

async function writeBlob(pathname: string, value: unknown): Promise<void> {
  const token = process.env.BLOB_READ_WRITE_TOKEN;
  if (!token) return;
  try {
    const { put } = await import("@vercel/blob");
    await put(pathname, JSON.stringify(value), {
      access: "public",
      token,
      addRandomSuffix: false,
      allowOverwrite: true,
      contentType: "application/json",
    });
  } catch {
    // Discovery state is best-effort. A failed candidate write must not fail the refresh.
  }
}

async function writeLocal(file: string, value: unknown): Promise<void> {
  try {
    await mkdir(path.dirname(file), { recursive: true });
    await writeFile(file, `${JSON.stringify(value, null, 2)}\n`);
  } catch {
    // Local discovery files are for development. Ignore a read-only filesystem.
  }
}

export async function loadRejectedUrls(): Promise<Set<string>> {
  const rows = (await readBlob<RejectedCandidate[]>(REJECTED_BLOB)) ?? (await readLocal<RejectedCandidate[]>(REJECTED_PATH, []));
  const cutoff = Date.now() - 30 * 86_400_000;
  return new Set(rows.filter((row) => new Date(row.rejectedAt).getTime() >= cutoff).map((row) => row.url));
}

export async function loadKeenableMonthUsage(now = new Date()): Promise<KeenableMonthUsage> {
  const month = currentKeenableMonth(now);
  const stored =
    (await readBlob<KeenableMonthUsage>(USAGE_BLOB)) ?? (await readLocal<KeenableMonthUsage | null>(USAGE_PATH, null));
  if (!stored || stored.month !== month) {
    return { month, searches: 0, fetches: 0, paidSeen: false };
  }
  return stored;
}

export async function saveKeenableMonthUsage(usage: KeenableMonthUsage): Promise<void> {
  await writeLocal(USAGE_PATH, usage);
  await writeBlob(USAGE_BLOB, usage);
}

export async function saveDiscoveryState(candidates: DiscoveryCandidate[]): Promise<void> {
  const pending = candidates.filter((item) => item.status !== "rejected");
  const rejected = candidates
    .filter((item) => item.status === "rejected")
    .map((item) => ({ url: item.url, reason: item.reason, rejectedAt: item.discoveredAt }));
  const previousRejected =
    (await readBlob<RejectedCandidate[]>(REJECTED_BLOB)) ?? (await readLocal<RejectedCandidate[]>(REJECTED_PATH, []));
  const cutoff = Date.now() - 30 * 86_400_000;
  const merged = new Map(
    previousRejected
      .filter((item) => new Date(item.rejectedAt).getTime() >= cutoff)
      .map((item) => [item.url, item]),
  );
  for (const item of rejected) merged.set(item.url, item);
  const rejectedRows = [...merged.values()];
  await writeLocal(PENDING_PATH, pending);
  await writeLocal(REJECTED_PATH, rejectedRows);
  await writeBlob(PENDING_BLOB, pending);
  await writeBlob(REJECTED_BLOB, rejectedRows);
}
