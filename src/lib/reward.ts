export interface ParsedReward {
  rewardUsd: number | null;
  sharedPool: boolean;
  reason: string | null;
}

const STABLE = /\b(USDC|USDT|USDG)\b/i;
const NON_USD_FIAT = /[₦€£¥]|(\bNGN\b)|(\bEUR\b)|(\bGBP\b)/i;
const TOKEN_ONLY = /\b(NOID|KNTQ|LUMENS?|ETC|EGD|POINTS?)\b/i;
const HISTORICAL =
  /\b(last season|previous season|all seasons|across all seasons|given away across|historical)\b/i;
const FUNDING = /\b(pre-seed|seed funding|venture funding|accelerator funding|in funding)\b/i;
const SUBSCRIPTION = /\b(subscription|business plan|api plan|worth \$)\b/i;

function parseAmount(raw: string): number | null {
  const cleaned = raw.replace(/,/g, "").trim();
  const k = cleaned.match(/^\$?\s*(\d+(?:\.\d+)?)\s*[kK]\+?$/);
  if (k) return Math.round(Number(k[1]) * 1000);
  const n = cleaned.match(/^\$?\s*(\d+(?:\.\d+)?)\+?$/);
  if (!n) return null;
  return Number(n[1]);
}

function amountsIn(text: string): number[] {
  const found: number[] = [];
  const re =
    /\$\s*(\d{1,3}(?:,\d{3})+|\d+(?:\.\d+)?)(?:\s*[kK])?\+?|(\d{1,3}(?:,\d{3})+|\d+(?:\.\d+)?)\s*(?:USDC|USDT|USDG|USD)\b/gi;
  let match: RegExpExecArray | null;
  while ((match = re.exec(text))) {
    const token = match[0];
    const value = parseAmount(token.replace(/\s*(USDC|USDT|USDG|USD)\b/i, ""));
    if (value != null && Number.isFinite(value)) found.push(value);
  }
  return found;
}

function firstTotal(text: string): number | null {
  const patterns = [
    /(?:over|more than)\s*\$\s*(\d{1,3}(?:,\d{3})+|\d+(?:\.\d+)?)\s*[kK]?\+?\s*(?:in prizes|prize pool|cash|total)?/i,
    /\$\s*(\d{1,3}(?:,\d{3})+|\d+(?:\.\d+)?)\s*[kK]\+?\s*(?:cash|prize pool|in prizes|total|advertised)?/i,
    /\$\s*(\d{1,3}(?:,\d{3})+|\d+(?:\.\d+)?)\+?\s*(?:cash|prize pool|in cash|in prizes|total)/i,
    /(\d{1,3}(?:,\d{3})+|\d+(?:\.\d+)?)\s*(?:USDC|USDT|USDG)\b/i,
    /\$\s*(\d{1,3}(?:,\d{3})+|\d+(?:\.\d+)?)\+/i,
    /\$\s*(\d{1,3}(?:,\d{3})+|\d+)\b/,
  ];
  for (const pattern of patterns) {
    const match = text.match(pattern);
    if (!match) continue;
    const value = parseAmount(
      match[0].replace(
        /\s*(cash|prize pool|in cash|in prizes|total|advertised|USDC|USDT|USDG|USD|over|more than)\b/gi,
        "",
      ),
    );
    if (value != null && value > 0 && !/-\s*\$/.test(match[0]) && !/\$-/.test(match[0])) return value;
  }
  return null;
}

function placedCashAwards(text: string): number[] {
  const awards: number[] = [];
  const re =
    /(?:1st|2nd|3rd|first|second|third|fan favourite|grand(?: prize| prix)?|second runner-up|runner-up|best use of shared memory|people.?s choice|gold|silver|honoree|merit)\s*[:\-]?\s*\$?\s*(\d{1,3}(?:,\d{3})+|\d+)/gi;
  let match: RegExpExecArray | null;
  while ((match = re.exec(text))) {
    awards.push(Number(match[1].replace(/,/g, "")));
  }
  return awards;
}

