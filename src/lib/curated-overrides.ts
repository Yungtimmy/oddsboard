import { pruneListingReceipts } from "./enrich";
import { applyPublishedSnapshot } from "./launch-fixes";
import { pagesForListing } from "./listing-pages";
import { quoteAppearsIn } from "./quotes";
import type { CatchFlag, CatchKind, Listing, PayType, Receipt, RewardKind } from "./types";

export interface SavedPage {
  url: string;
  text: string;
}

export interface CuratedReceipt {
  field: string;
  quote: string;
}

export interface CuratedOverride {
  id: string;
  patch?: Partial<Listing>;
  receipts?: CuratedReceipt[];
  replaceFields?: string[];
  dropQuotes?: string[];
  dropCatchKinds?: CatchKind[];
  addCatches?: CatchFlag[];
}

export const DROP_LISTING_IDS = [
  "bounty:https://superteam.fun/earn/listing/ai-in-action-share-your-workflows-strategies-and-setups",
];

function ageCatch(label = "Age limit: 18+"): CatchFlag {
  return { kind: "age_limit", label };
}

export const CURATED_OVERRIDES: CuratedOverride[] = [
  {
    id: "hackathon:https://luma.com/jdrcdows",
    patch: {
      eligibilityScope: "worldwide",
      eligibility: "Open worldwide, except countries where prizes can't legally be paid out.",
      region: "worldwide",
    },
    replaceFields: ["deadline"],
    receipts: [
      { field: "deadline", quote: "Sun 17 Jan, 12:00: submissions close" },
      { field: "catch:age_limit", quote: "Teams of 1–4. 18+." },
    ],
    addCatches: [ageCatch()],
  },
  {
    id: "hackathon:https://coinstats.app/api/hackathon/",
    patch: {
      eligibilityScope: "worldwide",
      includeCountries: [],
      includeRegions: [],
      excludeCountries: [],
      eligibility: "Anyone 18 or older, anywhere the hackathon is legally allowed.",
      region: "worldwide",
    },
    replaceFields: ["eligibility", "deadline"],
    receipts: [
      { field: "eligibility", quote: "Anyone 18 or older, anywhere the hackathon is legally allowed." },
      { field: "deadline", quote: "Feb 15 Submissions close" },
      { field: "registration", quote: "Registration opens December 14 and closes January 19." },
    ],
    addCatches: [ageCatch()],
  },
  {
    id: "hackathon:https://www.hackquest.io/hackathons/BNB-Privacy-Hackathon",
    patch: {
      eligibilityScope: "unknown",
      includeCountries: [],
      includeRegions: [],
      excludeCountries: [],
      eligibility: null,
      rewardNote: "The $65,000 headline includes a Zama track paid in cUSDT. Separate AWS credits are not counted as cash.",
    },
    replaceFields: ["eligibility", "prize"],
    receipts: [
      { field: "prize", quote: "65,000 USD" },
      { field: "prize", quote: "10,000 cUSDT across up to five winners." },
    ],
  },
  {
    id: "hackathon:https://starfieldlabs.ai/ai-hackathons/ultimate-ai-game-hackathon",
    patch: {
      eligibilityScope: "worldwide",
      includeCountries: [],
      excludeCountries: [],
      eligibility: "Open to everyone, anywhere in the world.",
      rewardUsd: null,
      rewardKinds: ["perks"],
      region: "worldwide",
    },
    replaceFields: ["eligibility", "prize"],
    receipts: [
      { field: "eligibility", quote: "Open to everyone, anywhere in the world." },
      { field: "prize", quote: "Loot drop: PS5 Pro + GTA VI + ElevenLabs Pro for every member of the winning team" },
    ],
    addCatches: [ageCatch()],
  },
  {
    id: "bounty:https://higgsfield.ai/contests/arena-zero",
    patch: {
      eligibilityScope: "worldwide",
      includeCountries: [],
      excludeCountries: [],
      eligibility: "Enter from any country where local law permits contests.",
      noCostToEnter: null,
    },
    replaceFields: ["eligibility", "prize", "no_cost"],
    receipts: [
      { field: "eligibility", quote: "Enter from any country where local law permits contests." },
      { field: "catch:age_limit", quote: "Entrants must be 18 or older." },
    ],
    addCatches: [ageCatch()],
  },
  {
    id: "bounty:https://www.piclumen.com/piclumen-happywan-creator-challenge/",
    patch: {
      eligibilityScope: "unknown",
      includeCountries: [],
      excludeCountries: [],
      eligibility:
        "Anyone aged 18 or older with a valid PicLumen account can participate, provided their country or region is eligible for PicLumen services and prize distribution.",
      rewardUsd: 2250,
      advertisedUsd: 3709.88,
      rewardKinds: ["cash", "credits"],
    },
    replaceFields: ["eligibility", "prize"],
    receipts: [
      {
        field: "eligibility",
        quote:
          "Anyone aged 18 or older with a valid PicLumen account can participate, provided their country or region is eligible for PicLumen services and prize distribution.",
      },
      { field: "prize", quote: "$2,250 in cash + 190,000 Lumens" },
    ],
    addCatches: [ageCatch()],
  },
  {
    id: "bounty:https://www.chromaawards.com/",
    patch: {
      eligibilityScope: "unknown",
      includeCountries: [],
      excludeCountries: [],
      eligibility: null,
      rewardUsd: 25750,
    },
    replaceFields: ["eligibility", "prize"],
    receipts: [{ field: "prize", quote: "Prize Total $25,750" }],
  },
  {
    id: "ambassador:https://docs.google.com/forms/d/e/1FAIpQLSd5u5dzFwWewcJ1h7fU206nRVFrO5MnUh4WYBlEdJJgvlj2ow/viewform",
    patch: {
      eligibilityScope: "unknown",
      includeCountries: [],
      excludeCountries: [],
      eligibility: "The Akash Ambassador Program is for students who want to ship.",
    },
    replaceFields: ["eligibility"],
    receipts: [{ field: "eligibility", quote: "The Akash Ambassador Program is for students who want to ship." }],
    addCatches: [{ kind: "students_only", label: "Students only" }],
  },
  {
    id: "ambassador:https://capy.ai/ambassadors",
    patch: {
      eligibilityScope: "unknown",
      includeCountries: [],
      excludeCountries: [],
      eligibility: null,
      rewardKinds: ["perks"],
      payTypes: ["Perks"],
    },
    replaceFields: ["eligibility", "prize"],
    receipts: [{ field: "prize", quote: "Ambassadors get Capy Max, $200." }],
  },
  {
    id: "ambassador:https://geekflare.com/ambassadors/",
    patch: {
      eligibilityScope: "worldwide",
      includeCountries: [],
      excludeCountries: [],
      eligibility: "Developers, technical writers, creators and community organisers anywhere. No minimum follower count.",
    },
    replaceFields: ["eligibility"],
    receipts: [{ field: "eligibility", quote: "Developers, technical writers, creators and community organisers anywhere" }],
  },
  {
    id: "ambassador:https://claude.com/community/ambassadors",
    patch: {
      eligibilityScope: "worldwide",
      includeCountries: [],
      excludeCountries: [],
      eligibility: "The program is global and we actively prioritize geographic diversity.",
      noCostToEnter: true,
    },
    replaceFields: ["eligibility", "no_cost"],
    receipts: [
      {
        field: "eligibility",
        quote: "No. The program is global and we actively prioritize geographic diversity. Multiple Ambassadors can operate in the same city.",
      },
      {
        field: "no_cost",
        quote: "No. Event sponsorship, API credits, swag, resources, and more are all provided at no cost to you.",
      },
    ],
  },
  {
    id: "bounty:https://monica.cash/creator-challenge/seasons/money-in-motion",
    patch: {
      eligibilityScope: "unknown",
      includeCountries: [],
      excludeCountries: [],
      eligibility: null,
      rewardUsd: null,
    },
    replaceFields: ["eligibility", "prize", "deadline"],
    receipts: [
      { field: "prize", quote: "₦30,000,000 in Season 2 rewards." },
      { field: "deadline", quote: "Deadline 5 January 2027, 11:59 pm WAT" },
    ],
    addCatches: [ageCatch()],
  },
  {
    id: "hackathon:https://machineage.devpost.com/",
    patch: {
      eligibilityScope: "worldwide",
      eligibility:
        "MACHINE AGE is open to participants worldwide. The Devpost sidebar also says students only, so that restriction is not applied.",
      region: "worldwide",
    },
    replaceFields: ["eligibility"],
    receipts: [
      {
        field: "eligibility",
        quote: "MACHINE AGE is open to participants worldwide, regardless of educational background, professional experience or geographical location.",
      },
      {
        field: "catch:kyc",
        quote: "Winners may be required to provide identity, payment and tax information before receiving prizes.",
      },
    ],
    addCatches: [{ kind: "kyc", label: "Winners may need to provide identity, payment and tax information" }],
  },
  {
    id: "bounty:https://cascadestudio.ai/competition",
    patch: {
      eligibilityScope: "exclude",
      includeCountries: [],
      excludeCountries: ["CU", "IR", "KP", "SY", "RU", "BY", "CN", "BR", "IT"],
      eligibility: "Open except named excluded countries, including Brazil, Italy, Russia and mainland China.",
      rewardUsd: 65000,
      advertisedUsd: 100000,
      noCostToEnter: true,
      catches: [ageCatch()],
    },
    dropCatchKinds: ["entry_fee", "real_funds"],
    replaceFields: ["eligibility", "prize", "no_cost", "catch:entry_fee", "catch:real_funds", "catch:age_limit"],
    receipts: [
      {
        field: "eligibility",
        quote:
          "The competition isn't open to anyone living in, or located at the time of entry in, Cuba, Iran, North Korea, Syria, Russia, Belarus, Crimea or other Russian-occupied areas of Ukraine, mainland China, Brazil or Italy, or to anyone on a UN, UAE, UK, EU or US sanctions list.",
      },
      { field: "prize", quote: "1st Prize: $30,000" },
      { field: "prize", quote: "**2nd Prize:** **$20,000**" },
      { field: "prize", quote: "**3rd Prize (Podium Placed): $10,000**" },
      { field: "prize", quote: "**Fan Favourite: $5,000**" },
      { field: "no_cost", quote: "Entry is free. No paid Cascade subscription required;" },
    ],
    addCatches: [ageCatch()],
  },
  {
    id: "bounty:https://flick.art/festival/rules",
    patch: {
      eligibilityScope: "worldwide",
      includeCountries: [],
      excludeCountries: [],
      eligibility: "The Festival is open to filmmakers worldwide, except where prohibited by law.",
      rewardUsd: 27500,
      rewardKinds: ["cash", "credits", "perks"],
      noCostToEnter: true,
    },
    replaceFields: ["eligibility", "prize", "deadline", "no_cost"],
    receipts: [
      { field: "eligibility", quote: "The Festival is open to filmmakers worldwide, except where prohibited by law." },
      { field: "prize", quote: "Best Animation | 1 | $5,000 cash, bonus Flick credits, and a mentorship session." },
      { field: "deadline", quote: "Submission deadline | January 15, 2027, 11:59 PM PT" },
      { field: "no_cost", quote: "Free to submit. Free to attend the virtual premiere." },
    ],
  },
  {
    id: "bounty:https://creators.pandar.ng/",
    patch: {
      eligibilityScope: "worldwide",
      includeCountries: [],
      excludeCountries: [],
      eligibility: "Creators from any country can enter. Must be at least 18.",
    },
    replaceFields: ["eligibility"],
    receipts: [{ field: "eligibility", quote: "You must be at least 18. Creators from any country can enter." }],
    addCatches: [ageCatch()],
  },
  {
    id: "bounty:https://dorahacks.io/hackathon/solieum-testnet-bounty/detail",
    patch: {
      eligibilityScope: "exclude",
      includeCountries: [],
      excludeCountries: [],
      eligibility: "People in OFAC-sanctioned countries or regions cannot receive prizes.",
      rewardUsd: 300,
    },
    replaceFields: ["eligibility", "prize", "deadline"],
    receipts: [
      { field: "eligibility", quote: "People in OFAC-sanctioned countries or regions cannot receive prizes." },
      { field: "prize", quote: "Prizes (US$300 total, paid in USDC by Solieum)" },
      { field: "deadline", quote: "Submissions open 5 January 2027 and close 25 January 2027." },
    ],
  },
  {
    id: "ambassador:https://www.context.dev/ambassadors",
    patch: {
      eligibilityScope: "worldwide",
      includeCountries: [],
      excludeCountries: [],
      eligibility: "Developers, technical creators, and community organizers worldwide, subject to our service eligibility.",
    },
    replaceFields: ["eligibility"],
    receipts: [
      {
        field: "eligibility",
        quote: "Developers, technical creators, and community organizers worldwide, subject to our service eligibility.",
      },
    ],
  },
  {
    id: "ambassador:https://partners.dub.co/boat/apply",
    patch: {
      eligibilityScope: "unknown",
      includeCountries: [],
      excludeCountries: [],
      eligibility: "You live in a country where Dub can pay you.",
    },
    replaceFields: ["eligibility"],
    receipts: [
      { field: "eligibility", quote: "You live in a country where Dub can pay you." },
      { field: "catch:age_limit", quote: "You are 18 or older." },
    ],
    addCatches: [ageCatch()],
  },
  {
    id: "ambassador:https://www.computesdk.com/ambassadors",
    patch: {
      eligibilityScope: "unknown",
      eligibility: null,
    },
    replaceFields: ["eligibility"],
  },
  {
    id: "ambassador:https://www.firecrawl.dev/ambassadors",
    patch: {
      eligibilityScope: "unknown",
      eligibility: null,
      rewardText:
        "500K–1M credits/year, monthly prizes in cash, gear or bonus credits, and funded events.",
      paySummary:
        "500K–1M credits/year, monthly prizes in cash, gear or bonus credits, and funded events.",
      rewardKinds: ["credits", "cash", "perks", "funding"],
      payTypes: ["Credits", "Cash", "Perks"],
    },
    replaceFields: ["eligibility", "prize"],
    receipts: [
      { field: "prize", quote: "Start with 500K credits/year (250K per 6-month term, released monthly while active)" },
      {
        field: "prize",
        quote: "Active ambassadors qualify for recurring contests, standout quality spotlights, and Ambassador of the Month rewards in cash, gear, or bonus credits.",
      },
    ],
  },
  {
    id: "ambassador:https://partners.dub.co/instabox/apply",
    patch: {
      eligibilityScope: "unknown",
      eligibility: null,
      paySummary: "At least $100/month, up to $1,000 on request, plus 25% referral commission for one year.",
      rewardKinds: ["cash"],
      payTypes: ["Cash"],
    },
    replaceFields: ["eligibility", "prize"],
    receipts: [{ field: "prize", quote: "Earn 25% per salefor 1 year" }],
  },
  {
    id: "hackathon:https://taikai.network/en/kinetiq/hackathons/ElysiumPrecompilesHackathon/",
    patch: {
      eligibility: null,
      eligibilityScope: "unknown",
      rewardUsd: null,
      advertisedUsd: null,
      rewardKinds: ["tokens"],
      rewardText: "Over $100,000 in prizes",
      rewardNote: "The page also mentions over $500,000 in builder incentives. That figure is not an advertised prize total.",
      noCostToEnter: true,
    },
    replaceFields: ["eligibility", "prize", "deadline", "no_cost"],
    receipts: [
      {
        field: "prize",
        quote:
          "Tap into **over $500,000 in builder incentives** during the hackathon and compete for a share of **over $100,000 in prizes** to fuel your next app on Elysium.",
      },
      { field: "deadline", quote: "**4 February, 11:59 p.m.** — Submissions close for the main track and all sponsor bounties." },
      { field: "no_cost", quote: "Participation in this Challenge is free" },
      { field: "catch:kyc", quote: "Main-track winners must complete identity verification (KYC) to receive their cash payout." },
    ],
    addCatches: [{ kind: "kyc", label: "KYC" }],
  },
  {
    id: "bounty:https://superteam.fun/earn/listing/tokenpocket-holiday-creator-challenge",
    patch: {
      eligibilityScope: "worldwide",
      eligibility: "Global",
    },
    replaceFields: ["prize"],
    receipts: [{ field: "prize", quote: "1,000 USDC prize pool across 30 winners" }],
  },
  {
    id: "bounty:https://scribble.network/bounties/moi-tech",
    patch: {
      eligibilityScope: "unknown",
      eligibility: null,
      noCostToEnter: null,
    },
    dropCatchKinds: ["real_funds"],
    replaceFields: ["eligibility", "no_cost", "catch:real_funds"],
  },
  {
    id: "bounty:https://superteam.fun/earn/listing/build-station-winter-challenge-race-updates",
    patch: {
      eligibilityScope: "worldwide",
      eligibility: "Global",
    },
    replaceFields: ["prize"],
    receipts: [{ field: "prize", quote: "1,000 USDC · 15 winners · Videos up to 2 minutes · Unlimited updates" }],
  },
  {
    id: "hackathon:https://www.loops.house/moi-devx-hackathon",
    patch: {
      rewardUsd: null,
      rewardKinds: [],
      rewardNote: "The $1,000 figure may be paid partly or wholly as inference credits.",
    },
    replaceFields: ["prize"],
    receipts: [
      {
        field: "prize",
        quote: "How the distribution of prizes will be done depends on quality of projects. Could be mix to full in inference for builder the project further.",
      },
    ],
  },
  {
    id: "hackathon:https://hackathon.parano1d.org/",
    patch: {
      rewardUsd: null,
      rewardKinds: ["tokens"],
      rewardNote: "Registration closes 31 December 2026 at 23:59 UTC. Final submission stays 14 January 2027.",
    },
    replaceFields: ["prize", "deadline"],
    receipts: [
      { field: "prize", quote: "$13,000 for first place, $5,000 for second place and $2,000 for third place, paid in NOID." },
      { field: "registration", quote: "Register by December 31, 2026 at 23:59 UTC." },
      { field: "deadline", quote: "Submit project by January 14." },
    ],
  },
  {
    id: "hackathon:https://www.hackerearth.com/challenges/hackathon/contextcon-remember-everything/",
    patch: {
      rewardUsd: 10000,
      eligibilityScope: "worldwide",
      eligibility: "Developers from anywhere in the world, aged 18 or older.",
      region: "worldwide",
    },
    replaceFields: ["prize", "eligibility"],
    receipts: [
      { field: "prize", quote: "Grand prize **$4,000**" },
      { field: "eligibility", quote: "Developers from anywhere in the world, aged 18 or older." },
    ],
    addCatches: [ageCatch()],
  },
  {
    id: "hackathon:https://minepi.com/pi-next/",
    replaceFields: ["prize"],
    receipts: [{ field: "prize", quote: "200,000 USDT Total Prize Pool" }],
  },
  {
    id: "hackathon:https://www.hackquest.io/hackathons/Arbitrum-Open-House-Sao-Paulo-Online-Buildathon",
    patch: {
      rewardUsd: 70000,
      advertisedUsd: null,
      rewardText: "70,000 USDG in prizes, plus up to 30,000 USDG in milestone grants",
      rewardNote: "Prizes are 55,000 USDG overall plus 15,000 USDG for promising products. Grants are separate and not guaranteed. All prizes are subject to development-tied milestones.",
      rewardKinds: ["cash", "funding"],
    },
    dropCatchKinds: ["entry_fee"],
    replaceFields: ["prize", "catch:entry_fee"],
    receipts: [
      { field: "prize", quote: "Overall Prize55,000 USDG" },
      { field: "prize", quote: "Up to $30k USDG in milestone-based grants for selected projects" },
      { field: "prize", quote: "All prizes are subject to development-tied milestones." },
    ],
  },
  {
    id: "hackathon:https://www.colosseum.com/eternal",
    patch: {
      rewardUsd: 25000,
      advertisedUsd: null,
      rewardNote: "The saved page says start a sprint by Sun, Mar 21, 2027. Winners may also be considered for $250,000 in pre-seed funding. That amount is not an advertised prize total.",
      rewardKinds: ["cash", "funding"],
    },
    dropQuotes: [
      "Start your sprint by Sat, Mar 20, 2027",
      "Open to projects on any chain. Accelerator funding requires Solana.",
      "considered for $250,000 in pre-seed funding and Colosseum’s next accelerator cohort.",
    ],
    replaceFields: ["deadline", "prize"],
    receipts: [{ field: "deadline", quote: "Start your sprint by Sun, Mar 21, 2027." }],
  },
  {
    id: "hackathon:https://dorahacks.io/hackathon/visionpsy/detail",
    replaceFields: ["prize", "deadline"],
    receipts: [
      { field: "prize", quote: "2,750 USDT in builder prizes." },
      { field: "deadline", quote: "**17 January · 16:00 UTC** · Registration and submissions close." },
    ],
  },
  {
    id: "hackathon:https://twilio.devpost.com/",
    replaceFields: ["prize"],
    receipts: [{ field: "prize", quote: "$30,000 in cash" }],
  },
  {
    id: "hackathon:https://cognizant-agenticweb.devpost.com/",
    patch: { noCostToEnter: true },
    dropCatchKinds: ["entry_fee"],
    replaceFields: ["prize", "no_cost", "catch:entry_fee"],
    receipts: [
      { field: "prize", quote: "**$10,000** in cash" },
      { field: "no_cost", quote: "NO PURCHASE OR PAYMENT NECESSARY TO ENTER OR WIN." },
    ],
  },
  {
    id: "hackathon:https://cloud9.devpost.com/",
    patch: { rewardKinds: ["cash", "perks"] },
    replaceFields: ["prize"],
    receipts: [{ field: "prize", quote: "cash prize pool of $25,000" }],
  },
  {
    id: "bounty:https://www.topview.ai/activity/topview-happywan-challenge",
    patch: {
      rewardUsd: null,
      advertisedUsd: null,
      rewardKinds: ["credits"],
      rewardText: "$200,000 prize pool, including $20,000 in Topview cash categories and 200,000 Topview credits.",
      rewardNote:
        "The $200,000 figure is the overall prize pool, not a confirmed cash total. Topview's independent categories offer $20,000 in cash.",
    },
    replaceFields: ["prize", "advertised"],
    receipts: [
      { field: "prize", quote: "Topview’s independent categories offer $20,000 in cash prizes." },
      { field: "prize", quote: "$200,000 cash prizes + 200,000 Topview credits" },
      { field: "deadline", quote: "Submissions closeJan 12, 2027" },
    ],
  },
  {
    id: "bounty:https://aif.runwayml.com/",
    patch: {
      rewardUsd: 100000,
      advertisedUsd: 127000,
      rewardKinds: ["cash", "credits"],
      rewardText:
        "$100,000 cash plus Runway credits: Grand Prix $50,000, Gold $25,000, Silver $10,000, two Honoree awards of $5,000, and five Merit awards of $1,000.",
      rewardNote: "Cash is $100,000. The official terms put the total prize value, including credits, at $127,000.",
    },
    replaceFields: ["prize"],
    receipts: [{ field: "prize", quote: "Merit × 5     $1,000    \\+ 100,000 Runway credits" }],
  },
  {
    id: "ambassador:https://ambassador.helalabs.com",
    patch: {
      rewardKinds: ["tokens", "perks"],
      payTypes: ["Tokens", "Credits", "Perks"],
    },
    replaceFields: ["prize"],
    receipts: [{ field: "prize", quote: "not fixed salaries." }],
  },
  {
    id: "ambassador:https://forms.gle/HmgDKbcRTexjmbVaA",
    patch: { rewardUsd: null },
    replaceFields: ["prize"],
    receipts: [{ field: "prize", quote: "$1M Creator Fund" }],
  },
  {
    id: "ambassador:https://apply.coffer.so/ambassadors",
    patch: { rewardKinds: ["cash"] },
    replaceFields: ["prize"],
    receipts: [
      {
        field: "prize",
        quote: "USDC Monthly rewards +$20 For every real LP you bring Private circle Of Solana LPs and creators",
      },
    ],
  },
  {
    id: "ambassador:https://announcements.bybit.com/article/ambassador-program-become-the-voice-of-bybit--art8ae981087ce6/",
    patch: {
      eligibilityScope: "unknown",
      eligibility: "Applicants must be aged 18 or older and can apply from eligible regions.",
      rewardKinds: [],
      payTypes: ["Perks", "Undisclosed"],
    },
    replaceFields: ["eligibility"],
    receipts: [{ field: "eligibility", quote: "Applicants must be aged 18 or older and can apply from eligible regions" }],
    addCatches: [ageCatch()],
  },
  {
    id: "hackathon:https://pico-space-program.devpost.com/",
    patch: { noCostToEnter: true },
    dropCatchKinds: ["entry_fee"],
    replaceFields: ["prize", "eligibility", "catch:entry_fee", "catch:in_person"],
    receipts: [
      { field: "prize", quote: "Total value of all prizes: $66,000 (USD)." },
      { field: "eligibility", quote: "legal residents of the United States, Canada (excluding Quebec)" },
      {
        field: "catch:in_person",
        quote: "will be invited to present their projects live at the PICO Space Program finale in California in February 2027",
      },
    ],
    addCatches: [{ kind: "in_person", label: "Invited finalists attend finale in California" }],
  },
  {
    id: "hackathon:https://www.hackquest.io/en/hackathons/2026-Bittensor-Global-Hackathon",
    replaceFields: ["catch:kyc"],
    receipts: [{ field: "catch:kyc", quote: "subject to standard KYC/sanctions verification" }],
    addCatches: [{ kind: "kyc", label: "KYC" }],
  },
  {
    id: "hackathon:https://dorahacks.io/hackathon/bytex-trading-engine/detail",
    replaceFields: ["deadline"],
    receipts: [{ field: "deadline", quote: "Deadline 2027/01/06 18:59" }],
  },
  {
    id: "ambassador:https://okx-events.typeform.com/to/QYbKuc2Q",
    patch: { deadline: null, deadlineKind: "rolling" },
    replaceFields: ["deadline"],
    receipts: [{ field: "deadline", quote: "Applications are accepted continuously and reviewed in monthly batches." }],
  },
  {
    id: "ambassador:https://anysphere.typeform.com/campus-spring27",
    replaceFields: ["deadline"],
    receipts: [{ field: "deadline", quote: "Applications are due on Tuesday, January 5th at midnight PST." }],
  },
  {
    id: "hackathon:https://nebiusaibuilderhackathon.devpost.com/",
    patch: {
      rewardUsd: 50000,
      advertisedUsd: null,
      rewardKinds: ["cash", "credits"],
      rewardNote: "Partner credits are separate from the $50,000 cash prize and are not counted as cash.",
    },
    replaceFields: ["prize", "deadline", "advertised"],
    receipts: [
      { field: "prize", quote: "$50,000 in cash" },
      { field: "deadline", quote: "Mar 11, 2027 @ 3:00pm EST" },
      { field: "advertised", quote: "$5,000 in Tavily credits (approximate retail value (ARV) $5,000 USD; no cash value)" },
    ],
  },
  {
    id: "hackathon:https://africoders.com/challenges/december-ai-build-challenge-38",
    patch: {
      deadline: "2027-01-20T22:59:00.000Z",
      deadlineKind: "date",
      rewardNote: "20 January 2027 is the submission and demo day. Project submissions are not open yet.",
      noCostToEnter: true,
    },
    dropQuotes: ["Project submissions are not open yet."],
    replaceFields: ["eligibility", "deadline", "no_cost"],
    receipts: [
      {
        field: "eligibility",
        quote: "Africoders Network is inviting adult builders across Nigeria’s 36 states and the Federal Capital Territory. Free to participate. Open to people aged 18 or older.",
      },
      { field: "deadline", quote: "18–20 January 2027" },
    ],
    addCatches: [ageCatch()],
  },
  {
    id: "bounty:https://superteam.fun/earn/listing/superteam-uk-internships-with-startups",
    replaceFields: ["prize", "catch:unpaid_work"],
    receipts: [
      { field: "prize", quote: "1,000USDG" },
      {
        field: "catch:unpaid_work",
        quote: "Most placements are unpaid, but successful interns can apply to this bounty for financial compensation.",
      },
    ],
    addCatches: [{ kind: "unpaid_work", label: "Unpaid work required" }],
  },
];

