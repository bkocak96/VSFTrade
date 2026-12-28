/**
 * US-155/156: Portföy, döviz ve VSF Charts serileri için 1d/3d/1w/2w/1M mum senkronu.
 * Yalnızca upsert / createMany(skipDuplicates); hiçbir kayıt silinmez.
 */
import { prisma } from "@/lib/prisma";
import { XAGUSD_SERIES, describeChartAsset } from "@/lib/chart-assets";
import { marketSessions } from "@/lib/market-session";
import {
  RateLimitedError,
  guardedRequest,
  runManual,
  withSeriesLock,
} from "@/lib/provider-guard";
import {
  reconcileLiveCandlesForSymbol,
  sync2wCandlesFrom1w,
} from "@/lib/reconcile-live-candles";
import {
  EXTRA_SERIES,
  FX_SERIES,
  LESSON_ONLY_SERIES,
  RETIRED_SERIES,
  resolveAsset,
  type ProviderCandidate,
  type ProviderId,
  type SeriesSpec,
} from "@/lib/portfolio-symbols";

export type SyncTf = "1d" | "3d" | "1w" | "1M";

export const PORTFOLIO_EPOCH_MS = Date.UTC(2026, 5, 6); // 2026-06-06
const DAY_MS = 86400000;
/** Hafta sonu başlangıcında bir önceki kapanışı taşıyabilmek için pay. */
const LOOKBACK_MS = 9 * DAY_MS;
const TF_MS: Record<SyncTf, number> = {
  "1d": DAY_MS,
  "3d": 3 * DAY_MS,
  "1w": 7 * DAY_MS,
  "1M": 30 * DAY_MS,
};
/** Kripto kaynaklarında kapanmamış kalmış mumlar bu süre içinde yeniden yazılır. */
const UNCLOSED_WINDOW_MS = 90 * DAY_MS;

function monthStart(ms: number): number {
  const d = new Date(ms);
  return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1);
}

function candleEnd(openMs: number, tf: SyncTf): number {
  if (tf !== "1M") return openMs + TF_MS[tf];
  const d = new Date(openMs);
  return Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 1);
}

interface Candle {
  openTime: Date;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
}

export interface SeriesSyncResult {
  symbol: string;
  ok: boolean;
  source: string | null;
  error?: string;
  /** Sağlayıcı sınırladıysa: tekrar denenebileceği zaman (ms). */
  retryAt?: number;
  timeframes: Array<{
    timeframe: SyncTf | "2w";
    inserted: number;
    total: number;
    first: string | null;
    last: string | null;
  }>;
  skipped: Array<{ timeframe: SyncTf | "2w"; reason: string }>;
}

async function getJson(url: string): Promise<{ status: number; body: any }> {
  const res = await guardedRequest(url, {
    "User-Agent": "Mozilla/5.0",
    Accept: "application/json",
  });
  // 5xx geçici hatadır: başka kaynağa düşülmez (429/418/403 guard'da fırlatılır).
  if (res.status >= 500) throw new Error(`HTTP ${res.status}`);
  let body: any = null;
  try {
    body = JSON.parse(res.text);
  } catch {
    // boş / JSON olmayan yanıt
  }
  return { status: res.status, body };
}

function candle(t: number, o: unknown, h: unknown, l: unknown, c: unknown, v: unknown): Candle {
  return {
    openTime: new Date(t),
    open: Number(o),
    high: Number(h),
    low: Number(l),
    close: Number(c),
    volume: Number(v) || 0,
  };
}

/** Boş dizi = sembol bu sağlayıcıda yok / veri yok. Ağ hatası fırlatır. */
async function fetchBinance(symbol: string, tf: SyncTf, from: number): Promise<Candle[]> {
  const out: Candle[] = [];
  let cursor = from;
  for (let page = 0; page < 20; page++) {
    const { body } = await getJson(
      `https://data-api.binance.vision/api/v3/klines?symbol=${encodeURIComponent(symbol)}&interval=${tf}&startTime=${cursor}&limit=1000`
    );
    if (!Array.isArray(body)) {
      if (body?.code === -1121) return []; // Invalid symbol
      throw new Error(body?.msg || "Binance yanıtı okunamadı");
    }
    for (const k of body) out.push(candle(Number(k[0]), k[1], k[2], k[3], k[4], k[5]));
    if (body.length < 1000) break;
    cursor = Number(body[body.length - 1][0]) + TF_MS[tf];
  }
  return out;
}

async function fetchOkx(instId: string, tf: SyncTf, from: number): Promise<Candle[]> {
  const bar = { "1d": "1Dutc", "3d": "3Dutc", "1w": "1Wutc", "1M": "1Mutc" }[tf];
  const out: Candle[] = [];
  let after = "";
  for (let page = 0; page < 10; page++) {
    const { body } = await getJson(
      `https://www.okx.com/api/v5/market/candles?instId=${encodeURIComponent(instId)}&bar=${bar}&limit=300${after}`
    );
    if (body?.code === "51001") return []; // instrument yok
    if (body?.code !== "0") throw new Error(body?.msg || "OKX yanıtı okunamadı");
    const rows: string[][] = body.data || [];
    for (const r of rows) out.push(candle(Number(r[0]), r[1], r[2], r[3], r[4], r[5]));
    if (rows.length < 300) break;
    const oldest = Number(rows[rows.length - 1][0]);
    if (oldest <= from) break;
    after = `&after=${oldest}`;
  }
  // US-160: `candles` ucu yalnızca yakın geçmişi verir; eskisi `history-candles`'ta
  let oldest = out.length ? out[out.length - 1].openTime.getTime() : 0;
  for (let page = 0; page < 100 && oldest > from; page++) {
    const { body } = await getJson(
      `https://www.okx.com/api/v5/market/history-candles?instId=${encodeURIComponent(instId)}&bar=${bar}&limit=100&after=${oldest}`
    );
    if (body?.code !== "0") throw new Error(body?.msg || "OKX yanıtı okunamadı");
    const rows: string[][] = body.data || [];
    if (rows.length === 0) break;
    for (const r of rows) out.push(candle(Number(r[0]), r[1], r[2], r[3], r[4], r[5]));
    oldest = Number(rows[rows.length - 1][0]);
  }
  return out.filter((c) => c.openTime.getTime() >= from);
}

