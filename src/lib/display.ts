import { daysLeft } from "./deadline";
import { eligibilityLabel } from "./eligibility";
import { formatUsd } from "./reward";
import type { Listing } from "./types";

const WAT = "Africa/Lagos";

const LOGO_BY_HOST: Array<[RegExp, string]> = [
  [/devpost\.com$/i, "devpost"],
  [/dorahacks\.io$/i, "dorahacks"],
  [/hackquest\.io$/i, "hackquest"],
  [/kaggle\.com$/i, "kaggle"],
  [/taikai\.network$/i, "taikai"],
  [/superteam\.fun$/i, "superteam"],
  [/luma\.com$/i, "luma"],
  [/loops\.house$/i, "loops"],
  [/coinstats\.app$/i, "coinstats"],
  [/hackerearth\.com$/i, "hackerearth"],
  [/colosseum\.com$/i, "colosseum"],
  [/minepi\.com$/i, "minepi"],
  [/parano1d\.org$/i, "parano1d"],
  [/starfieldlabs\.ai$/i, "starfield"],
];

const HOST_LABEL: Record<string, string> = {
  Devpost: "devpost",
  DoraHacks: "dorahacks",
  HackQuest: "hackquest",
  TAIKAI: "taikai",
  Colosseum: "colosseum",
  "Superteam Earn": "superteam",
  "Starfield Labs": "starfield",
};

const HOST_NAME: Record<string, string> = {
  "kaggle.com": "Kaggle",
  "luma.com": "Luma",
  "loops.house": "Loops",
  "coinstats.app": "CoinStats",
  "hackerearth.com": "HackerEarth",
  "minepi.com": "Pi Network",
  "hackathon.parano1d.org": "Parano1d",
  "starfieldlabs.ai": "Starfield Labs",
};

export function formatDayShort(deadline: string): string {
  const date = new Date(deadline);
  return new Intl.DateTimeFormat("en-GB", {
    day: "numeric",
    month: "short",
    timeZone: WAT,
  }).format(date);
}

export function formatYear(deadline: string): string {
  return new Intl.DateTimeFormat("en-GB", { year: "numeric", timeZone: WAT }).format(new Date(deadline));
}

export function checkedCopy(iso: string | null): { long: string; short: string } {
  if (!iso) return { long: "Not checked yet", short: "Not checked" };
  const parts = new Intl.DateTimeFormat("en-GB", {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
    timeZone: WAT,
  }).formatToParts(new Date(iso));
  const get = (type: string) => parts.find((part) => part.type === type)?.value ?? "";
  const time = `${get("hour")}:${get("minute")} WAT`;
  return {
    long: `Last checked ${get("day")} ${get("month")}, ${time}`,
    short: `Checked ${time}`,
  };
}

export function formatCount(value: number): string {
  return value.toLocaleString("en-US");
}

export function countNoun(listing: Listing): string {
  if (listing.countLabel) return listing.countLabel.toLowerCase();
  return listing.category === "bounty" ? "submissions" : "entrants";
}

export function daysLabel(days: number): string {
  return days === 1 ? "1 day left" : `${days} days left`;
}

export function urgency(days: number | null): "hot" | "warm" | "cool" | "" {
  if (days == null) return "";
  if (days <= 7) return "hot";
  if (days <= 14) return "warm";
  return "cool";
}

export function listingDays(listing: Listing, now: Date): number | null {
  const deadlineDays = listing.deadline ? daysLeft(listing.deadline, now) : null;
  const entryDays = listing.entryCloseAt ? daysLeft(listing.entryCloseAt, now) : null;
  if (entryDays != null && entryDays >= 0 && (deadlineDays == null || entryDays < deadlineDays)) return entryDays;
  return deadlineDays;
}

export function closeLabel(listing: Listing, now: Date): string | null {
  if (!listing.entryCloseAt || !listing.entryCloseLabel) return null;
  const entryDays = daysLeft(listing.entryCloseAt, now);
  const deadlineDays = listing.deadline ? daysLeft(listing.deadline, now) : null;
  if (entryDays == null || entryDays < 0) return null;
  if (deadlineDays != null && entryDays >= deadlineDays) return null;
  return listing.entryCloseLabel;
}

export function heroPrize(listing: Listing): string {
  return cashDisplay(listing);
}

export function cashDisplay(listing: Listing): string {
  if (listing.rewardUsd != null && listing.rewardUsd > 0) return `${formatUsd(listing.rewardUsd)} cash`;
  return prizeDisplay(listing);
}

export function creditsLine(listing: Listing): string | null {
  return listing.rewardKinds.includes("credits") ? "+ credits" : null;
}

