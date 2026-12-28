import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { syncChartSymbol, type SeriesSyncResult } from "@/lib/portfolio-candle-sync";

const SYMBOL_REGEX = /^[A-Z0-9.-]{1,20}$/;

async function latestDailyClose(symbol: string): Promise<number | null> {
  const row = await prisma.marketCandle.findFirst({
    where: { symbol, timeframe: "1d" },
    orderBy: { openTime: "desc" },
    select: { close: true },
  });
  return row?.close ?? null;
}

/**
 * Seçili ürünün 1d/3d/1w/2w/1M mumlarını kendi kayıtlı kaynağından günceller.
 * LTF (15m, 1h, 4h, 12h) mumları çekilmez ve yazılmaz.
 */
export async function POST(request: NextRequest) {
  try {
    let body: { symbol?: unknown } | null = null;
    try {
      body = (await request.json()) as { symbol?: unknown };
    } catch {
      return NextResponse.json({ error: "Invalid JSON request body" }, { status: 400 });
    }

    const symbol =
      typeof body?.symbol === "string" ? body.symbol.trim().toUpperCase() : "";
    if (!symbol || !SYMBOL_REGEX.test(symbol)) {
      return NextResponse.json(
        { error: "Missing or invalid symbol parameter (e.g. BTCUSDT)" },
        { status: 400 }
      );
    }

    const targets = symbol === "ETHBTC" ? ["ETHUSDT", "BTCUSDT"] : [symbol];
    const results: SeriesSyncResult[] = [];
    for (const target of targets) {
      const result = await syncChartSymbol(target);
      if (!result) {
        return NextResponse.json(
          {
            error: `${target}: yenilenebilir kaynak kaydı yok. / No refreshable source for this symbol.`,
          },
          { status: 400 }
        );
      }
      if (result.retryAt) {
        // Mesaj iki dillidir (TR / EN)
        return NextResponse.json({ error: result.error }, { status: 429 });
      }
      if (!result.ok) {
        return NextResponse.json(
          { error: `${target}: ${result.error}` },
          { status: 502 }
        );
      }
      results.push(result);
    }

    let canonicalPrice = await latestDailyClose(targets[0]);
    if (symbol === "ETHBTC") {
      const btc = await latestDailyClose("BTCUSDT");
      canonicalPrice =
        canonicalPrice && btc ? +(canonicalPrice / btc).toFixed(6) : null;
    }

    return NextResponse.json({
      ok: true,
      symbol,
      canonicalPrice,
      source: results[0].source,
      syncedAt: new Date().toISOString(),
      results: results[0].timeframes,
      skipped: results[0].skipped,
    });
  } catch (error) {
    console.error("POST /api/crypto-charts/refresh error:", error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Failed to refresh candles" },
      { status: 500 }
    );
  }
}