async function fetchBybit(symbol: string, tf: SyncTf, from: number): Promise<Candle[]> {
  const out: Candle[] = [];
  let end = Date.now();
  for (let page = 0; page < 10; page++) {
    const { body } = await getJson(
      `https://api.bybit.com/v5/market/kline?category=spot&symbol=${encodeURIComponent(symbol)}&interval=${tf === "1M" ? "M" : tf === "1w" ? "W" : "D"}&start=${from}&end=${end}&limit=1000`
    );
    if (body?.retCode === 10001) return []; // desteklenmeyen sembol
    if (body?.retCode !== 0) throw new Error(body?.retMsg || "Bybit yanıtı okunamadı");
    const rows: string[][] = body.result?.list || [];
    for (const r of rows) out.push(candle(Number(r[0]), r[1], r[2], r[3], r[4], r[5]));
    if (rows.length < 1000) break;
    end = Number(rows[rows.length - 1][0]) - 1;
  }
  return out;
}

async function fetchGate(pair: string, tf: SyncTf, from: number): Promise<Candle[]> {
  const interval = tf === "1w" ? "7d" : tf;
  // Gate en fazla son 1000 noktayı verir
  const range =
    (Date.now() - from) / TF_MS[tf] > 999
      ? "limit=999"
      : `from=${Math.floor(from / 1000)}&to=${Math.floor(Date.now() / 1000)}`;
  const { body } = await getJson(
    `https://api.gateio.ws/api/v4/spot/candlesticks?currency_pair=${encodeURIComponent(pair)}&interval=${interval}&${range}`
  );
  if (!Array.isArray(body)) {
    if (body?.label === "INVALID_CURRENCY_PAIR" || body?.label === "INVALID_CURRENCY") return [];
    throw new Error(body?.message || "Gate yanıtı okunamadı");
  }
  // [ts, quoteVol, close, high, low, open, baseVol]
  return body.map((r: string[]) => candle(Number(r[0]) * 1000, r[5], r[3], r[4], r[2], r[6]));
}

/**
 * Yahoo barları borsanın yerel tarihine göre 00:00 UTC'ye (haftalıkta pazartesiye)
 * hizalanır; aynı güne/haftaya düşen satırlar (canlı bar) birleştirilir.
 */
async function fetchYahoo(
  candidate: ProviderCandidate,
  tf: "1d" | "1w" | "1M",
  from: number
): Promise<Candle[]> {
  const { status, body } = await getJson(
    `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(candidate.providerSymbol)}?interval=${tf === "1M" ? "1mo" : tf === "1w" ? "1wk" : "1d"}&period1=${Math.floor(from / 1000)}&period2=${Math.floor(Date.now() / 1000) + 86400}`
  );
  const result = body?.chart?.result?.[0];
  if (!result) {
    if (status === 404) return [];
    throw new Error(body?.chart?.error?.description || `Yahoo HTTP ${status}`);
  }
  const period = result.meta?.currentTradingPeriod?.regular;
  if (period?.start && period?.end) {
    marketSessions.set(candidate.providerSymbol, {
      start: period.start * 1000,
      end: period.end * 1000,
      quoteAt: (result.meta?.regularMarketTime ?? 0) * 1000,
    });
  }
  const currency = String(result.meta?.currency || "").toUpperCase();
  const isFxPair = candidate.providerSymbol.endsWith("=X");
  if (!isFxPair && currency && currency !== candidate.currency) {
    throw new Error(`Beklenmeyen para birimi: ${currency} (${candidate.providerSymbol})`);
  }
  const localDay = new Intl.DateTimeFormat("en-CA", {
    timeZone: result.meta?.exchangeTimezoneName || "UTC",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  });
  const q = result.indicators?.quote?.[0] || {};
  const bucket = (ms: number) => {
    const day = new Date(`${localDay.format(new Date(ms))}T00:00:00Z`);
    if (tf === "1w") day.setUTCDate(day.getUTCDate() - ((day.getUTCDay() + 6) % 7));
    if (tf === "1M") day.setUTCDate(1);
    return day;
  };
  const byKey = new Map<number, Candle>();
  const stamps: number[] = result.timestamp || [];
  for (let i = 0; i < stamps.length; i++) {
    const close = q.close?.[i];
    if (typeof close !== "number" || !(close > 0)) continue;
    const day = bucket(stamps[i] * 1000);
    // US-160: eski barlarda boş/sıfır/bozuk O-H-L gelir; kapanıştan tamamlanır
    const [min, max] = isFxPair ? [0.6, 1.6] : [0.2, 5];
    const valid = (v: unknown): v is number =>
      typeof v === "number" && v > close * min && v < close * max;
    const open = valid(q.open?.[i]) ? q.open[i] : close;
    const next = candle(
      day.getTime(),
      open,
      valid(q.high?.[i]) ? q.high[i] : Math.max(open, close),
      valid(q.low?.[i]) ? q.low[i] : Math.min(open, close),
      close,
      q.volume?.[i] ?? 0
    );
    const prev = byKey.get(day.getTime());
    if (prev) {
      next.open = prev.open;
      next.high = Math.max(prev.high, next.high);
      next.low = Math.min(prev.low, next.low);
      next.volume = Math.max(prev.volume, next.volume);
    }
    byKey.set(day.getTime(), next);
  }
  // Bazı borsalarda (örn. PPFD.SG) son günlerin kapanışı boş gelir; güncel piyasa fiyatı kullanılır
  const price = result.meta?.regularMarketPrice;
  const at = result.meta?.regularMarketTime;
  if (typeof price === "number" && price > 0 && typeof at === "number") {
    const day = bucket(at * 1000);
    const bar = byKey.get(day.getTime());
    if (bar) {
      bar.close = price;
      bar.high = Math.max(bar.high, price);
      bar.low = Math.min(bar.low, price);
    } else {
      byKey.set(day.getTime(), candle(day.getTime(), price, price, price, price, 0));
    }
  }
  return Array.from(byKey.values());
}

