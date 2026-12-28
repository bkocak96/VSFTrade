/**
 * VSF Trade — Native VSF Vector Chart Design Tokens (RM-01 Faz 2A / 2B / 2C)
 *
 * 1:1 visual parity with `scripts/render-generic-ohlcv-chart.js` and the
 * VSF Trade v1.3 Institutional White Research Memorandum:
 * - White canvas (#FFFFFF), subtle slate grid (#F1F5F9), slate axis text (#64748B)
 * - Institutional B&W candles: white up body (#FFFFFF), Obsidian Navy down body (#0C0F16),
 *   all borders and wicks in #0C0F16
 * - Thin 1px #0C0F16 dotted current price line
 * - Diagonal -26deg single-line "VSF TRADE" watermark at 3.6% opacity
 */

export const VSF_CHART_TIMEFRAMES = [
  { id: "1d", label: "1D" },
  { id: "3d", label: "3D" },
  { id: "1w", label: "1W" },
  { id: "2w", label: "2W" },
  { id: "1M", label: "1M" },
] as const;

export type VsfChartTimeframe = (typeof VSF_CHART_TIMEFRAMES)[number]["id"];

/** US-170: fiyatta gösterilecek ondalık; 1'in altında 4 anlamlı basamak (SHIB/PEPE 0.00 olmasın). */
export function priceDecimals(price: number): number {
  const abs = Math.abs(price);
  if (!(abs > 0) || abs >= 1) return 2;
  return Math.min(12, 3 - Math.floor(Math.log10(abs)));
}

export const VSF_CHART_TOKENS = {
  canvas: {
    background: "#FFFFFF",
    border: "#E2E8F0",
    gridLine: "#F1F5F9",
    axisBorder: "#E2E8F0",
  },
  typography: {
    textPrimary: "#0C0F16",
    axisText: "#64748B",
    textSecondary: "#475569",
    textMuted: "#64748B",
    fontSans: "'Plus Jakarta Sans', ui-sans-serif, system-ui, sans-serif",
    fontMono: "'JetBrains Mono', Consolas, monospace",
    axisFontSize: 11,
  },
  brand: {
    navy: "#0C0F16",
    techGreen: "#1ECB85",
    analyticBlue: "#2563EB",
  },
  semantic: {
    bullish: "#10B981",
    bearish: "#E03B42",
  },
  candles: {
    upColor: "#FFFFFF",
    downColor: "#0C0F16",
    borderVisible: true,
    borderUpColor: "#0C0F16",
    borderDownColor: "#0C0F16",
    wickVisible: true,
    wickUpColor: "#0C0F16",
    wickDownColor: "#0C0F16",
  },
  priceLine: {
    visible: true,
    color: "#0C0F16",
    width: 1 as const,
    style: "Dotted" as const,
    lastValueVisible: true,
  },
  priceScale: {
    scaleMargins: {
      top: 0.15,
      bottom: 0.15,
    },
  },
  crosshair: {
    lineColor: "#64748B",
    labelBackgroundColor: "#0C0F16",
    labelTextColor: "#FFFFFF",
  },
  watermark: {
    text: "VSF TRADE",
    color: "#0C0F16",
    opacity: 0.036,
    rotateDeg: -26,
  },
} as const;
