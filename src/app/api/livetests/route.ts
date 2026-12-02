import { NextRequest, NextResponse } from "next/server";
import fs from "fs";
import path from "path";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import {
  INSTITUTIONAL_PA_STRATEGIES,
  computeTrendAlignment,
  ensureDefaultStrategiesSeeded,
  resolveStrategyProfileForSymbol,
  formatRunStrategyTitle,
} from "@/app/api/backtests/route";
import {
  computeSymbolPaTelemetry,
  SymbolPaTelemetry,
} from "@/lib/pa-engine";

const PROJECT_ROOT = process.cwd();
const DATA_DIR = path.join(PROJECT_ROOT, "data");
const LIVETEST_CONFIG_PATH = path.join(DATA_DIR, "livetest-config.json");
const REGISTRY_PATH = path.join(DATA_DIR, "agent-registry.json");

const MIN15_MS = 15 * 60 * 1000;
const HOUR_MS = 60 * 60 * 1000;
const HOUR4_MS = 4 * HOUR_MS;
const DAY_MS = 24 * HOUR_MS;
const WEEK_MS = 7 * DAY_MS;
const GENESIS_MONDAY_MS = Date.parse("2017-08-21T00:00:00.000Z");

function isFxSpotMarketOpenUtc(ms: number): boolean {
  const d = new Date(ms);
  const day = d.getUTCDay(); // 0=Sun .. 6=Sat
  const hour = d.getUTCHours();
  if (day === 6) return false;
  if (day === 5 && hour >= 22) return false;
  if (day === 0 && hour < 22) return false;
  return true;
}

export interface LivetestEngineConfig {
  enabled: boolean;
  symbols: string[];
  intervalMinutes: number;
  lastSyncAt: string | null;
  lastProcessedCandleTime: Record<string, string>;
  lastTaBotDispatchAt: string | null;
  lastCatchUpStats: {
    syncedCandles: number;
    activatedTrades: number;
    closedTrades: number;
  } | null;
}

const DEFAULT_ENGINE_CONFIG: LivetestEngineConfig = {
  enabled: false,
  symbols: ["BTCUSDT", "EURUSD", "XAUUSD"],
  intervalMinutes: 15,
  lastSyncAt: null,
  lastProcessedCandleTime: {},
  lastTaBotDispatchAt: null,
  lastCatchUpStats: null,
};

function readEngineConfig(): LivetestEngineConfig {
  try {
    if (fs.existsSync(LIVETEST_CONFIG_PATH)) {
      const raw = JSON.parse(fs.readFileSync(LIVETEST_CONFIG_PATH, "utf8"));
      return {
        enabled: Boolean(raw?.enabled),
        symbols:
          Array.isArray(raw?.symbols) && raw.symbols.length > 0
            ? raw.symbols.map((s: any) => String(s).toUpperCase().trim())
            : ["BTCUSDT", "EURUSD", "XAUUSD"],
        intervalMinutes: Number(raw?.intervalMinutes) || 15,
        lastSyncAt: raw?.lastSyncAt ? String(raw.lastSyncAt) : null,
        lastProcessedCandleTime:
          raw?.lastProcessedCandleTime &&
          typeof raw.lastProcessedCandleTime === "object"
            ? raw.lastProcessedCandleTime
            : {},
        lastTaBotDispatchAt: raw?.lastTaBotDispatchAt
          ? String(raw.lastTaBotDispatchAt)
          : null,
        lastCatchUpStats: raw?.lastCatchUpStats || null,
      };
    }
  } catch {
    // Ignore read error and return default
  }
  return { ...DEFAULT_ENGINE_CONFIG };
}

function writeEngineConfig(
  partial: Partial<LivetestEngineConfig>
): LivetestEngineConfig {
  const current = readEngineConfig();
  const next: LivetestEngineConfig = {
    ...current,
    ...partial,
    lastProcessedCandleTime: {
      ...current.lastProcessedCandleTime,
      ...(partial.lastProcessedCandleTime || {}),
    },
  };
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    fs.writeFileSync(
      LIVETEST_CONFIG_PATH,
      JSON.stringify(next, null, 2),
      "utf8"
    );
  } catch (err) {
    console.warn("Failed to write data/livetest-config.json:", err);
  }
  return next;
}

function getTaBotConversationId(): string {
  try {
    if (fs.existsSync(REGISTRY_PATH)) {
      const parsed = JSON.parse(fs.readFileSync(REGISTRY_PATH, "utf8"));
      if (typeof parsed?.["ta-bot"] === "string" && parsed["ta-bot"].trim()) {
        return parsed["ta-bot"].trim();
      }
      const fromAgents = parsed?.agents?.TA_BOT?.conversationId;
      if (typeof fromAgents === "string" && fromAgents.trim()) {
        return fromAgents.trim();
      }
    }
  } catch {
    // Ignore read error
  }
  return "26333d67-5eb8-4f7a-bd1c-c04e17a04e45";
}

async function dispatchLivetestPromptToTaBot(
  prompt: string,
  dryRun = false
): Promise<{
  targetAgentId: string;
  wokenUp: boolean;
  error?: string;
}> {
  const targetAgentId = getTaBotConversationId();
  if (dryRun) {
    return { targetAgentId, wokenUp: false };
  }

  try {
    const req = eval("require") as NodeRequire;
    const wakeScriptPath = path.join(PROJECT_ROOT, "scripts", "wake-agent.js");
    const { wakeAgent } = req(wakeScriptPath);
    const res = await wakeAgent("ta-bot", prompt, { dryRun: false });
    return {
      targetAgentId: res?.cascadeId || targetAgentId,
      wokenUp: Boolean(res?.wokenUp || res?.alreadyRunning),
    };
  } catch (err: any) {
    return {
      targetAgentId,
      wokenUp: false,
      error: err?.message || "Failed to dispatch livetest scan to TA Bot",
    };
  }
}

function round2(val: number): number {
  if (!Number.isFinite(val)) return 0;
  return Math.round(val * 100) / 100;
}

function roundTo(val: number, decimals: number): number {
  const f = Math.pow(10, decimals);
  return Math.round(val * f) / f;
}

function formatLocalDateTime(val?: Date | string | number | null): string {
  if (!val) return "N/A";
  const d = val instanceof Date ? val : new Date(val);
  if (Number.isNaN(d.getTime())) return String(val).slice(0, 16);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(
    d.getHours()
  )}:${pad(d.getMinutes())}`;
}

async function fetchLiveMarket15mBars(
  symbol: string,
  target15mMs: number,
  decimals: number,
  opts?: { missingSlots?: number; startFromMs?: number }
): Promise<
  Array<{
    symbol: string;
    timeframe: string;
    openTime: Date;
    open: number;
    high: number;
    low: number;
    close: number;
    volume: number;
  }>
> {
  const missingSlots = Math.max(8, opts?.missingSlots ?? 16);
  const startFromMs =
    opts?.startFromMs ?? target15mMs - missingSlots * MIN15_MS;

  const barMap = new Map<
    number,
    { open: number; high: number; low: number; close: number; volume: number }
  >();

  if (symbol === "BTCUSDT") {
    try {
      if (missingSlots <= 1000) {
        const limit = Math.min(1000, Math.max(16, missingSlots));
        const url = `https://api.binance.com/api/v3/klines?symbol=BTCUSDT&interval=15m&limit=${limit}`;
        const res = await fetch(url, { signal: AbortSignal.timeout(8000) });
        if (res.ok) {
          const rows = await res.json();
          if (Array.isArray(rows)) {
            for (const k of rows) {
              const openMs = Math.floor(Number(k[0]) / MIN15_MS) * MIN15_MS;
              if (!openMs || openMs > target15mMs) continue;
              const o = roundTo(Number(k[1]), decimals);
              const h = roundTo(Number(k[2]), decimals);
              const l = roundTo(Number(k[3]), decimals);
              const c = roundTo(Number(k[4]), decimals);
              const v = round2(Number(k[5] || 0));
              if (o > 0 && c > 0) {
                barMap.set(openMs, {
                  open: o,
                  high: Math.max(o, h, c),
                  low: Math.min(o, l, c),
                  close: c,
                  volume: v,
                });
              }
            }
          }
        }
      } else {
        let cursorMs = Math.max(
          target15mMs - 60 * DAY_MS,
          startFromMs - 4 * MIN15_MS
        );
        for (let page = 0; page < 8 && cursorMs <= target15mMs; page++) {
          const url = `https://api.binance.com/api/v3/klines?symbol=BTCUSDT&interval=15m&startTime=${cursorMs}&endTime=${
            target15mMs + MIN15_MS
          }&limit=1000`;
          const res = await fetch(url, { signal: AbortSignal.timeout(8000) });
          if (!res.ok) break;
          const rows = await res.json();
          if (!Array.isArray(rows) || rows.length === 0) break;
          let maxOpenMs = cursorMs;
          for (const k of rows) {
            const openMs = Math.floor(Number(k[0]) / MIN15_MS) * MIN15_MS;
            if (!openMs || openMs > target15mMs) continue;
            if (openMs > maxOpenMs) maxOpenMs = openMs;
            const o = roundTo(Number(k[1]), decimals);
            const h = roundTo(Number(k[2]), decimals);
            const l = roundTo(Number(k[3]), decimals);
            const c = roundTo(Number(k[4]), decimals);
            const v = round2(Number(k[5] || 0));
            if (o > 0 && c > 0) {
              barMap.set(openMs, {
                open: o,
                high: Math.max(o, h, c),
                low: Math.min(o, l, c),
                close: c,
                volume: v,
              });
            }
          }
          if (rows.length < 1000 || maxOpenMs <= cursorMs) break;
          cursorMs = maxOpenMs + MIN15_MS;
        }
      }
    } catch {
      // Ignore transient network error
    }
  } else if (symbol === "EURUSD") {
    const parseYahooBars = (yahooPayload: any) => {
      const result = yahooPayload?.chart?.result?.[0];
      const tsList = result?.timestamp || [];
      const quote = result?.indicators?.quote?.[0] || {};
      let added = 0;
      for (let i = 0; i < tsList.length; i++) {
        const tsSec = Number(tsList[i]);
        if (!tsSec) continue;
        const slotMs = Math.floor((tsSec * 1000) / MIN15_MS) * MIN15_MS;
        if (slotMs > target15mMs) continue;
        const o = Number(quote.open?.[i]);
        const h = Number(quote.high?.[i]);
        const l = Number(quote.low?.[i]);
        const c = Number(quote.close?.[i]);
        if (
          Number.isFinite(o) &&
          Number.isFinite(h) &&
          Number.isFinite(l) &&
          Number.isFinite(c) &&
          o > 0 &&
          c > 0
        ) {
          const existing = barMap.get(slotMs);
          if (!existing) {
            barMap.set(slotMs, {
              open: roundTo(o, decimals),
              high: roundTo(Math.max(o, h, c), decimals),
              low: roundTo(Math.min(o, l, c), decimals),
              close: roundTo(c, decimals),
              volume: 18500,
            });
          } else {
            existing.high = roundTo(Math.max(existing.high, h, c), decimals);
            existing.low = roundTo(Math.min(existing.low, l, c), decimals);
            existing.close = roundTo(c, decimals);
          }
          added++;
        }
      }
      return added;
    };

    const period1Sec = Math.floor(
      Math.max(target15mMs - 55 * DAY_MS, startFromMs - 2 * DAY_MS) / 1000
    );
    const period2Sec = Math.floor((target15mMs + HOUR_MS) / 1000);
    const primaryYahooUrl =
      missingSlots <= 80
        ? "https://query1.finance.yahoo.com/v8/finance/chart/EURUSD=X?interval=15m&range=5d"
        : `https://query1.finance.yahoo.com/v8/finance/chart/EURUSD=X?period1=${period1Sec}&period2=${period2Sec}&interval=15m`;

    const [yahooRes, tvRes] = await Promise.allSettled([
      fetch(primaryYahooUrl, {
        headers: {
          "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64)",
        },
        signal: AbortSignal.timeout(8000),
      }).then((r) => (r.ok ? r.json() : null)),
      fetch("https://scanner.tradingview.com/forex/scan", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          symbols: { tickers: ["FX:EURUSD", "OANDA:EURUSD"] },
          columns: ["close", "open|15", "high|15", "low|15", "close|15"],
        }),
        signal: AbortSignal.timeout(8000),
      }).then((r) => (r.ok ? r.json() : null)),
    ]);

    let yahooAdded = 0;
    if (yahooRes.status === "fulfilled" && yahooRes.value) {
      yahooAdded = parseYahooBars(yahooRes.value);
    }
    if (yahooAdded === 0 && missingSlots > 80) {
      try {
        const fallbackRes = await fetch(
          "https://query1.finance.yahoo.com/v8/finance/chart/EURUSD=X?interval=15m&range=1mo",
          {
            headers: {
              "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64)",
            },
            signal: AbortSignal.timeout(8000),
          }
        );
        if (fallbackRes.ok) {
          parseYahooBars(await fallbackRes.json());
        }
      } catch {
        // Ignore fallback error
      }
    }

    if (tvRes.status === "fulfilled" && tvRes.value) {
      const d = tvRes.value?.data?.[0]?.d;
      if (
        Array.isArray(d) &&
        Number.isFinite(Number(d[0])) &&
        Number(d[0]) > 0
      ) {
        const prev = barMap.get(target15mMs);
        if (prev || isFxSpotMarketOpenUtc(target15mMs)) {
          const spotClose = roundTo(Number(d[4] || d[0]), decimals);
          const spotOpen = roundTo(Number(d[1] || spotClose), decimals);
          const spotHigh = roundTo(
            Math.max(spotOpen, spotClose, Number(d[2] || spotClose)),
            decimals
          );
          const spotLow = roundTo(
            Math.min(spotOpen, spotClose, Number(d[3] || spotClose)),
            decimals
          );
          const tvBarAligned =
            !prev || Math.abs(spotOpen - prev.open) / prev.open <= 0.0015;
          barMap.set(target15mMs, {
            open: prev ? prev.open : spotOpen,
            high: prev
              ? roundTo(
                  tvBarAligned
                    ? Math.max(prev.high, spotHigh, spotClose)
                    : Math.max(prev.high, spotClose),
                  decimals
                )
              : spotHigh,
            low: prev
              ? roundTo(
                  tvBarAligned
                    ? Math.min(prev.low, spotLow, spotClose)
                    : Math.min(prev.low, spotClose),
                  decimals
                )
              : spotLow,
            close: spotClose,
            volume: prev ? prev.volume : 19200,
          });
        }
      }
    }
  } else if (symbol === "XAUUSD") {
    const gateLimit = Math.min(1000, Math.max(32, missingSlots));
    const [gateRes, tvRes] = await Promise.allSettled([
      fetch(
        `https://api.gateio.ws/api/v4/spot/candlesticks?currency_pair=XAUT_USDT&interval=15m&limit=${gateLimit}`,
        { signal: AbortSignal.timeout(8000) }
      ).then((r) => (r.ok ? r.json() : null)),
      fetch("https://scanner.tradingview.com/cfd/scan", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          symbols: {
            tickers: ["OANDA:XAUUSD", "TVC:GOLD", "FOREXCOM:XAUUSD"],
          },
          columns: ["close", "open|15", "high|15", "low|15", "close|15"],
        }),
        signal: AbortSignal.timeout(8000),
      }).then((r) => (r.ok ? r.json() : null)),
    ]);

    const parseGateRows = (rows: any[]) => {
      let minSlotMs = Number.POSITIVE_INFINITY;
      for (const r of rows) {
        const slotMs = Math.floor((Number(r[0]) * 1000) / MIN15_MS) * MIN15_MS;
        if (!slotMs || slotMs > target15mMs) continue;
        if (slotMs < minSlotMs) minSlotMs = slotMs;
        // Gate.io v4 candlesticks: [tsSec, quoteVol, close, high, low, open, baseVol]
        const c = Number(r[2]);
        const h = Number(r[3]);
        const l = Number(r[4]);
        const o = Number(r[5]);
        const vol = Math.max(100, Math.round(Number(r[1] || 460000) / 100));
        if (
          Number.isFinite(o) &&
          Number.isFinite(h) &&
          Number.isFinite(l) &&
          Number.isFinite(c) &&
          o > 0 &&
          c > 0
        ) {
          barMap.set(slotMs, {
            open: roundTo(o, decimals),
            high: roundTo(Math.max(o, h, c), decimals),
            low: roundTo(Math.min(o, l, c), decimals),
            close: roundTo(c, decimals),
            volume: vol,
          });
        }
      }
      return minSlotMs;
    };

    let earliestGateMs = Number.POSITIVE_INFINITY;
    if (gateRes.status === "fulfilled" && Array.isArray(gateRes.value)) {
      earliestGateMs = parseGateRows(gateRes.value);
    }

    if (
      missingSlots > 1000 &&
      Number.isFinite(earliestGateMs) &&
      earliestGateMs > startFromMs
    ) {
      let cursorToSec = Math.floor((earliestGateMs - MIN15_MS) / 1000);
      for (
        let page = 0;
        page < 6 && cursorToSec * 1000 >= startFromMs;
        page++
      ) {
        try {
          const olderRes = await fetch(
            `https://api.gateio.ws/api/v4/spot/candlesticks?currency_pair=XAUT_USDT&interval=15m&to=${cursorToSec}&limit=1000`,
            { signal: AbortSignal.timeout(8000) }
          );
          if (!olderRes.ok) break;
          const olderRows = await olderRes.json();
          if (!Array.isArray(olderRows) || olderRows.length === 0) break;
          const minMs = parseGateRows(olderRows);
          if (!Number.isFinite(minMs) || minMs >= cursorToSec * 1000) break;
          cursorToSec = Math.floor((minMs - MIN15_MS) / 1000);
        } catch {
          break;
        }
      }
    }

    if (tvRes.status === "fulfilled" && tvRes.value) {
      const d = tvRes.value?.data?.[0]?.d;
      if (
        Array.isArray(d) &&
        Number.isFinite(Number(d[0])) &&
        Number(d[0]) > 0
      ) {
        const prev = barMap.get(target15mMs);
        if (prev || isFxSpotMarketOpenUtc(target15mMs)) {
          const spotClose = roundTo(Number(d[4] || d[0]), decimals);
          const spotOpen = roundTo(Number(d[1] || spotClose), decimals);
          const spotHigh = roundTo(
            Math.max(spotOpen, spotClose, Number(d[2] || spotClose)),
            decimals
          );
          const spotLow = roundTo(
            Math.min(spotOpen, spotClose, Number(d[3] || spotClose)),
            decimals
          );
          const tvBarAligned =
            !prev || Math.abs(spotOpen - prev.open) / prev.open <= 0.002;
          barMap.set(target15mMs, {
            open: prev ? prev.open : spotOpen,
            high: prev
              ? roundTo(
                  tvBarAligned
                    ? Math.max(prev.high, spotHigh, spotClose)
                    : Math.max(prev.high, spotClose),
                  decimals
                )
              : spotHigh,
            low: prev
              ? roundTo(
                  tvBarAligned
                    ? Math.min(prev.low, spotLow, spotClose)
                    : Math.min(prev.low, spotClose),
                  decimals
                )
              : spotLow,
            close: spotClose,
            volume: prev ? prev.volume : 4800,
          });
        }
      }
    }
  }

  const sortedSlots = Array.from(barMap.keys()).sort((a, b) => a - b);
  return sortedSlots.map((slotMs) => {
    const b = barMap.get(slotMs)!;
    return {
      symbol,
      timeframe: "15m",
      openTime: new Date(slotMs),
      open: b.open,
      high: b.high,
      low: b.low,
      close: b.close,
      volume: b.volume,
    };
  });
}

