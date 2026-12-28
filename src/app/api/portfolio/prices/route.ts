import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { PREFER_OKX_BYBIT_GATE_TICKERS } from "@/lib/portfolio-symbols";
import { loadPortfolioMarket, toUsd } from "@/lib/portfolio-db-pricing";

export interface LiveAssetPrice {
  ticker: string;
  category: string;
  priceUsd: number;
  priceEur: number;
  priceTry: number;
  nativePrice: number;
  nativeCurrency: "USD" | "EUR" | "TRY";
  source: string;
  updatedAt: string;
}

export interface LiveFxRates {
  eurUsd: number; // 1 EUR in USD (e.g. 1.1248)
  usdTry: number; // 1 USD in TRY (e.g. 49.47)
  eurTry: number; // 1 EUR in TRY
  btcUsd: number; // 1 BTC in USD
  updatedAt: string;
}

const FALLBACK_REFERENCE_PRICES: Record<string, number> = { BTC: 60000, ETH: 3000, USDC: 1, EURC: 1.1 };

async function fetchYahooChartQuote(
  symbol: string
): Promise<{ price: number; currency: string } | null> {
  try {
    const url = `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(
      symbol
    )}?interval=1d&range=1d`;
    const res = await fetch(url, {
      headers: {
        "User-Agent":
          "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36",
        Accept: "application/json",
      },
      signal: AbortSignal.timeout(7000),
      cache: "no-store",
    });
    if (!res.ok) return null;
    const data = await res.json();
    const meta = data?.chart?.result?.[0]?.meta;
    const price = meta?.regularMarketPrice;
    const currency = String(meta?.currency || "USD").toUpperCase();
    return typeof price === "number" && Number.isFinite(price) && price > 0
      ? { price, currency }
      : null;
  } catch {
    return null;
  }
}

async function fetchYahooChartPrice(symbol: string): Promise<number | null> {
  const q = await fetchYahooChartQuote(symbol);
  return q ? q.price : null;
}

async function fetchBinanceTickerMap(): Promise<Map<string, number>> {
  const map = new Map<string, number>();
  try {
    const res = await fetch("https://api.binance.com/api/v3/ticker/price", {
      signal: AbortSignal.timeout(7000),
      cache: "no-store",
    });
    if (!res.ok) return map;
    const arr = await res.json();
    if (Array.isArray(arr)) {
      for (const item of arr) {
        const p = Number(item.price);
        if (item.symbol && Number.isFinite(p) && p > 0) {
          map.set(String(item.symbol).toUpperCase(), p);
        }
      }
    }
  } catch {
    // Ignore error and use fallbacks
  }
  return map;
}

async function fetchOpenErRates(): Promise<Record<string, number>> {
  try {
    const res = await fetch("https://open.er-api.com/v6/latest/USD", {
      signal: AbortSignal.timeout(6000),
      cache: "no-store",
    });
    if (!res.ok) return {};
    const data = await res.json();
    return data?.rates && typeof data.rates === "object" ? data.rates : {};
  } catch {
    return {};
  }
}

