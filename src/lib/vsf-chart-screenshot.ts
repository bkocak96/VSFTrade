"use client";

import type { IChartApi } from "lightweight-charts";
import { priceDecimals } from "@/lib/vsf-chart-tokens";
import {
  getPaneScriptTitle,
  getSeriesScriptTitle,
} from "@/lib/vsf-script-runner";
import { toDarkColor, toLightColor } from "@/lib/vsf-chart-dark";

/** US-260: PNG ekrandaki temayı izler; iki temada yalnızca bu renkler değişir. */
const SHOT_COLORS = {
  light: {
    page: "#ffffff",
    card: "#ffffff",
    line: "#e2e8f0",
    ink: "#0C0F16",
    muted: "#64748b",
    legendBg: "rgba(255, 255, 255, 0.94)",
    legendBorder: "#CBD5E1",
    paneTabBg: "rgba(248, 250, 252, 0.96)",
    paneTabBorder: "#CBD5E1",
    watermark: "rgba(12, 15, 22, 0.036)",
    footerBg: "#f8fafc",
  },
  dark: {
    page: "#0C0F16",
    card: "#0C0F16",
    line: "#252C3D",
    ink: "#E4E9F1",
    muted: "#94A3B8",
    legendBg: "rgba(26, 31, 45, 0.94)",
    legendBorder: "#252C3D",
    paneTabBg: "rgba(26, 31, 45, 0.96)",
    paneTabBorder: "#252C3D",
    watermark: "rgba(228, 233, 241, 0.036)",
    footerBg: "#121722",
  },
};

type ShotColors = (typeof SHOT_COLORS)["light"];

interface PaneLegendItem {
  label: string;
  color: string;
}

function cleanScriptTitle(t: string): string {
  return t.replace(/^VSF\s*[—–-]\s*/i, "").trim() || t;
}

function readSeriesColor(opts: Record<string, unknown>): string {
  const keys = ["color", "lineColor", "topLineColor", "upColor"];
  for (const k of keys) {
    const v = opts[k];
    if (typeof v === "string" && v.trim()) return v;
  }
  return "#0C0F16";
}

/**
 * Collects per-pane indicator legend items + pane heights directly from the
 * lightweight-charts v5 API (pane 0: named overlay series; pane N: owning script title).
 */
function collectPaneLegends(chart: IChartApi): Array<{
  paneIndex: number;
  height: number;
  domTop: number | null;
  items: PaneLegendItem[];
}> {
  const result: Array<{
    paneIndex: number;
    height: number;
    domTop: number | null;
    items: PaneLegendItem[];
  }> = [];
  let panes: ReturnType<IChartApi["panes"]> = [];
  try {
    panes = chart.panes();
  } catch {
    return result;
  }

  let chartRectTop: number | null = null;
  try {
    const chartEl = chart.chartElement?.();
    if (chartEl) {
      chartRectTop = chartEl.getBoundingClientRect().top;
    }
  } catch {
    chartRectTop = null;
  }

  panes.forEach((pane, idx) => {
    const items: PaneLegendItem[] = [];
    let height = 0;
    let domTop: number | null = null;
    try {
      height = pane.getHeight();
    } catch {
      height = 0;
    }
    try {
      const paneEl = pane.getHTMLElement?.();
      if (paneEl && chartRectTop !== null) {
        domTop = Math.max(
          0,
          Math.round(paneEl.getBoundingClientRect().top - chartRectTop)
        );
      }
    } catch {
      domTop = null;
    }

    let seriesList: ReturnType<typeof pane.getSeries> = [];
    try {
      seriesList = pane.getSeries();
    } catch {
      seriesList = [];
    }

    if (idx === 0) {
      const seen = new Set<string>();
      for (const s of seriesList) {
        try {
          if (s.seriesType() === "Candlestick") continue;
          const opts = s.options() as unknown as Record<string, unknown>;
          const title =
            typeof opts.title === "string" && opts.title.trim()
              ? opts.title.trim()
              : cleanScriptTitle(getSeriesScriptTitle(s) || "");
          if (!title || seen.has(title)) continue;
          seen.add(title);
          items.push({ label: title, color: readSeriesColor(opts) });
        } catch {
          // skip
        }
      }
    } else {
      const seen = new Set<string>();
      const paneTitle = getPaneScriptTitle(pane);
      if (paneTitle) {
        const clean = cleanScriptTitle(paneTitle);
        if (clean) {
          seen.add(clean);
          items.push({ label: clean, color: "#1ECB85" });
        }
      }
      if (items.length === 0) {
        for (const s of seriesList) {
          try {
            const opts = s.options() as unknown as Record<string, unknown>;
            const scriptTitle = getSeriesScriptTitle(s);
            const label = scriptTitle
              ? cleanScriptTitle(scriptTitle)
              : typeof opts.title === "string"
              ? opts.title.trim()
              : "";
            if (!label || seen.has(label)) continue;
            seen.add(label);
            items.push({ label, color: readSeriesColor(opts) });
          } catch {
            // skip
          }
        }
      }
    }

    result.push({ paneIndex: idx, height, domTop, items });
  });

  return result;
}

