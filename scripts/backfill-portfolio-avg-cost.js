#!/usr/bin/env node
/**
 * Idempotent one-time backfill script for US-056:
 * Populates PortfolioHolding.avgCostUsd with 2026-06-06 USD closing prices
 * and creates initial PortfolioTransaction lot records dated 2026-06-06.
 *
 * Usage:
 *   node scripts/backfill-portfolio-avg-cost.js
 *   node scripts/backfill-portfolio-avg-cost.js --force
 */

const fs = require("fs");
const path = require("path");

// Load .env if present
const envPath = path.join(__dirname, "..", ".env");
if (fs.existsSync(envPath)) {
  const lines = fs.readFileSync(envPath, "utf8").split(/\r?\n/);
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eq = trimmed.indexOf("=");
    if (eq > 0) {
      const key = trimmed.slice(0, eq).trim();
      let val = trimmed.slice(eq + 1).trim();
      if (
        (val.startsWith('"') && val.endsWith('"')) ||
        (val.startsWith("'") && val.endsWith("'"))
      ) {
        val = val.slice(1, -1);
      }
      if (!process.env[key]) process.env[key] = val;
    }
  }
}

const { PrismaClient } = require("@prisma/client");
const prisma = new PrismaClient();

const TARGET_DATE_STR = "2026-06-06";
const TARGET_DATE = new Date("2026-06-06T12:00:00.000Z");
const WINDOW_START_MS = new Date("2026-05-29T00:00:00.000Z").getTime();
const WINDOW_END_MS = new Date("2026-06-12T23:59:59.000Z").getTime();
const WINDOW_START_SEC = Math.floor(WINDOW_START_MS / 1000);
const WINDOW_END_SEC = Math.floor(WINDOW_END_MS / 1000);

const PREFER_OKX_BYBIT_GATE_TICKERS = new Set([
  "LIT",
  "MON",
  "AZTEC",
  "ZAMA",
  "AI",
  "DATA",
]);

const FALLBACK_REFERENCE_PRICES = {
  EURC: 1.1233,
  USDC: 1.0,
  CEG: 269.91,
  ANET: 178.09,
  NKE: 38.16,
  ELF: 112.1,
  USAR: 10.55,
  NEE: 80.05,
  PPFB: 78.48,
  PPFD: 51.37,
  SLV: 51.37,
  IAU: 78.48,
  ARB: 0.1829,
  ETH: 2417.29,
  ZRO: 1.8444,
  SUI: 0.9831,
  TIA: 0.6426,
  RENDER: 1.8334,
  STRK: 0.06221,
  LINK: 12.01,
  MON: 0.02147,
  EIGEN: 0.2425,
  TAO: 268.16,
  ENA: 0.189,
  WLD: 0.4994,
  AZTEC: 0.01922,
  LIT: 3.0437,
  PENGU: 0.007443,
  ZAMA: 0.07222,
  AI: 0.0174,
  LDO: 0.3858,
  APT: 0.801,
  XLM: 0.1779,
  DOT: 1.106,
  ALT: 0.008439,
  ICP: 2.9022,
  ZK: 0.01471,
  ATOM: 1.7001,
  APE: 0.142,
  IO: 0.1519,
  XAI: 0.008057,
  DATA: 0.1658,
};

function pickNearestDatePrice(map, targetDateStr = TARGET_DATE_STR) {
  if (!map || map.size === 0) return null;
  if (map.has(targetDateStr)) {
    return { price: map.get(targetDateStr), date: targetDateStr };
  }
  const entries = Array.from(map.entries())
    .filter(([, v]) => Number.isFinite(v) && v > 0)
    .sort((a, b) => a[0].localeCompare(b[0]));
  if (entries.length === 0) return null;

  // Prefer nearest trading day ON OR BEFORE 2026-06-06 (e.g., Friday 2026-06-05)
  let prev = null;
  for (const [d, v] of entries) {
    if (d <= targetDateStr) {
      prev = { price: v, date: d };
    } else {
      break;
    }
  }
  if (prev) return prev;

  // Fallback: nearest trading day AFTER 2026-06-06
  return { price: entries[0][1], date: entries[0][0] };
}