function inferCategoryFromSymbol(
  symbolRaw?: string | null,
  explicitCategory?: string | null
): string {
  if (explicitCategory && String(explicitCategory).trim()) {
    return String(explicitCategory).toUpperCase().trim();
  }
  const sym = String(symbolRaw || "BTCUSDT")
    .toUpperCase()
    .trim();
  if (
    sym === "EURUSD" ||
    sym === "GBPUSD" ||
    sym === "USDJPY" ||
    sym === "DXY"
  ) {
    return "FOREX";
  }
  if (
    sym === "XAUUSD" ||
    sym === "XAGUSD" ||
    sym === "WTI" ||
    sym === "BRENT"
  ) {
    return "COMMODITIES";
  }
  return "CRYPTO";
}

function computeStopDistancePct(entryPrice: number, slPrice: number): number {
  if (!entryPrice || entryPrice <= 0 || !slPrice || slPrice <= 0) return 0;
  return round2((Math.abs(entryPrice - slPrice) / entryPrice) * 100);
}

let strategiesEnsured = false;
let cachedStrategies: any[] | null = null;
let cachedMarketSyncs: any[] | null = null;
let cachedMarketSyncsAtMs = 0;
let cachedLivePrices: Record<string, number> = {};
let cachedAllTradesDesc: any[] | null = null;
let cachedAllTradesAtMs = 0;
let lastReplayAtMs = 0;

function invalidateTradesCache() {
  cachedAllTradesDesc = null;
  cachedAllTradesAtMs = 0;
  lastReplayAtMs = 0;
}

async function ensureStrategiesAvailable() {
  if (!strategiesEnsured) {
    await ensureDefaultStrategiesSeeded();
    strategiesEnsured = true;
  }
  cachedStrategies = await prisma.backtestStrategy.findMany({
    orderBy: { createdAt: "asc" },
  });
}

let activeSyncPromise: Promise<{
  totalSyncedCandles: number;
  lastProcessedCandleTime: Record<string, string>;
  livePrices: Record<string, number>;
  marketSnapshots: Record<string, any>;
}> | null = null;

/**
 * Step 1: Incrementally syncs missing 15m (and 1h/4h/1d/1w) candles into the shared
 * `MarketCandle` and `MarketDataSync` tables for BTCUSDT, EURUSD, and XAUUSD.
 */
async function syncIncrementalMarketCandles(symbols: string[]): Promise<{
  totalSyncedCandles: number;
  lastProcessedCandleTime: Record<string, string>;
  livePrices: Record<string, number>;
  marketSnapshots: Record<
    string,
    {
      latestClose: number;
      lastCandleIso: string;
      lastCandleLocal: string;
      recent15m: Array<{
        openTime: string;
        open: number;
        high: number;
        low: number;
        close: number;
      }>;
      recent1h: Array<{
        openTime: string;
        open: number;
        high: number;
        low: number;
        close: number;
      }>;
      recent4h: Array<{
        openTime: string;
        open: number;
        high: number;
        low: number;
        close: number;
      }>;
    }
  >;
}> {
  if (activeSyncPromise) {
    return activeSyncPromise;
  }

  activeSyncPromise = (async () => {
    try {
      const nowMs = Date.now();
      const target15mMs = Math.floor(nowMs / MIN15_MS) * MIN15_MS;
      let totalSyncedCandles = 0;
      const lastProcessedCandleTime: Record<string, string> = {};
      const livePrices: Record<string, number> = { ...cachedLivePrices };
      const marketSnapshots: Record<string, any> = {};

      const cleanSymbols = symbols.map((s) => s.toUpperCase().trim());

      // Detect missing 15m slots and 7-day historical gaps per symbol before fetching
      const symbolGapMeta = await Promise.all(
        cleanSymbols.map(async (symbol) => {
          const [last15mCandle, recent7dCount] = await Promise.all([
            prisma.marketCandle.findFirst({
              where: { symbol, timeframe: "15m" },
              orderBy: { openTime: "desc" },
              select: { openTime: true },
            }),
            prisma.marketCandle.count({
              where: {
                symbol,
                timeframe: "15m",
                openTime: { gte: new Date(target15mMs - 7 * DAY_MS) },
              },
            }),
          ]);
          const min7dThreshold = symbol === "BTCUSDT" ? 640 : 400;
          const lastMs = last15mCandle
            ? last15mCandle.openTime.getTime()
            : target15mMs - 10 * DAY_MS;
          const hasHistoricalGap = recent7dCount < min7dThreshold;
          const effectiveLastMs = hasHistoricalGap
            ? Math.min(lastMs, target15mMs - 10 * DAY_MS)
            : lastMs;
          const missingSlots = Math.max(
            8,
            Math.ceil((target15mMs - effectiveLastMs) / MIN15_MS) + 4
          );
          return {
            symbol,
            lastMs,
            recent7dCount,
            hasHistoricalGap,
            effectiveLastMs,
            missingSlots,
          };
        })
      );

      // Fetch all symbols' missing 15m candles in parallel before touching DB
      const fetchedBySymbol = await Promise.all(
        symbolGapMeta.map((meta) => {
          const decimals = meta.symbol === "EURUSD" ? 5 : 2;
          return fetchLiveMarket15mBars(meta.symbol, target15mMs, decimals, {
            missingSlots: meta.missingSlots,
            startFromMs: meta.effectiveLastMs,
          });
        })
      );

      for (let idx = 0; idx < cleanSymbols.length; idx++) {
        const symbol = cleanSymbols[idx];
        const decimals = symbol === "EURUSD" ? 5 : 2;
        const realBars = fetchedBySymbol[idx];

        if (realBars.length > 0) {
          // 1) Safely persist 15m bars without wiping healthy unreturned bars in between
          await prisma.marketCandle.deleteMany({
            where: {
              symbol,
              timeframe: "15m",
              openTime: { in: realBars.map((b) => b.openTime) },
            },
          });
          const created15m = await prisma.marketCandle.createMany({
            data: realBars,
            skipDuplicates: true,
          });
          totalSyncedCandles += created15m.count;

          // 2) Full DB-backed HTF rollup (1h, 4h, 1d, 1w) from Monday 00:00 UTC of synced range
          const firstSyncedMs = realBars[0].openTime.getTime();
          const rollupStartDayMs =
            Math.floor(Math.min(firstSyncedMs, target15mMs - DAY_MS) / DAY_MS) *
            DAY_MS;
          const rollupStartWeekMs =
            GENESIS_MONDAY_MS +
            Math.floor((rollupStartDayMs - GENESIS_MONDAY_MS) / WEEK_MS) *
              WEEK_MS;

          const c15All = await prisma.marketCandle.findMany({
            where: {
              symbol,
              timeframe: "15m",
              openTime: { gte: new Date(rollupStartWeekMs) },
            },
            orderBy: { openTime: "asc" },
          });

          const rolled1h: typeof realBars = [];
          const rolled4h: typeof realBars = [];
          const rolled1d: typeof realBars = [];

          for (const { tf, ms, targetArr } of [
            { tf: "1h", ms: HOUR_MS, targetArr: rolled1h },
            { tf: "4h", ms: HOUR4_MS, targetArr: rolled4h },
            { tf: "1d", ms: DAY_MS, targetArr: rolled1d },
          ]) {
            const grouped = new Map<number, typeof c15All>();
            for (const bar of c15All) {
              const bMs = Math.floor(bar.openTime.getTime() / ms) * ms;
              const arr = grouped.get(bMs) || [];
              arr.push(bar);
              grouped.set(bMs, arr);
            }
            for (const [bMs, bars] of grouped.entries()) {
              if (bars.length === 0) continue;
              const o = bars[0].open;
              const c = bars[bars.length - 1].close;
              let h = bars[0].high;
              let l = bars[0].low;
              let v = 0;
              for (const b of bars) {
                if (b.high > h) h = b.high;
                if (b.low < l) l = b.low;
                v += b.volume;
              }
              targetArr.push({
                symbol,
                timeframe: tf,
                openTime: new Date(bMs),
                open: roundTo(o, decimals),
                high: roundTo(h, decimals),
                low: roundTo(l, decimals),
                close: roundTo(c, decimals),
                volume: round2(v),
              });
            }

            if (targetArr.length > 0) {
              await prisma.marketCandle.deleteMany({
                where: {
                  symbol,
                  timeframe: tf,
                  openTime: { in: targetArr.map((r) => r.openTime) },
                },
              });
              const createdHtf = await prisma.marketCandle.createMany({
                data: targetArr,
                skipDuplicates: true,
              });
              totalSyncedCandles += createdHtf.count;
            }
          }

          // 3) Clean up any legacy non-Monday 1w rows and rebuild Monday-aligned 1w candles from 1d
          const recent1wRows = await prisma.marketCandle.findMany({
            where: {
              symbol,
              timeframe: "1w",
              openTime: { gte: new Date(rollupStartWeekMs - 4 * WEEK_MS) },
            },
            select: { openTime: true },
          });
          const nonMonday1wTimes = recent1wRows
            .filter((r) => r.openTime.getUTCDay() !== 1)
            .map((r) => r.openTime);
          if (nonMonday1wTimes.length > 0) {
            await prisma.marketCandle.deleteMany({
              where: {
                symbol,
                timeframe: "1w",
                openTime: { in: nonMonday1wTimes },
              },
            });
          }

          const recent1dRows = await prisma.marketCandle.findMany({
            where: {
              symbol,
              timeframe: "1d",
              openTime: { gte: new Date(rollupStartWeekMs) },
            },
            orderBy: { openTime: "asc" },
          });
          const weekGrouped = new Map<number, typeof recent1dRows>();
          for (const dBar of recent1dRows) {
            const weekMondayMs =
              GENESIS_MONDAY_MS +
              Math.floor((dBar.openTime.getTime() - GENESIS_MONDAY_MS) / WEEK_MS) *
                WEEK_MS;
            const arr = weekGrouped.get(weekMondayMs) || [];
            arr.push(dBar);
            weekGrouped.set(weekMondayMs, arr);
          }
          for (const [weekMondayMs, dayBars] of weekGrouped.entries()) {
            if (dayBars.length === 0) continue;
            const wOpen = roundTo(dayBars[0].open, decimals);
            const wClose = roundTo(dayBars[dayBars.length - 1].close, decimals);
            let wHigh = dayBars[0].high;
            let wLow = dayBars[0].low;
            let wVol = 0;
            for (const b of dayBars) {
              if (b.high > wHigh) wHigh = b.high;
              if (b.low < wLow) wLow = b.low;
              wVol += b.volume;
            }
            await prisma.marketCandle.upsert({
              where: {
                symbol_timeframe_openTime: {
                  symbol,
                  timeframe: "1w",
                  openTime: new Date(weekMondayMs),
                },
              },
              update: {
                open: wOpen,
                high: roundTo(wHigh, decimals),
                low: roundTo(wLow, decimals),
                close: wClose,
                volume: round2(wVol),
              },
              create: {
                symbol,
                timeframe: "1w",
                openTime: new Date(weekMondayMs),
                open: wOpen,
                high: roundTo(wHigh, decimals),
                low: roundTo(wLow, decimals),
                close: wClose,
                volume: round2(wVol),
              },
            });
          }

          // 4) Update MarketDataSync metadata across all 5 timeframes
          const canonicalSource =
            symbol === "EURUSD"
              ? "INSTITUTIONAL_FX"
              : symbol === "XAUUSD"
              ? "INSTITUTIONAL_SPOT"
              : "BINANCE_SPOT";
          const canonicalCategory = inferCategoryFromSymbol(symbol);
          const syncNow = new Date();

          await Promise.all(
            (["15m", "1h", "4h", "1d", "1w"] as const).map(async (tf) => {
              const [cnt, latestRow, firstRow, existingSync] = await Promise.all([
                prisma.marketCandle.count({ where: { symbol, timeframe: tf } }),
                prisma.marketCandle.findFirst({
                  where: { symbol, timeframe: tf },
                  orderBy: { openTime: "desc" },
                  select: { openTime: true },
                }),
                prisma.marketCandle.findFirst({
                  where: { symbol, timeframe: tf },
                  orderBy: { openTime: "asc" },
                  select: { openTime: true },
                }),
                prisma.marketDataSync.findFirst({
                  where: { symbol, timeframe: tf },
                }),
              ]);
              if (existingSync) {
                await prisma.marketDataSync.update({
                  where: { id: existingSync.id },
                  data: {
                    firstCandleTime:
                      firstRow?.openTime ?? existingSync.firstCandleTime,
                    lastCandleTime:
                      latestRow?.openTime ?? existingSync.lastCandleTime,
                    totalCandles: cnt,
                    lastSyncedAt: syncNow,
                  },
                });
              } else {
                await prisma.marketDataSync.upsert({
                  where: {
                    symbol_timeframe_source: {
                      symbol,
                      timeframe: tf,
                      source: canonicalSource,
                    },
                  },
                  update: {
                    firstCandleTime: firstRow?.openTime ?? null,
                    lastCandleTime: latestRow?.openTime ?? null,
                    totalCandles: cnt,
                    lastSyncedAt: syncNow,
                  },
                  create: {
                    symbol,
                    source: canonicalSource,
                    category: canonicalCategory,
                    timeframe: tf,
                    firstCandleTime: firstRow?.openTime ?? null,
                    lastCandleTime: latestRow?.openTime ?? null,
                    totalCandles: cnt,
                    lastSyncedAt: syncNow,
                  },
                });
              }
            })
          );

          const latestBar =
            c15All.length > 0
              ? c15All[c15All.length - 1]
              : realBars[realBars.length - 1];
          livePrices[symbol] = latestBar.close;
          cachedLivePrices[symbol] = latestBar.close;
          lastProcessedCandleTime[symbol] = latestBar.openTime.toISOString();

          marketSnapshots[symbol] = {
            latestClose: latestBar.close,
            lastCandleIso: formatLocalDateTime(latestBar.openTime),
            lastCandleLocal: formatLocalDateTime(latestBar.openTime),
            recent15m: c15All.slice(-6).map((b) => ({
              openTime: formatLocalDateTime(b.openTime),
              open: b.open,
              high: b.high,
              low: b.low,
              close: b.close,
            })),
            recent1h: rolled1h.slice(-4).map((b) => ({
              openTime: formatLocalDateTime(b.openTime),
              open: b.open,
              high: b.high,
              low: b.low,
              close: b.close,
            })),
            recent4h: rolled4h.slice(-4).map((b) => ({
              openTime: formatLocalDateTime(b.openTime),
              open: b.open,
              high: b.high,
              low: b.low,
              close: b.close,
            })),
          };
        }
      }

      if (totalSyncedCandles > 0) {
        cachedMarketSyncs = null;
        cachedMarketSyncsAtMs = 0;
        lastReplayAtMs = 0; // Invalidate replay cache when new candles are written
      }

      return {
        totalSyncedCandles,
        lastProcessedCandleTime,
        livePrices,
        marketSnapshots,
      };
    } finally {
      activeSyncPromise = null;
    }
  })();

  return activeSyncPromise;
}