/** Görselde grafiğin en az kaplaması gereken alan (CSS px). */
const MIN_CHART_W = 1100;
const MIN_CHART_H = 520;

/**
 * US-210: ekrandaki grafik küçükse tuval gerilmez; grafik geçici olarak geniş
 * boyutta yeniden çizilir. Boyutlandır → çek → geri al adımlarının hepsi aynı
 * görev içinde (eşzamanlı) çalışır, tarayıcı ara durumu ekrana boyamaz ve
 * kapsayıcı değişmediği için sayfadaki ResizeObserver tetiklenmez.
 */
function captureAtExportSize(chart: IChartApi, capture: () => HTMLCanvasElement) {
  const element = chart.chartElement();
  const width = element.clientWidth;
  const height = element.clientHeight;
  const shoot = () => ({
    canvas: capture(),
    cssWidth: element.clientWidth,
    // Alt panel konumları çekim anındaki boyuttan okunur
    paneLegends: collectPaneLegends(chart),
  });
  if (width >= MIN_CHART_W && height >= MIN_CHART_H) return shoot();

  const lowerPanes = chart.panes().length - 1;
  const targetW = width >= MIN_CHART_W ? width : 1200;
  const targetH = Math.max(height, Math.min(1000, 640 + 180 * lowerPanes));
  const timeScale = chart.timeScale();
  // Görünen mum aralığı (sağdaki boşluk dahil) her boyut değişiminde yeniden uygulanır
  const range = timeScale.getVisibleLogicalRange();
  const resize = (w: number, h: number) => {
    chart.resize(w, h, true);
    if (range) timeScale.setVisibleLogicalRange(range);
  };
  try {
    resize(targetW, targetH);
    return shoot();
  } finally {
    resize(width, height);
  }
}

