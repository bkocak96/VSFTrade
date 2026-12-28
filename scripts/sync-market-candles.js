#!/usr/bin/env node
/**
 * VSFTrade — Incremental (Delta-Sync) Market Candle Cache Script
 *
 * CLI:
 *   node scripts/sync-market-candles.js --symbol ETHUSDT --tf 1d [--source BINANCE_SPOT] [--start 2017-08-17]
 *
 * Module usage:
 *   const { syncMarketCandles, getCandlesFromDb } = require("./sync-market-candles");
 */

const fs = require("fs");
const path = require("path");
const { PrismaClient } = require("@prisma/client");
const { isBinanceCollisionSymbol } = require("./lib/collision-tickers");

const PROJECT_ROOT = path.resolve(__dirname, "..");
const ENV_PATH = path.join(PROJECT_ROOT, ".env");

function loadEnvIfNeeded() {
  if (!process.env.DATABASE_URL && fs.existsSync(ENV_PATH)) {
    const envContent = fs.readFileSync(ENV_PATH, "utf8");
    for (const line of envContent.split(/\r?\n/)) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith("#")) continue;
      const eqIdx = trimmed.indexOf("=");
      if (eqIdx === -1) continue;
      const key = trimmed.slice(0, eqIdx).trim();
      let val = trimmed.slice(eqIdx + 1).trim();
      if (
        (val.startsWith('"') && val.endsWith('"')) ||
        (val.startsWith("'") && val.endsWith("'"))
      ) {
        val = val.slice(1, -1);
      }
      if (!process.env[key]) {
        process.env[key] = val;
      }
    }
  }
}

function getDatasourceUrl() {
  loadEnvIfNeeded();
  const raw = (process.env.DATABASE_URL || "").replace("@localhost:", "@127.0.0.1:");
  if (!raw) return undefined;
  let url = raw;
  if (!url.includes("pgbouncer=true")) {
    const separator = url.includes("?") ? "&" : "?";
    url = `${url}${separator}pgbouncer=true&connection_limit=1`;
  }
  if (!url.includes("pool_timeout=")) {
    url = `${url}&pool_timeout=30&connect_timeout=15`;
  }
  return url;
}

function createPrismaClient() {
  return new PrismaClient({
    datasourceUrl: getDatasourceUrl(),
  });
}

const BINANCE_ENDPOINTS = [
  "https://data-api.binance.vision",
  "https://api.binance.com",
  "https://api1.binance.com",
  "https://api2.binance.com",
  "https://api3.binance.com",
];

// Supported native Binance Spot timeframes (1M is strictly uppercase for monthly)
const TF_MS_MAP = {
  "1M": 30 * 86400 * 1000, // nominal duration; pagination always uses kline closeTime + 1
  "1w": 7 * 86400 * 1000,
  "3d": 3 * 86400 * 1000,
  "1d": 86400 * 1000,
  "12h": 12 * 3600 * 1000,
  "4h": 4 * 3600 * 1000,
  "1h": 3600 * 1000,
  "15m": 15 * 60 * 1000,
  "5m": 5 * 60 * 1000,
};

const DEFAULT_GENESIS_MS = Date.UTC(2017, 7, 17, 0, 0, 0); // 2017-08-17
const DEFAULT_THROTTLE_MS = 150;
let endpointRoundRobin = 0;

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Normalizes timeframe while strictly preserving uppercase "1M" (1 Month)
 * so it is NEVER downgraded to "1m" (1 Minute).
 */
function normalizeTimeframe(rawTf) {
  const trimmed = String(rawTf || "1d").trim();
  if (trimmed === "1M") return "1M";
  const lower = trimmed.toLowerCase();
  if (lower === "1m") {
    // Explicitly reject lowercase 1m to avoid accidental 1-minute syncs
    return "1m";
  }
  return lower;
}

function deriveBaseAsset(symbol, explicitBaseAsset) {
  if (explicitBaseAsset) return String(explicitBaseAsset).toUpperCase().trim();
  const sym = String(symbol || "").toUpperCase().trim();
  if (sym.endsWith("USDT") && sym.length > 4) {
    return sym.slice(0, -4);
  }
  return null;
}

async function withRetry(prisma, fn, retries = 8) {
  let lastErr;
  for (let attempt = 0; attempt < retries; attempt++) {
    try {
      return await fn();
    } catch (err) {
      lastErr = err;
      await prisma.$disconnect().catch(() => {});
      await sleep(Math.min(2500, 600 * (attempt + 1)));
    }
  }
  throw lastErr;
}

async function fetchBinanceServerTime() {
  for (const base of BINANCE_ENDPOINTS) {
    try {
      const res = await fetch(`${base}/api/v3/time`);
      if (res.ok) {
        const data = await res.json();
        if (data && typeof data.serverTime === "number") {
          return data.serverTime;
        }
      }
    } catch {
      // try next endpoint
    }
  }
  return Date.now();
}

