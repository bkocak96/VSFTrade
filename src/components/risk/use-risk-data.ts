"use client";

/**
 * US-218: Trading Master King 2 veri kaynağı. Yalnızca GET (okuma) uçları
 * kullanılır. Bölüm bileşenleri bu dosyaya bağlı değildir; başka bir kaynak
 * aynı `AssetRef` + pozisyon yapısını vererek onları kullanabilir.
 */
import * as React from "react";
import { resolveAsset } from "@/lib/portfolio-symbols";
import { buildMarket, type DailySeries, type Market } from "@/lib/risk-math";

export interface AssetRef {
  key: string;
  label: string;
  isCash: boolean;
  /** Günlük mum sembolü; null = USD nakit (serisi gerekmez). */
  symbol: string | null;
  currency: "USD" | "EUR" | "TRY";
  /** true = seri ters çevrilir (TRY nakit için 1/USDTRY). */
  invert?: boolean;
}

export interface Holding {
  ref: AssetRef;
  valueUsd: number;
}

export interface FxRates {
  eurUsd: number;
  usdTry: number;
}

export interface ChartSymbol {
  symbol: string;
  baseAsset: string;
  quoteAsset: string;
  category: string;
}

export const CASH_REFS: AssetRef[] = [
  { key: "cash:USD", label: "USD", isCash: true, symbol: null, currency: "USD" },
  { key: "cash:EUR", label: "EUR", isCash: true, symbol: "EURUSD", currency: "USD" },
  { key: "cash:TRY", label: "TRY", isCash: true, symbol: "USDTRY", currency: "USD", invert: true },
];

export function chartSymbolRef(s: ChartSymbol): AssetRef {
  return {
    key: `series:${s.symbol}`,
    label: s.baseAsset,
    isCash: false,
    symbol: s.symbol,
    currency: s.quoteAsset === "EUR" || s.quoteAsset === "TRY" ? s.quoteAsset : "USD",
  };
}

/** Deneme portföyünde seçilebilen Charts ürünleri (döviz pariteleri nakit olarak sunulur). */
export function selectableSymbols(symbols: ChartSymbol[]): ChartSymbol[] {
  return symbols.filter((s) => s.category !== "FX" && s.quoteAsset !== "BTC");
}

async function getJson<T>(url: string): Promise<T> {
  const res = await fetch(url, { cache: "no-store" });
  if (!res.ok) throw new Error(`${url} → HTTP ${res.status}`);
  return res.json() as Promise<T>;
}

/* Seriler sayfa ömrü boyunca bellekte tutulur. */
const seriesCache = new Map<string, Promise<DailySeries | null>>();

/** 1g kapanışlar (kapanmamış bugünkü mum hariç). 404 = seri yok. */
function loadCandles(symbol: string): Promise<DailySeries | null> {
  let cached = seriesCache.get(symbol);
  if (!cached) {
    cached = (async () => {
      const url = `/api/crypto-charts/candles?symbol=${encodeURIComponent(symbol)}&timeframe=1d`;
      const res = await fetch(url, { cache: "no-store" });
      if (res.status === 404 || res.status === 400) return null;
      if (!res.ok) throw new Error(`${symbol} → HTTP ${res.status}`);
      const data: { candles: { time: number; close: number }[] } = await res.json();
      const today = new Date().toISOString().slice(0, 10);
      const series: DailySeries = { dates: [], closes: [] };
      for (const c of data.candles) {
        const date = new Date(c.time * 1000).toISOString().slice(0, 10);
        if (date >= today || !(c.close > 0)) continue;
        series.dates.push(date);
        series.closes.push(c.close);
      }
      return series.dates.length ? series : null;
    })();
    cached.catch(() => seriesCache.delete(symbol));
    seriesCache.set(symbol, cached);
  }
  return cached;
}

/** O günün (yoksa önceki günün) kapanışı. */
function rateOn(series: DailySeries, date: string): number {
  let lo = 0;
  let hi = series.dates.length - 1;
  let found = NaN;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (series.dates[mid] <= date) {
      found = series.closes[mid];
      lo = mid + 1;
    } else hi = mid - 1;
  }
  return found;
}

/** Seriyi USD'ye o günün kuruyla çevirir. Kuru olmayan günler atlanır. */
async function loadUsdSeries(ref: AssetRef): Promise<DailySeries | null> {
  const raw = await loadCandles(ref.symbol!);
  if (!raw) return null;
  if (ref.invert) return { dates: raw.dates, closes: raw.closes.map((c) => 1 / c) };
  if (ref.currency === "USD") return raw;
  const fx = await loadCandles(ref.currency === "EUR" ? "EURUSD" : "USDTRY");
  if (!fx) return null;
  const out: DailySeries = { dates: [], closes: [] };
  raw.dates.forEach((date, i) => {
    const rate = rateOn(fx, date);
    if (!(rate > 0)) return;
    out.dates.push(date);
    out.closes.push(ref.currency === "EUR" ? raw.closes[i] * rate : raw.closes[i] / rate);
  });
  return out.dates.length ? out : null;
}