function drawLegendPill(
  ctx: CanvasRenderingContext2D,
  items: PaneLegendItem[],
  x: number,
  y: number,
  maxW: number,
  colors: ShotColors
) {
  if (items.length === 0) return;
  ctx.save();
  ctx.font = `700 11px "JetBrains Mono", Consolas, monospace`;
  ctx.textBaseline = "middle";
  ctx.textAlign = "left";

  const padX = 9;
  const sw = 7;
  const swGap = 5;
  const itemGap = 12;
  const boxH = 22;

  const widths = items.map((i) => ctx.measureText(i.label).width);
  let contentW = 0;
  for (let i = 0; i < items.length; i++) {
    contentW += sw + swGap + widths[i];
    if (i < items.length - 1) contentW += itemGap;
  }
  const boxW = Math.min(maxW, padX * 2 + contentW);

  drawRoundedRect(ctx, x, y, boxW, boxH, 6);
  ctx.fillStyle = colors.legendBg;
  ctx.fill();
  ctx.strokeStyle = colors.legendBorder;
  ctx.lineWidth = 1;
  ctx.stroke();

  ctx.beginPath();
  ctx.rect(x, y, boxW, boxH);
  ctx.clip();

  let cx = x + padX;
  const midY = y + boxH / 2;
  for (let i = 0; i < items.length; i++) {
    ctx.fillStyle = items[i].color;
    ctx.beginPath();
    ctx.arc(cx + sw / 2, midY, sw / 2, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = colors.ink;
    ctx.fillText(items[i].label, cx + sw + swGap, midY + 0.5);
    cx += sw + swGap + widths[i] + itemGap;
  }
  ctx.restore();
}

function drawPaneHeaderTab(
  ctx: CanvasRenderingContext2D,
  items: PaneLegendItem[],
  x: number,
  y: number,
  maxW: number,
  colors: ShotColors
) {
  if (items.length === 0) return;
  ctx.save();
  ctx.font = `700 11px "JetBrains Mono", Consolas, monospace`;
  ctx.textBaseline = "middle";
  ctx.textAlign = "left";

  const padX = 10;
  const sw = 7;
  const swGap = 6;
  const itemGap = 12;
  const boxH = 22;
  const r = 6;

  const widths = items.map((i) => ctx.measureText(i.label).width);
  let contentW = 0;
  for (let i = 0; i < items.length; i++) {
    contentW += sw + swGap + widths[i];
    if (i < items.length - 1) contentW += itemGap;
  }
  const boxW = Math.min(maxW, padX * 2 + contentW);

  // Flush top-left header tab with rounded bottom-right corner (matches live UI)
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.lineTo(x + boxW, y);
  ctx.lineTo(x + boxW, y + boxH - r);
  ctx.quadraticCurveTo(x + boxW, y + boxH, x + boxW - r, y + boxH);
  ctx.lineTo(x, y + boxH);
  ctx.closePath();

  ctx.fillStyle = colors.paneTabBg;
  ctx.fill();
  ctx.strokeStyle = colors.paneTabBorder;
  ctx.lineWidth = 1;
  ctx.stroke();

  ctx.beginPath();
  ctx.rect(x, y, boxW, boxH);
  ctx.clip();

  let cx = x + padX;
  const midY = y + boxH / 2;
  for (let i = 0; i < items.length; i++) {
    ctx.fillStyle = items[i].color;
    ctx.beginPath();
    ctx.arc(cx + sw / 2, midY, sw / 2, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = colors.ink;
    ctx.fillText(items[i].label, cx + sw + swGap, midY + 0.5);
    cx += sw + swGap + widths[i] + itemGap;
  }
  ctx.restore();
}

export interface VsfChartScreenshotOptions {
  /** Ekrandaki tema; grafik tuvali olduğu gibi çekilir. */
  isDark?: boolean;
  chart: IChartApi;
  symbol: string;
  /** Kripto dışı ürünlerde sembolden türetilemeyen ad ve para birimi. */
  baseLabel?: string;
  quoteLabel?: string;
  timeframe: string;
  isLogScale: boolean;
  spotPrice: number | null;
  mode: "TA" | "ONCHAIN";
  activeScriptTitles?: string[];
  mainPaneLegends?: PaneLegendItem[];
}

function splitSymbolPair(symbol: string): { base: string; quote: string } {
  const s = symbol.toUpperCase().trim();
  const quotes = ["USDT", "USDC", "FDUSD", "USD", "EUR", "BTC", "ETH", "TRY"];
  for (const q of quotes) {
    if (s.endsWith(q) && s.length > q.length) {
      return { base: s.slice(0, -q.length), quote: q };
    }
  }
  return { base: s || "ASSET", quote: "USD" };
}

function formatSpotPrice(v: number | null): string {
  if (v === null || !Number.isFinite(v)) return "—";
  const abs = Math.abs(v);
  if (abs >= 1000) {
    return v.toLocaleString("en-US", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    });
  }
  if (abs >= 1) {
    return v.toLocaleString("en-US", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 3,
    });
  }
  return v.toLocaleString("en-US", {
    minimumFractionDigits: 4,
    maximumFractionDigits: Math.max(6, priceDecimals(v)),
  });
}

