#!/usr/bin/env node
/**
 * VSFTrade — BTCUSDT Full Historical Candle Sync Script (1d, 4h, 1h, 15m, 5m)
 *
 * Downloads all historical BTCUSDT spot klines from Binance Public Market Data API
 * (2017-08-17 to present serverTime) into local PostgreSQL (`MarketCandle` & `MarketDataSync`).
 *
 * Idempotent & Incremental:
 * - Checks existing `MarketCandle` count and min/max `openTime` per timeframe.
 * - If full history is already stored in PostgreSQL, only fetches missing recent candles
 *   and updates `MarketDataSync` in a few seconds.
 */

const fs = require("fs");
const path = require("path");
const { PrismaClient } = require("@prisma/client");

const PROJECT_ROOT = path.resolve(__dirname, "..");
const ENV_PATH = path.join(PROJECT_ROOT, ".env");

// Load DATABASE_URL from .env if not already in process.env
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

function getDatasourceUrl() {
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

const prisma = new PrismaClient({
  datasourceUrl: getDatasourceUrl(),
});

async function withRetry(fn, retries = 10) {
  let lastErr;
  for (let attempt = 0; attempt < retries; attempt++) {
    try {
      return await fn();
    } catch (err) {
      lastErr = err;
      await prisma.$disconnect().catch(() => {});
      await new Promise((r) => setTimeout(r, 700));
    }
  }
  throw lastErr;
}

const SYMBOL = "BTCUSDT";
const SOURCE = "BINANCE_SPOT";
const CATEGORY = "CRYPTO";
// Binance BTCUSDT genesis timestamp: 2017-08-17 04:00:00 UTC
const BTC_GENESIS_MS = 1502942400000;

const BINANCE_ENDPOINTS = [
  "https://data-api.binance.vision",
  "https://api.binance.com",
  "https://api1.binance.com",
  "https://api2.binance.com",
  "https://api3.binance.com",
  "https://api4.binance.com",
];

const TIMEFRAMES = [
  { tf: "1w", tfMs: 7 * 86400 * 1000, minExpected: 400 },
  { tf: "1d", tfMs: 86400 * 1000, minExpected: 2500 },
  { tf: "4h", tfMs: 4 * 3600 * 1000, minExpected: 15000 },
  { tf: "1h", tfMs: 3600 * 1000, minExpected: 60000 },
  { tf: "15m", tfMs: 15 * 60 * 1000, minExpected: 240000 },
];

const CONCURRENCY = 8;
const BULK_INSERT_SIZE = 8000;

let endpointRoundRobin = 0;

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
      // Try next endpoint
    }
  }
  return Date.now();
}

async function fetchKlinesWindow(symbol, interval, startTime, endTime) {
  let lastErr = null;
  for (let attempt = 0; attempt < 5; attempt++) {
    const base =
      BINANCE_ENDPOINTS[(endpointRoundRobin++ + attempt) % BINANCE_ENDPOINTS.length];
    const url = `${base}/api/v3/klines?symbol=${symbol}&interval=${interval}&startTime=${startTime}&endTime=${endTime}&limit=1000`;
    try {
      const res = await fetch(url);
      if (res.status === 429 || res.status === 418) {
        await new Promise((r) => setTimeout(r, 1000 * (attempt + 1)));
        continue;
      }
      if (!res.ok) {
        throw new Error(`HTTP ${res.status}`);
      }
      const rows = await res.json();
      if (Array.isArray(rows)) {
        return rows;
      }
    } catch (err) {
      lastErr = err;
      await new Promise((r) => setTimeout(r, 300 * (attempt + 1)));
    }
  }
  throw lastErr || new Error(`Failed to fetch klines ${interval} [${startTime}-${endTime}]`);
}

function mapRawKlineToCandle(symbol, timeframe, k) {
  return {
    symbol,
    timeframe,
    openTime: new Date(Number(k[0])),
    open: Number(k[1]),
    high: Number(k[2]),
    low: Number(k[3]),
    close: Number(k[4]),
    volume: Number(k[5]),
    quoteVolume: k[7] !== undefined ? Number(k[7]) : null,
    tradesCount: k[8] !== undefined ? Number(k[8]) : null,
  };
}

