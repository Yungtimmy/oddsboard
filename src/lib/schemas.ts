const enrichmentProperties = {
  eligibility_scope: {
    type: ["string", "null"],
    enum: ["worldwide", "include", "exclude", "unknown", null],
    description:
      "worldwide only if the page says anyone or any country may enter. include if only named countries or regions may enter. exclude if the page says worldwide or any country except named places. unknown if eligibility is not stated. Never assume worldwide.",
  },
  include_countries: {
    type: ["array", "null"],
    items: { type: "string" },
    description: "Country names that may enter, only when the page lists them. Empty or null otherwise.",
  },
  include_regions: {
    type: ["array", "null"],
    items: { type: "string" },
    description: "Regions that may enter, such as Africa, only when the page states the region. Empty or null otherwise.",
  },
  exclude_countries: {
    type: ["array", "null"],
    items: { type: "string" },
    description: "Country names that may not enter, only when the page names them. Do not invent sanctioned-country lists.",
  },
  advertised_usd_total: {
    type: ["number", "null"],
    description:
      "Advertised prize total in USD when the page states a headline total that is larger than the cash amount because it includes credits, plans, perks, or funding. Null if the advertised total is the cash total or is not stated.",
  },
  advertised_evidence: {
    type: ["string", "null"],
    description: "Verbatim quote of the advertised total. Null if not stated.",
  },
  reward_kinds: {
    type: ["array", "null"],
    items: { type: "string", enum: ["cash", "credits", "perks", "tokens", "funding"] },
    description: "Reward kinds the page actually offers. Cash means USD or USDC/USDT/USDG. Do not treat credits, tokens, or funding as cash.",
  },
  catches: {
    type: ["array", "null"],
    items: {
      type: "object",
      additionalProperties: false,
      properties: {
        kind: {
          type: "string",
          enum: [
            "entry_fee",
            "real_funds",
            "mainnet_volume",
            "in_person",
            "travel",
            "students_only",
            "age_limit",
            "team_required",
            "kyc",
            "paid_tool",
            "unpaid_work",
          ],
        },
        label: { type: ["string", "null"] },
        quote: { type: "string", description: "Verbatim quote from the page that supports this catch." },
      },
      required: ["kind", "quote"],
    },
    description: "Entry catches stated on the page. Empty if none are stated. Each catch needs a verbatim quote.",
  },
  no_cost_to_enter: {
    type: ["boolean", "null"],
    description: "True only if the page says entry is free, there is no fee, or no purchase is necessary. Null if the page does not say.",
  },
  no_cost_evidence: {
    type: ["string", "null"],
    description: "Verbatim quote that entry is free or needs no purchase. Null unless no_cost_to_enter is true.",
  },
  rules_url: {
    type: ["string", "null"],
    description: "URL of a separate rules or details page linked from this page. Null if rules are on this page.",
  },
} as const;

const ENRICHMENT_REQUIRED = [
  "eligibility_scope",
  "include_countries",
  "include_regions",
  "exclude_countries",
  "advertised_usd_total",
  "advertised_evidence",
  "reward_kinds",
  "catches",
  "no_cost_to_enter",
  "no_cost_evidence",
  "rules_url",
] as const;

