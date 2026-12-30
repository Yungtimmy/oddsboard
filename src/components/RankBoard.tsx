"use client";

import { useMemo, useRef, useState } from "react";
import { ambassadorOrder, chipsFor, featuredAmbassador, matchesListing } from "@/lib/board-view";
import {
  daysLabel,
  formatDayShort,
  formatYear,
  listingDays,
  shortName,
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

function visiblePayTypes(listing: Listing): Listing["payTypes"] {
  if (listing.payTypes.includes("Perks") && listing.payTypes.includes("Undisclosed")) {
    return listing.payTypes.filter((item) => item !== "Undisclosed");
  }
  return listing.payTypes;
}

function shortPay(listing: Listing): string {
  const text = (listing.paySummary ?? listing.rewardText).split(/[;.]/)[0]?.trim() || "Pay listed";
  return text.length <= 28 ? text : text.slice(0, 28).trim();
}

function sourceHost(listing: Listing): string {
  return listing.host;
}

function DeadlineCell({ listing, now }: { listing: Listing; now: Date }) {
  const days = listingDays(listing, now);
  if (listing.deadline && days != null) {
    return (
      <div className="dl">
        <span className="date">{formatDayShort(listing.deadline)}</span>
        <span className={`pill ${urgency(days)}`}>{daysLabel(days)}</span>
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

function EmptyFilters({
  noun,
  query,
  selected,
  chips,
  onToggle,
  onClear,
}: {
  noun: string;
  query: string;
  selected: string[];
  chips: ReturnType<typeof chipsFor>;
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

export function AmbassadorBoard({ listings, nowIso }: { listings: Listing[]; nowIso: string }) {
  const now = useMemo(() => new Date(nowIso), [nowIso]);
  const chips = chipsFor("ambassador");
  const drawer = useDrawer();
  const { country, showHidden } = useCountry();
  const split = splitByCountry(listings, country);
  const boardListings = showHidden ? listings : split.open;
  const featureRef = useRef<HTMLElement | null>(null);
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState<string[]>([]);
  const [sort, setSort] = useState("due");

  const dated = boardListings
    .filter((item) => item.deadlineKind === "date" && item.deadline)
    .sort((a, b) => new Date(a.deadline!).getTime() - new Date(b.deadline!).getTime());
  const featured = featuredAmbassador(boardListings);
  const rest = dated.filter((item) => item.id !== featured?.id).slice(0, 3);
  const visible = preferConfirmed(
    [...boardListings.filter((item) => matchesListing(item, query, selected, chips, now))].sort((a, b) =>
      ambassadorOrder(a, b, sort),
    ),
    country,
  );

  const categories = Object.entries(
    boardListings.reduce<Record<string, number>>((acc, item) => {
      const key = item.ambassadorCategory ?? "Not stated";
      acc[key] = (acc[key] ?? 0) + 1;
      return acc;
    }, {}),
  ).sort((a, b) => b[1] - a[1]);
  const maxCat = categories[0]?.[1] ?? 1;

  function toggleChip(key: string) {
    setSelected((current) => (current.includes(key) ? current.filter((item) => item !== key) : [...current, key]));
  }

  return (
    <>
      <div className="phead">
        <h2>Ambassadors</h2>
        <p>Who can apply, what the program pays, and requirements quoted from the source.</p>
      </div>
      <HiddenForCountry hiddenCount={split.hidden.length} />
      <section className="hero">
        {featured ? (
          <article
            className="feature amb"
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
            onClick={() => drawer.open(featured.id)}
          >
            <div className="f-main">
              {openBadge(featured, country) ? (
                <div className="eyebrow">
                  <span className="rank-badge">{openBadge(featured, country)}</span>
                </div>
              ) : null}
              <h1 className="f-title" title={featured.name}>
                {featured.name}
              </h1>
              <div className="f-meta">
                <SourceLogo listing={featured} size="sm" />
                <span>{featured.ambassadorCategory ?? sourceHost(featured)}</span>
                <span className="pays">
                  {visiblePayTypes(featured).map((pay) => (
                    <span key={pay} className={`pay p-${pay.toLowerCase()}`}>
                      {pay}
                    </span>
                  ))}
                </span>
              </div>
              <p className="f-pay">{featured.paySummary ?? featured.rewardText}</p>
              {heroEligibilityNote(featured, country) ? <p className="f-note">{heroEligibilityNote(featured, country)}</p> : null}
              <CatchFlags listing={featured} />
              <div className="f-actions">
                <a
                  className="btn primary"
                  href={featured.applyUrl ?? featured.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={(event) => event.stopPropagation()}
                >
                  Apply <ExtIcon />
                </a>
                <button
                  className="btn"
                  type="button"
                  onClick={(event) => {
                    event.stopPropagation();
                    drawer.open(featured.id);
                  }}
                >
                  Details
                </button>
              </div>
            </div>
            <div className="f-odds amb-side">
              <span className="lbl">{featured.deadline ? "Application deadline" : "What it pays"}</span>
              <div className="big sm-big">
                {featured.deadline
                  ? formatDayShort(featured.deadline)
                  : featured.deadlineKind === "rolling"
                    ? "Rolling"
                    : shortPay(featured)}
              </div>
              <span className="calc">
                {featured.deadline && listingDays(featured, now) != null ? daysLabel(listingDays(featured, now)!) : ""}
                {featured.deadline ? ` · ${formatYear(featured.deadline)}` : featured.paySummary ?? ""}
              </span>
              <div className="amb-next">
                {rest.map((peer) => (
                  <div
                    key={peer.id}
                    className="nx nc"
                    onClick={(event) => {
                      event.stopPropagation();
                      drawer.open(peer.id);
                    }}
                  >
                    <SourceLogo listing={peer} size="sm" />
                    <span className="nm">{shortName(peer.name)}</span>
                    <span className={`pill ${urgency(listingDays(peer, now))}`}>
                      {peer.deadline ? formatDayShort(peer.deadline) : ""}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </article>
        ) : null}
        <div className="side">
          <div className="stat-row">
            <div className="stat">
              <b>{boardListings.length}</b>
              <span>
                <i className="lg">programs listed</i>
                <i className="sh">programs</i>
              </span>
            </div>
            <div className="stat hot">
              <b>{boardListings.filter((item) => item.deadlineKind === "date").length}</b>
              <span>
                <i className="lg">with a stated deadline</i>
                <i className="sh">dated</i>
              </span>
            </div>
            <div className="stat">
              <b>{boardListings.filter((item) => item.deadlineKind === "rolling").length}</b>
              <span>
                <i className="lg">rolling</i>
                <i className="sh">rolling</i>
              </span>
            </div>
          </div>
          <div className="closing">
            <h3>
              Programs by category <span>{boardListings.length}</span>
            </h3>
            <div className="cl-list cats">
              {categories.slice(0, 3).map(([name, count]) => (
                <div key={name} className="cat-row">
                  <span>{name}</span>
                  <div className="obar">
                    <i style={{ width: `${Math.round((count / maxCat) * 100)}%` }} />
                  </div>
                  <b>{count}</b>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      <div className="bar">
        <div className="search">
          <SearchIcon />
          <input
            type="search"
            value={query}
            placeholder="Search programs"
            aria-label="Search programs"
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
              <option value="due">Deadline</option>
              <option value="name">Name</option>
            </select>
            <ChevronIcon />
          </label>
        </div>
      </div>

      <div className="rline">
        <span>
          {visible.length} of {boardListings.length} programs
        </span>
        <label className="m-sort">
          Sort{" "}
          <select aria-label="Sort" value={sort} onChange={(event) => setSort(event.target.value)}>
            <option value="due">Deadline</option>
            <option value="name">Name</option>
          </select>
        </label>
      </div>

      {visible.length === 0 ? (
        <EmptyFilters
          noun="programs"
          query={query}
          selected={selected}
          chips={chips}
          onToggle={toggleChip}
          onClear={() => {
            setQuery("");
            setSelected([]);
          }}
        />
      ) : (
        <>
          <div className="list">
            <div className="lh amb-row">
              <span>Program</span>
              <span>Pay and perks</span>
              <span>Pay type</span>
              <span>Deadline</span>
              <span />
            </div>
            {visible.map((item) => (
              <div
                key={item.id}
                className={`row amb-row${drawer.openId === item.id ? " sel" : ""}${country && !canEnter(item, country) ? " blocked" : ""}`}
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
                      {item.ambassadorCategory ?? ""}
                      {eligibilityTag(item, country) ? ` · ${eligibilityTag(item, country)}` : ""}
                    </div>
                    <CatchFlags listing={item} row />
                  </div>
                </div>
                <div className="a-pay">{item.paySummary ?? "Not published"}</div>
                <span className="pays">
                  {visiblePayTypes(item).map((pay) => (
                    <span key={pay} className={`pay p-${pay.toLowerCase()}`}>
                      {pay}
                    </span>
                  ))}
                </span>
                <DeadlineCell listing={item} now={now} />
                <RightIcon />
              </div>
            ))}
          </div>
          <div className="cards">
            {visible.map((item) => {
              const days = listingDays(item, now);
              return (
                <article key={item.id} className={`card${country && !canEnter(item, country) ? " blocked" : ""}`} onClick={() => drawer.open(item.id)}>
                  <div className="c-top">
                    <SourceLogo listing={item} />
                    <div className="t">
                      <div className="nm">{item.name}</div>
                      <div className="mt">
                        {item.ambassadorCategory ?? ""}
                        {eligibilityTag(item, country) ? ` · ${eligibilityTag(item, country)}` : ""}
                      </div>
                      <CatchFlags listing={item} row />
                    </div>
                  </div>
                  <p className="a-pay-m">{item.paySummary ?? "Not published"}</p>
                  <div className="c-foot amb-foot">
                    <span className="pays">
                      {visiblePayTypes(item).map((pay) => (
                        <span key={pay} className={`pay p-${pay.toLowerCase()}`}>
                          {pay}
                        </span>
                      ))}
                    </span>
                    {item.deadline && days != null ? (
                      <span className="d">
                        {formatDayShort(item.deadline)}
                        <span className={`pill ${urgency(days)}`}>{daysLabel(days)}</span>
                      </span>
                    ) : item.deadlineKind === "rolling" ? (
                      <span className="date roll">Rolling</span>
                    ) : (
                      <span className="miss">Not stated</span>
                    )}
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
