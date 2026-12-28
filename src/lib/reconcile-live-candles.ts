import type { PrismaClient } from "@prisma/client";

const HTF_TIMEFRAMES = ["3d", "1w", "2w", "1M"] as const;
const DAY_MS = 86400 * 1000;
const TWO_WEEKS_MS = 14 * DAY_MS;
const MONDAY_EPOCH_MS = Date.UTC(1970, 0, 5, 0, 0, 0); // UTC Monday 1970-01-05
const SOURCE = "BINANCE_SPOT";

export interface ReconcileResult {
  symbol: string;
  canonicalPrice: number | null;
  referenceTime: string | null;
  reconciledTimeframes: string[];
}

export interface Sync2wResult {
  timeframe: "2w";
  fetched: number;
  inserted: number;
  totalCandles: number;
  lastCandleTime: string | null;
}

/**
 * Aggregates existing `1w` candles into `2w` (14-day UTC Monday-aligned) candles
 * and persists them into PostgreSQL (`MarketCandle` & `MarketDataSync`).
 *
 * When `onlyTail` is true, only rebuilds the latest 2w bucket(s) from the most recent
 * 1w candles (fast path for Refresh Price). When false, rebuilds the full history.
 */
export async function sync2wCandlesFrom1w(
  prisma: PrismaClient,
  rawSymbol: string,
  baseAsset: string,
  options: { onlyTail?: boolean; source?: string; category?: string } = {}
): Promise<Sync2wResult> {
  const symbol = rawSymbol.trim().toUpperCase();
  const onlyTail = Boolean(options.onlyTail);
  const source = options.source ?? SOURCE;
  const category = options.category ?? "CRYPTO";

  const existing2w = onlyTail
    ? await prisma.marketCandle.aggregate({
        where: { symbol, timeframe: "2w" },
        _count: { _all: true },
        _max: { openTime: true },
      })
    : null;

  const useTail =
    Boolean(onlyTail && existing2w && existing2w._count._all > 0 && existing2w._max.openTime);

  const weeklyRows = await prisma.marketCandle.findMany({
    where: {
      symbol,
      timeframe: "1w",
      ...(useTail && existing2w?._max.openTime
        ? {
            openTime: {
              gte: new Date(existing2w._max.openTime.getTime() - TWO_WEEKS_MS),
            },
          }
        : {}),
    },
    orderBy: { openTime: "asc" },
    select: {
      openTime: true,
      closeTime: true,
      open: true,
      high: true,
      low: true,
      close: true,
      volume: true,
      quoteVolume: true,
      tradesCount: true,
      isClosed: true,
    },
  });

  if (weeklyRows.length === 0) {
    return {
      timeframe: "2w",
      fetched: 0,
      inserted: 0,
      totalCandles: 0,
      lastCandleTime: null,
    };
  }

  const nowMs = Date.now();
  const buckets = new Map<
    number,
    {
      symbol: string;
      timeframe: string;
      openTime: Date;
      closeTime: Date;
      open: number;
      high: number;
      low: number;
      close: number;
      volume: number;
      quoteVolume: number | null;
      tradesCount: number | null;
      isClosed: boolean;
    }
  >();

  for (const w of weeklyRows) {
    const openMs = w.openTime.getTime();
    const bucketStartMs =
      Math.floor((openMs - MONDAY_EPOCH_MS) / TWO_WEEKS_MS) * TWO_WEEKS_MS +
      MONDAY_EPOCH_MS;
    const bucketCloseMs = bucketStartMs + TWO_WEEKS_MS - 1;
    const existing = buckets.get(bucketStartMs);

    if (!existing) {
      buckets.set(bucketStartMs, {
        symbol,
        timeframe: "2w",
        openTime: new Date(bucketStartMs),
        closeTime: new Date(bucketCloseMs),
        open: w.open,
        high: w.high,
        low: w.low,
        close: w.close,
        volume: w.volume,
        quoteVolume: w.quoteVolume,
        tradesCount: w.tradesCount,
        isClosed: w.isClosed && bucketCloseMs < nowMs,
      });
    } else {
      existing.high = Math.max(existing.high, w.high);
      existing.low = Math.min(existing.low, w.low);
      existing.close = w.close;
      existing.volume += w.volume;
      if (existing.quoteVolume !== null || w.quoteVolume !== null) {
        existing.quoteVolume = (existing.quoteVolume ?? 0) + (w.quoteVolume ?? 0);
      }
      if (existing.tradesCount !== null || w.tradesCount !== null) {
        existing.tradesCount = (existing.tradesCount ?? 0) + (w.tradesCount ?? 0);
      }
      existing.isClosed = existing.isClosed && w.isClosed && bucketCloseMs < nowMs;
    }
  }

  const aggregated = Array.from(buckets.values()).sort(
    (a, b) => a.openTime.getTime() - b.openTime.getTime()
  );

  let insertedCount = 0;
  const CHUNK = 4000;
  for (let i = 0; i < aggregated.length; i += CHUNK) {
    const res = await prisma.marketCandle.createMany({
      data: aggregated.slice(i, i + CHUNK),
      skipDuplicates: true,
    });
    insertedCount += res.count;
  }

  // Upsert the latest 2 bars so live unclosed + recently closed 2w candles stay fresh
  const tail = aggregated.slice(-2);
  for (const c of tail) {
    await prisma.marketCandle.upsert({
      where: {
        symbol_timeframe_openTime: {
          symbol: c.symbol,
          timeframe: c.timeframe,
          openTime: c.openTime,
        },
      },
      update: {
        closeTime: c.closeTime,
        open: c.open,
        high: c.high,
        low: c.low,
        close: c.close,
        volume: c.volume,
        quoteVolume: c.quoteVolume,
        tradesCount: c.tradesCount,
        isClosed: c.isClosed,
      },
      create: c,
    });
  }

  const finalStats = await prisma.marketCandle.aggregate({
    where: { symbol, timeframe: "2w" },
    _count: { _all: true },
    _min: { openTime: true },
    _max: { openTime: true },
  });

  const totalCandles = finalStats._count._all || 0;
  const firstCandleTime = finalStats._min.openTime || null;
  const lastCandleTime = finalStats._max.openTime || null;

  await prisma.marketDataSync.upsert({
    where: {
      symbol_timeframe_source: {
        symbol,
        timeframe: "2w",
        source,
      },
    },
    update: {
      baseAsset,
      status: "SYNCED",
      errorMessage: null,
      firstCandleTime,
      lastCandleTime,
      totalCandles,
      lastSyncedAt: new Date(),
    },
    create: {
      symbol,
      baseAsset,
      source,
      category,
      timeframe: "2w",
      status: "SYNCED",
      errorMessage: null,
      firstCandleTime,
      lastCandleTime,
      totalCandles,
      lastSyncedAt: new Date(),
    },
  });

  return {
    timeframe: "2w",
    fetched: aggregated.length,
    inserted: insertedCount,
    totalCandles,
    lastCandleTime: lastCandleTime ? lastCandleTime.toISOString() : null,
  };
}