async function fetchBinanceDailyWindow(symbol) {
  const map = new Map();
  try {
    const url = `https://api.binance.com/api/v3/klines?symbol=${encodeURIComponent(
      symbol
    )}&interval=1d&startTime=${WINDOW_START_MS}&endTime=${WINDOW_END_MS}&limit=30`;
    const res = await fetch(url, { signal: AbortSignal.timeout(8000) });
    if (!res.ok) return map;
    const data = await res.json();
    if (Array.isArray(data)) {
      for (const k of data) {
        const ts = Number(k[0]);
        const close = Number(k[4]);
        if (Number.isFinite(ts) && Number.isFinite(close) && close > 0) {
          map.set(new Date(ts).toISOString().slice(0, 10), close);
        }
      }
    }
  } catch {
    // ignore
  }
  return map;
}

async function fetchOkxBybitGateDailyWindow(ticker) {
  const map = new Map();

  // 1. OKX history-candles (before/after window)
  try {
    const okxRes = await fetch(
      `https://www.okx.com/api/v5/market/history-candles?instId=${encodeURIComponent(
        ticker
      )}-USDT&bar=1Dutc&after=${WINDOW_END_MS}&limit=30`,
      { signal: AbortSignal.timeout(7000) }
    );
    if (okxRes.ok) {
      const okxData = await okxRes.json();
      const rows = Array.isArray(okxData?.data) ? okxData.data : [];
      for (const r of rows) {
        const ts = Number(r[0]);
        const close = Number(r[4]);
        if (ts >= WINDOW_START_MS && ts <= WINDOW_END_MS && close > 0) {
          map.set(new Date(ts).toISOString().slice(0, 10), close);
        }
      }
      if (map.size > 0) return { map, source: "OKX" };
    }
  } catch {
    // continue
  }

  // 2. Bybit Spot Klines
  try {
    const bybitRes = await fetch(
      `https://api.bybit.com/v5/market/kline?category=spot&symbol=${encodeURIComponent(
        ticker
      )}USDT&interval=D&start=${WINDOW_START_MS}&end=${WINDOW_END_MS}&limit=30`,
      { signal: AbortSignal.timeout(7000) }
    );
    if (bybitRes.ok) {
      const bybitData = await bybitRes.json();
      const rows = Array.isArray(bybitData?.result?.list)
        ? bybitData.result.list
        : [];
      for (const r of rows) {
        const ts = Number(r[0]);
        const close = Number(r[4]);
        if (Number.isFinite(ts) && close > 0) {
          map.set(new Date(ts).toISOString().slice(0, 10), close);
        }
      }
      if (map.size > 0) return { map, source: "Bybit" };
    }
  } catch {
    // continue
  }

  // 3. Bybit Linear Perp Klines
  try {
    const bybitPerpRes = await fetch(
      `https://api.bybit.com/v5/market/kline?category=linear&symbol=${encodeURIComponent(
        ticker
      )}USDT&interval=D&start=${WINDOW_START_MS}&end=${WINDOW_END_MS}&limit=30`,
      { signal: AbortSignal.timeout(7000) }
    );
    if (bybitPerpRes.ok) {
      const bybitPerpData = await bybitPerpRes.json();
      const rows = Array.isArray(bybitPerpData?.result?.list)
        ? bybitPerpData.result.list
        : [];
      for (const r of rows) {
        const ts = Number(r[0]);
        const close = Number(r[4]);
        if (Number.isFinite(ts) && close > 0) {
          map.set(new Date(ts).toISOString().slice(0, 10), close);
        }
      }
      if (map.size > 0) return { map, source: "Bybit Perp" };
    }
  } catch {
    // continue
  }

  // 4. Gate.io Candlesticks
  try {
    const gateRes = await fetch(
      `https://api.gateio.ws/api/v4/spot/candlesticks?currency_pair=${encodeURIComponent(
        ticker
      )}_USDT&interval=1d&from=${WINDOW_START_SEC}&to=${WINDOW_END_SEC}`,
      { signal: AbortSignal.timeout(7000) }
    );
    if (gateRes.ok) {
      const gateData = await gateRes.json();
      if (Array.isArray(gateData)) {
        for (const r of gateData) {
          const tsSec = Number(r[0]);
          const close = Number(r[2]);
          if (Number.isFinite(tsSec) && close > 0) {
            map.set(new Date(tsSec * 1000).toISOString().slice(0, 10), close);
          }
        }
      }
      if (map.size > 0) return { map, source: "Gate.io" };
    }
  } catch {
    // continue
  }

  return { map, source: "NONE" };
}