/**
 * Step 2: Chronologically replays 15m candles against all PENDING and ACTIVE
 * LivetestTrade records with 1:1 Backtest parity:
 * - SL-First rule on every bar
 * - Scaled entry fills (SCALED_3_TIER [25,50,25], PYRAMID_OTE [10,20,30,40])
 * - Multi-stage partial TPs (TP1 -> SL=BE, TP2 -> SL=TP1, TP3) from partialTpRuleJson
 * - Symmetric Counter-Trend 0.5x risk multiplier on both wins and losses
 */
async function replayPendingAndActiveLivetestTrades(): Promise<{
  activatedTrades: number;
  closedTrades: number;
  updatedTradeIds: string[];
}> {
  const [openTrades, allStrats] = await Promise.all([
    prisma.livetestTrade.findMany({
      where: {
        status: { in: ["PENDING", "ACTIVE"] },
      },
      orderBy: [{ signalTime: "asc" }, { tradeIndex: "asc" }],
    }),
    prisma.backtestStrategy.findMany(),
  ]);

  const stratByCode = new Map<string, (typeof allStrats)[number]>();
  for (const s of allStrats) {
    stratByCode.set(s.strategyCode, s);
  }

  let activatedTrades = 0;
  let closedTrades = 0;
  const updatedTradeIds: string[] = [];

  for (const t of openTrades) {
    const sym = t.symbol.toUpperCase();
    const strat = stratByCode.get(t.strategyCode);
    const partialRoot = (strat?.partialTpRuleJson || {}) as Record<string, any>;
    const overridesMap =
      partialRoot.symbolOverrides &&
      typeof partialRoot.symbolOverrides === "object"
        ? (partialRoot.symbolOverrides as Record<string, any>)
        : null;
    const hasAnySymbolOverrides = Boolean(
      overridesMap && Object.keys(overridesMap).length > 0
    );
    const symOverride =
      overridesMap &&
      overridesMap[sym] &&
      typeof overridesMap[sym] === "object" &&
      overridesMap[sym].optimized !== false
        ? (overridesMap[sym] as Record<string, any>)
        : null;
    const partialCfg: Record<string, any> = symOverride
      ? symOverride
      : hasAnySymbolOverrides
      ? {
          tp1_pct: 50,
          tp2_pct: 50,
          move_sl_to_be_at_tp1: true,
          move_sl_to_tp1_at_tp2: true,
        }
      : partialRoot;

    const alignment =
      t.trendAlignment || computeTrendAlignment(t.marketTrend, t.direction);
    const rawCtMult = Number(
      symOverride?.counterTrendRiskMultiplier ??
        (hasAnySymbolOverrides ? 0.5 : strat?.counterTrendRiskMultiplier ?? 0.5)
    );
    const ctMult =
      alignment === "COUNTER_TREND"
        ? rawCtMult > 0
          ? rawCtMult
          : 0.5
        : 1.0;

    const rawStartMs =
      t.status === "ACTIVE" && t.entryTime
        ? Math.min(t.entryTime.getTime(), t.signalTime.getTime())
        : t.signalTime.getTime();
    const scanFromMs = Math.floor(rawStartMs / MIN15_MS) * MIN15_MS;

    const candlesFromSignal = await prisma.marketCandle.findMany({
      where: {
        symbol: sym,
        timeframe: "15m",
        openTime: { gte: new Date(scanFromMs) },
      },
      orderBy: { openTime: "asc" },
    });
    const latestCandle =
      candlesFromSignal.length > 0
        ? candlesFromSignal[candlesFromSignal.length - 1]
        : await prisma.marketCandle.findFirst({
            where: {
              symbol: sym,
              timeframe: "15m",
            },
            orderBy: { openTime: "desc" },
          });

    const candles =
      candlesFromSignal.length > 0
        ? candlesFromSignal
        : latestCandle
        ? [latestCandle]
        : [];

    if (candles.length === 0) continue;

    let curStatus = t.status;
    let curOutcome = t.outcome;
    let curEntryTime: Date | null = t.entryTime;
    let curExitTime: Date | null = t.exitTime;
    let curExitPrice: number | null = t.exitPrice;
    let curExitReason = t.exitReason;
    let curRealizedR = t.realizedR;
    let curMaeR: number | null = null;
    let curMfeR: number | null = null;
    let curBarsHeld = 0;
    let curSlPrice = t.slPrice;
    let tp1Hit = false;
    let tp2Hit = false;
    let realizedPartialR = 0;
    let remainingPosFrac = 1.0;
    let changed = false;

    const isLong = t.direction.toUpperCase() === "LONG";
    const riskDist =
      Math.abs(t.entryPrice - t.slPrice) > 0
        ? Math.abs(t.entryPrice - t.slPrice)
        : t.entryPrice * 0.005;

    // Multi-stage partial TP config from symbol-resolved partialCfg
    const tp1Weight = Number(partialCfg.tp1_pct ?? 50) / 100;
    const tp2Weight = Number(partialCfg.tp2_pct ?? 50) / 100;
    const moveSlToBeAtTp1 = partialCfg.move_sl_to_be_at_tp1 !== false;
    const moveSlToTp1AtTp2 = partialCfg.move_sl_to_tp1_at_tp2 !== false;

    // Build scaled tiers if SCALED_3_TIER or PYRAMID_OTE (using strategy scalingRuleJson if available)
    const scalingCfg = (symOverride?.scalingRuleJson ||
      strat?.scalingRuleJson ||
      {}) as Record<string, any>;
    const entryModeUpper = String(
      t.entryMode || scalingCfg.mode || "SINGLE_LIMIT"
    ).toUpperCase();
    const scaledTiers: Array<{
      tier: number;
      price: number;
      weight: number;
      filled: boolean;
    }> = [];

    if (Array.isArray(t.scaledFillsJson) && (t.scaledFillsJson as any[]).length > 0) {
      for (let i = 0; i < (t.scaledFillsJson as any[]).length; i++) {
        const rawT = (t.scaledFillsJson as any[])[i];
        const p = Number(rawT?.price ?? t.entryPrice);
        const w = Number(rawT?.weight ?? rawT?.pct ?? 100) / 100;
        scaledTiers.push({
          tier: i + 1,
          price: p,
          weight: w > 0 && w <= 1 ? w : 1 / (t.scaledFillsJson as any[]).length,
          filled: Boolean(rawT?.filled),
        });
      }
    } else if (entryModeUpper === "SCALED_3_TIER") {
      const weights = Array.isArray(scalingCfg.weights)
        ? scalingCfg.weights.map(Number)
        : [0.25, 0.5, 0.25];
      const offsets = Array.isArray(scalingCfg.offsets)
        ? scalingCfg.offsets.map(Number)
        : [-0.25, 0, 0.25];
      for (let i = 0; i < weights.length; i++) {
        const off = offsets[i] ?? 0;
        const p = isLong
          ? t.entryPrice - off * riskDist * 0.5
          : t.entryPrice + off * riskDist * 0.5;
        scaledTiers.push({ tier: i + 1, price: p, weight: weights[i], filled: false });
      }
    } else if (entryModeUpper === "PYRAMID_OTE") {
      const weights = Array.isArray(scalingCfg.weights)
        ? scalingCfg.weights.map(Number)
        : [0.1, 0.2, 0.3, 0.4];
      const offsets = Array.isArray(scalingCfg.offsets)
        ? scalingCfg.offsets.map(Number)
        : [-0.2, 0, 0.15, 0.3];
      for (let i = 0; i < weights.length; i++) {
        const off = offsets[i] ?? 0;
        const p = isLong
          ? t.entryPrice - off * riskDist * 0.6
          : t.entryPrice + off * riskDist * 0.6;
        scaledTiers.push({ tier: i + 1, price: p, weight: weights[i], filled: false });
      }
    } else {
      scaledTiers.push({ tier: 1, price: t.entryPrice, weight: 1.0, filled: t.status === "ACTIVE" });
    }

    const triggerEntryPrice = isLong
      ? Math.max(t.entryPrice, ...scaledTiers.map((x) => x.price))
      : Math.min(t.entryPrice, ...scaledTiers.map((x) => x.price));

    const partialExitsLog: Array<Record<string, any>> = [];

    for (const c of candles) {
      let justActivatedOnThisBar = false;

      if (curStatus === "PENDING") {
        if (isLong) {
          // 1) SL-First / Invalidation while PENDING
          if (c.low <= t.slPrice || c.close <= t.slPrice) {
            curStatus = "CLOSED";
            curOutcome = "LOSS";
            curExitReason = "SL_HIT";
            curRealizedR = round2(-1.0 * ctMult);
            curExitPrice = t.slPrice;
            curEntryTime = curEntryTime || c.openTime;
            curExitTime = c.openTime;
            curMaeR = -1.0;
            closedTrades++;
            changed = true;
            break;
          }
          // 2) Target reached without filling entry
          if (t.tpPrice > 0 && c.high >= t.tpPrice && c.low > triggerEntryPrice) {
            curStatus = "CANCELED";
            curOutcome = "CANCELED";
            curExitReason = "TARGET_HIT_UNFILLED";
            curExitTime = c.openTime;
            changed = true;
            break;
          }
          // 3) Entry triggered
          if (c.low <= triggerEntryPrice || c.close <= triggerEntryPrice) {
            curStatus = "ACTIVE";
            curEntryTime = c.openTime;
            justActivatedOnThisBar = true;
            activatedTrades++;
            changed = true;
          }
        } else {
          // SHORT PENDING
          if (c.high >= t.slPrice || c.close >= t.slPrice) {
            curStatus = "CLOSED";
            curOutcome = "LOSS";
            curExitReason = "SL_HIT";
            curRealizedR = round2(-1.0 * ctMult);
            curExitPrice = t.slPrice;
            curEntryTime = curEntryTime || c.openTime;
            curExitTime = c.openTime;
            curMaeR = -1.0;
            closedTrades++;
            changed = true;
            break;
          }
          if (t.tpPrice > 0 && c.low <= t.tpPrice && c.high < triggerEntryPrice) {
            curStatus = "CANCELED";
            curOutcome = "CANCELED";
            curExitReason = "TARGET_HIT_UNFILLED";
            curExitTime = c.openTime;
            changed = true;
            break;
          }
          if (c.high >= triggerEntryPrice || c.close >= triggerEntryPrice) {
            curStatus = "ACTIVE";
            curEntryTime = c.openTime;
            justActivatedOnThisBar = true;
            activatedTrades++;
            changed = true;
          }
        }
      }

      if (curStatus === "ACTIVE") {
        const entrySlotMs = curEntryTime
          ? Math.floor(curEntryTime.getTime() / MIN15_MS) * MIN15_MS
          : scanFromMs;
        if (!justActivatedOnThisBar && c.openTime.getTime() < entrySlotMs) {
          continue;
        }
        const isEntryBar =
          justActivatedOnThisBar || c.openTime.getTime() === entrySlotMs;
        curBarsHeld++;
        changed = true;

        // Update scaled tier fills
        for (const tier of scaledTiers) {
          if (!tier.filled) {
            if (isLong && c.low <= tier.price) tier.filled = true;
            if (!isLong && c.high >= tier.price) tier.filled = true;
          }
        }
        const filledWeight = Math.min(
          1.0,
          Math.max(
            0.25,
            scaledTiers
              .filter((x) => x.filled)
              .reduce((acc, x) => acc + x.weight, 0) || 1.0
          )
        );

        const barAdverseR = isLong
          ? round2((c.low - t.entryPrice) / riskDist)
          : round2((t.entryPrice - c.high) / riskDist);
        const favRefPrice = isEntryBar
          ? c.close
          : isLong
          ? c.high
          : c.low;
        const barFavorableR = isLong
          ? round2((favRefPrice - t.entryPrice) / riskDist)
          : round2((t.entryPrice - favRefPrice) / riskDist);

        curMaeR =
          curMaeR === null
            ? Math.min(0, barAdverseR)
            : round2(Math.min(curMaeR, barAdverseR));
        curMfeR =
          curMfeR === null
            ? Math.max(0, barFavorableR)
            : round2(Math.max(curMfeR, barFavorableR));

        if (isLong) {
          // SL-First check
          if (c.low <= curSlPrice || c.close <= curSlPrice) {
            curStatus = "CLOSED";
            curExitPrice = curSlPrice;
            curExitTime = c.openTime;
            const stopLegR =
              ((curSlPrice - t.entryPrice) / riskDist) * remainingPosFrac;
            const totalRawR = (realizedPartialR + stopLegR) * filledWeight;
            curRealizedR = round2(totalRawR * ctMult);
            curExitReason = tp2Hit
              ? "TP2_TRAIL_SL"
              : tp1Hit
              ? "TP1_BE"
              : "SL_HIT";
            curOutcome =
              curRealizedR > 0 ? "WIN" : curRealizedR === 0 ? "BE" : "LOSS";
            if (!tp1Hit) {
              curMaeR = curMaeR === null ? -1.0 : Math.min(curMaeR, -1.0);
            }
            closedTrades++;
            break;
          }
          // Conservative entry-bar rule: only check TP1/TP2/TP on bars strictly after entry bar
          if (!isEntryBar) {
            if (!tp1Hit && t.tp1Price && c.high >= t.tp1Price) {
              tp1Hit = true;
              if (moveSlToBeAtTp1) curSlPrice = t.entryPrice;
              const legW = Math.min(remainingPosFrac, tp1Weight);
              const legR = ((t.tp1Price - t.entryPrice) / riskDist) * legW;
              realizedPartialR += legR;
              remainingPosFrac = round2(Math.max(0, remainingPosFrac - legW));
              partialExitsLog.push({
                stage: "TP1",
                price: t.tp1Price,
                weight: legW,
                r: round2(legR),
                time: c.openTime.toISOString(),
              });
            }
            if (!tp2Hit && t.tp2Price && t.tp3Price && c.high >= t.tp2Price) {
              tp2Hit = true;
              if (moveSlToTp1AtTp2 && t.tp1Price) curSlPrice = t.tp1Price;
              const legW = Math.min(remainingPosFrac, tp2Weight);
              const legR = ((t.tp2Price - t.entryPrice) / riskDist) * legW;
              realizedPartialR += legR;
              remainingPosFrac = round2(Math.max(0, remainingPosFrac - legW));
              partialExitsLog.push({
                stage: "TP2",
                price: t.tp2Price,
                weight: legW,
                r: round2(legR),
                time: c.openTime.toISOString(),
              });
            }
            if (t.tpPrice > 0 && c.high >= t.tpPrice) {
              curStatus = "CLOSED";
              curExitPrice = t.tpPrice;
              curExitTime = c.openTime;
              curExitReason = "TP_HIT";
              const finalLegR =
                ((t.tpPrice - t.entryPrice) / riskDist) * remainingPosFrac;
              const totalRawR = (realizedPartialR + finalLegR) * filledWeight;
              curRealizedR = round2(totalRawR * ctMult);
              curOutcome = "WIN";
              closedTrades++;
              break;
            }
          }
        } else {
          // SHORT SL-First check
          if (c.high >= curSlPrice || c.close >= curSlPrice) {
            curStatus = "CLOSED";
            curExitPrice = curSlPrice;
            curExitTime = c.openTime;
            const stopLegR =
              ((t.entryPrice - curSlPrice) / riskDist) * remainingPosFrac;
            const totalRawR = (realizedPartialR + stopLegR) * filledWeight;
            curRealizedR = round2(totalRawR * ctMult);
            curExitReason = tp2Hit
              ? "TP2_TRAIL_SL"
              : tp1Hit
              ? "TP1_BE"
              : "SL_HIT";
            curOutcome =
              curRealizedR > 0 ? "WIN" : curRealizedR === 0 ? "BE" : "LOSS";
            if (!tp1Hit) {
              curMaeR = curMaeR === null ? -1.0 : Math.min(curMaeR, -1.0);
            }
            closedTrades++;
            break;
          }
          if (!isEntryBar) {
            if (!tp1Hit && t.tp1Price && c.low <= t.tp1Price) {
              tp1Hit = true;
              if (moveSlToBeAtTp1) curSlPrice = t.entryPrice;
              const legW = Math.min(remainingPosFrac, tp1Weight);
              const legR = ((t.entryPrice - t.tp1Price) / riskDist) * legW;
              realizedPartialR += legR;
              remainingPosFrac = round2(Math.max(0, remainingPosFrac - legW));
              partialExitsLog.push({
                stage: "TP1",
                price: t.tp1Price,
                weight: legW,
                r: round2(legR),
                time: c.openTime.toISOString(),
              });
            }
            if (!tp2Hit && t.tp2Price && t.tp3Price && c.low <= t.tp2Price) {
              tp2Hit = true;
              if (moveSlToTp1AtTp2 && t.tp1Price) curSlPrice = t.tp1Price;
              const legW = Math.min(remainingPosFrac, tp2Weight);
              const legR = ((t.entryPrice - t.tp2Price) / riskDist) * legW;
              realizedPartialR += legR;
              remainingPosFrac = round2(Math.max(0, remainingPosFrac - legW));
              partialExitsLog.push({
                stage: "TP2",
                price: t.tp2Price,
                weight: legW,
                r: round2(legR),
                time: c.openTime.toISOString(),
              });
            }
            if (t.tpPrice > 0 && c.low <= t.tpPrice) {
              curStatus = "CLOSED";
              curExitPrice = t.tpPrice;
              curExitTime = c.openTime;
              curExitReason = "TP_HIT";
              const finalLegR =
                ((t.entryPrice - t.tpPrice) / riskDist) * remainingPosFrac;
              const totalRawR = (realizedPartialR + finalLegR) * filledWeight;
              curRealizedR = round2(totalRawR * ctMult);
              curOutcome = "WIN";
              closedTrades++;
              break;
            }
          }
        }
      }
    }

    // Final safety guarantee against latest live candle price
    if (latestCandle && (curStatus === "ACTIVE" || curStatus === "PENDING")) {
      if (isLong) {
        if (latestCandle.close <= curSlPrice || latestCandle.low <= curSlPrice) {
          curStatus = "CLOSED";
          curExitPrice = curSlPrice;
          curEntryTime = curEntryTime || latestCandle.openTime;
          curExitTime = latestCandle.openTime;
          curExitReason = tp1Hit ? "TP1_BE" : "SL_HIT";
          curRealizedR = tp1Hit
            ? round2(realizedPartialR * ctMult)
            : round2(-1.0 * ctMult);
          curOutcome =
            curRealizedR > 0 ? "WIN" : curRealizedR === 0 ? "BE" : "LOSS";
          curMaeR = curMaeR === null ? -1.0 : Math.min(curMaeR, -1.0);
          closedTrades++;
          changed = true;
        } else if (
          curStatus === "PENDING" &&
          (latestCandle.close <= triggerEntryPrice ||
            latestCandle.low <= triggerEntryPrice)
        ) {
          curStatus = "ACTIVE";
          curEntryTime = latestCandle.openTime;
          activatedTrades++;
          changed = true;
        }
      } else {
        if (
          latestCandle.close >= curSlPrice ||
          latestCandle.high >= curSlPrice
        ) {
          curStatus = "CLOSED";
          curExitPrice = curSlPrice;
          curEntryTime = curEntryTime || latestCandle.openTime;
          curExitTime = latestCandle.openTime;
          curExitReason = tp1Hit ? "TP1_BE" : "SL_HIT";
          curRealizedR = tp1Hit
            ? round2(realizedPartialR * ctMult)
            : round2(-1.0 * ctMult);
          curOutcome =
            curRealizedR > 0 ? "WIN" : curRealizedR === 0 ? "BE" : "LOSS";
          curMaeR = curMaeR === null ? -1.0 : Math.min(curMaeR, -1.0);
          closedTrades++;
          changed = true;
        } else if (
          curStatus === "PENDING" &&
          (latestCandle.close >= triggerEntryPrice ||
            latestCandle.high >= triggerEntryPrice)
        ) {
          curStatus = "ACTIVE";
          curEntryTime = latestCandle.openTime;
          activatedTrades++;
          changed = true;
        }
      }
    }

    const hasActualChange =
      changed &&
      (curStatus !== t.status ||
        curOutcome !== t.outcome ||
        curExitReason !== t.exitReason ||
        curExitPrice !== t.exitPrice ||
        curRealizedR !== t.realizedR ||
        curMaeR !== t.maeR ||
        curMfeR !== t.mfeR ||
        curBarsHeld !== t.barsHeld ||
        (curEntryTime?.getTime() ?? null) !==
          (t.entryTime?.getTime() ?? null) ||
        (curExitTime?.getTime() ?? null) !== (t.exitTime?.getTime() ?? null));

    if (hasActualChange) {
      const riskPct = Number(t.riskPerTradePct || 1.0);
      const nextPnlPct = round2(riskPct * curRealizedR);
      const nextPnlUsd = round2(10000 * (riskPct / 100) * curRealizedR);

      await prisma.livetestTrade.update({
        where: { id: t.id },
        data: {
          status: curStatus,
          outcome: curOutcome,
          entryTime: curEntryTime,
          exitTime: curExitTime,
          exitPrice: curExitPrice,
          exitReason: curExitReason,
          realizedR: curRealizedR,
          pnlPct: nextPnlPct,
          pnlUsd: nextPnlUsd,
          maeR: curMaeR,
          mfeR: curMfeR,
          barsHeld: curBarsHeld,
          scaledFillsJson:
            scaledTiers.length > 1
              ? (scaledTiers as unknown as Prisma.InputJsonValue)
              : undefined,
          partialExitsJson:
            partialExitsLog.length > 0
              ? (partialExitsLog as unknown as Prisma.InputJsonValue)
              : undefined,
        },
      });
      updatedTradeIds.push(t.id);
      cachedAllTradesDesc = null;
    }
  }

  return {
    activatedTrades,
    closedTrades,
    updatedTradeIds,
  };
}