export function tokenLabel(listing: Listing): string | null {
  const match = `${listing.rewardText} ${listing.rewardNote ?? ""}`.match(/\b(USDC|USDT|USDG|NOID)\b/i);
  return match ? match[1].toUpperCase() : null;
}

export function advertisedDisplay(listing: Listing): string | null {
  if (listing.advertisedUsd == null || listing.rewardUsd == null || listing.advertisedUsd <= listing.rewardUsd) return null;
  return `${formatUsd(listing.advertisedUsd)} advertised`;
}

export function prizeDisplay(listing: Listing): string {
  const text = listing.rewardText.replace(/\s+/g, " ").trim();
  if (!text) return "Not stated";
  if (listing.rewardUsd != null && listing.rewardUsd > 0) return `${formatUsd(listing.rewardUsd)} cash`;
  if (listing.rewardUsd == null) {
    const named = text.match(/^\$[\d,]+(?:\.\d+)?\s+prize(?:\s+(?:pool|fund))?/i);
    if (named) return named[0];
    const naira = text.match(/₦\s*[\d,.]+(?:\s*[MBK])?/i);
    if (naira) return naira[0].replace(/\s+/g, "");
    const first = (text.split(/[:;(]/)[0] ?? text).trim();
    if (first.length <= 42) return first;
    return first;
  }
  if (text.length <= 24) return text;

  const lead = text.match(
    /^\$?\s*[\d,]+(?:\.\d+)?\+?\s*(?:USDC|USDT|USDG|USD|cash)?/i,
  );
  if (lead && lead[0].trim().length >= 2 && lead[0].trim().length <= 24) {
    return lead[0].trim();
  }

  const stable = text.match(/\b(USDC|USDT|USDG)\b/i);
  const amount = listing.rewardUsd.toLocaleString("en-US");
  if (stable) return `${amount} ${stable[1].toUpperCase()}`;
  return formatUsd(listing.rewardUsd);
}

export function hostLabel(listing: Listing): string {
  return HOST_NAME[listing.host] ?? listing.host;
}

export function sourceLine(listing: Listing): string {
  if (listing.category === "ambassador") {
    return listing.ambassadorCategory ?? hostLabel(listing);
  }
  const org = listing.organizer?.trim() || "";
  const host = hostLabel(listing).trim();
  if (listing.category === "bounty") {
    const parts = [org, host].filter(Boolean);
    return [...new Set(parts)].join(" · ") || host;
  }
  if (org && host && org.toLowerCase().includes(host.toLowerCase())) return org;
  if (org && host && host.toLowerCase().includes(org.toLowerCase())) return host;
  return [org, host].filter(Boolean).join(" · ") || host;
}

export function shortName(name: string): string {
  return name.replace(/\(.*$/, "").replace(/:.*$/, "").trim() || name;
}

export function initials(label: string): string {
  const words = label
    .replace(/[^\p{L}\p{N} ]/gu, "")
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2);
  return words.map((word) => word[0]?.toUpperCase() ?? "").join("") || "?";
}

function hostname(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return "";
  }
}

export function logoSrc(listing: Listing): string | null {
  const named = HOST_LABEL[listing.host];
  if (named) return `/assets/${named}.png`;
  const host = hostname(listing.url) || listing.host;
  for (const [pattern, file] of LOGO_BY_HOST) {
    if (pattern.test(host) || pattern.test(listing.host)) return `/assets/${file}.png`;
  }
  if (/superteam\./i.test(listing.url) || listing.host === "Superteam Earn") {
    return "/assets/superteam.png";
  }
  return null;
}

export function logoLabel(listing: Listing): string {
  if (listing.category === "ambassador") return listing.name.replace(/\(.*$/, "");
  return listing.host || listing.name;
}

export function formatLabel(listing: Listing): string {
  if (listing.format === "remote") return "Remote";
  if (listing.format === "in_person") return "In person";
  return "Not stated";
}

export function regionLabel(listing: Listing): string {
  if (listing.eligibilityScope === "worldwide") return "Worldwide";
  if (listing.eligibilityScope === "exclude") return "Worldwide, with exclusions";
  if (listing.eligibilityScope === "include") {
    if (listing.includeRegions.includes("africa")) return "Africa";
    return "Named countries";
  }
  return "Not stated";
}

export function cantRankLabel(listing: Listing): string {
  if (listing.count == null) return "Can’t rank";
  if (listing.count === 0) return "None yet";
  return "No cash total";
}

export function eligibilityNote(listing: Listing): string {
  return eligibilityLabel(listing);
}