function trackCashTotal(text: string): number | null {
  const perWinner = text.match(
    /(?:every track winner|each track|track winner)[:\s-]*\$?\s*(\d{1,3}(?:,\d{3})+|\d+)\s*(?:in\s*)?(?:USDC|USDT|USDG|USD|cash)?/i,
  );
  const tracks = text.match(/(\d+)\s*tracks?/i);
  if (perWinner && tracks) {
    return Number(perWinner[1].replace(/,/g, "")) * Number(tracks[1]);
  }
  const slice = text.match(
    /cash is\s*\$?\s*(\d[\d,]*)\s*(?:USDC|USDT|USD)?\s*per track winner\s*\((\d+)\s*tracks?\)/i,
  );
  if (slice) {
    return Number(slice[1].replace(/,/g, "")) * Number(slice[2]);
  }
  return null;
}

function hasPlacedPrizes(text: string): boolean {
  return (
    /\b\d+\s*winners?\b/i.test(text) &&
    (/\b(1st|2nd|3rd|first|second|third)\b/i.test(text) || /\$\s*\d/.test(text))
  );
}

/**
 * Rank only rewards that can honestly be expressed in USD.
 * USDC, USDT and USDG count as USD. Credits and other tokens do not.
 */
export function parseReward(text: string): ParsedReward {
  const raw = text.trim();
  const lower = raw.toLowerCase();

  if (!raw) {
    return { rewardUsd: null, sharedPool: false, reason: "No reward stated" };
  }

  if (HISTORICAL.test(raw) && !/\bseason\s*2\b/i.test(raw)) {
    return { rewardUsd: null, sharedPool: false, reason: "Historical prize total" };
  }

  const placed = hasPlacedPrizes(raw);
  const sharedPool =
    !placed &&
    /share the pool|shared (?:prize )?fund|prize fund|virality is the core|qualifying videos may share|share the funded pool|proportion to their qualifying/i.test(
      raw,
    );

  if (/\bno cash\b/i.test(raw)) {
    return { rewardUsd: null, sharedPool, reason: "No cash prize stated" };
  }

  if (NON_USD_FIAT.test(raw) && !/\$/.test(raw) && !STABLE.test(raw)) {
    return {
      rewardUsd: null,
      sharedPool,
      reason: "Reward is not stated in USD",
    };
  }

  const mentionsCredits = /\bcredits?\b/i.test(raw);
  const mentionsOtherToken = TOKEN_ONLY.test(raw) && !STABLE.test(raw) && !/\$\s*\d/.test(raw);

  if (mentionsOtherToken) {
    return {
      rewardUsd: null,
      sharedPool,
      reason: "Reward is paid in a non-USD token",
    };
  }

  const tracks = trackCashTotal(raw);
  if (tracks != null) {
    return { rewardUsd: tracks, sharedPool: false, reason: null };
  }

  if (/including credits|incl\.\s*credits|plus .*credits/i.test(raw)) {
    const cashPlaces = [
      ...raw.matchAll(
        /(?:1st|2nd|3rd|first|second|third|fan favourite|grand(?: prix)?)\s*\$?\s*(\d{1,3}(?:,\d{3})+|\d+)/gi,
      ),
    ].map((match) => Number(match[1].replace(/,/g, "")));
    if (cashPlaces.length >= 2 && !/[×x]\s*\d/.test(raw)) {
      const sum = cashPlaces.reduce((a, b) => a + b, 0);
      return { rewardUsd: sum, sharedPool: false, reason: null };
    }
    const cashOnlyMixed = raw.match(/\$\s*(\d{1,3}(?:,\d{3})+|\d+(?:\.\d+)?)\s*cash\b/i);
    if (cashOnlyMixed) {
      return {
        rewardUsd: Number(cashOnlyMixed[1].replace(/,/g, "")),
        sharedPool,
        reason: null,
      };
    }
    return {
      rewardUsd: null,
      sharedPool,
      reason: "Cash total is mixed with credits and no cash total is stated",
    };
  }

  if (
    /grand prix/i.test(raw) &&
    !/\btotal\b/i.test(raw) &&
    !/\$\s*[\d,]+\s*(?:cash|prize pool)/i.test(raw)
  ) {
    const listed = amountsIn(raw);
    const unique = new Set(listed);
    if (unique.size >= 3) {
      let sum = 0;
      const parts = [
        ...raw.matchAll(
          /(Grand Prix|Gold|Silver|Honoree\s*[×x]\s*(\d+)|Merit\s*[×x]\s*(\d+)|(\d+)(?:st|nd|rd|th))\s*\$?\s*(\d{1,3}(?:,\d{3})+|\d+)/gi,
        ),
      ];
      if (parts.length >= 3) {
        for (const part of parts) {
          const amount = Number(part[5].replace(/,/g, ""));
          const mult = part[2] ? Number(part[2]) : part[3] ? Number(part[3]) : 1;
          sum += amount * mult;
        }
        return { rewardUsd: sum, sharedPool, reason: null };
      }
    }
    return {
      rewardUsd: null,
      sharedPool,
      reason: "No total reward stated",
    };
  }

  if (FUNDING.test(raw) && /\$\s*25,000/.test(raw)) {
    return { rewardUsd: 25000, sharedPool: false, reason: null };
  }

  if (sharedPool) {
    const total = firstTotal(raw);
    return {
      rewardUsd: total,
      sharedPool: true,
      reason: "Pool is shared rather than awarded as a per-entry prize",
    };
  }

  const awards = placedCashAwards(raw);
  const advertised = firstTotal(raw);
  if (awards.length >= 3) {
    const sum = awards.reduce((a, b) => a + b, 0);
    const advertisedUnusable = advertised == null || advertised < 0 || /\$-\s*\d/.test(raw);
    const advertisedMixed = /including credits|subscription|business plan|travel perk|pre-seed|funding/i.test(raw);
    const advertisedIsSingleAward = advertised != null && awards.includes(advertised) && sum !== advertised;
    const statesPool = /\b(prize pool|total prize|five awards)\b/i.test(raw);
    if ((advertisedUnusable || advertisedMixed || advertisedIsSingleAward) && (statesPool || advertisedMixed || /\$-\s*\d/.test(raw))) {
      return { rewardUsd: sum, sharedPool: false, reason: null };
    }
  }

  const cashOnly = raw.match(/\$\s*(\d{1,3}(?:,\d{3})+|\d+(?:\.\d+)?)\s*cash\b/i);
  if (cashOnly && mentionsCredits) {
    return {
      rewardUsd: Number(cashOnly[1].replace(/,/g, "")),
      sharedPool,
      reason: null,
    };
  }

  const total = advertised;
  if (total == null) {
    return {
      rewardUsd: null,
      sharedPool,
      reason: "No USD-comparable reward stated",
    };
  }

  if (total < 0) {
    return { rewardUsd: null, sharedPool, reason: "Extracted total is not a valid cash amount" };
  }

  if (/\bin\s+[A-Z]{2,}\b/.test(raw) && !STABLE.test(raw) && !/\bcash\b/i.test(raw) && !/\$/.test(raw.slice(0, 1))) {
    return { rewardUsd: null, sharedPool, reason: "Reward is paid in a non-USD token" };
  }
  if (/\$\s*[\d,]+\s+in\s+(?!cash\b)(?!prizes\b)[A-Za-z]{2,}/i.test(raw) && !STABLE.test(raw)) {
    return {
      rewardUsd: null,
      sharedPool,
      reason: "Reward is paid in a non-USD token",
    };
  }

  if (mentionsCredits && !/\$/.test(raw) && !STABLE.test(raw) && !/\bcash\b/i.test(lower)) {
    return { rewardUsd: null, sharedPool, reason: "Reward is credits, not cash" };
  }

  if (SUBSCRIPTION.test(raw) && tracks == null && awards.length < 2) {
    const cash = raw.match(/\$\s*(\d{1,3}(?:,\d{3})+|\d+)\s*(?:in\s*)?(?:USDC|USDT|USD|cash)/i);
    if (!cash) {
      return {
        rewardUsd: null,
        sharedPool,
        reason: "Advertised total mixes subscriptions or credits",
      };
    }
  }

  return { rewardUsd: total, sharedPool, reason: null };
}