function findPage(quote: string, pages: SavedPage[], listing: Listing): SavedPage | null {
  return pagesForListing(listing, pages).find((page) => quoteAppearsIn(quote, page.text)) ?? null;
}

function receiptFrom(field: string, quote: string, page: SavedPage): Receipt {
  return {
    field,
    quote,
    sourceUrl: page.url,
    source: "firecrawl",
    sourceName: "Firecrawl",
  };
}

export function applyCuratedOverrides(listings: Listing[], pages: SavedPage[]): { listings: Listing[]; missing: string[] } {
  const missing: string[] = [];
  const byId = new Map(CURATED_OVERRIDES.map((item) => [item.id, item]));
  const next = listings
    .filter((listing) => !DROP_LISTING_IDS.includes(listing.id))
    .map((listing) => {
      const override = byId.get(listing.id);
      let updated: Listing = { ...listing, receipts: [...listing.receipts], catches: [...listing.catches] };
      if (override?.patch) updated = { ...updated, ...override.patch };
      if (override?.dropCatchKinds?.length) {
        updated.catches = updated.catches.filter((item) => !override.dropCatchKinds?.includes(item.kind));
      }
      if (override?.addCatches?.length) {
        for (const flag of override.addCatches) {
          const index = updated.catches.findIndex((item) => item.kind === flag.kind);
          if (index >= 0) updated.catches[index] = flag;
          else updated.catches.push(flag);
        }
      }
      if (override?.replaceFields?.length) {
        updated.receipts = updated.receipts.filter(
          (item) => item.source !== "firecrawl" || !override.replaceFields?.includes(item.field),
        );
      }
      if (override?.dropQuotes?.length) {
        updated.receipts = updated.receipts.filter((item) => !override.dropQuotes?.includes(item.quote));
      }
      if (updated.advertisedUsd == null) {
        updated.receipts = updated.receipts.filter((item) => item.field !== "advertised");
      }
      for (const receipt of override?.receipts ?? []) {
        const page = findPage(receipt.quote, pages, listing);
        if (!page) {
          missing.push(`${listing.id} :: ${receipt.quote}`);
          continue;
        }
        updated.receipts.push(receiptFrom(receipt.field, receipt.quote, page));
      }
      if (updated.eligibilityScope === "include" && updated.includeCountries.length === 0 && updated.includeRegions.length === 0) {
        updated.eligibilityScope = "unknown";
      }
      return pruneListingReceipts(updated);
    });
  return { listings: applyPublishedSnapshot({ version: 1, curationVersion: 0, kind: "firecrawl", generatedAt: "", lastCheckedAt: null, countsObservedAt: null, notice: "", listings: next }, DROP_LISTING_IDS).listings, missing };
}

