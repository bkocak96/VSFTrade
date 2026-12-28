export const PRIVACY_MASK_TOKEN = "••••••";

const SYM_NUM_CORE =
  "\\d(?:[\\d.,xX]*[\\dxX])?(?:[KkMmBb](?![A-Za-z]))?\\+?";
const PLAIN_NUM_CORE =
  "\\d(?:[\\d.,]*\\d)?(?:[KkMmBb](?![A-Za-z]))?\\+?";

// 1. Currency symbol ($ € ₺ ₿) + amount or range (e.g. $12,345.67, €10,000, ₺1,234,567.89, $1.5k, $60k–$100k+, $130-$135, $0.xx123, $0)
const SYM_PREFIX_AMOUNT_REGEX = new RegExp(
  `[$€₺₿][ \\t\\u00A0]*[-+]?${SYM_NUM_CORE}(?:[ \\t]*[-–—][ \\t]*[$€₺₿][ \\t]*[-+]?${SYM_NUM_CORE}|[-–]${SYM_NUM_CORE})?`,
  "g"
);

// 2. Amount + currency symbol suffix (e.g. 45.000$, 25.5k$, 10.000€, 1.000€, 50.000₺)
const SYM_SUFFIX_AMOUNT_REGEX = new RegExp(
  `(?<![A-Za-z0-9/_%-])${SYM_NUM_CORE}[ \\t\\u00A0]*[$€₺₿]`,
  "g"
);

// 3. Amount (or range) + Currency Code / BTC (e.g. 610,000 TRY, 50,000 TL, 25,000 USD, 2,000 EUR, 5,000 USDT, 10,000 USDC, 15,000 EURC, 0.5432 BTC, 0 BTC)
const NUM_THEN_CODE_REGEX = new RegExp(
  `(?<![A-Za-z0-9/_%-])${PLAIN_NUM_CORE}(?:[ \\t]*[-–][ \\t]*${PLAIN_NUM_CORE})?[ \\t\\u00A0]*(?:USD|EUR|TRY|TL|USDT|USDC|EURC|BTC)\\b(?![/-])`,
  "g"
);

// 4. Currency Code + Amount (e.g. USD 5,000, EUR 2,000 — preserves FX pairs like EUR/USD 1.1248 or USD/TRY 49.47)
const CODE_THEN_NUM_REGEX = new RegExp(
  `(?<![A-Za-z0-9/_-])(?:USD|EUR|TRY|TL|USDT|USDC|EURC)(?![A-Za-z0-9/_-])[ \\t\\u00A0]+${PLAIN_NUM_CORE}(?:[ \\t]*[-–][ \\t]*(?:USD|EUR|TRY|TL|USDT|USDC|EURC)?[ \\t]*${PLAIN_NUM_CORE})?(?![ \\t]*\\/[ \\t]*100\\b)(?!%)`,
  "g"
);

/**
 * Masks only monetary/balance amounts with `••••••` when `hideBalances` is true,
 * keeping percentages (%), safety/risk scores (/100), trade/asset counts, R-multiples,
 * FX rates (EUR/USD 1.1248), tickers, and file paths intact.
 */
export function maskMonetaryValues(text: string, hideBalances = true): string {
  if (!hideBalances || !text) return text;

  return text
    .replace(SYM_PREFIX_AMOUNT_REGEX, PRIVACY_MASK_TOKEN)
    .replace(SYM_SUFFIX_AMOUNT_REGEX, PRIVACY_MASK_TOKEN)
    .replace(NUM_THEN_CODE_REGEX, PRIVACY_MASK_TOKEN)
    .replace(CODE_THEN_NUM_REGEX, PRIVACY_MASK_TOKEN);
}
