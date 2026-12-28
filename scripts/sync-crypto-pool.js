#!/usr/bin/env node
/**
 * VSFTrade — Central Crypto Candle Pool Sync CLI (RM-01 Faz 1)
 *
 * Syncs native Binance Free Spot OHLCV candles into local PostgreSQL (MarketCandle + MarketDataSync).
 * Zero API keys required. No background 15m cron is started by this script.
 *
 * Usage:
 *   node scripts/sync-crypto-pool.js [--mode pilot|portfolio] [--symbols BTCUSDT,ETHUSDT] [--tfs 4h,12h,1d,3d,1w,1M]
 */

const {
  syncMarketCandles,
  createPrismaClient,
  normalizeTimeframe,
  fetchBinanceUsdtTradingMap,
  withRetry,
  DEFAULT_GENESIS_MS,
} = require("./sync-market-candles");
const { isBinanceCollisionSymbol } = require("./lib/collision-tickers");

const PILOT_SYMBOLS = ["BTCUSDT", "ETHUSDT"];
const DEFAULT_TIMEFRAMES = ["4h", "12h", "1d", "3d", "1w", "1M"];
const HTF_RECONCILE_TIMEFRAMES = ["12h", "1d", "3d", "1w", "1M"];
const ALLOWED_POOL_TIMEFRAMES = new Set(["4h", "12h", "1d", "3d", "1w", "1M"]);
const SOURCE = "BINANCE_SPOT";

/**
 * Reconciles higher-timeframe live candles (12h, 1d, 3d, 1w, 1M) against
 * the latest 4h candle (Single Source of Truth) directly in PostgreSQL.
 */
async function reconcileLiveCandlesForSymbol(prisma, symbol) {
  const latest4h = await withRetry(prisma, () =>
    prisma.marketCandle.findFirst({
      where: { symbol, timeframe: "4h" },
      orderBy: { openTime: "desc" },
      select: { openTime: true, high: true, low: true, close: true },
    })
  );

  if (!latest4h) return { canonicalPrice: null, reconciledTimeframes: [] };

  const canonicalClose = latest4h.close;
  const reconciledTimeframes = [];

  for (const tf of HTF_RECONCILE_TIMEFRAMES) {
    const latestHtf = await withRetry(prisma, () =>
      prisma.marketCandle.findFirst({
        where: { symbol, timeframe: tf },
        orderBy: { openTime: "desc" },
        select: { id: true, openTime: true, high: true, low: true, close: true },
      })
    );

    if (!latestHtf) continue;
    if (latestHtf.openTime.getTime() > latest4h.openTime.getTime()) continue;

    const agg = await withRetry(prisma, () =>
      prisma.marketCandle.aggregate({
        where: {
          symbol,
          timeframe: "4h",
          openTime: {
            gte: latestHtf.openTime,
            lte: latest4h.openTime,
          },
        },
        _max: { high: true },
        _min: { low: true },
      })
    );

    const maxCoveringHigh =
      typeof agg._max?.high === "number" ? agg._max.high : latest4h.high;
    const minCoveringLow =
      typeof agg._min?.low === "number" ? agg._min.low : latest4h.low;

    const nextHigh = Math.max(latestHtf.high, maxCoveringHigh, canonicalClose);
    const nextLow = Math.min(latestHtf.low, minCoveringLow, canonicalClose);
    const nextClose = canonicalClose;

    if (
      latestHtf.close !== nextClose ||
      latestHtf.high !== nextHigh ||
      latestHtf.low !== nextLow
    ) {
      await withRetry(prisma, () =>
        prisma.marketCandle.update({
          where: { id: latestHtf.id },
          data: { high: nextHigh, low: nextLow, close: nextClose },
        })
      );
    }
    reconciledTimeframes.push(tf);
  }

  return { canonicalPrice: canonicalClose, reconciledTimeframes };
}

function parseCliArgs(argv) {
  const args = {};
  for (let i = 0; i < argv.length; i++) {
    const token = argv[i];
    if (token.startsWith("--")) {
      const key = token.slice(2);
      const next = argv[i + 1];
      if (next && !next.startsWith("--")) {
        args[key] = next;
        i++;
      } else {
        args[key] = true;
      }
    }
  }
  return args;
}