/**
 * Fetches Binance Spot /api/v3/exchangeInfo and returns a Map of
 * symbol -> { symbol, baseAsset, quoteAsset, status } for USDT TRADING pairs.
 */
async function fetchBinanceUsdtTradingMap() {
  let lastErr = null;
  for (let attempt = 0; attempt < 5; attempt++) {
    const base = BINANCE_ENDPOINTS[attempt % BINANCE_ENDPOINTS.length];
    try {
      const res = await fetch(`${base}/api/v3/exchangeInfo`);
      if (res.status === 429 || res.status === 418) {
        const retryAfter = Number(res.headers.get("retry-after") || 0);
        const backoffMs = Math.max(
          retryAfter * 1000,
          Math.min(30000, 1000 * Math.pow(2, attempt))
        );
        await sleep(backoffMs);
        continue;
      }
      if (!res.ok) {
        throw new Error(`HTTP ${res.status} from ${base}/api/v3/exchangeInfo`);
      }
      const data = await res.json();
      if (!data || !Array.isArray(data.symbols)) {
        throw new Error(`Invalid exchangeInfo payload from ${base}`);
      }
      const map = new Map();
      for (const s of data.symbols) {
        if (s && s.quoteAsset === "USDT" && s.status === "TRADING") {
          map.set(String(s.symbol).toUpperCase(), {
            symbol: String(s.symbol).toUpperCase(),
            baseAsset: String(s.baseAsset).toUpperCase(),
            quoteAsset: "USDT",
            status: s.status,
          });
        }
      }
      return map;
    } catch (err) {
      lastErr = err;
      await sleep(Math.min(5000, 500 * Math.pow(2, attempt)));
    }
  }
  throw lastErr || new Error("Failed to fetch Binance /api/v3/exchangeInfo");
}

async function fetchKlinesWindow(symbol, interval, startTime, endTime) {
  let lastErr = null;
  for (let attempt = 0; attempt < 6; attempt++) {
    const base =
      BINANCE_ENDPOINTS[(endpointRoundRobin++ + attempt) % BINANCE_ENDPOINTS.length];
    const url = `${base}/api/v3/klines?symbol=${encodeURIComponent(
      symbol
    )}&interval=${encodeURIComponent(interval)}&startTime=${startTime}&endTime=${endTime}&limit=1000`;
    try {
      const res = await fetch(url);
      if (res.status === 429 || res.status === 418) {
        const retryAfter = Number(res.headers.get("retry-after") || 0);
        const backoffMs = Math.max(
          retryAfter * 1000,
          Math.min(30000, 1000 * Math.pow(2, attempt))
        );
        console.warn(
          `⏳ [${symbol} ${interval}] HTTP ${res.status} rate-limit from ${base}. Backing off ${backoffMs}ms (attempt ${attempt + 1}/6)...`
        );
        await sleep(backoffMs);
        continue;
      }
      if (!res.ok) {
        throw new Error(`HTTP ${res.status} from ${base}`);
      }
      const rows = await res.json();
      if (Array.isArray(rows)) return rows;
    } catch (err) {
      lastErr = err;
      await sleep(Math.min(8000, 400 * Math.pow(2, attempt)));
    }
  }
  throw lastErr || new Error(`Failed to fetch klines ${symbol} ${interval}`);
}

function mapRawKline(symbol, timeframe, k, serverTimeMs) {
  const closeTimeMs = k[6] !== undefined ? Number(k[6]) : null;
  const isClosed =
    closeTimeMs !== null && Number.isFinite(closeTimeMs)
      ? closeTimeMs < serverTimeMs
      : true;

  return {
    symbol,
    timeframe,
    openTime: new Date(Number(k[0])),
    closeTime:
      closeTimeMs !== null && Number.isFinite(closeTimeMs)
        ? new Date(closeTimeMs)
        : null,
    open: Number(k[1]),
    high: Number(k[2]),
    low: Number(k[3]),
    close: Number(k[4]),
    volume: Number(k[5]),
    quoteVolume: k[7] !== undefined ? Number(k[7]) : null,
    tradesCount: k[8] !== undefined ? Number(k[8]) : null,
    isClosed,
  };
}

