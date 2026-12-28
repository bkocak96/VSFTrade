#!/usr/bin/env node
/**
 * VSFTrade — Incremental (Delta-Sync) On-Chain Metrics Cache Script
 *
 * CLI:
 *   node scripts/sync-onchain-metrics.js --asset ETH
 *   node scripts/sync-onchain-metrics.js --asset BTC
 *
 * Module usage:
 *   const { syncOnChainMetrics, getOnChainMetricsFromDb } = require("./sync-onchain-metrics");
 */

const fs = require("fs");
const path = require("path");
const { PrismaClient } = require("@prisma/client");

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

async function withRetry(prisma, fn, retries = 8) {
  let lastErr;
  for (let attempt = 0; attempt < retries; attempt++) {
    try {
      return await fn();
    } catch (err) {
      lastErr = err;
      await prisma.$disconnect().catch(() => {});
      await new Promise((r) => setTimeout(r, Math.min(2500, 600 * (attempt + 1))));
    }
  }
  throw lastErr;
}

async function getJson(url) {
  for (let i = 0; i < 4; i++) {
    try {
      const r = await fetch(url, { headers: { "User-Agent": "VSFTrade/1.0" } });
      if (!r.ok) {
        throw new Error(`HTTP ${r.status} ${(await r.text()).slice(0, 180)}`);
      }
      return await r.json();
    } catch (e) {
      if (i === 3) throw e;
      await new Promise((res) => setTimeout(res, 1200 * (i + 1)));
    }
  }
}

const DEFAULT_START_DATE = {
  BTC: "2010-07-01",
  ETH: "2015-08-07",
};

async function fetchCoinMetricsDaily(assetLower, startTimeStr) {
  const rows = [];
  let url = `https://community-api.coinmetrics.io/v4/timeseries/asset-metrics?assets=${encodeURIComponent(
    assetLower
  )}&metrics=PriceUSD,CapMrktCurUSD,CapMVRVCur,SplyCur&frequency=1d&start_time=${encodeURIComponent(
    startTimeStr
  )}&page_size=10000`;

  while (url) {
    const j = await getJson(url);
    if (Array.isArray(j.data)) {
      rows.push(...j.data);
    }
    url = j.next_page_url || null;
  }

  return rows.map((r) => {
    const dayStr = String(r.time).slice(0, 10);
    const priceUsd = r.PriceUSD != null && Number.isFinite(+r.PriceUSD) ? +r.PriceUSD : null;
    const marketCapUsd =
      r.CapMrktCurUSD != null && Number.isFinite(+r.CapMrktCurUSD) ? +r.CapMrktCurUSD : null;
    const mvrv =
      r.CapMVRVCur != null && Number.isFinite(+r.CapMVRVCur) ? +r.CapMVRVCur : null;
    const supply = r.SplyCur != null && Number.isFinite(+r.SplyCur) ? +r.SplyCur : null;
    const realizedCapUsd =
      marketCapUsd != null && mvrv != null && mvrv > 0 ? marketCapUsd / mvrv : null;

    return {
      dayStr,
      priceUsd,
      marketCapUsd,
      mvrv,
      realizedCapUsd,
      supply,
    };
  });
}

async function fetchBlockchainBtcTransferVol(isDelta) {
  const timespan = isDelta ? "30days" : "all";
  const url = `https://api.blockchain.info/charts/estimated-transaction-volume?timespan=${timespan}&format=json&sampled=false`;
  const j = await getJson(url);
  const map = new Map();
  if (Array.isArray(j?.values)) {
    for (const v of j.values) {
      if (v && typeof v.x === "number" && typeof v.y === "number") {
        const dayStr = new Date(v.x * 1000).toISOString().slice(0, 10);
        map.set(dayStr, v.y);
      }
    }
  }
  return map;
}

