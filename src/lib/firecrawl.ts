import { ambassadorSchema, bountySchema, EXTRACT_PROMPTS, hackathonSchema } from "./schemas";
import { onlyMainContentFor } from "./sources";
import type { Category } from "./types";

export const FIRECRAWL_BASE = "https://api.firecrawl.dev/v2";
export { JSON_PAGE_CREDITS } from "./budget";

export function maxAgeFromEnv(env: NodeJS.ProcessEnv = process.env): number {
  const raw = env.FIRECRAWL_MAX_AGE_MS;
  const parsed = raw ? Number(raw) : 3_600_000;
  if (!Number.isFinite(parsed) || parsed < 0) return 3_600_000;
  return Math.min(Math.floor(parsed), 604_800_000);
}

export interface FirecrawlDoc {
  json?: Record<string, unknown> | null;
  markdown?: string | null;
  metadata?: {
    sourceURL?: string;
    url?: string;
    statusCode?: number;
    error?: string;
    cacheState?: string;
    cachedAt?: string | null;
    creditsUsed?: number;
  };
}

export interface FirecrawlClient {
  scrapeJson(url: string, category: Category): Promise<FirecrawlDoc>;
}

export interface RawFirecrawlEvent {
  at: string;
  method: string;
  url: string;
  body?: unknown;
  status: number;
  response: unknown;
}

export type FirecrawlRecorder = (event: RawFirecrawlEvent) => void;

function schemaFor(category: Category) {
  if (category === "hackathon") return hackathonSchema;
  if (category === "bounty") return bountySchema;
  return ambassadorSchema;
}

function scrapeOptions(url: string, category: Category) {
  return {
    url,
    onlyMainContent: onlyMainContentFor(url),
    maxAge: maxAgeFromEnv(),
    timeout: 60000,
    formats: [
      "markdown",
      {
        type: "json",
        schema: schemaFor(category),
        prompt: EXTRACT_PROMPTS[category],
      },
    ],
  };
}

async function readJson(response: Response): Promise<Record<string, unknown>> {
  return (await response.json()) as Record<string, unknown>;
}

function record(
  recorder: FirecrawlRecorder | undefined,
  event: Omit<RawFirecrawlEvent, "at">,
): void {
  recorder?.({ at: new Date().toISOString(), ...event });
}

export function createFirecrawlClient(
  apiKey: string,
  fetchImpl: typeof fetch = fetch,
  recorder?: FirecrawlRecorder,
): FirecrawlClient {
  return {
    async scrapeJson(url, category) {
      const body = scrapeOptions(url, category);
      const response = await fetchImpl(`${FIRECRAWL_BASE}/scrape`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${apiKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify(body),
      });
      const payload = await readJson(response);
      record(recorder, {
        method: "POST",
        url: `${FIRECRAWL_BASE}/scrape`,
        body,
        status: response.status,
        response: payload,
      });
      if (!response.ok || payload.success === false) {
        throw new Error(
          (typeof payload.error === "string" && payload.error) ||
            `Firecrawl scrape failed (${response.status})`,
        );
      }
      return (payload.data as FirecrawlDoc | undefined) ?? {};
    },
  };
}

export async function startBatchScrape(
  apiKey: string,
  urls: string[],
  category: Category,
  fetchImpl: typeof fetch = fetch,
  recorder?: FirecrawlRecorder,
): Promise<string> {
  const onlyMainContent = urls.every((url) => onlyMainContentFor(url));
  const body = {
    urls,
    onlyMainContent,
    maxAge: maxAgeFromEnv(),
    formats: [
      "markdown",
      {
        type: "json",
        schema: schemaFor(category),
        prompt: EXTRACT_PROMPTS[category],
      },
    ],
  };
  const response = await fetchImpl(`${FIRECRAWL_BASE}/batch/scrape`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(body),
  });
  const payload = await readJson(response);
  record(recorder, {
    method: "POST",
    url: `${FIRECRAWL_BASE}/batch/scrape`,
    body,
    status: response.status,
    response: payload,
  });
  if (!response.ok || typeof payload.id !== "string") {
    throw new Error(
      (typeof payload.error === "string" && payload.error) ||
        `Firecrawl batch scrape failed (${response.status})`,
    );
  }
  return payload.id;
}

export interface BatchStatus {
  status: string;
  data: FirecrawlDoc[];
  creditsUsed?: number;
  next?: string | null;
  completed?: number;
  total?: number;
}

export async function getBatchScrape(
  apiKey: string,
  idOrUrl: string,
  fetchImpl: typeof fetch = fetch,
  recorder?: FirecrawlRecorder,
): Promise<BatchStatus> {
  const url = idOrUrl.startsWith("http")
    ? idOrUrl
    : `${FIRECRAWL_BASE}/batch/scrape/${idOrUrl}`;
  const response = await fetchImpl(url, {
    headers: { Authorization: `Bearer ${apiKey}` },
  });
  const payload = await readJson(response);
  record(recorder, {
    method: "GET",
    url,
    status: response.status,
    response: payload,
  });
  if (!response.ok) {
    throw new Error(
      (typeof payload.error === "string" && payload.error) ||
        `Firecrawl batch status failed (${response.status})`,
    );
  }
  return {
    status: typeof payload.status === "string" ? payload.status : "unknown",
    data: Array.isArray(payload.data) ? (payload.data as FirecrawlDoc[]) : [],
    creditsUsed: typeof payload.creditsUsed === "number" ? payload.creditsUsed : undefined,
    next: typeof payload.next === "string" ? payload.next : null,
    completed: typeof payload.completed === "number" ? payload.completed : undefined,
    total: typeof payload.total === "number" ? payload.total : undefined,
  };
}

export async function collectBatchResults(
  apiKey: string,
  id: string,
  options: {
    fetchImpl?: typeof fetch;
    recorder?: FirecrawlRecorder;
    deadlineMs: number;
    pollMs?: number;
  },
): Promise<BatchStatus> {
  const fetchImpl = options.fetchImpl ?? fetch;
  const pollMs = options.pollMs ?? 2000;
  let status = "scraping";
  let creditsUsed: number | undefined;
  let completed: number | undefined;
  let total: number | undefined;
  const data: FirecrawlDoc[] = [];
  let next: string | null = `${FIRECRAWL_BASE}/batch/scrape/${id}`;

  while (Date.now() < options.deadlineMs) {
    const page = await getBatchScrape(apiKey, next ?? id, fetchImpl, options.recorder);
    status = page.status;
    creditsUsed = page.creditsUsed ?? creditsUsed;
    completed = page.completed ?? completed;
    total = page.total ?? total;
    if (page.data.length) data.push(...page.data);

    if (status === "failed" || status === "cancelled") {
      return { status, data, creditsUsed, next: page.next, completed, total };
    }

    if (status === "completed") {
      let cursor = page.next ?? null;
      const seen = new Set<string>();
      while (cursor && Date.now() < options.deadlineMs && !seen.has(cursor)) {
        seen.add(cursor);
        const more = await getBatchScrape(apiKey, cursor, fetchImpl, options.recorder);
        if (more.data.length === 0) break;
        data.push(...more.data);
        creditsUsed = more.creditsUsed ?? creditsUsed;
        cursor = more.next ?? null;
      }
      return { status, data, creditsUsed, next: cursor, completed, total };
    }

    next = `${FIRECRAWL_BASE}/batch/scrape/${id}`;
    await new Promise((resolve) => setTimeout(resolve, pollMs));
  }

  return { status: status === "completed" ? status : "timeout", data, creditsUsed, completed, total };
}