function supportsTf(source: ProviderId, tf: SyncTf): boolean {
  if (tf === "3d") {
    return source === "BINANCE_SPOT" || source === "OKX_SPOT" || source === "GATE_SPOT";
  }
  // Gate takvim ayı mumu vermiyor
  return tf !== "1M" || source !== "GATE_SPOT";
}

export async function fetchCandles(
  candidate: ProviderCandidate,
  tf: SyncTf,
  from: number
): Promise<Candle[]> {
  const rows =
    candidate.source === "BINANCE_SPOT"
      ? await fetchBinance(candidate.providerSymbol, tf, from)
      : candidate.source === "OKX_SPOT"
      ? await fetchOkx(candidate.providerSymbol, tf, from)
      : candidate.source === "BYBIT_SPOT"
      ? await fetchBybit(candidate.providerSymbol, tf, from)
      : candidate.source === "GATE_SPOT"
      ? await fetchGate(candidate.providerSymbol, tf, from)
      : await fetchYahoo(candidate, tf === "3d" ? "1d" : tf, from);
  return rows
    .filter((c) => c.close > 0 && Number.isFinite(c.openTime.getTime()))
    .sort((a, b) => a.openTime.getTime() - b.openTime.getTime());
}

/** Daha önce bu seri için seçilmiş kaynağı döndürür (seri tek kaynaktan gelir). */
export function pickStoredCandidate(
  spec: SeriesSpec,
  records: Array<{
    symbol: string;
    timeframe: string;
    source: string;
    baseAsset: string | null;
    totalCandles: number;
  }>
): ProviderCandidate | null {
  const mine = records.filter(
    (r) => r.symbol === spec.symbol && r.timeframe === "1d" && r.totalCandles > 0
  );
  for (const candidate of spec.candidates) {
    const match = mine.find(
      (r) =>
        r.source === candidate.source &&
        // Yahoo'da hangi sembolün seçildiği baseAsset'te tutulur
        (candidate.source !== "YAHOO" || r.baseAsset === candidate.providerSymbol)
    );
    if (match) return candidate;
  }
  return null;
}

/**
 * Yahoo bazı takvim aylarını hiç döndürmüyor (örn. GC=F). Yalnızca eksik aylar
 * aynı kaynağın 1D mumlarından tamamlanır.
 */
async function fillMissingMonths(symbol: string) {
  const select = { openTime: true, open: true, high: true, low: true, close: true, volume: true };
  const monthly = await prisma.marketCandle.findMany({
    where: { symbol, timeframe: "1M" },
    select: { openTime: true },
  });
  const have = new Set(monthly.map((c) => c.openTime.getTime()));
  const daily = await prisma.marketCandle.findMany({
    where: { symbol, timeframe: "1d" },
    select,
    orderBy: { openTime: "asc" },
  });
  const missing = new Map<number, Candle>();
  for (const d of daily) {
    const key = monthStart(d.openTime.getTime());
    if (have.has(key)) continue;
    const bar = missing.get(key);
    if (!bar) {
      missing.set(key, { ...d, openTime: new Date(key) });
    } else {
      bar.high = Math.max(bar.high, d.high);
      bar.low = Math.min(bar.low, d.low);
      bar.close = d.close;
      bar.volume += d.volume;
    }
  }
  if (missing.size === 0) return;
  const now = Date.now();
  await prisma.marketCandle.createMany({
    data: Array.from(missing.values()).map((c) => ({
      ...c,
      symbol,
      timeframe: "1M",
      closeTime: new Date(candleEnd(c.openTime.getTime(), "1M") - 1),
      isClosed: candleEnd(c.openTime.getTime(), "1M") <= now,
    })),
    skipDuplicates: true,
  });
}