async function fetchYahooDailyWindow(symbol) {
  const map = new Map();
  let currency = "USD";
  try {
    const url = `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(
      symbol
    )}?interval=1d&period1=${WINDOW_START_SEC}&period2=${WINDOW_END_SEC}`;
    const res = await fetch(url, {
      headers: {
        "User-Agent":
          "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36",
        Accept: "application/json",
      },
      signal: AbortSignal.timeout(8000),
    });
    if (!res.ok) return { map, currency };
    const data = await res.json();
    const result = data?.chart?.result?.[0];
    if (!result) return { map, currency };
    currency = String(result.meta?.currency || "USD").toUpperCase();
    const timestamps = Array.isArray(result.timestamp) ? result.timestamp : [];
    const closes = result.indicators?.quote?.[0]?.close || [];
    for (let i = 0; i < timestamps.length; i++) {
      const tsSec = timestamps[i];
      const close = closes[i];
      if (
        typeof tsSec === "number" &&
        typeof close === "number" &&
        Number.isFinite(close) &&
        close > 0
      ) {
        map.set(new Date(tsSec * 1000).toISOString().slice(0, 10), close);
      }
    }
  } catch {
    // ignore
  }
  return { map, currency };
}

async function fetchCurrentLivePriceFallback(ticker, category, eurUsd, usdTry) {
  // Try Binance current ticker
  if (category === "CRYPTO") {
    try {
      const r = await fetch(
        `https://api.binance.com/api/v3/ticker/price?symbol=${encodeURIComponent(
          ticker
        )}USDT`,
        { signal: AbortSignal.timeout(5000) }
      );
      if (r.ok) {
        const d = await r.json();
        const p = Number(d?.price);
        if (Number.isFinite(p) && p > 0) return { priceUsd: p, source: "Binance Live Fallback" };
      }
    } catch {
      // ignore
    }
  }
  if (FALLBACK_REFERENCE_PRICES[ticker]) {
    return {
      priceUsd: FALLBACK_REFERENCE_PRICES[ticker],
      source: "Reference Price Fallback",
    };
  }
  if (category === "CASH") {
    if (["EUR", "EURO", "EURC"].includes(ticker)) {
      return { priceUsd: eurUsd, source: "FX Fallback" };
    }
    if (["TRY", "TL"].includes(ticker)) {
      return { priceUsd: 1 / usdTry, source: "FX Fallback" };
    }
    return { priceUsd: 1.0, source: "1:1 USD" };
  }
  return { priceUsd: 0, source: "UNRESOLVED" };
}

