export const KEENABLE_BASE = "https://api.keenable.ai";
export const KEENABLE_SEARCH_CAP = 12;
export const KEENABLE_FETCH_CAP = 30;
export const KEENABLE_TIME_BUDGET_MS = 50_000;
export const KEENABLE_MONTHLY_FREE_CAP = 100_000;

export interface KeenableUsage {
  credits?: number;
  paid?: boolean;
}

export interface KeenableSearchResult {
  title?: string;
  url?: string;
  snippet?: string;
  published_at?: string;
  acquired_at?: string;
}

export interface KeenableFetchResult {
  url?: string;
  title?: string;
  content?: string;
  structured?: Record<string, unknown> | null;
  status?: string;
  error?: { status?: number; code?: string; message?: string };
  usage?: KeenableUsage;
}

export interface KeenableRecorderEvent {
  at: string;
  method: string;
  url: string;
  body?: unknown;
  status: number;
  response: unknown;
}

export type KeenableRecorder = (event: KeenableRecorderEvent) => void;

export interface KeenableMonthUsage {
  month: string;
  searches: number;
  fetches: number;
  paidSeen: boolean;
}

export class KeenableBudget {
  searches = 0;
  fetches = 0;
  stopped = false;
  stopReason: string | null = null;

  constructor(
    readonly searchCap = KEENABLE_SEARCH_CAP,
    readonly fetchCap = KEENABLE_FETCH_CAP,
    private month: KeenableMonthUsage | null = null,
  ) {}

  canSearch(): boolean {
    if (this.stopped || this.searches >= this.searchCap) return false;
    if (this.month?.paidSeen) return false;
    if (this.month && this.month.searches + this.month.fetches >= KEENABLE_MONTHLY_FREE_CAP) return false;
    return true;
  }

  canFetch(pages: number): boolean {
    if (this.stopped || pages <= 0 || this.fetches + pages > this.fetchCap) return false;
    if (this.month?.paidSeen) return false;
    if (this.month && this.month.searches + this.month.fetches + pages > KEENABLE_MONTHLY_FREE_CAP) return false;
    return true;
  }

  noteUsage(usage: KeenableUsage | undefined, kind: "search" | "fetch", pages = 1): void {
    if (kind === "search") this.searches += 1;
    else this.fetches += pages;
    if (this.month) {
      if (kind === "search") this.month.searches += 1;
      else this.month.fetches += pages;
    }
    if (usage?.paid) {
      this.stopped = true;
      this.stopReason = "paid-balance";
      if (this.month) this.month.paidSeen = true;
    }
  }

  stop(reason: string): void {
    this.stopped = true;
    this.stopReason = reason;
  }

  monthUsage(): KeenableMonthUsage | null {
    return this.month;
  }
}

export function keenableApiKey(env: NodeJS.ProcessEnv = process.env): string | undefined {
  const key = env.KEENABLE_API_KEY?.trim();
  return key ? key : undefined;
}

export function currentKeenableMonth(now = new Date()): string {
  return now.toISOString().slice(0, 7);
}

function headers(apiKey: string, sessionId: string): Record<string, string> {
  return {
    "X-API-Key": apiKey,
    "Content-Type": "application/json",
    "X-Keenable-Title": "Oddsboard",
    "X-Keenable-Session-Id": sessionId,
  };
}

async function readJson(response: Response): Promise<Record<string, unknown>> {
  try {
    return (await response.json()) as Record<string, unknown>;
  } catch {
    return {};
  }
}

function retryAfterMs(response: Response, payload: Record<string, unknown>): number {
  const header = response.headers.get("retry-after");
  const fromHeader = header ? Number(header) : NaN;
  const fromBody = typeof payload.retry_after_seconds === "number" ? payload.retry_after_seconds : NaN;
  const seconds = Number.isFinite(fromHeader) ? fromHeader : Number.isFinite(fromBody) ? fromBody : 1;
  return Math.min(5_000, Math.max(0, seconds * 1000));
}

async function sleep(ms: number): Promise<void> {
  await new Promise((resolve) => setTimeout(resolve, ms));
}

