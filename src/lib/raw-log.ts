import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import type { RawFirecrawlEvent } from "./firecrawl";
import type { KeenableRecorderEvent } from "./keenable";

const SECRET_KEYS = /authorization|api[_-]?key|bearer|token|secret/i;

export function stripCredentials(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(stripCredentials);
  if (!value || typeof value !== "object") return value;
  const out: Record<string, unknown> = {};
  for (const [key, item] of Object.entries(value as Record<string, unknown>)) {
    if (SECRET_KEYS.test(key)) continue;
    out[key] = stripCredentials(item);
  }
  return out;
}

export function defaultRawDir(now = new Date()): string {
  const stamp = now.toISOString().replace(/[:.]/g, "-");
  return path.join(process.cwd(), "data", "raw-refresh", stamp);
}

export async function writeRawEvents(dir: string, events: RawFirecrawlEvent[]): Promise<string> {
  await mkdir(dir, { recursive: true });
  const file = path.join(dir, "firecrawl-events.jsonl");
  const lines = events.map((event) => JSON.stringify(stripCredentials(event)));
  await writeFile(file, `${lines.join("\n")}\n`, "utf8");
  return file;
}

export async function writeRawKeenableEvents(dir: string, events: KeenableRecorderEvent[]): Promise<string> {
  await mkdir(dir, { recursive: true });
  const file = path.join(dir, "keenable-events.jsonl");
  const lines = events.map((event) => JSON.stringify(stripCredentials(event)));
  await writeFile(file, `${lines.join("\n")}\n`, "utf8");
  return file;
}

export async function readRawEvents(file: string): Promise<RawFirecrawlEvent[]> {
  const raw = await readFile(file, "utf8");
  return raw
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => JSON.parse(line) as RawFirecrawlEvent);
}

export function docsFromRawEvents(events: RawFirecrawlEvent[]) {
  const docs = [];
  for (const event of events) {
    const response = event.response as { data?: unknown } | null;
    if (!response || typeof response !== "object") continue;
    if (Array.isArray(response.data)) {
      docs.push(...response.data);
    } else if (response.data && typeof response.data === "object") {
      docs.push(response.data);
    }
  }
  return docs;
}
