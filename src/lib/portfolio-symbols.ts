/**
 * US-155: Portföy varlığı → MarketCandle serisi eşlemesi (tek kaynak).
 * history, prices (db modu) ve senkron uçları bunu paylaşır.
 */

/**
 * Binance'ta aynı sembol başka/eski token'a ait; OKX → Bybit → Gate kullanılır.
 * Aynı liste scripts/lib/collision-tickers.js içinde de var (senkron scriptleri için).
 */
export const PREFER_OKX_BYBIT_GATE_TICKERS = new Set([
  "LIT",
  "MON",
  "AZTEC",
  "ZAMA",
  "AI",
  "DATA",
]);

export type Currency = "USD" | "EUR" | "TRY";

export type ProviderId =
  | "BINANCE_SPOT"
  | "OKX_SPOT"
  | "BYBIT_SPOT"
  | "GATE_SPOT"
  | "YAHOO";

export interface ProviderCandidate {
  source: ProviderId;
  /** Sağlayıcıdaki sembol (MarketDataSync.baseAsset'te saklanır). */
  providerSymbol: string;
  currency: Currency;
}

export interface SeriesSpec {
  /** MarketCandle.symbol */
  symbol: string;
  /** MarketDataSync.category (yeni kayıtlar için). PORTFOLIO_* Backtest envanterine girmez. */
  syncCategory: string;
  candidates: ProviderCandidate[];
  /** Kaynak fiyatı birim fiyata çevirirken bölünen sayı (gram altın/gümüş). */
  divisor: number;
}

export type AssetSpec =
  | { kind: "usd" }
  | { kind: "fx"; currency: "EUR" | "TRY" }
  | { kind: "series"; series: SeriesSpec };

export const USD_STABLES = new Set([
  "USD",
  "USDT",
  "USDC",
  "DAI",
  "FDUSD",
  "PYUSD",
  "USDE",
]);

const TROY_OUNCE_GRAMS = 31.1034768;

export function yahooCurrency(symbol: string): Currency {
  if (/\.IS$/i.test(symbol)) return "TRY";
  if (/\.(DE|SG|MI|F|PA|AS)$/i.test(symbol)) return "EUR";
  return "USD";
}

function yahoo(...symbols: string[]): ProviderCandidate[] {
  return symbols.map((s) => ({
    source: "YAHOO",
    providerSymbol: s,
    currency: yahooCurrency(s),
  }));
}

export const FX_SERIES: Record<"EURUSD" | "USDTRY" | "EURTRY", SeriesSpec> = {
  EURUSD: {
    symbol: "EURUSD",
    syncCategory: "PORTFOLIO_FX",
    candidates: [{ source: "YAHOO", providerSymbol: "EURUSD=X", currency: "USD" }],
    divisor: 1,
  },
  USDTRY: {
    symbol: "USDTRY",
    syncCategory: "PORTFOLIO_FX",
    candidates: [{ source: "YAHOO", providerSymbol: "TRY=X", currency: "TRY" }],
    divisor: 1,
  },
  EURTRY: {
    symbol: "EURTRY",
    syncCategory: "PORTFOLIO_FX",
    candidates: [{ source: "YAHOO", providerSymbol: "EURTRY=X", currency: "TRY" }],
    divisor: 1,
  },
};

export interface ExtraSeries extends SeriesSpec {
  category: "COMMODITIES" | "BIST" | "STOCKS" | "CRYPTO";
}

function extra(
  category: ExtraSeries["category"],
  symbol: string,
  providerSymbol: string = symbol
): ExtraSeries {
  return {
    category,
    symbol,
    syncCategory: `PORTFOLIO_${category}`,
    candidates: yahoo(providerSymbol),
    divisor: 1,
  };
}

/**
 * US-170: portföyde olmayan büyük kriptolar (yalnızca Binance Spot).
 * MON burada yok: portföyde, serisi OKX kaynaklı (US-168 gereği Charts'ta gizli).
 */
const CHART_CRYPTO_TICKERS = (
  "BNB XRP SOL TRX HYPE ZEC DOGE ADA BCH LTC GRAM HBAR SHIB PEPE QNT JST PUMP ASTER SKY ALGO " +
  "ETC ONDO JUP NIGHT POL INJ CAKE FIL DASH VET STX NEXO ETHFI RAY AERO PYTH TRUMP SUN SEI CRV"
).split(" ");

function chartCrypto(ticker: string): ExtraSeries {
  const pair = `${ticker}USDT`;
  return {
    category: "CRYPTO",
    symbol: pair,
    syncCategory: "PORTFOLIO_CRYPTO",
    candidates: [{ source: "BINANCE_SPOT", providerSymbol: pair, currency: "USD" }],
    divisor: 1,
  };
}

