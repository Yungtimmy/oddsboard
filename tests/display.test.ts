import { describe, expect, it } from "vitest";
import { defaultSort, featuredListing, matchesListing, sortListings, HACKATHON_CHIPS } from "../src/lib/board-view";
import { checkedCopy, heroPrize, logoSrc, prizeDisplay } from "../src/lib/display";
import { listing } from "./helpers";

describe("display", () => {
  it("still formats stored check times in WAT", () => {
    expect(checkedCopy("2026-12-29T22:37:50.345Z")).toEqual({
      long: "Last checked 29 Dec, 23:37 WAT",
      short: "Checked 23:37 WAT",
    });
  });

  it("shortens a long reward without inventing a different currency", () => {
    expect(
      prizeDisplay(
        listing({
          rewardText: "1,000 USDC across 30 winners (1st 150, 2nd 100)",
          rewardUsd: 1000,
        }),
      ),
    ).toBe("$1,000 cash");
    expect(
      heroPrize(
        listing({
          rewardText: "$400,000 cash",
          rewardUsd: 400000,
        }),
      ),
    ).toBe("$400,000 cash");
  });

  it("does not shorten a non-USD reward into a bare cash figure", () => {
    expect(
      prizeDisplay(
        listing({
          rewardText: "$100,000 in NOID (5 tracks x $13,000 / $5,000 / $2,000)",
          rewardUsd: null,
        }),
      ),
    ).toBe("$100,000 in NOID");
  });

  it("maps known source hosts to the design logos", () => {
    expect(logoSrc(listing({ host: "HackQuest", url: "https://www.hackquest.io/hackathons/x" }))).toBe(
      "/assets/hackquest.png",
    );
  });

  it("sorts hackathons and bounties by soonest deadline, then by prize", () => {
    const later = listing({
      id: "later",
      category: "hackathon",
      name: "Later",
      rewardUsd: 5000,
      deadline: "2027-02-01T00:00:00.000Z",
    });
    const sooner = listing({
      id: "sooner",
      category: "bounty",
      name: "Sooner",
      rewardUsd: 1000,
      deadline: "2027-01-04T00:00:00.000Z",
    });
    expect(defaultSort("hackathon")).toBe("due");
    expect(defaultSort("bounty")).toBe("due");
    expect(sortListings([later, sooner], "due").map((item) => item.id)).toEqual(["sooner", "later"]);
    expect(sortListings([sooner, later], "pool").map((item) => item.id)).toEqual(["later", "sooner"]);
    expect(featuredListing([sooner, later])?.id).toBe("later");
  });

  it("keeps hackathon filters independent of ranking", () => {
    const visible = [
      listing({ id: "a", name: "A", rewardUsd: 1000, count: 10, format: "remote" }),
      listing({ id: "b", name: "B", rewardUsd: 900, count: 3, format: "in_person" }),
    ].filter((row) => matchesListing(row, "", ["remote"], HACKATHON_CHIPS, new Date("2026-12-29T00:00:00.000Z")));
    expect(visible.map((row) => row.id)).toEqual(["a"]);
  });
});
