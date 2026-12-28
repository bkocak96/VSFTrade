/**
 * US-156: VSF Charts sembolü → kategori, para birimi, kaynak adı ve yenileme serisi.
 * Charts listesi, Charts yenilemesi ve portföy yenilemesi bunu paylaşır.
 */
import {
  EXTRA_SERIES,
  FX_SERIES,
  LESSON_ONLY_SERIES,
  PREFER_OKX_BYBIT_GATE_TICKERS,
  RETIRED_SERIES,
  yahooCurrency,
  type ProviderCandidate,
  type ProviderId,
  type SeriesSpec,
} from "@/lib/portfolio-symbols";

export type ChartCategory = "CRYPTO" | "STOCKS" | "BIST" | "COMMODITIES" | "FX";
export type ChartCurrency = "USDT" | "BTC" | "USD" | "EUR" | "TRY";

/** Charts'ta gösterilmez: PPFB/PPFD/XAUT yerine XAUUSD/XAGUSD; ders serileri (US-222). */
export const HIDDEN_CHART_SYMBOLS = new Set([
  "PPFB",
  "PPFD",
  "XAUTUSDT",
  ...LESSON_ONLY_SERIES.map((s) => s.symbol),
  ...RETIRED_SERIES,
]);

export interface SyncRecordLike {
  symbol: string;
  timeframe: string;
  source: string;
  category: string;
  baseAsset: string | null;
  totalCandles: number;
  lastSyncedAt: Date | null;
}

export interface ChartAsset {
  symbol: string;
  /** Panelde ve grafikte görünen kısa ad. */
  label: string;
  category: ChartCategory;
  currency: ChartCurrency;
  source: string | null;
  sourceLabel: string;
  lastSyncedAt: Date | null;
  /** null = bu sembol dış kaynaktan yenilenemiyor. */
  spec: SeriesSpec | null;
}

const FETCHABLE = new Set<string>([
  "BINANCE_SPOT",
  "OKX_SPOT",
  "BYBIT_SPOT",
  "GATE_SPOT",
  "YAHOO",
]);

const XAUUSD_SERIES: SeriesSpec = {
  symbol: "XAUUSD",
  syncCategory: "PORTFOLIO_COMMODITIES",
  candidates: [{ source: "YAHOO", providerSymbol: "GC=F", currency: "USD" }],
  divisor: 1,
};

export const XAGUSD_SERIES: SeriesSpec = {
  symbol: "XAGUSD",
  syncCategory: "PORTFOLIO_COMMODITIES",
  candidates: [{ source: "YAHOO", providerSymbol: "SI=F", currency: "USD" }],
  divisor: 1,
};

function yahooSourceLabel(
  providerSymbol: string,
  category: ChartCategory,
  currency: ChartCurrency
): string {
  if (/=F$/.test(providerSymbol)) {
    const exchange = /^(GC|SI|HG)=F$/.test(providerSymbol) ? "COMEX " : "";
    return `YAHOO · ${exchange}${providerSymbol} (USD)`;
  }
  if (/\.IS$/i.test(providerSymbol)) return "YAHOO · BIST (TRY)";
  if (/\.DE$/i.test(providerSymbol)) return "YAHOO · XETRA (EUR)";
  if (/\.SG$/i.test(providerSymbol)) return "YAHOO · STUTTGART (EUR)";
  if (/\.MI$/i.test(providerSymbol)) return "YAHOO · MILAN (EUR)";
  if (category === "STOCKS" && !providerSymbol.includes(".")) {
    return `YAHOO · NASDAQ/NYSE (${currency})`;
  }
  return `YAHOO (${currency})`;
}

function categoryOf(symbol: string, records: SyncRecordLike[]): ChartCategory {
  if (symbol === "XAUUSD" || symbol === "XAGUSD") return "COMMODITIES";
  if (symbol in FX_SERIES) return "FX";
  if (/(USDT|BTC)$/.test(symbol)) return "CRYPTO";
  const categories = records.map((r) => r.category).join(" ");
  if (/BIST/.test(categories)) return "BIST";
  if (/STOCKS/.test(categories)) return "STOCKS";
  if (/COMMODITIES/.test(categories)) return "COMMODITIES";
  if (/FX|FOREX/.test(categories)) return "FX";
  return "STOCKS";
}