async function syncMarketCandles({
  symbol,
  baseAsset,
  timeframe = "1d",
  source = "BINANCE_SPOT",
  category = "CRYPTO",
  startMs,
  throttleMs = DEFAULT_THROTTLE_MS,
  prismaClient,
  quiet = false,
}) {
  const sym = String(symbol || "ETHUSDT").toUpperCase().trim();
  const tf = normalizeTimeframe(timeframe);
  const tfMs = TF_MS_MAP[tf];
  if (!tfMs) {
    throw new Error(
      `Unsupported timeframe "${timeframe}" (normalized: "${tf}"). Supported: ${Object.keys(
        TF_MS_MAP
      ).join(", ")}`
    );
  }
  if (source === "BINANCE_SPOT" && isBinanceCollisionSymbol(sym)) {
    throw new Error(
      `${sym}: Binance'ta aynı sembol başka token'a ait; portföy senkronu (OKX/Bybit/Gate) kullanılır.`
    );
  }
  const resolvedBaseAsset = deriveBaseAsset(sym, baseAsset);

  const ownsPrisma = !prismaClient;
  const prisma = prismaClient || createPrismaClient();

  try {
    const startedAt = Date.now();
    const serverTimeMs = await fetchBinanceServerTime();

    const [stats, unclosedRows] = await Promise.all([
      withRetry(prisma, () =>
        prisma.marketCandle.aggregate({
          where: { symbol: sym, timeframe: tf },
          _count: { _all: true },
          _min: { openTime: true },
          _max: { openTime: true },
        })
      ),
      withRetry(prisma, () =>
        prisma.marketCandle.findMany({
          where: { symbol: sym, timeframe: tf, isClosed: false },
          select: { openTime: true },
        })
      ),
    ]);

    const existingCount = stats._count?._all || 0;
    const existingMax = stats._max?.openTime || null;
    const isDelta = Boolean(existingCount > 0 && existingMax);
    const unclosedOpenTimesMs = new Set(
      unclosedRows.map((r) => r.openTime.getTime())
    );

    // In delta mode, step back 2 bars AND also cover the earliest unclosed (isClosed=false) bar
    // so previously open candles are always finalized with their closed OHLCV even after multi-day gaps.
    const deltaLookbackMs = tf === "1M" ? 65 * 86400 * 1000 : 2 * tfMs;
    let fetchStartMs = isDelta
      ? Math.max(DEFAULT_GENESIS_MS, existingMax.getTime() - deltaLookbackMs)
      : typeof startMs === "number" && Number.isFinite(startMs)
      ? startMs
      : DEFAULT_GENESIS_MS;

    if (isDelta && unclosedRows.length > 0) {
      const earliestUnclosedMs = Math.min(
        ...unclosedRows.map((r) => r.openTime.getTime())
      );
      if (earliestUnclosedMs < fetchStartMs) {
        fetchStartMs = Math.max(DEFAULT_GENESIS_MS, earliestUnclosedMs);
      }
    }

    if (!quiet) {
      console.log(
        isDelta
          ? `🔄 [${sym} ${tf}] DELTA sync: existing ${existingCount.toLocaleString()} candles (last: ${existingMax.toISOString()}). Fetching missing + tail candles...`
          : `🚀 [${sym} ${tf}] FULL sync: fetching history from ${new Date(fetchStartMs).toISOString().slice(0, 10)}...`
      );
    }

    const fetched = [];
    let cursor = fetchStartMs;
    let requestCount = 0;

    while (cursor <= serverTimeMs) {
      if (requestCount > 0 && throttleMs > 0) {
        await sleep(throttleMs);
      }
      requestCount++;

      // Using endTime=serverTimeMs with limit=1000 safely handles both fixed intervals
      // and variable-length monthly (1M) candles without empty-window roundtrips.
      const rawRows = await fetchKlinesWindow(sym, tf, cursor, serverTimeMs);
      if (!rawRows || rawRows.length === 0) {
        break;
      }

      for (const k of rawRows) {
        fetched.push(mapRawKline(sym, tf, k, serverTimeMs));
      }

      const lastRow = rawRows[rawRows.length - 1];
      const lastOpenMs = Number(lastRow[0]);
      const lastCloseMs = Number(lastRow[6]);

      if (rawRows.length < 1000) {
        break;
      }

      // Advance strictly using closeTime + 1 (critical for variable-length 1M candles)
      const nextCursor = Number.isFinite(lastCloseMs)
        ? lastCloseMs + 1
        : lastOpenMs + tfMs;

      if (nextCursor <= cursor || nextCursor > serverTimeMs) {
        break;
      }
      cursor = nextCursor;
    }

    // Bulk insert any new candles
    let insertedCount = 0;
    const CHUNK = 4000;
    for (let i = 0; i < fetched.length; i += CHUNK) {
      const chunk = fetched.slice(i, i + CHUNK);
      const res = await withRetry(prisma, () =>
        prisma.marketCandle.createMany({
          data: chunk,
          skipDuplicates: true,
        })
      );
      insertedCount += res.count;
    }

    // Always upsert the last 3 fetched candles PLUS any previously unclosed (isClosed=false) bars
    const tailCandles = fetched.filter(
      (c, idx) =>
        idx >= fetched.length - 3 ||
        unclosedOpenTimesMs.has(c.openTime.getTime())
    );
    for (const c of tailCandles) {
      await withRetry(prisma, () =>
        prisma.marketCandle.upsert({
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
        })
      );
    }

    const finalStats = await withRetry(prisma, () =>
      prisma.marketCandle.aggregate({
        where: { symbol: sym, timeframe: tf },
        _count: { _all: true },
        _min: { openTime: true },
        _max: { openTime: true },
      })
    );

    const totalCandles = finalStats._count?._all || 0;
    const firstCandleTime = finalStats._min?.openTime || null;
    const lastCandleTime = finalStats._max?.openTime || null;

    const syncRecord = await withRetry(prisma, () =>
      prisma.marketDataSync.upsert({
        where: {
          symbol_timeframe_source: {
            symbol: sym,
            timeframe: tf,
            source,
          },
        },
        update: {
          baseAsset: resolvedBaseAsset,
          category,
          status: "SYNCED",
          errorMessage: null,
          firstCandleTime,
          lastCandleTime,
          totalCandles,
          lastSyncedAt: new Date(),
        },
        create: {
          symbol: sym,
          baseAsset: resolvedBaseAsset,
          source,
          category,
          timeframe: tf,
          status: "SYNCED",
          errorMessage: null,
          firstCandleTime,
          lastCandleTime,
          totalCandles,
          lastSyncedAt: new Date(),
        },
      })
    );

    const lastBar = fetched.length > 0 ? fetched[fetched.length - 1] : null;
    const elapsedSec = ((Date.now() - startedAt) / 1000).toFixed(2);
    if (!quiet) {
      console.log(
        `✅ [${sym} ${tf}] ${isDelta ? "DELTA" : "FULL"} sync complete in ${elapsedSec}s | reqs=${requestCount} | fetched=${fetched.length} | inserted=${insertedCount} | total=${totalCandles.toLocaleString()} | last=${lastCandleTime ? lastCandleTime.toISOString().slice(0, 10) : "—"} | close=${lastBar ? lastBar.close : "—"}`
      );
    }

    return {
      mode: isDelta ? "DELTA" : "FULL",
      symbol: sym,
      baseAsset: resolvedBaseAsset,
      timeframe: tf,
      requests: requestCount,
      fetchedCount: fetched.length,
      insertedCount,
      totalCandles,
      firstCandleTime,
      lastCandleTime,
      liveClose: lastBar ? lastBar.close : null,
      syncRecord,
    };
  } finally {
    if (ownsPrisma) {
      await prisma.$disconnect().catch(() => {});
    }
  }
}