async function keyedPost(
  apiKey: string,
  path: string,
  body: unknown,
  options: {
    fetchImpl: typeof fetch;
    recorder?: KeenableRecorder;
    sessionId: string;
    timeoutMs: number;
    retry429: boolean;
  },
): Promise<{ response: Response; payload: Record<string, unknown> } | null> {
  const url = `${KEENABLE_BASE}${path}`;
  const send = () =>
    options.fetchImpl(url, {
      method: "POST",
      headers: headers(apiKey, options.sessionId),
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(options.timeoutMs),
    });

  let response: Response;
  try {
    response = await send();
  } catch {
    return null;
  }
  let payload = await readJson(response);
  if (response.status === 429 && options.retry429) {
    await sleep(retryAfterMs(response, payload));
    try {
      response = await send();
      payload = await readJson(response);
    } catch {
      return null;
    }
  }
  options.recorder?.({
    at: new Date().toISOString(),
    method: "POST",
    url,
    body,
    status: response.status,
    response: payload,
  });
  return { response, payload };
}

export async function keenableSearch(
  apiKey: string,
  body: Record<string, unknown>,
  options: {
    fetchImpl?: typeof fetch;
    recorder?: KeenableRecorder;
    sessionId: string;
    budget: KeenableBudget;
  },
): Promise<KeenableSearchResult[]> {
  if (!options.budget.canSearch()) return [];
  const result = await keyedPost(apiKey, "/v1/search", body, {
    fetchImpl: options.fetchImpl ?? fetch,
    recorder: options.recorder,
    sessionId: options.sessionId,
    timeoutMs: 30_000,
    retry429: true,
  });
  if (!result) {
    options.budget.searches += 1;
    return [];
  }
  if (result.response.status === 401) {
    options.budget.stop("unauthorized");
    return [];
  }
  if (result.response.status === 402) {
    options.budget.stop("insufficient-credits");
    return [];
  }
  if (!result.response.ok) {
    options.budget.searches += 1;
    return [];
  }
  options.budget.noteUsage(result.payload.usage as KeenableUsage | undefined, "search");
  return Array.isArray(result.payload.results) ? (result.payload.results as KeenableSearchResult[]) : [];
}

export async function keenableFetch(
  apiKey: string,
  urls: string[],
  options: {
    fetchImpl?: typeof fetch;
    recorder?: KeenableRecorder;
    sessionId: string;
    budget: KeenableBudget;
    schema?: Record<string, unknown>;
    prompt?: string;
  },
): Promise<KeenableFetchResult[]> {
  const unique = [...new Set(urls)].slice(0, 20);
  if (!options.budget.canFetch(unique.length)) return [];
  const body = {
    urls: unique,
    content: {
      max_chars: 20_000,
      ...(options.prompt ? { prompt: options.prompt } : {}),
      ...(options.schema ? { schema: options.schema } : {}),
    },
    retrieval: { max_age_hours: 24 },
  };
  const result = await keyedPost(apiKey, "/v1/fetch", body, {
    fetchImpl: options.fetchImpl ?? fetch,
    recorder: options.recorder,
    sessionId: options.sessionId,
    timeoutMs: 45_000,
    // A timed-out or unclassified fetch may already have been charged.
    retry429: true,
  });
  if (!result) {
    options.budget.fetches += unique.length;
    return [];
  }
  if (result.response.status === 401) {
    options.budget.stop("unauthorized");
    return [];
  }
  if (result.response.status === 402) {
    options.budget.stop("insufficient-credits");
    return [];
  }
  if (!result.response.ok) {
    options.budget.fetches += unique.length;
    return [];
  }
  const results = Array.isArray(result.payload.results) ? (result.payload.results as KeenableFetchResult[]) : [];
  const paid =
    results.some((item) => item.usage?.paid) || Boolean((result.payload.usage as KeenableUsage | undefined)?.paid);
  options.budget.noteUsage({ paid }, "fetch", unique.length);
  return results;
}

export const PRESCREEN_SCHEMA = {
  type: "object",
  properties: {
    name: { type: ["string", "null"] },
    deadline: { type: ["string", "null"] },
    status_evidence: { type: ["string", "null"] },
    reward: { type: ["string", "null"] },
    entry_cost: { type: ["string", "null"] },
    location_and_eligibility: { type: ["string", "null"] },
  },
  required: ["name", "deadline", "status_evidence", "reward", "entry_cost", "location_and_eligibility"],
  additionalProperties: false,
};