export const hackathonSchema = {
  type: "object",
  additionalProperties: false,
  properties: {
    name: {
      type: ["string", "null"],
      description: "Hackathon name exactly as published. Null if not stated.",
    },
    organizer: {
      type: ["string", "null"],
      description: "Organizer or host organization if named on the page. Null if not stated.",
    },
    prize_text: {
      type: ["string", "null"],
      description: "Prize pool text copied from the page. Null if not stated.",
    },
    prize_evidence: {
      type: ["string", "null"],
      description:
        "Short quote from the page that supports the cash prize total. Include the amount as written. Null if no cash total is stated.",
    },
    cash_usd_total: {
      type: ["number", "null"],
      description:
        "Total cash prize in USD only when the page states a current cash total, or a USDC/USDT/USDG total. Treat USDC, USDT and USDG as USD. Do not convert other tokens or credits. Do not use advertised totals that mix subscriptions, credits, travel perks, pre-seed funding, or historical all-season totals. Do not invent a total from a single top prize. Null if no honest USD cash total is stated.",
    },
    entrant_count: {
      type: ["number", "null"],
      description:
        "Published participant, registration, hacker, or team count for the current event. Null if the page does not publish a count. Never estimate. Never use a previous season or last-year count. Zero is allowed only if the page shows zero.",
    },
    entrant_count_label: {
      type: ["string", "null"],
      description:
        "The source's own word for the count, such as registrations, hackers, participants, or teams. Null if no count.",
    },
    count_evidence: {
      type: ["string", "null"],
      description: "Short quote from the page that shows the current count. Null if no count is published.",
    },
    deadline_iso: {
      type: ["string", "null"],
      description:
        "Submission deadline as an ISO timestamp with an explicit timezone or offset, for example 2027-01-17T16:00:00Z or 2027-01-19T23:59:00+08:00. Null if no deadline is published. Do not invent midnight.",
    },
    deadline_timezone: {
      type: ["string", "null"],
      description: "Timezone or offset stated for the deadline, such as UTC, UTC+8, or Pacific Time. Null if not stated.",
    },
    deadline_evidence: {
      type: ["string", "null"],
      description: "Short quote from the page that states the deadline date, time, and timezone. Null if not stated.",
    },
    deadline_rolling: {
      type: ["boolean", "null"],
      description:
        "True only if the page says the hackathon is rolling, ongoing, or has no deadline. False or null otherwise. Do not infer rolling from a missing date.",
    },
    rolling_evidence: {
      type: ["string", "null"],
      description: "Quote showing the listing is rolling or ongoing. Null unless the page says so.",
    },
    format: {
      type: ["string", "null"],
      enum: ["remote", "in_person", null],
      description: "remote or in_person only if the page states the format. Null if not stated.",
    },
    region: {
      type: ["string", "null"],
      enum: ["africa", "worldwide", null],
      description: "africa or worldwide only if the page states eligible region. Null if not stated.",
    },
    eligibility: {
      type: ["string", "null"],
      description:
        "Who may enter, copied from the page, including age, student, country, or invite restrictions. Null if not stated.",
    },
    eligibility_evidence: {
      type: ["string", "null"],
      description: "Verbatim quote that states eligibility. Null if eligibility is not stated.",
    },
    ...enrichmentProperties,
  },
  required: [
    "name",
    "organizer",
    "prize_text",
    "prize_evidence",
    "cash_usd_total",
    "entrant_count",
    "entrant_count_label",
    "count_evidence",
    "deadline_iso",
    "deadline_timezone",
    "deadline_evidence",
    "deadline_rolling",
    "rolling_evidence",
    "format",
    "region",
    "eligibility",
    "eligibility_evidence",
    ...ENRICHMENT_REQUIRED,
  ],
} as const;

export const bountySchema = {
  type: "object",
  additionalProperties: false,
  properties: {
    name: { type: ["string", "null"], description: "Bounty or contest name. Null if not stated." },
    organizer: { type: ["string", "null"], description: "Organizer if named. Null if not stated." },
    bounty_type: {
      type: ["string", "null"],
      enum: ["Content", "Video", "Dev", "AI", null],
      description: "Content, Video, Dev, or AI only if the page states the type. Null otherwise.",
    },
    reward_text: {
      type: ["string", "null"],
      description: "Reward text copied from the page. Null if not stated.",
    },
    reward_evidence: {
      type: ["string", "null"],
      description: "Short quote supporting the current cash reward. Null if no cash total is stated.",
    },
    cash_usd_total: {
      type: ["number", "null"],
      description:
        "Total cash reward in USD only when stated for the current contest. Treat USDC, USDT and USDG as USD. Exclude credits, subscriptions, funding, travel perks, and historical all-season totals. Null if no honest USD total is stated.",
    },
    shared_pool: {
      type: ["boolean", "null"],
      description:
        "True only if entries share a pool rather than winning placed prizes. False if the page lists fixed prizes for named places or a winner count. Null if not stated.",
    },
    submission_count: {
      type: ["number", "null"],
      description:
        "Published submission count for the current contest. Null if not published. Never estimate. Never use a previous season count. Zero only if the page shows zero.",
    },
    count_evidence: {
      type: ["string", "null"],
      description: "Short quote showing the current submission count. Null if not published.",
    },
    deadline_iso: {
      type: ["string", "null"],
      description:
        "Deadline as an ISO timestamp with an explicit timezone or offset. Null otherwise. Do not invent midnight.",
    },
    deadline_timezone: {
      type: ["string", "null"],
      description: "Timezone or offset stated for the deadline. Null if not stated.",
    },
    deadline_evidence: {
      type: ["string", "null"],
      description: "Quote stating the deadline date, time, and timezone. Null if not stated.",
    },
    deadline_rolling: {
      type: ["boolean", "null"],
      description: "True only if the page says rolling or no deadline. Do not infer from a missing date.",
    },
    rolling_evidence: {
      type: ["string", "null"],
      description: "Quote showing the contest is rolling or ongoing. Null unless the page says so.",
    },
    format: {
      type: ["string", "null"],
      enum: ["remote", "in_person", null],
      description: "remote or in_person only if the page states the format. Null if not stated.",
    },
    eligibility: {
      type: ["string", "null"],
      description:
        "Who may enter, copied from the page, including country or other restrictions. Null if not stated.",
    },
    eligibility_evidence: {
      type: ["string", "null"],
      description: "Verbatim quote that states eligibility. Null if eligibility is not stated.",
    },
    ...enrichmentProperties,
  },
  required: [
    "name",
    "organizer",
    "bounty_type",
    "reward_text",
    "reward_evidence",
    "cash_usd_total",
    "shared_pool",
    "submission_count",
    "count_evidence",
    "deadline_iso",
    "deadline_timezone",
    "deadline_evidence",
    "deadline_rolling",
    "rolling_evidence",
    "format",
    "eligibility",
    "eligibility_evidence",
    ...ENRICHMENT_REQUIRED,
  ],
} as const;