async function resolveHistoricalPriceUsd(holding, eurUsd20260606, usdTry20260606) {
  const ticker = String(holding.ticker).toUpperCase().trim();
  const category = String(holding.category).toUpperCase().trim();

  if (category === "CASH") {
    if (["USD", "USDT", "USDC", "DAI", "FDUSD", "PYUSD", "USDE"].includes(ticker)) {
      return { priceUsd: 1.0, source: "1:1 USD", matchedDate: TARGET_DATE_STR };
    }
    if (["EUR", "EURO", "EURC"].includes(ticker)) {
      return {
        priceUsd: eurUsd20260606,
        source: "FX 2026-06-06 (EUR/USD)",
        matchedDate: TARGET_DATE_STR,
      };
    }
    if (["TRY", "TL"].includes(ticker)) {
      return {
        priceUsd: usdTry20260606 > 0 ? 1 / usdTry20260606 : 0.025,
        source: "FX 2026-06-06 (USD/TRY)",
        matchedDate: TARGET_DATE_STR,
      };
    }
    const yFx = await fetchYahooDailyWindow(`${ticker}USD=X`);
    const picked = pickNearestDatePrice(yFx.map);
    if (picked) {
      return { priceUsd: picked.price, source: "Yahoo FX", matchedDate: picked.date };
    }
  } else if (category === "CRYPTO") {
    if (["USD", "USDT", "USDC", "DAI", "FDUSD", "PYUSD", "USDE"].includes(ticker)) {
      return { priceUsd: 1.0, source: "Stablecoin 1:1", matchedDate: TARGET_DATE_STR };
    }
    if (ticker === "EURC") {
      return {
        priceUsd: eurUsd20260606,
        source: "FX 2026-06-06 (EURC)",
        matchedDate: TARGET_DATE_STR,
      };
    }
    if (PREFER_OKX_BYBIT_GATE_TICKERS.has(ticker)) {
      const res = await fetchOkxBybitGateDailyWindow(ticker);
      const picked = pickNearestDatePrice(res.map);
      if (picked) {
        return { priceUsd: picked.price, source: res.source, matchedDate: picked.date };
      }
    } else {
      const bMap = await fetchBinanceDailyWindow(`${ticker}USDT`);
      let picked = pickNearestDatePrice(bMap);
      if (picked) {
        return { priceUsd: picked.price, source: "Binance", matchedDate: picked.date };
      }
      const bUsdcMap = await fetchBinanceDailyWindow(`${ticker}USDC`);
      picked = pickNearestDatePrice(bUsdcMap);
      if (picked) {
        return { priceUsd: picked.price, source: "Binance USDC", matchedDate: picked.date };
      }
      const alt = await fetchOkxBybitGateDailyWindow(ticker);
      picked = pickNearestDatePrice(alt.map);
      if (picked) {
        return { priceUsd: picked.price, source: alt.source, matchedDate: picked.date };
      }
    }
    const yCrypto = await fetchYahooDailyWindow(`${ticker}-USD`);
    const pickedY = pickNearestDatePrice(yCrypto.map);
    if (pickedY) {
      return { priceUsd: pickedY.price, source: "Yahoo Crypto", matchedDate: pickedY.date };
    }
  } else if (category === "STOCKS") {
    let yRes = await fetchYahooDailyWindow(ticker);
    if (yRes.map.size === 0) {
      yRes = await fetchYahooDailyWindow(`${ticker}.DE`);
    }
    const picked = pickNearestDatePrice(yRes.map);
    if (picked) {
      const priceUsd =
        yRes.currency === "EUR"
          ? picked.price * eurUsd20260606
          : yRes.currency === "TRY"
          ? picked.price / usdTry20260606
          : picked.price;
      return { priceUsd, source: `Yahoo (${yRes.currency})`, matchedDate: picked.date };
    }
  } else if (category === "BIST") {
    const cleanBist = ticker.replace(/\.IS$/i, "");
    const yRes = await fetchYahooDailyWindow(`${cleanBist}.IS`);
    const picked = pickNearestDatePrice(yRes.map);
    if (picked && usdTry20260606 > 0) {
      return {
        priceUsd: picked.price / usdTry20260606,
        source: "Yahoo BIST (.IS)",
        matchedDate: picked.date,
      };
    }
  } else if (category === "COMMODITIES") {
    const cleanComm = ticker.replace(/ON$/i, "");
    const candidates = [];
    if (cleanComm === "PPFB" || cleanComm === "PPFB.DE") candidates.push("PPFB.DE");
    else if (cleanComm === "PPFD" || cleanComm === "PPFD.SG")
      candidates.push("PPFD.SG", "SSLN.MI", "PPFD.DE", "ISLN.L");
    else if (["GOLD", "XAU", "XAUUSD", "ONS_ALTIN"].includes(cleanComm))
      candidates.push("GC=F");
    else if (["SILVER", "XAG", "XAGUSD", "GUMUS"].includes(cleanComm))
      candidates.push("SI=F");
    else if (["BRENT", "UKOIL"].includes(cleanComm)) candidates.push("BZ=F");
    else if (["WTI", "USOIL", "CL"].includes(cleanComm)) candidates.push("CL=F");
    else candidates.push(cleanComm, `${cleanComm}.DE`, `${cleanComm}=F`);

    for (const sym of candidates) {
      const yRes = await fetchYahooDailyWindow(sym);
      const picked = pickNearestDatePrice(yRes.map);
      if (picked) {
        const priceUsd =
          yRes.currency === "EUR" ? picked.price * eurUsd20260606 : picked.price;
        return {
          priceUsd,
          source: `Yahoo (${sym} ${yRes.currency})`,
          matchedDate: picked.date,
        };
      }
    }
  }

  const fb = await fetchCurrentLivePriceFallback(
    ticker,
    category,
    eurUsd20260606,
    usdTry20260606
  );
  return { priceUsd: fb.priceUsd, source: fb.source, matchedDate: TARGET_DATE_STR };
}