async function syncTimeframe(
  spec: SeriesSpec,
  candidate: ProviderCandidate,
  tf: SyncTf,
  startMs: number,
  prefetched?: Candle[],
  backfillHead = true
) {
  const where = { symbol: spec.symbol, timeframe: tf };
  const stats = await prisma.marketCandle.aggregate({
    where,
    _min: { openTime: true },
    _max: { openTime: true },
  });
  const dbMin = stats._min.openTime?.getTime();
  const dbMax = stats._max.openTime?.getTime();
  const before = await prisma.marketCandle.count({ where });
  let from = startMs - LOOKBACK_MS;
  if (tf === "1M") {
    // Aylık seri, mevcut 1D başlangıcını içeren aydan başlar
    const daily = await prisma.marketCandle.aggregate({
      where: { symbol: spec.symbol, timeframe: "1d" },
      _min: { openTime: true },
    });
    from = monthStart(daily._min.openTime?.getTime() ?? startMs);
  }

  // Bu tarihten itibaren mumlar üzerine yazılır (en son mum dahil)
  let overwriteFrom = dbMax;
  if (dbMax !== undefined && candidate.source !== "YAHOO") {
    const open = await prisma.marketCandle.findFirst({
      where: { ...where, isClosed: false, openTime: { gte: new Date(dbMax - UNCLOSED_WINDOW_MS) } },
      orderBy: { openTime: "asc" },
      select: { openTime: true },
    });
    overwriteFrom = Math.min(dbMax - 2 * TF_MS[tf], open?.openTime.getTime() ?? dbMax);
    overwriteFrom = Math.max(overwriteFrom, dbMin!);
  }

  let fetched: Candle[];
  if (prefetched) {
    fetched = prefetched;
  } else if (dbMin === undefined || overwriteFrom === undefined) {
    // US-160: yeni serinin geçmişi kaynağın en eski mumundan başlar
    fetched = await fetchCandles(candidate, tf, 0);
  } else {
    const checkSplit = backfillHead && tf === "1d" && isSplittable(candidate);
    fetched = await fetchCandles(
      candidate,
      tf,
      Math.max(from, overwriteFrom - (checkSplit ? SPLIT_WINDOW_MS : 0))
    );
    if (checkSplit) {
      const ratio = await splitRatio(spec.symbol, fetched, dbMax!);
      if (ratio !== null) throw new SplitDetected(ratio);
    }
    if (backfillHead && tf !== "1M" && dbMin > startMs) {
      const head = await fetchCandles(candidate, tf, from);
      fetched = [...head.filter((c) => c.openTime.getTime() < dbMin), ...fetched];
    }
  }
  if (fetched.length === 0 && dbMax === undefined) {
    throw new Error(`${candidate.source} ${tf} mumu döndürmedi`);
  }

  const now = Date.now();
  const toRow = (c: Candle) => ({
    ...c,
    symbol: spec.symbol,
    timeframe: tf,
    closeTime: new Date(candleEnd(c.openTime.getTime(), tf) - 1),
    isClosed: candleEnd(c.openTime.getTime(), tf) <= now,
  });
  const fresh = fetched.filter(
    (c) => overwriteFrom === undefined || c.openTime.getTime() < overwriteFrom
  );
  if (fresh.length > 0) {
    await prisma.marketCandle.createMany({ data: fresh.map(toRow), skipDuplicates: true });
  }
  for (const c of fetched) {
    if (overwriteFrom === undefined || c.openTime.getTime() < overwriteFrom) continue;
    const row = toRow(c);
    await prisma.marketCandle.upsert({
      where: {
        symbol_timeframe_openTime: { symbol: spec.symbol, timeframe: tf, openTime: c.openTime },
      },
      create: row,
      update: row,
    });
  }

  if (tf === "1M" && candidate.source === "YAHOO") await fillMissingMonths(spec.symbol);

  return saveSyncRecord(spec, candidate, tf, before);
}

export async function saveSyncRecord(
  spec: SeriesSpec,
  candidate: ProviderCandidate,
  tf: SyncTf,
  before: number
) {
  const where = { symbol: spec.symbol, timeframe: tf };
  const after = await prisma.marketCandle.aggregate({
    where,
    _count: { _all: true },
    _min: { openTime: true },
    _max: { openTime: true },
  });
  const meta = {
    status: "SYNCED",
    errorMessage: null,
    baseAsset: candidate.source === "YAHOO" ? candidate.providerSymbol : undefined,
    firstCandleTime: after._min.openTime,
    lastCandleTime: after._max.openTime,
    totalCandles: after._count._all,
    lastSyncedAt: new Date(),
  };
  await prisma.marketDataSync.upsert({
    where: {
      symbol_timeframe_source: { symbol: spec.symbol, timeframe: tf, source: candidate.source },
    },
    create: {
      ...meta,
      symbol: spec.symbol,
      timeframe: tf,
      source: candidate.source,
      category: spec.syncCategory,
    },
    update: meta,
  });
  return {
    timeframe: tf,
    inserted: after._count._all - before,
    total: after._count._all,
    first: after._min.openTime?.toISOString().slice(0, 10) ?? null,
    last: after._max.openTime?.toISOString().slice(0, 10) ?? null,
  };
}

// ---------------------------------------------------------------- US-161 üretilen 3D

const DERIVED_SOURCE = "DERIVED_1D";

/**
 * Kaynağı 3D vermeyen seride 3D mumları DB'deki 1D'den üretir (ek istek yok).
 * Yahoo: art arda 3 işlem günü; diğerleri: 3 takvim günü. Gruplama ilk 1D mumundan sayılır.
 * Normalde yalnızca son mumdan itibaren hesaplanır. Hiçbir mum kaldırılmaz: baştan gruplama
 * eski mumlarla çakışacaksa mevcut gruplama korunur (US-161 2.2/4 onay bekliyor).
 */
