/**
 * US-155: Portföy fiyat ve döviz serileri yalnızca yerel DB'den okunur (dış ağ yok).
 */
import { prisma } from "@/lib/prisma";
import {
  FX_SERIES,
  resolveAsset,
  type AssetSpec,
  type Currency,
} from "@/lib/portfolio-symbols";
import { PORTFOLIO_EPOCH_MS, pickStoredCandidate } from "@/lib/portfolio-candle-sync";

interface Series {
  dates: string[];
  closes: number[];
}

/** O günün kapanışı; yoksa bir önceki; seri daha sonra başlıyorsa ilk kapanış. */
export function closeOn(series: Series, date: string): number {
  let lo = 0;
  let hi = series.dates.length - 1;
  let idx = 0;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (series.dates[mid] <= date) {
      idx = mid;
      lo = mid + 1;
    } else {
      hi = mid - 1;
    }
  }
  return series.closes[idx] ?? 0;
}

export function latestClose(series: Series): number {
  return series.closes[series.closes.length - 1] ?? 0;
}

async function readSeries(symbol: string, fromMs: number): Promise<Series> {
  const rows = await prisma.marketCandle.findMany({
    where: { symbol, timeframe: "1d", openTime: { gte: new Date(fromMs - 14 * 86400000) } },
    select: { openTime: true, close: true },
    orderBy: { openTime: "asc" },
  });
  return {
    dates: rows.map((r) => r.openTime.toISOString().slice(0, 10)),
    closes: rows.map((r) => r.close),
  };
}

export interface DbAsset {
  ticker: string;
  spec: AssetSpec;
  /** false = DB'de mum yok (ortalama maliyet kullanılır). */
  hasData: boolean;
  currency: Currency;
  /** Sağlayıcı kodu veya sabit kur açıklaması. */
  source: string;
  /** Verilen güne ait birim fiyat (kaynağın para biriminde). */
  nativeOn: (date: string) => number;
  latestNative: () => number;
}

export async function loadPortfolioMarket(
  holdings: Array<{ ticker: string; category: string }>,
  fromMs: number = PORTFOLIO_EPOCH_MS
) {
  const start = Math.min(fromMs, PORTFOLIO_EPOCH_MS);
  const specs = holdings.map((h) => resolveAsset(h.ticker, h.category));

  const symbols = new Set<string>(["EURUSD", "USDTRY", "BTCUSDT"]);
  for (const s of specs) if (s.kind === "series") symbols.add(s.series.symbol);
  const seriesMap = new Map<string, Series>();
  for (const symbol of symbols) {
    seriesMap.set(symbol, await readSeries(symbol, start));
  }
  const records = await prisma.marketDataSync.findMany({
    where: { symbol: { in: Array.from(symbols) }, timeframe: "1d" },
  });

  const eurUsdSeries = seriesMap.get(FX_SERIES.EURUSD.symbol)!;
  const usdTrySeries = seriesMap.get(FX_SERIES.USDTRY.symbol)!;
  // DB henüz boşsa gösterim bozulmasın diye kullanılan yedek kurlar
  const eurUsdOn = (date: string) => closeOn(eurUsdSeries, date) || 1.1248;
  const usdTryOn = (date: string) => closeOn(usdTrySeries, date) || 49.47;
  const latestFx = {
    eurUsd: latestClose(eurUsdSeries) || 1.1248,
    usdTry: latestClose(usdTrySeries) || 49.47,
  };

  const syncTimes: number[] = [];
  const unsynced: string[] = [];

  const assets: DbAsset[] = holdings.map((h, i) => {
    const spec = specs[i];
    const ticker = String(h.ticker).toUpperCase().trim();
    if (spec.kind === "usd") {
      return {
        ticker,
        spec,
        hasData: true,
        currency: "USD",
        source: "1:1 USD",
        nativeOn: () => 1,
        latestNative: () => 1,
      };
    }

    const symbol =
      spec.kind === "series"
        ? spec.series.symbol
        : spec.currency === "EUR"
        ? "EURUSD"
        : "USDTRY";
    const series = seriesMap.get(symbol)!;
    const stored =
      spec.kind === "series"
        ? pickStoredCandidate(spec.series, records)
        : FX_SERIES[symbol as "EURUSD" | "USDTRY"].candidates[0];
    const own = records.find((r) => r.symbol === symbol && r.source === stored?.source);
    const failed = records.some((r) => r.symbol === symbol && r.status === "ERROR");
    const hasData = series.dates.length > 0 && !!stored;
    if (!hasData || failed || !own?.lastSyncedAt) unsynced.push(ticker);
    if (hasData && !failed && own?.lastSyncedAt) syncTimes.push(own.lastSyncedAt.getTime());

    if (spec.kind === "fx") {
      return {
        ticker,
        spec,
        hasData,
        currency: spec.currency,
        source: `DB FX (${symbol})`,
        nativeOn: () => 1,
        latestNative: () => 1,
      };
    }
    const { divisor } = spec.series;
    return {
      ticker,
      spec,
      hasData,
      currency: stored?.currency ?? "USD",
      source: stored ? `DB (${stored.source})` : "DB",
      nativeOn: (date) => closeOn(series, date) / divisor,
      latestNative: () => latestClose(series) / divisor,
    };
  });

  return {
    assets,
    eurUsdOn,
    usdTryOn,
    latestFx,
    btcUsd: latestClose(seriesMap.get("BTCUSDT")!),
    lastSyncedAt: syncTimes.length ? new Date(Math.min(...syncTimes)).toISOString() : null,
    unsynced: Array.from(new Set(unsynced)),
  };
}

export function toUsd(native: number, currency: Currency, eurUsd: number, usdTry: number): number {
  if (currency === "EUR") return native * eurUsd;
  if (currency === "TRY") return usdTry > 0 ? native / usdTry : 0;
  return native;
}
