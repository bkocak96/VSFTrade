#!/usr/bin/env node
/**
 * VSFTrade — Pre-Binance Historical Crypto Candle Backfill CLI
 *
 * Backfills historical OHLCV candles strictly BEFORE the earliest existing
 * Binance Spot candle in local PostgreSQL (MarketCandle) without modifying
 * or overwriting any existing Binance candles or the Binance delta-sync flow.
 *
 * Sources (100% free, zero API keys):
 *   - BTCUSDT: Bitstamp Public OHLC API (btcusd) — from 2011-08-18 to pre-Binance
 *   - ETHUSDT: Bitfinex Public v2 Candles API (tETHUSD) — from 2016-03-09 to pre-Binance
 *
 * Pool timeframes populated (strictly aligned to Binance UTC grids):
 *   - 4h  : fetched directly from historical source
 *   - 12h : aggregated from 4h on UTC 00:00 / 12:00 boundaries
 *   - 1d  : fetched directly from historical source
 *   - 3d  : aggregated from 1d anchored to existing Binance 3d openTime grid
 *   - 1w  : aggregated from 1d on UTC Monday 00:00 boundaries (merges boundary week with DB Binance 1d)
 *   - 1M  : aggregated from 1d on UTC 1st-of-month 00:00 boundaries (merges boundary month with DB Binance 1d)
 *
 * Usage:
 *   node scripts/backfill-crypto-history.js [--symbols BTCUSDT,ETHUSDT] [--tfs 1w,3d,1d] [--dry-run]
 */

const { createPrismaClient, withRetry } = require("./sync-market-candles");

const DAY_MS = 86400 * 1000;
const HOUR4_MS = 4 * 3600 * 1000;
const HOUR12_MS = 12 * 3600 * 1000;
const DAY3_MS = 3 * DAY_MS;
const WEEK_MS = 7 * DAY_MS;

const POOL_TIMEFRAMES = ["4h", "12h", "1d", "3d", "1w", "1M"];

const SYMBOL_CONFIG = {
  BTCUSDT: {
    baseAsset: "BTC",
    provider: "BITSTAMP",
    pair: "btcusd",
    genesisMs: Date.UTC(2011, 7, 18, 0, 0, 0), // 2011-08-18
    binanceStartFallbackMs: Date.UTC(2017, 7, 17, 0, 0, 0),
  },
  ETHUSDT: {
    baseAsset: "ETH",
    provider: "BITFINEX",
    pair: "tETHUSD",
    genesisMs: Date.UTC(2016, 2, 9, 0, 0, 0), // 2016-03-09
    binanceStartFallbackMs: Date.UTC(2017, 7, 17, 0, 0, 0),
  },
};

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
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

async function fetchJsonWithRetry(url, retries = 6, label = "HTTP") {
  let lastErr = null;
  for (let attempt = 0; attempt < retries; attempt++) {
    try {
      const res = await fetch(url, {
        headers: { "User-Agent": "VSFTrade-Historical-Backfill/1.0" },
      });
      if (res.status === 429 || res.status === 418 || res.status >= 500) {
        const retryAfter = Number(res.headers.get("retry-after") || 0);
        const backoffMs = Math.max(
          retryAfter * 1000,
          Math.min(20000, 1000 * Math.pow(2, attempt))
        );
        console.warn(
          `⏳ [${label}] HTTP ${res.status}. Backing off ${backoffMs}ms (attempt ${attempt + 1}/${retries})...`
        );
        await sleep(backoffMs);
        continue;
      }
      if (!res.ok) {
        throw new Error(`HTTP ${res.status} from ${url}`);
      }
      return await res.json();
    } catch (err) {
      lastErr = err;
      await sleep(Math.min(8000, 500 * Math.pow(2, attempt)));
    }
  }
  throw lastErr || new Error(`Failed to fetch ${label}`);
}

/**
 * Fetches Bitstamp OHLC candles in ascending order within [startMs, endMs).
 * Bitstamp `step` is in seconds (14400 = 4h, 86400 = 1d), max limit = 1000.
 */