async function derive3d(
  spec: SeriesSpec,
  candidate: ProviderCandidate,
  force = false,
  keepGrouping = false
): Promise<SeriesSyncResult["timeframes"][number] | null> {
  const symbol = spec.symbol;
  const calendar = candidate.source !== "YAHOO";
  const where3 = { symbol, timeframe: "3d" };
  const where1 = { symbol, timeframe: "1d" };
  const key = { symbol_timeframe_source: { symbol, timeframe: "3d", source: DERIVED_SOURCE } };

  const derived = await prisma.marketDataSync.findMany({
    where: { ...where3, source: DERIVED_SOURCE },
  });
  const before = await prisma.marketCandle.count({ where: where3 });
  // Üretilmemiş (kaynaktan gelmiş) 3D mumlarına dokunulmaz
  if (before > 0 && derived.length === 0) return null;

  const firstDaily = await prisma.marketCandle.findFirst({
    where: where1,
    orderBy: { openTime: "asc" },
  });
  if (!firstDaily) return null;
  const first = await prisma.marketCandle.findFirst({ where: where3, orderBy: { openTime: "asc" } });
  const last = await prisma.marketCandle.findFirst({ where: where3, orderBy: { openTime: "desc" } });
  const anchor = (keepGrouping && first ? first : firstDaily).openTime.getTime();

  let full = !keepGrouping && (force || !first || !last || first.openTime.getTime() !== anchor);
  if (!full && !keepGrouping && !calendar) {
    const older = { openTime: { lt: last!.openTime } };
    const days = await prisma.marketCandle.count({ where: { ...where1, ...older } });
    const bars = await prisma.marketCandle.count({ where: { ...where3, ...older } });
    full = days !== 3 * bars;
  }
  const since = full || !last ? {} : { openTime: { gte: last.openTime } };
  const daily = await prisma.marketCandle.findMany({
    where: { ...where1, ...since },
    orderBy: { openTime: "asc" },
  });

  const bars = new Map<number, Candle & { days: number; end: number; lastClosed: boolean }>();
  daily.forEach((d, i) => {
    const t = d.openTime.getTime();
    const openMs = calendar
      ? anchor + Math.floor((t - anchor) / (3 * DAY_MS)) * 3 * DAY_MS
      : daily[i - (i % 3)].openTime.getTime();
    const bar = bars.get(openMs);
    if (!bar) {
      bars.set(openMs, {
        openTime: new Date(openMs),
        open: d.open,
        high: d.high,
        low: d.low,
        close: d.close,
        volume: d.volume,
        days: 1,
        end: t,
        lastClosed: d.isClosed,
      });
    } else {
      bar.high = Math.max(bar.high, d.high);
      bar.low = Math.min(bar.low, d.low);
      bar.close = d.close;
      bar.volume += d.volume;
      bar.days += 1;
      bar.end = t;
      bar.lastClosed = d.isClosed;
    }
  });

  const existing = await prisma.marketCandle.findMany({ where: { ...where3, ...since } });
  if (full && existing.some((r) => !bars.has(r.openTime.getTime()))) {
    return derive3d(spec, candidate, false, true);
  }

  const now = Date.now();
  const list = Array.from(bars.entries());
  const rows = list.map(([openMs, { days, end, lastClosed, ...bar }], i) => ({
    ...bar,
    ...where3,
    closeTime: new Date((calendar ? openMs + 3 * DAY_MS : end + DAY_MS) - 1),
    isClosed: calendar
      ? openMs + 3 * DAY_MS <= now
      : i < list.length - 1 || (days === 3 && lastClosed),
  }));

  // Önce "üretilmiş" kaydı yazılır: yarıda kalırsa sonraki tur tamamlayabilsin
  const meta = { status: "SYNCED", errorMessage: null, lastSyncedAt: new Date() };
  await prisma.marketDataSync.upsert({
    where: key,
    create: { ...meta, ...where3, source: DERIVED_SOURCE, category: spec.syncCategory },
    update: meta,
  });

  const old = new Map(existing.map((r) => [r.openTime.getTime(), r]));
  const created = rows.filter((r) => !old.has(r.openTime.getTime()));
  for (let i = 0; i < created.length; i += WRITE_CHUNK) {
    await prisma.marketCandle.createMany({
      data: created.slice(i, i + WRITE_CHUNK),
      skipDuplicates: true,
    });
  }
  const changed = rows.filter((r) => {
    const o = old.get(r.openTime.getTime());
    return (
      o &&
      (o.open !== r.open ||
        o.high !== r.high ||
        o.low !== r.low ||
        o.close !== r.close ||
        o.volume !== r.volume ||
        o.isClosed !== r.isClosed)
    );
  });
  for (let i = 0; i < changed.length; i += WRITE_CHUNK) {
    await prisma.$transaction(
      changed.slice(i, i + WRITE_CHUNK).map((r) =>
        prisma.marketCandle.updateMany({ where: { ...where3, openTime: r.openTime }, data: r })
      )
    );
  }

  const after = await prisma.marketCandle.aggregate({
    where: where3,
    _count: { _all: true },
    _min: { openTime: true },
    _max: { openTime: true },
  });
  await prisma.marketDataSync.update({
    where: key,
    data: {
      firstCandleTime: after._min.openTime,
      lastCandleTime: after._max.openTime,
      totalCandles: after._count._all,
    },
  });
  return {
    timeframe: "3d" as const,
    inserted: after._count._all - before,
    total: after._count._all,
    first: after._min.openTime?.toISOString().slice(0, 10) ?? null,
    last: after._max.openTime?.toISOString().slice(0, 10) ?? null,
  };
}

/** Ağ isteği olmadan, DB'deki 1D'den 3D üretir; kaynağı 3D veren seride null. */
export function deriveMissing3d(spec: SeriesSpec) {
  return withSeriesLock(spec.symbol, async () => {
    const records = await prisma.marketDataSync.findMany({
      where: { symbol: spec.symbol, timeframe: "1d" },
    });
    const candidate = pickStoredCandidate(spec, records) ?? spec.candidates[0];
    return supportsTf(candidate.source, "3d") ? null : derive3d(spec, candidate);
  });
}

// ---------------------------------------------------------------- US-160 bölünme

const SPLIT_WINDOW_MS = 14 * DAY_MS;

class SplitDetected extends Error {
  constructor(readonly ratio: number) {
    super("Hisse bölünmesi: geçmiş yeniden ölçekleniyor");
  }
}

/** Yalnızca hisse/fon serileri bölünür (döviz ve vadeli hariç). */
function isSplittable(candidate: ProviderCandidate): boolean {
  return candidate.source === "YAHOO" && !/=[XF]$/.test(candidate.providerSymbol);
}

/**
 * Kapanmış günlerde kaynak/DB kapanış oranı hepsinde aynı ve 1'den belirgin farklıysa
 * Yahoo geçmişi yeniden ölçeklemiştir; oran döner.
 */
async function splitRatio(symbol: string, fetched: Candle[], dbMax: number) {
  const rows = await prisma.marketCandle.findMany({
    where: {
      symbol,
      timeframe: "1d",
      openTime: { gte: new Date(dbMax - SPLIT_WINDOW_MS), lt: new Date(dbMax) },
    },
    select: { openTime: true, close: true },
    orderBy: { openTime: "asc" },
  });
  const fresh = new Map(fetched.map((c) => [c.openTime.getTime(), c.close]));
  const ratios = rows
    .filter((r) => fresh.has(r.openTime.getTime()) && r.close > 0)
    .slice(0, 3)
    .map((r) => fresh.get(r.openTime.getTime())! / r.close);
  if (ratios.length < 2) return null;
  const [first] = ratios;
  const same = ratios.every((r) => Math.abs(r / first - 1) < 0.01);
  return same && Math.abs(first - 1) > 0.02 ? first : null;
}

const WRITE_CHUNK = 500;