async function getCandlesFromDb({ symbol, timeframe = "1d", startMs, prismaClient }) {
  const sym = String(symbol || "ETHUSDT").toUpperCase().trim();
  const tf = normalizeTimeframe(timeframe);
  const ownsPrisma = !prismaClient;
  const prisma = prismaClient || createPrismaClient();

  try {
    const where = { symbol: sym, timeframe: tf };
    if (typeof startMs === "number" && Number.isFinite(startMs)) {
      where.openTime = { gte: new Date(startMs) };
    }
    const rows = await withRetry(prisma, () =>
      prisma.marketCandle.findMany({
        where,
        orderBy: { openTime: "asc" },
        select: {
          openTime: true,
          open: true,
          high: true,
          low: true,
          close: true,
          volume: true,
        },
      })
    );
    return rows.map((r) => ({
      t: r.openTime.getTime(),
      o: r.open,
      h: r.high,
      l: r.low,
      c: r.close,
      v: r.volume,
    }));
  } finally {
    if (ownsPrisma) {
      await prisma.$disconnect().catch(() => {});
    }
  }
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

if (require.main === module) {
  const args = parseCliArgs(process.argv.slice(2));
  const symbol = args.symbol || "ETHUSDT";
  const timeframe = args.tf || args.timeframe || "1d";
  const source = args.source || "BINANCE_SPOT";
  const category = args.category || "CRYPTO";
  const startMs = args.start ? Date.parse(args.start) : undefined;

  syncMarketCandles({ symbol, timeframe, source, category, startMs })
    .then(() => process.exit(0))
    .catch((err) => {
      console.error("❌ sync-market-candles error:", err);
      process.exit(1);
    });
}

module.exports = {
  syncMarketCandles,
  getCandlesFromDb,
  createPrismaClient,
  normalizeTimeframe,
  fetchBinanceUsdtTradingMap,
  withRetry,
  BINANCE_ENDPOINTS,
  TF_MS_MAP,
  DEFAULT_GENESIS_MS,
};
