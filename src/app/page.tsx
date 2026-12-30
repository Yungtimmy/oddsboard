import { OverviewBoard } from "@/components/OverviewBoard";
import { loadBoard } from "@/lib/board";

export const dynamic = "force-dynamic";

export default async function OverviewPage() {
  const now = new Date();
  const snapshot = await loadBoard(now);
  return <OverviewBoard listings={snapshot.listings} nowIso={now.toISOString()} />;
}