export function useReferenceData() {
  const [symbols, setSymbols] = React.useState<ChartSymbol[]>([]);
  const [fx, setFx] = React.useState<FxRates | null>(null);
  const [error, setError] = React.useState<string | null>(null);

  React.useEffect(() => {
    let cancelled = false;
    Promise.all([
      getJson<{ symbols: ChartSymbol[] }>("/api/crypto-charts/symbols"),
      loadCandles("EURUSD"),
      loadCandles("USDTRY"),
    ])
      .then(([list, eur, lira]) => {
        if (cancelled) return;
        setSymbols(list.symbols);
        if (eur && lira) {
          setFx({ eurUsd: eur.closes[eur.closes.length - 1], usdTry: lira.closes[lira.closes.length - 1] });
        }
      })
      .catch((e: Error) => !cancelled && setError(e.message));
    return () => {
      cancelled = true;
    };
  }, []);

  return { symbols, fx, error };
}

interface ApiHolding {
  ticker: string;
  category: string;
  quantity: number;
  avgCostUsd: number;
}

interface ApiPrices {
  prices: Record<string, { priceUsd: number; nativeCurrency: "USD" | "EUR" | "TRY" }>;
}

/** Salt okunur gerçek portföy: miktar + DB'deki son kapanış. */
export async function loadPortfolioHoldings(): Promise<Holding[]> {
  const [rows, priced] = await Promise.all([
    getJson<ApiHolding[]>("/api/portfolio"),
    getJson<ApiPrices>("/api/portfolio/prices?source=db"),
  ]);
  const merged = new Map<string, Holding>();
  for (const h of rows) {
    if (!(h.quantity > 0)) continue;
    const ticker = h.ticker.toUpperCase().trim();
    const price = priced.prices[ticker];
    const valueUsd = h.quantity * (price?.priceUsd ?? h.avgCostUsd);
    if (!(valueUsd > 0)) continue;
    const isCash = h.category.toUpperCase().trim() === "CASH";
    const spec = resolveAsset(ticker, h.category);
    let ref: AssetRef;
    if (spec.kind === "usd") ref = CASH_REFS[0];
    else if (spec.kind === "fx") ref = CASH_REFS[spec.currency === "EUR" ? 1 : 2];
    else {
      ref = {
        key: `series:${spec.series.symbol}`,
        label: ticker,
        isCash,
        symbol: spec.series.symbol,
        currency: price?.nativeCurrency ?? spec.series.candidates[0].currency,
      };
    }
    const existing = merged.get(ref.key);
    if (existing) existing.valueUsd += valueUsd;
    else merged.set(ref.key, { ref, valueUsd });
  }
  return Array.from(merged.values()).sort((a, b) => b.valueUsd - a.valueUsd);
}

/**
 * Verilen varlıkların serilerini yükler ve ortak günlük ızgarayı kurar.
 * `symbols` (Charts listesi) gelmeden yükleme başlamaz: listede olmayan kripto
 * paritesi için mum ucu 404 döndüreceğinden istek hiç atılmaz.
 */
export function useMarket(refs: AssetRef[], symbols: ChartSymbol[]) {
  const [series, setSeries] = React.useState<Map<string, DailySeries | null>>(new Map());
  const [btc, setBtc] = React.useState<DailySeries | null>(null);
  const [error, setError] = React.useState<string | null>(null);
  const [attempt, setAttempt] = React.useState(0);

  const unique = React.useMemo(() => {
    const map = new Map<string, AssetRef>();
    for (const r of refs) map.set(r.key, r);
    return Array.from(map.values());
  }, [refs]);
  const pending = unique.filter((r) => r.symbol && !series.has(r.key));
  const pendingKey = pending.map((r) => r.key).join("|");
  const pendingRef = React.useRef(pending);
  pendingRef.current = pending;

  React.useEffect(() => {
    if (!symbols.length) return;
    let cancelled = false;
    const queue = [...pendingRef.current];
    const listed = new Set(symbols.map((s) => s.symbol));
    const loaded = new Map<string, DailySeries | null>();
    setError(null);
    const worker = async () => {
      for (let ref = queue.shift(); ref && !cancelled; ref = queue.shift()) {
        const unlisted = ref.symbol!.endsWith("USDT") && !listed.has(ref.symbol!);
        loaded.set(ref.key, unlisted ? null : await loadUsdSeries(ref));
      }
    };
    Promise.all([loadCandles("BTCUSDT"), ...Array.from({ length: 4 }, worker)])
      .then(([bitcoin]) => {
        if (cancelled) return;
        if (!bitcoin) throw new Error("BTCUSDT");
        setBtc(bitcoin);
        if (loaded.size) setSeries((prev) => new Map([...prev, ...loaded]));
      })
      .catch((e: Error) => !cancelled && setError(e.message));
    return () => {
      cancelled = true;
    };
  }, [pendingKey, attempt, symbols]);

  const market = React.useMemo<Market | null>(() => {
    if (!btc) return null;
    return buildMarket(
      btc,
      unique
        .filter((r) => !r.symbol || series.has(r.key))
        .map((r) => ({
          key: r.key,
          label: r.label,
          isCash: r.isCash,
          constant: !r.symbol,
          series: r.symbol ? series.get(r.key) ?? null : null,
        }))
    );
  }, [btc, series, unique]);

  return {
    market,
    loading: !btc || pending.length > 0,
    error,
    retry: () => setAttempt((n) => n + 1),
  };
}