async function fetchOkxBybitGatePrice(
  ticker: string
): Promise<{ price: number; source: string } | null> {
  // 1. Try OKX Spot Ticker (best for Gensyn AI, Lighter LIT, Monad MON, ZAMA, DATA)
  try {
    const okxRes = await fetch(
      `https://www.okx.com/api/v5/market/ticker?instId=${encodeURIComponent(
        ticker
      )}-USDT`,
      { signal: AbortSignal.timeout(5000), cache: "no-store" }
    );
    if (okxRes.ok) {
      const okxData = await okxRes.json();
      const last = Number(okxData?.data?.[0]?.last);
      if (Number.isFinite(last) && last > 0) {
        return { price: last, source: "OKX" };
      }
    }
  } catch {
    // continue
  }

  // 2. Try Bybit Spot Ticker
  try {
    const bybitRes = await fetch(
      `https://api.bybit.com/v5/market/tickers?category=spot&symbol=${encodeURIComponent(
        ticker
      )}USDT`,
      { signal: AbortSignal.timeout(5000), cache: "no-store" }
    );
    if (bybitRes.ok) {
      const bybitData = await bybitRes.json();
      const last = Number(bybitData?.result?.list?.[0]?.lastPrice);
      if (Number.isFinite(last) && last > 0) {
        return { price: last, source: "Bybit" };
      }
    }
  } catch {
    // continue
  }

  // 3. Try Gate.io Spot Ticker
  try {
    const gateRes = await fetch(
      `https://api.gateio.ws/api/v4/spot/tickers?currency_pair=${encodeURIComponent(
        ticker
      )}_USDT`,
      { signal: AbortSignal.timeout(5000), cache: "no-store" }
    );
    if (gateRes.ok) {
      const gateData = await gateRes.json();
      const last = Number(gateData?.[0]?.last);
      if (Number.isFinite(last) && last > 0) {
        return { price: last, source: "Gate.io" };
      }
    }
  } catch {
    // continue
  }

  // 4. Try OKX Swap / Perp Ticker
  try {
    const okxSwapRes = await fetch(
      `https://www.okx.com/api/v5/market/ticker?instId=${encodeURIComponent(
        ticker
      )}-USDT-SWAP`,
      { signal: AbortSignal.timeout(5000), cache: "no-store" }
    );
    if (okxSwapRes.ok) {
      const okxSwapData = await okxSwapRes.json();
      const last = Number(okxSwapData?.data?.[0]?.last);
      if (Number.isFinite(last) && last > 0) {
        return { price: last, source: "OKX Perp" };
      }
    }
  } catch {
    // continue
  }

  // 5. Try Bybit Linear Perp
  try {
    const bybitPerpRes = await fetch(
      `https://api.bybit.com/v5/market/tickers?category=linear&symbol=${encodeURIComponent(
        ticker
      )}USDT`,
      { signal: AbortSignal.timeout(5000), cache: "no-store" }
    );
    if (bybitPerpRes.ok) {
      const bybitPerpData = await bybitPerpRes.json();
      const last = Number(bybitPerpData?.result?.list?.[0]?.lastPrice);
      if (Number.isFinite(last) && last > 0) {
        return { price: last, source: "Bybit Perp" };
      }
    }
  } catch {
    // continue
  }

  // 6. Try DexScreener Search
  try {
    const dexRes = await fetch(
      `https://api.dexscreener.com/latest/dex/search?q=${encodeURIComponent(
        ticker
      )}`,
      { signal: AbortSignal.timeout(5000), cache: "no-store" }
    );
    if (dexRes.ok) {
      const dexData = await dexRes.json();
      const pairs = Array.isArray(dexData?.pairs) ? dexData.pairs : [];
      const exactPair = pairs.find(
        (p: { baseToken?: { symbol?: string }; priceUsd?: string }) =>
          String(p?.baseToken?.symbol || "").toUpperCase() === ticker &&
          Number(p?.priceUsd) > 0
      );
      if (exactPair) {
        return {
          price: Number(exactPair.priceUsd),
          source: "DexScreener",
        };
      }
    }
  } catch {
    // continue
  }

  return null;
}

/** US-155: `?source=db` — son 1d mum kapanışları; hiçbir dış API çağrılmaz. */
async function getDbPrices() {
  const holdings = await prisma.portfolioHolding.findMany({
    orderBy: { addedDate: "desc" },
  });
  const market = await loadPortfolioMarket(holdings);
  const { eurUsd, usdTry } = market.latestFx;
  const nowIso = new Date().toISOString();
  const prices: Record<string, LiveAssetPrice> = {};

  holdings.forEach((h, i) => {
    const asset = market.assets[i];
    const nativeCurrency = asset.hasData ? asset.currency : "USD";
    const nativePrice = asset.hasData ? asset.latestNative() : h.avgCostUsd;
    const priceUsd = toUsd(nativePrice, nativeCurrency, eurUsd, usdTry);
    prices[asset.ticker] = {
      ticker: asset.ticker,
      category: String(h.category).toUpperCase().trim(),
      priceUsd,
      priceEur: nativeCurrency === "EUR" ? nativePrice : priceUsd / eurUsd,
      priceTry: priceUsd * usdTry,
      nativePrice,
      nativeCurrency,
      source: asset.hasData ? asset.source : "Ortalama maliyet / Avg cost",
      updatedAt: nowIso,
    };
  });

  const fx: LiveFxRates = {
    eurUsd,
    usdTry,
    eurTry: eurUsd * usdTry,
    btcUsd: market.btcUsd,
    updatedAt: nowIso,
  };

  return NextResponse.json({
    fx,
    prices,
    holdingsCount: holdings.length,
    lastSyncedAt: market.lastSyncedAt,
    unsynced: market.unsynced,
  });
}