async function syncOnChainMetrics({ asset = "ETH", prismaClient, quiet = false }) {
  const sym = String(asset || "ETH").toUpperCase().trim();
  const symLower = sym.toLowerCase();
  const ownsPrisma = !prismaClient;
  const prisma = prismaClient || createPrismaClient();

  try {
    const startedAt = Date.now();
    const stats = await withRetry(prisma, () =>
      prisma.onChainMetric.aggregate({
        where: { asset: sym },
        _count: { _all: true },
        _min: { date: true },
        _max: { date: true },
      })
    );

    const existingCount = stats._count?._all || 0;
    const existingMax = stats._max?.date || null;
    const isDelta = Boolean(existingCount > 0 && existingMax);

    let startDateStr = DEFAULT_START_DATE[sym] || "2015-01-01";
    if (isDelta) {
      // 7-day overlap window to catch any late daily metric revisions
      const overlapDate = new Date(existingMax.getTime() - 7 * 86400 * 1000);
      startDateStr = overlapDate.toISOString().slice(0, 10);
    }

    if (!quiet) {
      console.log(
        isDelta
          ? `🔄 [ONCHAIN ${sym}] DELTA sync: existing ${existingCount.toLocaleString()} days (last: ${existingMax.toISOString().slice(0, 10)}). Fetching from ${startDateStr}...`
          : `🚀 [ONCHAIN ${sym}] FULL sync: fetching CoinMetrics history from ${startDateStr}...`
      );
    }

    const [cmRows, tvMap] = await Promise.all([
      fetchCoinMetricsDaily(symLower, startDateStr),
      sym === "BTC"
        ? fetchBlockchainBtcTransferVol(isDelta).catch((err) => {
            if (!quiet) {
              console.warn(`⚠️ [ONCHAIN BTC] Blockchain.com TV fetch warning: ${err.message}`);
            }
            return new Map();
          })
        : Promise.resolve(new Map()),
    ]);

    // Merge CoinMetrics + BTC transfer volume by dayStr
    const mergedMap = new Map();
    for (const r of cmRows) {
      mergedMap.set(r.dayStr, {
        asset: sym,
        date: new Date(`${r.dayStr}T00:00:00.000Z`),
        priceUsd: r.priceUsd,
        marketCapUsd: r.marketCapUsd,
        mvrv: r.mvrv,
        realizedCapUsd: r.realizedCapUsd,
        supply: r.supply,
        transferVolNtv: tvMap.has(r.dayStr) ? tvMap.get(r.dayStr) : null,
        source: "COINMETRICS_COMMUNITY",
      });
    }

    // For BTC, if Blockchain.com has dates within our fetch range not in CM, attach them too
    if (sym === "BTC" && tvMap.size > 0) {
      const startMs = Date.parse(`${startDateStr}T00:00:00Z`);
      for (const [dayStr, tv] of tvMap.entries()) {
        const ms = Date.parse(`${dayStr}T00:00:00Z`);
        if (ms < startMs) continue;
        if (mergedMap.has(dayStr)) {
          mergedMap.get(dayStr).transferVolNtv = tv;
        } else {
          mergedMap.set(dayStr, {
            asset: sym,
            date: new Date(`${dayStr}T00:00:00.000Z`),
            priceUsd: null,
            marketCapUsd: null,
            mvrv: null,
            realizedCapUsd: null,
            supply: null,
            transferVolNtv: tv,
            source: "BLOCKCHAIN_COM",
          });
        }
      }
    }

    const rowsToSave = [...mergedMap.values()].sort(
      (a, b) => a.date.getTime() - b.date.getTime()
    );

    let insertedCount = 0;
    let updatedCount = 0;

    if (!isDelta) {
      // Fast bulk insert for initial full load
      const CHUNK = 2000;
      for (let i = 0; i < rowsToSave.length; i += CHUNK) {
        const chunk = rowsToSave.slice(i, i + CHUNK);
        const res = await withRetry(prisma, () =>
          prisma.onChainMetric.createMany({
            data: chunk,
            skipDuplicates: true,
          })
        );
        insertedCount += res.count;
      }
    } else {
      // Delta mode: upsert the small overlap + new days window
      for (const row of rowsToSave) {
        await withRetry(prisma, () =>
          prisma.onChainMetric.upsert({
            where: {
              asset_date: {
                asset: row.asset,
                date: row.date,
              },
            },
            update: {
              ...(row.priceUsd !== null ? { priceUsd: row.priceUsd } : {}),
              ...(row.marketCapUsd !== null ? { marketCapUsd: row.marketCapUsd } : {}),
              ...(row.mvrv !== null ? { mvrv: row.mvrv } : {}),
              ...(row.realizedCapUsd !== null ? { realizedCapUsd: row.realizedCapUsd } : {}),
              ...(row.supply !== null ? { supply: row.supply } : {}),
              ...(row.transferVolNtv !== null ? { transferVolNtv: row.transferVolNtv } : {}),
            },
            create: row,
          })
        );
        updatedCount++;
      }
    }

    const finalStats = await withRetry(prisma, () =>
      prisma.onChainMetric.aggregate({
        where: { asset: sym },
        _count: { _all: true },
        _min: { date: true },
        _max: { date: true },
      })
    );

    const totalRows = finalStats._count?._all || 0;
    const firstDate = finalStats._min?.date || null;
    const lastDate = finalStats._max?.date || null;
    const elapsedSec = ((Date.now() - startedAt) / 1000).toFixed(2);

    if (!quiet) {
      console.log(
        `✅ [ONCHAIN ${sym}] ${isDelta ? "DELTA" : "FULL"} sync complete in ${elapsedSec}s | fetched=${rowsToSave.length} | inserted=${insertedCount} | upserted=${updatedCount} | total=${totalRows.toLocaleString()} | range=${firstDate ? firstDate.toISOString().slice(0, 10) : "—"} -> ${lastDate ? lastDate.toISOString().slice(0, 10) : "—"}`
      );
    }

    return {
      mode: isDelta ? "DELTA" : "FULL",
      asset: sym,
      fetchedCount: rowsToSave.length,
      insertedCount,
      updatedCount,
      totalRows,
      firstDate,
      lastDate,
    };
  } finally {
    if (ownsPrisma) {
      await prisma.$disconnect().catch(() => {});
    }
  }
}

async function getOnChainMetricsFromDb({ asset = "ETH", prismaClient }) {
  const sym = String(asset || "ETH").toUpperCase().trim();
  const ownsPrisma = !prismaClient;
  const prisma = prismaClient || createPrismaClient();

  try {
    const rows = await withRetry(prisma, () =>
      prisma.onChainMetric.findMany({
        where: { asset: sym },
        orderBy: { date: "asc" },
      })
    );
    return rows;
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
  const asset = args.asset || "ETH";

  syncOnChainMetrics({ asset })
    .then(() => process.exit(0))
    .catch((err) => {
      console.error("❌ sync-onchain-metrics error:", err);
      process.exit(1);
    });
}

module.exports = {
  syncOnChainMetrics,
  getOnChainMetricsFromDb,
  createPrismaClient,
};