async function syncTimeframe({ tf, tfMs, minExpected }, serverTimeMs) {
  const [existingSync, actualCandleCount] = await Promise.all([
    withRetry(() =>
      prisma.marketDataSync.findFirst({
        where: { symbol: SYMBOL, timeframe: tf },
      })
    ),
    withRetry(() =>
      prisma.marketCandle.count({
        where: { symbol: SYMBOL, timeframe: tf },
      })
    ),
  ]);

  if (
    existingSync &&
    actualCandleCount >= minExpected &&
    existingSync.totalCandles >= minExpected &&
    existingSync.firstCandleTime &&
    existingSync.firstCandleTime.getTime() <= BTC_GENESIS_MS + 7 * 86400 * 1000 &&
    existingSync.lastCandleTime &&
    existingSync.lastCandleTime.getTime() + tfMs > serverTimeMs - tfMs
  ) {
    console.log(
      `✅ [${SYMBOL} ${tf}] Veritabanında zaten tam ve güncel (${actualCandleCount.toLocaleString()} mum | ${existingSync.firstCandleTime.toISOString().slice(0, 10)} -> ${existingSync.lastCandleTime.toISOString().slice(0, 10)}).`
    );
    return existingSync;
  }

  const existingStats = await withRetry(() =>
    prisma.marketCandle.aggregate({
      where: { symbol: SYMBOL, timeframe: tf },
      _count: { _all: true },
      _min: { openTime: true },
      _max: { openTime: true },
    })
  );

  const existingCount = existingStats._count?._all || 0;
  const existingMin = existingStats._min?.openTime || null;
  const existingMax = existingStats._max?.openTime || null;

  const hasGenesis =
    existingMin && existingMin.getTime() <= BTC_GENESIS_MS + 7 * 86400 * 1000;
  const hasFullHistory = existingCount >= minExpected && hasGenesis && existingMax;

  let startMs = BTC_GENESIS_MS;
  if (hasFullHistory) {
    startMs = existingMax.getTime() + tfMs;
    if (startMs > serverTimeMs) {
      const syncRecord = await withRetry(() =>
        prisma.marketDataSync.upsert({
          where: {
            symbol_timeframe_source: {
              symbol: SYMBOL,
              timeframe: tf,
              source: SOURCE,
            },
          },
          update: {
            category: CATEGORY,
            firstCandleTime: existingMin,
            lastCandleTime: existingMax,
            totalCandles: existingCount,
            lastSyncedAt: new Date(),
          },
          create: {
            symbol: SYMBOL,
            source: SOURCE,
            category: CATEGORY,
            timeframe: tf,
            firstCandleTime: existingMin,
            lastCandleTime: existingMax,
            totalCandles: existingCount,
            lastSyncedAt: new Date(),
          },
        })
      );
      console.log(
        `✅ [${SYMBOL} ${tf}] Veritabanında zaten tam ve güncel (${existingCount.toLocaleString()} mum | ${existingMin.toISOString().slice(0, 10)} -> ${existingMax.toISOString().slice(0, 10)}).`
      );
      return syncRecord;
    }
    console.log(
      `🔄 [${SYMBOL} ${tf}] Mevcut ${existingCount.toLocaleString()} mum bulundu, yalnızca eksik son mumlar tamamlanıyor...`
    );
  } else {
    console.log(
      `🚀 [${SYMBOL} ${tf}] Tam geçmiş veri çekiliyor (Mevcut: ${existingCount.toLocaleString()} mum)...`
    );
  }

  const windowSpanMs = 1000 * tfMs;
  const windows = [];
  for (let wStart = startMs; wStart <= serverTimeMs; wStart += windowSpanMs) {
    const wEnd = Math.min(wStart + windowSpanMs - 1, serverTimeMs);
    windows.push([wStart, wEnd]);
  }

  let pendingBatch = [];
  let totalInserted = 0;

  for (let i = 0; i < windows.length; i += CONCURRENCY) {
    const slice = windows.slice(i, i + CONCURRENCY);
    const results = await Promise.all(
      slice.map(([wStart, wEnd]) => fetchKlinesWindow(SYMBOL, tf, wStart, wEnd))
    );

    let sawEmptyOrPartialAtTail = false;
    for (let j = 0; j < results.length; j++) {
      const rawKlines = results[j];
      if (!rawKlines || rawKlines.length === 0) {
        if (i + j === windows.length - 1) sawEmptyOrPartialAtTail = true;
        continue;
      }
      for (const k of rawKlines) {
        pendingBatch.push(mapRawKlineToCandle(SYMBOL, tf, k));
      }
      if (rawKlines.length < 1000 && i + j === windows.length - 1) {
        sawEmptyOrPartialAtTail = true;
      }
    }

    while (pendingBatch.length >= BULK_INSERT_SIZE) {
      const toWrite = pendingBatch.splice(0, BULK_INSERT_SIZE);
      const inserted = await withRetry(() =>
        prisma.marketCandle.createMany({
          data: toWrite,
          skipDuplicates: true,
        })
      );
      totalInserted += inserted.count;
    }

    if (
      windows.length > 20 &&
      ((i + CONCURRENCY) % (CONCURRENCY * 8) === 0 || i + CONCURRENCY >= windows.length)
    ) {
      const pct = Math.min(100, Math.round(((i + slice.length) / windows.length) * 100));
      process.stdout.write(
        `\r   ⏳ [${SYMBOL} ${tf}] İlerleme: %${pct} (${Math.min(i + slice.length, windows.length)}/${windows.length} pencere | +${totalInserted.toLocaleString()} yeni mum)`
      );
    }

    if (sawEmptyOrPartialAtTail && i + CONCURRENCY >= windows.length) {
      break;
    }
  }

  if (pendingBatch.length > 0) {
    const inserted = await withRetry(() =>
      prisma.marketCandle.createMany({
        data: pendingBatch,
        skipDuplicates: true,
      })
    );
    totalInserted += inserted.count;
    pendingBatch = [];
  }

  if (windows.length > 20) {
    process.stdout.write("\n");
  }

  const finalStats = await withRetry(() =>
    prisma.marketCandle.aggregate({
      where: { symbol: SYMBOL, timeframe: tf },
      _count: { _all: true },
      _min: { openTime: true },
      _max: { openTime: true },
    })
  );

  const finalCount = finalStats._count?._all || 0;
  const finalMin = finalStats._min?.openTime || null;
  const finalMax = finalStats._max?.openTime || null;

  const syncRecord = await withRetry(() =>
    prisma.marketDataSync.upsert({
      where: {
        symbol_timeframe_source: {
          symbol: SYMBOL,
          timeframe: tf,
          source: SOURCE,
        },
      },
      update: {
        category: CATEGORY,
        firstCandleTime: finalMin,
        lastCandleTime: finalMax,
        totalCandles: finalCount,
        lastSyncedAt: new Date(),
      },
      create: {
        symbol: SYMBOL,
        source: SOURCE,
        category: CATEGORY,
        timeframe: tf,
        firstCandleTime: finalMin,
        lastCandleTime: finalMax,
        totalCandles: finalCount,
        lastSyncedAt: new Date(),
      },
    })
  );

  console.log(
    `✅ [${SYMBOL} ${tf}] Tamamlandı: Toplam ${finalCount.toLocaleString()} mum (${finalMin ? finalMin.toISOString().slice(0, 10) : "—"} -> ${finalMax ? finalMax.toISOString().slice(0, 10) : "—"})`
  );
  return syncRecord;
}