/**
 * Reconciles the latest live candle of higher timeframes (3d, 1w, 2w, 1M)
 * against the latest 1d candle (Single Source of Truth) directly in PostgreSQL.
 *
 * Guarantees:
 * - Identical live `close` across 1d / 3d / 1w / 2w / 1M (0 diff)
 * - `high >= max(latestHtf.high, max(covering 1d highs), canonicalClose)`
 * - `low  <= min(latestHtf.low,  min(covering 1d lows),  canonicalClose)`
 */
export async function reconcileLiveCandlesForSymbol(
  prisma: PrismaClient,
  rawSymbol: string
): Promise<ReconcileResult> {
  const symbol = rawSymbol.trim().toUpperCase();

  const latest1d = await prisma.marketCandle.findFirst({
    where: { symbol, timeframe: "1d" },
    orderBy: { openTime: "desc" },
    select: {
      openTime: true,
      high: true,
      low: true,
      close: true,
    },
  });

  if (!latest1d) {
    return {
      symbol,
      canonicalPrice: null,
      referenceTime: null,
      reconciledTimeframes: [],
    };
  }

  const canonicalClose = latest1d.close;
  const reconciledTimeframes: string[] = [];

  for (const tf of HTF_TIMEFRAMES) {
    const latestHtf = await prisma.marketCandle.findFirst({
      where: { symbol, timeframe: tf },
      orderBy: { openTime: "desc" },
      select: {
        id: true,
        openTime: true,
        high: true,
        low: true,
        close: true,
      },
    });

    if (!latestHtf) continue;
    if (latestHtf.openTime.getTime() > latest1d.openTime.getTime()) continue;
    // US-157: yeni dönem açıldıysa kapanmış mum yeni günün kapanışıyla ezilmez
    const opened = latestHtf.openTime;
    const periodEnd =
      tf === "1M"
        ? Date.UTC(opened.getUTCFullYear(), opened.getUTCMonth() + 1, 1)
        : opened.getTime() + (tf === "3d" ? 3 : tf === "1w" ? 7 : 14) * DAY_MS;
    if (latest1d.openTime.getTime() >= periodEnd) continue;

    // Indexed aggregate over all 1d bars belonging to this active HTF candle period
    const agg = await prisma.marketCandle.aggregate({
      where: {
        symbol,
        timeframe: "1d",
        openTime: {
          gte: latestHtf.openTime,
          lte: latest1d.openTime,
        },
      },
      _max: { high: true },
      _min: { low: true },
    });

    const maxCoveringHigh =
      typeof agg._max.high === "number" ? agg._max.high : latest1d.high;
    const minCoveringLow =
      typeof agg._min.low === "number" ? agg._min.low : latest1d.low;

    const nextHigh = Math.max(latestHtf.high, maxCoveringHigh, canonicalClose);
    const nextLow = Math.min(latestHtf.low, minCoveringLow, canonicalClose);
    const nextClose = canonicalClose;

    if (
      latestHtf.close !== nextClose ||
      latestHtf.high !== nextHigh ||
      latestHtf.low !== nextLow
    ) {
      await prisma.marketCandle.update({
        where: { id: latestHtf.id },
        data: {
          high: nextHigh,
          low: nextLow,
          close: nextClose,
        },
      });
    }

    reconciledTimeframes.push(tf);
  }

  return {
    symbol,
    canonicalPrice: canonicalClose,
    referenceTime: latest1d.openTime.toISOString(),
    reconciledTimeframes,
  };
}