/** US-161: portföyde olmadan da VSF Charts'ta ve otomatik turda olan ürünler (ürün = tek satır). */
export const EXTRA_SERIES: ExtraSeries[] = [
  extra("COMMODITIES", "COPPER", "HG=F"),
  extra("COMMODITIES", "UKOIL", "BZ=F"),
  extra("BIST", "THYAO.IS"),
  extra("BIST", "FROTO.IS"),
  extra("BIST", "GARAN.IS"),
  extra("BIST", "ASELS.IS"),
  extra("BIST", "KCHOL.IS"),
  extra("STOCKS", "AAPL"),
  extra("STOCKS", "GOOGL"),
  extra("STOCKS", "MSFT"),
  extra("STOCKS", "AMZN"),
  extra("STOCKS", "SPCX"),
  extra("STOCKS", "ANT"),
  extra("STOCKS", "AVGO"),
  extra("STOCKS", "META"),
  extra("STOCKS", "TSLA"),
  extra("STOCKS", "LLY"),
  extra("STOCKS", "BRK-B"),
  extra("STOCKS", "WMT"),
  extra("STOCKS", "MU"),
  extra("STOCKS", "AMD"),
  extra("STOCKS", "JPM"),
  extra("STOCKS", "V"),
  extra("STOCKS", "XOM"),
  extra("STOCKS", "JNJ"),
  extra("STOCKS", "MA"),
  ...CHART_CRYPTO_TICKERS.map(chartCrypto),
];

/**
 * US-222: yalnızca dersin kullandığı seriler. Otomatik turda güncellenir; Charts ürün
 * listesinde gösterilmez. SPX fiyat endeksidir (temettü içermez).
 */
export const LESSON_ONLY_SERIES: SeriesSpec[] = [
  {
    symbol: "SPX",
    syncCategory: "PORTFOLIO_INDEX",
    candidates: yahoo("^GSPC"),
    divisor: 1,
  },
];

/**
 * US-235: artık kullanılmayan seriler. Veritabanındaki mumlar silinmez; otomatik tur çekmez ve
 * Charts ürün listesinde gösterilmez.
 */
export const RETIRED_SERIES = new Set(["EURUSDT"]);

function cryptoSeries(ticker: string): SeriesSpec {
  const pair = `${ticker}USDT`;
  const usd = (source: ProviderId, providerSymbol: string): ProviderCandidate => ({
    source,
    providerSymbol,
    currency: "USD",
  });
  const alt = [
    usd("OKX_SPOT", `${ticker}-USDT`),
    usd("BYBIT_SPOT", pair),
    usd("GATE_SPOT", `${ticker}_USDT`),
  ];
  return {
    symbol: pair,
    syncCategory: "PORTFOLIO_CRYPTO",
    candidates: PREFER_OKX_BYBIT_GATE_TICKERS.has(ticker)
      ? alt
      : [usd("BINANCE_SPOT", pair), ...alt],
    divisor: 1,
  };
}

export function resolveAsset(rawTicker: string, rawCategory: string): AssetSpec {
  const ticker = String(rawTicker).toUpperCase().trim();
  const category = String(rawCategory).toUpperCase().trim();
  const series = (
    symbol: string,
    syncCategory: string,
    candidates: ProviderCandidate[],
    divisor = 1
  ): AssetSpec => ({
    kind: "series",
    series: { symbol, syncCategory, candidates, divisor },
  });

  if (category === "CASH" || category === "CRYPTO") {
    if (USD_STABLES.has(ticker)) return { kind: "usd" };
    if (["EUR", "EURO", "EURC"].includes(ticker)) return { kind: "fx", currency: "EUR" };
  }
  if (category === "CASH") {
    if (ticker === "TRY" || ticker === "TL") return { kind: "fx", currency: "TRY" };
    return series(`${ticker}USD`, "PORTFOLIO_FX", [
      { source: "YAHOO", providerSymbol: `${ticker}USD=X`, currency: "USD" },
    ]);
  }
  if (category === "CRYPTO") {
    return { kind: "series", series: cryptoSeries(ticker) };
  }
  if (category === "BIST") {
    const bist = `${ticker.replace(/\.IS$/i, "")}.IS`;
    return series(bist, "PORTFOLIO_BIST", yahoo(bist));
  }
  if (category === "STOCKS") {
    return series(
      ticker,
      "PORTFOLIO_STOCKS",
      ticker.includes(".") ? yahoo(ticker) : yahoo(ticker, `${ticker}.DE`)
    );
  }

  // COMMODITIES
  const comm = ticker.replace(/ON$/i, "") || ticker;
  const make = (candidates: ProviderCandidate[], divisor = 1) =>
    series(comm, "PORTFOLIO_COMMODITIES", candidates, divisor);
  if (comm === "PPFB" || comm === "PPFB.DE") return make(yahoo("PPFB.DE"));
  if (["PPFD", "PPFD.DE", "PPFD.SG"].includes(comm)) {
    return make(yahoo("PPFD.SG", "SSLN.MI", "PPFD.DE"));
  }
  if (["GOLD", "XAU", "XAUUSD", "ONS_ALTIN", "ONS", "ALTIN"].includes(comm)) {
    return make(yahoo("GC=F"));
  }
  if (["GRAM_ALTIN", "GAU", "GRAM"].includes(comm)) {
    return make(yahoo("GC=F"), TROY_OUNCE_GRAMS);
  }
  if (["SILVER", "XAG", "XAGUSD", "GUMUS", "ONS_GUMUS"].includes(comm)) {
    return make(yahoo("SI=F"));
  }
  if (["GRAM_GUMUS", "GSA"].includes(comm)) {
    return make(yahoo("SI=F"), TROY_OUNCE_GRAMS);
  }
  if (comm === "COPPER") return make(yahoo("HG=F"));
  if (["BRENT", "UKOIL", "BZ"].includes(comm)) return make(yahoo("BZ=F"));
  if (["WTI", "USOIL", "CL", "CRUDE"].includes(comm)) return make(yahoo("CL=F"));
  return make(yahoo(comm, `${comm}.DE`, `${comm}=F`));
}
