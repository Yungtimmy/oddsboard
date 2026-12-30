import type { DeadlineKind } from "./types";

const WAT = "Africa/Lagos";

const ROLLING_RE = /\b(rolling|ongoing|no deadline|open until filled|applications? (?:are )?reviewed on a rolling basis)\b/i;

export function parseDeadlineKind(
  deadline: string | null | undefined,
  sourceText?: string | null,
): DeadlineKind {
  if (deadline) return "date";
  if (sourceText && ROLLING_RE.test(sourceText)) {
    return "rolling";
  }
  return "unpublished";
}

export function hasRollingEvidence(text: string | null | undefined): boolean {
  return Boolean(text && ROLLING_RE.test(text));
}

export function isExpired(deadline: string | null, now: Date): boolean {
  if (!deadline) return false;
  const time = new Date(deadline).getTime();
  if (Number.isNaN(time)) return false;
  return time < now.getTime();
}

export function daysLeft(deadline: string | null, now: Date): number | null {
  if (!deadline) return null;
  const time = new Date(deadline).getTime();
  if (Number.isNaN(time)) return null;
  return Math.ceil((time - now.getTime()) / 86_400_000);
}

export function formatDay(deadline: string): string {
  const date = new Date(deadline);
  return new Intl.DateTimeFormat("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: WAT,
  }).format(date);
}

export function formatChecked(iso: string): string {
  const date = new Date(iso);
  const parts = new Intl.DateTimeFormat("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
    timeZone: WAT,
  }).formatToParts(date);
  const get = (type: string) => parts.find((part) => part.type === type)?.value ?? "";
  return `${get("day")} ${get("month")} ${get("year")}, ${get("hour")}:${get("minute")} WAT`;
}

export function hasExplicitTimezone(value: string): boolean {
  return /(?:Z|[+-]\d{2}:?\d{2})$/i.test(value.trim());
}

export function isDateOnly(value: string): boolean {
  return /^\d{4}-\d{2}-\d{2}$/.test(value.trim());
}

/** True for timestamps that look like a date with an invented midnight clock. */
export function isMidnightPlaceholder(iso: string): boolean {
  return /T00:00:00(?:\.000)?(?:Z|[+-]00:00)?$/i.test(iso);
}

/**
 * Accept date-only values and timestamps that carry an explicit timezone.
 * Timezone-less datetimes are rejected so server TZ cannot shift the deadline.
 */
export function normalizeDeadlineInput(value: string | null | undefined): string | null {
  if (!value) return null;
  const trimmed = value.trim();
  if (!trimmed) return null;
  if (isDateOnly(trimmed)) {
    return `${trimmed}T23:59:00.000+01:00`;
  }
  if (!hasExplicitTimezone(trimmed) && /T\d{2}:\d{2}/.test(trimmed)) {
    return null;
  }
  if (!hasExplicitTimezone(trimmed) && !isDateOnly(trimmed)) {
    return null;
  }
  const date = new Date(trimmed);
  if (Number.isNaN(date.getTime())) return null;
  return date.toISOString();
}

export function deadlineEvidenceSupports(
  iso: string,
  evidence: string | null | undefined,
  timezone: string | null | undefined,
): boolean {
  if (!evidence && !timezone) return false;
  const text = `${evidence ?? ""} ${timezone ?? ""}`;
  if (!text.trim()) return false;
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return false;

  const year = String(date.getUTCFullYear());
  if (!text.includes(year) && !/\b(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)/i.test(text)) {
    // Evidence may still name a clock time and zone without repeating the year.
    if (!/\d{1,2}:\d{2}/.test(text) && !/\b(utc|gmt|wat|pt|pst|pdt|et|est)\b/i.test(text)) {
      return false;
    }
  }

  const hasZone =
    Boolean(timezone && timezone.trim()) ||
    /\b(utc|gmt|wat|eat|cet|pst|pdt|pt|est|edt|et)\b/i.test(text) ||
    /utc\s*[+-]\s*\d{1,2}/i.test(text) ||
    /[+-]\d{2}:?\d{2}/.test(text) ||
    /pacific|eastern|lagos/i.test(text);
  return hasZone;
}

export interface DeadlineResolution {
  deadline: string | null;
  deadlineKind: DeadlineKind;
  acceptedNew: boolean;
}

export function resolveDeadline(options: {
  previousDeadline: string | null;
  previousKind: DeadlineKind;
  extractedIso: string | null;
  extractedRolling: boolean | null;
  evidence: string | null;
  timezone: string | null;
  rollingEvidence: string | null;
}): DeadlineResolution {
  const normalized = normalizeDeadlineInput(options.extractedIso);
  const rollingEvidence = hasRollingEvidence(options.rollingEvidence) || hasRollingEvidence(options.evidence);

  if (normalized) {
    const supported = deadlineEvidenceSupports(normalized, options.evidence, options.timezone);
    const placeholder = isMidnightPlaceholder(normalized) && !/\b00:00\b|\bmidnight\b/i.test(options.evidence ?? "");
    if (supported && !placeholder) {
      return { deadline: normalized, deadlineKind: "date", acceptedNew: true };
    }
    if (options.previousDeadline) {
      return {
        deadline: options.previousDeadline,
        deadlineKind: "date",
        acceptedNew: false,
      };
    }
    if (!placeholder && hasExplicitTimezone(options.extractedIso ?? "") && supported) {
      return { deadline: normalized, deadlineKind: "date", acceptedNew: true };
    }
    return {
      deadline: options.previousDeadline,
      deadlineKind: options.previousDeadline ? "date" : options.previousKind,
      acceptedNew: false,
    };
  }

  if (options.extractedRolling === true && rollingEvidence) {
    return { deadline: null, deadlineKind: "rolling", acceptedNew: true };
  }

  // A missing or unsupported rolling flag must not wipe an existing rolling status.
  if (options.previousKind === "rolling") {
    return { deadline: options.previousDeadline, deadlineKind: "rolling", acceptedNew: false };
  }

  if (options.previousDeadline) {
    return { deadline: options.previousDeadline, deadlineKind: "date", acceptedNew: false };
  }

  return { deadline: null, deadlineKind: "unpublished", acceptedNew: false };
}
