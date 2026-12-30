import type { CatchFlag, CatchKind, Listing } from "./types";

export const CATCH_LABELS: Record<CatchKind, string> = {
  entry_fee: "Entry fee",
  real_funds: "Real funds required",
  mainnet_volume: "Mainnet volume required",
  in_person: "In-person final",
  travel: "Travel required",
  students_only: "Students only",
  age_limit: "Age limit",
  team_required: "Team required",
  kyc: "KYC",
  paid_tool: "Paid tool required",
  unpaid_work: "Unpaid work required",
  no_ai: "No AI-generated work",
  follower_minimum: "Follower minimum",
  no_vc: "No venture funding",
  milestones: "Prizes depend on milestones",
};

export function catchLabel(kind: CatchKind): string {
  return CATCH_LABELS[kind];
}

export function isCatchKind(value: string): value is CatchKind {
  return value in CATCH_LABELS;
}

export function cashOnly(listing: Listing): boolean {
  return listing.rewardUsd != null && listing.rewardUsd > 0;
}

export function showsAdvertisedSplit(listing: Listing): boolean {
  return (
    listing.advertisedUsd != null &&
    listing.rewardUsd != null &&
    listing.advertisedUsd > listing.rewardUsd
  );
}

export function receiptCredit(receipt: { source: string; sourceName: string | null }): string {
  if (receipt.source === "firecrawl") return "Read from the source by Firecrawl";
  if (receipt.source === "public-api") {
    return receipt.sourceName ? `Read from the ${receipt.sourceName}` : "Read from a public API";
  }
  return "Read from the source page";
}

export function emptyCatch(): CatchFlag[] {
  return [];
}
