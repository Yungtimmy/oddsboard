"use client";

import {
  advertisedDisplay,
  cashDisplay,
  countNoun,
  creditsLine,
  daysLabel,
  eligibilityNote,
  tokenLabel,
  formatCount,
  formatDayShort,
  formatLabel,
  formatYear,
  hostLabel,
  listingDays,
  regionLabel,
  sourceLine,
} from "@/lib/display";
import type { Listing } from "@/lib/types";
import { CatchFlags } from "./CatchFlags";
import { CloseIcon, ExtIcon } from "./icons";
import { FactReceipts } from "./Receipts";
import { SourceLogo } from "./SourceLogo";

function prizeBreakdown(listing: Listing): string {
  const text = listing.rewardText.trim();
  const note = listing.rewardNote?.trim() ?? "";
  if (!note || note === text) return text || "Not stated";
  if (text && note.startsWith(text)) return note;
  if (note && text.startsWith(note)) return text;
  return `${text}\n${note}`;
}

function rewardKindText(listing: Listing): string | null {
  if (!listing.rewardKinds.length) return null;
  return listing.rewardKinds.map((kind) => kind.charAt(0).toUpperCase() + kind.slice(1)).join(", ");
}

function isStandardAgeLimit(listing: Listing): boolean {
  return listing.catches.every(
    (flag) => flag.kind === "age_limit" && (flag.label === "Age limit" || /\b18\b/.test(flag.label)),
  );
}

function detailsHeading(listing: Listing): string {
  const onlyOrdinary = listing.catches.length === 0 || isStandardAgeLimit(listing);
  return onlyOrdinary ? "Details" : "Catches";
}

function hasDetails(listing: Listing): boolean {
  return listing.catches.length > 0 || listing.noCostToEnter === true;
}

function PayBadges({ listing }: { listing: Listing }) {
  return (
    <span className="pays">
      {listing.payTypes.filter((pay) => !(pay === "Undisclosed" && listing.payTypes.includes("Perks"))).map((pay) => (
        <span key={pay} className={`pay p-${pay.toLowerCase()}`}>
          {pay}
        </span>
      ))}
    </span>
  );
}