function formatHeaderDate(d: Date): string {
  const months = [
    "Jan",
    "Feb",
    "Mar",
    "Apr",
    "May",
    "Jun",
    "Jul",
    "Aug",
    "Sep",
    "Oct",
    "Nov",
    "Dec",
  ];
  return `${months[d.getUTCMonth()]} ${String(d.getUTCDate()).padStart(
    2,
    "0"
  )}, ${d.getUTCFullYear()}`;
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

function loadImage(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

/**
 * Generates the VSF Charts chart PNG in the on-screen theme (US-260; same for every role, US-229).
 * Light theme colors below; dark theme colors are in SHOT_COLORS.dark:
 * - Top #0C0F16 Midnight Navy header bar with VSF logo, wordmark, vsftrade.com & #1ECB85 accent
 * - Framed white card with Symbol / TF (Scale), subtitle, live Spot & UTC date
 * - Live lightweight-charts canvas screenshot (including all active TA/On-Chain overlays & lower panes)
 * - Diagonal -26deg "VSF TRADE" watermark
 * - Bottom #F8FAFC footer with copyright, disclaimer & #0C0F16 bottom stripe
 */
export async function exportVsfBrandedChartScreenshot(
  opts: VsfChartScreenshotOptions
): Promise<{ filename: string; copiedToClipboard: boolean }> {
  const {
    chart,
    isDark = false,
    symbol,
    timeframe,
    isLogScale,
    spotPrice,
    mode,
    activeScriptTitles = [],
    mainPaneLegends = [],
  } = opts;

  // Capture live chart (candles + all active overlays + lower oscillator panes)
  const { canvas: rawCanvas, cssWidth, paneLegends } = captureAtExportSize(
    chart,
    () => chart.takeScreenshot()
  );
  const colors = isDark ? SHOT_COLORS.dark : SHOT_COLORS.light;
  const legendColor = isDark ? toDarkColor : toLightColor;
  const dpr = Math.max(2, Math.min(3, window.devicePixelRatio || 2));

  // Main-pane overlay legend sits ABOVE the chart
  const resolvedMainItems: PaneLegendItem[] = (
    mainPaneLegends.length > 0 ? mainPaneLegends : paneLegends[0]?.items || []
  ).map((item) => ({ ...item, color: legendColor(item.color) }));

  // Logical (CSS-pixel) dimensions of the captured chart
  // Yükseklik tuvalin kendi oranından gelir: görsel hiçbir yönde gerilmez
  const chartCssW = cssWidth;
  const chartCssH = Math.round((rawCanvas.height * cssWidth) / rawCanvas.width);

  const headerH = 82;
  const accentH = 2.5;
  const outerPadX = 24;
  const outerPadTop = 16;
  const outerPadBottom = 16;
  const cardTopBarH = 44;
  const legendBarH = resolvedMainItems.length > 0 ? 30 : 0;
  const cardPadX = 14;
  const cardPadBottom = 12;
  const footerH = 46;

  const boxW = chartCssW + cardPadX * 2;
  const boxH = cardTopBarH + legendBarH + chartCssH + cardPadBottom;
  const totalW = boxW + outerPadX * 2;
  const totalH =
    headerH + accentH + outerPadTop + boxH + outerPadBottom + footerH;

  const outCanvas = document.createElement("canvas");
  outCanvas.width = Math.round(totalW * dpr);
  outCanvas.height = Math.round(totalH * dpr);

  const ctx = outCanvas.getContext("2d");
  if (!ctx) {
    throw new Error("Could not initialize 2D canvas context for screenshot");
  }

  ctx.scale(dpr, dpr);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";

  const sansFont =
    "'Plus Jakarta Sans', 'Segoe UI', Inter, system-ui, -apple-system, sans-serif";
  const monoFont = "'JetBrains Mono', Consolas, monospace";

  // 1. Full page background
  ctx.fillStyle = colors.page;
  ctx.fillRect(0, 0, totalW, totalH);

  // 2. Top Midnight Navy Header Bar (#0C0F16) + VSF Tech Green Stripe (#1ECB85)
  // Exact 1:1 proportions from scripts/render-generic-ohlcv-chart.js (HYPE vector chart)
  ctx.fillStyle = "#0C0F16";
  ctx.fillRect(0, 0, totalW, headerH);

  const logoImg = await loadImage("/vsf-pdf-logo.svg?v=7");
  if (logoImg && logoImg.naturalWidth > 0) {
    // HYPE chart uses vsf-app-icon.svg (512x512, inner mark 380x298) at scale 0.084 -> 31.92 x 25.03 px
    const logoH = 25;
    const logoW = (logoImg.naturalWidth / logoImg.naturalHeight) * logoH;
    ctx.drawImage(logoImg, 27.5, (headerH - logoH) / 2, logoW, logoH);
  }

  // VSF Trade Wordmark (matches HYPE: x=70, 32.5px extrabold)
  ctx.fillStyle = "#ffffff";
  ctx.font = `800 32.5px ${sansFont}`;
  ctx.textBaseline = "middle";
  ctx.textAlign = "left";
  ctx.fillText("VSF Trade", 70, headerH / 2 + 1.5);

  ctx.fillStyle = "#94a3b8";
  ctx.font = `500 12.5px ${sansFont}`;
  ctx.textAlign = "right";
  ctx.fillText("vsftrade.com", totalW - 26, headerH / 2 + 1.5);

  // VSF Tech Green Accent Line
  ctx.fillStyle = "#1ECB85";
  ctx.fillRect(0, headerH, totalW, accentH);

  // 3. Framed Chart Card
  const boxX = outerPadX;
  const boxY = headerH + accentH + outerPadTop;

  drawRoundedRect(ctx, boxX, boxY, boxW, boxH, 6);
  ctx.fillStyle = colors.card;
  ctx.fill();
  ctx.strokeStyle = colors.line;
  ctx.lineWidth = 1;
  ctx.stroke();

  // Card Header Left: PAIR • TF (Scale) + Subtitle
  const pair = splitSymbolPair(symbol);
  const base = opts.baseLabel || pair.base;
  const quote = opts.quoteLabel || pair.quote;
  const tfLabel = timeframe === "1M" ? "1M" : timeframe.toUpperCase();
  const scaleText = isLogScale ? "Logarithmic" : "Linear";
  const primaryTitle = `${base} / ${quote} • ${tfLabel} (${scaleText})`;

  const cleanedScripts = activeScriptTitles
    .map((t) => t.replace(/^VSF\s*[—–-]\s*/i, "").trim())
    .filter(Boolean);
  const subtitleText =
    cleanedScripts.length > 0
      ? cleanedScripts.slice(0, 3).join(" · ") +
        (cleanedScripts.length > 3 ? ` +${cleanedScripts.length - 3}` : "")
      : "";

  const titleY = boxY + 24;
  ctx.textBaseline = "middle";
  ctx.textAlign = "left";
  ctx.fillStyle = colors.ink;
  ctx.font = `800 15px ${sansFont}`;
  ctx.fillText(primaryTitle, boxX + 18, titleY);

  const primaryW = ctx.measureText(primaryTitle).width;
  ctx.fillStyle = colors.muted;
  ctx.font = `400 12px ${sansFont}`;
  ctx.fillText(subtitleText, boxX + 18 + primaryW + 10, titleY + 0.5);

  // Card Header Right: Spot Price | UTC Date
  const now = new Date();
  const dateLabel = formatHeaderDate(now);
  const spotPrefix =
    quote === "USD" || quote === "USDT" || quote === "USDC"
      ? "$"
      : quote === "TRY"
      ? "₺"
      : quote === "EUR"
      ? "€"
      : "";
  const spotText = `Spot: ${spotPrefix}${formatSpotPrice(spotPrice)}`;
  const datePart = `  |  ${dateLabel}`;

  ctx.textAlign = "right";
  ctx.font = `400 12.5px ${monoFont}`;
  ctx.fillStyle = colors.muted;
  const dateW = ctx.measureText(datePart).width;
  ctx.fillText(datePart, boxX + boxW - 18, titleY);

  ctx.font = `800 13px ${monoFont}`;
  ctx.fillStyle = colors.ink;
  ctx.fillText(spotText, boxX + boxW - 18 - dateW, titleY);

  // 4. Draw Main-Pane Overlay Legend Bar (above the chart plot, never inside candles)
  const plotX = boxX + cardPadX;
  const plotY = boxY + cardTopBarH + legendBarH;

  if (resolvedMainItems.length > 0 && legendBarH > 0) {
    const stripY = boxY + cardTopBarH;
    drawLegendPill(
      ctx,
      resolvedMainItems,
      plotX,
      stripY + Math.round((legendBarH - 22) / 2) - 2,
      chartCssW,
      colors
    );
  }

  // 4a. Draw Live Chart Canvas Screenshot inside the Card
  ctx.drawImage(rawCanvas, plotX, plotY, chartCssW, chartCssH);

  // 4b. Draw Lower-Pane Indicator Headers flush at the top edge of each lower pane
  let fallbackPaneTop = 0;
  paneLegends.forEach((p, idx) => {
    if (idx >= 1 && p.items.length > 0) {
      const paneTopY = plotY + (p.domTop ?? fallbackPaneTop);
      drawPaneHeaderTab(ctx, p.items, plotX, paneTopY, chartCssW * 0.7, colors);
    }
    fallbackPaneTop += p.height + 1;
  });

  // Subtle plot border matching render-generic-ohlcv-chart.js
  ctx.strokeStyle = colors.line;
  ctx.lineWidth = 1;
  ctx.strokeRect(plotX + 0.5, plotY + 0.5, chartCssW - 1, chartCssH - 1);

  // 5. Diagonal -26deg "VSF TRADE" Watermark (3.6% opacity, clipped to plot area)
  ctx.save();
  ctx.beginPath();
  ctx.rect(plotX, plotY, chartCssW, chartCssH);
  ctx.clip();
  ctx.translate(plotX + chartCssW / 2, plotY + chartCssH / 2);
  ctx.rotate((-26 * Math.PI) / 180);
  ctx.font = `800 ${Math.round(Math.min(110, chartCssW * 0.068))}px ${sansFont}`;
  ctx.fillStyle = colors.watermark;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText("VSF TRADE", 0, 0);
  ctx.restore();

  // 6. Bottom Institutional Footer
  const footerY = totalH - footerH;
  ctx.fillStyle = colors.footerBg;
  ctx.fillRect(0, footerY, totalW, footerH - 3);

  ctx.strokeStyle = colors.line;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(0, footerY + 0.5);
  ctx.lineTo(totalW, footerY + 0.5);
  ctx.stroke();

  const footerDesc = " · Not investment advice";
  const copyrightText = `© ${now.getUTCFullYear()} VSF Trade`;

  ctx.textBaseline = "middle";
  ctx.textAlign = "right";
  ctx.font = `400 12.5px ${sansFont}`;
  ctx.fillStyle = colors.muted;
  const descW = ctx.measureText(footerDesc).width;
  ctx.fillText(footerDesc, totalW - 26, footerY + (footerH - 3) / 2);

  ctx.font = `700 12.5px ${sansFont}`;
  ctx.fillStyle = colors.ink;
  ctx.fillText(copyrightText, totalW - 26 - descW, footerY + (footerH - 3) / 2);

  // Bottom 3px Midnight Navy Stripe
  ctx.fillStyle = "#0C0F16";
  ctx.fillRect(0, totalH - 3, totalW, 3);

  // 7. Export PNG blob -> trigger download + best-effort clipboard copy
  const blob: Blob = await new Promise((resolve, reject) => {
    outCanvas.toBlob(
      (b) => (b ? resolve(b) : reject(new Error("PNG export failed"))),
      "image/png"
    );
  });

  const dateSlug = now.toISOString().slice(0, 10);
  const modeSlug = mode === "ONCHAIN" ? "_OnChain" : "";
  const filename = `VSFTrade_${(opts.baseLabel || symbol).toUpperCase()}${modeSlug}_${tfLabel}_${dateSlug}.png`;

  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 5000);

  let copiedToClipboard = false;
  try {
    if (
      typeof navigator !== "undefined" &&
      navigator.clipboard &&
      typeof ClipboardItem !== "undefined"
    ) {
      await navigator.clipboard.write([
        new ClipboardItem({ "image/png": blob }),
      ]);
      copiedToClipboard = true;
    }
  } catch {
    // Clipboard write is best-effort (file download always succeeds)
  }

  return { filename, copiedToClipboard };
}
