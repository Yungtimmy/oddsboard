import { authorizeCron } from "@/lib/cron-auth";
import { loadSnapshot, persistSnapshot } from "@/lib/store";
import { refreshIntervalHours, shouldRefresh } from "@/lib/refresh";
import { runProductionRefresh } from "@/lib/refresh-batch";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

export async function GET(request: Request) {
  if (!authorizeCron(request)) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }

  const apiKey = process.env.FIRECRAWL_API_KEY;
  if (!apiKey) {
    return Response.json(
      { error: "FIRECRAWL_API_KEY is not set", keptPrevious: true },
      { status: 503 },
    );
  }

  const previous = await loadSnapshot();
  const now = new Date();
  if (!shouldRefresh(previous, now, refreshIntervalHours())) {
    return Response.json({
      skipped: true,
      reason: "Refresh interval has not elapsed",
      lastCheckedAt: previous.lastCheckedAt,
    });
  }

  try {
    const result = await runProductionRefresh({ previous, apiKey, now });
    if (result.keptPrevious) {
      return Response.json(
        {
          error: "Refresh failed",
          keptPrevious: true,
          failed: result.failed,
          creditsUsed: result.creditsUsed,
        },
        { status: 502 },
      );
    }

    const stored = await persistSnapshot(result.snapshot, { writeLocal: false });
    if (stored === "none") {
      return Response.json(
        {
          error: "Refresh succeeded but no persistent store is configured. Set BLOB_READ_WRITE_TOKEN.",
          keptPrevious: true,
          scraped: result.scraped,
        },
        { status: 503 },
      );
    }

    return Response.json({
      ok: true,
      stored,
      scraped: result.scraped,
      failed: result.failed,
      skipped: result.skipped,
      creditsUsed: result.creditsUsed,
      listings: result.snapshot.listings.length,
      lastCheckedAt: result.snapshot.lastCheckedAt,
    });
  } catch (error) {
    return Response.json(
      {
        error: error instanceof Error ? error.message : "Refresh failed",
        keptPrevious: true,
      },
      { status: 502 },
    );
  }
}