function normalizeSymbolInput(raw) {
  const cleaned = String(raw || "")
    .toUpperCase()
    .trim()
    .replace(/[^A-Z0-9]/g, "");
  if (!cleaned) return null;
  if (cleaned.endsWith("USDT") && cleaned.length > 4) {
    return {
      symbol: cleaned,
      baseAsset: cleaned.slice(0, -4),
    };
  }
  return {
    symbol: `${cleaned}USDT`,
    baseAsset: cleaned,
  };
}

async function resolveTargetCandidates({ mode, symbolsArg, prisma }) {
  if (symbolsArg) {
    const seen = new Set();
    const list = [];
    for (const part of String(symbolsArg).split(",")) {
      const norm = normalizeSymbolInput(part);
      if (norm && !seen.has(norm.symbol)) {
        seen.add(norm.symbol);
        list.push(norm);
      }
    }
    return list;
  }

  if (mode === "portfolio") {
    const holdings = await withRetry(prisma, () =>
      prisma.portfolioHolding.findMany({
        where: {
          category: "CRYPTO",
          quantity: { gt: 0 },
        },
        select: { ticker: true },
        orderBy: { ticker: "asc" },
      })
    );

    const seen = new Set();
    const list = [];
    for (const h of holdings) {
      const norm = normalizeSymbolInput(h.ticker);
      if (norm && !seen.has(norm.symbol) && !isBinanceCollisionSymbol(norm.symbol)) {
        seen.add(norm.symbol);
        list.push(norm);
      }
    }
    return list;
  }

  // Default: pilot mode (BTCUSDT & ETHUSDT)
  return PILOT_SYMBOLS.map((s) => normalizeSymbolInput(s)).filter(Boolean);
}

async function markUnsupportedOnBinance(prisma, { symbol, baseAsset }) {
  const msg = `Pair ${symbol} is not listed or not TRADING on Binance Spot (USDT quote).`;
  await withRetry(prisma, () =>
    prisma.marketDataSync.upsert({
      where: {
        symbol_timeframe_source: {
          symbol,
          timeframe: "ALL",
          source: SOURCE,
        },
      },
      update: {
        baseAsset,
        category: "CRYPTO",
        status: "UNSUPPORTED_ON_BINANCE",
        errorMessage: msg,
        totalCandles: 0,
        lastSyncedAt: new Date(),
      },
      create: {
        symbol,
        baseAsset,
        source: SOURCE,
        category: "CRYPTO",
        timeframe: "ALL",
        status: "UNSUPPORTED_ON_BINANCE",
        errorMessage: msg,
        totalCandles: 0,
        lastSyncedAt: new Date(),
      },
    })
  );
  console.warn(`⚠️  [${symbol}] UNSUPPORTED_ON_BINANCE — skipped (${msg})`);
}

async function markSyncError(prisma, { symbol, baseAsset, timeframe, err }) {
  const msg = String(err && err.message ? err.message : err).slice(0, 1000);
  await withRetry(prisma, () =>
    prisma.marketDataSync.upsert({
      where: {
        symbol_timeframe_source: {
          symbol,
          timeframe,
          source: SOURCE,
        },
      },
      update: {
        baseAsset,
        category: "CRYPTO",
        status: "ERROR",
        errorMessage: msg,
        lastSyncedAt: new Date(),
      },
      create: {
        symbol,
        baseAsset,
        source: SOURCE,
        category: "CRYPTO",
        timeframe,
        status: "ERROR",
        errorMessage: msg,
        totalCandles: 0,
        lastSyncedAt: new Date(),
      },
    })
  );
  console.error(`❌ [${symbol} ${timeframe}] ERROR — isolated and continuing: ${msg}`);
}