async function buildTaLivetestScanPrompt(params: {
  reason: string;
  symbols: string[];
  marketSnapshots: Record<string, any>;
  catchUpStats: {
    syncedCandles: number;
    activatedTrades: number;
    closedTrades: number;
  };
  openTrades: any[];
  strategies: any[];
}): Promise<string> {
  const {
    reason,
    symbols,
    marketSnapshots,
    catchUpStats,
    openTrades,
    strategies,
  } = params;

  const localNowStr = formatLocalDateTime(new Date());

  const telemetries = await Promise.all(
    symbols.map((sym) => computeSymbolPaTelemetry(sym))
  );
  const telemetryBySymbol = new Map<string, SymbolPaTelemetry>();
  for (const tm of telemetries) {
    telemetryBySymbol.set(tm.symbol, tm);
  }

  const snapshotLines = symbols
    .map((sym) => {
      const snap = marketSnapshots[sym] || {};
      const tm = telemetryBySymbol.get(sym.toUpperCase());
      const last4h = JSON.stringify(snap.recent4h || []);
      const last1h = JSON.stringify(snap.recent1h || []);
      const last15m = JSON.stringify(snap.recent15m || []);
      const lastCandleStr = snap.lastCandleLocal || snap.lastCandleIso || "N/A";

      const paDetails = tm
        ? `- Kurumsal Açılışlar & Önceki Dönem Likiditesi: YO=${tm.YO} (aboveYO=${tm.aboveYO}) | MO=${tm.MO} (aboveMO=${tm.aboveMO}) | WO=${tm.WO} (aboveWO=${tm.aboveWO}) | DO=${tm.DO} | PWH=${tm.PWH} | PWL=${tm.PWL} | PDH=${tm.PDH} | PDL=${tm.PDL}
- Monday Range (${tm.mondayRange.mondayDate} | Gün: ${tm.dayOfWeek} | TUE-THU Penceresi: ${tm.mondayRange.isTueThuWindow}): High=${tm.mondayRange.mondayHigh}, Low=${tm.mondayRange.mondayLow}, EQ=${tm.mondayRange.mondayEq}, Dev(-0.114/-0.214)=[${tm.mondayRange.devBelow114}, ${tm.mondayRange.devBelow214}], Dev(+1.114/+1.214)=[${tm.mondayRange.devAbove114}, ${tm.mondayRange.devAbove214}], MondaySweep=${tm.mondayRange.mondaySweepSide} (Reclaimed=${tm.mondayRange.mondayReclaimed}), PrevWeekSweep=${tm.mondayRange.prevWeekSweepSide} (Reclaimed=${tm.mondayRange.prevWeekReclaimed})
- 60-Bar Logaritmik Range & Çeyrek Konumu (rangeQuarter):
  * 4H Range: Low=${tm.range4h.rangeLow}, EQ=${tm.range4h.rangeEq}, High=${tm.range4h.rangeHigh}, rangePos=${tm.range4h.rangePos}, rangeQuarter=${tm.range4h.rangeQuarter}
  * 1D Range: Low=${tm.range1d.rangeLow}, EQ=${tm.range1d.rangeEq}, High=${tm.range1d.rangeHigh}, rangePos=${tm.range1d.rangePos}, rangeQuarter=${tm.range1d.rangeQuarter}
  * 1H Range: Low=${tm.range1h.rangeLow}, EQ=${tm.range1h.rangeEq}, High=${tm.range1h.rangeHigh}, rangePos=${tm.range1h.rangePos}, rangeQuarter=${tm.range1h.rangeQuarter}
- 4-Mum Kuralı Market Structure & Dinamik SMA: 1D=${tm.htfTrend1d} (50D SMA=${tm.sma50_1d}, 200D SMA=${tm.sma200_1d}) | 4H=${tm.htfTrend4h} (100x4H SMA=${tm.sma100_4h}) | 1H=${tm.htfTrend1h} | 15m=${tm.ltfTrend15m} | msbBreakType=${tm.msbBreakType} | reclaimDepth=${tm.reclaimDepth}
- Logaritmik Fibonacci (4H) & S/R Flip Mesafesi (srGapPct): 0.382=${tm.logFib4h.fib0382} | 0.50=${tm.logFib4h.fib0500} | 0.618=${tm.logFib4h.fib0618} | 0.66=${tm.logFib4h.fib0660} | 0.705=${tm.logFib4h.fib0705} | 0.786=${tm.logFib4h.fib0786} | 1.272=${tm.logFib4h.ext1272} | 1.618=${tm.logFib4h.ext1618} | srGapPct=${tm.srGapPct}% (isTightSrFlip=${tm.isTightSrFlip}, nearestSR=${tm.nearestSrLevel})
- Aktif POI & RSI(14): UntestedOB=${tm.pois.untestedObCount}, ActiveFVG=${tm.pois.activeFvgCount}, 1H_IC=${JSON.stringify(tm.pois.icZone1h)}, EQH=${tm.pois.eqhClusterPrice}, EQL=${tm.pois.eqlClusterPrice}, 15m_SFP=${tm.pois.sfpDetected15m} (ConfirmBar=${tm.pois.sfpConfirmationBarClosed}), FakeMSB=${tm.pois.fakeMsbDetected15m}, RSI(4H/1H/15m)=[${tm.rsi14_4h}/${tm.rsi14_1h}/${tm.rsi14_15m}] (${tm.rsiDivergence})
- 10 Strateji Canlı Uygunluk Matrisi (${sym}):
${tm.strategyEvaluations
  .map(
    (ev) =>
      `  * [${ev.status}] ${ev.strategyCode}: ${ev.reason} | Aday Setup: ${JSON.stringify(ev.candidateSetup)}`
  )
  .join("\n")}`
        : "";

      return `### ${sym} (Güncel Kapanış: ${snap.latestClose || tm?.currentPrice} | Son 15m Mum: ${lastCandleStr})
${paDetails}
- Son 4H Mumlar: ${last4h}
- Son 1H Mumlar: ${last1h}
- Son 15m Mumlar: ${last15m}`;
    })
    .join("\n\n");

  const openTradesText =
    openTrades.length > 0
      ? openTrades
          .map(
            (t) =>
              `- [${t.status}] #${t.tradeIndex} ${t.symbol} ${t.direction} (${t.strategyCode} | Trend: ${t.marketTrend} -> ${t.trendAlignment} | Quarter: ${t.rangeQuarter}) | Signal: ${formatLocalDateTime(t.signalTime)} | Entry: ${t.entryPrice}, SL: ${t.slPrice} (SL%=${t.stopDistancePct}%), TP1: ${t.tp1Price}, TP2: ${t.tp2Price}, TP: ${t.tpPrice} (ID: ${t.id})`
          )
          .join("\n")
      : "- Şu anda bekleyen (PENDING) veya açık (ACTIVE) LivetestTrade kaydı bulunmuyor.";

  const strategySummaryText = strategies
    .map((s) => {
      const scalingRaw = (s.scalingRuleJson || {}) as Record<string, any>;
      const optSyms =
        scalingRaw.symbolOverrides &&
        typeof scalingRaw.symbolOverrides === "object"
          ? Object.keys(scalingRaw.symbolOverrides)
          : [];
      const optTag =
        optSyms.length > 0
          ? `Optimize Edilmiş Semboller: [${optSyms.join(", ")}] — Diğer semboller (EURUSD, XAUUSD vb.) ZORUNLU Base / Ham Profil (1.50R TP1 / 2.50R TP2, strategyName sonu "(Base / Ham)") ile çalışır!`
          : "Tüm semboller Base / Ham Profil (1.50R TP1 / 2.50R TP2) ile çalışır.";
      return `### [${s.strategyCode}] ${s.name}
- Sembol İzolasyon Durumu: ${optTag}
- Zaman Dilimleri: HTF ${s.htfTimeframe} / LTF ${s.ltfTimeframe} / mLTF ${s.mltfTimeframe || "15m"}
- Piyasa Rejim Filtresi (marketRegimeFilter): ${s.marketRegimeFilter} | Onay Zorunluluğu (confirmationRequirement): ${s.confirmationRequirement}
- Counter-Trend İzni (allowCounterTrend): ${s.allowCounterTrend} | Simetrik Counter-Trend Risk Çarpanı (counterTrendRiskMultiplier): ${s.counterTrendRiskMultiplier}x
- Kademeli Giriş (scalingRuleJson): ${JSON.stringify(s.scalingRuleJson || null)}
- Parçalı Kar Al (partialTpRuleJson): ${JSON.stringify(s.partialTpRuleJson || null)}
- Giriş Kuralları (entryRules):
${s.entryRules}
- Çıkış & Risk Kuralları (exitRules):
${s.exitRules}`;
    })
    .join("\n\n");

  return `[WEB APP] LIVETEST_SCAN
Görev: \`.agents/skills/role-ta-bot/SKILL.md\` Bölüm 11, \`.agents/skills/role-ta-bot/references/tradersf_master_playbook.md\` ve \`.agents/skills/role-ta-bot/references/backtest_pa_requirements.md\` (v2 kurumsal optimizasyon kuralları) uyarınca ortak \`MarketCandle\` veritabanındaki \`BTCUSDT\`, \`EURUSD\` ve \`XAUUSD\` güncel mum yapılarını incele. Gerekirse \`node .agents/skills/role-ta-bot/scripts/livetest_pa_scanner.js\` komutunu çalıştırarak tüm 10 stratejinin canlı telemetrisini doğrula ve **Backtest ile 1:1 aynı kural motorunu uygulayarak** \`LivetestTrade\` (TA Bot Trading Journal) tablosunu güncelle.

1. TETİKLEME & KRONOLOJİK CATCH-UP ÖZETİ (${reason}):
- Güncel Yerel Sistem Saati: ${localNowStr}
- İzlenen Semboller: ${symbols.join(", ")}
- Ortak \`MarketCandle\` Veritabanına Eklenen Yeni Mum Sayısı: ${catchUpStats.syncedCandles}
- Kronolojik Replay ile Aktifleşen (PENDING -> ACTIVE) İşlem: ${catchUpStats.activatedTrades}
- Kronolojik Replay ile Kapanan (TP/SL -> CLOSED) İşlem: ${catchUpStats.closedTrades}

2. GÜNCEL PİYASA, KURUMSAL PA TELEMETRİSİ & 10-STRATEJİ CANLI UYGUNLUK MATRİSİ (\`MarketCandle\` — BTCUSDT, EURUSD, XAUUSD):
${snapshotLines}

3. MEVCUT AÇIK & BEKLEYEN LIVETEST İŞLEMLERİ (\`LivetestTrade\`):
${openTradesText}

4. AKTİF KURUMSAL PA STRATEJİ HAVUZU VE TAM KURAL SETİ (\`BacktestStrategy\` — 10 Strateji v2):
${strategySummaryText}

5. TA BOT LIVETEST KARAR VE PLAYBOOK KURAL KAPISI (HTTP 422 GATE) TALİMATI:
1) Yukarıdaki 10 Strateji Canlı Uygunluk Matrisini (\`ELIGIBLE\` / \`WAITING\`) ve \`node .agents/skills/role-ta-bot/scripts/livetest_pa_scanner.js\` çıktısını kontrol et.
2) Mevcut \`PENDING\` işlemlerde yapı bozulduysa (HTF POI kaybedildiyse veya fiyat emri almadan hedefe gittiyse) \`PUT http://localhost:3000/api/livetests\` ile \`status: "CANCELED"\`, \`outcome: "CANCELED"\`, \`exitReason: "INVALIDATED"\` olarak güncelle.
3) Yalnızca Playbook v2 ön koşullarını %100 sağlayan kurulumları \`POST http://localhost:3000/api/livetests\` ile kaydet (` +
    `\`POST /api/livetests\` uç noktası Playbook kural ihlallerini — mikro-gürültü stopları, \`PA_SFP_CONFIRMATION_BAR\` için \`0.31% <= stopDistancePct <= 1.20%\` dışı stoplar, Premium Q4'te Long / Discount Q1'de Short değerleme hataları, \`allowCounterTrend: false\` stratejilerde Counter-Trend işlemler — otomatik olarak HTTP 422 \`PLAYBOOK_RULE_VIOLATION\` ile reddeder). Görsel ekleme.`;
}