export const ambassadorSchema = {
  type: "object",
  additionalProperties: false,
  properties: {
    name: { type: ["string", "null"], description: "Program name. Null if not stated." },
    company: { type: ["string", "null"], description: "Company or project name if stated. Null otherwise." },
    category: {
      type: ["string", "null"],
      description: "Program category if stated on the page. Null if not stated. Do not return a generic label such as Ambassador Program.",
    },
    pay_types: {
      type: ["array", "null"],
      items: { type: "string", enum: ["Cash", "Tokens", "Credits", "Perks", "Undisclosed"] },
      description:
        "Pay types explicitly supported by the page text. Use Undisclosed only if the page says pay is not disclosed. Null if unclear.",
    },
    pay_summary: {
      type: ["string", "null"],
      description: "Summary of pay and perks copied from the page, keeping amounts and conditions. Null if not stated.",
    },
    requirements: {
      type: ["string", "null"],
      description: "Requirements if listed. Null if not listed.",
    },
    deadline_iso: {
      type: ["string", "null"],
      description: "Application deadline ISO timestamp with timezone if published. Null otherwise.",
    },
    deadline_timezone: {
      type: ["string", "null"],
      description: "Timezone stated for the deadline. Null if not stated.",
    },
    deadline_evidence: {
      type: ["string", "null"],
      description: "Quote stating the application deadline. Null if not stated.",
    },
    deadline_rolling: {
      type: ["boolean", "null"],
      description:
        "True only if the page says applications are rolling, ongoing, or have no deadline. Do not infer from a missing date.",
    },
    rolling_evidence: {
      type: ["string", "null"],
      description: "Quote showing applications are rolling or ongoing. Null unless the page says so.",
    },
    apply_url: {
      type: ["string", "null"],
      description:
        "Application URL if the page links one. Prefer the program or form URL. Do not return a social profile URL. Null otherwise.",
    },
    eligibility: {
      type: ["string", "null"],
      description: "Who may apply, copied from the page, including country restrictions. Null if not stated.",
    },
    eligibility_evidence: {
      type: ["string", "null"],
      description: "Verbatim quote that states eligibility. Null if eligibility is not stated.",
    },
    pay_evidence: {
      type: ["string", "null"],
      description: "Verbatim quote of the pay or prize. Null if pay is not stated.",
    },
    ...enrichmentProperties,
  },
  required: [
    "name",
    "company",
    "category",
    "pay_types",
    "pay_summary",
    "requirements",
    "deadline_iso",
    "deadline_timezone",
    "deadline_evidence",
    "deadline_rolling",
    "rolling_evidence",
    "apply_url",
    "eligibility",
    "eligibility_evidence",
    "pay_evidence",
    ...ENRICHMENT_REQUIRED,
  ],
} as const;

export const EXTRACT_PROMPTS = {
  hackathon:
    "Extract only facts stated on this hackathon page. Return null for anything not published. Never estimate entrant counts. Do not convert tokens or credits into USD. Treat USDC, USDT and USDG as USD. Ignore historical totals and previous-season counts. If the advertised total is larger than the cash prize, put the cash in cash_usd_total and the advertised total in advertised_usd_total. Never assume the hackathon is worldwide. Quote eligibility, catches, prize, count, and deadline verbatim from the page. Deadlines must include the timezone stated on the page. Set deadline_rolling true only if the page says rolling or ongoing, and quote that sentence. Set no_cost_to_enter true only if the page says entry is free or no purchase is necessary.",
  bounty:
    "Extract only facts stated on this bounty or contest page. Return null for anything not published. Never estimate submission counts. Do not convert tokens or credits into USD. Treat USDC, USDT and USDG as USD. Ignore last-season counts and all-season historical totals. If the advertised total is larger than the cash reward, put the cash in cash_usd_total and the advertised total in advertised_usd_total. If the page lists fixed prizes for winners, shared_pool is false. Never assume the contest is worldwide. Quote eligibility, catches, reward, count, and deadline verbatim from the page. Deadlines must include the timezone stated on the page. Set deadline_rolling true only if the page says rolling or ongoing, and quote that sentence. Set no_cost_to_enter true only if the page says entry is free or no purchase is necessary.",
  ambassador:
    "Extract only facts stated on this ambassador program page. Return null for anything not published. Never assume the program is worldwide. Quote eligibility, catches, pay, and deadline verbatim from the page. Set deadline_rolling true only if the page says applications are rolling or ongoing, and quote that sentence. Do not invent pay amounts. Keep the published pay details. Do not replace the application link with a social profile. Set no_cost_to_enter true only if the page says applying is free.",
} as const;
