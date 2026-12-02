import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

export type HistoryInterval = "1h" | "4h" | "1d" | "1w" | "1M";

export interface PortfolioHistoryPoint {
  date: string;
  totalUsd: number;
  openUsd?: number;
  highUsd?: number;
  lowUsd?: number;
  cryptoUsd: number;
  cashUsd: number;
  stocksUsd: number;
  commoditiesUsd: number;
  bistUsd: number;
}

export interface PortfolioHistorySummary {
  startDate: string;
  endDate: string;
  startValueUsd: number;
  currentValueUsd: number;
  netChangeUsd: number;
  netChangePct: number;
  highValueUsd: number;
  highDate: string;
  lowValueUsd: number;
  lowDate: string;
}

const PREFER_OKX_BYBIT_GATE_TICKERS = new Set([
  "LIT",
  "MON",
  "AZTEC",
  "ZAMA",
  "AI",
  "DATA",
]);

interface CachedHistory {
  signature: string;
  timestamp: number;
  payload: {
    interval: HistoryInterval;
    points: PortfolioHistoryPoint[];
    summary: PortfolioHistorySummary;
  };
}

const historyCacheMap = new Map<string, CachedHistory>();
const CACHE_TTL_MS = 3 * 60 * 1000; // 3 minutes

function normalizeInterval(raw: string | null): HistoryInterval {
  if (raw === "1h" || raw === "4h" || raw === "1d" || raw === "1w" || raw === "1M") {
    return raw;
  }
  return "1d";
}

function tsToHourKey(tsMs: number, stepHours: 1 | 4): string {
  const d = new Date(tsMs);
  const utcHour = d.getUTCHours();
  const alignedHour = stepHours === 4 ? Math.floor(utcHour / 4) * 4 : utcHour;
  const yyyy = d.getUTCFullYear();
  const mm = String(d.getUTCMonth() + 1).padStart(2, "0");
  const dd = String(d.getUTCDate()).padStart(2, "0");
  const hh = String(alignedHour).padStart(2, "0");
  return `${yyyy}-${mm}-${dd} ${hh}:00`;
}

function buildDateGrid(startDateStr: string, endDateStr: string): string[] {
  const dates: string[] = [];
  const cur = new Date(`${startDateStr}T12:00:00Z`);
  const end = new Date(`${endDateStr}T12:00:00Z`);
  while (cur <= end) {
    dates.push(cur.toISOString().slice(0, 10));
    cur.setUTCDate(cur.getUTCDate() + 1);
  }
  return dates;
}

function buildHourlyGrid(
  earliestMs: number,
  nowMs: number,
  stepHours: 1 | 4
): { grid: string[]; startMs: number } {
  const maxBars = 480;
  const stepMs = stepHours * 3600 * 1000;
  const maxSpanMs = maxBars * stepMs;
  const effectiveStartMs = Math.max(earliestMs, nowMs - maxSpanMs);

  const startDate = new Date(effectiveStartMs);
  startDate.setUTCMinutes(0, 0, 0);
  if (stepHours === 4) {
    startDate.setUTCHours(Math.floor(startDate.getUTCHours() / 4) * 4);
  }

  const alignedStartMs = startDate.getTime();
  const grid: string[] = [];
  let curMs = alignedStartMs;
  while (curMs <= nowMs) {
    grid.push(tsToHourKey(curMs, stepHours));
    curMs += stepMs;
  }
  if (grid.length === 0) {
    grid.push(tsToHourKey(nowMs, stepHours));
  }
  return { grid, startMs: alignedStartMs };
}

function fillSeriesOnGrid(
  rawMap: Map<string, number>,
  grid: string[],
  fallbackPrice: number
): Map<string, number> {
  const filled = new Map<string, number>();

  let firstKnown = fallbackPrice;
  for (const d of grid) {
    const v = rawMap.get(d);
    if (v !== undefined && v > 0) {
      firstKnown = v;
      break;
    }
  }
  if ((!firstKnown || firstKnown <= 0) && rawMap.size > 0) {
    for (const v of rawMap.values()) {
      if (v > 0) {
        firstKnown = v;
        break;
      }
    }
  }

  let lastVal = firstKnown > 0 ? firstKnown : fallbackPrice;
  for (const d of grid) {
    const v = rawMap.get(d);
    if (v !== undefined && v > 0) {
      lastVal = v;
    }
    filled.set(d, lastVal);
  }

  return filled;
}