async function computeLivetestSummaryAndData(where?: {
  status?: string;
  symbol?: string;
  trendAlignment?: string;
}) {
  const defaultSymbols = ["BTCUSDT", "EURUSD", "XAUUSD"];
  const nowMs = Date.now();
  const hasCachedSyncs =
    cachedMarketSyncs &&
    cachedMarketSyncs.length > 0 &&
    nowMs - cachedMarketSyncsAtMs < 60000;
  const missingPriceSymbols = defaultSymbols.filter(
    (s) => !cachedLivePrices[s] || cachedLivePrices[s] <= 0
  );

  const hasCachedTrades =
    cachedAllTradesDesc !== null && nowMs - cachedAllTradesAtMs < 30000;

  const [allTradesDesc, strategies, marketSyncs, ...missingBars] =
    await Promise.all([
      hasCachedTrades
        ? Promise.resolve(cachedAllTradesDesc!)
        : prisma.livetestTrade
            .findMany({
              include: {
                strategy: {
                  select: {
                    id: true,
                    name: true,
                    strategyCode: true,
                    htfTimeframe: true,
                    ltfTimeframe: true,
                    mltfTimeframe: true,
                  },
                },
              },
              orderBy: [{ signalTime: "desc" }, { tradeIndex: "desc" }],
            })
            .then((rows) => {
              cachedAllTradesDesc = rows;
              cachedAllTradesAtMs = Date.now();
              return rows;
            }),
      prisma.backtestStrategy.findMany({
        orderBy: { createdAt: "asc" },
      }),
      hasCachedSyncs
        ? Promise.resolve(cachedMarketSyncs!)
        : prisma.marketDataSync
            .findMany({
              orderBy: [{ symbol: "asc" }, { timeframe: "asc" }],
            })
            .then((rows) => {
              cachedMarketSyncs = rows;
              cachedMarketSyncsAtMs = Date.now();
              return rows;
            }),
      ...missingPriceSymbols.map((sym) =>
        prisma.marketCandle.findFirst({
          where: { symbol: sym, timeframe: "15m" },
          orderBy: { openTime: "desc" },
        })
      ),
    ]);

  for (let i = 0; i < missingPriceSymbols.length; i++) {
    const bar = missingBars[i];
    if (bar && Number.isFinite(bar.close) && bar.close > 0) {
      cachedLivePrices[missingPriceSymbols[i]] = bar.close;
    }
  }

  const trades = allTradesDesc.filter((t) => {
    if (where?.status && t.status.toUpperCase() !== where.status.toUpperCase()) {
      return false;
    }
    if (where?.symbol && t.symbol.toUpperCase() !== where.symbol.toUpperCase()) {
      return false;
    }
    if (
      where?.trendAlignment &&
      (t.trendAlignment || "").toUpperCase() !==
        where.trendAlignment.toUpperCase()
    ) {
      return false;
    }
    return true;
  });

  const allTradesForSummary = [...allTradesDesc].reverse();

  const symbolSet = new Set<string>(defaultSymbols);
  for (const s of marketSyncs) {
    if (s.symbol) symbolSet.add(s.symbol.toUpperCase());
  }
  for (const t of allTradesForSummary) {
    if (t.symbol) symbolSet.add(t.symbol.toUpperCase());
  }
  const symbols = Array.from(symbolSet);

  const totalSetups = allTradesForSummary.length;
  const pendingCount = allTradesForSummary.filter(
    (t) => t.status === "PENDING"
  ).length;
  const activeCount = allTradesForSummary.filter(
    (t) => t.status === "ACTIVE"
  ).length;
  const closedTrades = allTradesForSummary.filter(
    (t) => t.status === "CLOSED"
  );
  const closedCount = closedTrades.length;
  const canceledCount = allTradesForSummary.filter(
    (t) => t.status === "CANCELED"
  ).length;

  const winTrades = closedTrades.filter(
    (t) => t.outcome === "WIN" || (t.outcome !== "BE" && t.realizedR > 0)
  );
  const lossTrades = closedTrades.filter(
    (t) => t.outcome === "LOSS" || (t.outcome !== "BE" && t.realizedR < 0)
  );
  const beTrades = closedTrades.filter(
    (t) =>
      t.outcome === "BE" ||
      (t.outcome !== "WIN" && t.outcome !== "LOSS" && t.realizedR === 0)
  );

  const winCount = winTrades.length;
  const lossCount = lossTrades.length;
  const beCount = beTrades.length;
  const winRatePct =
    closedCount > 0 ? round2((winCount / closedCount) * 100) : 0;

  const totalNetR = round2(
    closedTrades.reduce((acc, t) => acc + Number(t.realizedR || 0), 0)
  );
  const grossWinR = winTrades.reduce(
    (acc, t) => acc + Math.max(0, Number(t.realizedR || 0)),
    0
  );
  const grossLossR = Math.abs(
    lossTrades.reduce((acc, t) => acc + Math.min(0, Number(t.realizedR || 0)), 0)
  );
  const profitFactor =
    grossLossR > 0
      ? round2(grossWinR / grossLossR)
      : grossWinR > 0
      ? round2(grossWinR)
      : 0;
  const expectancyR = closedCount > 0 ? round2(totalNetR / closedCount) : 0;
  const avgPlannedRR =
    totalSetups > 0
      ? round2(
          allTradesForSummary.reduce(
            (acc, t) => acc + Number(t.plannedRR || 0),
            0
          ) / totalSetups
        )
      : 0;

  const buildAlignmentBucket = (
    alignment: "WITH_TREND" | "COUNTER_TREND" | "RANGE_NEUTRAL"
  ) => {
    const bucketAll = allTradesForSummary.filter(
      (t) =>
        (t.trendAlignment ||
          computeTrendAlignment(t.marketTrend, t.direction)) === alignment
    );
    const bucketClosed = bucketAll.filter((t) => t.status === "CLOSED");
    const wins = bucketClosed.filter(
      (t) => t.outcome === "WIN" || (t.outcome !== "BE" && t.realizedR > 0)
    ).length;
    const netR = round2(
      bucketClosed.reduce((acc, t) => acc + Number(t.realizedR || 0), 0)
    );
    const wr =
      bucketClosed.length > 0 ? round2((wins / bucketClosed.length) * 100) : 0;
    return {
      trades: bucketAll.length,
      closedTrades: bucketClosed.length,
      wins,
      winRatePct: wr,
      netR,
    };
  };

  const summary = {
    totalSetups,
    pendingCount,
    activeCount,
    closedCount,
    canceledCount,
    winCount,
    lossCount,
    beCount,
    winRatePct,
    totalNetR,
    profitFactor,
    expectancyR,
    avgPlannedRR,
    withTrend: buildAlignmentBucket("WITH_TREND"),
    counterTrend: buildAlignmentBucket("COUNTER_TREND"),
    rangeNeutral: buildAlignmentBucket("RANGE_NEUTRAL"),
  };

  const livePrices: Record<string, number> = { ...cachedLivePrices };

  return {
    summary,
    trades,
    strategies,
    symbols,
    marketSyncs,
    livePrices,
  };
}

