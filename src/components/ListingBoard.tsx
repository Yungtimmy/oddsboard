"use client";

import { useEffect, useMemo, useRef, useState, type MutableRefObject } from "react";
import { chipsFor, featuredListing, matchesListing, sortListings } from "@/lib/board-view";
import {
  advertisedDisplay,
  cashDisplay,
  closeLabel,
  countNoun,
  creditsLine,
  daysLabel,
  formatCount,
  formatDayShort,
  listingDays,
  shortName,
  sourceLine,
  urgency,
} from "@/lib/display";
import { canEnter, eligibilityTag, heroEligibilityNote, openBadge, preferConfirmed, splitByCountry } from "@/lib/eligibility";
import type { Listing } from "@/lib/types";
import { CatchFlags } from "./CatchFlags";
import { useCountry } from "./country-context";
import { useDrawer } from "./drawer-context";
import { HiddenForCountry } from "./HiddenForCountry";
import { ChevronIcon, CloseIcon, ExtIcon, RightIcon, SearchIcon } from "./icons";
import { SourceLogo } from "./SourceLogo";

const COPY = {
  hackathon: {
    title: "Hackathons",
    noun: "hackathons",
    one: "Hackathon",
    prizeLabel: "Prize pool",
    prizeShort: "prize pool",
    countLabel: "Entrants",
    featured: "Open",

    next: "Next largest prizes",
    blurb: "Who can enter, the cash prize, and requirements quoted from the source.",
    search: "Search hackathons",
    open: "hackathons open",
    prizeStat: "with a stated prize",
    prizeStatShort: "stated prize",
  },
  bounty: {
    title: "Bounties",
    noun: "bounties",
    one: "Bounty",
    prizeLabel: "Reward",
    prizeShort: "reward",
    countLabel: "Submissions",
    featured: "Open",

    next: "Next largest rewards",
    blurb: "Who can enter, the cash reward, and requirements quoted from the source.",
    search: "Search bounties",
    open: "bounties open",
    prizeStat: "with a stated reward",
    prizeStatShort: "stated reward",
  },
} as const;

function DeadlineCell({ listing, now }: { listing: Listing; now: Date }) {
  const days = listingDays(listing, now);
  const entry = closeLabel(listing, now);
  const when = entry && listing.entryCloseAt ? listing.entryCloseAt : listing.deadline;
  if (when && days != null) {
    return (
      <div className="dl">
        <span className="date">{formatDayShort(when)}</span>
        <span className={`pill ${urgency(days)}`}>{entry ?? daysLabel(days)}</span>
      </div>
    );
  }
  if (listing.deadlineKind === "rolling") {
    return (
      <div className="dl">
        <span className="date roll">Rolling</span>
      </div>
    );
  }
  return (
    <div className="dl">
      <span className="miss">Not stated</span>
    </div>
  );
}