export function DetailDrawer({
  listing,
  nowIso,
  onClose,
}: {
  listing: Listing | null;
  listings?: Listing[];
  nowIso: string;
  onClose: () => void;
}) {
  const now = new Date(nowIso);
  if (!listing) {
    return (
      <>
        <div className="scrim" onClick={onClose} />
        <aside className="drawer" role="dialog" aria-modal="true" aria-label="Details" />
      </>
    );
  }

  const days = listingDays(listing, now);
  const applyHref = listing.applyUrl ?? listing.url;

  if (listing.category === "ambassador") {
    return (
      <>
        <div className="scrim" data-close onClick={onClose} />
        <aside className="drawer" role="dialog" aria-modal="true" aria-label="Details">
          <div className="grab" aria-hidden="true" />
          <div className="dh">
            <span className="k">
              Ambassador program{listing.ambassadorCategory ? ` · ${listing.ambassadorCategory}` : ""}
            </span>
            <button className="x" type="button" onClick={onClose} aria-label="Close">
              <CloseIcon />
            </button>
          </div>
          <div className="db">
            <div className="d-id">
              <SourceLogo listing={listing} size="lg" />
              <div>
                <h2>{listing.name}</h2>
                <div className="mt">{hostLabel(listing)}</div>
              </div>
            </div>
            <div className="d-sec">
              <h3>Pay and perks</h3>
              <div className="break">{listing.paySummary ?? "Not published"}</div>
              <div style={{ marginTop: 10 }}>
                <PayBadges listing={listing} />
              </div>
            </div>
            <dl className="d-sec kv">
              <dt>Deadline</dt>
              <dd>
                {listing.deadline
                  ? `${formatDayShort(listing.deadline)} ${formatYear(listing.deadline)}${days != null ? ` · ${daysLabel(days)}` : ""}`
                  : listing.deadlineKind === "rolling"
                    ? "Rolling"
                    : "No deadline published"}
              </dd>
              {listing.ambassadorCategory ? (
                <>
                  <dt>Category</dt>
                  <dd>{listing.ambassadorCategory}</dd>
                </>
              ) : null}
              <dt>Eligibility</dt>
              <dd>{eligibilityNote(listing)}</dd>
              {hasDetails(listing) ? (
                <>
                  <dt>{detailsHeading(listing)}</dt>
                  <dd>
                    <CatchFlags listing={listing} all />
                  </dd>
                </>
              ) : null}
              {listing.requirements?.trim() ? (
                <>
                  <dt>Requirements</dt>
                  <dd>{listing.requirements.trim()}</dd>
                </>
              ) : null}
              <dt>Source</dt>
              <dd>{hostLabel(listing)}</dd>
            </dl>
            <FactReceipts listing={listing} />
          </div>
          <div className="df">
            <a className="btn primary" href={applyHref} target="_blank" rel="noopener noreferrer">
              Apply <ExtIcon />
            </a>
          </div>
        </aside>
      </>
    );
  }

  const prizeLabel = listing.category === "bounty" ? "Reward" : "Prize pool";
  const countHeading = listing.category === "bounty" ? "Submissions" : "Entrants";

  return (
    <>
      <div className="scrim" onClick={onClose} />
      <aside className="drawer" role="dialog" aria-modal="true" aria-label="Details">
        <div className="grab" aria-hidden="true" />
        <div className="dh">
          <span className="k">
            {listing.category === "bounty"
              ? `Bounty${listing.bountyType ? ` · ${listing.bountyType}` : ""}`
              : "Hackathon"}
          </span>
          <button className="x" type="button" onClick={onClose} aria-label="Close">
            <CloseIcon />
          </button>
        </div>
        <div className="db">
          <div className="d-id">
            <SourceLogo listing={listing} size="lg" />
            <div>
              <h2>{listing.name}</h2>
              <div className="mt">{sourceLine(listing)}</div>
            </div>
          </div>
          <div className="d-odds">
            <div className="lbl">{prizeLabel}</div>
            <div className="big" style={{ fontSize: 36 }}>
              {cashDisplay(listing)}
            </div>
            {creditsLine(listing) ? <div className="calc">{creditsLine(listing)}</div> : null}
            {tokenLabel(listing) ? <div className="calc">Paid in {tokenLabel(listing)}</div> : null}
            {advertisedDisplay(listing) ? <div className="calc">{advertisedDisplay(listing)}</div> : null}
            <div className="calc">
              {listing.deadline && days != null
                ? `${formatDayShort(listing.deadline)} · ${daysLabel(days)}`
                : listing.deadlineKind === "rolling"
                  ? "Rolling"
                  : "Deadline not stated"}
            </div>
          </div>
          <div className="d-sec">
            <h3>{prizeLabel} breakdown</h3>
            <div className="break">
              <b style={{ fontWeight: 500, whiteSpace: "pre-line" }}>{prizeBreakdown(listing)}</b>
            </div>
          </div>
          <dl className="d-sec kv">
            <dt>Deadline</dt>
            <dd>
              {listing.deadline
                ? `${formatDayShort(listing.deadline)} · ${days != null ? daysLabel(days) : ""}`
                : listing.deadlineKind === "rolling"
                  ? "Rolling"
                  : "Not stated"}
            </dd>
            {listing.entryCloseAt && listing.entryCloseLabel ? (
              <>
                <dt>{listing.entryCloseLabel}</dt>
                <dd>{formatDayShort(listing.entryCloseAt)}</dd>
              </>
            ) : null}
            {listing.count != null ? (
              <>
                <dt>{countHeading}</dt>
                <dd>
                  {formatCount(listing.count)}{" "}
                  <span className="mt">
                    {countNoun(listing)}, from the source
                  </span>
                </dd>
              </>
            ) : null}
            {listing.category === "hackathon" ? (
              <>
                {formatLabel(listing) !== "Not stated" ? (
                  <>
                    <dt>Format</dt>
                    <dd>{formatLabel(listing)}</dd>
                  </>
                ) : null}
                {regionLabel(listing) !== "Not stated" ? (
                  <>
                    <dt>Eligible regions</dt>
                    <dd>{regionLabel(listing)}</dd>
                  </>
                ) : null}
              </>
            ) : listing.bountyType ? (
              <>
                <dt>Type</dt>
                <dd>{listing.bountyType}</dd>
              </>
            ) : null}
            <dt>Eligibility</dt>
            <dd>{eligibilityNote(listing)}</dd>
            {rewardKindText(listing) ? (
              <>
                <dt>Reward kinds</dt>
                <dd>{rewardKindText(listing)}</dd>
              </>
            ) : null}
            {hasDetails(listing) ? (
              <>
                <dt>{detailsHeading(listing)}</dt>
                <dd>
                  <CatchFlags listing={listing} all />
                </dd>
              </>
            ) : null}
            {listing.requirements?.trim() ? (
              <>
                <dt>Requirements</dt>
                <dd>{listing.requirements.trim()}</dd>
              </>
            ) : null}
            <dt>Source</dt>
            <dd>{hostLabel(listing)}</dd>
          </dl>
          <FactReceipts listing={listing} />
        </div>
        <div className="df">
          <a className="btn primary" href={listing.url} target="_blank" rel="noopener noreferrer">
            View on {hostLabel(listing)} <ExtIcon />
          </a>
        </div>
      </aside>
    </>
  );
}