/**
 * US-168: Charts'ta kripto yalnızca Binance kaynaklıysa gösterilir.
 * Yalnızca gösterim kuralıdır; mum senkronu ve portföy fiyatları bundan etkilenmez.
 */
export function isListedChartAsset(asset: ChartAsset): boolean {
  return asset.category !== "CRYPTO" || asset.source === "BINANCE_SPOT";
}

/** `allRecords`: MarketDataSync kayıtları (yalnızca bu sembolün 1d kayıtları kullanılır). */
export function describeChartAsset(
  symbol: string,
  allRecords: SyncRecordLike[]
): ChartAsset {
  const records = allRecords
    .filter(
      (r) =>
        r.symbol === symbol &&
        r.timeframe === "1d" &&
        r.totalCandles > 0 &&
        // Çakışan sembollerde Binance kaydı başka token'a aittir
        !(
          r.source === "BINANCE_SPOT" &&
          PREFER_OKX_BYBIT_GATE_TICKERS.has(symbol.replace(/USDT$/, ""))
        )
    )
    .sort(
      (a, b) => (b.lastSyncedAt?.getTime() ?? 0) - (a.lastSyncedAt?.getTime() ?? 0)
    );
  const latest = records[0];
  const extra = EXTRA_SERIES.find((e) => e.symbol === symbol);
  const category =
    extra?.category ??
    categoryOf(
      symbol,
      allRecords.filter((r) => r.symbol === symbol)
    );

  let spec: SeriesSpec | null = null;
  if (symbol === "XAUUSD") {
    spec = XAUUSD_SERIES;
  } else if (symbol === "XAGUSD") {
    spec = XAGUSD_SERIES;
  } else if (extra) {
    spec = extra;
  } else if (symbol in FX_SERIES) {
    spec = FX_SERIES[symbol as keyof typeof FX_SERIES];
  } else {
    const fetchable = records.find(
      (r) => FETCHABLE.has(r.source) && (r.source !== "YAHOO" || r.baseAsset)
    );
    if (fetchable) {
      const source = fetchable.source as ProviderId;
      const ticker = symbol.replace(/USDT$/, "");
      const providerSymbol =
        source === "YAHOO"
          ? fetchable.baseAsset!
          : source === "OKX_SPOT"
          ? `${ticker}-USDT`
          : source === "GATE_SPOT"
          ? `${ticker}_USDT`
          : symbol;
      const candidate: ProviderCandidate = {
        source,
        providerSymbol,
        currency: source === "YAHOO" ? yahooCurrency(providerSymbol) : "USD",
      };
      spec = {
        symbol,
        syncCategory: `PORTFOLIO_${category}`,
        candidates: [candidate],
        divisor: 1,
      };
    }
  }

  const candidate = spec?.candidates[0];
  const currency: ChartCurrency =
    category === "CRYPTO"
      ? symbol.endsWith("BTC") && symbol !== "BTC"
        ? "BTC"
        : "USDT"
      : symbol === "USDTRY" || symbol === "EURTRY"
      ? "TRY"
      : candidate?.source === "YAHOO"
      ? candidate.currency
      : "USD";

  const source = latest?.source ?? candidate?.source ?? null;
  const sourceLabel =
    category === "CRYPTO"
      ? `${(source ?? "BINANCE_SPOT").replace(/_/g, " ")} (${currency})`
      : source === "YAHOO" && candidate
      ? yahooSourceLabel(candidate.providerSymbol, category, currency)
      : `${(source ?? "DB").replace(/_/g, " ")} (${currency})`;

  return {
    symbol,
    label:
      category === "CRYPTO"
        ? symbol === "ETHBTC"
          ? symbol
          : symbol.replace(/USDT$/, "")
        : symbol.replace(/\.IS$/i, ""),
    category,
    currency,
    source,
    sourceLabel,
    lastSyncedAt: latest?.lastSyncedAt ?? null,
    spec,
  };
}
