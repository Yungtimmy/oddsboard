import { daysLeft } from "./deadline";
import type { Listing } from "./types";

export interface HackathonFilters {
  q: string;
  fmt: string;
  reg: string;
  min: string;
  due: string;
  hide: boolean;
  sort: string;
}

export interface BountyFilters {
  q: string;
  type: string;
  min: string;
  due: string;
  hide: boolean;
  sort: string;
}

export interface AmbassadorFilters {
  q: string;
  pay: string;
  cat: string;
  sort: string;
}

export const defaultHackathonFilters: HackathonFilters = {
  q: "",
  fmt: "",
  reg: "",
  min: "",
  due: "",
  hide: false,
  sort: "due",
};

export const defaultBountyFilters: BountyFilters = {
  q: "",
  type: "",
  min: "",
  due: "",
  hide: false,
  sort: "due",
};

export const defaultAmbassadorFilters: AmbassadorFilters = {
  q: "",
  pay: "",
  cat: "",
  sort: "name",
};

function haystack(listing: Listing): string {
  return [
    listing.name,
    listing.organizer ?? "",
    listing.host,
    listing.rewardText,
    listing.rewardNote ?? "",
    listing.paySummary ?? "",
    listing.ambassadorCategory ?? "",
    listing.bountyType ?? "",
    listing.eligibility ?? "",
    listing.requirements ?? "",
  ]
    .join(" ")
    .toLowerCase();
}

function dueOk(listing: Listing, due: string, now: Date): boolean {
  if (!due) return true;
  const days = daysLeft(listing.deadline, now);
  if (days == null) return false;
  return days <= Number(due);
}

export function filterHackathons(
  listings: Listing[],
  filters: HackathonFilters,
  now: Date,
): Listing[] {
  const q = filters.q.trim().toLowerCase();
  return listings.filter((listing) => {
    if (listing.category !== "hackathon") return false;
    if (q && !haystack(listing).includes(q)) return false;
    if (filters.fmt === "unknown" && listing.format != null) return false;
    if (filters.fmt === "remote" && listing.format !== "remote") return false;
    if (filters.fmt === "person" && listing.format !== "in_person") return false;
    if (filters.reg === "unknown" && listing.region != null) return false;
    if (filters.reg === "africa" && listing.region !== "africa") return false;
    if (filters.reg === "global" && listing.region !== "worldwide") return false;
    if (filters.min && (listing.rewardUsd == null || listing.rewardUsd < Number(filters.min))) {
      return false;
    }
    if (!dueOk(listing, filters.due, now)) return false;
    return true;
  });
}

export function filterBounties(
  listings: Listing[],
  filters: BountyFilters,
  now: Date,
): Listing[] {
  const q = filters.q.trim().toLowerCase();
  return listings.filter((listing) => {
    if (listing.category !== "bounty") return false;
    if (q && !haystack(listing).includes(q)) return false;
    if (filters.type && listing.bountyType !== filters.type) return false;
    if (filters.min && (listing.rewardUsd == null || listing.rewardUsd < Number(filters.min))) {
      return false;
    }
    if (!dueOk(listing, filters.due, now)) return false;
    return true;
  });
}

export function filterAmbassadors(
  listings: Listing[],
  filters: AmbassadorFilters,
): Listing[] {
  const q = filters.q.trim().toLowerCase();
  const rows = listings.filter((listing) => {
    if (listing.category !== "ambassador") return false;
    if (q && !haystack(listing).includes(q)) return false;
    if (filters.pay === "Undisclosed" && !listing.payTypes.includes("Undisclosed")) return false;
    if (filters.pay && filters.pay !== "Undisclosed" && !listing.payTypes.includes(filters.pay as Listing["payTypes"][number])) {
      return false;
    }
    if (filters.cat && listing.ambassadorCategory !== filters.cat) return false;
    return true;
  });
  rows.sort((a, b) => {
    if (filters.sort === "pay") {
      return (a.payTypes[0] ?? "").localeCompare(b.payTypes[0] ?? "") || a.name.localeCompare(b.name);
    }
    return a.name.localeCompare(b.name);
  });
  return rows;
}

export function activeFilterCount(filters: Record<string, string | boolean>): number {
  return Object.entries(filters).filter(([key, value]) => {
    if (key === "sort") return false;
    if (typeof value === "boolean") return value;
    return value !== "";
  }).length;
}
