import type { Listing } from "./types";

/** Extra hosts that belong to the same listing, such as a rules page or a public program page. */
const COMPANION_HOSTS: Record<string, string[]> = {
  "bounty:https://aif.runwayml.com/": ["aiff.runwayml.com", "aif.runwayml.com"],
  "hackathon:https://www.kaggle.com/competitions/physical-engineerings-last-exam": ["kaggle.com"],
  "ambassador:https://docs.google.com/forms/d/e/1FAIpQLScWWbdz1exTmOb7o62r884k7GK_ckVOX4-GRlDSQh-rr5LZdQ/viewform": [
    "commandcode.ai",
    "docs.google.com",
  ],
  "ambassador:https://stellar.gitbook.io/ambassador-program/get-involved/become-an-ambassador": ["stellar.gitbook.io"],
  "ambassador:https://forms.gle/5CoeJu2wBhqMmnwm6": ["blog.vent.africa", "forms.gle"],
  "ambassador:https://okx-events.typeform.com/to/QYbKuc2Q": ["okx.com", "okx-events.typeform.com"],
  "ambassador:https://anysphere.typeform.com/campus-spring27": ["grok.com", "anysphere.typeform.com"],
  "bounty:https://t.me/contest/464": ["tg.me", "t.me"],
  "bounty:https://monica.cash/creator-challenge/seasons/money-in-motion": ["monica.cash"],
  "ambassador:https://partners.dub.co/boat/apply": ["boat.dev", "partners.dub.co"],
  "hackathon:https://hackathon.parano1d.org/": ["hackathon.parano1d.org"],
  "bounty:https://cascadestudio.ai/competition": ["cascadestudio.ai"],
  "hackathon:https://cognizant-agenticweb.devpost.com/": ["cognizant-agenticweb.devpost.com"],
};

function hostOf(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, "").toLowerCase();
  } catch {
    return "";
  }
}

export function listingHosts(listing: Listing): Set<string> {
  const hosts = new Set<string>();
  const listingHost = hostOf(listing.url);
  if (listingHost) hosts.add(listingHost);
  if (listing.applyUrl) {
    const applyHost = hostOf(listing.applyUrl);
    if (applyHost) hosts.add(applyHost);
  }
  for (const host of COMPANION_HOSTS[listing.id] ?? []) hosts.add(host.replace(/^www\./, ""));
  return hosts;
}

export function receiptBelongsToListing(listing: Listing, sourceUrl: string): boolean {
  const host = hostOf(sourceUrl);
  if (!host) return false;
  return listingHosts(listing).has(host);
}

export function pagesForListing<T extends { url: string }>(listing: Listing, pages: T[]): T[] {
  return pages.filter((page) => receiptBelongsToListing(listing, page.url));
}