export function applyCuratedPatches(listings: Listing[]): Listing[] {
  const byId = new Map(CURATED_OVERRIDES.map((item) => [item.id, item]));
  const patched = listings
    .filter((listing) => !DROP_LISTING_IDS.includes(listing.id))
    .map((listing) => {
      const override = byId.get(listing.id);
      let updated: Listing = { ...listing, receipts: [...listing.receipts], catches: [...listing.catches] };
      if (override?.patch) updated = { ...updated, ...override.patch };
      if (override?.dropCatchKinds?.length) {
        updated.catches = updated.catches.filter((item) => !override.dropCatchKinds?.includes(item.kind));
      }
      if (override?.dropQuotes?.length) {
        updated.receipts = updated.receipts.filter((item) => !override.dropQuotes?.includes(item.quote));
      }
      return pruneListingReceipts(updated);
    });
  return applyPublishedSnapshot(
    {
      version: 1,
      curationVersion: 0,
      kind: "firecrawl",
      generatedAt: "",
      lastCheckedAt: null,
      countsObservedAt: null,
      notice: "",
      listings: patched,
    },
    DROP_LISTING_IDS,
  ).listings;
}

export function pagesFromDocs(docs: Array<{ markdown?: string | null; metadata?: { sourceURL?: string; url?: string } }>): SavedPage[] {
  const pages: SavedPage[] = [];
  for (const doc of docs) {
    const url = doc.metadata?.sourceURL ?? doc.metadata?.url;
    if (url && doc.markdown?.trim()) pages.push({ url, text: doc.markdown });
  }
  return pages;
}

export type { PayType, RewardKind };