async function fetchBitstampOhlc({ pair, stepSec, startMs, endMs, throttleMs = 200 }) {
  const stepMs = stepSec * 1000;
  const byTs = new Map();
  let cursorSec = Math.floor(startMs / 1000);
  const endSec = Math.floor(endMs / 1000);
  let reqs = 0;

  while (cursorSec < endSec) {
    if (reqs > 0 && throttleMs > 0) await sleep(throttleMs);
    reqs++;

    const url = `https://www.bitstamp.net/api/v2/ohlc/${pair}/?step=${stepSec}&limit=1000&start=${cursorSec}`;
    const json = await fetchJsonWithRetry(url, 6, `Bitstamp ${pair} ${stepSec}s`);
    const rows = json?.data?.ohlc;
    if (!Array.isArray(rows) || rows.length === 0) {
      // Bitstamp can return empty if there's a multi-month gap; jump forward 1000 steps if still < endSec
      const jumped = cursorSec + 1000 * stepSec;
      if (jumped >= endSec) break;
      cursorSec = jumped;
      continue;
    }

    let maxTsSec = cursorSec;
    for (const r of rows) {
      const tsSec = Number(r.timestamp);
      if (!Number.isFinite(tsSec)) continue;
      if (tsSec > maxTsSec) maxTsSec = tsSec;
      const openMs = tsSec * 1000;
      if (openMs < startMs || openMs >= endMs) continue;

      const open = Number(r.open);
      const high = Number(r.high);
      const low = Number(r.low);
      const close = Number(r.close);
      const volume = Number(r.volume || 0);
      if (
        !Number.isFinite(open) ||
        !Number.isFinite(high) ||
        !Number.isFinite(low) ||
        !Number.isFinite(close) ||
        open <= 0 ||
        high <= 0 ||
        low <= 0 ||
        close <= 0
      ) {
        continue;
      }

      byTs.set(openMs, {
        openMs,
        closeMs: openMs + stepMs - 1,
        open,
        high,
        low,
        close,
        volume: Number.isFinite(volume) ? volume : 0,
      });
    }

    if (maxTsSec * 1000 >= endMs) break;
    const nextCursor = maxTsSec + stepSec;
    if (nextCursor <= cursorSec) break;
    cursorSec = nextCursor;
  }

  return Array.from(byTs.values()).sort((a, b) => a.openMs - b.openMs);
}

/**
 * Fetches Bitfinex v2 historical candles in ascending order within [startMs, endMs).
 * Bitfinex array format: [MTS, OPEN, CLOSE, HIGH, LOW, VOLUME].
 */
async function fetchBitfinexCandles({ pair, tfCode, stepMs, startMs, endMs, throttleMs = 350 }) {
  const byTs = new Map();
  let cursorMs = startMs;
  let reqs = 0;

  while (cursorMs < endMs) {
    if (reqs > 0 && throttleMs > 0) await sleep(throttleMs);
    reqs++;

    const url = `https://api-pub.bitfinex.com/v2/candles/trade:${tfCode}:${pair}/hist?sort=1&limit=10000&start=${cursorMs}&end=${endMs - 1}`;
    const rows = await fetchJsonWithRetry(url, 6, `Bitfinex ${pair} ${tfCode}`);
    if (!Array.isArray(rows) || rows.length === 0) break;

    let maxTsMs = cursorMs;
    for (const r of rows) {
      if (!Array.isArray(r) || r.length < 6) continue;
      const openMs = Number(r[0]);
      if (!Number.isFinite(openMs)) continue;
      if (openMs > maxTsMs) maxTsMs = openMs;
      if (openMs < startMs || openMs >= endMs) continue;

      // Bitfinex order: [MTS, OPEN, CLOSE, HIGH, LOW, VOLUME]
      const open = Number(r[1]);
      const close = Number(r[2]);
      const high = Number(r[3]);
      const low = Number(r[4]);
      const volume = Number(r[5] || 0);
      if (
        !Number.isFinite(open) ||
        !Number.isFinite(high) ||
        !Number.isFinite(low) ||
        !Number.isFinite(close) ||
        open <= 0 ||
        high <= 0 ||
        low <= 0 ||
        close <= 0
      ) {
        continue;
      }

      byTs.set(openMs, {
        openMs,
        closeMs: openMs + stepMs - 1,
        open,
        high,
        low,
        close,
        volume: Number.isFinite(volume) ? volume : 0,
      });
    }

    if (rows.length < 10000) break;
    const nextCursor = maxTsMs + stepMs;
    if (nextCursor <= cursorMs || nextCursor >= endMs) break;
    cursorMs = nextCursor;
  }

  return Array.from(byTs.values()).sort((a, b) => a.openMs - b.openMs);
}