const globalForLivetest = globalThis as unknown as {
  __vsftradeLivetestSchedulerStarted?: boolean;
  __vsftradeLivetestAutoDispatching?: boolean;
  __vsftradeLivetestInterval?: ReturnType<typeof setInterval>;
};

async function executeLivetestSyncAndScan(options: {
  symbols?: string[];
  reason?: string;
  dispatchToTaBot?: boolean;
  dryRun?: boolean;
  forceDispatch?: boolean;
}) {
  const currentConfig = readEngineConfig();
  const symbols =
    Array.isArray(options.symbols) && options.symbols.length > 0
      ? options.symbols.map((s: any) => String(s).toUpperCase().trim())
      : currentConfig.symbols;
  const reason = String(options.reason || "MANUAL_OR_15M_SCAN");
  const dispatchToTaBot = options.dispatchToTaBot !== false;
  const dryRun = Boolean(options.dryRun);
  const forceDispatch = Boolean(options.forceDispatch);

  const isScheduledSlotScan =
    reason === "15M_CANDLE_CLOSE" || reason === "STARTUP_CATCHUP";

  // 15m Slot Deduplication: prevent double TA Bot dispatches in the same 15-minute candle slot
  if (isScheduledSlotScan && dispatchToTaBot && !forceDispatch && !dryRun) {
    const nowSlot = Math.floor(Date.now() / MIN15_MS);
    const lastDispatchMs = currentConfig.lastTaBotDispatchAt
      ? new Date(currentConfig.lastTaBotDispatchAt).getTime()
      : 0;
    const lastDispatchSlot =
      lastDispatchMs > 0 ? Math.floor(lastDispatchMs / MIN15_MS) : 0;

    if (lastDispatchSlot === nowSlot) {
      const { summary, trades, livePrices } =
        await computeLivetestSummaryAndData();
      return {
        success: true,
        action: "sync_and_scan" as const,
        alreadyDispatchedInSlot: true,
        engineConfig: currentConfig,
        catchUpStats: currentConfig.lastCatchUpStats || {
          syncedCandles: 0,
          activatedTrades: 0,
          closedTrades: 0,
        },
        dispatchedToAgent: "ta-bot" as const,
        targetAgentId: getTaBotConversationId(),
        wokenUp: false,
        dryRun,
        prompt: null,
        summary,
        trades,
        livePrices,
      };
    }
  }

  // Reserve the current 15m dispatch slot immediately for scheduled scans to prevent race conditions
  if (isScheduledSlotScan && dispatchToTaBot && !dryRun) {
    writeEngineConfig({
      lastTaBotDispatchAt: new Date().toISOString(),
    });
  }

  // Step 1: Sync missing 15m / 1h / 4h candles into MarketCandle
  const syncRes = await syncIncrementalMarketCandles(symbols);

  // Step 2: Chronological candle-by-candle replay of PENDING and ACTIVE LivetestTrades
  const replayRes = await replayPendingAndActiveLivetestTrades();
  lastReplayAtMs = Date.now();

  const catchUpStats = {
    syncedCandles: syncRes.totalSyncedCandles,
    activatedTrades: replayRes.activatedTrades,
    closedTrades: replayRes.closedTrades,
  };

  const { summary, trades, strategies, livePrices } =
    await computeLivetestSummaryAndData();
  const openTrades = trades.filter(
    (t) => t.status === "PENDING" || t.status === "ACTIVE"
  );

  // Step 3: Build [WEB APP] LIVETEST_SCAN prompt and wake TA Bot
  const prompt = await buildTaLivetestScanPrompt({
    reason,
    symbols,
    marketSnapshots: syncRes.marketSnapshots,
    catchUpStats,
    openTrades,
    strategies,
  });

  let targetAgentId = getTaBotConversationId();
  let wokenUp = false;
  if (dispatchToTaBot) {
    const dispatchRes = await dispatchLivetestPromptToTaBot(prompt, dryRun);
    targetAgentId = dispatchRes.targetAgentId;
    wokenUp = dispatchRes.wokenUp;
  }

  const nowIso = new Date().toISOString();
  const engineConfig = writeEngineConfig({
    lastSyncAt: nowIso,
    lastProcessedCandleTime: syncRes.lastProcessedCandleTime,
    ...(dispatchToTaBot && !dryRun ? { lastTaBotDispatchAt: nowIso } : {}),
    lastCatchUpStats: catchUpStats,
  });

  return {
    success: true,
    action: "sync_and_scan" as const,
    alreadyDispatchedInSlot: false,
    engineConfig,
    catchUpStats,
    dispatchedToAgent: "ta-bot" as const,
    targetAgentId,
    wokenUp,
    dryRun,
    prompt,
    summary,
    trades,
    livePrices,
  };
}

function ensureServerSideLivetestScheduler() {
  if (globalForLivetest.__vsftradeLivetestSchedulerStarted) {
    return;
  }
  globalForLivetest.__vsftradeLivetestSchedulerStarted = true;

  const timer = setInterval(async () => {
    if (globalForLivetest.__vsftradeLivetestAutoDispatching) {
      return;
    }
    try {
      const cfg = readEngineConfig();
      if (!cfg.enabled) return;

      const nowMs = Date.now();
      const currentSlot = Math.floor(nowMs / MIN15_MS);
      const slotElapsedMs = nowMs - currentSlot * MIN15_MS;
      const lastDispatchMs = cfg.lastTaBotDispatchAt
        ? new Date(cfg.lastTaBotDispatchAt).getTime()
        : 0;
      const lastDispatchSlot =
        lastDispatchMs > 0 ? Math.floor(lastDispatchMs / MIN15_MS) : 0;

      if (currentSlot > lastDispatchSlot && slotElapsedMs >= 5000) {
        globalForLivetest.__vsftradeLivetestAutoDispatching = true;
        try {
          await ensureStrategiesAvailable();
          await executeLivetestSyncAndScan({
            symbols: cfg.symbols,
            reason: "15M_CANDLE_CLOSE",
            dispatchToTaBot: true,
            dryRun: false,
            forceDispatch: false,
          });
        } finally {
          globalForLivetest.__vsftradeLivetestAutoDispatching = false;
        }
      }
    } catch (err) {
      console.error("Server-side 15m livetest scheduler error:", err);
      globalForLivetest.__vsftradeLivetestAutoDispatching = false;
    }
  }, 5000);

  if (typeof (timer as any)?.unref === "function") {
    (timer as any).unref();
  }
  globalForLivetest.__vsftradeLivetestInterval = timer;
}

ensureServerSideLivetestScheduler();