/** Serinin tüm geçmişini kaynaktan yeniden yazar; kaynağın vermediği mumlar oranla ölçeklenir. */
async function rewriteSeries(spec: SeriesSpec, candidate: ProviderCandidate, ratio: number) {
  const now = Date.now();
  // Önce hepsi çekilir: kaynak hata verirse DB'ye dokunulmaz
  const fetched = new Map<SyncTf, Candle[]>();
  for (const tf of ["1d", "1w", "1M"] as SyncTf[]) {
    fetched.set(tf, await fetchCandles(candidate, tf, 0));
  }
  for (const [tf, rows] of fetched) {
    const byTime = new Map(rows.map((c) => [c.openTime.getTime(), c]));
    const existing = await prisma.marketCandle.findMany({
      where: { symbol: spec.symbol, timeframe: tf },
    });
    for (const r of existing) {
      if (byTime.has(r.openTime.getTime())) continue;
      byTime.set(r.openTime.getTime(), {
        openTime: r.openTime,
        open: r.open * ratio,
        high: r.high * ratio,
        low: r.low * ratio,
        close: r.close * ratio,
        volume: r.volume,
      });
    }
    const all = Array.from(byTime.values());
    for (let i = 0; i < all.length; i += WRITE_CHUNK) {
      await prisma.$transaction(
        all.slice(i, i + WRITE_CHUNK).map((c) => {
          const row = {
            ...c,
            symbol: spec.symbol,
            timeframe: tf,
            closeTime: new Date(candleEnd(c.openTime.getTime(), tf) - 1),
            isClosed: candleEnd(c.openTime.getTime(), tf) <= now,
          };
          return prisma.marketCandle.upsert({
            where: {
              symbol_timeframe_openTime: { symbol: spec.symbol, timeframe: tf, openTime: c.openTime },
            },
            create: row,
            update: row,
          });
        })
      );
    }
    await saveSyncRecord(spec, candidate, tf, existing.length);
  }
  await rebuild2w(spec, candidate, true);
  await derive3d(spec, candidate, true);
}

/** 2W tüm geçmişi 1W'den üretir; `overwrite` = mevcut kovalar da yeniden yazılır. */
async function rebuild2w(spec: SeriesSpec, candidate: ProviderCandidate, overwrite: boolean) {
  const where = { symbol: spec.symbol, timeframe: "2w" };
  const first = await prisma.marketCandle.findFirst({ where, orderBy: { openTime: "asc" } });
  const weekly = await prisma.marketCandle.findMany({
    where: { symbol: spec.symbol, timeframe: "1w" },
    orderBy: { openTime: "asc" },
  });
  const buckets = aggregate2w(weekly);
  await sync2wCandlesFrom1w(prisma, spec.symbol, baseAssetOf(spec, candidate), {
    source: candidate.source,
    category: spec.syncCategory,
  });
  // Eskiden tek haftadan kurulmuş olabilen ilk kova (veya bölünmede hepsi) güncellenir
  const stale = overwrite
    ? buckets
    : buckets.filter((b) => b.openTime.getTime() === first?.openTime.getTime());
  for (let i = 0; i < stale.length; i += WRITE_CHUNK) {
    await prisma.$transaction(
      stale.slice(i, i + WRITE_CHUNK).map(({ openTime, ...values }) =>
        prisma.marketCandle.updateMany({ where: { ...where, openTime }, data: values })
      )
    );
  }
}

function baseAssetOf(spec: SeriesSpec, candidate: ProviderCandidate): string {
  return candidate.source === "YAHOO"
    ? candidate.providerSymbol
    : spec.symbol.replace(/USDT$/, "");
}

/** sync2wCandlesFrom1w ile aynı pazartesi hizalı 14 günlük kovalar. */
function aggregate2w(weekly: Candle[]): Candle[] {
  const epoch = Date.UTC(1970, 0, 5);
  const out = new Map<number, Candle>();
  for (const w of weekly) {
    const key = Math.floor((w.openTime.getTime() - epoch) / (14 * DAY_MS)) * 14 * DAY_MS + epoch;
    const bar = out.get(key);
    if (!bar) {
      out.set(key, {
        openTime: new Date(key),
        open: w.open,
        high: w.high,
        low: w.low,
        close: w.close,
        volume: w.volume,
      });
    } else {
      bar.high = Math.max(bar.high, w.high);
      bar.low = Math.min(bar.low, w.low);
      bar.close = w.close;
      bar.volume += w.volume;
    }
  }
  return Array.from(out.values());
}

// ---------------------------------------------------------------- US-160 tam geçmiş

/** Eklenen eski kısımla mevcut ilk mumlar aynı fiyat ölçeğinde olmalı. */
const SCALE_CHECK: Record<string, number> = { XAUUSD: 0.02, EURUSD: 0.01 };

export interface BackfillResult {
  symbol: string;
  source: string | null;
  added: number;
  first: string | null;
  error?: string;
}