/**
 * Aggregates ascending base candles into buckets defined by bucketFn(openMs) -> { bucketOpenMs, bucketCloseMs }.
 */
function aggregateCandles(baseCandles, bucketFn) {
  const buckets = new Map();
  for (const c of baseCandles) {
    const { bucketOpenMs, bucketCloseMs } = bucketFn(c.openMs);
    const existing = buckets.get(bucketOpenMs);
    if (!existing) {
      buckets.set(bucketOpenMs, {
        openMs: bucketOpenMs,
        closeMs: bucketCloseMs,
        open: c.open,
        high: c.high,
        low: c.low,
        close: c.close,
        volume: c.volume,
      });
    } else {
      if (c.high > existing.high) existing.high = c.high;
      if (c.low < existing.low) existing.low = c.low;
      existing.close = c.close;
      existing.volume += c.volume;
    }
  }
  return Array.from(buckets.values()).sort((a, b) => a.openMs - b.openMs);
}

function bucket12h(openMs) {
  const bucketOpenMs = Math.floor(openMs / HOUR12_MS) * HOUR12_MS;
  return { bucketOpenMs, bucketCloseMs: bucketOpenMs + HOUR12_MS - 1 };
}

function makeBucket3d(anchorMs) {
  const anchorDay = Math.floor(anchorMs / DAY_MS);
  const offset = ((anchorDay % 3) + 3) % 3;
  return (openMs) => {
    const dayIdx = Math.floor(openMs / DAY_MS);
    const diff = dayIdx - offset;
    const bucketDay = Math.floor(diff / 3) * 3 + offset;
    const bucketOpenMs = bucketDay * DAY_MS;
    return { bucketOpenMs, bucketCloseMs: bucketOpenMs + DAY3_MS - 1 };
  };
}

function bucket1wUtcMonday(openMs) {
  // 1970-01-01 was Thursday (day 4). Monday 1970-01-05 is 4 * DAY_MS.
  const d = new Date(openMs);
  const utcDay = d.getUTCDay(); // 0=Sun, 1=Mon, ..., 6=Sat
  const daysSinceMonday = (utcDay + 6) % 7;
  const bucketOpenMs =
    Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()) -
    daysSinceMonday * DAY_MS;
  return { bucketOpenMs, bucketCloseMs: bucketOpenMs + WEEK_MS - 1 };
}

function bucket1MUtc(openMs) {
  const d = new Date(openMs);
  const y = d.getUTCFullYear();
  const m = d.getUTCMonth();
  const bucketOpenMs = Date.UTC(y, m, 1, 0, 0, 0);
  const nextMonthOpenMs = Date.UTC(y, m + 1, 1, 0, 0, 0);
  return { bucketOpenMs, bucketCloseMs: nextMonthOpenMs - 1 };
}

function toPrismaRows(symbol, timeframe, candles) {
  return candles.map((c) => ({
    symbol,
    timeframe,
    openTime: new Date(c.openMs),
    closeTime: new Date(c.closeMs),
    open: c.open,
    high: c.high,
    low: c.low,
    close: c.close,
    volume: c.volume,
    quoteVolume: null,
    tradesCount: null,
    isClosed: true,
  }));
}

