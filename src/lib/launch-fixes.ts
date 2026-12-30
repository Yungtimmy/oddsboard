import { pruneListingReceipts } from "./enrich";
import { normalizeQuoteText } from "./quotes";
import type { CatchFlag, CatchKind, Listing, PayType, Receipt, Snapshot } from "./types";

export const CURATION_VERSION = 2;

const FIRECRAWL_PAY =
  "500K–1M credits/year, monthly prizes in cash, gear or bonus credits, and funded events.";

const OKX_COUNTRIES = [
  "AO", "BF", "BI", "CM", "TD", "CD", "GQ", "ET", "GM", "GH", "GN", "CI", "KE", "LS", "LR", "MW", "ML", "MZ", "NA", "NE",
  "NG", "RW", "SN", "SL", "SO", "ZA", "SZ", "TG", "UG", "ZM", "ZW", "BT", "BD", "MV", "MN", "PK", "LK", "AL", "AD", "BA",
  "GI", "GG", "JE", "MK", "ME", "RS", "CH", "NZ",
];

interface LaunchFix {
  id: string;
  patch?: Partial<Listing>;
  receipts?: Receipt[];
  replaceFields?: string[];
  dropQuotes?: string[];
  addCatches?: CatchFlag[];
  dropCatchKinds?: CatchKind[];
}

function pageReceipt(field: string, quote: string, sourceUrl: string): Receipt {
  return { field, quote, sourceUrl, source: "public-page", sourceName: null };
}

function firecrawlReceipt(field: string, quote: string, sourceUrl: string): Receipt {
  return { field, quote, sourceUrl, source: "firecrawl", sourceName: "Firecrawl" };
}

function ageCatch(label = "Age limit: 18+"): CatchFlag {
  return { kind: "age_limit", label };
}