export async function GET(request: NextRequest) {
  try {
    ensureServerSideLivetestScheduler();
    await ensureStrategiesAvailable();

    const { searchParams } = new URL(request.url);
    const statusFilter = searchParams.get("status")?.toUpperCase().trim();
    const symbolFilter = searchParams.get("symbol")?.toUpperCase().trim();
    const alignmentFilter = searchParams
      .get("trendAlignment")
      ?.toUpperCase()
      .trim();
    const forceSync = searchParams.get("sync") === "1";

    let engineConfig = readEngineConfig();

    if (forceSync) {
      const syncRes = await syncIncrementalMarketCandles(engineConfig.symbols);
      engineConfig = writeEngineConfig({
        lastSyncAt: new Date().toISOString(),
        lastProcessedCandleTime: syncRes.lastProcessedCandleTime,
      });
      await replayPendingAndActiveLivetestTrades();
      lastReplayAtMs = Date.now();
    } else if (Date.now() - lastReplayAtMs >= 10000) {
      await replayPendingAndActiveLivetestTrades();
      lastReplayAtMs = Date.now();
    }

    const where: {
      status?: string;
      symbol?: string;
      trendAlignment?: string;
    } = {};
    if (statusFilter && statusFilter !== "ALL") {
      where.status = statusFilter;
    }
    if (symbolFilter && symbolFilter !== "ALL") {
      where.symbol = symbolFilter;
    }
    if (alignmentFilter && alignmentFilter !== "ALL") {
      where.trendAlignment = alignmentFilter;
    }

    const { summary, trades, strategies, symbols, marketSyncs, livePrices } =
      await computeLivetestSummaryAndData(where);

    return NextResponse.json({
      success: true,
      engineConfig,
      summary,
      trades,
      strategies,
      symbols,
      marketSyncs,
      livePrices,
    });
  } catch (error: any) {
    console.error("GET /api/livetests error:", error);
    return NextResponse.json(
      {
        success: false,
        error: error?.message || "Failed to load livetest trades",
      },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  try {
    ensureServerSideLivetestScheduler();
    await ensureStrategiesAvailable();
    const body = await request.json();

    // ACTION 1: Toggle Livetest Engine ON / OFF
    if (body.action === "toggle_engine") {
      const enabled = Boolean(body.enabled);
      const triggerScanOnEnable = body.triggerScanOnEnable !== false;
      const dryRun = Boolean(body.dryRun);

      let engineConfig = writeEngineConfig({
        enabled,
      });

      if (enabled && triggerScanOnEnable) {
        const syncRes = await syncIncrementalMarketCandles(engineConfig.symbols);
        const replayRes = await replayPendingAndActiveLivetestTrades();
        const catchUpStats = {
          syncedCandles: syncRes.totalSyncedCandles,
          activatedTrades: replayRes.activatedTrades,
          closedTrades: replayRes.closedTrades,
        };
        const { summary, trades, strategies, livePrices } =
          await computeLivetestSummaryAndData();
        const openTrades = trades.filter(
          (t) => t.status === "PENDING" || t.status === "ACTIVE"
        );
        const prompt = await buildTaLivetestScanPrompt({
          reason: "ENGINE_ENABLED_INITIAL_SCAN",
          symbols: engineConfig.symbols,
          marketSnapshots: syncRes.marketSnapshots,
          catchUpStats,
          openTrades,
          strategies,
        });
        const dispatchRes = await dispatchLivetestPromptToTaBot(prompt, dryRun);
        engineConfig = writeEngineConfig({
          enabled: true,
          lastSyncAt: new Date().toISOString(),
          lastProcessedCandleTime: syncRes.lastProcessedCandleTime,
          lastTaBotDispatchAt: new Date().toISOString(),
          lastCatchUpStats: catchUpStats,
        });

        return NextResponse.json({
          success: true,
          action: "toggle_engine",
          engineConfig,
          catchUpStats,
          dispatchedToAgent: "ta-bot",
          targetAgentId: dispatchRes.targetAgentId,
          wokenUp: dispatchRes.wokenUp,
          dryRun,
          prompt,
          summary,
          trades,
          livePrices,
        });
      }

      return NextResponse.json({
        success: true,
        action: "toggle_engine",
        engineConfig,
      });
    }

    // ACTION 2: Incremental 15m MarketCandle Sync + Chronological Catch-Up Replay + TA Bot Scan
    if (body.action === "sync_and_scan") {
      const result = await executeLivetestSyncAndScan({
        symbols: body.symbols,
        reason: body.reason,
        dispatchToTaBot: body.dispatchToTaBot,
        dryRun: body.dryRun,
        forceDispatch: body.forceDispatch,
      });
      return NextResponse.json(result);
    }

    // DEFAULT ACTION: Create a new LivetestTrade record
    const symbol = String(body.symbol || "BTCUSDT")
      .toUpperCase()
      .trim();
    const category = inferCategoryFromSymbol(symbol, body.category);
    const direction =
      String(body.direction || "LONG")
        .toUpperCase()
        .trim() === "SHORT"
        ? "SHORT"
        : "LONG";
    const marketTrend = ["BULLISH", "BEARISH", "RANGE", "RANGE_NEUTRAL"].includes(
      String(body.marketTrend || "BULLISH")
        .toUpperCase()
        .trim()
    )
      ? String(body.marketTrend || "BULLISH")
          .toUpperCase()
          .trim()
      : "BULLISH";
    const trendAlignment = computeTrendAlignment(marketTrend, direction);

    let strategyId: string | null = body.strategyId
      ? String(body.strategyId)
      : null;
    let strategyCode = String(
      body.strategyCode || "PA_HTF_BREAKER_CONFIRM"
    ).trim();
    let strategyName = String(
      body.strategyName || "HTF POI + mLTF Breaker (MSB) Reversal"
    ).trim();
    let htfTimeframe = String(body.htfTimeframe || "4h").trim();
    let executionTf = String(body.executionTf || "1h").trim();
    let mltfTimeframe: string | null =
      body.mltfTimeframe !== undefined && body.mltfTimeframe !== null
        ? String(body.mltfTimeframe).trim()
        : "15m";
    let matchedStrategy: any = null;

    if (strategyId) {
      const strat = await prisma.backtestStrategy.findUnique({
        where: { id: strategyId },
      });
      if (strat) {
        matchedStrategy = strat;
        strategyCode = strat.strategyCode || strategyCode;
        const symProf = resolveStrategyProfileForSymbol(strat, symbol);
        strategyName = formatRunStrategyTitle(
          strat.name || strategyName,
          symbol,
          symProf.isOptimizedForSymbol
        );
        if (!body.htfTimeframe) htfTimeframe = strat.htfTimeframe;
        if (!body.executionTf) executionTf = strat.ltfTimeframe;
        if (!body.mltfTimeframe) mltfTimeframe = strat.mltfTimeframe || "15m";
      } else {
        strategyId = null;
      }
    } else if (body.strategyCode) {
      const stratByCode = await prisma.backtestStrategy.findFirst({
        where: { strategyCode },
      });
      if (stratByCode) {
        matchedStrategy = stratByCode;
        strategyId = stratByCode.id;
        const symProf = resolveStrategyProfileForSymbol(stratByCode, symbol);
        strategyName = formatRunStrategyTitle(
          stratByCode.name || strategyName,
          symbol,
          symProf.isOptimizedForSymbol
        );
        if (!body.htfTimeframe) htfTimeframe = stratByCode.htfTimeframe;
        if (!body.executionTf) executionTf = stratByCode.ltfTimeframe;
        if (!body.mltfTimeframe)
          mltfTimeframe = stratByCode.mltfTimeframe || "15m";
      }
    }

    const maxIdxAgg = await prisma.livetestTrade.aggregate({
      _max: { tradeIndex: true },
    });
    const nextTradeIndex =
      body.tradeIndex !== undefined && Number(body.tradeIndex) > 0
        ? Number(body.tradeIndex)
        : (maxIdxAgg._max.tradeIndex || 0) + 1;

    const entryPrice = Number(body.entryPrice ?? 0);
    const slPrice = Number(body.slPrice ?? 0);
    const tpPrice = Number(body.tpPrice ?? 0);
    const computedStopPct = computeStopDistancePct(entryPrice, slPrice);
    const stopDistancePct =
      body.stopDistancePct !== undefined &&
      body.stopDistancePct !== null &&
      body.stopDistancePct !== "" &&
      Number(body.stopDistancePct) > 0
        ? Number(body.stopDistancePct)
        : computedStopPct;

    // PLAYBOOK v2 HARD RULE GATE (HTTP 422 on violation unless bypassPlaybookValidation === true)
    if (body.bypassPlaybookValidation !== true) {
      const violations: string[] = [];

      // 1) Valid prices & directional consistency
      if (!(entryPrice > 0 && slPrice > 0 && tpPrice > 0)) {
        violations.push(
          "INVALID_PRICES: entryPrice, slPrice ve tpPrice 0'dan büyük olmalıdır."
        );
      } else if (direction === "LONG" && !(slPrice < entryPrice && tpPrice > entryPrice)) {
        violations.push(
          `DIRECTION_PRICE_MISMATCH: LONG işlemde slPrice (${slPrice}) < entryPrice (${entryPrice}) < tpPrice (${tpPrice}) olmalıdır.`
        );
      } else if (direction === "SHORT" && !(slPrice > entryPrice && tpPrice < entryPrice)) {
        violations.push(
          `DIRECTION_PRICE_MISMATCH: SHORT işlemde tpPrice (${tpPrice}) < entryPrice (${entryPrice}) < slPrice (${slPrice}) olmalıdır.`
        );
      }

      // 2) Minimum structural stop distance & PA_SFP_CONFIRMATION_BAR stop band
      const minStopPct =
        symbol === "BTCUSDT" ? 0.25 : symbol === "XAUUSD" ? 0.18 : 0.1;
      if (stopDistancePct < minStopPct) {
        violations.push(
          `MIN_STOP_DISTANCE_VIOLATION: ${symbol} için stopDistancePct (%${stopDistancePct}) mikro-gürültü eşiği olan %${minStopPct} altındadır.`
        );
      }
      if (
        strategyCode === "PA_SFP_CONFIRMATION_BAR" &&
        (stopDistancePct < 0.31 || stopDistancePct > 1.2)
      ) {
        violations.push(
          `SFP_STOP_BAND_VIOLATION: PA_SFP_CONFIRMATION_BAR v2 kuralına göre 0.31% <= stopDistancePct <= 1.20% zorunludur (gelen: %${stopDistancePct}).`
        );
      }

      // 3) Counter-Trend & Regime Lock (Dynamically driven by Symbol-Isolated BacktestStrategy Profile + Playbook v2)
      const noCtStrategies = new Set([
        "PA_FAST_TREND_0382_IC",
        "PA_LOG_OTE_PYRAMID",
        "PA_FAKE_MSB_TRAP_REVERSAL",
        "PA_SFP_CONFIRMATION_BAR",
        "PA_RANGE_DEVIATION_RECLAIM",
      ]);
      const symProfForGate = matchedStrategy
        ? resolveStrategyProfileForSymbol(matchedStrategy, symbol)
        : null;
      const dbRegimeFilter = String(
        symProfForGate?.marketRegimeFilter ||
          matchedStrategy?.marketRegimeFilter ||
          ""
      ).toUpperCase();
      const effectiveAllowCtFlag =
        symProfForGate !== null
          ? symProfForGate.allowCounterTrend
          : matchedStrategy?.allowCounterTrend;
      const dbForbidsCt =
        matchedStrategy !== null &&
        (effectiveAllowCtFlag === false ||
          (effectiveAllowCtFlag !== true &&
            (dbRegimeFilter === "TREND_ONLY" ||
              dbRegimeFilter === "RANGE_OR_WITH_TREND_ONLY")));
      const allowCt = !dbForbidsCt && !noCtStrategies.has(strategyCode);

      if (trendAlignment === "COUNTER_TREND" && !allowCt) {
        violations.push(
          `COUNTER_TREND_FORBIDDEN: ${strategyCode} stratejisinde COUNTER_TREND (${marketTrend} piyasada ${direction}) işlem açılması Playbook v2 ve BacktestStrategy (allowCounterTrend=false / ${
            dbRegimeFilter || "NO_CT"
          }) kuralına göre kesinlikle yasaktır.`
        );
      }

      // 4) Range Quarter (Discount / Premium Valuation Lock)
      const rangeQuarter = String(body.rangeQuarter || "")
        .toUpperCase()
        .trim();
      if (!rangeQuarter) {
        violations.push(
          "MISSING_RANGE_QUARTER: rangeQuarter (DISCOUNT_Q1_0_25 / EQUILIBRIUM_BELOW_Q2_25_50 / EQUILIBRIUM_ABOVE_Q3_50_75 / PREMIUM_Q4_75_100) zorunludur."
        );
      } else {
        const isPremiumQ4 =
          rangeQuarter.includes("PREMIUM_Q4") ||
          rangeQuarter.includes("EXTREME_PREMIUM") ||
          rangeQuarter === "PREMIUM";
        const isDiscountQ1 =
          rangeQuarter.includes("DISCOUNT_Q1") ||
          rangeQuarter.includes("EXTREME_DISCOUNT") ||
          rangeQuarter === "DISCOUNT";

        const valuationProtectedStrategies = new Set([
          "PA_MACRO_SMA_INSTITUTIONAL",
          "PA_HTF_BREAKER_CONFIRM",
          "PA_EQH_SWEEP_SR_FLIP_IC",
          "PA_LOG_OTE_PYRAMID",
        ]);

        if (valuationProtectedStrategies.has(strategyCode)) {
          if (direction === "LONG" && isPremiumQ4) {
            violations.push(
              `VALUATION_QUARTER_VIOLATION: ${strategyCode} stratejisinde ${rangeQuarter} (Premium) bölgesinde LONG işlem açılamaz.`
            );
          }
          if (direction === "SHORT" && isDiscountQ1) {
            violations.push(
              `VALUATION_QUARTER_VIOLATION: ${strategyCode} stratejisinde ${rangeQuarter} (Discount) bölgesinde SHORT işlem açılamaz.`
            );
          }
        }

        if (strategyCode === "PA_MACRO_SMA_INSTITUTIONAL") {
          const validMacroLongQuarters = new Set([
            "DISCOUNT_Q1_0_25",
            "EXTREME_DISCOUNT_0_25",
            "EQUILIBRIUM_BELOW_Q2_25_50",
            "DISCOUNT_25_50",
          ]);
          const validMacroShortQuarters = new Set([
            "PREMIUM_Q4_75_100",
            "EXTREME_PREMIUM_75_100",
            "EQUILIBRIUM_ABOVE_Q3_50_75",
            "PREMIUM_50_75",
          ]);
          if (direction === "LONG" && !validMacroLongQuarters.has(rangeQuarter)) {
            violations.push(
              `MACRO_SMA_VALUATION_VIOLATION: PA_MACRO_SMA_INSTITUTIONAL Long işlemler yalnızca Discount (rangePos <= 0.50: DISCOUNT_Q1_0_25 / EQUILIBRIUM_BELOW_Q2_25_50) bölgesinde açılabilir (gelen: ${rangeQuarter}).`
            );
          }
          if (direction === "SHORT" && !validMacroShortQuarters.has(rangeQuarter)) {
            violations.push(
              `MACRO_SMA_VALUATION_VIOLATION: PA_MACRO_SMA_INSTITUTIONAL Short işlemler yalnızca Premium (rangePos >= 0.50: PREMIUM_Q4_75_100 / EQUILIBRIUM_ABOVE_Q3_50_75) bölgesinde açılabilir (gelen: ${rangeQuarter}).`
            );
          }
        }
      }

      // 5) Strategy-specific constraints & mandatory PA fields
      const dayOfWeekUpper = String(body.dayOfWeek || "")
        .toUpperCase()
        .trim();
      if (
        strategyCode === "PA_MONDAY_PREVWEEK_SWEEP" &&
        dayOfWeekUpper &&
        !["TUE", "WED", "THU"].includes(dayOfWeekUpper)
      ) {
        violations.push(
          `MONDAY_SWEEP_WINDOW_VIOLATION: PA_MONDAY_PREVWEEK_SWEEP yalnızca Salı-Perşembe (TUE, WED, THU) kurumsal penceresinde açılabilir (gelen: ${dayOfWeekUpper}).`
        );
      }

      const entryModeUpper = String(body.entryMode || "")
        .toUpperCase()
        .trim();
      if (
        strategyCode === "PA_LOG_OTE_PYRAMID" &&
        entryModeUpper &&
        entryModeUpper !== "PYRAMID_OTE"
      ) {
        violations.push(
          `OTE_ENTRY_MODE_VIOLATION: PA_LOG_OTE_PYRAMID stratejisinde entryMode 'PYRAMID_OTE' olmalıdır (gelen: ${entryModeUpper}).`
        );
      }
      if (
        strategyCode === "PA_MITIGATION_3TIER_SCALED" &&
        entryModeUpper &&
        entryModeUpper !== "SCALED_3_TIER"
      ) {
        violations.push(
          `MITIGATION_ENTRY_MODE_VIOLATION: PA_MITIGATION_3TIER_SCALED stratejisinde entryMode 'SCALED_3_TIER' olmalıdır (gelen: ${entryModeUpper}).`
        );
      }

      if (
        (strategyCode === "PA_LOG_OTE_PYRAMID" ||
          strategyCode === "PA_FAST_TREND_0382_IC") &&
        body.srGapPct !== undefined &&
        Number(body.srGapPct) > 0.9
      ) {
        violations.push(
          `SR_GAP_VIOLATION: ${strategyCode} için srGapPct <= %0.90 olmalıdır (gelen: %${body.srGapPct}).`
        );
      }

      if (
        strategyCode === "PA_FAKE_MSB_TRAP_REVERSAL" &&
        body.sweepDepthPct !== undefined &&
        Number(body.sweepDepthPct) > 0.85
      ) {
        violations.push(
          `FAKE_MSB_SWEEP_DEPTH_VIOLATION: PA_FAKE_MSB_TRAP_REVERSAL için sweepDepthPct <= %0.85 olmalıdır (gelen: %${body.sweepDepthPct}).`
        );
      }

      if (
        strategyCode === "PA_EQH_SWEEP_SR_FLIP_IC" &&
        body.reclaimDepth !== undefined &&
        (Number(body.reclaimDepth) <= 0 || Number(body.reclaimDepth) > 0.65)
      ) {
        violations.push(
          `EQH_RECLAIM_DEPTH_VIOLATION: PA_EQH_SWEEP_SR_FLIP_IC için 0 < reclaimDepth <= 0.65 olmalıdır (gelen: ${body.reclaimDepth}).`
        );
      }

      for (const reqField of [
        "htfPoiType",
        "retracementMode",
        "msbBreakType",
        "confirmationType",
        "triggerRule",
      ]) {
        if (!body[reqField] || !String(body[reqField]).trim()) {
          violations.push(
            `MISSING_PA_FIELD: '${reqField}' alanı boş bırakılamaz.`
          );
        }
      }

      if (violations.length > 0) {
        return NextResponse.json(
          {
            success: false,
            error: "PLAYBOOK_RULE_VIOLATION",
            strategyCode,
            symbol,
            direction,
            trendAlignment,
            stopDistancePct,
            violations,
          },
          { status: 422 }
        );
      }
    }

    const rDist = Math.abs(entryPrice - slPrice);
    const resolvedSymProfile = matchedStrategy
      ? resolveStrategyProfileForSymbol(matchedStrategy, symbol)
      : null;
    const partialCfg = ((resolvedSymProfile
      ? resolvedSymProfile.partialTpRuleJson
      : matchedStrategy?.partialTpRuleJson) || {}) as Record<string, any>;
    const decimals = symbol === "EURUSD" ? 5 : 2;
    const tp1R = Number(partialCfg.tp1_r || 1.5);
    const tp2R = Number(partialCfg.tp2_r || 2.5);
    const tp3R =
      partialCfg.tp3_r !== undefined && partialCfg.tp3_r !== null
        ? Number(partialCfg.tp3_r)
        : null;
    const defaultTp1Price =
      rDist > 0
        ? roundTo(
            direction === "LONG"
              ? entryPrice + rDist * tp1R
              : entryPrice - rDist * tp1R,
            decimals
          )
        : null;
    const defaultTp2Price =
      rDist > 0
        ? roundTo(
            direction === "LONG"
              ? entryPrice + rDist * tp2R
              : entryPrice - rDist * tp2R,
            decimals
          )
        : tpPrice;
    const defaultTp3Price =
      rDist > 0 && tp3R !== null && tp3R > 0
        ? roundTo(
            direction === "LONG"
              ? entryPrice + rDist * tp3R
              : entryPrice - rDist * tp3R,
            decimals
          )
        : null;
    const defaultPlannedRR = tp3R !== null && tp3R > 0 ? tp3R : tp2R;

    const status = ["PENDING", "ACTIVE", "CLOSED", "CANCELED"].includes(
      String(body.status || "PENDING")
        .toUpperCase()
        .trim()
    )
      ? String(body.status || "PENDING")
          .toUpperCase()
          .trim()
      : "PENDING";

    const outcome = ["OPEN", "WIN", "LOSS", "BE", "CANCELED"].includes(
      String(body.outcome || (status === "CLOSED" ? "WIN" : "OPEN"))
        .toUpperCase()
        .trim()
    )
      ? String(body.outcome || (status === "CLOSED" ? "WIN" : "OPEN"))
          .toUpperCase()
          .trim()
      : "OPEN";

    const defaultEntryMode =
      strategyCode === "PA_LOG_OTE_PYRAMID"
        ? "PYRAMID_OTE"
        : strategyCode === "PA_MITIGATION_3TIER_SCALED"
        ? "SCALED_3_TIER"
        : "SINGLE_LIMIT";

    const trade = await prisma.livetestTrade.create({
      data: {
        tradeIndex: nextTradeIndex,
        symbol,
        category,
        strategyId,
        strategyCode,
        strategyName,
        status,
        outcome,
        direction,
        marketTrend,
        htfTrend: body.htfTrend ? String(body.htfTrend) : marketTrend,
        trendAlignment,
        htfTimeframe,
        executionTf,
        mltfTimeframe,
        signalTime: body.signalTime ? new Date(body.signalTime) : new Date(),
        entryTime: body.entryTime ? new Date(body.entryTime) : null,
        exitTime: body.exitTime ? new Date(body.exitTime) : null,
        barsHeld: Number(body.barsHeld ?? 0),
        session: String(body.session || "NY_AM"),
        dayOfWeek: String(body.dayOfWeek || "TUE"),
        htfState: body.htfState
          ? String(body.htfState)
          : `${marketTrend}_STRUCTURE`,
        htfPoiType: body.htfPoiType ? String(body.htfPoiType) : "UNTESTED_OB",
        rangeQuarter: body.rangeQuarter
          ? String(body.rangeQuarter)
          : direction === "LONG"
          ? "DISCOUNT_Q1_0_25"
          : "PREMIUM_Q4_75_100",
        retracementMode: body.retracementMode
          ? String(body.retracementMode)
          : "OTE_0618_0705",
        msbBreakType: body.msbBreakType
          ? String(body.msbBreakType)
          : "BODY_CLOSE_INVALIDATION",
        confirmationType: String(body.confirmationType || "BREAKER_MSB"),
        entryMode: String(body.entryMode || defaultEntryMode),
        scaledFillsJson:
          body.scaledFillsJson !== undefined && body.scaledFillsJson !== null
            ? (body.scaledFillsJson as Prisma.InputJsonValue)
            : Prisma.DbNull,
        triggerRule: String(body.triggerRule || ""),
        paSetupTags: Array.isArray(body.paSetupTags)
          ? body.paSetupTags.map(String)
          : [],
        entryPrice,
        slPrice,
        tpPrice,
        tp1Price:
          body.tp1Price !== undefined &&
          body.tp1Price !== null &&
          body.tp1Price !== ""
            ? Number(body.tp1Price)
            : defaultTp1Price,
        tp2Price:
          body.tp2Price !== undefined &&
          body.tp2Price !== null &&
          body.tp2Price !== ""
            ? Number(body.tp2Price)
            : defaultTp2Price,
        tp3Price:
          body.tp3Price !== undefined &&
          body.tp3Price !== null &&
          body.tp3Price !== ""
            ? Number(body.tp3Price)
            : defaultTp3Price,
        partialExitsJson:
          body.partialExitsJson !== undefined && body.partialExitsJson !== null
            ? (body.partialExitsJson as Prisma.InputJsonValue)
            : Prisma.DbNull,
        exitPrice:
          body.exitPrice !== undefined &&
          body.exitPrice !== null &&
          body.exitPrice !== ""
            ? Number(body.exitPrice)
            : null,
        stopDistancePct,
        exitReason: String(
          body.exitReason || (status === "CLOSED" ? "TP_HIT" : "OPEN")
        ),
        riskPerTradePct: Number(body.riskPerTradePct ?? 1.0),
        plannedRR: Number(body.plannedRR ?? defaultPlannedRR),
        realizedR: Number(body.realizedR ?? 0),
        maeR:
          body.maeR !== undefined && body.maeR !== null && body.maeR !== ""
            ? Number(body.maeR)
            : null,
        mfeR:
          body.mfeR !== undefined && body.mfeR !== null && body.mfeR !== ""
            ? Number(body.mfeR)
            : null,
        pnlUsd: Number(body.pnlUsd ?? 0),
        pnlPct: Number(body.pnlPct ?? 0),
        setupGrade: String(body.setupGrade || "A+"),
        mistakeTag: String(body.mistakeTag || "NONE"),
        note: body.note ? String(body.note) : null,
      },
      include: {
        strategy: {
          select: {
            id: true,
            name: true,
            strategyCode: true,
            htfTimeframe: true,
            ltfTimeframe: true,
            mltfTimeframe: true,
          },
        },
      },
    });

    invalidateTradesCache();

    if (trade.status === "PENDING" || trade.status === "ACTIVE") {
      await replayPendingAndActiveLivetestTrades();
    }

    const finalTrade =
      (await prisma.livetestTrade.findUnique({
        where: { id: trade.id },
        include: {
          strategy: {
            select: {
              id: true,
              name: true,
              strategyCode: true,
              htfTimeframe: true,
              ltfTimeframe: true,
              mltfTimeframe: true,
            },
          },
        },
      })) || trade;

    return NextResponse.json({
      success: true,
      trade: finalTrade,
    });
  } catch (error: any) {
    console.error("POST /api/livetests error:", error);
    return NextResponse.json(
      {
        success: false,
        error: error?.message || "Failed to process livetest request",
      },
      { status: 500 }
    );
  }
}

export async function PUT(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const body = await request.json();
    const id = String(body.id || searchParams.get("id") || "").trim();

    if (!id) {
      return NextResponse.json(
        { success: false, error: "LivetestTrade id is required" },
        { status: 400 }
      );
    }

    const existing = await prisma.livetestTrade.findUnique({
      where: { id },
    });

    if (!existing) {
      return NextResponse.json(
        { success: false, error: "LivetestTrade not found" },
        { status: 404 }
      );
    }

    const symbol =
      body.symbol !== undefined
        ? String(body.symbol).toUpperCase().trim()
        : existing.symbol;
    const category =
      body.category !== undefined
        ? inferCategoryFromSymbol(symbol, body.category)
        : existing.category;
    const direction =
      body.direction !== undefined
        ? String(body.direction).toUpperCase().trim() === "SHORT"
          ? "SHORT"
          : "LONG"
        : existing.direction;
    const marketTrend =
      body.marketTrend !== undefined
        ? String(body.marketTrend).toUpperCase().trim()
        : existing.marketTrend;
    const trendAlignment = computeTrendAlignment(marketTrend, direction);

    const entryPrice =
      body.entryPrice !== undefined
        ? Number(body.entryPrice)
        : existing.entryPrice;
    const slPrice =
      body.slPrice !== undefined ? Number(body.slPrice) : existing.slPrice;
    const tpPrice =
      body.tpPrice !== undefined ? Number(body.tpPrice) : existing.tpPrice;
    const stopDistancePct =
      body.stopDistancePct !== undefined
        ? body.stopDistancePct === null
          ? null
          : Number(body.stopDistancePct)
        : computeStopDistancePct(entryPrice, slPrice);

    let strategyId =
      body.strategyId !== undefined
        ? body.strategyId
          ? String(body.strategyId)
          : null
        : existing.strategyId;
    let strategyCode =
      body.strategyCode !== undefined
        ? String(body.strategyCode)
        : existing.strategyCode;
    let strategyName =
      body.strategyName !== undefined
        ? String(body.strategyName)
        : existing.strategyName;

    if (body.strategyId && body.strategyId !== existing.strategyId) {
      const strat = await prisma.backtestStrategy.findUnique({
        where: { id: String(body.strategyId) },
      });
      if (strat) {
        strategyId = strat.id;
        strategyCode = strat.strategyCode;
        const symProf = resolveStrategyProfileForSymbol(strat, symbol);
        strategyName = formatRunStrategyTitle(
          strat.name,
          symbol,
          symProf.isOptimizedForSymbol
        );
      }
    }

    const updated = await prisma.livetestTrade.update({
      where: { id },
      data: {
        symbol,
        category,
        strategyId,
        strategyCode,
        strategyName,
        status:
          body.status !== undefined
            ? String(body.status).toUpperCase().trim()
            : existing.status,
        outcome:
          body.outcome !== undefined
            ? String(body.outcome).toUpperCase().trim()
            : existing.outcome,
        direction,
        marketTrend,
        htfTrend:
          body.htfTrend !== undefined
            ? body.htfTrend
              ? String(body.htfTrend)
              : null
            : existing.htfTrend,
        trendAlignment,
        htfTimeframe:
          body.htfTimeframe !== undefined
            ? String(body.htfTimeframe)
            : existing.htfTimeframe,
        executionTf:
          body.executionTf !== undefined
            ? String(body.executionTf)
            : existing.executionTf,
        mltfTimeframe:
          body.mltfTimeframe !== undefined
            ? body.mltfTimeframe
              ? String(body.mltfTimeframe)
              : null
            : existing.mltfTimeframe,
        signalTime:
          body.signalTime !== undefined && body.signalTime
            ? new Date(body.signalTime)
            : existing.signalTime,
        entryTime:
          body.entryTime !== undefined
            ? body.entryTime
              ? new Date(body.entryTime)
              : null
            : existing.entryTime,
        exitTime:
          body.exitTime !== undefined
            ? body.exitTime
              ? new Date(body.exitTime)
              : null
            : existing.exitTime,
        barsHeld:
          body.barsHeld !== undefined
            ? Number(body.barsHeld)
            : existing.barsHeld,
        session:
          body.session !== undefined ? String(body.session) : existing.session,
        dayOfWeek:
          body.dayOfWeek !== undefined
            ? String(body.dayOfWeek)
            : existing.dayOfWeek,
        htfState:
          body.htfState !== undefined
            ? body.htfState
              ? String(body.htfState)
              : null
            : existing.htfState,
        htfPoiType:
          body.htfPoiType !== undefined
            ? body.htfPoiType
              ? String(body.htfPoiType)
              : null
            : existing.htfPoiType,
        rangeQuarter:
          body.rangeQuarter !== undefined
            ? body.rangeQuarter
              ? String(body.rangeQuarter)
              : null
            : existing.rangeQuarter,
        retracementMode:
          body.retracementMode !== undefined
            ? body.retracementMode
              ? String(body.retracementMode)
              : null
            : existing.retracementMode,
        msbBreakType:
          body.msbBreakType !== undefined
            ? body.msbBreakType
              ? String(body.msbBreakType)
              : null
            : existing.msbBreakType,
        confirmationType:
          body.confirmationType !== undefined
            ? String(body.confirmationType)
            : existing.confirmationType,
        entryMode:
          body.entryMode !== undefined
            ? String(body.entryMode)
            : existing.entryMode,
        triggerRule:
          body.triggerRule !== undefined
            ? String(body.triggerRule)
            : existing.triggerRule,
        paSetupTags:
          body.paSetupTags !== undefined && Array.isArray(body.paSetupTags)
            ? body.paSetupTags.map(String)
            : existing.paSetupTags,
        entryPrice,
        slPrice,
        tpPrice,
        tp1Price:
          body.tp1Price !== undefined
            ? body.tp1Price !== null && body.tp1Price !== ""
              ? Number(body.tp1Price)
              : null
            : existing.tp1Price,
        tp2Price:
          body.tp2Price !== undefined
            ? body.tp2Price !== null && body.tp2Price !== ""
              ? Number(body.tp2Price)
              : null
            : existing.tp2Price,
        tp3Price:
          body.tp3Price !== undefined
            ? body.tp3Price !== null && body.tp3Price !== ""
              ? Number(body.tp3Price)
              : null
            : existing.tp3Price,
        partialExitsJson:
          body.partialExitsJson !== undefined
            ? body.partialExitsJson === null
              ? Prisma.DbNull
              : (body.partialExitsJson as Prisma.InputJsonValue)
            : undefined,
        exitPrice:
          body.exitPrice !== undefined
            ? body.exitPrice !== null && body.exitPrice !== ""
              ? Number(body.exitPrice)
              : null
            : existing.exitPrice,
        stopDistancePct,
        exitReason:
          body.exitReason !== undefined
            ? String(body.exitReason)
            : existing.exitReason,
        riskPerTradePct:
          body.riskPerTradePct !== undefined
            ? Number(body.riskPerTradePct)
            : existing.riskPerTradePct,
        plannedRR:
          body.plannedRR !== undefined
            ? Number(body.plannedRR)
            : existing.plannedRR,
        realizedR:
          body.realizedR !== undefined
            ? Number(body.realizedR)
            : existing.realizedR,
        maeR:
          body.maeR !== undefined
            ? body.maeR !== null && body.maeR !== ""
              ? Number(body.maeR)
              : null
            : existing.maeR,
        mfeR:
          body.mfeR !== undefined
            ? body.mfeR !== null && body.mfeR !== ""
              ? Number(body.mfeR)
              : null
            : existing.mfeR,
        pnlUsd:
          body.pnlUsd !== undefined ? Number(body.pnlUsd) : existing.pnlUsd,
        pnlPct:
          body.pnlPct !== undefined ? Number(body.pnlPct) : existing.pnlPct,
        setupGrade:
          body.setupGrade !== undefined
            ? String(body.setupGrade)
            : existing.setupGrade,
        mistakeTag:
          body.mistakeTag !== undefined
            ? String(body.mistakeTag)
            : existing.mistakeTag,
        note:
          body.note !== undefined
            ? body.note
              ? String(body.note)
              : null
            : existing.note,
      },
      include: {
        strategy: {
          select: {
            id: true,
            name: true,
            strategyCode: true,
            htfTimeframe: true,
            ltfTimeframe: true,
            mltfTimeframe: true,
          },
        },
      },
    });

    invalidateTradesCache();

    if (updated.status === "PENDING" || updated.status === "ACTIVE") {
      await replayPendingAndActiveLivetestTrades();
    }

    const finalUpdated =
      (await prisma.livetestTrade.findUnique({
        where: { id: updated.id },
        include: {
          strategy: {
            select: {
              id: true,
              name: true,
              strategyCode: true,
              htfTimeframe: true,
              ltfTimeframe: true,
              mltfTimeframe: true,
            },
          },
        },
      })) || updated;

    return NextResponse.json({
      success: true,
      trade: finalUpdated,
    });
  } catch (error: any) {
    console.error("PUT /api/livetests error:", error);
    return NextResponse.json(
      {
        success: false,
        error: error?.message || "Failed to update livetest trade",
      },
      { status: 500 }
    );
  }
}

export async function DELETE(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    if (searchParams.get("all") === "true") {
      const deleted = await prisma.livetestTrade.deleteMany({});
      invalidateTradesCache();
      return NextResponse.json({
        success: true,
        deletedCount: deleted.count,
      });
    }

    let id = searchParams.get("id")?.trim() || "";

    if (!id) {
      const body = await request.json().catch(() => ({}));
      id = String(body?.id || "").trim();
    }

    if (!id) {
      return NextResponse.json(
        { success: false, error: "LivetestTrade id is required" },
        { status: 400 }
      );
    }

    await prisma.livetestTrade.delete({
      where: { id },
    });
    invalidateTradesCache();

    return NextResponse.json({
      success: true,
      deletedId: id,
    });
  } catch (error: any) {
    console.error("DELETE /api/livetests error:", error);
    return NextResponse.json(
      {
        success: false,
        error: error?.message || "Failed to delete livetest trade",
      },
      { status: 500 }
    );
  }
}
