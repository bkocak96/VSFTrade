import { NextRequest, NextResponse } from "next/server";
import {
  getLatestFaSafetyScoresMapFromDb,
  loadFaScoreCache,
  saveFaScoreCache,
  upsertFaSafetyScoresToDb,
} from "@/lib/fa-score-history";

function getLocalTodayDateString(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export async function GET(request: NextRequest) {
  try {
    const tickerFilter = request.nextUrl.searchParams
      .get("ticker")
      ?.toUpperCase()
      .trim();

    const { latestByTicker, uniqueAssetCount, allHistory } =
      await getLatestFaSafetyScoresMapFromDb();

    const filteredHistory = tickerFilter
      ? allHistory.filter((r) => r.ticker.toUpperCase() === tickerFilter)
      : allHistory;

    const latestArray = Array.from(latestByTicker.entries()).map(
      ([key, val]) => ({
        lookupKey: key,
        ticker: val.ticker,
        category: val.category,
        reportDate: val.reportDate,
        score: val.score,
        previousScore: val.previousScore ?? null,
        previousDate: val.previousDate ?? null,
        updatedAt: val.updatedAt,
      })
    );

    return NextResponse.json({
      totalRecords: allHistory.length,
      uniqueAssetsCount: uniqueAssetCount,
      latest: tickerFilter
        ? latestByTicker.get(tickerFilter) || null
        : latestArray,
      history: filteredHistory,
    });
  } catch (error) {
    console.error("GET /api/fa-scores error:", error);
    return NextResponse.json(
      { error: "Failed to read FA safety scores from database" },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json().catch(() => ({}));
    const rawEntries = Array.isArray(body?.entries)
      ? body.entries
      : body?.ticker
      ? [body]
      : [];

    if (rawEntries.length === 0) {
      return NextResponse.json(
        { error: "Missing { ticker, score } payload" },
        { status: 400 }
      );
    }

    const todayDate = getLocalTodayDateString();
    const normalizedEntries = rawEntries.map((entry: any) => {
      const rawDate = String(entry?.reportDate || entry?.date || "").trim();
      const reportDate = /^\d{4}-\d{2}-\d{2}$/.test(rawDate)
        ? rawDate
        : todayDate;
      return {
        ticker: String(entry?.ticker || "")
          .toUpperCase()
          .trim(),
        category: String(entry?.category || "Stocks").trim() || "Stocks",
        reportDate,
        score: Number(entry?.score),
      };
    });

    const updatedCount = await upsertFaSafetyScoresToDb(normalizedEntries);

    // Sync any matching PDF cache entries for the updated ticker+reportDate
    try {
      const cache = loadFaScoreCache();
      let cacheModified = false;
      for (const item of normalizedEntries) {
        if (!item.ticker || !Number.isFinite(item.score)) continue;
        const clampedScore = Math.max(0, Math.min(100, Math.round(item.score)));
        for (const relPath of Object.keys(cache)) {
          const baseName = relPath.split("/").pop() || "";
          if (
            baseName.toUpperCase().startsWith(`${item.ticker}_`) &&
            baseName.includes(`_${item.reportDate}.pdf`)
          ) {
            cache[relPath].score = clampedScore;
            cacheModified = true;
          }
        }
      }
      if (cacheModified) {
        saveFaScoreCache(cache);
      }
    } catch {
      // Ignore cache sync errors
    }

    const { latestByTicker, uniqueAssetCount, allHistory } =
      await getLatestFaSafetyScoresMapFromDb();

    return NextResponse.json({
      success: true,
      updatedCount,
      totalRecords: allHistory.length,
      uniqueAssetsCount: uniqueAssetCount,
      latestCount: latestByTicker.size,
    });
  } catch (error) {
    console.error("POST /api/fa-scores error:", error);
    return NextResponse.json(
      { error: "Failed to upsert FA safety score" },
      { status: 500 }
    );
  }
}