async function syncCryptoPool({
  mode = "pilot",
  symbolsArg = null,
  tfsArg = null,
  throttleMs = 150,
} = {}) {
  const normalizedMode = String(mode || "pilot").toLowerCase().trim();
  if (normalizedMode !== "pilot" && normalizedMode !== "portfolio") {
    throw new Error(`Invalid --mode "${mode}". Allowed: pilot, portfolio`);
  }

  const timeframes = tfsArg
    ? String(tfsArg)
        .split(",")
        .map((t) => normalizeTimeframe(t))
        .filter(Boolean)
    : [...DEFAULT_TIMEFRAMES];

  for (const tf of timeframes) {
    if (!ALLOWED_POOL_TIMEFRAMES.has(tf)) {
      throw new Error(
        `Invalid timeframe "${tf}". Allowed pool timeframes: ${Array.from(
          ALLOWED_POOL_TIMEFRAMES
        ).join(", ")}`
      );
    }
  }

  const prisma = createPrismaClient();
  const startedAt = Date.now();
  const summary = {
    mode: normalizedMode,
    timeframes,
    synced: [],
    unsupported: [],
    errors: [],
  };

  try {
    console.log(
      `\n🌐 VSFTrade Crypto Pool Sync | mode=${normalizedMode} | timeframes=[${timeframes.join(", ")}]`
    );
    console.log("📡 Fetching Binance Spot /api/v3/exchangeInfo (USDT TRADING pairs)...");
    const usdtTradingMap = await fetchBinanceUsdtTradingMap();
    console.log(`✅ Loaded ${usdtTradingMap.size} active USDT TRADING pairs from Binance Spot.`);

    const candidates = await resolveTargetCandidates({
      mode: normalizedMode,
      symbolsArg,
      prisma,
    });

    if (candidates.length === 0) {
      console.log("ℹ️  No target crypto symbols found to sync.");
      return summary;
    }

    console.log(
      `🎯 Target symbols (${candidates.length}): ${candidates.map((c) => c.symbol).join(", ")}\n`
    );

    for (const candidate of candidates) {
      const exchangeInfo = usdtTradingMap.get(candidate.symbol);
      if (!exchangeInfo) {
        await markUnsupportedOnBinance(prisma, candidate);
        summary.unsupported.push(candidate.symbol);
        continue;
      }

      const baseAsset = exchangeInfo.baseAsset || candidate.baseAsset;

      for (const tf of timeframes) {
        try {
          const result = await syncMarketCandles({
            symbol: exchangeInfo.symbol,
            baseAsset,
            timeframe: tf,
            source: SOURCE,
            category: "CRYPTO",
            startMs: DEFAULT_GENESIS_MS,
            throttleMs,
            prismaClient: prisma,
          });
          summary.synced.push({
            symbol: result.symbol,
            timeframe: result.timeframe,
            mode: result.mode,
            insertedCount: result.insertedCount,
            totalCandles: result.totalCandles,
            firstCandleTime: result.firstCandleTime,
            lastCandleTime: result.lastCandleTime,
          });
        } catch (err) {
          await markSyncError(prisma, {
            symbol: exchangeInfo.symbol,
            baseAsset,
            timeframe: tf,
            err,
          });
          summary.errors.push({
            symbol: exchangeInfo.symbol,
            timeframe: tf,
            error: String(err && err.message ? err.message : err),
          });
        }
      }

      // Cross-timeframe live candle reconciliation after all TFs for this symbol finish
      try {
        const rec = await reconcileLiveCandlesForSymbol(prisma, exchangeInfo.symbol);
        if (rec.canonicalPrice !== null) {
          console.log(
            `🎯 [${exchangeInfo.symbol}] Reconciled live close=${rec.canonicalPrice} across [${rec.reconciledTimeframes.join(", ")}]`
          );
        }
      } catch (recErr) {
        console.warn(
          `⚠️  [${exchangeInfo.symbol}] Reconciliation warning: ${String(
            recErr && recErr.message ? recErr.message : recErr
          )}`
        );
      }
    }

    const elapsedSec = ((Date.now() - startedAt) / 1000).toFixed(2);
    console.log(
      `\n🏁 Crypto Pool Sync finished in ${elapsedSec}s | syncedSeries=${summary.synced.length} | unsupported=${summary.unsupported.length} | errors=${summary.errors.length}`
    );
    return summary;
  } finally {
    await prisma.$disconnect().catch(() => {});
  }
}

if (require.main === module) {
  const args = parseCliArgs(process.argv.slice(2));
  syncCryptoPool({
    mode: args.mode || "pilot",
    symbolsArg: args.symbols || null,
    tfsArg: args.tfs || null,
    throttleMs: args.throttle ? Number(args.throttle) : 150,
  })
    .then((summary) => {
      if (summary.errors.length > 0 && summary.synced.length === 0) {
        process.exit(1);
      }
      process.exit(0);
    })
    .catch((err) => {
      console.error("❌ sync-crypto-pool fatal error:", err);
      process.exit(1);
    });
}

module.exports = {
  syncCryptoPool,
  PILOT_SYMBOLS,
  DEFAULT_TIMEFRAMES,
  ALLOWED_POOL_TIMEFRAMES,
};