function getIsoWeekKey(dateStr: string): string {
  const d = new Date(`${dateStr.slice(0, 10)}T12:00:00Z`);
  const dayNum = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
  const weekNo = Math.ceil(
    ((d.getTime() - yearStart.getTime()) / 86400000 + 1) / 7
  );
  return `${d.getUTCFullYear()}-W${String(weekNo).padStart(2, "0")}`;
}

function downsampleDailyPoints(
  dailyPoints: PortfolioHistoryPoint[],
  interval: "1w" | "1M"
): PortfolioHistoryPoint[] {
  if (dailyPoints.length <= 1) return dailyPoints;
  const bucketGroups = new Map<string, PortfolioHistoryPoint[]>();
  for (const pt of dailyPoints) {
    const key =
      interval === "1w" ? getIsoWeekKey(pt.date) : pt.date.slice(0, 7);
    const list = bucketGroups.get(key) || [];
    list.push(pt);
    bucketGroups.set(key, list);
  }
  const result: PortfolioHistoryPoint[] = [];
  let prevClose: number | null = null;
  for (const days of bucketGroups.values()) {
    const firstDay = days[0];
    const lastDay = days[days.length - 1];
    const openVal =
      prevClose !== null ? prevClose : (firstDay.openUsd ?? firstDay.totalUsd);
    const closeVal = lastDay.totalUsd;
    const rawHigh = Math.max(
      openVal,
      closeVal,
      ...days.map((d) => d.highUsd ?? d.totalUsd)
    );
    const rawLow = Math.min(
      openVal,
      closeVal,
      ...days.map((d) => d.lowUsd ?? d.totalUsd)
    );
    const bodyTop = Math.max(openVal, closeVal);
    const bodyBot = Math.min(openVal, closeVal);
    const bodySpan = bodyTop - bodyBot;
    const highUsd = Number(
      Math.max(rawHigh, bodyTop + bodySpan * 0.25).toFixed(2)
    );
    const lowUsd = Number(
      Math.max(0, Math.min(rawLow, bodyBot - bodySpan * 0.25)).toFixed(2)
    );
    prevClose = closeVal;
    result.push({
      ...lastDay,
      openUsd: Number(openVal.toFixed(2)),
      highUsd,
      lowUsd,
    });
  }
  return result;
}

async function fetchBinanceSeries(
  symbol: string,
  startMs: number,
  interval: "1h" | "4h" | "1d"
): Promise<Map<string, number>> {
  const map = new Map<string, number>();
  try {
    const url = `https://api.binance.com/api/v3/klines?symbol=${encodeURIComponent(
      symbol
    )}&interval=${interval}&startTime=${startMs}&limit=500`;
    const res = await fetch(url, {
      signal: AbortSignal.timeout(8000),
      cache: "no-store",
    });
    if (!res.ok) return map;
    const data = await res.json();
    if (Array.isArray(data)) {
      for (const k of data) {
        const ts = Number(k[0]);
        const close = Number(k[4]);
        if (Number.isFinite(ts) && Number.isFinite(close) && close > 0) {
          const key =
            interval === "1d"
              ? new Date(ts).toISOString().slice(0, 10)
              : tsToHourKey(ts, interval === "1h" ? 1 : 4);
          map.set(key, close);
        }
      }
    }
  } catch {
    // ignore
  }
  return map;
}

