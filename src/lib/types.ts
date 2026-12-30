export type Category = "hackathon" | "bounty" | "ambassador";

export type DeadlineKind = "date" | "rolling" | "unpublished";

export type HackathonFormat = "remote" | "in_person";

export type HackathonRegion = "africa" | "worldwide";

export type BountyType = "Content" | "Video" | "Dev" | "AI";

export type PayType = "Cash" | "Tokens" | "Credits" | "Perks" | "Undisclosed";

export type CountSource = "firecrawl" | "public-page" | "public-api";

export type EligibilityScope = "worldwide" | "include" | "exclude" | "unknown";

export type RewardKind = "cash" | "credits" | "perks" | "tokens" | "funding";

export type CatchKind =
  | "entry_fee"
  | "real_funds"
  | "mainnet_volume"
  | "in_person"
  | "travel"
  | "students_only"
  | "age_limit"
  | "team_required"
  | "kyc"
  | "paid_tool"
  | "unpaid_work"
  | "no_ai"
  | "follower_minimum"
  | "no_vc"
  | "milestones";

export type ReceiptSource = "firecrawl" | "public-api" | "public-page";

export interface Receipt {
  field: string;
  quote: string;
  sourceUrl: string;
  source: ReceiptSource;
  /** Present for public API quotes, for example "Superteam Earn API". */
  sourceName: string | null;
}

export interface CatchFlag {
  kind: CatchKind;
  label: string;
}

export interface Listing {
  id: string;
  category: Category;
  name: string;
  organizer: string | null;
  host: string;
  url: string;
  applyUrl: string | null;
  rewardText: string;
  rewardNote: string | null;
  /** USD-comparable cash total. Null when the reward cannot honestly be ranked in USD. */
  rewardUsd: number | null;
  sharedPool: boolean;
  count: number | null;
  countLabel: string | null;
  countSource: CountSource | null;
  /** When this listing's count was last observed. */
  countObservedAt: string | null;
  deadline: string | null;
  deadlineKind: DeadlineKind;
  format: HackathonFormat | null;
  region: HackathonRegion | null;
  /** Who may enter, when the source states it. Null means not stated. */
  eligibility: string | null;
  /** unknown stays visible. Never treat a missing scope as worldwide. */
  eligibilityScope: EligibilityScope;
  includeCountries: string[];
  includeRegions: string[];
  excludeCountries: string[];
  /** Advertised total when it is larger than the cash prize. Null when they match or cash is unknown. */
  advertisedUsd: number | null;
  rewardKinds: RewardKind[];
  catches: CatchFlag[];
  /** True only when a source says entry is free or needs no purchase. Null means not confirmed. */
  noCostToEnter: boolean | null;
  receipts: Receipt[];
  bountyType: BountyType | null;
  ambassadorCategory: string | null;
  payTypes: PayType[];
  paySummary: string | null;
  requirements: string | null;
  checkedByFirecrawl: boolean;
  /** When this listing was last successfully checked by Firecrawl. */
  checkedAt: string | null;
  /** Earlier close that decides whether someone can still enter, such as registration. */
  entryCloseAt: string | null;
  entryCloseLabel: string | null;
  /** Fields a curator set or cleared on purpose. Refresh must not refill them. */
  curatedLocks: string[];
  rejectedCatches: CatchKind[];
  rejectedReceiptQuotes: string[];
}

export interface Snapshot {
  version: 1;
  /** Bumped when a curated deploy must replace an older Blob snapshot. */
  curationVersion: number;
  kind: "seed" | "firecrawl";
  generatedAt: string;
  /** Set only after a successful Firecrawl refresh. Null for seed data. */
  lastCheckedAt: string | null;
  countsObservedAt: string | null;
  notice: string;
  listings: Listing[];
}

export interface SeedHackathon {
  Link: string;
  Platform: string;
  "Prize Pool": string;
  "Deadline (WAT)": string | null;
  Hackathon: string;
  Eligibility?: string | null;
  Requirements?: string | null;
  Format?: HackathonFormat | null;
}

export interface SeedBounty {
  "Deadline (WAT)": string | null;
  Type: string;
  Platform: string;
  Reward: string;
  Link: string;
  Bounty: string;
  Eligibility?: string | null;
  Requirements?: string | null;
  Format?: HackathonFormat | null;
}

export interface SeedAmbassador {
  "Deadline (WAT)": string | null;
  "Perks / Pay": string;
  Category: string;
  Application: string;
  Program: string;
  Eligibility?: string | null;
  Requirements?: string | null;
}

export interface SeedFile {
  hackathons: SeedHackathon[];
  bounties: SeedBounty[];
  ambassadors: SeedAmbassador[];
}

export interface FieldReview {
  listingId: string;
  url: string;
  field: string;
  curated: string | number | boolean | null;
  observed: string | number | boolean | null;
  source: "firecrawl" | "public-api";
  evidence: string | null;
  applied: boolean;
}

export interface VerifiedCount {
  url: string;
  count: number;
  countLabel: string;
  countSource: CountSource;
  format?: HackathonFormat | null;
  observedAt: string;
  note: string;
}
