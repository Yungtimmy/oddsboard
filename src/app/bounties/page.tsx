import { ListingBoard } from "@/components/ListingBoard";
import { byCategory, loadBoard } from "@/lib/board";

export const dynamic = "force-dynamic";

export const metadata = { title: "Bounties" };

export default async function BountiesPage() {
  const now = new Date();
  const snapshot = await loadBoard(now);
  return (
    <ListingBoard
      kind="bounty"
      listings={byCategory(snapshot.listings, "bounty")}
      nowIso={now.toISOString()}
    />
  );
}