export async function GET(request?: Request) {
  try {
    const searchParams = request ? new URL(request.url).searchParams : null;
    const singleTicker = searchParams?.get("ticker")?.trim().toUpperCase() || "";
    if (!singleTicker && searchParams?.get("source") === "db") {
      return await getDbPrices();
    }
    const singleCategory =
      searchParams?.get("category")?.trim().toUpperCase() || "CRYPTO";

    const holdings = singleTicker
      ? [
          {
            id: "lookup",
            ticker: singleTicker,
            category: singleCategory,
            quantity: 1,
            addedDate: new Date(),
          },
        ]
      : await prisma.$queryRaw<
          Array<{
            id: string;
            ticker: string;
            category: string;
            quantity: number;
            addedDate: Date;
          }>
        >`SELECT "id", "ticker", "category", "quantity", "addedDate" FROM "PortfolioHolding" ORDER BY "addedDate" DESC`;

    const [binanceMap, erRates, yahooEurUsd, yahooUsdTry] = await Promise.all([
      fetchBinanceTickerMap(),
      fetchOpenErRates(),
      fetchYahooChartPrice("EURUSD=X"),
      fetchYahooChartPrice("TRY=X"),
    ]);

    // Resolve live EUR/USD (1 EUR in USD)
    const eurUsd =
      binanceMap.get("EURUSDT") ||
      yahooEurUsd ||
      (erRates.EUR ? 1 / erRates.EUR : 1.1233);

    // Resolve live USD/TRY (1 USD in TRY)
    const usdTry =
      binanceMap.get("USDTTRY") ||
      yahooUsdTry ||
      erRates.TRY ||
      49.47;

    const eurTry = eurUsd * usdTry;

    // Resolve live BTC/USD
    const btcUsd =
      binanceMap.get("BTCUSDT") ||
      (await fetchYahooChartPrice("BTC-USD")) ||
      82000;

    const nowIso = new Date().toISOString();

    const fx: LiveFxRates = {
      eurUsd,
      usdTry,
      eurTry,
      btcUsd,
      updatedAt: nowIso,
    };

    const prices: Record<string, LiveAssetPrice> = {};

    await Promise.all(
      holdings.map(async (h) => {
        const ticker = String(h.ticker).toUpperCase().trim();
        const category = String(h.category).toUpperCase().trim();

        let priceUsd = 0;
        let nativePrice = 0;
        let nativeCurrency: "USD" | "EUR" | "TRY" = "USD";
        let source = "N/A";

        if (category === "CASH") {
          if (
            ["USD", "USDT", "USDC", "DAI", "FDUSD", "PYUSD", "USDE"].includes(
              ticker
            )
          ) {
            priceUsd = 1.0;
            nativePrice = 1.0;
            nativeCurrency = "USD";
            source = "1:1 USD";
          } else if (ticker === "EUR" || ticker === "EURO" || ticker === "EURC") {
            const eurcDirect =
              binanceMap.get("EURCUSDT") || binanceMap.get("EURUSDT") || eurUsd;
            priceUsd = eurcDirect;
            nativePrice = 1.0;
            nativeCurrency = "EUR";
            source = ticker === "EURC" ? "FX Live (EURC/USD)" : "FX Live (EUR/USD)";
          } else if (ticker === "TRY" || ticker === "TL") {
            priceUsd = 1 / usdTry;
            nativePrice = 1.0;
            nativeCurrency = "TRY";
            source = "FX Live (USD/TRY)";
          } else if (erRates[ticker] && erRates[ticker] > 0) {
            priceUsd = 1 / erRates[ticker];
            nativePrice = priceUsd;
            nativeCurrency = "USD";
            source = `FX Live (${ticker}/USD)`;
          } else {
            const yFx = await fetchYahooChartPrice(`${ticker}USD=X`);
            if (yFx) {
              priceUsd = yFx;
              nativePrice = yFx;
              nativeCurrency = "USD";
              source = "Yahoo FX";
            }
          }
        } else if (category === "CRYPTO") {
          if (
            ["USDT", "USDC", "DAI", "FDUSD", "USDE", "USD"].includes(ticker)
          ) {
            priceUsd = 1.0;
            nativePrice = 1.0;
            nativeCurrency = "USD";
            source = "Stablecoin (1:1)";
          } else if (ticker === "EURC") {
            priceUsd = binanceMap.get("EURCUSDT") || eurUsd;
            nativePrice = 1.0;
            nativeCurrency = "EUR";
            source = "FX Live (EURC)";
          } else if (PREFER_OKX_BYBIT_GATE_TICKERS.has(ticker)) {
            const preferred = await fetchOkxBybitGatePrice(ticker);
            if (preferred) {
              priceUsd = preferred.price;
              nativePrice = preferred.price;
              nativeCurrency = "USD";
              source = preferred.source;
            }
          } else if (binanceMap.has(`${ticker}USDT`)) {
            priceUsd = binanceMap.get(`${ticker}USDT`)!;
            nativePrice = priceUsd;
            nativeCurrency = "USD";
            source = "Binance";
          } else if (binanceMap.has(`${ticker}USDC`)) {
            priceUsd = binanceMap.get(`${ticker}USDC`)!;
            nativePrice = priceUsd;
            nativeCurrency = "USD";
            source = "Binance";
          } else if (binanceMap.has(`${ticker}FDUSD`)) {
            priceUsd = binanceMap.get(`${ticker}FDUSD`)!;
            nativePrice = priceUsd;
            nativeCurrency = "USD";
            source = "Binance";
          } else {
            const fallback = await fetchOkxBybitGatePrice(ticker);
            if (fallback) {
              priceUsd = fallback.price;
              nativePrice = fallback.price;
              nativeCurrency = "USD";
              source = fallback.source;
            } else {
              const yCrypto = await fetchYahooChartPrice(`${ticker}-USD`);
              if (yCrypto) {
                priceUsd = yCrypto;
                nativePrice = yCrypto;
                nativeCurrency = "USD";
                source = "Yahoo Crypto";
              }
            }
          }
        } else if (category === "BIST") {
          const cleanBist = ticker.replace(/\.IS$/i, "");
          const tryPrice = await fetchYahooChartPrice(`${cleanBist}.IS`);
          if (tryPrice) {
            nativePrice = tryPrice;
            nativeCurrency = "TRY";
            priceUsd = tryPrice / usdTry;
            source = "BIST (Yahoo .IS)";
          }
        } else if (category === "STOCKS") {
          const quote =
            (await fetchYahooChartQuote(ticker)) ||
            (await fetchYahooChartQuote(`${ticker}.DE`));
          if (quote) {
            if (quote.currency === "EUR") {
              nativePrice = quote.price;
              nativeCurrency = "EUR";
              priceUsd = quote.price * eurUsd;
              source = "European Markets (Yahoo EUR)";
            } else if (quote.currency === "TRY") {
              nativePrice = quote.price;
              nativeCurrency = "TRY";
              priceUsd = quote.price / usdTry;
              source = "Yahoo TRY";
            } else {
              priceUsd = quote.price;
              nativePrice = quote.price;
              nativeCurrency = "USD";
              source = "US Markets (Yahoo)";
            }
          }
        } else if (category === "COMMODITIES") {
          const cleanComm = ticker.replace(/ON$/i, "");
          if (cleanComm === "PPFB" || cleanComm === "PPFB.DE") {
            const q = await fetchYahooChartQuote("PPFB.DE");
            if (q) {
              if (q.currency === "EUR") {
                nativePrice = q.price;
                nativeCurrency = "EUR";
                priceUsd = q.price * eurUsd;
              } else {
                nativePrice = q.price;
                nativeCurrency = "USD";
                priceUsd = q.price;
              }
              source = "Xetra Gold ETC (PPFB.DE)";
            }
          } else if (
            cleanComm === "PPFD" ||
            cleanComm === "PPFD.DE" ||
            cleanComm === "PPFD.SG"
          ) {
            const q =
              (await fetchYahooChartQuote("PPFD.SG")) ||
              (await fetchYahooChartQuote("SSLN.MI")) ||
              (await fetchYahooChartQuote("PPFD.DE")) ||
              (await fetchYahooChartQuote("ISLN.L"));
            if (q) {
              if (q.currency === "EUR") {
                nativePrice = q.price;
                nativeCurrency = "EUR";
                priceUsd = q.price * eurUsd;
              } else {
                nativePrice = q.price;
                nativeCurrency = "USD";
                priceUsd = q.price;
              }
              source = "iShares Silver ETC (PPFD)";
            }
          } else if (
            ["GOLD", "XAU", "XAUUSD", "ONS_ALTIN", "ONS", "ALTIN"].includes(
              cleanComm
            )
          ) {
            const goldOz =
              (await fetchYahooChartPrice("GC=F")) ||
              binanceMap.get("PAXGUSDT") ||
              0;
            priceUsd = goldOz;
            nativePrice = goldOz;
            nativeCurrency = "USD";
            source = "Gold Ounce (GC=F)";
          } else if (["GRAM_ALTIN", "GAU", "GRAM"].includes(cleanComm)) {
            const goldOz =
              (await fetchYahooChartPrice("GC=F")) ||
              binanceMap.get("PAXGUSDT") ||
              0;
            priceUsd = goldOz / 31.1034768;
            nativePrice = priceUsd * usdTry;
            nativeCurrency = "TRY";
            source = "Gram Altın (Hesaplanan)";
          } else if (
            ["SILVER", "XAG", "XAGUSD", "GUMUS", "ONS_GUMUS"].includes(
              cleanComm
            )
          ) {
            const silverOz = (await fetchYahooChartPrice("SI=F")) || 0;
            priceUsd = silverOz;
            nativePrice = silverOz;
            nativeCurrency = "USD";
            source = "Silver Ounce (SI=F)";
          } else if (["GRAM_GUMUS", "GSA"].includes(cleanComm)) {
            const silverOz = (await fetchYahooChartPrice("SI=F")) || 0;
            priceUsd = silverOz / 31.1034768;
            nativePrice = priceUsd * usdTry;
            nativeCurrency = "TRY";
            source = "Gram Gümüş (Hesaplanan)";
          } else if (["BRENT", "UKOIL", "BZ"].includes(cleanComm)) {
            const brent = (await fetchYahooChartPrice("BZ=F")) || 0;
            priceUsd = brent;
            nativePrice = brent;
            nativeCurrency = "USD";
            source = "Brent Crude (BZ=F)";
          } else if (["WTI", "USOIL", "CL", "CRUDE"].includes(cleanComm)) {
            const wti = (await fetchYahooChartPrice("CL=F")) || 0;
            priceUsd = wti;
            nativePrice = wti;
            nativeCurrency = "USD";
            source = "WTI Crude (CL=F)";
          } else {
            // Commodity ETFs/ETCs (e.g. SLV, IAU, GLD, or .DE symbols)
            const q =
              (await fetchYahooChartQuote(cleanComm)) ||
              (await fetchYahooChartQuote(`${cleanComm}.DE`)) ||
              (await fetchYahooChartQuote(`${cleanComm}=F`));
            if (q) {
              if (q.currency === "EUR") {
                nativePrice = q.price;
                nativeCurrency = "EUR";
                priceUsd = q.price * eurUsd;
                source = "Commodity ETC (Yahoo EUR)";
              } else {
                priceUsd = q.price;
                nativePrice = q.price;
                nativeCurrency = "USD";
                source = "Commodity ETF (Yahoo)";
              }
            }
          }
        }

        // Reference fallback if any external API temporarily rate-limits or times out
        if ((!priceUsd || priceUsd <= 0) && FALLBACK_REFERENCE_PRICES[ticker]) {
          priceUsd = FALLBACK_REFERENCE_PRICES[ticker];
          nativePrice = priceUsd;
          nativeCurrency = "USD";
          source = "Reference Market Price";
        }

        prices[ticker] = {
          ticker,
          category,
          priceUsd,
          priceEur:
            nativeCurrency === "EUR" && nativePrice > 0
              ? nativePrice
              : eurUsd > 0
              ? priceUsd / eurUsd
              : 0,
          priceTry: priceUsd * usdTry,
          nativePrice,
          nativeCurrency,
          source,
          updatedAt: nowIso,
        };
      })
    );

    return NextResponse.json({
      fx,
      prices,
      holdingsCount: holdings.length,
    });
  } catch (error) {
    console.error("GET /api/portfolio/prices error:", error);
    return NextResponse.json(
      { error: "Canlı fiyatlar çekilirken hata oluştu." },
      { status: 500 }
    );
  }
}