export function ListingBoard({
  kind,
  listings,
  nowIso,
}: {
  kind: "hackathon" | "bounty";
  listings: Listing[];
  nowIso: string;
}) {
  const copy = COPY[kind];
  const chips = chipsFor(kind);
  const sorts = [
    ["due", "Deadline"],
    ["pool", copy.prizeLabel],
  ] as const;
  const now = useMemo(() => new Date(nowIso), [nowIso]);
  const drawer = useDrawer();
  const { country, showHidden } = useCountry();
  const split = splitByCountry(listings, country);
  const boardListings = showHidden ? listings : split.open;
  const featureRef = useRef<HTMLElement | null>(null);
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState<string[]>([]);
  const [sort, setSort] = useState("due");

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const q = params.get("q");
    const chip = params.get("chip");
    if (q) setQuery(q);
    if (chip) setSelected(chip.split(",").filter(Boolean));
  }, []);

  const featured = featuredListing(boardListings);
  const next = sortListings(
    boardListings.filter((item) => item.id !== featured?.id),
    "pool",
  ).slice(0, 3);
  const visible = preferConfirmed(
    sortListings(
      boardListings.filter((item) => matchesListing(item, query, selected, chips, now)),
      sort,
    ),
    country,
  );

  function toggleChip(key: string) {
    setSelected((current) => (current.includes(key) ? current.filter((item) => item !== key) : [...current, key]));
  }

  return (
    <>
      <div className="phead">
        <h2>{copy.title}</h2>
        <p>{copy.blurb}</p>
      </div>

      <section className="hero">
        {featured ? (
          <FeaturedListing
            kind={kind}
            listing={featured}
            next={next}
            now={now}
            featureRef={featureRef}
            onOpen={(id) => drawer.open(id)}
          />
        ) : null}
        <SidePanel kind={kind} listings={boardListings} now={now} skipId={featured?.id ?? null} onOpen={(id) => drawer.open(id)} />
      </section>
      <HiddenForCountry hiddenCount={split.hidden.length} />

      <div className="bar">
        <div className="search">
          <SearchIcon />
          <input
            type="search"
            value={query}
            placeholder={copy.search}
            aria-label={copy.search}
            onChange={(event) => setQuery(event.target.value)}
          />
        </div>
        <div className="chips">
          {chips.map((chip) => (
            <button
              key={chip.key}
              className="chip"
              type="button"
              aria-pressed={selected.includes(chip.key)}
              onClick={() => toggleChip(chip.key)}
            >
              {chip.label}
              <span className="n">{boardListings.filter((item) => chip.match(item, now)).length}</span>
            </button>
          ))}
        </div>
        <div className="sortwrap">
          <span>Sort by</span>
          <label className="sel">
            <select aria-label="Sort" value={sort} onChange={(event) => setSort(event.target.value)}>
              {sorts.map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>
            <ChevronIcon />
          </label>
        </div>
      </div>

      <div className="rline">
        <span>
          {visible.length} of {boardListings.length} {copy.noun}
        </span>
        <label className="m-sort">
          Sort{" "}
          <select aria-label="Sort" value={sort} onChange={(event) => setSort(event.target.value)}>
            {sorts.map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </label>
      </div>

      {visible.length === 0 ? (
        <EmptyFilters
          noun={copy.noun}
          chips={chips}
          query={query}
          selected={selected}
          onToggle={toggleChip}
          onClear={() => {
            setQuery("");
            setSelected([]);
          }}
        />
      ) : (
        <>
          <div className="list">
            <div className="lh listing-row">
              <span>{copy.one}</span>
              <span className="r">{copy.prizeLabel}</span>
              <span className="r">{copy.countLabel}</span>
              <span>Deadline</span>
              <span />
            </div>
            {visible.map((item) => (
              <div
                key={item.id}
                className={`row listing-row${drawer.openId === item.id ? " sel" : ""}${country && !canEnter(item, country) ? " blocked" : ""}`}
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
                <div className="who">
                  <SourceLogo listing={item} />
                  <div className="t">
                    <div className="nm">{item.name}</div>
                    <div className="mt">
                      {sourceLine(item)}
                      {kind === "bounty" && item.bountyType ? (
                        <>
                          <span className="sep">·</span>
                          <span className="note">{item.bountyType}</span>
                        </>
                      ) : null}
                      {eligibilityTag(item, country) ? (
                        <>
                          <span className="sep">·</span>
                          <span className="note">{eligibilityTag(item, country)}</span>
                        </>
                      ) : null}
                    </div>
                    <CatchFlags listing={item} row />
                  </div>
                </div>
                <div className="prize" title={item.rewardText}>
                  {cashDisplay(item)}
                  {creditsLine(item) ? <small className="adv">{creditsLine(item)}</small> : null}
                  {advertisedDisplay(item) ? <small className="adv">{advertisedDisplay(item)}</small> : null}
                </div>
                <div className="ent">{item.count != null ? formatCount(item.count) : ""}</div>
                <DeadlineCell listing={item} now={now} />
                <RightIcon />
              </div>
            ))}
          </div>
          <div className="cards">
            {visible.map((item) => {
              const days = listingDays(item, now);
              const tag = eligibilityTag(item, country);
              return (
                <article key={item.id} className={`card listing-card${country && !canEnter(item, country) ? " blocked" : ""}`} onClick={() => drawer.open(item.id)}>
                  <div className="c-top">
                    <SourceLogo listing={item} />
                    <div className="t">
                      <div className="nm">{item.name}</div>
                      <div className="mt">
                        {sourceLine(item)}
                        {tag ? ` · ${tag}` : ""}
                      </div>
                      <CatchFlags listing={item} row />
                    </div>
                    <div className="c-reward">
                      <small>{copy.prizeShort}</small>
                      <b>{cashDisplay(item)}</b>
                      {creditsLine(item) ? <small>{creditsLine(item)}</small> : null}
                      {advertisedDisplay(item) ? <small>{advertisedDisplay(item)}</small> : null}
                    </div>
                  </div>
                  {item.count != null || (kind === "bounty" && item.bountyType) ? (
                    <div className="c-mid">
                      <div className="p">
                        {item.count != null ? (
                          <>
                            <b>{formatCount(item.count)}</b> {countNoun(item)}
                          </>
                        ) : (
                          item.bountyType
                        )}
                      </div>
                    </div>
                  ) : null}
                  <div className="c-foot">
                    <div className="d">
                      {item.deadline && days != null ? (
                        <>
                          {formatDayShort(item.deadline)}
                          <span className={`pill ${urgency(days)}`}>{daysLabel(days)}</span>
                        </>
                      ) : item.deadlineKind === "rolling" ? (
                        <span className="date roll">Rolling</span>
                      ) : (
                        <span className="miss">Not stated</span>
                      )}
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        </>
      )}
    </>
  );
}

function FeaturedListing({
  kind,
  listing,
  next,
  now,
  featureRef,
  onOpen,
}: {
  kind: "hackathon" | "bounty";
  listing: Listing;
  next: Listing[];
  now: Date;
  featureRef: MutableRefObject<HTMLElement | null>;
  onOpen: (id: string) => void;
}) {
  const copy = COPY[kind];
  const days = listingDays(listing, now);
  const prize = cashDisplay(listing);
  const { country } = useCountry();
  return (
    <article
      className="feature"
      id="feature"
      ref={(node) => {
        featureRef.current = node;
      }}
      onPointerMove={(event) => {
        const node = featureRef.current;
        if (!node) return;
        const box = node.getBoundingClientRect();
        node.style.setProperty("--mx", `${event.clientX - box.left}px`);
        node.style.setProperty("--my", `${event.clientY - box.top}px`);
      }}
      onClick={() => onOpen(listing.id)}
    >
      <div className="f-main">
        {openBadge(listing, country) ? (
          <div className="eyebrow">
            <span className="rank-badge">{openBadge(listing, country)}</span>
          </div>
        ) : null}
        <h1 className="f-title" title={listing.name}>
          {listing.name}
        </h1>
        <div className="f-meta">
          <SourceLogo listing={listing} size="sm" />
          <span>{sourceLine(listing)}</span>
        </div>
        {heroEligibilityNote(listing, country) ? <p className="f-note">{heroEligibilityNote(listing, country)}</p> : null}
        <CatchFlags listing={listing} />
        <div className="f-stats">
          <div>
            <b>{listing.deadline ? formatDayShort(listing.deadline) : "Not stated"}</b>
            <span>{listing.deadline && days != null ? daysLabel(days) : "deadline not stated"}</span>
          </div>
          {listing.count != null ? (
            <div>
              <b>{formatCount(listing.count)}</b>
              <span>{countNoun(listing)}</span>
            </div>
          ) : null}
        </div>
        {next.length ? (
          <div className="f-next">
            <h3>{copy.next}</h3>
            {next.map((peer) => {
              const peerDays = listingDays(peer, now);
              return (
                <div
                  key={peer.id}
                  className="nx nc"
                  onClick={(event) => {
                    event.stopPropagation();
                    onOpen(peer.id);
                  }}
                >
                  <SourceLogo listing={peer} size="sm" />
                  <span className="nm">{shortName(peer.name)}</span>
                  <b>{cashDisplay(peer)}</b>
                  {peerDays != null ? <span className={`pill ${urgency(peerDays)}`}>{daysLabel(peerDays)}</span> : null}
                </div>
              );
            })}
          </div>
        ) : null}
      </div>
      <div className="f-odds">
        <span className="lbl">{copy.prizeLabel}</span>
        <div className={`big${prize.length > 8 ? " reward-big" : ""}`}>{prize}</div>
        {creditsLine(listing) ? <span className="calc">{creditsLine(listing)}</span> : null}
        {advertisedDisplay(listing) ? <span className="calc">{advertisedDisplay(listing)}</span> : null}
        <div className="f-actions">
          <a
            className="btn primary"
            href={listing.url}
            target="_blank"
            rel="noopener noreferrer"
            onClick={(event) => event.stopPropagation()}
          >
            Open source <ExtIcon />
          </a>
          <button
            className="btn"
            type="button"
            onClick={(event) => {
              event.stopPropagation();
              onOpen(listing.id);
            }}
          >
            Details
          </button>
        </div>
      </div>
    </article>
  );
}

function SidePanel({
  kind,
  listings,
  now,
  skipId,
  onOpen,
}: {
  kind: "hackathon" | "bounty";
  listings: Listing[];
  now: Date;
  skipId: string | null;
  onOpen: (id: string) => void;
}) {
  const copy = COPY[kind];
  const dated = [...listings]
    .filter((item) => item.deadline)
    .sort((a, b) => new Date(a.deadline!).getTime() - new Date(b.deadline!).getTime());
  const soon = dated.filter((item) => item.id !== skipId).slice(0, 3);
  const closeSoon = listings.filter((item) => {
    const days = listingDays(item, now);
    return days != null && days <= 14;
  }).length;
  const withPrize = listings.filter((item) => item.rewardUsd != null).length;
  return (
    <div className="side">
      <div className="stat-row">
        <div className="stat">
          <b>{listings.length}</b>
          <span>
            <i className="lg">{copy.open}</i>
            <i className="sh">open</i>
          </span>
        </div>
        <div className="stat hot">
          <b>{closeSoon}</b>
          <span>
            <i className="lg">close within 14 days</i>
            <i className="sh">close in 14 days</i>
          </span>
        </div>
        <div className="stat">
          <b>{withPrize}</b>
          <span>
            <i className="lg">{copy.prizeStat}</i>
            <i className="sh">{copy.prizeStatShort}</i>
          </span>
        </div>
      </div>
      <div className="closing">
        <h3>
          Closing next <span>WAT</span>
        </h3>
        <div className="cl-list">
          {soon.map((item) => (
            <div key={item.id} className="cl" onClick={() => onOpen(item.id)}>
              <SourceLogo listing={item} size="sm" />
              <div className="nm">
                {item.name}
                <small>{cashDisplay(item)}</small>
              </div>
              <DeadlineCell listing={item} now={now} />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

function EmptyFilters({
  noun,
  chips,
  query,
  selected,
  onToggle,
  onClear,
}: {
  noun: string;
  chips: ReturnType<typeof chipsFor>;
  query: string;
  selected: string[];
  onToggle: (key: string) => void;
  onClear: () => void;
}) {
  const active = selected
    .map((key) => chips.find((chip) => chip.key === key))
    .filter((chip): chip is NonNullable<typeof chip> => Boolean(chip));
  const why = query
    ? `Nothing matches “${query}”. Remove a filter or clear them all.`
    : "Nothing matches these filters. Remove a filter or clear them all.";
  const body = (
    <div className="empty">
      <div className="empty-ic">
        <SearchIcon />
      </div>
      <b>No {noun} match these filters</b>
      <p>{why}</p>
      <div className="empty-chips">
        {active.map((chip) => (
          <button key={chip.key} className="chip" type="button" aria-pressed="true" onClick={() => onToggle(chip.key)}>
            {chip.label} <CloseIcon />
          </button>
        ))}
        {query ? (
          <span className="chip" aria-pressed="true">
            “{query}”
          </span>
        ) : null}
      </div>
      <button className="btn primary" type="button" onClick={onClear}>
        Clear filters
      </button>
    </div>
  );
  return (
    <>
      <div className="list empty-wrap">{body}</div>
      <div className="cards empty-cards">{body}</div>
    </>
  );
}
