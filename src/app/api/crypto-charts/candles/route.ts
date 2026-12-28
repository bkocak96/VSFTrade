import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { describeChartAsset, isListedChartAsset } from "@/lib/chart-assets";

const ALLOWED_TIMEFRAMES = new Set(["12h", "1d", "3d", "1w", "2w", "1M"]);
const SYMBOL_REGEX = /^[A-Z0-9.-]{1,20}$/;

/**
 * Normalizes timeframe while strictly preserving case-sensitive "1M" (1 Month).
 * "4H"/"12H"/"1D"/"3D"/"1W" are accepted for UI convenience; "1m" is rejected.
 */
function normalizePoolTimeframe(raw: string | null): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (trimmed === "1M") return "1M";
  if (trimmed === "1m") return null; // never downgrade 1M or allow 1m
  const lower = trimmed.toLowerCase();
  return ALLOWED_TIMEFRAMES.has(lower) ? lower : null;
}

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const rawSymbol = searchParams.get("symbol");
    const rawTimeframe = searchParams.get("timeframe");

    if (!rawSymbol || !rawSymbol.trim()) {
      return NextResponse.json(
        { error: "Missing required query parameter: symbol" },
        { status: 400 }
      );
    }

    const symbol = rawSymbol.trim().toUpperCase();
    if (!SYMBOL_REGEX.test(symbol)) {
      return NextResponse.json(
        { error: `Invalid symbol format: "${rawSymbol}"` },
        { status: 400 }
      );
    }

    const timeframe = normalizePoolTimeframe(rawTimeframe || "1d");
    if (!timeframe) {
      return NextResponse.json(
        {
          error: `Unsupported timeframe "${rawTimeframe}". Allowed: 12h, 1d, 3d, 1w, 2w, 1M (case-sensitive 1M)`,
        },
        { status: 400 }
      );
    }

    // Optional UNIX-second range filters (zero external API calls — DB only)
    const fromParam = searchParams.get("from");
    const toParam = searchParams.get("to");
    const openTimeFilter: { gte?: Date; lte?: Date } = {};

    if (fromParam !== null && fromParam.trim() !== "") {
      const fromSec = Number(fromParam);
      if (!Number.isFinite(fromSec) || fromSec < 0) {
        return NextResponse.json(
          { error: `Invalid "from" UNIX timestamp: "${fromParam}"` },
          { status: 400 }
        );
      }
      openTimeFilter.gte = new Date(fromSec * 1000);
    }

    if (toParam !== null && toParam.trim() !== "") {
      const toSec = Number(toParam);
      if (!Number.isFinite(toSec) || toSec < 0) {
        return NextResponse.json(
          { error: `Invalid "to" UNIX timestamp: "${toParam}"` },
          { status: 400 }
        );
      }
      openTimeFilter.lte = new Date(toSec * 1000);
    }

    const timeFilter =
      Object.keys(openTimeFilter).length > 0 ? { openTime: openTimeFilter } : {};

    // US-168: ETHBTC, Binance kaynaklı iki bacağından türetilir
    const legs = symbol === "ETHBTC" ? ["ETHUSDT", "BTCUSDT"] : [symbol];
    const syncRecords = await prisma.marketDataSync.findMany({
      where: { symbol: { in: legs }, timeframe: "1d" },
    });
    if (
      !legs.every((leg) => isListedChartAsset(describeChartAsset(leg, syncRecords)))
    ) {
      return NextResponse.json(
        { error: `Symbol not available: "${symbol}"` },
        { status: 404 }
      );
    }

    if (symbol === "ETHBTC") {
      const [ethRows, btcRows] = await Promise.all([
        prisma.marketCandle.findMany({
          where: { symbol: "ETHUSDT", timeframe, ...timeFilter },
          orderBy: { openTime: "asc" },
          select: {
            openTime: true,
            open: true,
            high: true,
            low: true,
            close: true,
            volume: true,
            isClosed: true,
          },
        }),
        prisma.marketCandle.findMany({
          where: { symbol: "BTCUSDT", timeframe, ...timeFilter },
          orderBy: { openTime: "asc" },
          select: {
            openTime: true,
            open: true,
            high: true,
            low: true,
            close: true,
            isClosed: true,
          },
        }),
      ]);

      const btcByTs = new Map<number, (typeof btcRows)[number]>();
      for (const b of btcRows) {
        btcByTs.set(b.openTime.getTime(), b);
      }

      const candles: Array<{
        time: number;
        open: number;
        high: number;
        low: number;
        close: number;
        volume: number;
        isClosed: boolean;
      }> = [];
      let firstCandleTime: string | null = null;
      let lastCandleTime: string | null = null;

      for (const e of ethRows) {
        const tsMs = e.openTime.getTime();
        const b = btcByTs.get(tsMs);
        if (!b || b.open <= 0 || b.high <= 0 || b.low <= 0 || b.close <= 0) {
          continue;
        }
        const open = +(e.open / b.open).toFixed(6);
        const close = +(e.close / b.close).toFixed(6);
        const rHigh = e.high / b.high;
        const rLow = e.low / b.low;
        const high = +Math.max(open, close, rHigh, rLow).toFixed(6);
        const low = +Math.min(open, close, rHigh, rLow).toFixed(6);

        if (!firstCandleTime) firstCandleTime = e.openTime.toISOString();
        lastCandleTime = e.openTime.toISOString();

        candles.push({
          time: Math.floor(tsMs / 1000),
          open,
          high,
          low,
          close,
          volume: e.volume,
          isClosed: Boolean(e.isClosed && b.isClosed),
        });
      }

      return NextResponse.json({
        symbol: "ETHBTC",
        baseAsset: "ETH",
        timeframe,
        totalCandles: candles.length,
        firstCandleTime,
        lastCandleTime,
        candles,
      });
    }

    const where = {
      symbol,
      timeframe,
      ...timeFilter,
    };

    const rows = await prisma.marketCandle.findMany({
      where,
      orderBy: { openTime: "asc" },
      select: {
        openTime: true,
        open: true,
        high: true,
        low: true,
        close: true,
        volume: true,
        isClosed: true,
      },
    });

    const baseAsset = symbol.endsWith("USDT") ? symbol.slice(0, -4) : symbol;
    const firstCandleTime =
      rows.length > 0 ? rows[0].openTime.toISOString() : null;
    const lastCandleTime =
      rows.length > 0 ? rows[rows.length - 1].openTime.toISOString() : null;

    const candles = rows.map((r) => ({
      time: Math.floor(r.openTime.getTime() / 1000),
      open: r.open,
      high: r.high,
      low: r.low,
      close: r.close,
      volume: r.volume,
      isClosed: r.isClosed,
    }));

    return NextResponse.json({
      symbol,
      baseAsset,
      timeframe,
      totalCandles: candles.length,
      firstCandleTime,
      lastCandleTime,
      candles,
    });
  } catch (error) {
    console.error("GET /api/crypto-charts/candles error:", error);
    return NextResponse.json(
      { error: "Failed to load crypto candles from database" },
      { status: 500 }
    );
  }
}
