import type { FirecrawlDoc } from "./firecrawl";

export function isEmptyExtraction(json: Record<string, unknown> | null | undefined): boolean {
  if (!json || typeof json !== "object") return true;
  return Object.values(json).every((value) => {
    if (value == null) return true;
    if (typeof value === "string") return value.trim() === "";
    if (Array.isArray(value)) return value.length === 0;
    return false;
  });
}

export function docStatusCode(doc: FirecrawlDoc): number | null {
  const code = doc.metadata?.statusCode;
  return typeof code === "number" ? code : null;
}

export function extractionFailureReason(doc: FirecrawlDoc | null | undefined): string | null {
  if (!doc) return "missing-document";
  const status = docStatusCode(doc);
  if (status != null && (status < 200 || status >= 400)) return `status-${status}`;
  if (doc.metadata?.error) return "metadata-error";
  const json = doc.json && typeof doc.json === "object" ? doc.json : null;
  if (!json) return "missing-json";
  if (isEmptyExtraction(json)) return "empty-extraction";
  return null;
}
