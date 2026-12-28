/**
 * US-200: Chronos scripti yalnızca kalibre varlıklarda çizer; menü de yalnızca onlarda gösterir.
 * Kural, scriptin `detectMacroProfile` koşullarının aynısıdır; script değişirse burası da güncellenir.
 */
export function isChronosSymbol(symbol: string): boolean {
  const s = String(symbol || "").toUpperCase().trim();
  if (s.includes("ETHBTC") || s.includes("ETH/BTC")) return false;

  // BIST, S&P 500, altın, gümüş
  if (s.includes("XU100") || s.includes("XU030")) return true;
  if (["BIST100", "BIST30", "TR100", "TR30"].includes(s)) return true;
  if (["SP500", "USA500", "SPY", "GSPC"].includes(s)) return true;
  if (["SPX", "US500", "ES1!"].some((p) => s.startsWith(p))) return true;
  if (["GOLD", "GLD"].includes(s) || ["XAU", "PAXG", "GC1!"].some((p) => s.startsWith(p))) return true;
  if (["SILVER", "SLV"].includes(s) || ["XAG", "SI1!"].some((p) => s.startsWith(p))) return true;

  // BTC (dominans sembolleri hariç) ve ETH
  if (s.includes("DOM") || s.startsWith("BTCST")) return false;
  if (["BTC", "XBT", "BLX", "ETH"].includes(s)) return true;
  return [
    "BTCUSD", "BTCEUR", "BTCTRY", "BTCPERP", "BTC-", "BTC_", "XBTUSD",
    "ETHUSD", "ETHEUR", "ETHTRY", "ETHPERP", "ETH-", "ETH_",
  ].some((p) => s.startsWith(p));
}
