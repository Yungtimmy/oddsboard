import { hostnameOf, isPdfUrl, isSkippedHost } from "./sources";

const RULES_PATH = /\/(rules|official-rules|detail)\/?$/i;
const GENERIC_LEGAL = /\/(legal\/)?(terms|term|privacy|cookie|cookies)(\/|$)/i;

function parsedUrl(raw: string): URL | null {
  try {
    return new URL(raw);
  } catch {
    return null;
  }
}

function pageKey(url: URL): string {
  return `${url.origin}${url.pathname.replace(/\/+$/, "") || "/"}`;
}

export function isUsefulSecondaryUrl(listingUrl: string, candidate: string): boolean {
  const base = parsedUrl(listingUrl);
  const next = parsedUrl(candidate);
  if (!base || !next) return false;
  if (isPdfUrl(candidate) || isSkippedHost(candidate)) return false;
  if (pageKey(base) === pageKey(next)) return false;
  if (GENERIC_LEGAL.test(next.pathname) && !/rules|eligibility/i.test(next.pathname)) return false;
  return true;
}

export function rulesUrlFor(listingUrl: string, markdown: string | null | undefined): string | null {
  const base = parsedUrl(listingUrl);
  if (!base) return null;
  if (hostnameOf(listingUrl).endsWith("devpost.com") && !base.pathname.replace(/\/+$/, "").endsWith("/rules")) {
    return `${base.origin}/rules`;
  }
  if (hostnameOf(listingUrl).endsWith("dorahacks.io")) {
    const match = base.pathname.match(/^\/hackathon\/([^/]+)(?:\/(detail|team|tracks))?\/?$/);
    if (match && match[2] !== "detail") return `${base.origin}/hackathon/${match[1]}/detail`;
  }
  if (!markdown) return null;
  const links = [...markdown.matchAll(/\[[^\]]*]\((https?:\/\/[^)\s]+)\)/g)].map((match) => match[1]);
  const bare = [...markdown.matchAll(/https?:\/\/[^\s)]+/g)].map((match) => match[0]);
  for (const raw of [...links, ...bare]) {
    const parsed = parsedUrl(raw);
    if (!parsed || parsed.origin !== base.origin) continue;
    if (!isUsefulSecondaryUrl(listingUrl, parsed.toString())) continue;
    const path = parsed.pathname.replace(/\/+$/, "") || "/";
    if (!RULES_PATH.test(path) && !/rules|eligibility/i.test(path)) continue;
    parsed.hash = "";
    const cleaned = parsed.toString().replace(/\/$/, "");
    if (!isUsefulSecondaryUrl(listingUrl, cleaned)) continue;
    return cleaned;
  }
  return null;
}
