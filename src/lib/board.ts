import { dropExpired } from "./refresh";
import { loadSnapshot } from "./store";
import type { Listing, Snapshot } from "./types";

export async function loadBoard(now = new Date()): Promise<Snapshot> {
  const snapshot = await loadSnapshot();
  return {
    ...snapshot,
    listings: dropExpired(snapshot.listings, now),
  };
}

export function byCategory(listings: Listing[], category: Listing["category"]): Listing[] {
  return listings.filter((listing) => listing.category === category);
}
