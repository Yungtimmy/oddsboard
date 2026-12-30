import { ListingBoard } from "@/components/ListingBoard";
import { byCategory, loadBoard } from "@/lib/board";

export const dynamic = "force-dynamic";

export const metadata = { title: "Hackathons" };

export default async function HackathonsPage() {
  const now = new Date();
  const snapshot = await loadBoard(now);
  return (
    <ListingBoard
      kind="hackathon"
      listings={byCategory(snapshot.listings, "hackathon")}
      nowIso={now.toISOString()}
    />
  );
}