async function backfillSymbol(prisma, symbol, { dryRun = false, tfs } = {}) {
  const cfg = SYMBOL_CONFIG[symbol];
  if (!cfg) {
    throw new Error(
      `Unsupported symbol "${symbol}". Configured: ${Object.keys(SYMBOL_CONFIG).join(", ")}`
    );
  }

  const targetTfs =
    Array.isArray(tfs) && tfs.length > 0
      ? tfs.filter((tf) => POOL_TIMEFRAMES.includes(tf))
      : POOL_TIMEFRAMES;
  const need4h = targetTfs.includes("4h") || targetTfs.includes("12h");
  const need1d = targetTfs.some((tf) => ["1d", "3d", "1w", "1M"].includes(tf));

  console.log(
    `\n========================================================================`
  );
  console.log(
    `🕰️  [${symbol}] Pre-Binance Historical Backfill | provider=${cfg.provider} (${cfg.pair}) | tfs=[${targetTfs.join(",")}] | genesis=${new Date(
      cfg.genesisMs
    )
      .toISOString()
      .slice(0, 10)}${dryRun ? " [DRY-RUN]" : ""}`
  );
  console.log(
    `========================================================================`
  );

  // 1. Read existing earliest openTime per timeframe in PostgreSQL
  const existingMinByTf = {};
  for (const tf of POOL_TIMEFRAMES) {
    const agg = await withRetry(prisma, () =>
      prisma.marketCandle.aggregate({
        where: { symbol, timeframe: tf },
        _count: { _all: true },
        _min: { openTime: true },
      })
    );
    existingMinByTf[tf] = agg._min?.openTime
      ? agg._min.openTime.getTime()
      : cfg.binanceStartFallbackMs;
    console.log(
      `  • Existing DB [${symbol} ${tf.padEnd(3)}]: count=${String(
        agg._count?._all || 0
      ).padStart(6)} | min=${new Date(existingMinByTf[tf]).toISOString()}`
    );
  }

  // Cutoff for raw 4h & 1d fetching: fetch up to max(existingMin['4h'], existingMin['1d'], existingMin['12h'])
  // so boundary candles for 12h / 1d / 3d / 1w / 1M are completely covered.
  const raw4hEndMs = Math.max(
    existingMinByTf["4h"],
    existingMinByTf["12h"],
    cfg.binanceStartFallbackMs
  );
  const raw1dEndMs = Math.max(
    existingMinByTf["1d"],
    existingMinByTf["3d"],
    cfg.binanceStartFallbackMs + DAY_MS
  );

  // 2. Fetch raw historical 4h & 1d candles from provider
  let raw4h = [];
  let raw1d = [];

  if (cfg.provider === "BITSTAMP") {
    if (need4h) {
      console.log(
        `\n📡 Fetching Bitstamp ${cfg.pair} 4h (${new Date(cfg.genesisMs)
          .toISOString()
          .slice(0, 10)} → ${new Date(raw4hEndMs).toISOString()})...`
      );
      raw4h = await fetchBitstampOhlc({
        pair: cfg.pair,
        stepSec: 14400,
        startMs: cfg.genesisMs,
        endMs: raw4hEndMs,
        throttleMs: 180,
      });
      console.log(
        `✅ Bitstamp 4h fetched: ${raw4h.length.toLocaleString()} candles (${
          raw4h[0] ? new Date(raw4h[0].openMs).toISOString() : "—"
        } → ${
          raw4h.length ? new Date(raw4h[raw4h.length - 1].openMs).toISOString() : "—"
        })`
      );
    }

    if (need1d) {
      console.log(
        `📡 Fetching Bitstamp ${cfg.pair} 1d (${new Date(cfg.genesisMs)
          .toISOString()
          .slice(0, 10)} → ${new Date(raw1dEndMs).toISOString()})...`
      );
      raw1d = await fetchBitstampOhlc({
        pair: cfg.pair,
        stepSec: 86400,
        startMs: cfg.genesisMs,
        endMs: raw1dEndMs,
        throttleMs: 180,
      });
      console.log(
        `✅ Bitstamp 1d fetched: ${raw1d.length.toLocaleString()} candles (${
          raw1d[0] ? new Date(raw1d[0].openMs).toISOString() : "—"
        } → ${
          raw1d.length ? new Date(raw1d[raw1d.length - 1].openMs).toISOString() : "—"
        })`
      );
    }
  } else if (cfg.provider === "BITFINEX") {
    if (need4h) {
      console.log(
        `\n📡 Fetching Bitfinex ${cfg.pair} 4h (${new Date(cfg.genesisMs)
          .toISOString()
          .slice(0, 10)} → ${new Date(raw4hEndMs).toISOString()})...`
      );
      raw4h = await fetchBitfinexCandles({
        pair: cfg.pair,
        tfCode: "4h",
        stepMs: HOUR4_MS,
        startMs: cfg.genesisMs,
        endMs: raw4hEndMs,
        throttleMs: 350,
      });
      console.log(
        `✅ Bitfinex 4h fetched: ${raw4h.length.toLocaleString()} candles (${
          raw4h[0] ? new Date(raw4h[0].openMs).toISOString() : "—"
        } → ${
          raw4h.length ? new Date(raw4h[raw4h.length - 1].openMs).toISOString() : "—"
        })`
      );
    }

    if (need1d) {
      console.log(
        `📡 Fetching Bitfinex ${cfg.pair} 1D (${new Date(cfg.genesisMs)
          .toISOString()
          .slice(0, 10)} → ${new Date(raw1dEndMs).toISOString()})...`
      );
      raw1d = await fetchBitfinexCandles({
        pair: cfg.pair,
        tfCode: "1D",
        stepMs: DAY_MS,
        startMs: cfg.genesisMs,
        endMs: raw1dEndMs,
        throttleMs: 350,
      });
      console.log(
        `✅ Bitfinex 1D fetched: ${raw1d.length.toLocaleString()} candles (${
          raw1d[0] ? new Date(raw1d[0].openMs).toISOString() : "—"
        } → ${
          raw1d.length ? new Date(raw1d[raw1d.length - 1].openMs).toISOString() : "—"
        })`
      );
    }
  }

  // 3. Load early Binance 1d candles from DB (up to existingMin['1M']) so boundary 1w & 1M candles
  //    (e.g. week of 2017-08-14 and month of 2017-08-01) combine pre-Binance + Binance daily bars seamlessly.
  const boundaryMaxMs = Math.max(
    existingMinByTf["1w"],
    existingMinByTf["1M"],
    existingMinByTf["3d"]
  );
  const earlyBinance1dRows = await withRetry(prisma, () =>
    prisma.marketCandle.findMany({
      where: {
        symbol,
        timeframe: "1d",
        openTime: {
          gte: new Date(existingMinByTf["1d"]),
          lt: new Date(boundaryMaxMs),
        },
      },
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

  // Build combined 1d series (pre-Binance from provider + boundary days from Binance DB)
  const combined1dMap = new Map();
  for (const c of raw1d) {
    if (c.openMs < existingMinByTf["1d"]) {
      combined1dMap.set(c.openMs, c);
    }
  }
  for (const r of earlyBinance1dRows) {
    const openMs = r.openTime.getTime();
    combined1dMap.set(openMs, {
      openMs,
      closeMs: openMs + DAY_MS - 1,
      open: r.open,
      high: r.high,
      low: r.low,
      close: r.close,
      volume: r.volume,
    });
  }
  const combined1d = Array.from(combined1dMap.values()).sort(
    (a, b) => a.openMs - b.openMs
  );

  // 4. Derive all 6 pool timeframes strictly before each timeframe's existingMin
  const candlesByTf = {
    "4h": raw4h.filter((c) => c.openMs < existingMinByTf["4h"]),
    "12h": aggregateCandles(raw4h, bucket12h).filter(
      (c) => c.openMs < existingMinByTf["12h"]
    ),
    "1d": raw1d.filter((c) => c.openMs < existingMinByTf["1d"]),
    "3d": aggregateCandles(
      combined1d,
      makeBucket3d(existingMinByTf["3d"])
    ).filter((c) => c.openMs < existingMinByTf["3d"]),
    "1w": aggregateCandles(combined1d, bucket1wUtcMonday).filter(
      (c) => c.openMs < existingMinByTf["1w"]
    ),
    "1M": aggregateCandles(combined1d, bucket1MUtc).filter(
      (c) => c.openMs < existingMinByTf["1M"]
    ),
  };

  console.log(`\n📦 Prepared pre-Binance candles to insert for ${symbol}:`);
  for (const tf of targetTfs) {
    const list = candlesByTf[tf];
    console.log(
      `  • ${tf.padEnd(3)}: ${String(list.length).padStart(6)} candles | ${
        list[0] ? new Date(list[0].openMs).toISOString().slice(0, 10) : "—"
      } → ${
        list.length
          ? new Date(list[list.length - 1].openMs).toISOString().slice(0, 10)
          : "—"
      } (strictly < ${new Date(existingMinByTf[tf]).toISOString().slice(0, 10)})`
    );
  }

  if (dryRun) {
    console.log(`\n🧪 [DRY-RUN] Skipped DB writes for ${symbol}.`);
    return { symbol, dryRun: true, prepared: Object.fromEntries(targetTfs.map((tf) => [tf, candlesByTf[tf].length])) };
  }

  // 5. Bulk insert into MarketCandle with skipDuplicates: true (never overwrites existing Binance bars)
  const summary = [];
  for (const tf of targetTfs) {
    const rows = toPrismaRows(symbol, tf, candlesByTf[tf]);
    let inserted = 0;
    const CHUNK = 4000;
    for (let i = 0; i < rows.length; i += CHUNK) {
      const chunk = rows.slice(i, i + CHUNK);
      const res = await withRetry(prisma, () =>
        prisma.marketCandle.createMany({
          data: chunk,
          skipDuplicates: true,
        })
      );
      inserted += res.count;
    }

    // Recompute exact DB stats and update MarketDataSync metadata (preserving BINANCE_SPOT source for delta refresh)
    const finalStats = await withRetry(prisma, () =>
      prisma.marketCandle.aggregate({
        where: { symbol, timeframe: tf },
        _count: { _all: true },
        _min: { openTime: true },
        _max: { openTime: true },
      })
    );

    const totalCandles = finalStats._count?._all || 0;
    const firstCandleTime = finalStats._min?.openTime || null;
    const lastCandleTime = finalStats._max?.openTime || null;

    await withRetry(prisma, () =>
      prisma.marketDataSync.upsert({
        where: {
          symbol_timeframe_source: {
            symbol,
            timeframe: tf,
            source: "BINANCE_SPOT",
          },
        },
        update: {
          baseAsset: cfg.baseAsset,
          category: "CRYPTO",
          status: "SYNCED",
          errorMessage: null,
          firstCandleTime,
          lastCandleTime,
          totalCandles,
        },
        create: {
          symbol,
          baseAsset: cfg.baseAsset,
          source: "BINANCE_SPOT",
          category: "CRYPTO",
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

    summary.push({
      symbol,
      timeframe: tf,
      inserted,
      totalCandles,
      firstCandleTime: firstCandleTime ? firstCandleTime.toISOString() : null,
      lastCandleTime: lastCandleTime ? lastCandleTime.toISOString() : null,
    });
  }

  console.log(`\n✅ [${symbol}] Historical backfill persisted to PostgreSQL:`);
  console.table(summary);
  return { symbol, summary };
}

async function main() {
  const args = parseCliArgs(process.argv.slice(2));
  const dryRun = Boolean(args["dry-run"]);
  const rawSymbols = args.symbols
    ? String(args.symbols)
        .split(",")
        .map((s) => s.trim().toUpperCase())
        .filter(Boolean)
    : ["BTCUSDT", "ETHUSDT"];

  const tfs = args.tfs
    ? String(args.tfs)
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean)
    : undefined;

  const prisma = createPrismaClient();
  const startedAt = Date.now();
  try {
    for (const sym of rawSymbols) {
      const normalized = sym.endsWith("USDT") ? sym : `${sym}USDT`;
      await backfillSymbol(prisma, normalized, { dryRun, tfs });
    }
    const elapsedSec = ((Date.now() - startedAt) / 1000).toFixed(2);
    console.log(`\n🏁 Historical crypto backfill completed in ${elapsedSec}s.`);
  } finally {
    await prisma.$disconnect().catch(() => {});
  }
}

if (require.main === module) {
  main()
    .then(() => process.exit(0))
    .catch((err) => {
      console.error("❌ backfill-crypto-history fatal error:", err);
      process.exit(1);
    });
}

module.exports = { backfillSymbol, SYMBOL_CONFIG };
