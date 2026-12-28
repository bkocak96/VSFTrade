/**
 * US-155: Binance'ta aynı sembol başka/eski token'a ait olan varlıklar.
 * src/lib/portfolio-symbols.ts içindeki PREFER_OKX_BYBIT_GATE_TICKERS ile aynı tutulur.
 * Bu sembollerin USDT paritesine Binance verisi yazılmaz.
 */
const BINANCE_COLLISION_TICKERS = new Set(["LIT", "MON", "AZTEC", "ZAMA", "AI", "DATA"]);

function isBinanceCollisionSymbol(symbol) {
  return BINANCE_COLLISION_TICKERS.has(String(symbol).toUpperCase().replace(/(USDT|BTC)$/, ""));
}

module.exports = { BINANCE_COLLISION_TICKERS, isBinanceCollisionSymbol };
