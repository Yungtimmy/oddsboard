import { AmbassadorBoard } from "@/components/RankBoard";
import { byCategory, loadBoard } from "@/lib/board";

export const dynamic = "force-dynamic";

export const metadata = { title: "Ambassadors" };

export default async function AmbassadorsPage() {
  const now = new Date();
  const snapshot = await loadBoard(now);
  return <AmbassadorBoard listings={byCategory(snapshot.listings, "ambassador")} nowIso={now.toISOString()} />;
}