/** DB'deki ilk mumdan önceki kısmı kayıtlı kaynaktan ekler; mevcut mumlara dokunmaz. */
export function backfillHistory(spec: SeriesSpec): Promise<BackfillResult> {
  return withSeriesLock(spec.symbol, async () => {
    const result: BackfillResult = { symbol: spec.symbol, source: null, added: 0, first: null };
    try {
      const records = await prisma.marketDataSync.findMany({
        where: { symbol: spec.symbol, timeframe: "1d" },
      });
      const stored = pickStoredCandidate(spec, records);
      // Henüz mumu olmayan seri (örn. XAGUSD) normal senkronla baştan kurulur
      const count = await prisma.marketCandle.count({
        where: { symbol: spec.symbol, timeframe: "1d" },
      });
      const candidate = stored ?? spec.candidates[0];
      result.source = `${candidate.source} ${candidate.providerSymbol}`;
      if (count === 0) {
        const synced = await runSeries(spec, PORTFOLIO_EPOCH_MS, "full");
        if (!synced.ok) throw new Error(synced.error);
        // Yeni seri zaten en eski mumdan kuruldu
        const made = await prisma.marketCandle.aggregate({
          where: { symbol: spec.symbol, timeframe: "1d" },
          _count: { _all: true },
          _min: { openTime: true },
        });
        result.added = made._count._all;
        result.first = made._min.openTime?.toISOString().slice(0, 10) ?? null;
        return result;
      }

      for (const tf of ["1d", "3d", "1w", "1M"] as SyncTf[]) {
        if (!supportsTf(candidate.source, tf)) continue;
        const where = { symbol: spec.symbol, timeframe: tf };
        const min = await prisma.marketCandle.aggregate({ where, _min: { openTime: true } });
        const dbMin = min._min.openTime;
        if (!dbMin) continue;
        const rows = await fetchCandles(candidate, tf, 0);

        const tolerance = SCALE_CHECK[spec.symbol];
        if (tolerance && tf === "1d") {
          const overlap = await prisma.marketCandle.findMany({
            where: { ...where, openTime: { gte: dbMin } },
            orderBy: { openTime: "asc" },
            take: 60,
            select: { openTime: true, close: true },
          });
          const fresh = new Map(rows.map((c) => [c.openTime.getTime(), c.close]));
          const diffs = overlap
            .filter((r) => fresh.has(r.openTime.getTime()))
            .map((r) => Math.abs(fresh.get(r.openTime.getTime())! / r.close - 1))
            .sort((a, b) => a - b);
          const median = diffs[Math.floor(diffs.length / 2)];
          if (diffs.length < 20 || median > tolerance) {
            throw new Error(
              `Fiyat ölçeği uyumsuz: ${diffs.length} ortak gün, ortanca fark %${(median * 100).toFixed(2)}`
            );
          }
        }

        const now = Date.now();
        // Yeniden eskiye küçük parçalar: yarıda kalırsa seri kesintisiz kalır ve devam eder
        const older = rows.filter((c) => c.openTime < dbMin).reverse();
        for (let i = 0; i < older.length; i += WRITE_CHUNK) {
          const res = await prisma.marketCandle.createMany({
            data: older.slice(i, i + WRITE_CHUNK).map((c) => ({
              ...c,
              ...where,
              closeTime: new Date(candleEnd(c.openTime.getTime(), tf) - 1),
              isClosed: candleEnd(c.openTime.getTime(), tf) <= now,
            })),
            skipDuplicates: true,
          });
          result.added += res.count;
        }
        if (tf === "1M" && candidate.source === "YAHOO") await fillMissingMonths(spec.symbol);
        await saveSyncRecord(spec, candidate, tf, 0);
      }
      await rebuild2w(spec, candidate, false);
      if (!supportsTf(candidate.source, "3d")) await derive3d(spec, candidate);
      const first = await prisma.marketCandle.aggregate({
        where: { symbol: spec.symbol, timeframe: "1d" },
        _min: { openTime: true },
      });
      result.first = first._min.openTime?.toISOString().slice(0, 10) ?? null;
    } catch (error) {
      result.error = (error instanceof Error ? error.message : String(error)).slice(0, 300);
    }
    return result;
  });
}

async function markError(spec: SeriesSpec, source: ProviderId, message: string) {
  await prisma.marketDataSync.upsert({
    where: { symbol_timeframe_source: { symbol: spec.symbol, timeframe: "1d", source } },
    create: {
      symbol: spec.symbol,
      timeframe: "1d",
      source,
      category: spec.syncCategory,
      status: "ERROR",
      errorMessage: message,
    },
    update: { status: "ERROR", errorMessage: message },
  });
}

/** "tick" = yalnızca 1D çekilir; üst periyotların açık mumu DB'deki 1D'den güncellenir. */
export type SyncMode = "full" | "tick";

export function syncSeries(
  spec: SeriesSpec,
  startMs: number,
  mode: SyncMode = "full"
): Promise<SeriesSyncResult> {
  return withSeriesLock(spec.symbol, () => runSeries(spec, startMs, mode));
}

async function runSeries(
  spec: SeriesSpec,
  startMs: number,
  mode: SyncMode
): Promise<SeriesSyncResult> {
  const result: SeriesSyncResult = {
    symbol: spec.symbol,
    ok: false,
    source: null,
    timeframes: [],
    skipped: [],
  };
  let candidate: ProviderCandidate = spec.candidates[0];
  try {
    const records = await prisma.marketDataSync.findMany({
      where: { symbol: spec.symbol, timeframe: "1d" },
    });
    const stored = pickStoredCandidate(spec, records);
    let firstDaily: Candle[] | undefined;
    if (stored) {
      candidate = stored;
    } else {
      // Kaynak ilk kez seçiliyor. DB'de mum varsa yalnızca eksikler çekilir.
      const existing = await prisma.marketCandle.count({
        where: { symbol: spec.symbol, timeframe: "1d" },
      });
      let found = false;
      for (const option of spec.candidates) {
        candidate = option;
        const rows = await fetchCandles(option, "1d", 0);
        if (rows.length > 0) {
          found = true;
          if (existing === 0) firstDaily = rows;
          break;
        }
      }
      if (!found) throw new Error("Hiçbir kaynakta veri bulunamadı");
    }
    result.source = candidate.source;

    const timeframes: SyncTf[] = mode === "full" ? ["1d", "3d", "1w", "1M"] : ["1d"];
    for (const tf of timeframes) {
      if (!supportsTf(candidate.source, tf)) {
        if (tf === "3d") continue; // aşağıda 1D'den üretilir
        result.skipped.push({ timeframe: tf, reason: `${candidate.source} ${tf} vermiyor` });
        continue;
      }
      result.timeframes.push(
        await syncTimeframe(
          spec,
          candidate,
          tf,
          startMs,
          tf === "1d" ? firstDaily : undefined,
          mode === "full"
        )
      );
    }

    if (mode === "full") {
      const had2w = await prisma.marketCandle.count({
        where: { symbol: spec.symbol, timeframe: "2w" },
      });
      const two = await sync2wCandlesFrom1w(
        prisma,
        spec.symbol,
        candidate.source === "YAHOO"
          ? candidate.providerSymbol
          : spec.symbol.replace(/USDT$/, ""),
        { onlyTail: true, source: candidate.source, category: spec.syncCategory }
      );
      result.timeframes.push({
        timeframe: "2w",
        inserted: two.totalCandles - had2w,
        total: two.totalCandles,
        first: null,
        last: two.lastCandleTime?.slice(0, 10) ?? null,
      });
    }

    // Açık 3D/1W/2W/1M mumlarının kapanışı son 1D mumuna eşitlenir
    await reconcileLiveCandlesForSymbol(prisma, spec.symbol);
    if (!supportsTf(candidate.source, "3d")) {
      const three = await derive3d(spec, candidate);
      if (three) result.timeframes.push(three);
    }
    result.ok = true;
  } catch (caught) {
    let error = caught;
    if (error instanceof SplitDetected) {
      try {
        await rewriteSeries(spec, candidate, error.ratio);
        await reconcileLiveCandlesForSymbol(prisma, spec.symbol);
        result.ok = true;
        return result;
      } catch (again) {
        error = again;
      }
    }
    const message = error instanceof Error ? error.message : String(error);
    result.error = message.slice(0, 300);
    if (error instanceof RateLimitedError) {
      // Kaynak beklemede: veri gecikmiş sayılır, seri hatalı işaretlenmez
      result.retryAt = error.until;
    } else {
      if (mode === "full") console.error(`portfolio sync ${spec.symbol}:`, message);
      await markError(spec, candidate.source, result.error).catch(() => {});
    }
  }
  return result;
}