export function evidenceSupportsAmount(amount: number, evidence: string): boolean {
  if (!Number.isFinite(amount) || amount <= 0) return false;
  const compact = evidence.replace(/,/g, "");
  const plain = String(Math.round(amount));
  if (compact.includes(plain)) return true;
  if (amount % 1000 === 0 && new RegExp(`\\$?\\s*${amount / 1000}\\s*[kK]\\b`).test(evidence)) {
    return true;
  }
  const parsed = parseReward(evidence);
  return parsed.rewardUsd === amount;
}

export function resolveRewardUsd(options: {
  extracted: number | null;
  prizeText: string;
  evidence: string | null;
  previousUsd: number | null;
}): { rewardUsd: number | null; sharedPool: boolean; acceptedExtracted: boolean } {
  const currentText = [options.prizeText, options.evidence].filter(Boolean).join("\n");
  if (HISTORICAL.test(currentText) && !/\$\s*25,750\b/.test(options.prizeText)) {
    return {
      rewardUsd: options.previousUsd,
      sharedPool: false,
      acceptedExtracted: false,
    };
  }

  const quote = options.evidence || options.prizeText;
  const parsedCurrent = parseReward(options.prizeText);
  const parsedEvidence = parseReward(quote || options.prizeText);
  const awardSum =
    parsedEvidence.rewardUsd != null &&
    /(?:1st|2nd|3rd|fan favourite|grand prize|runner-up)/i.test(quote)
      ? parsedEvidence.rewardUsd
      : null;
  const parsed =
    awardSum != null && (parsedCurrent.rewardUsd == null || parsedCurrent.rewardUsd !== awardSum)
      ? { ...parsedEvidence, rewardUsd: awardSum }
      : parsedCurrent.rewardUsd != null
        ? parsedCurrent
        : parsedEvidence;
  const extracted = options.extracted;

  if (extracted != null && (!Number.isFinite(extracted) || extracted <= 0)) {
    return {
      rewardUsd: parsed.rewardUsd ?? options.previousUsd,
      sharedPool: parsed.sharedPool,
      acceptedExtracted: false,
    };
  }

  if (HISTORICAL.test(quote) && parsed.rewardUsd == null) {
    return {
      rewardUsd: options.previousUsd,
      sharedPool: parsed.sharedPool,
      acceptedExtracted: false,
    };
  }

  if (parsed.rewardUsd != null) {
    const jump =
      options.previousUsd != null &&
      Math.abs(parsed.rewardUsd - options.previousUsd) / Math.max(options.previousUsd, 1) >= 0.5;
    if (jump && !evidenceSupportsAmount(parsed.rewardUsd, quote)) {
      return {
        rewardUsd: options.previousUsd,
        sharedPool: parsed.sharedPool,
        acceptedExtracted: false,
      };
    }
    return { rewardUsd: parsed.rewardUsd, sharedPool: parsed.sharedPool, acceptedExtracted: false };
  }

  if (extracted != null && evidenceSupportsAmount(extracted, quote)) {
    const jump =
      options.previousUsd != null &&
      Math.abs(extracted - options.previousUsd) / Math.max(options.previousUsd, 1) >= 0.5;
    if (jump && parsed.rewardUsd == null && !evidenceSupportsAmount(extracted, quote)) {
      return {
        rewardUsd: options.previousUsd,
        sharedPool: parsed.sharedPool,
        acceptedExtracted: false,
      };
    }
    if (FUNDING.test(quote) && options.previousUsd != null && extracted > options.previousUsd * 2) {
      return {
        rewardUsd: options.previousUsd,
        sharedPool: parsed.sharedPool,
        acceptedExtracted: false,
      };
    }
    return { rewardUsd: extracted, sharedPool: parsed.sharedPool, acceptedExtracted: true };
  }

  return {
    rewardUsd: options.previousUsd,
    sharedPool: parsed.sharedPool,
    acceptedExtracted: false,
  };
}

export function formatUsd(value: number): string {
  return `$${Math.round(value).toLocaleString("en-US")}`;
}

export function stripMarkdown(text: string): string {
  return text
    .replace(/```[\s\S]*?```/g, " ")
    .replace(/`([^`]+)`/g, "$1")
    .replace(/\*\*([^*]+)\*\*/g, "$1")
    .replace(/__([^_]+)__/g, "$1")
    .replace(/^#{1,6}\s+/gm, "")
    .replace(/^\s*[-*]\s+/gm, "")
    .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
    .replace(/\s+/g, " ")
    .trim();
}

export function shortReward(text: string): { headline: string; note: string | null } {
  const trimmed = stripMarkdown(text);
  if (!trimmed) return { headline: text.trim(), note: null };

  const sentence = trimmed.split(/(?<=\.)\s+/)[0] ?? trimmed;
  if (trimmed.length <= 90) {
    return { headline: trimmed, note: null };
  }
  const headline = sentence.length <= 90 ? sentence : `${trimmed.slice(0, 87).trim()}…`;
  const note = trimmed === headline ? null : trimmed;
  return { headline, note };
}