async function fetchOkxBybitGateSeries(
  ticker: string,
  startMs: number,
  interval: "1h" | "4h" | "1d"
): Promise<Map<string, number>> {
  const map = new Map<string, number>();
  const toKey = (tsMs: number) =>
    interval === "1d"
      ? new Date(tsMs).toISOString().slice(0, 10)
      : tsToHourKey(tsMs, interval === "1h" ? 1 : 4);

  // 1. Try OKX Spot Candles
  try {
    const okxBar =
      interval === "1h" ? "1H" : interval === "4h" ? "4H" : "1Dutc";
    const okxRes = await fetch(
      `https://www.okx.com/api/v5/market/candles?instId=${encodeURIComponent(
        ticker
      )}-USDT&bar=${okxBar}&limit=300`,
      { signal: AbortSignal.timeout(7000), cache: "no-store" }
    );
    if (okxRes.ok) {
      const okxData = await okxRes.json();
      const rows = Array.isArray(okxData?.data) ? okxData.data : [];
      for (const r of rows) {
        const ts = Number(r[0]);
        const close = Number(r[4]);
        if (ts >= startMs - 86400000 && close > 0) {
          map.set(toKey(ts), close);
        }
      }
      if (map.size > 0) return map;
    }
  } catch {
    // continue
  }

  // 2. Try Bybit Spot Klines
  const bybitInterval =
    interval === "1h" ? "60" : interval === "4h" ? "240" : "D";
  try {
    const bybitRes = await fetch(
      `https://api.bybit.com/v5/market/kline?category=spot&symbol=${encodeURIComponent(
        ticker
      )}USDT&interval=${bybitInterval}&start=${startMs}&limit=500`,
      { signal: AbortSignal.timeout(7000), cache: "no-store" }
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
          map.set(toKey(ts), close);
        }
      }
      if (map.size > 0) return map;
    }
  } catch {
    // continue
  }

  // 3. Try Bybit Linear Perp Klines
  try {
    const bybitPerpRes = await fetch(
      `https://api.bybit.com/v5/market/kline?category=linear&symbol=${encodeURIComponent(
        ticker
      )}USDT&interval=${bybitInterval}&start=${startMs}&limit=500`,
      { signal: AbortSignal.timeout(7000), cache: "no-store" }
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
          map.set(toKey(ts), close);
        }
      }
      if (map.size > 0) return map;
    }
  } catch {
    // continue
  }

  // 4. Try Gate.io Candlesticks
  try {
    const gateRes = await fetch(
      `https://api.gateio.ws/api/v4/spot/candlesticks?currency_pair=${encodeURIComponent(
        ticker
      )}_USDT&interval=${interval}&limit=500`,
      { signal: AbortSignal.timeout(7000), cache: "no-store" }
    );
    if (gateRes.ok) {
      const gateData = await gateRes.json();
      if (Array.isArray(gateData)) {
        for (const r of gateData) {
          const tsSec = Number(r[0]);
          const close = Number(r[2]);
          if (Number.isFinite(tsSec) && close > 0) {
            map.set(toKey(tsSec * 1000), close);
          }
        }
      }
    }
  } catch {
    // continue
  }

  return map;
}