/** Güncellenecek tüm seriler (portföy + döviz + VSF Charts) ve portföy başlangıcı. */
export async function buildSeriesList(): Promise<{ specs: SeriesSpec[]; startMs: number }> {
  const holdings = await prisma.portfolioHolding.findMany({
    include: { transactions: { select: { date: true } } },
  });
  const startMs = Math.min(
    PORTFOLIO_EPOCH_MS,
    ...holdings.flatMap((h) => h.transactions.map((t) => t.date.getTime()))
  );

  const specs = new Map<string, SeriesSpec>();
  for (const fx of Object.values(FX_SERIES)) specs.set(fx.symbol, fx);
  specs.set(XAGUSD_SERIES.symbol, XAGUSD_SERIES);
  for (const extra of EXTRA_SERIES) specs.set(extra.symbol, extra);
  for (const h of holdings) {
    const asset = resolveAsset(h.ticker, h.category);
    if (asset.kind === "series") specs.set(asset.series.symbol, asset.series);
  }
  // US-222: en sona yazılır; aynı adlı bir portföy kaydı serinin kaynağını değiştiremez
  for (const lesson of LESSON_ONLY_SERIES) specs.set(lesson.symbol, lesson);

  // Charts listesindeki portföy dışı ürünler de güncellenir (hataları portföy uyarısını etkilemez)
  const daily = await prisma.marketCandle.groupBy({
    by: ["symbol"],
    where: { timeframe: "1d" },
  });
  const records = await prisma.marketDataSync.findMany({ where: { timeframe: "1d" } });
  for (const { symbol } of daily) {
    if (specs.has(symbol) || RETIRED_SERIES.has(symbol)) continue;
    const { spec } = describeChartAsset(symbol, records);
    if (spec) specs.set(symbol, spec);
  }
  return { specs: Array.from(specs.values()), startMs };
}

/** Son 1D mumu, mevcut bir 3D/1W/1M mumunun döneminden sonraysa kaynaktan çekmek gerekir. */
export async function hasNewPeriod(symbol: string, source: ProviderId): Promise<boolean> {
  const rows = await prisma.marketCandle.groupBy({
    by: ["timeframe"],
    where: { symbol, timeframe: { in: ["1d", "3d", "1w", "1M"] } },
    _max: { openTime: true },
  });
  const last = new Map(rows.map((r) => [r.timeframe, r._max.openTime?.getTime()]));
  const daily = last.get("1d");
  if (daily === undefined) return true;
  return (["3d", "1w", "1M"] as SyncTf[]).some((tf) => {
    const open = last.get(tf);
    return supportsTf(source, tf) && open !== undefined && daily >= candleEnd(open, tf);
  });
}

async function runSync() {
  const { specs: queue, startMs } = await buildSeriesList();
  const results: SeriesSyncResult[] = [];
  // Yerel DB tek bağlantılı; düşük eşzamanlılık yeterli
  await Promise.all(
    Array.from({ length: 3 }, async () => {
      for (let spec = queue.shift(); spec; spec = queue.shift()) {
        results.push(await syncSeries(spec, startMs));
      }
    })
  );
  results.sort((a, b) => a.symbol.localeCompare(b.symbol));
  return results;
}

const globalState = globalThis as unknown as { portfolioSyncRunning?: boolean };

/** Aynı anda ikinci yenileme başlamaz; çalışan varsa null döner. */
export async function syncPortfolioCandles(): Promise<SeriesSyncResult[] | null> {
  if (globalState.portfolioSyncRunning) return null;
  globalState.portfolioSyncRunning = true;
  try {
    return await runManual(runSync);
  } finally {
    globalState.portfolioSyncRunning = false;
  }
}

/** VSF Charts "Fiyatı Yenile": yalnızca verilen ürün, kendi kayıtlı kaynağından. */
export async function syncChartSymbol(symbol: string): Promise<SeriesSyncResult | null> {
  const records = await prisma.marketDataSync.findMany({
    where: { symbol, timeframe: "1d" },
  });
  const { spec } = describeChartAsset(symbol, records);
  if (!spec) return null;
  return runManual(() => syncSeries(spec, PORTFOLIO_EPOCH_MS));
}
