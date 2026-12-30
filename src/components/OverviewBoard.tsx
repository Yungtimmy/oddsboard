"use client";

import Link from "next/link";
import { featuredAmbassador, featuredListing } from "@/lib/board-view";
import {
  advertisedDisplay,
  cashDisplay,
  closeLabel,
  creditsLine,
  daysLabel,
  formatDayShort,
  listingDays,
  sourceLine,
  urgency,
} from "@/lib/display";
import { confirmedEligible, eligibilityTag, splitByCountry } from "@/lib/eligibility";
import { countryName } from "@/lib/countries";
import { displayQuote } from "@/lib/quotes";
import type { Listing } from "@/lib/types";
import { CatchFlags } from "./CatchFlags";
import { CountryPicker } from "./CountryPicker";
import { useCountry } from "./country-context";
import { useDrawer } from "./drawer-context";
import { RightIcon } from "./icons";
import { SourceLogo } from "./SourceLogo";

const LEAD_ID = "hackathon:https://coinstats.app/api/hackathon/";
const SIDE_IDS = [
  { id: "hackathon:https://pico-space-program.devpost.com/", label: "Country limit", field: "eligibility" },
  {
    id: "hackathon:https://www.hackquest.io/hackathons/Arbitrum-Open-House-Sao-Paulo-Online-Buildathon",
    label: "Prizes depend on milestones",
    field: "catch:milestones",
  },
  { id: "hackathon:https://www.colosseum.com/eternal", label: "No venture funding", field: "catch:no_vc" },
  { id: "bounty:https://cascadestudio.ai/competition", label: "Country limit", field: "eligibility" },
];

function quoteFor(listing: Listing, field: string): { quote: string; firecrawl: boolean } | null {
  const receipts = listing.receipts.filter((item) => item.field === field && item.quote.trim());
  const firecrawl = receipts.filter((item) => item.source === "firecrawl");
  const pool = (firecrawl.length ? firecrawl : receipts).sort((a, b) => a.quote.length - b.quote.length);
  const receipt = pool[0];
  if (!receipt) return null;
  return { quote: displayQuote(receipt.quote), firecrawl: receipt.source === "firecrawl" };
}

function ambassadorReward(listing: Listing): string {
  const text = (listing.paySummary ?? listing.rewardText).replace(/\s+/g, " ").trim();
  const clause = (text.split(/[;.]/)[0]?.trim() || text).replace(/\s*\([^)]*\)\s*/g, " ").replace(/\s+/g, " ").trim();
  if (clause.length <= 42) return clause;
  const words = clause.split(" ");
  let short = "";
  for (const word of words) {
    const next = short ? `${short} ${word}` : word;
    if (next.length > 42) break;
    short = next;
  }
  return short || clause;
}

