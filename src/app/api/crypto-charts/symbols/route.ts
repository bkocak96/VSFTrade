import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import {
  describeChartAsset,
  HIDDEN_CHART_SYMBOLS,
  isListedChartAsset,
} from "@/lib/chart-assets";

const POOL_TIMEFRAMES = ["12h", "1d", "3d", "1w", "2w", "1M"] as const;
const TF_ORDER = new Map<string, number>(
  POOL_TIMEFRAMES.map((tf, idx) => [tf, idx])
);

export async function GET() {
  try {
    // Strictly DB-only read: zero external API calls.
    // Every product with 1d candles is listed (crypto, stocks, BIST, commodities, FX).
    const allRows = await prisma.marketCandle.groupBy({
      by: ["symbol", "timeframe"],
      where: { timeframe: { in: [...POOL_TIMEFRAMES] } },
      _count: { _all: true },
      _max: { openTime: true },
    });
    const listed = new Set(
      allRows
        .filter((r) => r.timeframe === "1d" && !HIDDEN_CHART_SYMBOLS.has(r.symbol))
        .map((r) => r.symbol)
    );
    const grouped = allRows.filter((r) => listed.has(r.symbol));

    if (grouped.length === 0) {
      return NextResponse.json({ symbols: [] });
    }

    const syncRecords = await prisma.marketDataSync.findMany({
      where: { symbol: { in: Array.from(listed) }, timeframe: "1d" },
    });

    const symbolMap = new Map<
      string,
      {
        symbol: string;
        baseAsset: string;
        quoteAsset: string;
        source: string;
        sourceLabel: string;
        category: string;
        availableTimeframes: string[];
        totalCandles: number;
        lastCandleTime: Date | null;
        lastSyncedAt: Date | null;
      }
    >();

    for (const row of grouped) {
      const count = row._count._all;
      if (count <= 0) continue;

      let entry = symbolMap.get(row.symbol);
      if (!entry) {
        const asset = describeChartAsset(row.symbol, syncRecords);
        if (!isListedChartAsset(asset)) continue;
        entry = {
          symbol: row.symbol,
          baseAsset: asset.label,
          quoteAsset: asset.currency,
          source: asset.source || "DB",
          sourceLabel: asset.sourceLabel,
          category: asset.category,
          availableTimeframes: [],
          totalCandles: 0,
          lastCandleTime: null,
          lastSyncedAt: asset.lastSyncedAt,
        };
        symbolMap.set(row.symbol, entry);
      }

      if (!entry.availableTimeframes.includes(row.timeframe)) {
        entry.availableTimeframes.push(row.timeframe);
      }
      entry.totalCandles += count;

      const maxOpen = row._max.openTime;
      if (maxOpen && (!entry.lastCandleTime || maxOpen > entry.lastCandleTime)) {
        entry.lastCandleTime = maxOpen;
      }
    }

    const btcItem = symbolMap.get("BTCUSDT");
    const ethItem = symbolMap.get("ETHUSDT");
    if (btcItem && ethItem && !symbolMap.has("ETHBTC")) {
      const commonTfs = ethItem.availableTimeframes.filter((tf) =>
        btcItem.availableTimeframes.includes(tf)
      );
      if (commonTfs.length > 0) {
        const latestCommonCandle =
          ethItem.lastCandleTime && btcItem.lastCandleTime
            ? ethItem.lastCandleTime < btcItem.lastCandleTime
              ? ethItem.lastCandleTime
              : btcItem.lastCandleTime
            : ethItem.lastCandleTime || btcItem.lastCandleTime;
        const latestCommonSync =
          ethItem.lastSyncedAt && btcItem.lastSyncedAt
            ? ethItem.lastSyncedAt > btcItem.lastSyncedAt
              ? ethItem.lastSyncedAt
              : btcItem.lastSyncedAt
            : ethItem.lastSyncedAt || btcItem.lastSyncedAt;

        symbolMap.set("ETHBTC", {
          symbol: "ETHBTC",
          baseAsset: "ETHBTC",
          quoteAsset: "BTC",
          source: "SYNTHETIC_DB",
          sourceLabel: "BINANCE SPOT (ETH/BTC)",
          category: "CRYPTO",
          availableTimeframes: commonTfs,
          totalCandles: ethItem.totalCandles,
          lastCandleTime: latestCommonCandle,
          lastSyncedAt: latestCommonSync,
        });
      }
    }

    const symbols = Array.from(symbolMap.values())
      .map((item) => ({
        symbol: item.symbol,
        baseAsset: item.baseAsset,
        quoteAsset: item.quoteAsset,
        source: item.source,
        sourceLabel: item.sourceLabel,
        category: item.category,
        availableTimeframes: item.availableTimeframes.sort(
          (a, b) => (TF_ORDER.get(a) ?? 99) - (TF_ORDER.get(b) ?? 99)
        ),
        totalCandles: item.totalCandles,
        lastCandleTime: item.lastCandleTime
          ? item.lastCandleTime.toISOString()
          : null,
        lastSyncedAt: item.lastSyncedAt ? item.lastSyncedAt.toISOString() : null,
      }))
      .sort((a, b) => {
        // Put BTCUSDT, ETHUSDT, ETHBTC in fixed order
        const priority = (s: string) =>
          s === "BTCUSDT" ? 0 : s === "ETHUSDT" ? 1 : s === "ETHBTC" ? 2 : 3;
        const diff = priority(a.symbol) - priority(b.symbol);
        return diff !== 0 ? diff : a.baseAsset.localeCompare(b.baseAsset);
      });

    return NextResponse.json({ symbols });
  } catch (error) {
    console.error("GET /api/crypto-charts/symbols error:", error);
    return NextResponse.json(
      { error: "Failed to load available crypto chart symbols from database" },
      { status: 500 }
    );
  }
}