const FIXES: LaunchFix[] = [
  {
    id: "hackathon:https://cognizant-agenticweb.devpost.com/",
    replaceFields: ["prize", "no_cost"],
    receipts: [
      firecrawlReceipt("prize", "**$10,000** in cash", "https://cognizant-agenticweb.devpost.com/"),
      firecrawlReceipt("no_cost", "NO PURCHASE OR PAYMENT NECESSARY TO ENTER OR WIN.", "https://cognizant-agenticweb.devpost.com/rules"),
    ],
  },
  {
    id: "bounty:https://www.topview.ai/activity/topview-happywan-challenge",
    patch: {
      rewardUsd: null,
      advertisedUsd: null,
      rewardKinds: ["credits"],
      rewardText: "$200,000 prize pool, including $20,000 in Topview cash categories and 200,000 Topview credits.",
      rewardNote:
        "The $200,000 figure is the overall prize pool, not a confirmed cash total. Topview's independent categories offer $20,000 in cash. Free-credit applications close 31 December 2026 at 23:59 UTC.",
      entryCloseAt: "2026-12-31T23:59:00.000Z",
      entryCloseLabel: "Credit applications close",
    },
    replaceFields: ["prize", "deadline", "entry_close"],
    dropQuotes: ["Credit applications closeDec 31, 202623:59 · UTC"],
    receipts: [
      firecrawlReceipt("prize", "$200,000 cash prizes + 200,000 Topview credits", "https://www.topview.ai/activity/topview-happywan-challenge"),
      firecrawlReceipt("prize", "Topview’s independent categories offer $20,000 in cash prizes.", "https://www.topview.ai/activity/topview-happywan-challenge"),
      firecrawlReceipt("deadline", "Submissions closeJan 12, 2027", "https://www.topview.ai/activity/topview-happywan-challenge"),
      firecrawlReceipt("entry_close", "Credit applications closeDec 31, 202623:59 · UTC", "https://www.topview.ai/activity/topview-happywan-challenge"),
    ],
  },
  {
    id: "bounty:https://higgsfield.ai/contests/arena-zero",
    patch: {
      rewardUsd: null,
      rewardKinds: [],
      rewardText: "$50,000 prize; other places are Higgsfield credits.",
      rewardNote: "The contest page lists a $50,000 prize and does not say the amount is cash.",
    },
    replaceFields: ["prize"],
    dropQuotes: ["$50,000 cash prize"],
  },
  {
    id: "bounty:https://t.me/contest/464",
    patch: {
      rewardUsd: null,
      rewardKinds: [],
      rewardText: "$200,000 prize fund. Qualifying videos may share the pool. Virality is the core criterion.",
      rewardNote: "The source calls this a prize fund and does not say the amount is cash.",
    },
    replaceFields: ["prize"],
    receipts: [pageReceipt("prize", "Prize Fund: $200,000", "https://tg.me/contest/464")],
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
      eligibilityScope: "exclude",
      includeCountries: [],
      includeRegions: [],
      excludeCountries: ["CU", "IR", "KP", "RU", "SY"],
      eligibility:
        "Open except residents of Cuba, Iran, North Korea, Russia, Syria, and the Crimea, Donetsk and Luhansk regions of Ukraine.",
      noCostToEnter: true,
    },
    replaceFields: ["prize", "advertised", "eligibility", "no_cost"],
    receipts: [
      pageReceipt("prize", "$50,000 cash", "https://aiff.runwayml.com/terms-film"),
      pageReceipt("prize", "$25,000 cash", "https://aiff.runwayml.com/terms-film"),
      pageReceipt("advertised", "The total ARV of all the prizes is $127,000.00.", "https://aiff.runwayml.com/terms-film"),
      pageReceipt(
        "eligibility",
        "AIF is not open to residents of Cuba, Iran, North Korea, Russia, Syria, the Crimea, Donetsk People’s Republic, and Luhansk People’s Republic regions of the Ukraine, or any other jurisdiction where AIF would be restricted or prohibited by law.",
        "https://aiff.runwayml.com/terms-film",
      ),
      pageReceipt(
        "no_cost",
        "NO PURCHASE NECESSARY AND NO ENTRY FEE, PAYMENT OR PROOF OF PURCHASE IS NECESSARY TO PARTICIPATE.",
        "https://aiff.runwayml.com/terms-film",
      ),
    ],
  },
  {
    id: "ambassador:https://www.firecrawl.dev/ambassadors",
    patch: {
      rewardText: FIRECRAWL_PAY,
      paySummary: FIRECRAWL_PAY,
      rewardKinds: ["credits", "cash", "perks", "funding"],
      payTypes: ["Credits", "Cash", "Perks"],
    },
  },
  {
    id: "hackathon:https://www.kaggle.com/competitions/physical-engineerings-last-exam",
    patch: {
      rewardUsd: 400000,
      rewardKinds: ["cash"],
      eligibilityScope: "exclude",
      includeCountries: [],
      includeRegions: [],
      excludeCountries: ["CU", "IR", "KP"],
      eligibility:
        "Open except residents of Crimea, the Donetsk and Luhansk regions, Cuba, Iran, North Korea, and sanctioned persons.",
    },
    replaceFields: ["eligibility"],
    receipts: [
      pageReceipt(
        "eligibility",
        "(iii) not a resident of Crimea, so-called Donetsk People's Republic (DNR) or Luhansk People's Republic (LNR), Cuba, Iran, or North Korea",
        "https://www.kaggle.com/competitions/physical-engineerings-last-exam/rules",
      ),
    ],
  },
  {
    id: "hackathon:https://www.hackerearth.com/challenges/hackathon/contextcon-remember-everything/",
    patch: {
      rewardText: "$10,000 cash: Grand $4,000, Runner-up $2,500, 3rd $1,500, Best use of shared memory $1,000, People's choice $1,000",
    },
    receipts: [
      firecrawlReceipt(
        "catch:age_limit",
        "Developers from anywhere in the world, aged 18 or older.",
        "https://www.hackerearth.com/challenges/hackathon/contextcon-remember-everything/",
      ),
    ],
    addCatches: [ageCatch()],
  },
  {
    id: "hackathon:https://starfieldlabs.ai/ai-hackathons/ultimate-ai-game-hackathon",
    receipts: [
      firecrawlReceipt("catch:age_limit", "Anyone 18 or older.", "https://starfieldlabs.ai/ai-hackathons/ultimate-ai-game-hackathon"),
    ],
    addCatches: [ageCatch()],
  },
  {
    id: "bounty:https://www.piclumen.com/piclumen-happywan-creator-challenge/",
    receipts: [
      firecrawlReceipt(
        "catch:age_limit",
        "Anyone aged 18 or older",
        "https://www.piclumen.com/piclumen-happywan-creator-challenge/",
      ),
    ],
    addCatches: [ageCatch()],
  },
  {
    id: "bounty:https://cascadestudio.ai/competition",
    patch: {
      rewardText: "$65,000 cash across four winners: 1st $30,000, 2nd $20,000, 3rd $10,000, Fan Favourite $5,000, plus Cascade credits",
    },
    receipts: [firecrawlReceipt("catch:age_limit", "You must be 18 or older to enter.", "https://cascadestudio.ai/rules")],
    addCatches: [ageCatch()],
  },
  {
    id: "bounty:https://monica.cash/creator-challenge/seasons/money-in-motion",
    receipts: [
      firecrawlReceipt(
        "catch:age_limit",
        "You must be at least 18 years old to participate.",
        "https://monica.cash/creator-challenge/rules",
      ),
    ],
    addCatches: [ageCatch()],
  },
  {
    id: "bounty:https://creators.pandar.ng/",
    receipts: [
      firecrawlReceipt("catch:age_limit", "You must be at least 18.", "https://creators.pandar.ng/"),
      firecrawlReceipt("catch:no_ai", "AI-generated videos and stories are not allowed.", "https://creators.pandar.ng/"),
    ],
    addCatches: [ageCatch(), { kind: "no_ai", label: "No AI-generated videos or stories" }],
  },
  {
    id: "ambassador:https://announcements.bybit.com/article/ambassador-program-become-the-voice-of-bybit--art8ae981087ce6/",
    patch: {
      payTypes: ["Undisclosed"],
      rewardKinds: [],
    },
    receipts: [
      firecrawlReceipt(
        "catch:age_limit",
        "Applicants must be aged 18 or older",
        "https://announcements.bybit.com/article/ambassador-program-become-the-voice-of-bybit--art8ae981087ce6/",
      ),
      firecrawlReceipt(
        "catch:follower_minimum",
        "have at least 400 genuine followers",
        "https://announcements.bybit.com/article/ambassador-program-become-the-voice-of-bybit--art8ae981087ce6/",
      ),
    ],
    addCatches: [ageCatch(), { kind: "follower_minimum", label: "At least 400 genuine followers" }],
  },
  {
    id: "hackathon:https://luma.com/jdrcdows",
    replaceFields: ["deadline"],
    dropQuotes: ["Sun 17 Jan, 12:00:** submissions close"],
    receipts: [firecrawlReceipt("deadline", "Sun 17 Jan, 12:00: submissions close", "https://luma.com/jdrcdows")],
  },
  {
    id: "hackathon:https://coinstats.app/api/hackathon/",
    patch: {
      entryCloseAt: "2027-01-19T23:59:00.000Z",
      entryCloseLabel: "Registration closes",
    },
    replaceFields: ["deadline", "registration"],
    receipts: [
      firecrawlReceipt("deadline", "Feb 15 Submissions close", "https://coinstats.app/api/hackathon/"),
      firecrawlReceipt("registration", "Registration opens December 14 and closes January 19.", "https://coinstats.app/api/hackathon/"),
    ],
  },
  {
    id: "hackathon:https://hackathon.parano1d.org/",
    patch: {
      entryCloseAt: "2026-12-31T23:59:00.000Z",
      entryCloseLabel: "Registration closes",
    },
    replaceFields: ["deadline", "registration"],
    receipts: [
      firecrawlReceipt("registration", "Register by December 31, 2026 at 23:59 UTC.", "https://hackathon.parano1d.org/rules"),
      firecrawlReceipt("deadline", "Submit project by January 14.", "https://hackathon.parano1d.org/"),
    ],
  },
  {
    id: "bounty:https://flick.art/festival/rules",
    patch: {
      rewardText: "$27,500 cash: Best Film $10,000, Best Animation $5,000, Best Direction $2,500, five more awards $2,000 each",
    },
  },
  {
    id: "hackathon:https://dorahacks.io/hackathon/bytex-trading-engine/detail",
    patch: {
      rewardText: "1,500 USDT: run report $5 x 40, strategy $50 x 15, indicator $50 x 4, exchange sandbox $20 x 6, volume bonus $100/$60/$40/$15/$15",
    },
  },
  {
    id: "ambassador:https://forms.gle/UPjnopVhACiTa8my7",
    patch: { payTypes: ["Perks"], rewardKinds: ["perks"] },
  },
  {
    id: "ambassador:https://factory.com/ambassador",
    patch: { payTypes: ["Credits", "Perks"], rewardKinds: ["credits", "perks"] },
  },
  {
    id: "ambassador:https://stellar.gitbook.io/ambassador-program/get-involved/become-an-ambassador",
    patch: {
      payTypes: ["Perks"],
      rewardKinds: ["perks"],
      eligibilityScope: "exclude",
      includeCountries: [],
      includeRegions: [],
      excludeCountries: ["CU", "IR", "KP"],
      eligibility:
        "Excludes citizens or residents of Cuba, Iran, North Korea, Russian-controlled regions of Ukraine, and other OFAC-sanctioned places.",
    },
    replaceFields: ["eligibility"],
    receipts: [
      pageReceipt(
        "eligibility",
        "Not be a citizen of, located in, or otherwise normally residing in Cuba, Iran, North Korea, any Russian-controlled region of Ukraine, or any other country or region subject to sanctions by the US Department of Treasury Office of Foreign Asset Control (“OFAC”), as may be updated from time to time;",
        "https://stellar.gitbook.io/ambassador-program/resources/terms-and-conditions/eligibility-requirements",
      ),
    ],
  },
  {
    id: "ambassador:https://partners.dub.co/boat/apply",
    patch: { payTypes: ["Cash", "Credits"], rewardKinds: ["cash", "credits"] },
  },
  {
    id: "ambassador:https://forms.gle/HmgDKbcRTexjmbVaA",
    patch: { payTypes: ["Cash", "Perks"], rewardKinds: ["cash", "perks"] },
  },
  {
    id: "ambassador:https://forms.gle/21pJ2SuK69tw81L27",
    patch: { payTypes: ["Cash"], rewardKinds: ["cash"] },
  },
  {
    id: "ambassador:https://calen.finance/ambassadors/apply",
    patch: {
      payTypes: ["Cash", "Perks"],
      rewardKinds: ["cash", "perks"],
      rewardText: "Cash prizes, merch, certificate, possible paid internships/scholarships, mentorship, event invites. No fixed stipend published.",
      paySummary: "Cash prizes, merch, certificate, possible paid internships/scholarships, mentorship, event invites. No fixed stipend published.",
    },
  },
  {
    id: "ambassador:https://apply.coffer.so/ambassadors",
    patch: { payTypes: ["Cash"], rewardKinds: ["cash"] },
  },
  {
    id: "ambassador:https://partners.dub.co/instabox/apply",
    patch: {
      payTypes: ["Cash", "Credits"],
      rewardKinds: ["cash", "credits"],
      paySummary: "At least $100/month in compute credits, up to $1,000 on request, plus 25% referral commission for one year.",
      rewardText: "$20–$500/mo compute credits (apply form says at least $100/mo, up to $1,000 on request); 15–25% referral revenue share for 12 months",
    },
  },
  {
    id: "ambassador:https://docs.google.com/forms/d/e/1FAIpQLScWWbdz1exTmOb7o62r884k7GK_ckVOX4-GRlDSQh-rr5LZdQ/viewform",
    patch: {
      eligibilityScope: "worldwide",
      includeCountries: [],
      includeRegions: [],
      excludeCountries: [],
      eligibility: "The program is global; content in your own language is welcome.",
      noCostToEnter: true,
      rewardKinds: ["credits", "perks"],
    },
    replaceFields: ["eligibility", "no_cost", "catch:unpaid_work"],
    receipts: [
      pageReceipt("eligibility", "Yes. The program is global, and content in your own language is welcome.", "https://commandcode.ai/community/ambassadors"),
      pageReceipt("no_cost", "It is free to join and not a paid role.", "https://commandcode.ai/community/ambassadors"),
      pageReceipt("catch:unpaid_work", "It is free to join and not a paid role.", "https://commandcode.ai/community/ambassadors"),
    ],
    addCatches: [{ kind: "unpaid_work", label: "Unpaid role" }],
  },
  {
    id: "ambassador:https://forms.gle/5CoeJu2wBhqMmnwm6",
    patch: {
      eligibilityScope: "include",
      includeCountries: ["NG"],
      includeRegions: [],
      excludeCountries: [],
      eligibility: "University students across Nigeria.",
      rewardKinds: ["cash", "perks"],
    },
    replaceFields: ["eligibility", "catch:students_only"],
    receipts: [
      pageReceipt(
        "eligibility",
        "The program is open to university students across Nigeria who are:",
        "https://blog.vent.africa/join-the-vent-campus-ambassador-program/",
      ),
      pageReceipt(
        "catch:students_only",
        "The program is open to university students across Nigeria who are:",
        "https://blog.vent.africa/join-the-vent-campus-ambassador-program/",
      ),
    ],
    addCatches: [{ kind: "students_only", label: "University students only" }],
  },
  {
    id: "ambassador:https://okx-events.typeform.com/to/QYbKuc2Q",
    patch: {
      eligibilityScope: "include",
      includeCountries: OKX_COUNTRIES,
      includeRegions: [],
      excludeCountries: [],
      eligibility: "Open to creators in selected countries, including Nigeria.",
      payTypes: ["Cash"],
      rewardKinds: ["cash"],
    },
    replaceFields: ["eligibility"],
    receipts: [
      pageReceipt("eligibility", "Open for selected countries only", "https://www.okx.com/fr/campaigns/create-grow-earn-with-okx"),
    ],
  },
  {
    id: "ambassador:https://anysphere.typeform.com/campus-spring27",
    replaceFields: ["catch:students_only"],
    receipts: [pageReceipt("catch:students_only", "You must be a current university student", "https://grok.com/campus-leads")],
    addCatches: [{ kind: "students_only", label: "Current university students only" }],
  },
  {
    id: "bounty:https://dorahacks.io/hackathon/solieum-testnet-bounty/detail",
    receipts: [
      firecrawlReceipt(
        "catch:no_ai",
        "AI-generated work is not allowed: submissions written or coded by AI tools (ChatGPT, Claude, Copilot and similar) will be disqualified.",
        "https://dorahacks.io/hackathon/solieum-testnet-bounty/detail",
      ),
    ],
    addCatches: [{ kind: "no_ai", label: "No AI-generated work" }],
  },
  {
    id: "ambassador:https://docs.google.com/forms/d/e/1FAIpQLScM_PLZ9A6FglzHTHIST7-Q27Iifze5ynOxeVOv-Yil8hBexA/viewform",
    receipts: [
      firecrawlReceipt(
        "catch:follower_minimum",
        "Active on X (minimum 300 followers) and willing to be present daily in Discord and Telegram.",
        "https://docs.google.com/forms/d/e/1FAIpQLScM_PLZ9A6FglzHTHIST7-Q27Iifze5ynOxeVOv-Yil8hBexA/viewform",
      ),
    ],
    addCatches: [{ kind: "follower_minimum", label: "At least 300 X followers" }],
  },
  {
    id: "hackathon:https://www.colosseum.com/eternal",
    receipts: [
      pageReceipt(
        "catch:no_vc",
        "To be eligible for the Award, however, the team cannot have raised venture capital for the startup submitted to Eternal.",
        "https://www.colosseum.com/eternal",
      ),
    ],
    addCatches: [{ kind: "no_vc", label: "No venture funding raised for the submitted startup" }],
  },
  {
    id: "hackathon:https://www.hackquest.io/hackathons/Arbitrum-Open-House-Sao-Paulo-Online-Buildathon",
    receipts: [
      firecrawlReceipt(
        "catch:milestones",
        "All prizes are subject to development-tied milestones.",
        "https://www.hackquest.io/hackathons/Arbitrum-Open-House-Sao-Paulo-Online-Buildathon",
      ),
    ],
    addCatches: [{ kind: "milestones", label: "Prizes depend on development milestones" }],
  },
];