export function OverviewBoard({
  listings,
  nowIso,
}: {
  listings: Listing[];
  nowIso: string;
}) {
  const now = new Date(nowIso);
  const drawer = useDrawer();
  const { country, showHidden, setShowHidden } = useCountry();
  const split = splitByCountry(listings, country);
  const boardListings = showHidden ? listings : split.open;
  const hackathons = boardListings.filter((item) => item.category === "hackathon");
  const bounties = boardListings.filter((item) => item.category === "bounty");
  const ambassadors = boardListings.filter((item) => item.category === "ambassador");
  const confirmed = boardListings.filter((item) => confirmedEligible(item, country)).length;
  const catches = boardListings.reduce((sum, item) => sum + item.catches.length, 0);
  const quotes = boardListings.reduce((sum, item) => sum + item.receipts.length, 0);
  const soon = [...hackathons, ...bounties]
    .filter((item) => item.deadline || item.entryCloseAt)
    .sort((a, b) => {
      const aTime = new Date(a.entryCloseAt && closeLabel(a, now) ? a.entryCloseAt : a.deadline ?? a.entryCloseAt ?? 0).getTime();
      const bTime = new Date(b.entryCloseAt && closeLabel(b, now) ? b.entryCloseAt : b.deadline ?? b.entryCloseAt ?? 0).getTime();
      return aTime - bTime;
    })
    .slice(0, 6);

  const lead = boardListings.find((item) => item.id === LEAD_ID) ?? boardListings.find((item) => item.advertisedUsd != null && item.rewardUsd != null) ?? null;
  const sides = SIDE_IDS.map((item) => {
    const listing = boardListings.find((row) => row.id === item.id);
    if (!listing) return null;
    const receipt = quoteFor(listing, item.field) ?? quoteFor(listing, "prize");
    if (!receipt) return null;
    return { ...item, listing, receipt };
  })
    .filter((item): item is NonNullable<typeof item> => Boolean(item))
    .slice(0, 2);
  const leadQuote = lead ? quoteFor(lead, "prize") : null;
  const shownQuotes = [leadQuote, ...sides.map((item) => item.receipt)].filter(
    (item): item is { quote: string; firecrawl: boolean } => Boolean(item),
  );
  const allFirecrawl = shownQuotes.length > 0 && shownQuotes.every((item) => item.firecrawl);

  return (
    <>
      <section className="ov-hero">
        <div className="ov-copy">
          <h1 className="ov-title">
            Know what you can enter.
            <br />
            And what it really pays.
          </h1>
          <p className="ov-sub">See which hackathons, bounties and ambassador programs you can enter, the real cash prize, and the catch.</p>
          <div className="ov-pick">
            <CountryPicker prominent />
          </div>
          {country ? (
            <p className="ov-status">
              {confirmed} confirmed open in {countryName(country)}
              {split.hidden.length ? (
                <>
                  {" · "}
                  {split.hidden.length} hidden{" "}
                  <button className="text-btn" type="button" onClick={() => setShowHidden(!showHidden)}>
                    {showHidden ? "Hide them again" : "Show them"}
                  </button>
                </>
              ) : null}
            </p>
          ) : (
            <p className="ov-status">
              {boardListings.length} open listings · {catches} catches found · {quotes} source quotes
            </p>
          )}
        </div>
        <div className="ov-show">
          {lead ? (
            <button type="button" className="show-lead" onClick={() => drawer.open(lead.id)}>
              <span className="ov-k">Cash vs advertised</span>
              <b>{lead.name}</b>
              {advertisedDisplay(lead) ? <s>{advertisedDisplay(lead)}</s> : null}
              <strong>{cashDisplay(lead)}</strong>
              {leadQuote ? <q>“{leadQuote.quote}”</q> : null}
              {!allFirecrawl && leadQuote?.firecrawl ? <span className="show-src">Firecrawl</span> : null}
            </button>
          ) : null}
          <div className="show-side">
            {sides.map((item) => (
              <button key={item.id} type="button" className="show-card" onClick={() => drawer.open(item.listing.id)}>
                <span className="ov-k">{item.label}</span>
                <b>{item.listing.name}</b>
                <q>“{item.receipt.quote}”</q>
                {!allFirecrawl && item.receipt.firecrawl ? <span className="show-src">Firecrawl</span> : null}
              </button>
            ))}
          </div>
          {allFirecrawl ? <p className="show-credit">Quotes read by Firecrawl</p> : null}
        </div>
      </section>
      <section className="ov-grid">
        <OverviewCard kind="hackathon" listings={hackathons} now={now} />
        <OverviewCard kind="bounty" listings={bounties} now={now} />
        <OverviewCard kind="ambassador" listings={ambassadors} now={now} />
      </section>
      <section className="ov-soon">
        <h3>
          Closing soonest <span>WAT</span>
        </h3>
        <div className="list">
          {soon.map((item) => {
            const days = listingDays(item, now);
            const entry = closeLabel(item, now);
            const when = entry && item.entryCloseAt ? item.entryCloseAt : item.deadline;
            const tag = eligibilityTag(item, country);
            return (
              <div
                key={item.id}
                className="row soon-row"
                role="button"
                tabIndex={0}
                onClick={() => drawer.open(item.id)}
                onKeyDown={(event) => {
                  if (event.key === "Enter" || event.key === " ") {
                    event.preventDefault();
                    drawer.open(item.id);
                  }
                }}
              >
                <SourceLogo listing={item} />
                <div className="t">
                  <div className="nm">{item.name}</div>
                  <div className="mt">
                    {sourceLine(item)} · {item.category === "bounty" ? "Bounty" : "Hackathon"}
                    {tag ? ` · ${tag}` : ""}
                  </div>
                  <CatchFlags listing={item} row />
                </div>
                <div className="prize">
                  {cashDisplay(item)}
                  {creditsLine(item) ? <small className="adv">{creditsLine(item)}</small> : null}
                </div>
                <div className="dl">
                  {when && days != null ? (
                    <>
                      <span className="date">{formatDayShort(when)}</span>
                      <span className={`pill ${urgency(days)}`}>{entry ?? daysLabel(days)}</span>
                    </>
                  ) : (
                    <span className="miss">Not stated</span>
                  )}
                </div>
                <RightIcon />
              </div>
            );
          })}
        </div>
      </section>
    </>
  );
}

function OverviewCard({
  kind,
  listings,
  now,
}: {
  kind: "hackathon" | "bounty" | "ambassador";
  listings: Listing[];
  now: Date;
}) {
  const href = kind === "hackathon" ? "/hackathons" : kind === "bounty" ? "/bounties" : "/ambassadors";
  const title = kind === "hackathon" ? "Hackathons" : kind === "bounty" ? "Bounties" : "Ambassadors";
  const featured = kind === "ambassador" ? featuredAmbassador(listings) : featuredListing(listings);

  return (
    <Link className="ov-card" href={href}>
      <div className="ov-head">
        <span>{title}</span>
        <span className="c">{listings.length}</span>
      </div>
      {featured ? (
        <>
          <div className="ov-id">
            <SourceLogo listing={featured} />
            <div>
              <b>{featured.name}</b>
              <small>{sourceLine(featured)}</small>
            </div>
          </div>
          <div className="ov-fig">
            <b>{kind === "ambassador" ? ambassadorReward(featured) : cashDisplay(featured)}</b>
            {kind !== "ambassador" && advertisedDisplay(featured) ? <span>{advertisedDisplay(featured)}</span> : null}
            {kind !== "ambassador" && creditsLine(featured) ? <span>{creditsLine(featured)}</span> : null}
            <span>
              {kind === "ambassador"
                ? featured.deadline
                  ? `${formatDayShort(featured.deadline)} deadline`
                  : featured.deadlineKind === "rolling"
                    ? "Rolling"
                    : "No deadline published"
                : featured.deadline && listingDays(featured, now) != null
                  ? `${formatDayShort(featured.deadline)} · ${daysLabel(listingDays(featured, now)!)}`
                  : "deadline not stated"}
            </span>
          </div>
        </>
      ) : null}
      <div className="ov-foot">
        <span>
          {kind === "ambassador"
            ? `${listings.filter((item) => item.deadlineKind === "date").length} with a stated deadline`
            : `${listings.length} open`}
        </span>
        <span className="go">
          Open <RightIcon />
        </span>
      </div>
    </Link>
  );
}