async function main() {
  const force = process.argv.includes("--force");
  console.log(
    `[US-056 Backfill] Starting 2026-06-06 cost basis backfill (force=${force})...`
  );

  // 1. Fetch 2026-06-06 FX rates
  const [eurBin, tryBin, eurYahoo, tryYahoo] = await Promise.all([
    fetchBinanceDailyWindow("EURUSDT"),
    fetchBinanceDailyWindow("USDTTRY"),
    fetchYahooDailyWindow("EURUSD=X"),
    fetchYahooDailyWindow("TRY=X"),
  ]);

  const eurUsdPick =
    pickNearestDatePrice(eurBin) || pickNearestDatePrice(eurYahoo.map);
  const usdTryPick =
    pickNearestDatePrice(tryBin) || pickNearestDatePrice(tryYahoo.map);

  const eurUsd20260606 = eurUsdPick?.price || 1.14;
  const usdTry20260606 = usdTryPick?.price || 42.0;

  console.log(
    `[FX 2026-06-06] EUR/USD=${eurUsd20260606.toFixed(4)} (${
      eurUsdPick?.date || "fallback"
    }), USD/TRY=${usdTry20260606.toFixed(4)} (${usdTryPick?.date || "fallback"})`
  );

  const holdings = await prisma.portfolioHolding.findMany({
    include: { transactions: true },
    orderBy: { ticker: "asc" },
  });

  console.log(`[US-056 Backfill] Found ${holdings.length} holdings.`);

  let updatedCount = 0;
  let txCreatedCount = 0;
  let skippedCount = 0;

  for (const holding of holdings) {
    const hasTx = holding.transactions && holding.transactions.length > 0;
    const needsAvgCost = force || !holding.avgCostUsd || holding.avgCostUsd <= 0;
    const needsInitialTx = !hasTx;

    if (!needsAvgCost && !needsInitialTx) {
      skippedCount++;
      console.log(
        `  [SKIP] ${holding.ticker} (${holding.category}): avgCostUsd=${holding.avgCostUsd.toFixed(
          6
        )}, lots=${holding.transactions.length}`
      );
      continue;
    }

    const resolved = await resolveHistoricalPriceUsd(
      holding,
      eurUsd20260606,
      usdTry20260606
    );
    const finalPriceUsd =
      resolved.priceUsd > 0
        ? resolved.priceUsd
        : holding.avgCostUsd > 0
        ? holding.avgCostUsd
        : 1.0;

    await prisma.$transaction(async (tx) => {
      if (needsAvgCost) {
        await tx.portfolioHolding.update({
          where: { id: holding.id },
          data: { avgCostUsd: finalPriceUsd },
        });
        updatedCount++;
      }
      if (needsInitialTx) {
        await tx.portfolioTransaction.create({
          data: {
            holdingId: holding.id,
            ticker: holding.ticker,
            category: holding.category,
            type: "BUY",
            quantity: holding.quantity,
            unitPriceUsd: finalPriceUsd,
            date: TARGET_DATE,
            note: "Initial cost basis (2026-06-06)",
          },
        });
        txCreatedCount++;
      }
    });

    console.log(
      `  [OK] ${holding.ticker.padEnd(8)} (${holding.category.padEnd(
        11
      )}) -> $${finalPriceUsd.toFixed(6)} [${resolved.source} @ ${
        resolved.matchedDate
      }]`
    );
  }

  console.log(
    `[US-056 Backfill] Completed: updatedAvgCost=${updatedCount}, createdInitialLots=${txCreatedCount}, skipped=${skippedCount}`
  );
}

main()
  .catch((err) => {
    console.error("[US-056 Backfill] Fatal error:", err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