function locksFor(fix: LaunchFix): string[] {
  const locks = new Set<string>(Object.keys(fix.patch ?? {}));
  if (fix.addCatches?.length || fix.dropCatchKinds?.length) locks.add("catches");
  if (fix.patch?.eligibilityScope) locks.add("eligibility");
  if (fix.patch && "rewardUsd" in fix.patch) locks.add("rewardText");
  return [...locks];
}

function sameQuote(a: string, b: string): boolean {
  return normalizeQuoteText(a) === normalizeQuoteText(b);
}

function applyFix(listing: Listing, fix: LaunchFix): Listing {
  let next: Listing = {
    ...listing,
    receipts: [...listing.receipts],
    catches: [...listing.catches],
    curatedLocks: [...new Set([...(listing.curatedLocks ?? []), ...locksFor(fix)])],
    rejectedReceiptQuotes: [...new Set([...(listing.rejectedReceiptQuotes ?? []), ...(fix.dropQuotes ?? [])])],
    rejectedCatches: [...new Set([...(listing.rejectedCatches ?? []), ...(fix.dropCatchKinds ?? [])])],
  };
  if (fix.patch) next = { ...next, ...fix.patch };
  if (fix.dropCatchKinds?.length) {
    next.catches = next.catches.filter((item) => !fix.dropCatchKinds?.includes(item.kind));
  }
  for (const flag of fix.addCatches ?? []) {
    const index = next.catches.findIndex((item) => item.kind === flag.kind);
    if (index >= 0) next.catches[index] = flag;
    else next.catches.push(flag);
  }
  if (fix.replaceFields?.length) {
    next.receipts = next.receipts.filter((item) => !fix.replaceFields?.includes(item.field));
  }
  if (fix.dropQuotes?.length) {
    next.receipts = next.receipts.filter((item) => !fix.dropQuotes?.some((quote) => sameQuote(quote, item.quote)));
  }
  for (const receipt of fix.receipts ?? []) {
    if (next.receipts.some((item) => item.field === receipt.field && sameQuote(item.quote, receipt.quote))) continue;
    next.receipts.push(receipt);
  }
  if (next.payTypes.includes("Perks") && next.payTypes.includes("Undisclosed")) {
    next.payTypes = next.payTypes.filter((item) => item !== "Undisclosed") as PayType[];
    next.curatedLocks = [...new Set([...next.curatedLocks, "payTypes"])];
  }
  if (next.rewardText.endsWith("…") || next.rewardText.endsWith("...")) {
    next.rewardText = (next.rewardNote ?? next.paySummary ?? next.rewardText).replace(/[….]+$/, "").trim();
  }
  return pruneListingReceipts(next);
}

export function applyLaunchFixes(listings: Listing[]): Listing[] {
  const byId = new Map(FIXES.map((item) => [item.id, item]));
  return listings.map((listing) => {
    const fix = byId.get(listing.id);
    const fixed = fix ? applyFix(listing, fix) : listing;
    if (fixed.payTypes.includes("Perks") && fixed.payTypes.includes("Undisclosed")) {
      return {
        ...fixed,
        payTypes: fixed.payTypes.filter((item) => item !== "Undisclosed"),
        curatedLocks: [...new Set([...(fixed.curatedLocks ?? []), "payTypes"])],
      };
    }
    return fixed;
  });
}

export function applyPublishedSnapshot(snapshot: Snapshot, dropIds: string[]): Snapshot {
  const kept = snapshot.listings.filter((listing) => !dropIds.includes(listing.id));
  return {
    ...snapshot,
    curationVersion: Math.max(snapshot.curationVersion ?? 0, CURATION_VERSION),
    listings: applyLaunchFixes(kept),
  };
}