async function syncDatabaseJsonInventoryOnly() {
  try {
    const dbJsonPath = path.join(PROJECT_ROOT, "database.json");
    if (!fs.existsSync(dbJsonPath)) return;
    const raw = JSON.parse(fs.readFileSync(dbJsonPath, "utf8"));
    const marketDataSyncs = await withRetry(() =>
      prisma.marketDataSync.findMany({
        orderBy: { createdAt: "asc" },
      })
    );
    if (!raw.data) raw.data = {};
    raw.data.marketDataSyncs = marketDataSyncs;
    // Strictly ensure 1M+ row marketCandles is never written into database.json
    if ("marketCandles" in raw.data) {
      delete raw.data.marketCandles;
    }
    raw.exportedAt = new Date().toISOString();
    const serialized = JSON.stringify(raw, null, 2);
    fs.writeFileSync(dbJsonPath, serialized, "utf8");

    const latestBackupPath = path.join(PROJECT_ROOT, "backups", "latest-backup.json");
    if (fs.existsSync(path.dirname(latestBackupPath))) {
      fs.writeFileSync(latestBackupPath, serialized, "utf8");
    }
  } catch (err) {
    console.warn("database.json sync warning:", err.message);
  }
}

async function main() {
  const startedAt = Date.now();
  // Ensure out-of-scope 5m is not listed in MarketDataSync inventory
  await prisma.marketDataSync
    .deleteMany({ where: { symbol: SYMBOL, timeframe: "5m" } })
    .catch(() => {});

  const serverTimeMs = await fetchBinanceServerTime();
  console.log(
    `📡 Binance Server Time: ${new Date(serverTimeMs).toISOString()} (${serverTimeMs})`
  );

  const synced = [];
  for (const tfDef of TIMEFRAMES) {
    const rec = await syncTimeframe(tfDef, serverTimeMs);
    synced.push(rec);
  }

  await syncDatabaseJsonInventoryOnly();

  const elapsedSec = ((Date.now() - startedAt) / 1000).toFixed(1);
  const grandTotal = synced.reduce((acc, r) => acc + (r.totalCandles || 0), 0);
  console.log(
    `\n🎯 BTCUSDT 5 Zaman Dilimi (1w, 1d, 4h, 1h, 15m) Kalıcı Senkronizasyonu Tamamlandı! Toplam: ${grandTotal.toLocaleString()} mum (${elapsedSec} sn)`
  );
}

if (require.main === module) {
  main()
    .then(async () => {
      await prisma.$disconnect();
    })
    .catch(async (err) => {
      console.error("❌ BTC veri çekme hatası:", err);
      await prisma.$disconnect();
      process.exit(1);
    });
}

module.exports = { main };
