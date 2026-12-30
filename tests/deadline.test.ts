import { describe, expect, it } from "vitest";
import { isExpired, normalizeDeadlineInput, parseDeadlineKind, resolveDeadline } from "../src/lib/deadline";
import { dropExpired } from "../src/lib/refresh";
import { listing } from "./helpers";

describe("deadlines", () => {
  it("shows rolling only when the source says so", () => {
    expect(parseDeadlineKind(null, null)).toBe("unpublished");
    expect(parseDeadlineKind(null, "Applications are reviewed on a rolling basis")).toBe("rolling");
  });

  it("drops expired listings", () => {
    const now = new Date("2026-12-29T00:00:00.000Z");
    expect(isExpired("2026-12-01T00:00:00.000Z", now)).toBe(true);
    const listings = [
      listing({ deadline: "2026-12-01T00:00:00.000Z" }),
      listing({ deadline: "2027-01-06T00:00:00.000Z" }),
      listing({ deadline: null }),
    ];
    expect(dropExpired(listings, now)).toHaveLength(2);
  });

  it("rejects timezone-less timestamps", () => {
    expect(normalizeDeadlineInput("2027-02-04T23:59:00")).toBeNull();
    expect(normalizeDeadlineInput("2027-01-17T16:00:00Z")).toBe("2027-01-17T16:00:00.000Z");
  });

  it("keeps a verified deadline when the new one lacks evidence", () => {
    const resolved = resolveDeadline({
      previousDeadline: "2027-01-17T16:00:00.000Z",
      previousKind: "date",
      extractedIso: "2027-01-17T11:00:00Z",
      extractedRolling: false,
      evidence: null,
      timezone: null,
      rollingEvidence: null,
    });
    expect(resolved.deadline).toBe("2027-01-17T16:00:00.000Z");
    expect(resolved.acceptedNew).toBe(false);
  });

  it("does not wipe rolling status when the rolling flag is missing", () => {
    const resolved = resolveDeadline({
      previousDeadline: null,
      previousKind: "rolling",
      extractedIso: null,
      extractedRolling: null,
      evidence: null,
      timezone: null,
      rollingEvidence: null,
    });
    expect(resolved.deadlineKind).toBe("rolling");
  });

  it("does not mark a listing rolling without evidence", () => {
    const resolved = resolveDeadline({
      previousDeadline: null,
      previousKind: "unpublished",
      extractedIso: null,
      extractedRolling: true,
      evidence: null,
      timezone: null,
      rollingEvidence: null,
    });
    expect(resolved.deadlineKind).toBe("unpublished");
  });
});