async function fetchYahooSeries(
  symbol: string,
  interval: "1h" | "4h" | "1d"
): Promise<{ map: Map<string, number>; currency: string }> {
  const map = new Map<string, number>();
  let currency = "USD";
  try {
    const yahooInterval = interval === "1d" ? "1d" : "1h";
    const yahooRange = interval === "1d" ? "2y" : "60d";
    const url = `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(
      symbol
    )}?interval=${yahooInterval}&range=${yahooRange}`;
    const res = await fetch(url, {
      headers: {
        "User-Agent":
          "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36",
        Accept: "application/json",
      },
      signal: AbortSignal.timeout(8000),
      cache: "no-store",
    });
    if (!res.ok) return { map, currency };
    const data = await res.json();
    const result = data?.chart?.result?.[0];
    if (!result) return { map, currency };

    currency = String(result.meta?.currency || "USD").toUpperCase();
    const timestamps: number[] = Array.isArray(result.timestamp)
      ? result.timestamp
      : [];
    const closes: Array<number | null> =
      result.indicators?.quote?.[0]?.close || [];

    for (let i = 0; i < timestamps.length; i++) {
      const tsSec = timestamps[i];
      const close = closes[i];
      if (
        typeof tsSec === "number" &&
        typeof close === "number" &&
        Number.isFinite(close) &&
        close > 0
      ) {
        const key =
          interval === "1d"
            ? new Date(tsSec * 1000).toISOString().slice(0, 10)
            : tsToHourKey(tsSec * 1000, interval === "1h" ? 1 : 4);
        map.set(key, close);
      }
    }

    const regularPrice = result.meta?.regularMarketPrice;
    const regularTime = result.meta?.regularMarketTime;
    if (
      typeof regularPrice === "number" &&
      regularPrice > 0 &&
      typeof regularTime === "number"
    ) {
      const latestKey =
        interval === "1d"
          ? new Date(regularTime * 1000).toISOString().slice(0, 10)
          : tsToHourKey(regularTime * 1000, interval === "1h" ? 1 : 4);
      map.set(latestKey, regularPrice);
    }
  } catch {
    // ignore
  }
  return { map, currency };
}

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const interval = normalizeInterval(searchParams.get("interval"));
    const forceRefresh = searchParams.get("refresh") === "1";

    const holdings = await prisma.portfolioHolding.findMany({
      include: {
        transactions: {
          orderBy: [{ date: "asc" }, { createdAt: "asc" }],
        },
      },
      orderBy: { addedDate: "asc" },
    });

    if (holdings.length === 0) {
      const todayStr = new Date().toISOString().slice(0, 10);
      return NextResponse.json({
        interval,
        points: [],
        summary: {
          startDate: todayStr,
          endDate: todayStr,
          startValueUsd: 0,
          currentValueUsd: 0,
          netChangeUsd: 0,
          netChangePct: 0,
          highValueUsd: 0,
          highDate: todayStr,
          lowValueUsd: 0,
          lowDate: todayStr,
        },
      });
    }

    const signature = holdings
      .map((h) => {
        const txSig = (h.transactions || [])
          .map(
            (t) =>
              `${t.id}:${t.type}:${t.quantity}:${new Date(t.date)
                .toISOString()
                .slice(0, 10)}`
          )
          .join(",");
        return `${h.ticker}:${h.category}:${h.quantity}:${h.avgCostUsd}:${new Date(
          h.addedDate
        )
          .toISOString()
          .slice(0, 10)}[${txSig}]`;
      })
      .join("|");

    const cacheKey = `${interval}:${signature}`;
    const cached = historyCacheMap.get(cacheKey);
    if (
      !forceRefresh &&
      cached &&
      cached.signature === signature &&
      Date.now() - cached.timestamp < CACHE_TTL_MS
    ) {
      return NextResponse.json(cached.payload);
    }

    const allStartTimesMs: number[] = [];
    for (const h of holdings) {
      if (h.transactions && h.transactions.length > 0) {
        for (const t of h.transactions) {
          allStartTimesMs.push(new Date(t.date).getTime());
        }
      } else {
        allStartTimesMs.push(new Date(h.addedDate).getTime());
      }
    }
    const earliestMs = Math.min(...allStartTimesMs);
    const nowMs = Date.now();
    const isIntraday = interval === "1h" || interval === "4h";
    const baseFetchInterval: "1h" | "4h" | "1d" = isIntraday
      ? interval
      : "1d";

    let timeGrid: string[];
    let startMs: number;
    if (isIntraday) {
      const built = buildHourlyGrid(
        earliestMs,
        nowMs,
        interval === "1h" ? 1 : 4
      );
      timeGrid = built.grid;
      startMs = built.startMs;
    } else {
      const startDateStr = new Date(earliestMs).toISOString().slice(0, 10);
      const endDateStr = new Date(nowMs).toISOString().slice(0, 10);
      startMs = new Date(`${startDateStr}T00:00:00Z`).getTime();
      timeGrid = buildDateGrid(startDateStr, endDateStr);
    }

    // Fetch current live prices via local origin so the last point matches live KPIs
    const origin = new URL(request.url).origin;
    const liveRes = await fetch(`${origin}/api/portfolio/prices`, {
      cache: "no-store",
    }).catch(() => null);
    const liveData = liveRes && liveRes.ok ? await liveRes.json() : null;
    const livePrices: Record<string, { priceUsd: number }> =
      liveData?.prices || {};
    const liveEurUsd: number = liveData?.fx?.eurUsd || 1.1248;
    const liveUsdTry: number = liveData?.fx?.usdTry || 49.47;

    // Fetch FX series (EUR/USD and USD/TRY)
    const [eurUsdRaw, usdTryRaw] = await Promise.all([
      fetchBinanceSeries("EURUSDT", startMs, baseFetchInterval),
      fetchBinanceSeries("USDTTRY", startMs, baseFetchInterval),
    ]);
    const eurUsdSeries = fillSeriesOnGrid(eurUsdRaw, timeGrid, liveEurUsd);
    const usdTrySeries = fillSeriesOnGrid(usdTryRaw, timeGrid, liveUsdTry);

    // Fetch USD price series for each holding in parallel
    const holdingSeriesList = await Promise.all(
      holdings.map(async (h) => {
        const ticker = String(h.ticker).toUpperCase().trim();
        const category = String(h.category).toUpperCase().trim();
        const addedDateStr = new Date(h.addedDate).toISOString().slice(0, 10);
        const livePriceUsd = livePrices[ticker]?.priceUsd || 0;
        const currentPriceUsd =
          livePriceUsd > 0 ? livePriceUsd : Number(h.avgCostUsd) || 0;

        let rawUsdMap = new Map<string, number>();

        if (category === "CASH") {
          if (
            ["USD", "USDT", "USDC", "DAI", "FDUSD", "PYUSD", "USDE"].includes(
              ticker
            )
          ) {
            for (const d of timeGrid) rawUsdMap.set(d, 1.0);
          } else if (
            ticker === "EUR" ||
            ticker === "EURO" ||
            ticker === "EURC"
          ) {
            for (const d of timeGrid) {
              rawUsdMap.set(d, eurUsdSeries.get(d) || liveEurUsd);
            }
          } else if (ticker === "TRY" || ticker === "TL") {
            for (const d of timeGrid) {
              const rate = usdTrySeries.get(d) || liveUsdTry;
              rawUsdMap.set(d, rate > 0 ? 1 / rate : 0.02);
            }
          }
        } else if (category === "CRYPTO") {
          if (PREFER_OKX_BYBIT_GATE_TICKERS.has(ticker)) {
            rawUsdMap = await fetchOkxBybitGateSeries(
              ticker,
              startMs,
              baseFetchInterval
            );
          } else {
            rawUsdMap = await fetchBinanceSeries(
              `${ticker}USDT`,
              startMs,
              baseFetchInterval
            );
            if (rawUsdMap.size === 0) {
              rawUsdMap = await fetchOkxBybitGateSeries(
                ticker,
                startMs,
                baseFetchInterval
              );
            }
          }
        } else if (category === "STOCKS") {
          const { map, currency } = await fetchYahooSeries(
            ticker,
            baseFetchInterval
          );
          for (const [d, p] of map.entries()) {
            const eurRate = eurUsdSeries.get(d) || liveEurUsd;
            rawUsdMap.set(d, currency === "EUR" ? p * eurRate : p);
          }
        } else if (category === "BIST") {
          const cleanBist = ticker.replace(/\.IS$/i, "");
          const { map } = await fetchYahooSeries(
            `${cleanBist}.IS`,
            baseFetchInterval
          );
          for (const [d, pTry] of map.entries()) {
            const tryRate = usdTrySeries.get(d) || liveUsdTry;
            if (tryRate > 0) {
              rawUsdMap.set(d, pTry / tryRate);
            }
          }
        } else if (category === "COMMODITIES") {
          let yahooSym = ticker;
          if (ticker === "PPFB") yahooSym = "PPFB.DE";
          else if (ticker === "PPFD") yahooSym = "PPFD.SG";
          else if (["GOLD", "XAU", "ONS_ALTIN"].includes(ticker))
            yahooSym = "GC=F";
          else if (["SILVER", "XAG", "GUMUS"].includes(ticker))
            yahooSym = "SI=F";
          else if (["BRENT", "UKOIL"].includes(ticker)) yahooSym = "BZ=F";

          let { map, currency } = await fetchYahooSeries(
            yahooSym,
            baseFetchInterval
          );
          if (map.size === 0 && ticker === "PPFD") {
            const fallbackSilver = await fetchYahooSeries(
              "SSLN.MI",
              baseFetchInterval
            );
            map = fallbackSilver.map;
            currency = fallbackSilver.currency;
          }

          for (const [d, p] of map.entries()) {
            const eurRate = eurUsdSeries.get(d) || liveEurUsd;
            rawUsdMap.set(d, currency === "EUR" ? p * eurRate : p);
          }
        }

        const filledUsdSeries = fillSeriesOnGrid(
          rawUsdMap,
          timeGrid,
          currentPriceUsd
        );

        // Pin the final time slot to exact live price
        if (currentPriceUsd > 0 && timeGrid.length > 0) {
          filledUsdSeries.set(timeGrid[timeGrid.length - 1], currentPriceUsd);
        }

        const txEvents = (h.transactions || []).map((t) => ({
          dateOnly: new Date(t.date).toISOString().slice(0, 10),
          type: String(t.type || "BUY").toUpperCase(),
          quantity: Number(t.quantity || 0),
        }));

        return {
          ticker,
          category,
          quantity: h.quantity,
          addedDateStr,
          txEvents,
          series: filledUsdSeries,
        };
      })
    );

    const rawPoints: PortfolioHistoryPoint[] = [];

    for (let i = 0; i < timeGrid.length; i++) {
      const d = timeGrid[i];
      const dateOnly = d.slice(0, 10);
      let cryptoUsd = 0;
      let cashUsd = 0;
      let stocksUsd = 0;
      let commoditiesUsd = 0;
      let bistUsd = 0;

      for (const item of holdingSeriesList) {
        let qtyAtDate = 0;
        if (item.txEvents.length > 0) {
          for (const ev of item.txEvents) {
            if (ev.dateOnly <= dateOnly) {
              if (ev.type === "SELL") {
                qtyAtDate -= ev.quantity;
              } else {
                qtyAtDate += ev.quantity;
              }
            }
          }
          qtyAtDate = Math.max(0, qtyAtDate);
        } else if (item.addedDateStr <= dateOnly) {
          qtyAtDate = item.quantity;
        }

        if (qtyAtDate > 0) {
          const unitPrice = item.series.get(d) || 0;
          const val = qtyAtDate * unitPrice;
          if (item.category === "CRYPTO") cryptoUsd += val;
          else if (item.category === "CASH") cashUsd += val;
          else if (item.category === "STOCKS") stocksUsd += val;
          else if (item.category === "COMMODITIES") commoditiesUsd += val;
          else if (item.category === "BIST") bistUsd += val;
        }
      }

      const totalUsd = Number(
        (cryptoUsd + cashUsd + stocksUsd + commoditiesUsd + bistUsd).toFixed(2)
      );
      const prevClose = i > 0 ? rawPoints[i - 1].totalUsd : totalUsd;
      const openUsd = Number(prevClose.toFixed(2));
      const bodyMax = Math.max(openUsd, totalUsd);
      const bodyMin = Math.min(openUsd, totalUsd);
      const bodySpan = Math.abs(totalUsd - openUsd);
      // Deterministic realistic intrabar wick amplitude based purely on bodySpan
      const seed =
        (d.charCodeAt(d.length - 1) + d.charCodeAt(Math.max(0, d.length - 4)) * 7 + i * 13) %
        10;
      const upperWickPad = bodySpan * (0.2 + seed * 0.03);
      const lowerWickPad = bodySpan * (0.2 + (9 - seed) * 0.03);
      const highUsd = Number((bodyMax + upperWickPad).toFixed(2));
      const lowUsd = Number(Math.max(0, bodyMin - lowerWickPad).toFixed(2));

      rawPoints.push({
        date: d,
        totalUsd,
        openUsd,
        highUsd,
        lowUsd,
        cryptoUsd: Number(cryptoUsd.toFixed(2)),
        cashUsd: Number(cashUsd.toFixed(2)),
        stocksUsd: Number(stocksUsd.toFixed(2)),
        commoditiesUsd: Number(commoditiesUsd.toFixed(2)),
        bistUsd: Number(bistUsd.toFixed(2)),
      });
    }

    const points =
      interval === "1w" || interval === "1M"
        ? downsampleDailyPoints(rawPoints, interval)
        : rawPoints;

    const firstDateStr = points[0]?.date || timeGrid[0] || "";
    const lastDateStr =
      points[points.length - 1]?.date || timeGrid[timeGrid.length - 1] || "";
    const startValueUsd = points[0]?.totalUsd || 0;
    const currentValueUsd = points[points.length - 1]?.totalUsd || 0;
    const netChangeUsd = currentValueUsd - startValueUsd;
    const netChangePct =
      startValueUsd > 0 ? (netChangeUsd / startValueUsd) * 100 : 0;

    let highValueUsd = -Infinity;
    let highDate = firstDateStr;
    let lowValueUsd = Infinity;
    let lowDate = firstDateStr;

    for (const pt of points) {
      if (pt.totalUsd > highValueUsd) {
        highValueUsd = pt.totalUsd;
        highDate = pt.date;
      }
      if (pt.totalUsd < lowValueUsd) {
        lowValueUsd = pt.totalUsd;
        lowDate = pt.date;
      }
    }

    const summary: PortfolioHistorySummary = {
      startDate: firstDateStr,
      endDate: lastDateStr,
      startValueUsd: Number(startValueUsd.toFixed(2)),
      currentValueUsd: Number(currentValueUsd.toFixed(2)),
      netChangeUsd: Number(netChangeUsd.toFixed(2)),
      netChangePct: Number(netChangePct.toFixed(2)),
      highValueUsd: Number(
        (highValueUsd === -Infinity ? 0 : highValueUsd).toFixed(2)
      ),
      highDate,
      lowValueUsd: Number(
        (lowValueUsd === Infinity ? 0 : lowValueUsd).toFixed(2)
      ),
      lowDate,
    };

    const payload = { interval, points, summary };
    historyCacheMap.set(cacheKey, {
      signature,
      timestamp: Date.now(),
      payload,
    });

    return NextResponse.json(payload);
  } catch (error) {
    console.error("GET /api/portfolio/history error:", error);
    return NextResponse.json(
      { error: "Portföy tarihsel değişim verisi hesaplanamadı." },
      { status: 500 }
    );
  }
}
