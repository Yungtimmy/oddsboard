const SKIP_HOSTS = [
  "x.com",
  "twitter.com",
  "mobile.twitter.com",
  "linkedin.com",
  "instagram.com",
  "tiktok.com",
];

/** Official program pages preferred over form-only application links. */
export const OFFICIAL_PROGRAM_PAGES: Record<string, string> = {
  "https://form.typeform.com/to/jewlqU53":
    "https://www.heygen.com/geniverse/ambassador-program",
  "https://partners.dub.co/boat/apply": "https://boat.dev/ambassadors",
  "https://studio.tripo3d.ai/sitehost-pages/ambassador-program/apply.html":
    "https://studio.tripo3d.ai/sitehost-pages/ambassador-program/program.html",
};

export const COUNT_HOSTS = [
  "devpost.com",
  "dorahacks.io",
  "superteam.fun",
  "kaggle.com",
  "hackquest.io",
  "taikai.network",
];

export function hostnameOf(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return "";
  }
}

export function isPdfUrl(url: string): boolean {
  try {
    const path = new URL(url).pathname.toLowerCase();
    return path.endsWith(".pdf");
  } catch {
    return /\.pdf(\?|$)/i.test(url);
  }
}

export function isSkippedHost(url: string): boolean {
  const host = hostnameOf(url);
  return SKIP_HOSTS.some((skip) => host === skip || host.endsWith(`.${skip}`));
}

export function scrapeUrlFor(url: string): string {
  return OFFICIAL_PROGRAM_PAGES[url] ?? url;
}

export function prefersCountHost(url: string): boolean {
  const host = hostnameOf(url);
  return COUNT_HOSTS.some((item) => host === item || host.endsWith(`.${item}`));
}

/** Count-bearing pages often keep the count in a sidebar that onlyMainContent drops. */
export function onlyMainContentFor(url: string): boolean {
  return !prefersCountHost(url);
}

export function listingId(category: string, url: string): string {
  return `${category}:${url}`;
}

export function isDevpostUrl(url: string): boolean {
  return hostnameOf(url).endsWith("devpost.com");
}

export function superteamSlug(url: string): string | null {
  try {
    const parsed = new URL(url);
    if (!parsed.hostname.replace(/^www\./, "").endsWith("superteam.fun")) return null;
    const match = parsed.pathname.match(/\/earn\/listing\/([^/]+)/);
    return match?.[1] ?? null;
  } catch {
    return null;
  }
}
