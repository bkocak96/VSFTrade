"use client";

import * as React from "react";
import {
  Wallet,
  RefreshCw,
  Plus,
  Minus,
  Pencil,
  Trash2,
  Eye,
  EyeOff,
  PieChart,
  BarChart3,
  Layers,
  Coins,
  Banknote,
  TrendingUp,
  TrendingDown,
  Search,
  AlertTriangle,
  Loader2,
  Calendar,
  ArrowUpDown,
  Activity,
  Check,
  X,
  Maximize2,
  Camera,
  Download,
  Copy,
  ChevronLeft,
  ChevronRight,
  History,
} from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import type {
  LiveAssetPrice,
  LiveFxRates,
} from "@/app/api/portfolio/prices/route";
import type {
  HistoryInterval,
  PortfolioHistoryPoint,
  PortfolioHistorySummary,
} from "@/app/api/portfolio/history/route";
import { useLanguage } from "@/lib/i18n";

export interface PortfolioTransaction {
  id: string;
  holdingId: string;
  ticker: string;
  category: string;
  type: string;
  quantity: number;
  unitPriceUsd: number;
  date: string;
  note?: string | null;
  createdAt?: string;
}

export interface PortfolioHolding {
  id: string;
  ticker: string;
  category: "CRYPTO" | "CASH" | "STOCKS" | "BIST" | "COMMODITIES";
  quantity: number;
  avgCostUsd: number;
  addedDate: string;
  transactions?: PortfolioTransaction[];
}

type DisplayCurrency = "USD" | "EUR" | "TRY";
type HistoryRange = "1M" | "3M" | "6M" | "1Y" | "ALL";
type ChartInterval = HistoryInterval;
type ChartScaleMode = "log" | "linear";
type ChartDisplayType = "line" | "candles";
type ExpandedChartModalType = "history" | "macro" | "intra-category";

const CHART_MODAL_ORDER: ExpandedChartModalType[] = [
  "history",
  "macro",
  "intra-category",
];

const CHART_INTERVAL_OPTIONS: Array<{
  id: ChartInterval;
  label: string;
  titleEn: string;
  titleTr: string;
}> = [
  { id: "1h", label: "1H", titleEn: "1 Hour", titleTr: "1 Saatlik" },
  { id: "4h", label: "4H", titleEn: "4 Hours", titleTr: "4 Saatlik" },
  { id: "1d", label: "D", titleEn: "Daily", titleTr: "Günlük" },
  { id: "1w", label: "W", titleEn: "Weekly", titleTr: "Haftalık" },
  { id: "1M", label: "M", titleEn: "Monthly", titleTr: "Aylık" },
];

const CATEGORIES: Array<{
  id: PortfolioHolding["category"];
  label: string;
  labelEn: string;
  shortLabel: string;
  color: string;
  badgeClass: string;
}> = [
  {
    id: "CRYPTO",
    label: "Kripto (Crypto)",
    labelEn: "Crypto",
    shortLabel: "CRYPTO",
    color: "#10b981", // emerald-500
    badgeClass:
      "border-emerald-500/40 bg-emerald-500/12 text-emerald-300",
  },
  {
    id: "CASH",
    label: "Nakit / Döviz (Cash)",
    labelEn: "Cash / Forex",
    shortLabel: "CASH",
    color: "#3b82f6", // blue-500
    badgeClass: "border-blue-500/40 bg-blue-500/12 text-blue-300",
  },
  {
    id: "STOCKS",
    label: "ABD Borsaları (Stocks)",
    labelEn: "US Stocks",
    shortLabel: "STOCKS",
    color: "#8b5cf6", // violet-500
    badgeClass:
      "border-violet-500/40 bg-violet-500/12 text-violet-300",
  },
  {
    id: "BIST",
    label: "Borsa İstanbul (BIST)",
    labelEn: "Borsa Istanbul (BIST)",
    shortLabel: "BIST",
    color: "#ef4444", // red-500
    badgeClass: "border-rose-500/40 bg-rose-500/12 text-rose-300",
  },
  {
    id: "COMMODITIES",
    label: "Emtia (Commodities)",
    labelEn: "Commodities",
    shortLabel: "COMMODITIES",
    color: "#f59e0b", // amber-500
    badgeClass:
      "border-amber-500/40 bg-amber-500/12 text-amber-300",
  },
];

const CHART_PALETTE = [
  "#10b981",
  "#3b82f6",
  "#f59e0b",
  "#8b5cf6",
  "#ec4899",
  "#06b6d4",
  "#f97316",
  "#14b8a6",
  "#a855f7",
  "#eab308",
  "#6366f1",
  "#ef4444",
];

function getCategoryMeta(cat: string) {
  return (
    CATEGORIES.find((c) => c.id === cat) || {
      id: "CRYPTO" as const,
      label: cat,
      labelEn: cat,
      shortLabel: cat,
      color: "#10b981",
      badgeClass: "border-zinc-700 bg-zinc-800 text-zinc-300",
    }
  );
}

function convertUsdToDisplay(
  amountUsd: number,
  currency: DisplayCurrency,
  fx: LiveFxRates | null
): { val: number; symbol: string } {
  const eurUsd = fx?.eurUsd || 1.1248;
  const usdTry = fx?.usdTry || 49.47;
  if (currency === "EUR") {
    return { val: eurUsd > 0 ? amountUsd / eurUsd : 0, symbol: "€" };
  }
  if (currency === "TRY") {
    return { val: amountUsd * usdTry, symbol: "₺" };
  }
  return { val: amountUsd, symbol: "$" };
}

function convertDisplayToUsd(
  amountDisplay: number,
  currency: DisplayCurrency,
  fx: LiveFxRates | null
): number {
  const eurUsd = fx?.eurUsd || 1.1248;
  const usdTry = fx?.usdTry || 49.47;
  if (currency === "EUR") {
    return amountDisplay * eurUsd;
  }
  if (currency === "TRY") {
    return usdTry > 0 ? amountDisplay / usdTry : amountDisplay;
  }
  return amountDisplay;
}

function formatInputUnitPrice(
  priceUsd: number,
  currency: DisplayCurrency,
  fx: LiveFxRates | null
): string {
  if (!Number.isFinite(priceUsd) || priceUsd <= 0) return "";
  const { val } = convertUsdToDisplay(priceUsd, currency, fx);
  const decimals = val >= 100 ? 2 : val >= 1 ? 4 : 6;
  return String(Number(val.toFixed(decimals)));
}

function normalizeClientTicker(rawTicker: string, category: string): string {
  let t = String(rawTicker || "")
    .trim()
    .toUpperCase();
  if (category === "CRYPTO") {
    t = t.replace(/\/(USDT|USDC|USD|BUSD)$/i, "");
  } else if (category === "BIST") {
    t = t.replace(/\.IS$/i, "");
  }
  return t;
}

function formatCurrencyValue(
  amountUsd: number,
  currency: DisplayCurrency,
  fx: LiveFxRates | null,
  hideBalances = false,
  isEn = true
): string {
  if (hideBalances) return "••••••";
  const { val, symbol } = convertUsdToDisplay(amountUsd, currency, fx);
  const absVal = Math.abs(val);
  const sign = val < 0 ? "-" : "";

  return `${sign}${symbol}${absVal.toLocaleString(isEn ? "en-US" : "tr-TR", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

function formatCompactAxisCurrency(
  amountUsd: number,
  currency: DisplayCurrency,
  fx: LiveFxRates | null,
  hideBalances = false
): string {
  if (hideBalances) return "••••";
  const { val, symbol } = convertUsdToDisplay(amountUsd, currency, fx);
  if (Math.abs(val) >= 1_000_000) {
    return `${symbol}${(val / 1_000_000).toFixed(2)}M`;
  }
  if (Math.abs(val) >= 1_000) {
    return `${symbol}${(val / 1_000).toFixed(1)}k`;
  }
  return `${symbol}${val.toFixed(0)}`;
}

function formatUnitPrice(
  priceUsd: number,
  currency: DisplayCurrency,
  fx: LiveFxRates | null,
  isEn = true
): string {
  if (!priceUsd || priceUsd <= 0) return "—";
  const { val, symbol } = convertUsdToDisplay(priceUsd, currency, fx);
  const locale = isEn ? "en-US" : "tr-TR";

  if (val >= 100) {
    return `${symbol}${val.toLocaleString(locale, {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    })}`;
  }
  if (val >= 1) {
    return `${symbol}${val.toLocaleString(locale, {
      minimumFractionDigits: 2,
      maximumFractionDigits: 4,
    })}`;
  }
  return `${symbol}${val.toLocaleString(locale, {
    minimumFractionDigits: 4,
    maximumFractionDigits: 6,
  })}`;
}

function formatQuantity(q: number, hideBalances = false, isEn = true): string {
  if (hideBalances) return "••••";
  return q.toLocaleString(isEn ? "en-US" : "tr-TR", {
    minimumFractionDigits: 0,
    maximumFractionDigits: 6,
  });
}

function toInputDateString(dateStr?: string): string {
  if (!dateStr) return new Date().toISOString().slice(0, 10);
  const d = new Date(dateStr);
  if (Number.isNaN(d.getTime())) return new Date().toISOString().slice(0, 10);
  return d.toISOString().slice(0, 10);
}

function parseHistoryDate(dateStr: string): Date {
  if (!dateStr) return new Date();
  if (dateStr.includes(" ")) {
    const [dPart, tPart] = dateStr.split(" ");
    return new Date(`${dPart}T${tPart || "00:00"}:00Z`);
  }
  if (dateStr.includes("T")) {
    return new Date(dateStr);
  }
  return new Date(`${dateStr}T12:00:00Z`);
}

function formatShortTrDate(dateStr: string, isEn = true): string {
  if (!dateStr) return "";
  const d = parseHistoryDate(dateStr);
  if (Number.isNaN(d.getTime())) return dateStr;
  const hasTime = dateStr.includes(" ");
  const dateFormatted = d.toLocaleDateString(isEn ? "en-US" : "tr-TR", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });
  if (hasTime) {
    const timePart = dateStr.split(" ")[1] || "00:00";
    return `${dateFormatted} ${timePart}`;
  }
  return dateFormatted;
}

function formatAxisDateLabel(dateStr: string, isEn = true): string {
  if (!dateStr) return "";
  const d = parseHistoryDate(dateStr);
  if (Number.isNaN(d.getTime())) return dateStr;
  const hasTime = dateStr.includes(" ");
  const shortDate = d.toLocaleDateString(isEn ? "en-US" : "tr-TR", {
    day: "2-digit",
    month: "short",
    timeZone: "UTC",
  });
  if (hasTime) {
    const timePart = dateStr.split(" ")[1] || "00:00";
    return `${shortDate} ${timePart}`;
  }
  return shortDate;
}

function drawRoundedRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

function generatePortfolioScreenshotCanvas(opts: {
  visiblePoints: PortfolioHistoryPoint[];
  periodStats: {
    startDate: string;
    endDate: string;
    startVal: number;
    endVal: number;
    changeUsd: number;
    changePct: number;
    highVal: number;
    highDate: string;
    highPct: number;
    lowVal: number;
    lowDate: string;
    lowPct: number;
    barCount: number;
  };
  categoryFilter: string;
  chartInterval: ChartInterval;
  chartType: ChartDisplayType;
  scaleMode: ChartScaleMode;
  displayCurrency: DisplayCurrency;
  fx: LiveFxRates | null;
  hideBalances: boolean;
  excludeCash: boolean;
  categorySlices: DonutSlice[];
  isEn: boolean;
}): HTMLCanvasElement {
  const logicalWidth = 520;
  const logicalHeight = 820;
  const scale = 2; // Retina 2x portrait resolution: 1040 x 1640 (height > width)
  const canvas = document.createElement("canvas");
  canvas.width = logicalWidth * scale; // 520 * 2 = 1040
  canvas.height = logicalHeight * scale; // 820 * 2 = 1640

  const ctx = canvas.getContext("2d");
  if (!ctx) return canvas;
  ctx.scale(scale, scale);

  const {
    visiblePoints,
    periodStats,
    categoryFilter,
    chartInterval,
    chartType,
    scaleMode,
    displayCurrency,
    fx,
    hideBalances,
    excludeCash,
    categorySlices,
    isEn,
  } = opts;

  const isPositive = periodStats.changePct >= 0;
  const accentColor = isPositive ? "#10b981" : "#f43f5e";
  const accentSoftBg = isPositive
    ? "rgba(16, 185, 129, 0.14)"
    : "rgba(244, 63, 94, 0.14)";
  const accentBorder = isPositive
    ? "rgba(16, 185, 129, 0.42)"
    : "rgba(244, 63, 94, 0.42)";

  // 1. Portrait Background (#0b0f19 -> #0d1017)
  const bgGrad = ctx.createLinearGradient(0, 0, 0, logicalHeight);
  bgGrad.addColorStop(0, "#0b0f19");
  bgGrad.addColorStop(0.5, "#0d1017");
  bgGrad.addColorStop(1, "#090c12");
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, logicalWidth, logicalHeight);

  // Subtle top ambient glow
  const glowGrad = ctx.createRadialGradient(
    logicalWidth / 2,
    90,
    15,
    logicalWidth / 2,
    90,
    290
  );
  glowGrad.addColorStop(
    0,
    isPositive ? "rgba(16, 185, 129, 0.14)" : "rgba(244, 63, 94, 0.14)"
  );
  glowGrad.addColorStop(1, "rgba(11, 15, 25, 0)");
  ctx.fillStyle = glowGrad;
  ctx.fillRect(0, 0, logicalWidth, 320);

  // Outer Frame Border
  drawRoundedRectPath(ctx, 10, 10, logicalWidth - 20, logicalHeight - 20, 18);
  ctx.strokeStyle = "rgba(63, 63, 70, 0.65)";
  ctx.lineWidth = 1.2;
  ctx.stroke();

  // 2. Header Row (Brand Badge + Category & Interval Pills + Active Date Span)
  drawRoundedRectPath(ctx, 26, 26, 114, 28, 8);
  ctx.fillStyle = "rgba(16, 185, 129, 0.14)";
  ctx.fill();
  ctx.strokeStyle = "rgba(16, 185, 129, 0.45)";
  ctx.lineWidth = 1;
  ctx.stroke();

  ctx.fillStyle = "#34d399";
  ctx.font = "bold 11px ui-monospace, SFMono-Regular, Menlo, monospace";
  ctx.textAlign = "center";
  ctx.fillText("VSF // TRADE", 26 + 57, 44);

  const catLabel =
    categoryFilter === "ALL"
      ? isEn
        ? "ALL PORTFOLIO"
        : "TÜM PORTFÖY"
      : categoryFilter;
  const modePillText = catLabel;

  ctx.font = "bold 10px ui-monospace, SFMono-Regular, Menlo, monospace";
  const pillW = Math.min(250, Math.max(110, ctx.measureText(modePillText).width + 20));
  drawRoundedRectPath(ctx, logicalWidth - 26 - pillW, 26, pillW, 28, 8);
  ctx.fillStyle = "#131824";
  ctx.fill();
  ctx.strokeStyle = "rgba(82, 82, 91, 0.7)";
  ctx.stroke();

  ctx.fillStyle = "#e4e4e7";
  ctx.textAlign = "center";
  ctx.fillText(modePillText, logicalWidth - 26 - pillW / 2, 44);

  // Title & Active Date Range Subtitle
  ctx.textAlign = "left";
  ctx.fillStyle = "#f4f4f5";
  ctx.font = "bold 16px system-ui, -apple-system, BlinkMacSystemFont, sans-serif";
  ctx.fillText(
    isEn
      ? "Portfolio Growth & Performance Summary"
      : "Portföy Büyüme & Performans Özeti",
    26,
    78
  );

  const dateRangeLabel = `${formatShortTrDate(
    periodStats.startDate,
    isEn
  )} – ${formatShortTrDate(periodStats.endDate, isEn)}`;
  ctx.fillStyle = "#a1a1aa";
  ctx.font = "500 11.5px ui-monospace, SFMono-Regular, Menlo, monospace";
  ctx.fillText(dateRangeLabel, 26, 97);

  // 3. Hero Performance Card (Strictly obeys hideBalances & displayCurrency)
  const heroY = 112;
  const heroH = 98;
  drawRoundedRectPath(ctx, 26, heroY, logicalWidth - 52, heroH, 14);
  ctx.fillStyle = "#10141f";
  ctx.fill();
  ctx.strokeStyle = accentBorder;
  ctx.lineWidth = 1.2;
  ctx.stroke();

  ctx.textAlign = "left";
  ctx.fillStyle = "#a1a1aa";
  ctx.font = "600 10.5px system-ui, -apple-system, sans-serif";
  ctx.fillText(
    isEn
      ? hideBalances
        ? "PERIOD RETURN"
        : `PERIOD RETURN (${displayCurrency})`
      : hideBalances
      ? "DÖNEM GETİRİSİ"
      : `DÖNEM GETİRİSİ (${displayCurrency})`,
    42,
    heroY + 24
  );

  const signedPctStr = `${isPositive ? "+" : ""}${periodStats.changePct.toFixed(
    2
  )}%`;

  if (hideBalances) {
    // Privacy mode: Hero shows ONLY large percentage return (zero currency symbols, zero masks)
    ctx.fillStyle = accentColor;
    ctx.font = "bold 36px ui-monospace, SFMono-Regular, Menlo, monospace";
    ctx.fillText(signedPctStr, 42, heroY + 66);

    // Right badge: Period High % & Low %
    const rightBadgeText = `${isEn ? "Peak" : "Zirve"}: ${
      periodStats.highPct >= 0 ? "+" : ""
    }${periodStats.highPct.toFixed(2)}%`;
    ctx.font = "bold 11px ui-monospace, SFMono-Regular, Menlo, monospace";
    const rbW = ctx.measureText(rightBadgeText).width + 24;
    drawRoundedRectPath(
      ctx,
      logicalWidth - 42 - rbW,
      heroY + 34,
      rbW,
      30,
      8
    );
    ctx.fillStyle = accentSoftBg;
    ctx.fill();
    ctx.strokeStyle = accentBorder;
    ctx.stroke();
    ctx.fillStyle = isPositive ? "#6ee7b7" : "#fda4af";
    ctx.textAlign = "center";
    ctx.fillText(rightBadgeText, logicalWidth - 42 - rbW / 2, heroY + 53);
  } else {
    // Balances visible: Show both net currency change in displayCurrency AND percentage badge
    const netChangeFormatted = `${
      periodStats.changeUsd >= 0 ? "+" : ""
    }${formatCurrencyValue(
      periodStats.changeUsd,
      displayCurrency,
      fx,
      false,
      isEn
    )}`;
    ctx.fillStyle = accentColor;
    ctx.font = "bold 28px ui-monospace, SFMono-Regular, Menlo, monospace";
    ctx.fillText(netChangeFormatted, 42, heroY + 60);

    ctx.fillStyle = "#cbd5e1";
    ctx.font = "500 11.5px ui-monospace, SFMono-Regular, Menlo, monospace";
    ctx.fillText(
      `${formatCurrencyValue(
        periodStats.startVal,
        displayCurrency,
        fx,
        false,
        isEn
      )}  →  ${formatCurrencyValue(
        periodStats.endVal,
        displayCurrency,
        fx,
        false,
        isEn
      )}`,
      42,
      heroY + 84
    );

    // Big percentage pill on the right of Hero card
    ctx.font = "bold 16px ui-monospace, SFMono-Regular, Menlo, monospace";
    const pctBadgeW = Math.max(96, ctx.measureText(signedPctStr).width + 28);
    drawRoundedRectPath(
      ctx,
      logicalWidth - 42 - pctBadgeW,
      heroY + 30,
      pctBadgeW,
      38,
      10
    );
    ctx.fillStyle = accentSoftBg;
    ctx.fill();
    ctx.strokeStyle = accentBorder;
    ctx.stroke();
    ctx.fillStyle = isPositive ? "#6ee7b7" : "#fda4af";
    ctx.textAlign = "center";
    ctx.fillText(
      signedPctStr,
      logicalWidth - 42 - pctBadgeW / 2,
      heroY + 55
    );
  }

  // 4. Portrait Chart Area (y: 224 .. 514, height: 290)
  const chartBoxX = 26;
  const chartBoxY = 224;
  const chartBoxW = logicalWidth - 52;
  const chartBoxH = 290;

  drawRoundedRectPath(ctx, chartBoxX, chartBoxY, chartBoxW, chartBoxH, 14);
  ctx.fillStyle = "#090c14";
  ctx.fill();
  ctx.strokeStyle = "rgba(63, 63, 70, 0.65)";
  ctx.lineWidth = 1;
  ctx.stroke();

  const pts = visiblePoints.length > 0 ? visiblePoints : [];
  if (pts.length > 0) {
    const padLeft = chartBoxX + 16;
    const padRight = 68;
    const padTop = chartBoxY + 20;
    const padBottom = 32;
    const plotW = chartBoxW - 16 - padRight;
    const plotH = chartBoxH - 20 - padBottom;
    const rightAxisX = padLeft + plotW;

    const rawSpans = pts.map((pt, idx) => {
      const c = pt.totalUsd;
      const o = idx > 0 ? pts[idx - 1].totalUsd : c;
      return Math.abs(c - o);
    });
    const nonZeroSpans = rawSpans.filter((s) => s > 0);
    const avgBodySpan =
      nonZeroSpans.length > 0
        ? nonZeroSpans.reduce((a, b) => a + b, 0) / nonZeroSpans.length
        : Math.max(1, (pts[0]?.totalUsd || 100) * 0.001);

    const candleBars = pts.map((pt, idx) => {
      const close = pt.totalUsd;
      const open = idx > 0 ? pts[idx - 1].totalUsd : close;
      const bodyTop = Math.max(open, close);
      const bodyBot = Math.min(open, close);
      const bodySpan = bodyTop - bodyBot;
      const dStr = pt.date || "";
      const seedA =
        (dStr.charCodeAt(Math.max(0, dStr.length - 1)) * 7 +
          dStr.charCodeAt(Math.max(0, dStr.length - 4)) * 13 +
          idx * 17) %
        10;
      const seedB =
        (dStr.charCodeAt(Math.max(0, dStr.length - 2)) * 11 +
          dStr.charCodeAt(Math.max(0, dStr.length - 5)) * 5 +
          idx * 23) %
        10;
      const refSpan = Math.max(bodySpan, avgBodySpan * 0.25);
      const high = bodyTop + refSpan * (0.18 + seedA * 0.04);
      const low = Math.max(0, bodyBot - refSpan * (0.18 + seedB * 0.04));
      return { open, high, low, close, isBull: close >= open };
    });

    const values = pts.map((p) => p.totalUsd);
    const minVal =
      chartType === "candles"
        ? Math.min(...candleBars.map((c) => c.low))
        : Math.min(...values);
    const maxVal =
      chartType === "candles"
        ? Math.max(...candleBars.map((c) => c.high))
        : Math.max(...values);
    const rawRange = maxVal - minVal;
    const valRange =
      rawRange > 0 ? rawRange : Math.max(1, Math.abs(maxVal) * 0.05);
    const midVal = (minVal + maxVal) / 2;
    const halfSpan = valRange * 0.56;
    const paddedMin = Math.max(0, midVal - halfSpan);
    const paddedMax = Math.max(paddedMin + 1, midVal + halfSpan);
    const effectiveRange = Math.max(1, paddedMax - paddedMin);

    const safeLog = (v: number) => Math.log10(Math.max(1, v));
    const minLogVal = Math.max(1, minVal);
    const maxLogVal = Math.max(minLogVal + 1, maxVal);
    const logMinRaw = safeLog(minLogVal);
    const logMaxRaw = safeLog(maxLogVal);
    const logSpan = Math.max(0.002, logMaxRaw - logMinRaw);
    const logMid = (logMinRaw + logMaxRaw) / 2;
    const logHalf = logSpan * 0.56;
    const effLogMin = Math.max(0, logMid - logHalf);
    const effLogMax = Math.max(effLogMin + 0.001, logMid + logHalf);
    const effLogRange = Math.max(0.001, effLogMax - effLogMin);

    const getX = (idx: number) =>
      padLeft +
      (pts.length <= 1 ? plotW / 2 : (idx / (pts.length - 1)) * plotW);
    const getY = (val: number) => {
      if (scaleMode === "log") {
        return (
          padTop + plotH - ((safeLog(val) - effLogMin) / effLogRange) * plotH
        );
      }
      return padTop + plotH - ((val - paddedMin) / effectiveRange) * plotH;
    };

    const baseStartVal = Math.max(1e-9, pts[0].totalUsd);

    // 4 Y-axis grid levels
    const yTicks = [0, 0.33, 0.66, 1].map((t) => {
      if (scaleMode === "log") {
        const lv = effLogMin + effLogRange * t;
        const v = Math.pow(10, lv);
        return { val: v, y: getY(v) };
      }
      const v = paddedMin + effectiveRange * t;
      return { val: v, y: getY(v) };
    });

    ctx.font = "500 10px ui-monospace, SFMono-Regular, Menlo, monospace";
    ctx.textAlign = "left";
    for (const t of yTicks) {
      ctx.beginPath();
      ctx.setLineDash([3, 3]);
      ctx.strokeStyle = "#191e2b";
      ctx.lineWidth = 1;
      ctx.moveTo(padLeft, t.y);
      ctx.lineTo(rightAxisX, t.y);
      ctx.stroke();
      ctx.setLineDash([]);

      let axisLabel = "";
      if (hideBalances) {
        const relPct = ((t.val - baseStartVal) / baseStartVal) * 100;
        axisLabel = `${relPct >= 0 ? "+" : ""}${relPct.toFixed(1)}%`;
      } else {
        axisLabel = formatCompactAxisCurrency(
          t.val,
          displayCurrency,
          fx,
          false
        );
      }
      ctx.fillStyle = "#71717a";
      ctx.fillText(axisLabel, rightAxisX + 6, t.y + 3.5);
    }

    // Clip to plot box
    ctx.save();
    ctx.beginPath();
    ctx.rect(padLeft, padTop, plotW, plotH);
    ctx.clip();

    if (chartType === "candles") {
      const stepX = pts.length > 1 ? plotW / (pts.length - 1) : plotW;
      const candleW = Math.max(2.5, Math.min(12, stepX * 0.62));
      candleBars.forEach((c, idx) => {
        const x = getX(idx);
        const color = c.isBull ? "#10b981" : "#f43f5e";
        const wickTopY = getY(c.high);
        const wickBotY = getY(c.low);
        const openY = getY(c.open);
        const closeY = getY(c.close);
        const bodyY = Math.min(openY, closeY);
        const bodyH = Math.max(2, Math.abs(closeY - openY));

        ctx.strokeStyle = color;
        ctx.lineWidth = 1.25;
        ctx.beginPath();
        ctx.moveTo(x, wickTopY);
        ctx.lineTo(x, wickBotY);
        ctx.stroke();

        ctx.fillStyle = color;
        ctx.fillRect(x - candleW / 2, bodyY, candleW, bodyH);
      });
    } else {
      // Area gradient
      const areaGrad = ctx.createLinearGradient(0, padTop, 0, padTop + plotH);
      if (isPositive) {
        areaGrad.addColorStop(0, "rgba(16, 185, 129, 0.34)");
        areaGrad.addColorStop(0.7, "rgba(16, 185, 129, 0.06)");
        areaGrad.addColorStop(1, "rgba(16, 185, 129, 0.0)");
      } else {
        areaGrad.addColorStop(0, "rgba(244, 63, 94, 0.34)");
        areaGrad.addColorStop(0.7, "rgba(244, 63, 94, 0.06)");
        areaGrad.addColorStop(1, "rgba(244, 63, 94, 0.0)");
      }

      ctx.beginPath();
      pts.forEach((pt, idx) => {
        const x = getX(idx);
        const y = getY(pt.totalUsd);
        if (idx === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      });
      ctx.lineTo(getX(pts.length - 1), padTop + plotH);
      ctx.lineTo(getX(0), padTop + plotH);
      ctx.closePath();
      ctx.fillStyle = areaGrad;
      ctx.fill();

      // Main trend line
      ctx.beginPath();
      pts.forEach((pt, idx) => {
        const x = getX(idx);
        const y = getY(pt.totalUsd);
        if (idx === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      });
      ctx.strokeStyle = accentColor;
      ctx.lineWidth = 2.4;
      ctx.lineJoin = "round";
      ctx.lineCap = "round";
      ctx.stroke();

      // End point glow marker
      const lastX = getX(pts.length - 1);
      const lastY = getY(pts[pts.length - 1].totalUsd);
      ctx.beginPath();
      ctx.arc(lastX, lastY, 6, 0, Math.PI * 2);
      ctx.fillStyle = isPositive
        ? "rgba(16, 185, 129, 0.28)"
        : "rgba(244, 63, 94, 0.28)";
      ctx.fill();

      ctx.beginPath();
      ctx.arc(lastX, lastY, 3.2, 0, Math.PI * 2);
      ctx.fillStyle = accentColor;
      ctx.fill();
    }
    ctx.restore();

    // X-axis date labels (4 ticks)
    const tickCount = Math.min(4, pts.length);
    ctx.font = "500 10px ui-monospace, SFMono-Regular, Menlo, monospace";
    ctx.fillStyle = "#71717a";
    for (let i = 0; i < tickCount; i++) {
      const idx = Math.round(
        (i / Math.max(1, tickCount - 1)) * (pts.length - 1)
      );
      const pt = pts[idx];
      if (!pt) continue;
      const x = getX(idx);
      ctx.textAlign =
        i === 0 ? "left" : i === tickCount - 1 ? "right" : "center";
      ctx.fillText(
        formatAxisDateLabel(pt.date, isEn),
        x,
        chartBoxY + chartBoxH - 10
      );
    }
  }

  // 5. Chart Summary Grid (2x2 Cards) — y: 528 .. 674
  const summaryTitleY = 542;
  ctx.textAlign = "left";
  ctx.fillStyle = "#e4e4e7";
  ctx.font = "bold 12.5px system-ui, -apple-system, sans-serif";
  ctx.fillText(
    isEn ? "CHART SUMMARY" : "GRAFİK ÖZETİ",
    26,
    summaryTitleY
  );

  const gridTop = 552;
  const cardW = (logicalWidth - 52 - 12) / 2; // 228px each
  const cardH = 58;
  const gap = 10;

  const spreadPct =
    periodStats.lowVal > 0
      ? ((periodStats.highVal - periodStats.lowVal) / periodStats.lowVal) * 100
      : Math.max(0, periodStats.highPct - periodStats.lowPct);

  const summaryCards: Array<{
    title: string;
    value: string;
    sub: string;
    valueColor: string;
  }> = hideBalances
    ? [
        {
          title: isEn ? "Period Return (%)" : "Dönem Getirisi (%)",
          value: signedPctStr,
          sub: `${formatShortTrDate(
            periodStats.startDate,
            isEn
          )} → ${formatShortTrDate(periodStats.endDate, isEn)}`,
          valueColor: accentColor,
        },
        {
          title: isEn ? "Period Peak (High %)" : "Dönem Zirvesi (High %)",
          value: `${periodStats.highPct >= 0 ? "+" : ""}${periodStats.highPct.toFixed(
            2
          )}%`,
          sub: formatShortTrDate(periodStats.highDate, isEn) || "—",
          valueColor: "#34d399",
        },
        {
          title: isEn ? "Period Trough (Low %)" : "Dönem Dibi (Low %)",
          value: `${periodStats.lowPct >= 0 ? "+" : ""}${periodStats.lowPct.toFixed(
            2
          )}%`,
          sub: formatShortTrDate(periodStats.lowDate, isEn) || "—",
          valueColor: "#fb7185",
        },
        {
          title: isEn ? "HIGH / LOW SPREAD" : "ZİRVE / DİP FARKI",
          value: `${spreadPct.toFixed(2)}%`,
          sub: `${formatShortTrDate(
            periodStats.startDate,
            isEn
          )} – ${formatShortTrDate(periodStats.endDate, isEn)}`,
          valueColor: "#f4f4f5",
        },
      ]
    : [
        {
          title: isEn ? "Start Value" : "Başlangıç Değeri",
          value: formatCurrencyValue(
            periodStats.startVal,
            displayCurrency,
            fx,
            false,
            isEn
          ),
          sub: formatShortTrDate(periodStats.startDate, isEn) || "—",
          valueColor: "#e4e4e7",
        },
        {
          title: isEn ? "Current / End Value" : "Güncel / Bitiş Değeri",
          value: formatCurrencyValue(
            periodStats.endVal,
            displayCurrency,
            fx,
            false,
            isEn
          ),
          sub: `${formatShortTrDate(periodStats.endDate, isEn)} (${signedPctStr})`,
          valueColor: accentColor,
        },
        {
          title: isEn ? "Period High" : "Dönem Zirvesi (High)",
          value: formatCurrencyValue(
            periodStats.highVal,
            displayCurrency,
            fx,
            false,
            isEn
          ),
          sub: formatShortTrDate(periodStats.highDate, isEn) || "—",
          valueColor: "#34d399",
        },
        {
          title: isEn ? "Period Low" : "Dönem Dibi (Low)",
          value: formatCurrencyValue(
            periodStats.lowVal,
            displayCurrency,
            fx,
            false,
            isEn
          ),
          sub: formatShortTrDate(periodStats.lowDate, isEn) || "—",
          valueColor: "#fb7185",
        },
      ];

  summaryCards.forEach((c, idx) => {
    const col = idx % 2;
    const row = Math.floor(idx / 2);
    const x = 26 + col * (cardW + 12);
    const y = gridTop + row * (cardH + gap);

    drawRoundedRectPath(ctx, x, y, cardW, cardH, 11);
    ctx.fillStyle = "#10141f";
    ctx.fill();
    ctx.strokeStyle = "rgba(63, 63, 70, 0.6)";
    ctx.lineWidth = 1;
    ctx.stroke();

    ctx.textAlign = "left";
    ctx.fillStyle = "#94a3b8";
    ctx.font = "600 10px system-ui, -apple-system, sans-serif";
    ctx.fillText(c.title, x + 12, y + 17);

    ctx.fillStyle = c.valueColor;
    ctx.font = "bold 14.5px ui-monospace, SFMono-Regular, Menlo, monospace";
    ctx.fillText(c.value, x + 12, y + 37);

    ctx.fillStyle = "#71717a";
    ctx.font = "500 9.5px ui-monospace, SFMono-Regular, Menlo, monospace";
    ctx.fillText(c.sub, x + 12, y + 51);
  });

  // 6. Allocation Distribution Bar & 2-Row Grid (Includes All Categories Including BIST)
  const allocBoxX = 26;
  const allocBoxY = 686;
  const allocBoxW = logicalWidth - 52;
  const allocBoxH = 104;
  drawRoundedRectPath(ctx, allocBoxX, allocBoxY, allocBoxW, allocBoxH, 12);
  ctx.fillStyle = "#10141f";
  ctx.fill();
  ctx.strokeStyle = "rgba(63, 63, 70, 0.6)";
  ctx.stroke();

  ctx.textAlign = "left";
  ctx.fillStyle = "#a1a1aa";
  ctx.font = "bold 10px system-ui, -apple-system, sans-serif";
  ctx.fillText(
    isEn
      ? "ASSET CLASS ALLOCATION SNAPSHOT"
      : "VARLIK SINIFI DAĞILIM ÖZETİ",
    allocBoxX + 14,
    allocBoxY + 18
  );

  // Horizontal stacked allocation bar
  const barX = allocBoxX + 14;
  const barY = allocBoxY + 25;
  const barW = allocBoxW - 28;
  const barH = 8;
  drawRoundedRectPath(ctx, barX, barY, barW, barH, 4);
  ctx.fillStyle = "#18181b";
  ctx.fill();

  const displayCats = [...categorySlices].sort((a, b) => b.pct - a.pct);
  const nonZeroSlices = displayCats.filter((s) => s.pct > 0);
  let curBarX = barX;
  nonZeroSlices.forEach((s) => {
    const segW = Math.max(2, (s.pct / 100) * barW);
    ctx.fillStyle = s.color;
    ctx.fillRect(curBarX, barY, Math.min(segW, barX + barW - curBarX), barH);
    curBarX += segW;
  });

  // 2-row x 3-column grid for all categories (CRYPTO, CASH, STOCKS, COMMODITIES, BIST) — zero horizontal overflow
  const cols = 3;
  const colW = (allocBoxW - 28) / cols;
  ctx.font = "600 9.5px ui-monospace, SFMono-Regular, Menlo, monospace";

  displayCats.forEach((s, idx) => {
    const col = idx % cols;
    const row = Math.floor(idx / cols);
    const itemX = allocBoxX + 14 + col * colW;
    const itemY = barY + barH + 17 + row * 18;

    ctx.fillStyle = s.color;
    ctx.beginPath();
    ctx.arc(itemX + 4, itemY - 3.5, 3.5, 0, Math.PI * 2);
    ctx.fill();

    const matchedCat = CATEGORIES.find(
      (c) => c.label === s.label || c.labelEn === s.label || c.color === s.color
    );
    const shortName = matchedCat
      ? matchedCat.shortLabel
      : s.label.split(" ")[0].toUpperCase();

    const itemText = hideBalances
      ? `${shortName} %${s.pct.toFixed(1)}`
      : `${shortName} %${s.pct.toFixed(1)} (${formatCompactAxisCurrency(
          s.valueUsd,
          displayCurrency,
          fx,
          false
        )})`;

    ctx.fillStyle = "#d4d4d8";
    ctx.textAlign = "left";
    ctx.fillText(itemText, itemX + 11, itemY);
  });

  // Timestamp footer inside bottom-right of the allocation box
  ctx.textAlign = "right";
  ctx.fillStyle = "#52525b";
  ctx.font = "500 9.5px ui-monospace, SFMono-Regular, Menlo, monospace";
  ctx.fillText(
    `VSFTrade • ${new Date().toISOString().slice(0, 10)}`,
    allocBoxX + allocBoxW - 14,
    allocBoxY + allocBoxH - 10
  );

  return canvas;
}

interface DonutSlice {
  label: string;
  valueUsd: number;
  pct: number;
  color: string;
}

/**
 * Interactive SVG Donut Chart with Hover Highlighting
 */
function SvgDonutChart({
  slices,
  centerTopLabel,
  centerBottomLabel,
  activeLabel,
  onHoverLabel,
  displayCurrency,
  fx,
  hideBalances,
  isEn = true,
  size = 192,
}: {
  slices: DonutSlice[];
  centerTopLabel: string;
  centerBottomLabel: string;
  activeLabel?: string | null;
  onHoverLabel?: (label: string | null) => void;
  displayCurrency: DisplayCurrency;
  fx: LiveFxRates | null;
  hideBalances: boolean;
  isEn?: boolean;
  size?: number;
}) {
  const isLarge = size > 240;
  const baseStroke = isLarge ? 38 : 23;
  const activeStroke = isLarge ? 46 : 28;
  const radius = (size - activeStroke) / 2;
  const circumference = 2 * Math.PI * radius;

  const nonZeroSlices = slices.filter((s) => s.pct > 0);
  let cumulativePct = 0;

  const hoveredSlice = activeLabel
    ? slices.find((s) => s.label === activeLabel)
    : null;

  return (
    <div className="relative flex items-center justify-center shrink-0">
      <svg
        width={size}
        height={size}
        className="-rotate-90 transform overflow-visible"
        onMouseLeave={() => onHoverLabel?.(null)}
      >
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="transparent"
          stroke="#161a24"
          strokeWidth={baseStroke}
        />
        {nonZeroSlices.map((slice, idx) => {
          const strokeDasharray = `${
            (slice.pct / 100) * circumference
          } ${circumference}`;
          const strokeDashoffset = -((cumulativePct / 100) * circumference);
          cumulativePct += slice.pct;
          const isHovered = activeLabel === slice.label;
          const isDimmed = Boolean(activeLabel && !isHovered);

          return (
            <circle
              key={slice.label + idx}
              cx={size / 2}
              cy={size / 2}
              r={radius}
              fill="transparent"
              stroke={slice.color}
              strokeWidth={isHovered ? activeStroke : baseStroke}
              strokeOpacity={isDimmed ? 0.35 : 1}
              strokeDasharray={strokeDasharray}
              strokeDashoffset={strokeDashoffset}
              strokeLinecap="butt"
              className="transition-all duration-200 cursor-pointer"
              onMouseEnter={() => onHoverLabel?.(slice.label)}
            >
              <title>
                {slice.label}: %{slice.pct.toFixed(2)}
              </title>
            </circle>
          );
        })}
      </svg>
      <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center px-4 text-center">
        {hoveredSlice ? (
          <>
            <span
              className={`font-mono font-bold truncate ${
                isLarge ? "text-sm max-w-[180px]" : "text-[11px] max-w-[124px]"
              }`}
              style={{ color: hoveredSlice.color }}
            >
              {hoveredSlice.label}
            </span>
            <span
              className={`mt-0.5 font-mono font-bold text-zinc-100 ${
                isLarge ? "text-2xl" : "text-base"
              }`}
            >
              %{hoveredSlice.pct.toFixed(1)}
            </span>
            <span
              className={`mt-0.5 font-mono text-zinc-400 truncate ${
                isLarge
                  ? "text-xs max-w-[180px]"
                  : "text-[10px] max-w-[124px]"
              }`}
            >
              {formatCurrencyValue(
                hoveredSlice.valueUsd,
                displayCurrency,
                fx,
                hideBalances,
                isEn
              )}
            </span>
          </>
        ) : (
          <>
            <span
              className={`font-semibold uppercase tracking-wider text-zinc-400 ${
                isLarge ? "text-xs" : "text-[10px]"
              }`}
            >
              {centerTopLabel}
            </span>
            <span
              className={`mt-0.5 font-mono font-bold text-zinc-100 truncate ${
                isLarge ? "text-lg max-w-[180px]" : "text-sm max-w-[124px]"
              }`}
            >
              {centerBottomLabel}
            </span>
          </>
        )}
      </div>
    </div>
  );
}

/**
 * Pixel-Accurate Interactive SVG Area Chart for Historical Net Worth Growth
 * Supports TradingView-like Time-Axis Zoom & Pan (Wheel, Drag, X-Axis Drag) and Y-Axis Scale Drag.
 */
function PortfolioHistoryAreaChart({
  points,
  fullData,
  displayCurrency,
  fx,
  hideBalances,
  isEn = true,
  height = 275,
  scaleMode = "log",
  chartType = "line",
  enableWheelZoom = false,
  onVisibleRangeChange,
}: {
  points: PortfolioHistoryPoint[];
  fullData?: PortfolioHistoryPoint[];
  displayCurrency: DisplayCurrency;
  fx: LiveFxRates | null;
  hideBalances: boolean;
  isEn?: boolean;
  height?: number;
  scaleMode?: ChartScaleMode;
  chartType?: ChartDisplayType;
  enableWheelZoom?: boolean;
  onVisibleRangeChange?: (visiblePts: PortfolioHistoryPoint[]) => void;
}) {
  const containerRef = React.useRef<HTMLDivElement | null>(null);
  const svgRef = React.useRef<SVGSVGElement | null>(null);
  const [containerWidth, setContainerWidth] = React.useState<number>(1000);
  const [hoverIdx, setHoverIdx] = React.useState<number | null>(null);

  const rawUid = React.useId();
  const svgUid = React.useMemo(
    () => rawUid.replace(/[^a-zA-Z0-9_-]/g, ""),
    [rawUid]
  );
  const gradPosId = `portfolioAreaGradPos-${svgUid}`;
  const gradNegId = `portfolioAreaGradNeg-${svgUid}`;
  const plotClipId = `portfolioPlotClip-${svgUid}`;

  const allPoints = React.useMemo(
    () => (fullData && fullData.length > 0 ? fullData : points),
    [fullData, points]
  );

  const defaultStartIdx = React.useMemo(
    () => Math.max(0, allPoints.length - points.length),
    [allPoints.length, points.length]
  );
  const defaultEndIdx = React.useMemo(
    () => Math.max(0, allPoints.length - 1),
    [allPoints.length]
  );

  const [viewRange, setViewRange] = React.useState<{
    start: number;
    end: number;
  }>({
    start: defaultStartIdx,
    end: defaultEndIdx,
  });
  const [yZoomFactor, setYZoomFactor] = React.useState<number>(1);
  const [dragState, setDragState] = React.useState<null | {
    mode: "pan" | "x-axis" | "y-axis";
    startX: number;
    startY: number;
    initStart: number;
    initEnd: number;
    initYZoom: number;
  }>(null);

  React.useEffect(() => {
    setViewRange({
      start: Math.max(0, allPoints.length - points.length),
      end: Math.max(0, allPoints.length - 1),
    });
    setYZoomFactor(1);
    setHoverIdx(null);
  }, [
    allPoints.length,
    points.length,
    points[0]?.date,
    points[points.length - 1]?.date,
  ]);

  React.useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const updateWidth = () => {
      if (el.clientWidth > 0) {
        setContainerWidth(el.clientWidth);
      }
    };
    updateWidth();

    const observer = new ResizeObserver(() => {
      updateWidth();
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const minBars = Math.min(5, Math.max(2, allPoints.length));

  const zoomTimeRange = React.useCallback(
    (factor: number, anchorRatio = 0.85) => {
      if (allPoints.length <= 2) return;
      setViewRange((prev) => {
        const currentLen = Math.max(1, prev.end - prev.start + 1);
        const targetLen = Math.max(
          minBars,
          Math.min(allPoints.length, Math.round(currentLen * factor))
        );
        const anchorIdx = prev.start + currentLen * anchorRatio;
        let nextStart = Math.round(anchorIdx - targetLen * anchorRatio);
        let nextEnd = nextStart + targetLen - 1;

        if (nextEnd >= allPoints.length) {
          nextEnd = allPoints.length - 1;
          nextStart = Math.max(0, nextEnd - targetLen + 1);
        }
        if (nextStart < 0) {
          nextStart = 0;
          nextEnd = Math.min(allPoints.length - 1, nextStart + targetLen - 1);
        }
        return { start: nextStart, end: nextEnd };
      });
      setHoverIdx(null);
    },
    [allPoints.length, minBars]
  );

  const resetView = React.useCallback(() => {
    setViewRange({
      start: Math.max(0, allPoints.length - points.length),
      end: Math.max(0, allPoints.length - 1),
    });
    setYZoomFactor(1);
    setHoverIdx(null);
  }, [allPoints.length, points.length]);

  React.useEffect(() => {
    if (!enableWheelZoom) return;
    const svgEl = svgRef.current;
    if (!svgEl) return;

    const handleNativeWheel = (e: WheelEvent) => {
      e.preventDefault();
      const rect = svgEl.getBoundingClientRect();
      const mouseX = e.clientX - rect.left;
      const currentWidth = Math.max(360, containerWidth);
      const pLeft = 16;
      const pRight = 78;
      const pW = Math.max(100, currentWidth - pLeft - pRight);
      const rAxisX = pLeft + pW;

      if (mouseX >= rAxisX) {
        setYZoomFactor((prev) =>
          Math.max(0.3, Math.min(3.0, prev * (e.deltaY < 0 ? 1.12 : 0.89)))
        );
        return;
      }
      const clampedX = Math.max(pLeft, Math.min(rAxisX, mouseX));
      const ratio = pW > 0 ? (clampedX - pLeft) / pW : 0.85;
      zoomTimeRange(e.deltaY < 0 ? 0.82 : 1.22, ratio);
    };

    svgEl.addEventListener("wheel", handleNativeWheel, { passive: false });
    return () => {
      svgEl.removeEventListener("wheel", handleNativeWheel);
    };
  }, [enableWheelZoom, containerWidth, zoomTimeRange]);

  React.useEffect(() => {
    if (!dragState) return;
    const handleWinMove = (e: MouseEvent) => {
      const dx = e.clientX - dragState.startX;
      const dy = e.clientY - dragState.startY;
      const plotWidth = Math.max(200, containerWidth - 92);

      if (dragState.mode === "pan") {
        const span = Math.max(1, dragState.initEnd - dragState.initStart + 1);
        const barsDelta = Math.round((-dx / plotWidth) * span);
        const len = dragState.initEnd - dragState.initStart;
        let nextStart = dragState.initStart + barsDelta;
        let nextEnd = dragState.initEnd + barsDelta;
        if (nextStart < 0) {
          nextStart = 0;
          nextEnd = Math.min(allPoints.length - 1, len);
        }
        if (nextEnd >= allPoints.length) {
          nextEnd = allPoints.length - 1;
          nextStart = Math.max(0, nextEnd - len);
        }
        setViewRange({ start: nextStart, end: nextEnd });
      } else if (dragState.mode === "x-axis") {
        // Dragging right compresses/zooms in; dragging left expands/shows more time
        const scale = Math.pow(1.005, -dx);
        const initLen = Math.max(1, dragState.initEnd - dragState.initStart + 1);
        const targetLen = Math.max(
          minBars,
          Math.min(allPoints.length, Math.round(initLen * scale))
        );
        const nextEnd = dragState.initEnd;
        const nextStart = Math.max(0, nextEnd - targetLen + 1);
        setViewRange({ start: nextStart, end: nextEnd });
      } else if (dragState.mode === "y-axis") {
        // Dragging up zooms in Y-axis; dragging down zooms out Y-axis
        const nextYZoom = Math.max(
          0.3,
          Math.min(3.0, dragState.initYZoom * Math.pow(1.006, -dy))
        );
        setYZoomFactor(nextYZoom);
      }
    };
    const handleWinUp = () => {
      setDragState(null);
    };
    window.addEventListener("mousemove", handleWinMove);
    window.addEventListener("mouseup", handleWinUp);
    return () => {
      window.removeEventListener("mousemove", handleWinMove);
      window.removeEventListener("mouseup", handleWinUp);
    };
  }, [dragState, containerWidth, allPoints.length, minBars]);

  const safeStart = Math.max(
    0,
    Math.min(Math.max(0, allPoints.length - 1), viewRange.start)
  );
  const safeEnd = Math.max(
    safeStart,
    Math.min(Math.max(0, allPoints.length - 1), viewRange.end)
  );
  const visiblePoints = React.useMemo(
    () => (allPoints.length > 0 ? allPoints.slice(safeStart, safeEnd + 1) : []),
    [allPoints, safeStart, safeEnd]
  );

  React.useEffect(() => {
    onVisibleRangeChange?.(visiblePoints);
  }, [visiblePoints, onVisibleRangeChange]);

  if (allPoints.length === 0) {
    return (
      <div className="flex h-64 items-center justify-center rounded-xl border border-zinc-800/70 bg-[#090b10] text-xs text-zinc-500">
        {isEn ? "No historical chart data found." : "Tarihsel grafik verisi bulunamadı."}
      </div>
    );
  }

  const width = Math.max(360, containerWidth);
  const padLeft = 16;
  const padRight = 78;
  const padTop = 18;
  const padBottom = 38;
  const plotW = Math.max(100, width - padLeft - padRight);
  const plotH = Math.max(120, height - padTop - padBottom);
  const rightAxisX = padLeft + plotW;

  const rawSpans = visiblePoints.map((pt, idx) => {
    const c = pt.totalUsd;
    const prev =
      idx > 0
        ? visiblePoints[idx - 1]
        : safeStart > 0
        ? allPoints[safeStart - 1]
        : null;
    const o = prev ? prev.totalUsd : c;
    return Math.abs(c - o);
  });
  const nonZeroSpans = rawSpans.filter((s) => s > 0);
  const avgBodySpan =
    nonZeroSpans.length > 0
      ? nonZeroSpans.reduce((a, b) => a + b, 0) / nonZeroSpans.length
      : Math.max(1, (visiblePoints[0]?.totalUsd || 100) * 0.001);

  const candleBars = visiblePoints.map((pt, idx) => {
    const close = pt.totalUsd;
    const prevPt =
      idx > 0
        ? visiblePoints[idx - 1]
        : safeStart > 0
        ? allPoints[safeStart - 1]
        : null;
    const open = prevPt ? prevPt.totalUsd : close;
    const bodyTop = Math.max(open, close);
    const bodyBot = Math.min(open, close);
    const bodySpan = bodyTop - bodyBot;

    // Deterministic per-bar seed (0..9) from date string & index
    const dStr = pt.date || "";
    const seedA =
      (dStr.charCodeAt(Math.max(0, dStr.length - 1)) * 7 +
        dStr.charCodeAt(Math.max(0, dStr.length - 4)) * 13 +
        idx * 17) %
      10;
    const seedB =
      (dStr.charCodeAt(Math.max(0, dStr.length - 2)) * 11 +
        dStr.charCodeAt(Math.max(0, dStr.length - 5)) * 5 +
        idx * 23) %
      10;

    // Effective reference span so flat/doji bars get a subtle realistic wick,
    // and normal bars get a proportional 18%..54% wick above/below the body
    const refSpan = Math.max(bodySpan, avgBodySpan * 0.25);
    const upperWick = refSpan * (0.18 + seedA * 0.04);
    const lowerWick = refSpan * (0.18 + seedB * 0.04);

    const high = bodyTop + upperWick;
    const low = Math.max(0, bodyBot - lowerWick);

    return { open, high, low, close, isBull: close >= open };
  });

  const values = visiblePoints.map((p) => p.totalUsd);
  const minVal =
    chartType === "candles"
      ? Math.min(...candleBars.map((c) => c.low))
      : Math.min(...values);
  const maxVal =
    chartType === "candles"
      ? Math.max(...candleBars.map((c) => c.high))
      : Math.max(...values);
  const rawRange = maxVal - minVal;
  const valRange =
    rawRange > 0 ? rawRange : Math.max(1, Math.abs(maxVal) * 0.05);
  const midVal = (minVal + maxVal) / 2;
  const halfSpan = (valRange * 0.58) / yZoomFactor;
  const paddedMin = Math.max(0, midVal - halfSpan);
  const paddedMax = Math.max(paddedMin + 1, midVal + halfSpan);
  const effectiveRange = Math.max(1, paddedMax - paddedMin);

  // Logarithmic scale parameters (used when scaleMode === "log")
  const safeLog = (v: number) => Math.log10(Math.max(1, v));
  const minLogVal = Math.max(1, minVal);
  const maxLogVal = Math.max(minLogVal + 1, maxVal);
  const logMinRaw = safeLog(minLogVal);
  const logMaxRaw = safeLog(maxLogVal);
  const logSpan = Math.max(0.002, logMaxRaw - logMinRaw);
  const logMid = (logMinRaw + logMaxRaw) / 2;
  const logHalf = (logSpan * 0.58) / yZoomFactor;
  const effLogMin = Math.max(0, logMid - logHalf);
  const effLogMax = Math.max(effLogMin + 0.001, logMid + logHalf);
  const effLogRange = Math.max(0.001, effLogMax - effLogMin);

  const getX = (idx: number) =>
    padLeft +
    (visiblePoints.length <= 1
      ? plotW / 2
      : (idx / (visiblePoints.length - 1)) * plotW);
  const getY = (val: number) => {
    if (scaleMode === "log") {
      return (
        padTop + plotH - ((safeLog(val) - effLogMin) / effLogRange) * plotH
      );
    }
    return padTop + plotH - ((val - paddedMin) / effectiveRange) * plotH;
  };

  const lineCoords = visiblePoints.map(
    (pt, idx) => `${getX(idx).toFixed(1)},${getY(pt.totalUsd).toFixed(1)}`
  );
  const linePath = `M ${lineCoords.join(" L ")}`;
  const areaPath = `${linePath} L ${getX(visiblePoints.length - 1).toFixed(1)},${
    padTop + plotH
  } L ${getX(0).toFixed(1)},${padTop + plotH} Z`;

  const startVal = visiblePoints[0].totalUsd;
  const endVal = visiblePoints[visiblePoints.length - 1].totalUsd;
  const isPositive = endVal >= startVal;
  const strokeColor = isPositive ? "#10b981" : "#f43f5e";

  // Right Y-axis ticks (4 levels, log or linear)
  const yTicks = [0, 0.33, 0.66, 1].map((t) => {
    if (scaleMode === "log") {
      const lv = effLogMin + effLogRange * t;
      const v = Math.pow(10, lv);
      return { val: v, y: getY(v) };
    }
    const v = paddedMin + effectiveRange * t;
    return { val: v, y: getY(v) };
  });

  // X-axis date ticks (up to 7 labels depending on width)
  const xTickIndices: number[] = [];
  const tickCount = Math.min(width >= 760 ? 7 : 4, visiblePoints.length);
  for (let i = 0; i < tickCount; i++) {
    const idx = Math.round(
      (i / Math.max(1, tickCount - 1)) * (visiblePoints.length - 1)
    );
    if (!xTickIndices.includes(idx)) xTickIndices.push(idx);
  }

  const handleMouseDown = (e: React.MouseEvent<SVGSVGElement>) => {
    if (e.button !== 0 || !svgRef.current) return;
    const rect = svgRef.current.getBoundingClientRect();
    const mouseX = e.clientX - rect.left;
    const mouseY = e.clientY - rect.top;

    if (mouseX >= rightAxisX) {
      setDragState({
        mode: "y-axis",
        startX: e.clientX,
        startY: e.clientY,
        initStart: safeStart,
        initEnd: safeEnd,
        initYZoom: yZoomFactor,
      });
    } else if (mouseY >= padTop + plotH - 6) {
      setDragState({
        mode: "x-axis",
        startX: e.clientX,
        startY: e.clientY,
        initStart: safeStart,
        initEnd: safeEnd,
        initYZoom: yZoomFactor,
      });
    } else {
      setDragState({
        mode: "pan",
        startX: e.clientX,
        startY: e.clientY,
        initStart: safeStart,
        initEnd: safeEnd,
        initYZoom: yZoomFactor,
      });
    }
  };

  const handleMouseMove = (e: React.MouseEvent<SVGSVGElement>) => {
    if (dragState) return;
    if (!svgRef.current) return;
    const rect = svgRef.current.getBoundingClientRect();
    const mouseX = e.clientX - rect.left;
    if (mouseX < padLeft || mouseX > rightAxisX) {
      setHoverIdx(null);
      return;
    }
    const clampedX = Math.max(padLeft, Math.min(rightAxisX, mouseX));
    const ratio = plotW > 0 ? (clampedX - padLeft) / plotW : 0;
    const idx = Math.round(ratio * (visiblePoints.length - 1));
    setHoverIdx(Math.max(0, Math.min(visiblePoints.length - 1, idx)));
  };

  const hoveredPoint =
    hoverIdx !== null && visiblePoints[hoverIdx]
      ? visiblePoints[hoverIdx]
      : null;
  const hoveredCandle =
    hoverIdx !== null && candleBars[hoverIdx] ? candleBars[hoverIdx] : null;
  const hoveredX = hoverIdx !== null ? getX(hoverIdx) : 0;
  const hoveredY =
    hoverIdx !== null && hoveredPoint ? getY(hoveredPoint.totalUsd) : 0;
  const stepX =
    visiblePoints.length > 1 ? plotW / (visiblePoints.length - 1) : plotW;
  const candleW = Math.max(3, Math.min(16, stepX * 0.62));

  const hoverDeltaUsd = hoveredPoint ? hoveredPoint.totalUsd - startVal : 0;
  const hoverDeltaPct =
    hoveredPoint && startVal > 0 ? (hoverDeltaUsd / startVal) * 100 : 0;

  const tooltipWidth = 252;
  const placeTooltipLeft = hoveredX > rightAxisX - tooltipWidth - 20;
  const tooltipLeftPx = placeTooltipLeft
    ? Math.max(padLeft + 4, hoveredX - tooltipWidth - 14)
    : Math.min(rightAxisX - tooltipWidth - 8, hoveredX + 14);

  const isCustomZoom =
    safeStart !== defaultStartIdx ||
    safeEnd !== defaultEndIdx ||
    Math.abs(yZoomFactor - 1) > 0.02;

  return (
    <div ref={containerRef} className="relative w-full select-none">
      {/* TradingView Axis Info & Reset Bar */}
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2 text-[11px]">
        <div className="flex flex-wrap items-center gap-2 font-mono text-zinc-400">
          <span className="rounded-lg border border-zinc-800 bg-[#111520] px-2.5 py-1 text-zinc-300">
            {formatShortTrDate(visiblePoints[0].date, isEn)} –{" "}
            {formatShortTrDate(
              visiblePoints[visiblePoints.length - 1].date,
              isEn
            )}{" "}
            <span className="text-emerald-400">
              ({visiblePoints.length} {isEn ? "bars" : "bar"})
            </span>
          </span>
        </div>

        <button
          type="button"
          onClick={resetView}
          disabled={!isCustomZoom}
          title={
            isEn
              ? "Reset X/Y Axes to Default"
              : "X/Y Eksen Görünümünü Sıfırla"
          }
          className={`inline-flex items-center gap-1 rounded-xl border px-3 py-1 font-mono text-xs font-semibold transition-all ${
            isCustomZoom
              ? "border-emerald-500/40 bg-emerald-500/15 text-emerald-300 hover:bg-emerald-500/25 cursor-pointer"
              : "border-zinc-800 bg-[#111520] text-zinc-500 opacity-60 cursor-default"
          }`}
        >
          ⟲ {isEn ? "Reset" : "Sıfırla"}
        </button>
      </div>

      <svg
        ref={svgRef}
        width={width}
        height={height}
        viewBox={`0 0 ${width} ${height}`}
        style={{ height: `${height}px` }}
        className={`block w-full overflow-hidden ${
          dragState?.mode === "pan"
            ? "cursor-grabbing"
            : dragState?.mode === "x-axis"
            ? "cursor-ew-resize"
            : dragState?.mode === "y-axis"
            ? "cursor-ns-resize"
            : "cursor-crosshair"
        }`}
        onMouseDown={handleMouseDown}
        onMouseMove={handleMouseMove}
        onMouseLeave={() => setHoverIdx(null)}
        onDoubleClick={resetView}
      >
        <defs>
          <linearGradient id={gradPosId} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#10b981" stopOpacity="0.32" />
            <stop offset="65%" stopColor="#10b981" stopOpacity="0.07" />
            <stop offset="100%" stopColor="#10b981" stopOpacity="0.0" />
          </linearGradient>
          <linearGradient id={gradNegId} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#f43f5e" stopOpacity="0.32" />
            <stop offset="65%" stopColor="#f43f5e" stopOpacity="0.07" />
            <stop offset="100%" stopColor="#f43f5e" stopOpacity="0.0" />
          </linearGradient>
          <clipPath id={plotClipId}>
            <rect x={padLeft} y={padTop} width={plotW} height={plotH} />
          </clipPath>
        </defs>

        {/* Interactive Right Y-Axis Scale Drag Zone */}
        <rect
          x={rightAxisX}
          y={padTop}
          width={padRight}
          height={plotH}
          className="cursor-ns-resize fill-transparent hover:fill-emerald-500/5 transition-colors"
        />

        {/* Interactive Bottom X-Axis Time Scale Drag Zone */}
        <rect
          x={padLeft}
          y={padTop + plotH - 6}
          width={plotW}
          height={padBottom + 6}
          className="cursor-ew-resize fill-transparent hover:fill-emerald-500/5 transition-colors"
        />

        {/* Horizontal Grid Lines & Right Y-Axis Labels */}
        {yTicks.map((t, i) => (
          <g key={i}>
            <line
              x1={padLeft}
              y1={t.y}
              x2={rightAxisX}
              y2={t.y}
              stroke="#191e2b"
              strokeDasharray="3 3"
              strokeWidth="1"
            />
            <text
              x={rightAxisX + 8}
              y={t.y + 4}
              textAnchor="start"
              className="fill-zinc-500 font-mono text-[11px] pointer-events-none"
            >
              {formatCompactAxisCurrency(
                t.val,
                displayCurrency,
                fx,
                hideBalances
              )}
            </text>
          </g>
        ))}

        {/* Clipped Plot Area */}
        <g clipPath={`url(#${plotClipId})`}>
          {chartType === "candles" ? (
            candleBars.map((c, idx) => {
              const x = getX(idx);
              const color = c.isBull ? "#10b981" : "#f43f5e";
              const wickTopY = getY(c.high);
              const wickBotY = getY(c.low);
              const openY = getY(c.open);
              const closeY = getY(c.close);
              const bodyY = Math.min(openY, closeY);
              const bodyH = Math.max(2, Math.abs(closeY - openY));
              return (
                <g key={idx}>
                  <line
                    x1={x}
                    y1={wickTopY}
                    x2={x}
                    y2={wickBotY}
                    stroke={color}
                    strokeWidth="1.35"
                    strokeLinecap="round"
                  />
                  <rect
                    x={x - candleW / 2}
                    y={bodyY}
                    width={candleW}
                    height={bodyH}
                    rx={1}
                    fill={color}
                  />
                </g>
              );
            })
          ) : (
            <>
              {/* Area Fill */}
              <path
                d={areaPath}
                fill={isPositive ? `url(#${gradPosId})` : `url(#${gradNegId})`}
              />

              {/* Main Trend Line */}
              <path
                d={linePath}
                fill="none"
                stroke={strokeColor}
                strokeWidth="2.4"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </>
          )}
        </g>

        {/* X-Axis Date Labels */}
        {xTickIndices.map((idx) => {
          const pt = visiblePoints[idx];
          if (!pt) return null;
          const x = getX(idx);
          const label = formatAxisDateLabel(pt.date, isEn);
          return (
            <text
              key={`${pt.date}-${idx}`}
              x={x}
              y={height - 8}
              textAnchor="middle"
              className="fill-zinc-500 font-mono text-[11px] pointer-events-none"
            >
              {label}
            </text>
          );
        })}

        {/* TradingView-Style Dual-Axis Crosshair & Live Axis Badges */}
        {hoveredPoint && (
          <g className="pointer-events-none">
            {/* Vertical Crosshair Line */}
            <line
              x1={hoveredX}
              y1={padTop}
              x2={hoveredX}
              y2={padTop + plotH}
              stroke="#94a3b8"
              strokeDasharray="4 4"
              strokeWidth="1.2"
            />
            {/* Horizontal Crosshair Line */}
            <line
              x1={padLeft}
              y1={hoveredY}
              x2={rightAxisX}
              y2={hoveredY}
              stroke="#64748b"
              strokeDasharray="3 3"
              strokeWidth="1"
            />

            {/* Right Y-Axis Live Price Pill */}
            <rect
              x={rightAxisX + 4}
              y={hoveredY - 10}
              width={padRight - 6}
              height={20}
              rx={5}
              fill="#131824"
              stroke={strokeColor}
              strokeWidth="1"
            />
            <text
              x={rightAxisX + 4 + (padRight - 6) / 2}
              y={hoveredY + 4}
              textAnchor="middle"
              className="fill-zinc-100 font-mono text-[10px] font-bold"
            >
              {formatCompactAxisCurrency(
                hoveredPoint.totalUsd,
                displayCurrency,
                fx,
                hideBalances
              )}
            </text>

            {/* Bottom X-Axis Live Date Pill */}
            <rect
              x={Math.max(
                padLeft,
                Math.min(rightAxisX - 104, hoveredX - 52)
              )}
              y={padTop + plotH + 6}
              width={104}
              height={20}
              rx={5}
              fill="#131824"
              stroke="#475569"
              strokeWidth="1"
            />
            <text
              x={Math.max(
                padLeft + 52,
                Math.min(rightAxisX - 52, hoveredX)
              )}
              y={padTop + plotH + 19}
              textAnchor="middle"
              className="fill-zinc-200 font-mono text-[10px] font-semibold"
            >
              {formatAxisDateLabel(hoveredPoint.date, isEn)}
            </text>

            {/* Glowing Dual-Ring Point Marker */}
            <circle
              cx={hoveredX}
              cy={hoveredY}
              r={9}
              fill={strokeColor}
              fillOpacity={0.22}
            />
            <circle
              cx={hoveredX}
              cy={hoveredY}
              r={5}
              fill={strokeColor}
              stroke="#090a0f"
              strokeWidth="2"
            />
          </g>
        )}
      </svg>

      {/* Pixel-Locked Floating Hover Tooltip */}
      {hoveredPoint && (
        <div
          className="pointer-events-none absolute top-2 z-20 w-[252px] rounded-xl border border-zinc-700/90 bg-[#0b0e15]/95 px-3.5 py-2.5 text-xs shadow-2xl backdrop-blur-md transition-[top]"
          style={{
            left: `${tooltipLeftPx}px`,
          }}
        >
          <div className="mb-1 flex items-center justify-between gap-3 border-b border-zinc-800 pb-1">
            <span className="font-mono font-semibold text-zinc-200">
              {formatShortTrDate(hoveredPoint.date, isEn)}
            </span>
            <span
              className={`font-mono font-bold ${
                hoverDeltaUsd >= 0 ? "text-emerald-400" : "text-rose-400"
              }`}
            >
              {hoverDeltaUsd >= 0 ? "+" : ""}
              {hoverDeltaPct.toFixed(2)}%
            </span>
          </div>
          <div className="flex items-baseline justify-between gap-3">
            <span className="text-zinc-400">
              {isEn ? "Total Value:" : "Toplam Değer:"}
            </span>
            <span className="font-mono text-sm font-bold text-zinc-100">
              {formatCurrencyValue(
                hoveredPoint.totalUsd,
                displayCurrency,
                fx,
                hideBalances,
                isEn
              )}
            </span>
          </div>
          {chartType === "candles" && hoveredCandle && (
            <div className="mt-1.5 grid grid-cols-2 gap-x-3 gap-y-1 border-t border-zinc-800/80 pt-1.5 font-mono text-[10px] text-zinc-400">
              <span className="truncate">
                O ({isEn ? "Open" : "Açılış"}):{" "}
                <strong className="text-zinc-200">
                  {formatCurrencyValue(
                    hoveredCandle.open,
                    displayCurrency,
                    fx,
                    hideBalances,
                    isEn
                  )}
                </strong>
              </span>
              <span className="truncate">
                H ({isEn ? "High" : "Yüksek"}):{" "}
                <strong className="text-emerald-300">
                  {formatCurrencyValue(
                    hoveredCandle.high,
                    displayCurrency,
                    fx,
                    hideBalances,
                    isEn
                  )}
                </strong>
              </span>
              <span className="truncate">
                L ({isEn ? "Low" : "Düşük"}):{" "}
                <strong className="text-rose-300">
                  {formatCurrencyValue(
                    hoveredCandle.low,
                    displayCurrency,
                    fx,
                    hideBalances,
                    isEn
                  )}
                </strong>
              </span>
              <span className="truncate">
                C ({isEn ? "Close" : "Kapanış"}):{" "}
                <strong
                  className={
                    hoveredCandle.isBull ? "text-emerald-300" : "text-rose-300"
                  }
                >
                  {formatCurrencyValue(
                    hoveredCandle.close,
                    displayCurrency,
                    fx,
                    hideBalances,
                    isEn
                  )}
                </strong>
              </span>
            </div>
          )}
          <div className="mt-1.5 grid grid-cols-2 gap-x-3 gap-y-1 border-t border-zinc-800/80 pt-1.5 font-mono text-[10px] text-zinc-400">
            <span className="truncate">
              {isEn ? "Crypto:" : "Kripto:"}{" "}
              <strong className="text-emerald-300">
                {formatCurrencyValue(
                  hoveredPoint.cryptoUsd,
                  displayCurrency,
                  fx,
                  hideBalances,
                  isEn
                )}
              </strong>
            </span>
            <span className="truncate">
              {isEn ? "Cash:" : "Nakit:"}{" "}
              <strong className="text-blue-300">
                {formatCurrencyValue(
                  hoveredPoint.cashUsd,
                  displayCurrency,
                  fx,
                  hideBalances,
                  isEn
                )}
              </strong>
            </span>
            <span className="truncate">
              {isEn ? "Stocks:" : "Hisse:"}{" "}
              <strong className="text-violet-300">
                {formatCurrencyValue(
                  hoveredPoint.stocksUsd + hoveredPoint.bistUsd,
                  displayCurrency,
                  fx,
                  hideBalances,
                  isEn
                )}
              </strong>
            </span>
            <span className="truncate">
              {isEn ? "Commodities:" : "Emtia:"}{" "}
              <strong className="text-amber-300">
                {formatCurrencyValue(
                  hoveredPoint.commoditiesUsd,
                  displayCurrency,
                  fx,
                  hideBalances,
                  isEn
                )}
              </strong>
            </span>
          </div>
        </div>
      )}
    </div>
  );
}

export function PortfolioManagementTab() {
  const { isEn } = useLanguage();
  const [holdings, setHoldings] = React.useState<PortfolioHolding[]>([]);
  const [prices, setPrices] = React.useState<Record<string, LiveAssetPrice>>(
    {}
  );
  const [fx, setFx] = React.useState<LiveFxRates | null>(null);
  const [historyPoints, setHistoryPoints] = React.useState<
    PortfolioHistoryPoint[]
  >([]);
  const [historySummary, setHistorySummary] =
    React.useState<PortfolioHistorySummary | null>(null);
  const [historyRange, setHistoryRange] = React.useState<HistoryRange>("ALL");
  const [chartInterval, setChartInterval] = React.useState<ChartInterval>("1d");
  const [chartScaleMode, setChartScaleMode] =
    React.useState<ChartScaleMode>("log");
  const [chartType, setChartType] = React.useState<ChartDisplayType>("line");
  const chartIntervalRef = React.useRef<ChartInterval>(chartInterval);
  chartIntervalRef.current = chartInterval;

  const [displayCurrency, setDisplayCurrency] =
    React.useState<DisplayCurrency>("EUR");
  const [hideBalances, setHideBalances] = React.useState<boolean>(true);
  const [excludeCash, setExcludeCash] = React.useState<boolean>(false);

  const [isLoadingHoldings, setIsLoadingHoldings] =
    React.useState<boolean>(true);
  const [isLoadingPrices, setIsLoadingPrices] = React.useState<boolean>(false);
  const [isLoadingHistory, setIsLoadingHistory] =
    React.useState<boolean>(true);
  const [errorMsg, setErrorMsg] = React.useState<string | null>(null);

  // Filters & Sorting for Table
  const [categoryFilter, setCategoryFilter] = React.useState<string>("ALL");
  const [searchQuery, setSearchQuery] = React.useState<string>("");
  const [sortBy, setSortBy] = React.useState<"weight" | "pnl" | "ticker">(
    "weight"
  );

  // Deep-dive chart category selector & interactive donut hover states
  const [deepDiveCategory, setDeepDiveCategory] = React.useState<
    "ALL" | PortfolioHolding["category"]
  >("ALL");
  const [hoveredChart1Label, setHoveredChart1Label] = React.useState<
    string | null
  >(null);
  const [hoveredChart3Label, setHoveredChart3Label] = React.useState<
    string | null
  >(null);
  const [expandedChartModal, setExpandedChartModal] =
    React.useState<ExpandedChartModalType | null>(null);
  const [chartVisiblePoints, setChartVisiblePoints] = React.useState<
    PortfolioHistoryPoint[]
  >([]);
  const [screenshotModalOpen, setScreenshotModalOpen] =
    React.useState<boolean>(false);
  const [screenshotDataUrl, setScreenshotDataUrl] = React.useState<string>("");
  const [screenshotFileName, setScreenshotFileName] =
    React.useState<string>("");
  const [copiedScreenshot, setCopiedScreenshot] =
    React.useState<boolean>(false);

  // Inline Quick-Edit Quantity & Inline Delete Confirmation States
  const [inlineEditId, setInlineEditId] = React.useState<string | null>(null);
  const [inlineQtyVal, setInlineQtyVal] = React.useState<string>("");
  const [isSavingInline, setIsSavingInline] = React.useState<boolean>(false);
  const [confirmDeleteId, setConfirmDeleteId] = React.useState<string | null>(
    null
  );

  // Modal State for Add / Full Edit
  const [isModalOpen, setIsModalOpen] = React.useState<boolean>(false);
  const [editingItem, setEditingItem] = React.useState<PortfolioHolding | null>(
    null
  );
  const [formTicker, setFormTicker] = React.useState<string>("");
  const [formCategory, setFormCategory] =
    React.useState<PortfolioHolding["category"]>("CRYPTO");
  const [formQuantity, setFormQuantity] = React.useState<string>("");
  const [formAvgCost, setFormAvgCost] = React.useState<string>("");
  const [formNote, setFormNote] = React.useState<string>("");
  const [buyAutoSyncCash, setBuyAutoSyncCash] = React.useState<boolean>(true);
  const [isCostManuallyEdited, setIsCostManuallyEdited] =
    React.useState<boolean>(false);
  const [isFetchingLiveCost, setIsFetchingLiveCost] =
    React.useState<boolean>(false);
  const [liveCostSource, setLiveCostSource] = React.useState<string | null>(
    null
  );
  const [formAddedDate, setFormAddedDate] = React.useState<string>(() =>
    toInputDateString()
  );
  const [formError, setFormError] = React.useState<string | null>(null);
  const [duplicateHolding, setDuplicateHolding] =
    React.useState<PortfolioHolding | null>(null);
  const [isSubmitting, setIsSubmitting] = React.useState<boolean>(false);

  // Lot History Detail Modal State
  const [historyModalHoldingId, setHistoryModalHoldingId] = React.useState<
    string | null
  >(null);
  const [confirmDeleteTxId, setConfirmDeleteTxId] = React.useState<
    string | null
  >(null);
  const [deletingTxId, setDeletingTxId] = React.useState<string | null>(null);
  const [lotModalWarning, setLotModalWarning] = React.useState<string | null>(
    null
  );

  // Sell Modal State
  const [isSellModalOpen, setIsSellModalOpen] = React.useState<boolean>(false);
  const [sellHoldingId, setSellHoldingId] = React.useState<string>("");
  const [sellQuantity, setSellQuantity] = React.useState<string>("");
  const [sellPrice, setSellPrice] = React.useState<string>("");
  const [isSellPriceManuallyEdited, setIsSellPriceManuallyEdited] =
    React.useState<boolean>(false);
  const [sellDate, setSellDate] = React.useState<string>(() =>
    toInputDateString()
  );
  const [sellNote, setSellNote] = React.useState<string>("");
  const [sellAutoSyncCash, setSellAutoSyncCash] = React.useState<boolean>(true);
  const [sellError, setSellError] = React.useState<string | null>(null);
  const [isSubmittingSell, setIsSubmittingSell] =
    React.useState<boolean>(false);

  const fetchPortfolioAndLivePrices = React.useCallback(
    async (silent = false) => {
      try {
        if (!silent) setIsLoadingHoldings(true);
        setIsLoadingPrices(true);
        setIsLoadingHistory(true);
        setErrorMsg(null);

        let holdingsRes: Response | null = null;
        for (let attempt = 1; attempt <= 4; attempt++) {
          try {
            const res = await fetch("/api/portfolio", {
              cache: "no-store",
            });
            if (res.ok) {
              holdingsRes = res;
              break;
            }
          } catch {
            // Retry on cold start
          }
          if (attempt < 4) {
            await new Promise((r) => setTimeout(r, 800));
          }
        }
        if (!holdingsRes || !holdingsRes.ok) {
          throw new Error(
            isEn
              ? "Failed to read portfolio holdings."
              : "Portföy kayıtları okunamadı."
          );
        }
        const holdingsData: PortfolioHolding[] = await holdingsRes.json();
        setHoldings(Array.isArray(holdingsData) ? holdingsData : []);
        setIsLoadingHoldings(false);

        const [pricesRes, historyRes] = await Promise.all([
          fetch("/api/portfolio/prices", { cache: "no-store" }),
          fetch(
            `/api/portfolio/history?interval=${chartIntervalRef.current}${
              silent ? "&refresh=1" : ""
            }`,
            {
              cache: "no-store",
            }
          ),
        ]);

        if (pricesRes.ok) {
          const pricesData = await pricesRes.json();
          if (pricesData.prices) setPrices(pricesData.prices);
          if (pricesData.fx) setFx(pricesData.fx);
        }

        if (historyRes.ok) {
          const historyData = await historyRes.json();
          if (Array.isArray(historyData.points)) {
            setHistoryPoints(historyData.points);
          }
          if (historyData.summary) {
            setHistorySummary(historyData.summary);
          }
        }
      } catch (err) {
        setErrorMsg(
          err instanceof Error
            ? err.message
            : isEn
            ? "An error occurred while loading data."
            : "Veriler yüklenirken hata oluştu."
        );
      } finally {
        setIsLoadingHoldings(false);
        setIsLoadingPrices(false);
        setIsLoadingHistory(false);
      }
    },
    [isEn]
  );

  React.useEffect(() => {
    fetchPortfolioAndLivePrices();
  }, [fetchPortfolioAndLivePrices]);

  const isFirstIntervalRender = React.useRef(true);
  React.useEffect(() => {
    if (isFirstIntervalRender.current) {
      isFirstIntervalRender.current = false;
      return;
    }
    let cancelled = false;
    setIsLoadingHistory(true);
    fetch(`/api/portfolio/history?interval=${chartInterval}`, {
      cache: "no-store",
    })
      .then((res) => (res.ok ? res.json() : null))
      .then((historyData) => {
        if (cancelled || !historyData) return;
        if (Array.isArray(historyData.points)) {
          setHistoryPoints(historyData.points);
        }
        if (historyData.summary) {
          setHistorySummary(historyData.summary);
        }
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setIsLoadingHistory(false);
      });
    return () => {
      cancelled = true;
    };
  }, [chartInterval]);

  // "Exclude Cash" toggle: hide CASH category from all totals, charts, history and table
  const visibleCategories = React.useMemo(
    () =>
      excludeCash ? CATEGORIES.filter((c) => c.id !== "CASH") : CATEGORIES,
    [excludeCash]
  );

  React.useEffect(() => {
    if (!excludeCash) return;
    setCategoryFilter((prev) => (prev === "CASH" ? "ALL" : prev));
    setDeepDiveCategory((prev) => (prev === "CASH" ? "ALL" : prev));
  }, [excludeCash]);

  // Enrich holdings with live calculated values, avg cost, P&L, and portfolio weights
  const enrichedHoldings = React.useMemo(() => {
    const activeHoldings = excludeCash
      ? holdings.filter((h) => h.category !== "CASH")
      : holdings;
    const withVal = activeHoldings.map((h) => {
      const ticker = h.ticker.toUpperCase();
      const priceInfo = prices[ticker];
      const unitPriceUsd = priceInfo?.priceUsd || 0;
      const valueUsd = h.quantity * unitPriceUsd;
      const avgCostUsd = Number(h.avgCostUsd) || 0;
      const costBasisUsd = h.quantity * avgCostUsd;
      const isFreeRide =
        avgCostUsd === 0 &&
        h.quantity > 0 &&
        unitPriceUsd > 0 &&
        (h.transactions?.length || 0) > 0;
      const hasCostBasis = (avgCostUsd > 0 || isFreeRide) && unitPriceUsd > 0;
      const pnlUsd = isFreeRide
        ? valueUsd
        : avgCostUsd > 0 && unitPriceUsd > 0
        ? (unitPriceUsd - avgCostUsd) * h.quantity
        : 0;
      const pnlPct = isFreeRide
        ? Infinity
        : avgCostUsd > 0 && unitPriceUsd > 0
        ? ((unitPriceUsd - avgCostUsd) / avgCostUsd) * 100
        : 0;
      return {
        ...h,
        avgCostUsd,
        costBasisUsd,
        isFreeRide,
        hasCostBasis,
        pnlUsd,
        pnlPct,
        unitPriceUsd,
        valueUsd,
        priceInfo,
      };
    });

    const totalUsd = withVal.reduce((acc, item) => acc + item.valueUsd, 0);

    return withVal.map((item) => ({
      ...item,
      weightPct: totalUsd > 0 ? (item.valueUsd / totalUsd) * 100 : 0,
    }));
  }, [holdings, prices, excludeCash]);

  const totalPortfolioUsd = React.useMemo(
    () => enrichedHoldings.reduce((acc, item) => acc + item.valueUsd, 0),
    [enrichedHoldings]
  );

  // Sync Chart 2 (Asset & Intra-Category Weight Analysis) with categoryFilter
  React.useEffect(() => {
    setDeepDiveCategory(
      categoryFilter as "ALL" | PortfolioHolding["category"]
    );
    setHoveredChart3Label(null);
  }, [categoryFilter]);

  const selectedCategoryLiveUsd = React.useMemo(() => {
    if (categoryFilter === "ALL") return totalPortfolioUsd;
    return enrichedHoldings
      .filter((h) => h.category === categoryFilter)
      .reduce((acc, item) => acc + item.valueUsd, 0);
  }, [categoryFilter, enrichedHoldings, totalPortfolioUsd]);

  // Full Category-Filtered History Points (before range slicing, used for zoom-out expansion)
  const fullCategoryHistoryPoints = React.useMemo(() => {
    if (historyPoints.length === 0) return [];

    let pts: PortfolioHistoryPoint[];
    if (categoryFilter === "ALL") {
      pts = excludeCash
        ? historyPoints.map((p) => ({
            ...p,
            totalUsd: Math.max(0, p.totalUsd - p.cashUsd),
            cashUsd: 0,
          }))
        : [...historyPoints];
      if (totalPortfolioUsd > 0 && pts.length > 0) {
        pts[pts.length - 1] = {
          ...pts[pts.length - 1],
          totalUsd: totalPortfolioUsd,
        };
      }
    } else {
      const catHoldings = enrichedHoldings.filter(
        (h) => h.category === categoryFilter
      );
      if (catHoldings.length === 0) return [];

      const earliestCatDate = catHoldings
        .map((h) => toInputDateString(h.addedDate))
        .sort()[0];

      const getCatPointUsd = (p: PortfolioHistoryPoint) => {
        if (categoryFilter === "CRYPTO") return p.cryptoUsd;
        if (categoryFilter === "STOCKS") return p.stocksUsd;
        if (categoryFilter === "BIST") return p.bistUsd;
        if (categoryFilter === "COMMODITIES") return p.commoditiesUsd;
        if (categoryFilter === "CASH") return p.cashUsd;
        return p.totalUsd;
      };

      const mapped = historyPoints
        .filter((p) => !earliestCatDate || p.date.slice(0, 10) >= earliestCatDate)
        .map((p) => ({
          ...p,
          totalUsd: getCatPointUsd(p),
        }));

      const firstPositiveIdx = mapped.findIndex((p) => p.totalUsd > 0);
      pts = firstPositiveIdx > 0 ? mapped.slice(firstPositiveIdx) : mapped;

      if (selectedCategoryLiveUsd > 0 && pts.length > 0) {
        pts[pts.length - 1] = {
          ...pts[pts.length - 1],
          totalUsd: selectedCategoryLiveUsd,
          ...(categoryFilter === "CRYPTO"
            ? { cryptoUsd: selectedCategoryLiveUsd }
            : {}),
          ...(categoryFilter === "STOCKS"
            ? { stocksUsd: selectedCategoryLiveUsd }
            : {}),
          ...(categoryFilter === "BIST"
            ? { bistUsd: selectedCategoryLiveUsd }
            : {}),
          ...(categoryFilter === "COMMODITIES"
            ? { commoditiesUsd: selectedCategoryLiveUsd }
            : {}),
          ...(categoryFilter === "CASH"
            ? { cashUsd: selectedCategoryLiveUsd }
            : {}),
        };
      }
    }

    return pts;
  }, [
    historyPoints,
    totalPortfolioUsd,
    excludeCash,
    categoryFilter,
    enrichedHoldings,
    selectedCategoryLiveUsd,
  ]);

  // Filtered History Points based on selected category and range (1M, 3M, 6M, 1Y, ALL)
  const visibleHistoryPoints = React.useMemo(() => {
    const pts = fullCategoryHistoryPoints;
    if (pts.length === 0) return [];

    const barsPerDay =
      chartInterval === "1h"
        ? 24
        : chartInterval === "4h"
        ? 6
        : chartInterval === "1w"
        ? 1 / 7
        : chartInterval === "1M"
        ? 1 / 30
        : 1;

    if (historyRange === "1M") {
      return pts.slice(-Math.max(2, Math.round(30 * barsPerDay)));
    }
    if (historyRange === "3M") {
      return pts.slice(-Math.max(3, Math.round(90 * barsPerDay)));
    }
    if (historyRange === "6M") {
      return pts.slice(-Math.max(6, Math.round(180 * barsPerDay)));
    }
    if (historyRange === "1Y") {
      return pts.slice(-Math.max(12, Math.round(365 * barsPerDay)));
    }
    return pts;
  }, [fullCategoryHistoryPoints, historyRange, chartInterval]);

  // Period performance stats for the currently visible history range (including pan/zoom)
  const activeChartPoints = React.useMemo(
    () =>
      chartVisiblePoints.length > 0 ? chartVisiblePoints : visibleHistoryPoints,
    [chartVisiblePoints, visibleHistoryPoints]
  );

  const periodStats = React.useMemo(() => {
    if (activeChartPoints.length === 0) {
      return {
        startDate: historySummary?.startDate || "2026-01-01",
        endDate: historySummary?.endDate || "2026-10-18",
        startVal: 0,
        endVal: selectedCategoryLiveUsd,
        changeUsd: 0,
        changePct: 0,
        highVal: 0,
        highDate: "",
        highPct: 0,
        lowVal: 0,
        lowDate: "",
        lowPct: 0,
        barCount: 0,
      };
    }
    const startPt = activeChartPoints[0];
    const endPt = activeChartPoints[activeChartPoints.length - 1];
    const changeUsd = endPt.totalUsd - startPt.totalUsd;
    const changePct =
      startPt.totalUsd > 0 ? (changeUsd / startPt.totalUsd) * 100 : 0;

    let highVal = -Infinity;
    let highDate = startPt.date;
    let lowVal = Infinity;
    let lowDate = startPt.date;

    for (const p of activeChartPoints) {
      if (p.totalUsd > highVal) {
        highVal = p.totalUsd;
        highDate = p.date;
      }
      if (p.totalUsd < lowVal) {
        lowVal = p.totalUsd;
        lowDate = p.date;
      }
    }

    const safeHighVal = highVal === -Infinity ? 0 : highVal;
    const safeLowVal = lowVal === Infinity ? 0 : lowVal;
    const highPct =
      startPt.totalUsd > 0
        ? ((safeHighVal - startPt.totalUsd) / startPt.totalUsd) * 100
        : 0;
    const lowPct =
      startPt.totalUsd > 0
        ? ((safeLowVal - startPt.totalUsd) / startPt.totalUsd) * 100
        : 0;

    return {
      startDate: startPt.date,
      endDate: endPt.date,
      startVal: startPt.totalUsd,
      endVal: endPt.totalUsd,
      changeUsd,
      changePct,
      highVal: safeHighVal,
      highDate,
      highPct,
      lowVal: safeLowVal,
      lowDate,
      lowPct,
      barCount: activeChartPoints.length,
    };
  }, [activeChartPoints, historySummary, selectedCategoryLiveUsd]);

  // Cash & Stablecoin calculation
  const cashMetrics = React.useMemo(() => {
    const stableTickers = new Set(["USDT", "USDC", "DAI", "FDUSD", "USDE"]);
    const cashUsd = enrichedHoldings
      .filter(
        (h) =>
          h.category === "CASH" || stableTickers.has(h.ticker.toUpperCase())
      )
      .reduce((acc, h) => acc + h.valueUsd, 0);
    const pct =
      totalPortfolioUsd > 0 ? (cashUsd / totalPortfolioUsd) * 100 : 0;
    return { cashUsd, pct };
  }, [enrichedHoldings, totalPortfolioUsd]);

  // Crypto metrics (Total Crypto % + BTC/ETH vs Altcoins)
  const cryptoMetrics = React.useMemo(() => {
    const cryptoItems = enrichedHoldings.filter((h) => h.category === "CRYPTO");
    const totalCryptoUsd = cryptoItems.reduce((acc, h) => acc + h.valueUsd, 0);
    const btcEthUsd = cryptoItems
      .filter((h) => ["BTC", "ETH"].includes(h.ticker.toUpperCase()))
      .reduce((acc, h) => acc + h.valueUsd, 0);
    const altcoinUsd = Math.max(0, totalCryptoUsd - btcEthUsd);

    const cryptoShareOfPortfolioPct =
      totalPortfolioUsd > 0 ? (totalCryptoUsd / totalPortfolioUsd) * 100 : 0;
    const btcEthShareOfCryptoPct =
      totalCryptoUsd > 0 ? (btcEthUsd / totalCryptoUsd) * 100 : 0;
    const altcoinShareOfCryptoPct =
      totalCryptoUsd > 0 ? (altcoinUsd / totalCryptoUsd) * 100 : 0;

    return {
      totalCryptoUsd,
      btcEthUsd,
      altcoinUsd,
      cryptoShareOfPortfolioPct,
      btcEthShareOfCryptoPct,
      altcoinShareOfCryptoPct,
    };
  }, [enrichedHoldings, totalPortfolioUsd]);

  // Top holding
  const topHolding = React.useMemo(() => {
    if (enrichedHoldings.length === 0) return null;
    return [...enrichedHoldings].sort((a, b) => b.valueUsd - a.valueUsd)[0];
  }, [enrichedHoldings]);

  // Chart 1: Macro Asset Class Allocation Slices
  const categorySlices: DonutSlice[] = React.useMemo(() => {
    return visibleCategories.map((cat) => {
      const catUsd = enrichedHoldings
        .filter((h) => h.category === cat.id)
        .reduce((acc, h) => acc + h.valueUsd, 0);
      const pct =
        totalPortfolioUsd > 0 ? (catUsd / totalPortfolioUsd) * 100 : 0;
      return {
        label: isEn ? cat.labelEn : cat.label,
        valueUsd: catUsd,
        pct,
        color: cat.color,
      };
    }).sort((a, b) => b.valueUsd - a.valueUsd);
  }, [enrichedHoldings, totalPortfolioUsd, isEn, visibleCategories]);

  // Chart 2: All Holdings Breakdown (Full list + Top 10 + Other grouped for Donut ring)
  const allHoldingsSorted: DonutSlice[] = React.useMemo(() => {
    const sorted = [...enrichedHoldings].sort(
      (a, b) => b.valueUsd - a.valueUsd
    );
    return sorted.map((h, idx) => ({
      label: h.ticker,
      valueUsd: h.valueUsd,
      pct: h.weightPct,
      color: CHART_PALETTE[idx % CHART_PALETTE.length],
    }));
  }, [enrichedHoldings]);

  const allHoldingsDonutSlices: DonutSlice[] = React.useMemo(() => {
    if (allHoldingsSorted.length <= 10) return allHoldingsSorted;
    const top10 = allHoldingsSorted.slice(0, 10);
    const rest = allHoldingsSorted.slice(10);
    const restUsd = rest.reduce((acc, s) => acc + s.valueUsd, 0);
    const restPct = rest.reduce((acc, s) => acc + s.pct, 0);
    return [
      ...top10,
      {
        label: isEn
          ? `Other (${rest.length} Assets)`
          : `Diğer (${rest.length} Varlık)`,
        valueUsd: restUsd,
        pct: restPct,
        color: "#475569",
      },
    ];
  }, [allHoldingsSorted, isEn]);

  // Chart 2: Selected Category or ALL Portfolio Deep-Dive Slices
  const deepDiveSlices: DonutSlice[] = React.useMemo(() => {
    if (deepDiveCategory === "ALL") return allHoldingsSorted;
    const items = enrichedHoldings
      .filter((h) => h.category === deepDiveCategory)
      .sort((a, b) => b.valueUsd - a.valueUsd);
    const catTotalUsd = items.reduce((acc, h) => acc + h.valueUsd, 0);
    return items.map((h, idx) => ({
      label: h.ticker,
      valueUsd: h.valueUsd,
      pct: catTotalUsd > 0 ? (h.valueUsd / catTotalUsd) * 100 : 0,
      color: CHART_PALETTE[idx % CHART_PALETTE.length],
    }));
  }, [enrichedHoldings, deepDiveCategory, allHoldingsSorted]);

  // Filtered and Sorted Table Rows
  const filteredTableRows = React.useMemo(() => {
    return enrichedHoldings
      .filter((h) => {
        if (categoryFilter !== "ALL" && h.category !== categoryFilter) {
          return false;
        }
        if (searchQuery.trim()) {
          const q = searchQuery.trim().toLowerCase();
          return (
            h.ticker.toLowerCase().includes(q) ||
            h.category.toLowerCase().includes(q)
          );
        }
        return true;
      })
      .sort((a, b) => {
        if (sortBy === "weight") {
          return b.valueUsd - a.valueUsd;
        }
        if (sortBy === "pnl") {
          return b.pnlPct - a.pnlPct;
        }
        return a.ticker.localeCompare(b.ticker);
      });
  }, [enrichedHoldings, categoryFilter, searchQuery, sortBy]);

  const normalizedFormTicker = React.useMemo(
    () => normalizeClientTicker(formTicker, formCategory),
    [formTicker, formCategory]
  );

  const matchedExistingHolding = React.useMemo(() => {
    if (editingItem || !normalizedFormTicker) return null;
    return (
      holdings.find(
        (h) => h.ticker.toUpperCase() === normalizedFormTicker
      ) || null
    );
  }, [editingItem, normalizedFormTicker, holdings]);

  const weightedMergePreview = React.useMemo(() => {
    if (!matchedExistingHolding) return null;
    const addQty = Number(String(formQuantity).replace(",", "."));
    const parsedDisplayCost = Number(String(formAvgCost).replace(",", "."));
    if (!Number.isFinite(addQty) || addQty <= 0) return null;
    const addPriceUsd =
      Number.isFinite(parsedDisplayCost) && parsedDisplayCost >= 0
        ? convertDisplayToUsd(parsedDisplayCost, displayCurrency, fx)
        : 0;
    const oldQty = Number(matchedExistingHolding.quantity) || 0;
    const oldAvgUsd = Number(matchedExistingHolding.avgCostUsd) || 0;
    const newQty = oldQty + addQty;
    const newAvgUsd =
      oldAvgUsd > 0
        ? (oldQty * oldAvgUsd + addQty * addPriceUsd) / newQty
        : addPriceUsd;
    return {
      oldQty,
      oldAvgUsd,
      addQty,
      addPriceUsd,
      newQty,
      newAvgUsd,
    };
  }, [matchedExistingHolding, formQuantity, formAvgCost, displayCurrency, fx]);

  // Auto-fill live unit price in Add modal unless user manually edited cost
  React.useEffect(() => {
    if (!isModalOpen || editingItem || isCostManuallyEdited) return;
    if (!normalizedFormTicker) {
      setFormAvgCost("");
      setLiveCostSource(null);
      return;
    }

    const existingLive = prices[normalizedFormTicker];
    if (existingLive && existingLive.priceUsd > 0) {
      setFormAvgCost(
        formatInputUnitPrice(existingLive.priceUsd, displayCurrency, fx)
      );
      setLiveCostSource(existingLive.source || "Live");
      return;
    }

    let cancelled = false;
    const timer = setTimeout(async () => {
      try {
        setIsFetchingLiveCost(true);
        const res = await fetch(
          `/api/portfolio/prices?ticker=${encodeURIComponent(
            normalizedFormTicker
          )}&category=${encodeURIComponent(formCategory)}`,
          { cache: "no-store" }
        );
        if (!res.ok || cancelled) return;
        const data = await res.json();
        const found = data?.prices?.[normalizedFormTicker];
        if (!cancelled && found && found.priceUsd > 0) {
          setFormAvgCost(
            formatInputUnitPrice(
              found.priceUsd,
              displayCurrency,
              data.fx || fx
            )
          );
          setLiveCostSource(found.source || "Live");
        }
      } catch {
        // Ignore transient lookup error
      } finally {
        if (!cancelled) setIsFetchingLiveCost(false);
      }
    }, 450);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [
    isModalOpen,
    editingItem,
    isCostManuallyEdited,
    normalizedFormTicker,
    formCategory,
    prices,
    displayCurrency,
    fx,
  ]);

  const activeHistoryHolding = React.useMemo(() => {
    if (!historyModalHoldingId) return null;
    const enriched = enrichedHoldings.find(
      (h) => h.id === historyModalHoldingId
    );
    if (enriched) return enriched;
    const raw = holdings.find((h) => h.id === historyModalHoldingId);
    if (!raw) return null;
    const priceInfo = prices[raw.ticker.toUpperCase()];
    const unitPriceUsd = priceInfo?.priceUsd || 0;
    const avgCostUsd = Number(raw.avgCostUsd) || 0;
    const valueUsd = raw.quantity * unitPriceUsd;
    const costBasisUsd = raw.quantity * avgCostUsd;
    const isFreeRide =
      avgCostUsd === 0 &&
      raw.quantity > 0 &&
      unitPriceUsd > 0 &&
      (raw.transactions?.length || 0) > 0;
    const hasCostBasis = (avgCostUsd > 0 || isFreeRide) && unitPriceUsd > 0;
    return {
      ...raw,
      avgCostUsd,
      costBasisUsd,
      isFreeRide,
      hasCostBasis,
      pnlUsd: isFreeRide
        ? valueUsd
        : avgCostUsd > 0 && unitPriceUsd > 0
        ? (unitPriceUsd - avgCostUsd) * raw.quantity
        : 0,
      pnlPct: isFreeRide
        ? Infinity
        : avgCostUsd > 0 && unitPriceUsd > 0
        ? ((unitPriceUsd - avgCostUsd) / avgCostUsd) * 100
        : 0,
      unitPriceUsd,
      valueUsd,
      priceInfo,
      weightPct:
        totalPortfolioUsd > 0 ? (valueUsd / totalPortfolioUsd) * 100 : 0,
    };
  }, [
    historyModalHoldingId,
    enrichedHoldings,
    holdings,
    prices,
    totalPortfolioUsd,
  ]);

  const selectedSellHolding = React.useMemo(() => {
    if (!sellHoldingId) return null;
    return holdings.find((h) => h.id === sellHoldingId) || null;
  }, [holdings, sellHoldingId]);

  // Auto-fill live sell price when selected holding changes in Sell modal
  React.useEffect(() => {
    if (!isSellModalOpen || !selectedSellHolding || isSellPriceManuallyEdited) {
      return;
    }
    const live = prices[selectedSellHolding.ticker.toUpperCase()];
    if (live && live.priceUsd > 0) {
      setSellPrice(formatInputUnitPrice(live.priceUsd, displayCurrency, fx));
    }
  }, [
    isSellModalOpen,
    selectedSellHolding,
    isSellPriceManuallyEdited,
    prices,
    displayCurrency,
    fx,
  ]);

  const sellPreview = React.useMemo(() => {
    if (!selectedSellHolding) return null;
    const qty = Number(String(sellQuantity).replace(",", "."));
    const displayPrice = Number(String(sellPrice).replace(",", "."));
    if (!Number.isFinite(qty) || qty <= 0) return null;
    const sellPriceUsd =
      Number.isFinite(displayPrice) && displayPrice >= 0
        ? convertDisplayToUsd(displayPrice, displayCurrency, fx)
        : 0;
    const oldQty = Number(selectedSellHolding.quantity) || 0;
    const oldAvgUsd = Number(selectedSellHolding.avgCostUsd) || 0;
    const exceeds = qty > oldQty + 1e-9;
    const isFullClose = !exceeds && Math.abs(oldQty - qty) <= 1e-9;
    const newQty = Math.max(0, oldQty - qty);
    const oldCostBasis = oldQty * oldAvgUsd;
    const sellProceeds = qty * sellPriceUsd;
    const realizedPnlUsd = (sellPriceUsd - oldAvgUsd) * qty;
    const realizedPnlPct =
      oldAvgUsd > 0 ? ((sellPriceUsd - oldAvgUsd) / oldAvgUsd) * 100 : null;
    const remainingCostBasis = Math.max(0, oldCostBasis - sellProceeds);
    const newAvgUsd =
      !isFullClose && newQty > 0 ? remainingCostBasis / newQty : 0;
    const becomesFreeRide = !isFullClose && newQty > 0 && newAvgUsd === 0;
    return {
      oldQty,
      oldAvgUsd,
      sellQty: qty,
      sellPriceUsd,
      newQty,
      exceeds,
      isFullClose,
      realizedPnlUsd,
      realizedPnlPct,
      newAvgUsd,
      becomesFreeRide,
    };
  }, [selectedSellHolding, sellQuantity, sellPrice, displayCurrency, fx]);

  const openSellModal = (prefillHoldingId?: string) => {
    const defaultId =
      prefillHoldingId ||
      (enrichedHoldings.length > 0
        ? enrichedHoldings[0].id
        : holdings[0]?.id || "");
    setSellHoldingId(defaultId);
    setSellQuantity("");
    setSellPrice("");
    setIsSellPriceManuallyEdited(false);
    setSellDate(toInputDateString());
    setSellNote("");
    setSellAutoSyncCash(true);
    setSellError(null);
    setIsSellModalOpen(true);
  };

  const handleSaveSellForm = async (e: React.FormEvent) => {
    e.preventDefault();
    setSellError(null);

    if (!selectedSellHolding) {
      setSellError(
        isEn
          ? "Please select an asset to sell."
          : "Lütfen satılacak bir varlık seçin."
      );
      return;
    }

    const parsedQty = Number(String(sellQuantity).replace(",", "."));
    const parsedPriceDisplay =
      sellPrice.trim() !== ""
        ? Number(String(sellPrice).replace(",", "."))
        : 0;

    if (!Number.isFinite(parsedQty) || parsedQty <= 0) {
      setSellError(
        isEn
          ? "Please enter a valid sell quantity greater than 0."
          : "Lütfen 0'dan büyük geçerli bir satış adedi girin."
      );
      return;
    }

    if (parsedQty > selectedSellHolding.quantity + 1e-9) {
      setSellError(
        isEn
          ? "You cannot sell more than your current quantity."
          : "Mevcut adetten fazlasını satamazsınız."
      );
      return;
    }

    if (!Number.isFinite(parsedPriceDisplay) || parsedPriceDisplay < 0) {
      setSellError(
        isEn
          ? "Please enter a valid sell price (0 or greater)."
          : "Lütfen 0 veya daha büyük geçerli bir satış fiyatı girin."
      );
      return;
    }

    const unitPriceUsd = convertDisplayToUsd(
      parsedPriceDisplay,
      displayCurrency,
      fx
    );

    const sellCashCurrency: "EUR" | "TRY" =
      selectedSellHolding.category === "BIST" ? "TRY" : "EUR";
    const sellUpperTicker = selectedSellHolding.ticker.toUpperCase();
    const isSellSelfCash =
      sellCashCurrency === "TRY"
        ? sellUpperTicker === "TRY" || sellUpperTicker === "TL"
        : sellUpperTicker === "EUR";
    const shouldSellSyncCash = !isSellSelfCash ? sellAutoSyncCash : false;

    try {
      setIsSubmittingSell(true);
      const res = await fetch("/api/portfolio", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          type: "SELL",
          holdingId: selectedSellHolding.id,
          ticker: selectedSellHolding.ticker,
          category: selectedSellHolding.category,
          quantity: parsedQty,
          unitPriceUsd,
          date: sellDate,
          note: sellNote.trim() || undefined,
          autoSyncCash: shouldSellSyncCash,
          autoSyncEur: sellCashCurrency === "EUR" ? shouldSellSyncCash : false,
          cashCurrency: sellCashCurrency,
          eurUsdRate: fx?.eurUsd,
          usdTryRate: fx?.usdTry,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setSellError(
          data.error ||
            (isEn ? "Failed to record sale." : "Satış işlemi kaydedilemedi.")
        );
        return;
      }

      setIsSellModalOpen(false);
      await fetchPortfolioAndLivePrices(true);
    } catch {
      setSellError(
        isEn
          ? "An error occurred while communicating with the server."
          : "Sunucu ile iletişim kurulurken hata oluştu."
      );
    } finally {
      setIsSubmittingSell(false);
    }
  };

  const openAddModal = (prefill?: {
    ticker?: string;
    category?: PortfolioHolding["category"];
  }) => {
    setEditingItem(null);
    setFormTicker(prefill?.ticker || "");
    setFormCategory(prefill?.category || "CRYPTO");
    setFormQuantity("");
    setFormAvgCost("");
    setFormNote("");
    setBuyAutoSyncCash(true);
    setIsCostManuallyEdited(false);
    setLiveCostSource(null);
    setFormAddedDate(toInputDateString());
    setFormError(null);
    setDuplicateHolding(null);
    setIsModalOpen(true);
  };

  const openEditModal = (item: PortfolioHolding) => {
    setEditingItem(item);
    setFormTicker(item.ticker);
    setFormCategory(item.category);
    setFormQuantity(String(item.quantity));
    setFormAvgCost(
      item.avgCostUsd > 0
        ? formatInputUnitPrice(item.avgCostUsd, displayCurrency, fx)
        : ""
    );
    setFormNote("");
    setIsCostManuallyEdited(true);
    setLiveCostSource(null);
    setFormAddedDate(toInputDateString(item.addedDate));
    setFormError(null);
    setDuplicateHolding(null);
    setIsModalOpen(true);
  };

  const handleDeleteTransaction = async (holdingId: string, txId: string) => {
    try {
      setDeletingTxId(txId);
      setLotModalWarning(null);
      const res = await fetch(
        `/api/portfolio/${holdingId}/transactions/${txId}`,
        { method: "DELETE" }
      );
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setLotModalWarning(
          data.error ||
            (isEn ? "Failed to delete lot." : "Alım lotu silinemedi.")
        );
        return;
      }
      if (data.preservedFallback) {
        setLotModalWarning(
          isEn
            ? "No lots remaining. Existing holding quantity and average cost were preserved."
            : "Kalan alım lotu yok. Mevcut varlık adedi ve ortalama maliyeti korundu."
        );
      }
      if (data.holding) {
        setHoldings((prev) =>
          prev.map((h) => (h.id === holdingId ? data.holding : h))
        );
      }
      setConfirmDeleteTxId(null);
      await fetchPortfolioAndLivePrices(true);
    } catch {
      setLotModalWarning(
        isEn
          ? "Error occurred while deleting lot."
          : "Lot silinirken hata oluştu."
      );
    } finally {
      setDeletingTxId(null);
    }
  };

  const handleSaveInlineQuantity = async (item: PortfolioHolding) => {
    const parsedQty = Number(String(inlineQtyVal).replace(",", "."));
    if (!Number.isFinite(parsedQty) || parsedQty <= 0) {
      setInlineEditId(null);
      return;
    }
    if (parsedQty === item.quantity) {
      setInlineEditId(null);
      return;
    }
    try {
      setIsSavingInline(true);
      const res = await fetch(`/api/portfolio/${item.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ quantity: parsedQty }),
      });
      if (res.ok) {
        setHoldings((prev) =>
          prev.map((h) =>
            h.id === item.id ? { ...h, quantity: parsedQty } : h
          )
        );
        setInlineEditId(null);
        fetchPortfolioAndLivePrices(true);
      }
    } finally {
      setIsSavingInline(false);
    }
  };

  const handleSaveForm = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    setDuplicateHolding(null);

    const parsedQty = Number(String(formQuantity).replace(",", "."));
    const parsedCostDisplay =
      formAvgCost.trim() !== ""
        ? Number(String(formAvgCost).replace(",", "."))
        : 0;
    if (!formTicker.trim()) {
      setFormError(
        isEn
          ? "Please enter the asset symbol (Ticker)."
          : "Lütfen ürün kodunu (Ticker) girin."
      );
      return;
    }
    if (!Number.isFinite(parsedQty) || parsedQty <= 0) {
      setFormError(
        isEn
          ? "Please enter a valid quantity greater than 0."
          : "Lütfen 0'dan büyük geçerli bir adet girin."
      );
      return;
    }
    if (!Number.isFinite(parsedCostDisplay) || parsedCostDisplay < 0) {
      setFormError(
        isEn
          ? "Please enter a valid buy price (0 or greater)."
          : "Lütfen 0 veya daha büyük geçerli bir alım maliyeti girin."
      );
      return;
    }

    const unitPriceUsd = convertDisplayToUsd(
      parsedCostDisplay,
      displayCurrency,
      fx
    );

    try {
      setIsSubmitting(true);
      if (editingItem) {
        const res = await fetch(`/api/portfolio/${editingItem.id}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            ticker: formTicker.trim(),
            category: formCategory,
            quantity: parsedQty,
            avgCostUsd: unitPriceUsd,
            addedDate: formAddedDate,
          }),
        });
        const data = await res.json();
        if (!res.ok) {
          setFormError(
            data.error ||
              (isEn ? "Failed to update record." : "Kayıt güncellenemedi.")
          );
          return;
        }
      } else {
        const effectiveBuyCategory = matchedExistingHolding
          ? matchedExistingHolding.category
          : formCategory;
        const buyCashCurrency: "EUR" | "TRY" =
          effectiveBuyCategory === "BIST" ? "TRY" : "EUR";
        const isBuySelfCash =
          buyCashCurrency === "TRY"
            ? normalizedFormTicker === "TRY" || normalizedFormTicker === "TL"
            : normalizedFormTicker === "EUR";
        const shouldBuySyncCash = !isBuySelfCash ? buyAutoSyncCash : false;

        const res = await fetch("/api/portfolio", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            type: "BUY",
            ticker: formTicker.trim(),
            category: formCategory,
            quantity: parsedQty,
            unitPriceUsd,
            date: formAddedDate,
            note: formNote.trim() || undefined,
            autoSyncCash: shouldBuySyncCash,
            autoSyncEur: buyCashCurrency === "EUR" ? shouldBuySyncCash : false,
            cashCurrency: buyCashCurrency,
            eurUsdRate: fx?.eurUsd,
            usdTryRate: fx?.usdTry,
          }),
        });
        const data = await res.json();
        if (!res.ok) {
          setFormError(
            data.error ||
              (isEn ? "Failed to add record." : "Kayıt eklenemedi.")
          );
          return;
        }
      }

      setIsModalOpen(false);
      await fetchPortfolioAndLivePrices(true);
    } catch {
      setFormError(
        isEn
          ? "An error occurred while communicating with the server."
          : "Sunucu ile iletişim kurulurken hata oluştu."
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDeleteHolding = async (id: string) => {
    try {
      const res = await fetch(`/api/portfolio/${id}`, {
        method: "DELETE",
      });
      if (res.ok) {
        setConfirmDeleteId(null);
        await fetchPortfolioAndLivePrices(true);
      }
    } catch {
      setErrorMsg(
        isEn
          ? "An error occurred while deleting the record."
          : "Kayıt silinirken hata oluştu."
      );
    }
  };

  const totalBtcEquivalent =
    fx && fx.btcUsd > 0 ? totalPortfolioUsd / fx.btcUsd : 0;
  const isPeriodPositive = periodStats.changeUsd >= 0;

  const handleCapturePortfolioScreenshot = React.useCallback(() => {
    const canvas = generatePortfolioScreenshotCanvas({
      visiblePoints: activeChartPoints,
      periodStats,
      categoryFilter,
      chartInterval,
      chartType,
      scaleMode: chartScaleMode,
      displayCurrency,
      fx,
      hideBalances,
      excludeCash,
      categorySlices,
      isEn,
    });
    const dataUrl = canvas.toDataURL("image/png");
    const safeCat = categoryFilter === "ALL" ? "ALL" : categoryFilter;
    const startSlug = (periodStats.startDate || "").slice(0, 10) || "start";
    const endSlug = (periodStats.endDate || "").slice(0, 10) || "end";
    const fileName = `VSFTrade_Portfolio_${safeCat}_${startSlug}_to_${endSlug}.png`;

    setScreenshotDataUrl(dataUrl);
    setScreenshotFileName(fileName);
    setCopiedScreenshot(false);
    setScreenshotModalOpen(true);
  }, [
    activeChartPoints,
    periodStats,
    categoryFilter,
    chartInterval,
    chartType,
    chartScaleMode,
    displayCurrency,
    fx,
    hideBalances,
    excludeCash,
    categorySlices,
    isEn,
  ]);

  const handleCopyScreenshotImage = React.useCallback(async () => {
    if (!screenshotDataUrl) return;
    try {
      const res = await fetch(screenshotDataUrl);
      const blob = await res.blob();
      if (navigator.clipboard && typeof ClipboardItem !== "undefined") {
        await navigator.clipboard.write([
          new ClipboardItem({ "image/png": blob }),
        ]);
        setCopiedScreenshot(true);
        setTimeout(() => setCopiedScreenshot(false), 2500);
      }
    } catch {
      // Fallback: ignore if browser blocks image clipboard
    }
  }, [screenshotDataUrl]);

  const handleDownloadScreenshotAgain = React.useCallback(() => {
    if (!screenshotDataUrl) return;
    const link = document.createElement("a");
    link.href = screenshotDataUrl;
    link.download = screenshotFileName || "VSFTrade_Portfolio_Summary.png";
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  }, [screenshotDataUrl, screenshotFileName]);

  return (
    <div className="space-y-6">
      {/* Top Portfolio Command Header */}
      <div className="flex flex-col gap-4 rounded-2xl border border-zinc-800/90 bg-[#0d1017]/95 p-5 shadow-xl lg:flex-row lg:items-center lg:justify-between">
        <div className="min-w-0 flex-1 space-y-1.5">
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="flex size-9 items-center justify-center rounded-xl border border-emerald-500/40 bg-emerald-500/15 text-emerald-400 shadow-[0_0_18px_rgba(16,185,129,0.2)]">
              <Wallet className="size-5" />
            </div>
            <h2 className="text-lg sm:text-xl font-bold tracking-tight text-zinc-100">
              {isEn
                ? "Portfolio Management — Live Asset & Allocation Terminal"
                : "Portfolio Management — Canlı Varlık & Dağılım Terminali"}
            </h2>
            {fx && (
              <div className="flex flex-wrap items-center gap-2 rounded-full border border-zinc-800 bg-[#121620] px-3 py-0.5 font-mono text-[11px] text-zinc-400">
                <span>
                  EUR/USD:{" "}
                  <strong className="text-zinc-200">
                    {fx.eurUsd.toFixed(4)}
                  </strong>
                </span>
                <span>•</span>
                <span>
                  USD/TRY:{" "}
                  <strong className="text-zinc-200">
                    {fx.usdTry.toFixed(2)}
                  </strong>
                </span>
                <span>•</span>
                <span>
                  BTC:{" "}
                  <strong className="text-emerald-400">
                    $
                    {fx.btcUsd.toLocaleString("en-US", {
                      maximumFractionDigits: 0,
                    })}
                  </strong>
                </span>
              </div>
            )}
          </div>
          <p className="text-xs sm:text-sm text-zinc-400">
            {isEn
              ? "Real-time asset allocation, FX/pair conversions, and historical net worth growth analysis."
              : "Gerçek zamanlı varlık dağılımı, döviz/parite dönüşümleri ve tarihsel servet büyüme analizi."}
          </p>
        </div>

        {/* Currency Switcher & Action Buttons */}
        <div className="flex flex-wrap items-center gap-2.5 lg:shrink-0 lg:flex-nowrap">
          {/* Currency Pill Selector */}
          <div className="inline-flex items-center rounded-xl border border-zinc-800 bg-[#121620] p-1">
            {(["USD", "EUR", "TRY"] as DisplayCurrency[]).map((cur) => (
              <button
                key={cur}
                type="button"
                onClick={() => setDisplayCurrency(cur)}
                className={`rounded-lg px-2.5 py-1 text-xs font-mono font-bold transition-all cursor-pointer ${
                  displayCurrency === cur
                    ? "bg-emerald-500/20 text-emerald-300 border border-emerald-500/40"
                    : "text-zinc-400 hover:text-zinc-200 border border-transparent"
                }`}
              >
                {cur === "USD" ? "$ USD" : cur === "EUR" ? "€ EUR" : "₺ TRY"}
              </button>
            ))}
          </div>

          {/* Hide/Show Balances Button */}
          <button
            type="button"
            onClick={() => setHideBalances((prev) => !prev)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-zinc-700/80 bg-[#141822] px-3 py-2 text-xs font-medium text-zinc-300 hover:bg-[#1a202c] transition-all cursor-pointer"
            title={isEn ? "Hide / Show Balances" : "Bakiyeleri Gizle / Göster"}
          >
            {hideBalances ? (
              <EyeOff className="size-4 text-amber-400" />
            ) : (
              <Eye className="size-4 text-zinc-400" />
            )}
            <span className="hidden sm:inline">
              {hideBalances
                ? isEn
                  ? "Show"
                  : "Göster"
                : isEn
                ? "Hide"
                : "Gizle"}
            </span>
          </button>

          {/* Exclude Cash Toggle (default: off) */}
          <button
            type="button"
            role="switch"
            aria-checked={excludeCash}
            onClick={() => setExcludeCash((prev) => !prev)}
            className={`inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-xl border px-3 py-2 text-xs font-medium transition-all cursor-pointer ${
              excludeCash
                ? "border-amber-500/50 bg-amber-500/15 text-amber-200"
                : "border-zinc-700/80 bg-[#141822] text-zinc-300 hover:bg-[#1a202c]"
            }`}
            title={
              isEn
                ? "Exclude Cash: show portfolio figures without CASH holdings"
                : "Nakit Hariç: portföy bilgilerini CASH varlıkları olmadan göster"
            }
          >
            <Banknote
              className={`size-4 ${
                excludeCash ? "text-amber-400" : "text-zinc-400"
              }`}
            />
            <span>{isEn ? "Exclude Cash" : "Nakit Hariç"}</span>
            <span
              className={`relative inline-flex h-4 w-7 items-center rounded-full transition-colors ${
                excludeCash ? "bg-amber-500/70" : "bg-zinc-700"
              }`}
            >
              <span
                className={`inline-block size-3 rounded-full bg-white transition-transform ${
                  excludeCash ? "translate-x-3.5" : "translate-x-0.5"
                }`}
              />
            </span>
          </button>

          {/* Refresh Live Prices Button */}
          <button
            type="button"
            onClick={() => fetchPortfolioAndLivePrices(true)}
            disabled={isLoadingPrices}
            className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-xl border border-zinc-700/80 bg-[#141822] px-3.5 py-2 text-xs sm:text-sm font-medium text-zinc-200 hover:border-zinc-600 hover:bg-[#1a202c] disabled:opacity-60 transition-all cursor-pointer"
          >
            <RefreshCw
              className={`size-4 text-emerald-400 ${
                isLoadingPrices ? "animate-spin" : ""
              }`}
            />
            <span>{isEn ? "Refresh Prices" : "Fiyatları Yenile"}</span>
          </button>

          {/* Buy & Sell Action Buttons */}
          <button
            type="button"
            onClick={() => openAddModal()}
            className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-xl border border-emerald-500/60 bg-emerald-500/20 px-4 py-2 text-xs sm:text-sm font-semibold text-emerald-200 shadow-[0_0_20px_rgba(16,185,129,0.2)] hover:bg-emerald-500/30 transition-all cursor-pointer"
          >
            <Plus className="size-4 text-emerald-300" />
            <span>{isEn ? "Buy" : "Alım"}</span>
          </button>

          <button
            type="button"
            onClick={() => openSellModal()}
            disabled={holdings.length === 0}
            className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-xl border border-rose-500/60 bg-rose-500/20 px-4 py-2 text-xs sm:text-sm font-semibold text-rose-200 shadow-[0_0_20px_rgba(244,63,94,0.18)] hover:bg-rose-500/30 disabled:opacity-45 transition-all cursor-pointer"
          >
            <Minus className="size-4 text-rose-300" />
            <span>{isEn ? "Sell" : "Satış"}</span>
          </button>
        </div>
      </div>

      {/* Error Banner */}
      {errorMsg && (
        <div className="flex items-center gap-3 rounded-xl border border-rose-500/40 bg-rose-500/10 px-4 py-3 text-sm text-rose-200">
          <AlertTriangle className="size-5 shrink-0 text-rose-400" />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* Top 4 Live Portfolio KPI Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {/* KPI 1: Total Net Worth */}
        <div className="rounded-xl border border-zinc-800/90 border-t-2 border-t-emerald-500/70 bg-gradient-to-br from-[#0e161d] via-[#0d1017] to-[#0d1017] p-4 shadow-md">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-emerald-300/90">
              {isEn ? "Total Portfolio Value" : "Toplam Portföy Değeri"}
            </span>
            <Wallet className="size-4 text-emerald-400" />
          </div>
          <div className="mt-2 font-mono text-2xl font-bold text-zinc-100">
            {formatCurrencyValue(
              totalPortfolioUsd,
              displayCurrency,
              fx,
              hideBalances,
              isEn
            )}
          </div>
          <div className="mt-2.5 flex flex-wrap items-center gap-2 font-mono text-[11px] text-zinc-400">
            <span>
              {formatCurrencyValue(
                totalPortfolioUsd,
                "USD",
                fx,
                hideBalances,
                isEn
              )}
            </span>
            <span>•</span>
            <span>
              {formatCurrencyValue(
                totalPortfolioUsd,
                "EUR",
                fx,
                hideBalances,
                isEn
              )}
            </span>
            <span>•</span>
            <span className="text-amber-300">
              {hideBalances ? "•••• BTC" : `₿ ${totalBtcEquivalent.toFixed(4)}`}
            </span>
          </div>
        </div>

        {/* KPI 2: Cash / Fiat Share */}
        <div className="rounded-xl border border-zinc-800/90 border-t-2 border-t-blue-500/70 bg-[#0d1017]/90 p-4 shadow-md">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
              {isEn ? "Cash & Forex Share (Cash)" : "Nakit & Döviz Oranı (Cash)"}
            </span>
            <Banknote className="size-4 text-blue-400" />
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="font-mono text-2xl font-bold text-blue-400">
              %{cashMetrics.pct.toFixed(1)}
            </span>
            <span className="font-mono text-xs text-zinc-400">
              (
              {formatCurrencyValue(
                cashMetrics.cashUsd,
                displayCurrency,
                fx,
                hideBalances,
                isEn
              )}
              )
            </span>
          </div>
          <div className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-zinc-800">
            <div
              className="h-full bg-blue-500 transition-all duration-500"
              style={{
                width: `${Math.min(100, Math.max(0, cashMetrics.pct))}%`,
              }}
            />
          </div>
        </div>

        {/* KPI 3: Crypto Weight & BTC/ETH vs Altcoins */}
        <div className="rounded-xl border border-zinc-800/90 border-t-2 border-t-teal-500/70 bg-[#0d1017]/90 p-4 shadow-md">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
              {isEn ? "Crypto Weight (Crypto)" : "Kripto Ağırlığı (Crypto)"}
            </span>
            <Coins className="size-4 text-emerald-400" />
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="font-mono text-2xl font-bold text-emerald-400">
              %{cryptoMetrics.cryptoShareOfPortfolioPct.toFixed(1)}
            </span>
            <span className="font-mono text-xs text-zinc-400">
              (
              {formatCurrencyValue(
                cryptoMetrics.totalCryptoUsd,
                displayCurrency,
                fx,
                hideBalances,
                isEn
              )}
              )
            </span>
          </div>
          <div className="mt-2 flex items-center justify-between text-[11px] font-mono text-zinc-400">
            <span>
              BTC/ETH:{" "}
              <strong className="text-emerald-300">
                %{cryptoMetrics.btcEthShareOfCryptoPct.toFixed(0)}
              </strong>
            </span>
            <span>
              Altcoin:{" "}
              <strong className="text-amber-300">
                %{cryptoMetrics.altcoinShareOfCryptoPct.toFixed(0)}
              </strong>
            </span>
          </div>
          <div className="mt-1.5 flex h-1.5 w-full overflow-hidden rounded-full bg-zinc-800">
            <div
              className="h-full bg-emerald-500 transition-all duration-500"
              style={{
                width: `${Math.min(
                  100,
                  Math.max(0, cryptoMetrics.btcEthShareOfCryptoPct)
                )}%`,
              }}
            />
            <div
              className="h-full bg-amber-500/90 transition-all duration-500"
              style={{
                width: `${Math.min(
                  100,
                  Math.max(0, cryptoMetrics.altcoinShareOfCryptoPct)
                )}%`,
              }}
            />
          </div>
        </div>

        {/* KPI 4: Top Position */}
        <div className="rounded-xl border border-zinc-800/90 border-t-2 border-t-amber-500/70 bg-[#0d1017]/90 p-4 shadow-md">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
              {isEn ? "Largest Position" : "En Büyük Pozisyon"}
            </span>
            <TrendingUp className="size-4 text-amber-400" />
          </div>
          {topHolding && totalPortfolioUsd > 0 ? (
            <>
              <div className="mt-2 flex items-baseline gap-2">
                <span className="font-mono text-2xl font-bold text-zinc-100">
                  {topHolding.ticker}
                </span>
                <span className="rounded-md border border-emerald-500/35 bg-emerald-500/12 px-2 py-0.5 font-mono text-xs font-bold text-emerald-300">
                  %{topHolding.weightPct.toFixed(1)}
                </span>
              </div>
              <div className="mt-2.5 font-mono text-xs text-zinc-400">
                {isEn ? "Value:" : "Değer:"}{" "}
                <strong className="text-zinc-200">
                  {formatCurrencyValue(
                    topHolding.valueUsd,
                    displayCurrency,
                    fx,
                    hideBalances,
                    isEn
                  )}
                </strong>{" "}
                ({topHolding.category})
              </div>
            </>
          ) : (
            <div className="mt-3 text-xs text-zinc-500">
              {isEn
                ? "No assets in portfolio yet."
                : "Portföyde henüz varlık bulunmuyor."}
            </div>
          )}
        </div>
      </div>

      {/* HERO HISTORICAL NET WORTH GROWTH CHART (Full-Width between KPIs and Donut Charts) */}
      <div className="rounded-2xl border border-zinc-800/90 bg-[#0d1017]/95 p-5 shadow-xl">
        <div className="mb-4 border-b border-zinc-800/80 pb-4">
          {/* Tier 1: Title + Stats + High/Low Badges on Left, Fullscreen Button Pinned to Top-Right */}
          <div className="flex items-start justify-between gap-4">
            <div className="min-w-0 flex-1 space-y-2">
              <div className="flex flex-wrap items-center gap-2">
                <Activity className="size-4 text-emerald-400 shrink-0" />
                <h3 className="text-sm sm:text-base font-bold text-zinc-100">
                  {isEn
                    ? "📈 Portfolio Value Change & Growth Chart (Inception to Date)"
                    : "📈 Portföy Değer Değişimi & Büyüme Grafiği (Başlangıçtan Günümüze)"}
                </h3>
                {categoryFilter !== "ALL" && (
                  <span
                    className={`inline-flex items-center rounded-full border px-2.5 py-0.5 font-mono text-[11px] font-bold ${
                      getCategoryMeta(categoryFilter).badgeClass
                    }`}
                  >
                    {categoryFilter}
                  </span>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
                {!hideBalances && (
                  <span
                    className={`font-mono text-xl sm:text-2xl font-bold ${
                      isPeriodPositive ? "text-emerald-400" : "text-rose-400"
                    }`}
                  >
                    {isPeriodPositive ? "+" : ""}
                    {formatCurrencyValue(
                      periodStats.changeUsd,
                      displayCurrency,
                      fx,
                      false,
                      isEn
                    )}
                  </span>
                )}

                <span
                  className={`inline-flex items-center gap-1 rounded-full border font-mono font-bold ${
                    hideBalances
                      ? "px-3 py-1 text-base sm:text-lg"
                      : "px-2.5 py-0.5 text-xs"
                  } ${
                    isPeriodPositive
                      ? "border-emerald-500/40 bg-emerald-500/15 text-emerald-300"
                      : "border-rose-500/40 bg-rose-500/15 text-rose-300"
                  }`}
                >
                  {isPeriodPositive ? (
                    <TrendingUp className={hideBalances ? "size-4" : "size-3.5"} />
                  ) : (
                    <TrendingDown className={hideBalances ? "size-4" : "size-3.5"} />
                  )}
                  <span>
                    {isPeriodPositive ? "+" : ""}
                    {periodStats.changePct.toFixed(2)}%
                  </span>
                </span>

                {hideBalances ? (
                  <span className="font-mono text-xs text-zinc-400">
                    {formatShortTrDate(periodStats.startDate, isEn)} →{" "}
                    {formatShortTrDate(periodStats.endDate, isEn)} (
                    <strong className="text-zinc-200">
                      {periodStats.barCount} {isEn ? "bars" : "bar"}
                    </strong>
                    )
                  </span>
                ) : (
                  <span className="font-mono text-xs text-zinc-400">
                    {isEn ? "Start" : "Başlangıç"} (
                    {formatShortTrDate(periodStats.startDate, isEn)}):{" "}
                    <strong className="text-zinc-200">
                      {formatCurrencyValue(
                        periodStats.startVal,
                        displayCurrency,
                        fx,
                        false,
                        isEn
                      )}
                    </strong>{" "}
                    → {isEn ? "Current:" : "Güncel:"}{" "}
                    <strong className="text-zinc-100">
                      {formatCurrencyValue(
                        periodStats.endVal,
                        displayCurrency,
                        fx,
                        false,
                        isEn
                      )}
                    </strong>
                  </span>
                )}

                {activeChartPoints.length > 0 && (
                  <div className="flex flex-wrap items-center gap-2 font-mono text-[11px]">
                    <span className="rounded-lg border border-emerald-500/25 bg-emerald-500/10 px-2.5 py-0.5 text-emerald-300">
                      {isEn ? "High:" : "Zirve (High):"}{" "}
                      <strong>
                        {hideBalances
                          ? `${periodStats.highPct >= 0 ? "+" : ""}${periodStats.highPct.toFixed(2)}%`
                          : formatCurrencyValue(
                              periodStats.highVal,
                              displayCurrency,
                              fx,
                              false,
                              isEn
                            )}
                      </strong>{" "}
                      <span className="text-emerald-400/75">
                        ({formatShortTrDate(periodStats.highDate, isEn)})
                      </span>
                    </span>
                    <span className="rounded-lg border border-rose-500/25 bg-rose-500/10 px-2.5 py-0.5 text-rose-300">
                      {isEn ? "Low:" : "Dip (Low):"}{" "}
                      <strong>
                        {hideBalances
                          ? `${periodStats.lowPct >= 0 ? "+" : ""}${periodStats.lowPct.toFixed(2)}%`
                          : formatCurrencyValue(
                              periodStats.lowVal,
                              displayCurrency,
                              fx,
                              false,
                              isEn
                            )}
                      </strong>{" "}
                      <span className="text-rose-400/75">
                        ({formatShortTrDate(periodStats.lowDate, isEn)})
                      </span>
                    </span>
                  </div>
                )}
              </div>
            </div>

            {/* Pinned Top-Right Screenshot (Camera) + Fullscreen (Maximize2) Buttons */}
            <div className="flex shrink-0 items-center gap-2 self-start">
              <button
                type="button"
                data-testid="portfolio-screenshot-btn"
                onClick={handleCapturePortfolioScreenshot}
                disabled={isLoadingHistory || activeChartPoints.length === 0}
                title={
                  isEn
                    ? "Take Portrait Screenshot & Chart Summary"
                    : "Dikey Ekran Görüntüsü & Grafik Özeti Al"
                }
                aria-label={
                  isEn
                    ? "Take Portrait Screenshot & Chart Summary"
                    : "Dikey Ekran Görüntüsü & Grafik Özeti Al"
                }
                className="inline-flex size-9 shrink-0 items-center justify-center rounded-xl border border-zinc-700/80 bg-[#141822] text-zinc-300 hover:border-emerald-500/50 hover:bg-emerald-500/15 hover:text-emerald-300 disabled:opacity-40 transition-all cursor-pointer"
              >
                <Camera className="size-4" />
              </button>
              <button
                type="button"
                onClick={() => setExpandedChartModal("history")}
                title={
                  isEn
                    ? "Expand to Fullscreen Popup"
                    : "Büyük Popup Olarak Aç"
                }
                aria-label={
                  isEn
                    ? "Expand to Fullscreen Popup"
                    : "Büyük Popup Olarak Aç"
                }
                className="inline-flex size-9 shrink-0 items-center justify-center rounded-xl border border-zinc-700/80 bg-[#141822] text-zinc-300 hover:border-emerald-500/50 hover:bg-emerald-500/15 hover:text-emerald-300 transition-all cursor-pointer"
              >
                <Maximize2 className="size-4" />
              </button>
            </div>
          </div>

          {/* Tier 2: TradingView Control Toolbar Row (Categories on Left, Interval + Range + Log/Reg on Right) */}
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2.5 border-t border-zinc-800/60 pt-3">
            {/* 5 Category Selector Pills (Bi-Directionally Synced with Table categoryFilter) */}
            <div className="inline-flex flex-wrap items-center gap-0.5 rounded-xl border border-zinc-800 bg-[#121620] p-1">
              {(
                [
                  { id: "ALL", label: isEn ? "ALL" : "TÜMÜ" },
                  { id: "CRYPTO", label: "CRYPTO" },
                  { id: "STOCKS", label: "STOCKS" },
                  { id: "BIST", label: "BIST" },
                  { id: "COMMODITIES", label: "COMMODITIES" },
                ] as const
              ).map((catOpt) => (
                <button
                  key={catOpt.id}
                  type="button"
                  onClick={() => setCategoryFilter(catOpt.id)}
                  className={`rounded-lg px-2.5 py-1 text-xs font-mono font-semibold transition-all cursor-pointer ${
                    categoryFilter === catOpt.id
                      ? "bg-emerald-500/20 text-emerald-300 border border-emerald-500/40"
                      : "text-zinc-400 hover:text-zinc-200 border border-transparent"
                  }`}
                >
                  {catOpt.label}
                </button>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {/* TradingView Chart Type Selector Pills (Line | Candles, Default Line) */}
              <div
                className="inline-flex items-center rounded-xl border border-zinc-800 bg-[#121620] p-1"
                title={
                  isEn
                    ? "Chart Style: Line or Candlesticks"
                    : "Grafik Görünümü: Çizgi veya Mum"
                }
              >
                <button
                  type="button"
                  onClick={() => setChartType("line")}
                  className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition-all cursor-pointer ${
                    chartType === "line"
                      ? "bg-emerald-500/20 text-emerald-300 border border-emerald-500/40"
                      : "text-zinc-400 hover:text-zinc-200 border border-transparent"
                  }`}
                >
                  📈 {isEn ? "Line" : "Çizgi"}
                </button>
                <button
                  type="button"
                  onClick={() => setChartType("candles")}
                  className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition-all cursor-pointer ${
                    chartType === "candles"
                      ? "bg-emerald-500/20 text-emerald-300 border border-emerald-500/40"
                      : "text-zinc-400 hover:text-zinc-200 border border-transparent"
                  }`}
                >
                  🕯️ {isEn ? "Candles" : "Mum"}
                </button>
              </div>

              {/* TradingView Timeframe / Interval Selector Pills (1H | 4H | D | W | M) */}
              <div
                className="inline-flex items-center rounded-xl border border-zinc-800 bg-[#121620] p-1"
                title={
                  isEn
                    ? "TradingView Candle / Bar Interval"
                    : "TradingView Zaman Dilimi (Periyot)"
                }
              >
                {CHART_INTERVAL_OPTIONS.map((tf) => (
                  <button
                    key={tf.id}
                    type="button"
                    onClick={() => setChartInterval(tf.id)}
                    title={isEn ? tf.titleEn : tf.titleTr}
                    className={`rounded-lg px-2.5 py-1 font-mono text-xs font-bold transition-all cursor-pointer ${
                      chartInterval === tf.id
                        ? "bg-emerald-500/20 text-emerald-300 border border-emerald-500/40"
                        : "text-zinc-400 hover:text-zinc-200 border border-transparent"
                    }`}
                  >
                    {tf.label}
                  </button>
                ))}
              </div>

              {/* Time Range Pills (1M | 3M | 6M | 1Y | ALL) */}
              <div className="inline-flex items-center rounded-xl border border-zinc-800 bg-[#121620] p-1">
                {(
                  [
                    { id: "1M", label: isEn ? "1M" : "1A" },
                    { id: "3M", label: isEn ? "3M" : "3A" },
                    { id: "6M", label: isEn ? "6M" : "6A" },
                    { id: "1Y", label: "1Y" },
                    {
                      id: "ALL",
                      label: isEn ? "All" : "Tümü",
                    },
                  ] as Array<{ id: HistoryRange; label: string }>
                ).map((r) => (
                  <button
                    key={r.id}
                    type="button"
                    onClick={() => setHistoryRange(r.id)}
                    className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition-all cursor-pointer ${
                      historyRange === r.id
                        ? "bg-emerald-500/20 text-emerald-300 border border-emerald-500/40"
                        : "text-zinc-400 hover:text-zinc-200 border border-transparent"
                    }`}
                  >
                    {r.label}
                  </button>
                ))}
              </div>

              {/* Scale Mode Selector Pills (Log | Reg, Default Log) */}
              <div
                className="inline-flex items-center rounded-xl border border-zinc-800 bg-[#121620] p-1 font-mono"
                title={
                  isEn
                    ? "Value Scale: Logarithmic (Log) or Regular (Reg)"
                    : "Değer Ölçeği: Logaritmik (Log) veya Normal (Reg)"
                }
              >
                <button
                  type="button"
                  onClick={() => setChartScaleMode("log")}
                  className={`rounded-lg px-2.5 py-1 text-xs font-bold transition-all cursor-pointer ${
                    chartScaleMode === "log"
                      ? "bg-emerald-500/20 text-emerald-300 border border-emerald-500/40"
                      : "text-zinc-400 hover:text-zinc-200 border border-transparent"
                  }`}
                >
                  Log
                </button>
                <button
                  type="button"
                  onClick={() => setChartScaleMode("linear")}
                  className={`rounded-lg px-2.5 py-1 text-xs font-bold transition-all cursor-pointer ${
                    chartScaleMode === "linear"
                      ? "bg-emerald-500/20 text-emerald-300 border border-emerald-500/40"
                      : "text-zinc-400 hover:text-zinc-200 border border-transparent"
                  }`}
                >
                  Reg
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* Chart Body */}
        {isLoadingHistory ? (
          <div className="flex h-64 items-center justify-center">
            <div className="flex items-center gap-2.5 text-xs sm:text-sm text-zinc-400">
              <Loader2 className="size-5 animate-spin text-emerald-400" />
              <span>
                {isEn
                  ? "Calculating historical portfolio series from first added asset to date..."
                  : "İlk eklenen varlıktan günümüze tarihsel portföy serisi hesaplanıyor..."}
              </span>
            </div>
          </div>
        ) : (
          <PortfolioHistoryAreaChart
            points={visibleHistoryPoints}
            fullData={fullCategoryHistoryPoints}
            displayCurrency={displayCurrency}
            fx={fx}
            hideBalances={hideBalances}
            isEn={isEn}
            scaleMode={chartScaleMode}
            chartType={chartType}
            enableWheelZoom={false}
            onVisibleRangeChange={setChartVisiblePoints}
          />
        )}
      </div>

      {/* 2 Visual Allocation & Breakdown Charts */}
      <div className="grid grid-cols-1 gap-5 xl:grid-cols-2">
        {/* CHART 1: Macro Asset Class Allocation */}
        <div className="flex flex-col rounded-2xl border border-zinc-800/90 bg-[#0d1017]/95 p-5 shadow-lg">
          <div className="mb-4 flex items-center justify-between border-b border-zinc-800/80 pb-3">
            <div className="flex items-center gap-2.5">
              <PieChart className="size-4 text-emerald-400" />
              <div>
                <h3 className="text-sm font-bold text-zinc-100">
                  {isEn
                    ? "1. Macro Asset Class Allocation"
                    : "1. Ana Varlık Sınıfı Dağılımı"}
                </h3>
                <p className="text-[11px] text-zinc-400">
                  {isEn
                    ? "Crypto vs Cash (EUR/USD/TRY) vs Equities vs Commodities"
                    : "Kripto vs Nakit (EUR/USD/TRY) vs Borsa vs Emtia"}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setExpandedChartModal("macro")}
              title={
                isEn
                  ? "Expand to Fullscreen Popup"
                  : "Büyük Popup Olarak Aç"
              }
              aria-label={
                isEn
                  ? "Expand to Fullscreen Popup"
                  : "Büyük Popup Olarak Aç"
              }
              className="inline-flex size-8 items-center justify-center rounded-xl border border-zinc-700/80 bg-[#141822] text-zinc-300 hover:border-emerald-500/50 hover:bg-emerald-500/15 hover:text-emerald-300 transition-all cursor-pointer shrink-0"
            >
              <Maximize2 className="size-3.5" />
            </button>
          </div>

          <div className="flex flex-col items-center gap-5 sm:flex-row">
            <SvgDonutChart
              slices={categorySlices}
              centerTopLabel={isEn ? "Asset Class" : "Varlık Sınıfı"}
              centerBottomLabel={`${
                categorySlices.filter((s) => s.valueUsd > 0).length
              } ${isEn ? "Categories" : "Kategori"}`}
              activeLabel={hoveredChart1Label}
              onHoverLabel={setHoveredChart1Label}
              displayCurrency={displayCurrency}
              fx={fx}
              hideBalances={hideBalances}
              isEn={isEn}
            />

            <div className="w-full flex-1 space-y-2">
              {categorySlices.map((s) => {
                const isHovered = hoveredChart1Label === s.label;
                return (
                  <div
                    key={s.label}
                    onMouseEnter={() => setHoveredChart1Label(s.label)}
                    onMouseLeave={() => setHoveredChart1Label(null)}
                    className={`space-y-1 rounded-lg px-2 py-1 transition-colors cursor-pointer ${
                      isHovered ? "bg-zinc-800/60" : "hover:bg-zinc-800/30"
                    }`}
                  >
                    <div className="flex items-center justify-between text-xs">
                      <div className="flex items-center gap-2">
                        <span
                          className="size-2.5 rounded-full shrink-0"
                          style={{ backgroundColor: s.color }}
                        />
                        <span className="font-medium text-zinc-200 truncate max-w-[130px]">
                          {s.label}
                        </span>
                      </div>
                      <div className="flex items-center gap-2 font-mono">
                        <span className="text-zinc-400 text-[11px]">
                          {formatCurrencyValue(
                            s.valueUsd,
                            displayCurrency,
                            fx,
                            hideBalances,
                            isEn
                          )}
                        </span>
                        <span className="w-12 text-right font-bold text-zinc-100">
                          %{s.pct.toFixed(1)}
                        </span>
                      </div>
                    </div>
                    <div className="h-1.5 w-full overflow-hidden rounded-full bg-zinc-800/90">
                      <div
                        className="h-full rounded-full transition-all duration-500"
                        style={{
                          width: `${Math.min(100, Math.max(0, s.pct))}%`,
                          backgroundColor: s.color,
                        }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        {/* CHART 2 (Unified): Asset & Intra-Category Weight Analysis (%) (ALL / Crypto / Cash / Stocks / BIST / Commodities) */}
        <div className="flex flex-col rounded-2xl border border-zinc-800/90 bg-[#0d1017]/95 p-5 shadow-lg">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2 border-b border-zinc-800/80 pb-3">
            <div className="flex items-center gap-2.5">
              <Layers className="size-4 text-amber-400" />
              <div>
                <h3 className="text-sm font-bold text-zinc-100">
                  {isEn
                    ? "2. Asset & Intra-Category Weight Analysis (%)"
                    : "2. Ürün & Kategori İçi Ağırlık Analizi (%)"}
                </h3>
                <p className="text-[11px] text-zinc-400">
                  {deepDiveCategory === "ALL"
                    ? isEn
                      ? "Top 10 + Other donut ring & full holdings list"
                      : "İlk 10 + Diğer halka görünümü & tüm ürün listesi"
                    : isEn
                    ? "% distribution within the selected bucket"
                    : "Seçili sepetin kendi içindeki % dağılımı"}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <select
                value={deepDiveCategory}
                onChange={(e) => {
                  setDeepDiveCategory(
                    e.target.value as "ALL" | PortfolioHolding["category"]
                  );
                  setHoveredChart3Label(null);
                }}
                className="rounded-lg border border-zinc-700/80 bg-[#141822] px-2.5 py-1 text-xs font-semibold text-zinc-200 focus:border-emerald-500 focus:outline-none"
              >
                <option value="ALL">
                  {isEn ? "ALL Portfolio" : "TÜMÜ (Tüm Portföy)"}
                </option>
                {visibleCategories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.shortLabel} {isEn ? "Bucket" : "Sepeti"}
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={() => setExpandedChartModal("intra-category")}
                title={
                  isEn
                    ? "Expand to Fullscreen Popup"
                    : "Büyük Popup Olarak Aç"
                }
                aria-label={
                  isEn
                    ? "Expand to Fullscreen Popup"
                    : "Büyük Popup Olarak Aç"
                }
                className="inline-flex size-8 items-center justify-center rounded-xl border border-zinc-700/80 bg-[#141822] text-zinc-300 hover:border-emerald-500/50 hover:bg-emerald-500/15 hover:text-emerald-300 transition-all cursor-pointer"
              >
                <Maximize2 className="size-3.5" />
              </button>
            </div>
          </div>

          <div className="flex flex-col items-center gap-5 sm:flex-row">
            <SvgDonutChart
              slices={
                deepDiveCategory === "ALL"
                  ? allHoldingsDonutSlices
                  : deepDiveSlices
              }
              centerTopLabel={
                deepDiveCategory === "ALL"
                  ? isEn
                    ? "Largest"
                    : "En Yüksek"
                  : isEn
                  ? `Within ${deepDiveCategory}`
                  : `${deepDiveCategory} İçi`
              }
              centerBottomLabel={
                deepDiveCategory === "ALL"
                  ? topHolding
                    ? `${topHolding.ticker} %${topHolding.weightPct.toFixed(1)}`
                    : "—"
                  : `${deepDiveSlices.length} ${isEn ? "Assets" : "Varlık"}`
              }
              activeLabel={hoveredChart3Label}
              onHoverLabel={setHoveredChart3Label}
              displayCurrency={displayCurrency}
              fx={fx}
              hideBalances={hideBalances}
              isEn={isEn}
            />

            <div className="max-h-48 w-full flex-1 space-y-1.5 overflow-y-auto pr-1">
              {deepDiveSlices.length === 0 ? (
                <p className="text-xs text-zinc-500 italic">
                  {deepDiveCategory === "ALL"
                    ? isEn
                      ? "No assets added yet."
                      : "Henüz ürün eklenmedi."
                    : isEn
                    ? `No assets in ${deepDiveCategory} category yet.`
                    : `${deepDiveCategory} kategorisinde henüz varlık bulunmuyor.`}
                </p>
              ) : (
                deepDiveSlices.map((s, idx) => {
                  const isHovered = hoveredChart3Label === s.label;
                  return (
                    <div
                      key={s.label}
                      onMouseEnter={() => setHoveredChart3Label(s.label)}
                      onMouseLeave={() => setHoveredChart3Label(null)}
                      className={`space-y-1 rounded-lg px-2 py-1 transition-colors cursor-pointer ${
                        isHovered ? "bg-zinc-800/60" : "hover:bg-zinc-800/30"
                      }`}
                    >
                      <div className="flex items-center justify-between text-xs">
                        <div className="flex items-center gap-1.5">
                          <span className="w-5 font-mono text-[10px] text-zinc-500">
                            #{idx + 1}
                          </span>
                          <span
                            className="size-2.5 rounded-full shrink-0"
                            style={{ backgroundColor: s.color }}
                          />
                          <span className="font-mono font-bold text-zinc-100">
                            {s.label}
                          </span>
                        </div>
                        <div className="flex items-center gap-2 font-mono">
                          <span className="text-[11px] text-zinc-400">
                            {formatCurrencyValue(
                              s.valueUsd,
                              displayCurrency,
                              fx,
                              hideBalances,
                              isEn
                            )}
                          </span>
                          <span className="w-12 text-right font-bold text-amber-300">
                            %{s.pct.toFixed(1)}
                          </span>
                        </div>
                      </div>
                      <div className="h-1.5 w-full overflow-hidden rounded-full bg-zinc-800/90">
                        <div
                          className="h-full rounded-full transition-all duration-500"
                          style={{
                            width: `${Math.min(100, Math.max(0, s.pct))}%`,
                            backgroundColor: s.color,
                          }}
                        />
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Portfolio Holdings Database Table Section */}
      <div className="rounded-2xl border border-zinc-800/90 bg-[#0d1017]/95 shadow-xl overflow-hidden">
        {/* Table Filter & Search Toolbar */}
        <div className="flex flex-col gap-3 border-b border-zinc-800/80 p-4 sm:flex-row sm:items-center sm:justify-between">
          {/* Category Filter Pills with Asset Count & Portfolio Share % */}
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => setCategoryFilter("ALL")}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-all cursor-pointer border ${
                categoryFilter === "ALL"
                  ? "border-emerald-500/50 bg-emerald-500/15 text-emerald-300"
                  : "border-zinc-800 bg-[#121620] text-zinc-400 hover:text-zinc-200"
              }`}
            >
              {isEn ? "ALL" : "TÜMÜ"} ({enrichedHoldings.length} • %100)
            </button>
            {visibleCategories.map((cat) => {
              const items = enrichedHoldings.filter(
                (h) => h.category === cat.id
              );
              const count = items.length;
              const catUsd = items.reduce((acc, i) => acc + i.valueUsd, 0);
              const catPct =
                totalPortfolioUsd > 0 ? (catUsd / totalPortfolioUsd) * 100 : 0;
              return (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setCategoryFilter(cat.id)}
                  className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-all cursor-pointer border ${
                    categoryFilter === cat.id
                      ? "border-emerald-500/50 bg-emerald-500/15 text-emerald-300"
                      : "border-zinc-800 bg-[#121620] text-zinc-400 hover:text-zinc-200"
                  }`}
                >
                  {cat.shortLabel} ({count}
                  {count > 0 ? ` • %${catPct.toFixed(1)}` : ""})
                </button>
              );
            })}
          </div>

          {/* Search & Sort Controls */}
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 size-3.5 -translate-y-1/2 text-zinc-500" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={
                  isEn
                    ? "Search ticker or category..."
                    : "Ticker veya kategori ara..."
                }
                className="h-9 w-48 sm:w-56 rounded-xl border border-zinc-800 bg-[#121620] pl-8 pr-3 text-xs text-zinc-100 placeholder:text-zinc-500 focus:border-emerald-500/60 focus:outline-none"
              />
            </div>

            <button
              type="button"
              onClick={() =>
                setSortBy((prev) =>
                  prev === "weight"
                    ? "pnl"
                    : prev === "pnl"
                    ? "ticker"
                    : "weight"
                )
              }
              className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-zinc-800 bg-[#121620] px-3 text-xs font-medium text-zinc-300 hover:border-zinc-700 cursor-pointer"
            >
              <ArrowUpDown className="size-3.5 text-emerald-400" />
              <span>
                {isEn ? "Sort:" : "Sırala:"}{" "}
                {sortBy === "weight"
                  ? isEn
                    ? "Weight (%)"
                    : "Ağırlık (%)"
                  : sortBy === "pnl"
                  ? isEn
                    ? "P&L (%)"
                    : "Kâr / Zarar (%)"
                  : "Ticker (A-Z)"}
              </span>
            </button>
          </div>
        </div>

        {/* Table Content */}
        {isLoadingHoldings ? (
          <div className="flex h-52 items-center justify-center">
            <div className="flex items-center gap-2.5 text-sm text-zinc-400">
              <Loader2 className="size-5 animate-spin text-emerald-400" />
              <span>
                {isEn
                  ? "Loading portfolio table..."
                  : "Portföy tablosu yükleniyor..."}
              </span>
            </div>
          </div>
        ) : filteredTableRows.length === 0 ? (
          <div className="flex flex-col items-center justify-center gap-3 py-14 text-center">
            <Wallet className="size-10 text-zinc-600" />
            <div className="space-y-1">
              <h4 className="text-sm font-semibold text-zinc-200">
                {isEn ? "No Holdings Found" : "Kayıtlı Varlık Bulunamadı"}
              </h4>
              <p className="text-xs text-zinc-500 max-w-md">
                {isEn ? (
                  <>
                    Use the <strong>&ldquo;+ Add New Asset&rdquo;</strong> button
                    at the top right to add crypto (`BTC`, `ETH`, `ZRO`), cash
                    forex (`EURC`, `USDC`, `TRY`), BIST/US equities, or
                    commodities to your portfolio.
                  </>
                ) : (
                  <>
                    Portföyünüze kripto (`BTC`, `ETH`, `ZRO`), nakit döviz (`EURC`,
                    `USDC`, `TRY`), BIST/ABD hissesi veya emtia eklemek için sağ
                    üstteki <strong>&ldquo;+ Yeni Varlık Ekle&rdquo;</strong>{" "}
                    butonunu kullanın.
                  </>
                )}
              </p>
            </div>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-zinc-800/80 bg-[#0a0c12] text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
                  <th className="py-3.5 pl-5 pr-3">
                    {isEn ? "Asset (Ticker)" : "Ürün (Ticker)"}
                  </th>
                  <th className="px-3 py-3.5">
                    {isEn ? "Category" : "Kategori"}
                  </th>
                  <th className="px-3 py-3.5 text-right">
                    {isEn ? "Quantity (Quick Edit)" : "Adet (Hızlı Düzenle)"}
                  </th>
                  <th className="px-3 py-3.5 text-right">
                    {isEn
                      ? `Avg Cost (${displayCurrency})`
                      : `Ort. Maliyet (${displayCurrency})`}
                  </th>
                  <th className="px-3 py-3.5 text-right">
                    {isEn
                      ? `Live Unit Price (${displayCurrency})`
                      : `Canlı Birim Fiyat (${displayCurrency})`}
                  </th>
                  <th className="px-3 py-3.5 text-right">
                    {isEn
                      ? `Live Total Value (${displayCurrency})`
                      : `Güncel Toplam Değer (${displayCurrency})`}
                  </th>
                  <th
                    onClick={() => setSortBy("pnl")}
                    className={`px-3 py-3.5 text-right cursor-pointer select-none transition-colors hover:text-emerald-300 ${
                      sortBy === "pnl" ? "text-emerald-400" : ""
                    }`}
                    title={
                      isEn ? "Click to sort by P&L (%)" : "Kâr/Zarar (%) sıralamak için tıklayın"
                    }
                  >
                    <span className="inline-flex items-center justify-end gap-1">
                      <span>
                        {isEn
                          ? `P&L (${displayCurrency})`
                          : `Kâr / Zarar (${displayCurrency})`}
                      </span>
                      <ArrowUpDown className="size-3 opacity-70" />
                    </span>
                  </th>
                  <th className="px-4 py-3.5 w-44">
                    {isEn ? "Portfolio Weight (%)" : "Portföy Ağırlığı (%)"}
                  </th>
                  <th className="py-3.5 pl-3 pr-5 text-right">
                    {isEn ? "Actions" : "İşlemler"}
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-800/60 text-sm">
                {filteredTableRows.map((row) => {
                  const catMeta = getCategoryMeta(row.category);
                  const isEditingQty = inlineEditId === row.id;
                  const isConfirmingDel = confirmDeleteId === row.id;
                  const lotCount = row.transactions?.length || 0;
                  const isPnlPositive = row.pnlPct >= 0;

                  return (
                    <tr
                      key={row.id}
                      className="group transition-colors hover:bg-[#131823]/80"
                    >
                      {/* Ticker + Source (Click to open Lot History) */}
                      <td className="py-3.5 pl-5 pr-3">
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => {
                              setHistoryModalHoldingId(row.id);
                              setConfirmDeleteTxId(null);
                              setLotModalWarning(null);
                            }}
                            title={
                              isEn
                                ? "View Purchase History & Lots"
                                : "Alım Geçmişini ve Lotları Görüntüle"
                            }
                            className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-700/80 bg-[#151924] px-2.5 py-1 font-mono text-xs font-bold text-zinc-100 shadow-sm hover:border-emerald-500/60 hover:text-emerald-300 transition-colors cursor-pointer"
                          >
                            <span>{row.ticker}</span>
                            {lotCount > 0 && (
                              <span className="rounded bg-zinc-800 px-1 py-0.2 text-[9px] font-medium text-zinc-400">
                                {lotCount}
                              </span>
                            )}
                          </button>
                          {row.priceInfo?.source && (
                            <span className="text-[10px] text-zinc-500 hidden xl:inline">
                              {row.priceInfo.source}
                            </span>
                          )}
                        </div>
                      </td>

                      {/* Category Badge */}
                      <td className="px-3 py-3.5">
                        <span
                          className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${catMeta.badgeClass}`}
                        >
                          {catMeta.shortLabel}
                        </span>
                      </td>

                      {/* Quantity (with 1-Click Inline Quick-Edit) */}
                      <td className="px-3 py-3.5 text-right font-mono font-semibold text-zinc-200">
                        {isEditingQty ? (
                          <div className="inline-flex items-center justify-end gap-1">
                            <input
                              type="number"
                              step="any"
                              min="0"
                              autoFocus
                              value={inlineQtyVal}
                              onChange={(e) => setInlineQtyVal(e.target.value)}
                              onKeyDown={(e) => {
                                if (e.key === "Enter") {
                                  handleSaveInlineQuantity(row);
                                } else if (e.key === "Escape") {
                                  setInlineEditId(null);
                                }
                              }}
                              disabled={isSavingInline}
                              className="h-7 w-28 rounded-lg border border-emerald-500/60 bg-[#0c0f17] px-2 text-right font-mono text-xs text-zinc-100 focus:outline-none"
                            />
                            <button
                              type="button"
                              disabled={isSavingInline}
                              onClick={() => handleSaveInlineQuantity(row)}
                              className="inline-flex size-7 items-center justify-center rounded-lg border border-emerald-500/40 bg-emerald-500/20 text-emerald-300 hover:bg-emerald-500/30 cursor-pointer"
                              title={isEn ? "Save (Enter)" : "Kaydet (Enter)"}
                            >
                              <Check className="size-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setInlineEditId(null)}
                              className="inline-flex size-7 items-center justify-center rounded-lg border border-zinc-700 bg-zinc-900 text-zinc-400 hover:text-zinc-200 cursor-pointer"
                              title={isEn ? "Cancel (Esc)" : "İptal (Esc)"}
                            >
                              <X className="size-3.5" />
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => {
                              setInlineEditId(row.id);
                              setInlineQtyVal(String(row.quantity));
                            }}
                            className="inline-flex items-center justify-end gap-1.5 rounded-lg border border-transparent px-2 py-1 hover:border-zinc-700/80 hover:bg-[#161b26] transition-all cursor-pointer"
                            title={
                              isEn
                                ? "Click to quick-edit quantity"
                                : "Adeti hızlı düzenlemek için tıklayın"
                            }
                          >
                            <span>
                              {formatQuantity(row.quantity, hideBalances, isEn)}
                            </span>
                            <Pencil className="size-3 text-zinc-500 opacity-0 group-hover:opacity-100 transition-opacity" />
                          </button>
                        )}
                      </td>

                      {/* Avg Cost */}
                      <td className="px-3 py-3.5 text-right font-mono text-zinc-300">
                        {row.isFreeRide ? (
                          <div className="flex flex-col items-end gap-0.5">
                            <span className="inline-flex items-center rounded-md border border-emerald-500/40 bg-emerald-500/15 px-1.5 py-0.5 text-[10px] font-bold tracking-wide text-emerald-300">
                              {isEn ? "FREE RIDE" : "0 MALİYET"}
                            </span>
                            <span className="text-[10px] text-zinc-500">
                              {displayCurrency === "EUR"
                                ? "€0.00"
                                : displayCurrency === "TRY"
                                ? "₺0.00"
                                : "$0.00"}
                            </span>
                          </div>
                        ) : row.avgCostUsd > 0 ? (
                          formatUnitPrice(
                            row.avgCostUsd,
                            displayCurrency,
                            fx,
                            isEn
                          )
                        ) : (
                          "—"
                        )}
                      </td>

                      {/* Live Unit Price */}
                      <td className="px-3 py-3.5 text-right font-mono text-zinc-200">
                        <div>
                          {formatUnitPrice(
                            row.unitPriceUsd,
                            displayCurrency,
                            fx,
                            isEn
                          )}
                        </div>
                        {row.priceInfo?.nativeCurrency &&
                          row.priceInfo.nativeCurrency !== displayCurrency &&
                          row.priceInfo.nativePrice > 0 && (
                            <div className="text-[10px] text-zinc-500">
                              (
                              {row.priceInfo.nativeCurrency === "TRY"
                                ? "₺"
                                : row.priceInfo.nativeCurrency === "EUR"
                                ? "€"
                                : "$"}
                              {row.priceInfo.nativePrice.toLocaleString(
                                isEn ? "en-US" : "tr-TR",
                                {
                                  minimumFractionDigits: 2,
                                  maximumFractionDigits: 4,
                                }
                              )}
                              )
                            </div>
                          )}
                      </td>

                      {/* Live Total Value */}
                      <td className="px-3 py-3.5 text-right font-mono font-bold text-emerald-300">
                        {formatCurrencyValue(
                          row.valueUsd,
                          displayCurrency,
                          fx,
                          hideBalances,
                          isEn
                        )}
                      </td>

                      {/* P&L (% + Monetary Value, Privacy Mode Aware, Free Ride Aware) */}
                      <td className="px-3 py-3.5 text-right font-mono">
                        {row.isFreeRide ? (
                          <div className="flex flex-col items-end">
                            <span className="inline-flex items-center rounded-md border border-emerald-500/40 bg-emerald-500/15 px-1.5 py-0.5 text-[10px] font-bold tracking-wide text-emerald-300">
                              {isEn ? "FREE RIDE" : "0 MALİYET"}
                            </span>
                            <span
                              className={`mt-0.5 text-[11px] ${
                                hideBalances
                                  ? "text-zinc-500"
                                  : "text-emerald-300/85"
                              }`}
                            >
                              {hideBalances
                                ? "••••••"
                                : `+${formatCurrencyValue(
                                    row.valueUsd,
                                    displayCurrency,
                                    fx,
                                    false,
                                    isEn
                                  )}`}
                            </span>
                          </div>
                        ) : row.hasCostBasis ? (
                          <div className="flex flex-col items-end">
                            <span
                              className={`text-xs font-bold ${
                                isPnlPositive
                                  ? "text-emerald-400"
                                  : "text-rose-400"
                              }`}
                            >
                              {isPnlPositive ? "+" : ""}
                              {row.pnlPct.toFixed(2)}%
                            </span>
                            <span
                              className={`text-[11px] ${
                                hideBalances
                                  ? "text-zinc-500"
                                  : isPnlPositive
                                  ? "text-emerald-300/80"
                                  : "text-rose-300/80"
                              }`}
                            >
                              {hideBalances
                                ? "••••••"
                                : `${row.pnlUsd >= 0 ? "+" : ""}${formatCurrencyValue(
                                    row.pnlUsd,
                                    displayCurrency,
                                    fx,
                                    false,
                                    isEn
                                  )}`}
                            </span>
                          </div>
                        ) : (
                          <span className="text-xs text-zinc-500">—</span>
                        )}
                      </td>

                      {/* Portfolio Weight % Bar */}
                      <td className="px-4 py-3.5">
                        <div className="flex items-center gap-2.5">
                          <div className="h-2 flex-1 overflow-hidden rounded-full bg-zinc-800">
                            <div
                              className="h-full rounded-full transition-all duration-500"
                              style={{
                                width: `${Math.min(
                                  100,
                                  Math.max(0, row.weightPct)
                                )}%`,
                                backgroundColor: catMeta.color,
                              }}
                            />
                          </div>
                          <span className="w-12 text-right font-mono text-xs font-bold text-zinc-200">
                            %{row.weightPct.toFixed(1)}
                          </span>
                        </div>
                      </td>

                      {/* Actions (Lots/History, Edit, Inline Delete Confirmation) */}
                      <td className="py-3.5 pl-3 pr-5 text-right">
                        {isConfirmingDel ? (
                          <div className="inline-flex items-center justify-end gap-1.5">
                            <button
                              type="button"
                              onClick={() => handleDeleteHolding(row.id)}
                              className="rounded-lg border border-rose-500/50 bg-rose-500/20 px-2.5 py-1 text-xs font-semibold text-rose-200 hover:bg-rose-500/30 cursor-pointer"
                            >
                              {isEn ? "Delete" : "Sil"}
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(null)}
                              className="rounded-lg border border-zinc-700 bg-zinc-900 px-2 py-1 text-xs text-zinc-300 hover:bg-zinc-800 cursor-pointer"
                            >
                              {isEn ? "Cancel" : "İptal"}
                            </button>
                          </div>
                        ) : (
                          <div className="inline-flex items-center justify-end gap-1.5">
                            <button
                              type="button"
                              onClick={() => {
                                setHistoryModalHoldingId(row.id);
                                setConfirmDeleteTxId(null);
                                setLotModalWarning(null);
                              }}
                              className="inline-flex size-8 items-center justify-center rounded-lg border border-zinc-800 bg-[#141822] text-zinc-300 hover:border-cyan-500/40 hover:text-cyan-300 transition-all cursor-pointer"
                              title={
                                isEn
                                  ? "Purchase History (Lots)"
                                  : "Alım Geçmişi (Lotlar)"
                              }
                            >
                              <History className="size-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => openEditModal(row)}
                              className="inline-flex size-8 items-center justify-center rounded-lg border border-zinc-800 bg-[#141822] text-zinc-300 hover:border-emerald-500/40 hover:text-emerald-300 transition-all cursor-pointer"
                              title={
                                isEn
                                  ? "Edit All Fields (Edit)"
                                  : "Tüm Alanları Düzenle (Edit)"
                              }
                            >
                              <Pencil className="size-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(row.id)}
                              className="inline-flex size-8 items-center justify-center rounded-lg border border-zinc-800 bg-[#141822] text-zinc-400 hover:border-rose-500/40 hover:text-rose-400 transition-all cursor-pointer"
                              title={isEn ? "Delete" : "Sil (Delete)"}
                            >
                              <Trash2 className="size-3.5" />
                            </button>
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Add / Edit Portfolio Holding Modal */}
      <Dialog open={isModalOpen} onOpenChange={setIsModalOpen}>
        <DialogContent className="sm:max-w-lg border-zinc-800 bg-[#0d1017] text-zinc-100">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-lg font-bold text-zinc-100">
              <Wallet className="size-5 text-emerald-400" />
              <span>
                {editingItem
                  ? isEn
                    ? `Edit Asset: ${editingItem.ticker}`
                    : `Varlığı Düzenle: ${editingItem.ticker}`
                  : isEn
                  ? "Buy Asset / Add Lot"
                  : "Varlık Alımı / Lot Ekle"}
              </span>
            </DialogTitle>
            <DialogDescription className="text-xs text-zinc-400">
              {editingItem
                ? isEn
                  ? "Update asset symbol, category, quantity, or weighted average cost."
                  : "Ürün kodu, kategori, adet veya ağırlıklı ortalama maliyeti güncelleyin."
                : isEn
                ? "Enter asset symbol, category, quantity, and buy price. Existing assets automatically merge with weighted average cost & log a new lot."
                : "Ürün kodu, kategori, adet ve alım maliyetini girin. Mevcut bir ürün tekrar eklendiğinde ağırlıklı ortalama maliyet otomatik güncellenir ve yeni lot kaydedilir."}
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleSaveForm} className="space-y-4 pt-2">
            {formError && (
              <div className="space-y-2 rounded-xl border border-rose-500/40 bg-rose-500/10 p-3 text-xs text-rose-200">
                <div className="flex items-start gap-2">
                  <AlertTriangle className="size-4 shrink-0 text-rose-400 mt-0.5" />
                  <span>{formError}</span>
                </div>
                {duplicateHolding && (
                  <button
                    type="button"
                    onClick={() => openEditModal(duplicateHolding)}
                    className="mt-1 inline-flex items-center gap-1.5 rounded-lg border border-emerald-500/40 bg-emerald-500/15 px-3 py-1.5 text-xs font-semibold text-emerald-300 hover:bg-emerald-500/25 cursor-pointer"
                  >
                    <Pencil className="size-3.5" />
                    <span>
                      {isEn
                        ? `Edit Existing "${duplicateHolding.ticker}" Record (Current Qty: ${duplicateHolding.quantity})`
                        : `Mevcut “${duplicateHolding.ticker}” Kaydını Düzenle (Mevcut Adet: ${duplicateHolding.quantity})`}
                    </span>
                  </button>
                )}
              </div>
            )}

            {/* Category */}
            <div className="space-y-1.5">
              <label className="block text-xs font-semibold uppercase tracking-wider text-zinc-300">
                {isEn ? "Asset Category" : "Varlık Kategorisi"}
              </label>
              <select
                value={formCategory}
                onChange={(e) => {
                  setFormCategory(
                    e.target.value as PortfolioHolding["category"]
                  );
                  if (!editingItem) setIsCostManuallyEdited(false);
                }}
                disabled={isSubmitting}
                className="w-full rounded-xl border border-zinc-700/80 bg-[#131722] px-3.5 py-2.5 text-sm text-zinc-100 focus:border-emerald-500 focus:outline-none"
              >
                {CATEGORIES.map((c) => (
                  <option key={c.id} value={c.id}>
                    {isEn ? c.labelEn : c.label}
                  </option>
                ))}
              </select>
            </div>

            {/* Ticker (with existing portfolio datalist autocomplete in Buy mode) */}
            <div className="space-y-1.5">
              <label className="block text-xs font-semibold uppercase tracking-wider text-zinc-300">
                {isEn ? "Asset Symbol (Ticker)" : "Ürün Kodu (Ticker)"}
              </label>
              <input
                type="text"
                list={!editingItem ? "portfolio-existing-tickers" : undefined}
                value={formTicker}
                onChange={(e) => {
                  const nextVal = e.target.value.toUpperCase();
                  setFormTicker(nextVal);
                  if (!editingItem) {
                    setIsCostManuallyEdited(false);
                    const matched = holdings.find(
                      (h) => h.ticker.toUpperCase() === nextVal.trim()
                    );
                    if (matched) {
                      setFormCategory(matched.category);
                    }
                  }
                }}
                disabled={isSubmitting}
                placeholder={
                  formCategory === "CRYPTO"
                    ? isEn
                      ? "e.g., BTC, ETH, ZRO, ARB, MON, LIT"
                      : "Örn: BTC, ETH, ZRO, ARB, MON, LIT"
                    : formCategory === "CASH"
                    ? isEn
                      ? "e.g., EURC, USDC, EUR, USD, TRY"
                      : "Örn: EURC, USDC, EUR, USD, TRY"
                    : formCategory === "BIST"
                    ? isEn
                      ? "e.g., THYAO, ISCTR, GARAN, ASELS"
                      : "Örn: THYAO, ISCTR, GARAN, ASELS"
                    : formCategory === "STOCKS"
                    ? isEn
                      ? "e.g., CEG, ANET, NKE, ELF, USAR, NEE"
                      : "Örn: CEG, ANET, NKE, ELF, USAR, NEE"
                    : isEn
                    ? "e.g., PPFB, PPFD, GOLD, SILVER, BRENT"
                    : "Örn: PPFB, PPFD, GOLD, SILVER, BRENT"
                }
                className="w-full rounded-xl border border-zinc-700/80 bg-[#131722] px-3.5 py-2.5 font-mono text-sm font-bold text-zinc-100 placeholder:font-sans placeholder:font-normal placeholder:text-zinc-500 focus:border-emerald-500 focus:outline-none"
              />
              {!editingItem && holdings.length > 0 && (
                <datalist id="portfolio-existing-tickers">
                  {holdings.map((h) => (
                    <option key={h.id} value={h.ticker}>
                      {h.ticker} ({h.category})
                    </option>
                  ))}
                </datalist>
              )}
            </div>

            {/* Quantity & Avg Buy Price */}
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <label className="block text-xs font-semibold uppercase tracking-wider text-zinc-300">
                  {isEn ? "Quantity / Amount" : "Adet / Miktar (Quantity)"}
                </label>
                <input
                  type="number"
                  step="any"
                  min="0"
                  value={formQuantity}
                  onChange={(e) => setFormQuantity(e.target.value)}
                  disabled={isSubmitting}
                  placeholder={isEn ? "e.g., 1.5 or 25000" : "Örn: 1.5 veya 25000"}
                  className="w-full rounded-xl border border-zinc-700/80 bg-[#131722] px-3.5 py-2.5 font-mono text-sm text-zinc-100 placeholder:font-sans placeholder:text-zinc-500 focus:border-emerald-500 focus:outline-none"
                />
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <label className="block text-xs font-semibold uppercase tracking-wider text-zinc-300">
                    {editingItem
                      ? isEn
                        ? `Avg Cost (${displayCurrency})`
                        : `Ort. Maliyet (${displayCurrency})`
                      : isEn
                      ? `Buy Price (${displayCurrency})`
                      : `Alım Maliyeti (${displayCurrency})`}
                  </label>
                  {isFetchingLiveCost && (
                    <span className="inline-flex items-center gap-1 text-[10px] text-emerald-400">
                      <Loader2 className="size-3 animate-spin" />
                      {isEn ? "Live..." : "Canlı..."}
                    </span>
                  )}
                  {!isFetchingLiveCost && liveCostSource && !editingItem && (
                    <span className="text-[10px] text-emerald-400/90">
                      {isEn ? `Live (${liveCostSource})` : `Canlı (${liveCostSource})`}
                    </span>
                  )}
                </div>
                <input
                  type="number"
                  step="any"
                  min="0"
                  value={formAvgCost}
                  onChange={(e) => {
                    setFormAvgCost(e.target.value);
                    setIsCostManuallyEdited(true);
                  }}
                  disabled={isSubmitting}
                  placeholder={isEn ? "Auto-filled live price" : "Canlı fiyat otomatik gelir"}
                  className="w-full rounded-xl border border-zinc-700/80 bg-[#131722] px-3.5 py-2.5 font-mono text-sm text-zinc-100 placeholder:font-sans placeholder:text-zinc-500 focus:border-emerald-500 focus:outline-none"
                />
              </div>
            </div>

            {/* Purchase Date & Optional Note */}
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <label className="block text-xs font-semibold uppercase tracking-wider text-zinc-300">
                  {editingItem
                    ? isEn
                      ? "Date"
                      : "Tarih"
                    : isEn
                    ? "Purchase Date"
                    : "Alım Tarihi"}
                </label>
                <input
                  type="date"
                  value={formAddedDate}
                  onChange={(e) => setFormAddedDate(e.target.value)}
                  disabled={isSubmitting}
                  className="w-full rounded-xl border border-zinc-700/80 bg-[#131722] px-3.5 py-2.5 font-mono text-sm text-zinc-100 focus:border-emerald-500 focus:outline-none"
                />
              </div>

              {!editingItem && (
                <div className="space-y-1.5">
                  <label className="block text-xs font-semibold uppercase tracking-wider text-zinc-300">
                    {isEn ? "Note (Optional)" : "Not (İsteğe Bağlı)"}
                  </label>
                  <input
                    type="text"
                    value={formNote}
                    onChange={(e) => setFormNote(e.target.value)}
                    disabled={isSubmitting}
                    placeholder={
                      isEn ? "e.g., DCA tranche #2" : "Örn: Kademeli alım #2"
                    }
                    className="w-full rounded-xl border border-zinc-700/80 bg-[#131722] px-3.5 py-2.5 text-sm text-zinc-100 placeholder:text-zinc-500 focus:border-emerald-500 focus:outline-none"
                  />
                </div>
              )}
            </div>

            {/* Auto-deduct from TRY (BIST) or EUR (other categories) Cash Balance Toggle */}
            {!editingItem && (() => {
              const effectiveBuyCategory = matchedExistingHolding
                ? matchedExistingHolding.category
                : formCategory;
              const buyCashCurrency: "EUR" | "TRY" =
                effectiveBuyCategory === "BIST" ? "TRY" : "EUR";
              const isBuySelfCash =
                buyCashCurrency === "TRY"
                  ? normalizedFormTicker === "TRY" || normalizedFormTicker === "TL"
                  : normalizedFormTicker === "EUR";
              if (isBuySelfCash) return null;

              const qtyNum = Number(String(formQuantity).replace(",", "."));
              const costNum = Number(String(formAvgCost).replace(",", "."));
              const estTotalUsd =
                Number.isFinite(qtyNum) &&
                qtyNum > 0 &&
                Number.isFinite(costNum) &&
                costNum > 0
                  ? qtyNum * convertDisplayToUsd(costNum, displayCurrency, fx)
                  : 0;
              return (
                <label className="flex items-center justify-between gap-3 rounded-xl border border-blue-500/30 bg-blue-500/10 px-3.5 py-2.5 text-xs cursor-pointer select-none">
                  <div className="flex items-center gap-2.5">
                    <input
                      type="checkbox"
                      checked={buyAutoSyncCash}
                      onChange={(e) => setBuyAutoSyncCash(e.target.checked)}
                      disabled={isSubmitting}
                      className="size-4 rounded border-zinc-600 bg-[#0d1017] accent-blue-500 cursor-pointer"
                    />
                    <span className="font-medium text-blue-200">
                      {buyCashCurrency === "TRY"
                        ? isEn
                          ? "Auto-deduct cost from TRY cash balance"
                          : "Tutarı TRY nakit bakiyesinden otomatik düş"
                        : isEn
                        ? "Auto-deduct cost from EUR cash balance"
                        : "Tutarı EUR nakit bakiyesinden otomatik düş"}
                    </span>
                  </div>
                  {estTotalUsd > 0 && (
                    <span className="font-mono font-bold text-rose-300 shrink-0">
                      −
                      {formatCurrencyValue(
                        estTotalUsd,
                        buyCashCurrency,
                        fx,
                        hideBalances,
                        isEn
                      )}
                    </span>
                  )}
                </label>
              );
            })()}

            {/* Weighted Average Cost Merge Live Preview Banner */}
            {!editingItem && matchedExistingHolding && (
              <div className="rounded-xl border border-cyan-500/35 bg-cyan-500/10 p-3.5 text-xs space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-cyan-300">
                    {isEn
                      ? `"${matchedExistingHolding.ticker}" Already in Portfolio — Weighted Average Merge`
                      : `"${matchedExistingHolding.ticker}" Portföyde Mevcut — Ağırlıklı Ortalama Birleştirme`}
                  </span>
                  <span className="rounded bg-cyan-500/20 px-1.5 py-0.5 font-mono text-[10px] font-bold text-cyan-200">
                    +LOT
                  </span>
                </div>
                <div className="grid grid-cols-1 gap-1.5 font-mono text-[11px] text-zinc-300 sm:grid-cols-3">
                  <div className="rounded-lg bg-[#0c1018]/80 px-2.5 py-1.5">
                    <div className="text-[10px] text-zinc-500">
                      {isEn ? "Current" : "Mevcut"}
                    </div>
                    <div className="font-semibold text-zinc-200">
                      {formatQuantity(matchedExistingHolding.quantity, hideBalances, isEn)}{" "}
                      @{" "}
                      {formatUnitPrice(
                        matchedExistingHolding.avgCostUsd,
                        displayCurrency,
                        fx,
                        isEn
                      )}
                    </div>
                  </div>
                  <div className="rounded-lg bg-[#0c1018]/80 px-2.5 py-1.5">
                    <div className="text-[10px] text-zinc-500">
                      {isEn ? "Adding" : "Eklenecek"}
                    </div>
                    <div className="font-semibold text-amber-300">
                      +
                      {weightedMergePreview
                        ? formatQuantity(weightedMergePreview.addQty, hideBalances, isEn)
                        : "—"}{" "}
                      @{" "}
                      {weightedMergePreview
                        ? formatUnitPrice(
                            weightedMergePreview.addPriceUsd,
                            displayCurrency,
                            fx,
                            isEn
                          )
                        : "—"}
                    </div>
                  </div>
                  <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-1.5">
                    <div className="text-[10px] text-emerald-400">
                      {isEn ? "New Total & Avg" : "Yeni Toplam & Ort."}
                    </div>
                    <div className="font-bold text-emerald-300">
                      {weightedMergePreview
                        ? `${formatQuantity(
                            weightedMergePreview.newQty,
                            hideBalances,
                            isEn
                          )} @ ${formatUnitPrice(
                            weightedMergePreview.newAvgUsd,
                            displayCurrency,
                            fx,
                            isEn
                          )}`
                        : "—"}
                    </div>
                  </div>
                </div>
              </div>
            )}

            <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-zinc-800/80">
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                disabled={isSubmitting}
                className="rounded-xl border border-zinc-700 bg-zinc-900 px-4 py-2 text-xs sm:text-sm font-medium text-zinc-300 hover:bg-zinc-800 cursor-pointer"
              >
                {isEn ? "Cancel" : "İptal"}
              </button>
              <button
                type="submit"
                disabled={isSubmitting}
                className="inline-flex items-center gap-2 rounded-xl border border-emerald-500/60 bg-emerald-500/20 px-5 py-2 text-xs sm:text-sm font-semibold text-emerald-200 hover:bg-emerald-500/30 disabled:opacity-50 cursor-pointer"
              >
                {isSubmitting && <Loader2 className="size-4 animate-spin" />}
                <span>
                  {editingItem
                    ? isEn
                      ? "Save Changes"
                      : "Değişiklikleri Kaydet"
                    : matchedExistingHolding
                    ? isEn
                      ? "Buy & Merge Avg Cost"
                      : "Alım Yap & Ortalamayı Güncelle"
                    : isEn
                    ? "Confirm Buy"
                    : "Alımı Kaydet"}
                </span>
              </button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      {/* Sell Portfolio Holding Modal (Net Cost Basis / Effective Avg Cost) */}
      <Dialog open={isSellModalOpen} onOpenChange={setIsSellModalOpen}>
        <DialogContent className="sm:max-w-lg border-zinc-800 bg-[#0d1017] text-zinc-100">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-lg font-bold text-zinc-100">
              <TrendingDown className="size-5 text-rose-400" />
              <span>
                {isEn
                  ? "Sell Asset (Net Cost Basis)"
                  : "Varlık Satışı (Etkin Ortalama Maliyet)"}
              </span>
            </DialogTitle>
            <DialogDescription className="text-xs text-zinc-400">
              {isEn
                ? "Select an existing asset to sell. Realized profit reduces your remaining effective average cost (down to FREE RIDE), while realized loss raises it."
                : "Portföyünüzdeki bir varlıktan satış yapın. Satış kârı kalan adedin etkin ortalama maliyetini düşürür (0 Maliyet / Free Ride'a kadar), zarar ise yükseltir."}
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleSaveSellForm} className="space-y-4 pt-2">
            {sellError && (
              <div className="flex items-start gap-2 rounded-xl border border-rose-500/40 bg-rose-500/10 p-3 text-xs text-rose-200">
                <AlertTriangle className="size-4 shrink-0 text-rose-400 mt-0.5" />
                <span>{sellError}</span>
              </div>
            )}

            {/* Existing Asset Selector */}
            <div className="space-y-1.5">
              <label className="block text-xs font-semibold uppercase tracking-wider text-zinc-300">
                {isEn ? "Select Asset to Sell" : "Satılacak Varlığı Seçin"}
              </label>
              <select
                value={sellHoldingId}
                onChange={(e) => {
                  setSellHoldingId(e.target.value);
                  setSellQuantity("");
                  setIsSellPriceManuallyEdited(false);
                  setSellError(null);
                }}
                disabled={isSubmittingSell}
                className="w-full rounded-xl border border-zinc-700/80 bg-[#131722] px-3.5 py-2.5 font-mono text-xs sm:text-sm text-zinc-100 focus:border-rose-500 focus:outline-none"
              >
                {holdings.map((h) => {
                  const avgLabel =
                    h.avgCostUsd === 0 && (h.transactions?.length || 0) > 0
                      ? isEn
                        ? "FREE RIDE"
                        : "0 MALİYET"
                      : formatUnitPrice(h.avgCostUsd, displayCurrency, fx, isEn);
                  return (
                    <option key={h.id} value={h.id}>
                      {h.ticker} ({h.category}) —{" "}
                      {formatQuantity(h.quantity, hideBalances, isEn)} @{" "}
                      {avgLabel}
                    </option>
                  );
                })}
              </select>
            </div>

            {/* Quantity + Quick Percentage Buttons */}
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <label className="block text-xs font-semibold uppercase tracking-wider text-zinc-300">
                  {isEn ? "Sell Quantity" : "Satılacak Adet"}
                </label>
                <input
                  type="number"
                  step="any"
                  min="0"
                  value={sellQuantity}
                  onChange={(e) => setSellQuantity(e.target.value)}
                  disabled={isSubmittingSell}
                  placeholder={
                    selectedSellHolding
                      ? `${isEn ? "Max:" : "Maks:"} ${
                          hideBalances ? "••••" : selectedSellHolding.quantity
                        }`
                      : "0"
                  }
                  className="w-full rounded-xl border border-zinc-700/80 bg-[#131722] px-3.5 py-2.5 font-mono text-sm text-zinc-100 placeholder:font-sans placeholder:text-zinc-500 focus:border-rose-500 focus:outline-none"
                />
                {selectedSellHolding && (
                  <div className="flex items-center gap-1.5 pt-1">
                    {([0.25, 0.5, 0.75, 1] as const).map((pct) => (
                      <button
                        key={pct}
                        type="button"
                        onClick={() => {
                          const val =
                            pct === 1
                              ? String(selectedSellHolding.quantity)
                              : String(
                                  Number(
                                    (selectedSellHolding.quantity * pct).toFixed(
                                      6
                                    )
                                  )
                                );
                          setSellQuantity(val);
                        }}
                        className="flex-1 rounded-lg border border-zinc-700/80 bg-[#141822] px-1.5 py-1 font-mono text-[10px] font-bold text-zinc-300 hover:border-rose-500/50 hover:bg-rose-500/15 hover:text-rose-200 transition-colors cursor-pointer"
                      >
                        {pct === 1
                          ? isEn
                            ? "100% (All)"
                            : "%100 (Tümü)"
                          : `%${pct * 100}`}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <label className="block text-xs font-semibold uppercase tracking-wider text-zinc-300">
                    {isEn
                      ? `Sell Price (${displayCurrency})`
                      : `Satış Fiyatı (${displayCurrency})`}
                  </label>
                  {selectedSellHolding &&
                    prices[selectedSellHolding.ticker.toUpperCase()]?.source && (
                      <span className="text-[10px] text-emerald-400/90">
                        {isEn ? "Live" : "Canlı"}
                      </span>
                    )}
                </div>
                <input
                  type="number"
                  step="any"
                  min="0"
                  value={sellPrice}
                  onChange={(e) => {
                    setSellPrice(e.target.value);
                    setIsSellPriceManuallyEdited(true);
                  }}
                  disabled={isSubmittingSell}
                  placeholder={
                    isEn ? "Auto-filled live price" : "Canlı fiyat otomatik gelir"
                  }
                  className="w-full rounded-xl border border-zinc-700/80 bg-[#131722] px-3.5 py-2.5 font-mono text-sm text-zinc-100 placeholder:font-sans placeholder:text-zinc-500 focus:border-rose-500 focus:outline-none"
                />
              </div>
            </div>

            {/* Sell Date & Optional Note */}
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <label className="block text-xs font-semibold uppercase tracking-wider text-zinc-300">
                  {isEn ? "Sell Date" : "Satış Tarihi"}
                </label>
                <input
                  type="date"
                  value={sellDate}
                  onChange={(e) => setSellDate(e.target.value)}
                  disabled={isSubmittingSell}
                  className="w-full rounded-xl border border-zinc-700/80 bg-[#131722] px-3.5 py-2.5 font-mono text-sm text-zinc-100 focus:border-rose-500 focus:outline-none"
                />
              </div>

              <div className="space-y-1.5">
                <label className="block text-xs font-semibold uppercase tracking-wider text-zinc-300">
                  {isEn ? "Note (Optional)" : "Not (İsteğe Bağlı)"}
                </label>
                <input
                  type="text"
                  value={sellNote}
                  onChange={(e) => setSellNote(e.target.value)}
                  disabled={isSubmittingSell}
                  placeholder={
                    isEn ? "e.g., Take profit 2x" : "Örn: 2x ana para çekimi"
                  }
                  className="w-full rounded-xl border border-zinc-700/80 bg-[#131722] px-3.5 py-2.5 text-sm text-zinc-100 placeholder:text-zinc-500 focus:border-rose-500 focus:outline-none"
                />
              </div>
            </div>

            {/* Auto-credit proceeds to TRY (BIST) or EUR (other categories) Cash Balance Toggle */}
            {selectedSellHolding && (() => {
                const sellCashCurrency: "EUR" | "TRY" =
                  selectedSellHolding.category === "BIST" ? "TRY" : "EUR";
                const sellUpperTicker = selectedSellHolding.ticker.toUpperCase();
                const isSellSelfCash =
                  sellCashCurrency === "TRY"
                    ? sellUpperTicker === "TRY" || sellUpperTicker === "TL"
                    : sellUpperTicker === "EUR";
                if (isSellSelfCash) return null;

                const estProceedsUsd =
                  sellPreview && !sellPreview.exceeds
                    ? sellPreview.sellQty * sellPreview.sellPriceUsd
                    : 0;
                return (
                  <label className="flex items-center justify-between gap-3 rounded-xl border border-blue-500/30 bg-blue-500/10 px-3.5 py-2.5 text-xs cursor-pointer select-none">
                    <div className="flex items-center gap-2.5">
                      <input
                        type="checkbox"
                        checked={sellAutoSyncCash}
                        onChange={(e) => setSellAutoSyncCash(e.target.checked)}
                        disabled={isSubmittingSell}
                        className="size-4 rounded border-zinc-600 bg-[#0d1017] accent-blue-500 cursor-pointer"
                      />
                      <span className="font-medium text-blue-200">
                        {sellCashCurrency === "TRY"
                          ? isEn
                            ? "Auto-credit proceeds to TRY cash balance"
                            : "Satış tutarını TRY nakit bakiyesine otomatik ekle"
                          : isEn
                          ? "Auto-credit proceeds to EUR cash balance"
                          : "Satış tutarını EUR nakit bakiyesine otomatik ekle"}
                      </span>
                    </div>
                    {estProceedsUsd > 0 && (
                      <span className="font-mono font-bold text-emerald-300 shrink-0">
                        +
                        {formatCurrencyValue(
                          estProceedsUsd,
                          sellCashCurrency,
                          fx,
                          hideBalances,
                          isEn
                        )}
                      </span>
                    )}
                  </label>
                );
              })()}

            {/* Live Effective Cost Basis Preview Card */}
            {sellPreview && selectedSellHolding && (
              <div
                className={`rounded-xl border p-3.5 text-xs space-y-2 ${
                  sellPreview.exceeds
                    ? "border-rose-500/50 bg-rose-500/10"
                    : "border-rose-500/35 bg-[#12101a]"
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-rose-300">
                    {sellPreview.exceeds
                      ? isEn
                        ? "Sell quantity exceeds current holding!"
                        : "Satılacak adet mevcut bakiyeyi aşıyor!"
                      : sellPreview.isFullClose
                      ? isEn
                        ? "Full Position Close (100% Sell)"
                        : "Tam Pozisyon Kapatma (%100 Satış)"
                      : isEn
                      ? "Post-Sale Effective Cost Preview (Net Cost Basis)"
                      : "Satış Sonrası Etkin Maliyet Önizlemesi"}
                  </span>
                  <span className="rounded bg-rose-500/20 px-1.5 py-0.5 font-mono text-[10px] font-bold text-rose-200">
                    SELL
                  </span>
                </div>

                {!sellPreview.exceeds && (
                  <div className="grid grid-cols-1 gap-1.5 font-mono text-[11px] text-zinc-300 sm:grid-cols-3">
                    <div className="rounded-lg bg-[#0c1018]/80 px-2.5 py-1.5">
                      <div className="text-[10px] text-zinc-500">
                        {isEn ? "Remaining Qty" : "Kalan Adet"}
                      </div>
                      <div className="font-semibold text-zinc-200">
                        {formatQuantity(sellPreview.oldQty, hideBalances, isEn)}{" "}
                        →{" "}
                        <span className="text-rose-300">
                          {sellPreview.isFullClose
                            ? isEn
                              ? "0 (Closed)"
                              : "0 (Kapanır)"
                            : formatQuantity(
                                sellPreview.newQty,
                                hideBalances,
                                isEn
                              )}
                        </span>
                      </div>
                    </div>

                    <div className="rounded-lg bg-[#0c1018]/80 px-2.5 py-1.5">
                      <div className="text-[10px] text-zinc-500">
                        {isEn ? "Sale Realized P&L" : "Bu Satış Kâr/Zarar"}
                      </div>
                      <div
                        className={`font-bold ${
                          sellPreview.realizedPnlUsd >= 0
                            ? "text-emerald-400"
                            : "text-rose-400"
                        }`}
                      >
                        {sellPreview.realizedPnlPct !== null && (
                          <span>
                            {sellPreview.realizedPnlPct >= 0 ? "+" : ""}
                            {sellPreview.realizedPnlPct.toFixed(1)}%{" "}
                          </span>
                        )}
                        <span className="text-[10px] opacity-85">
                          (
                          {hideBalances
                            ? "••••••"
                            : `${
                                sellPreview.realizedPnlUsd >= 0 ? "+" : ""
                              }${formatCurrencyValue(
                                sellPreview.realizedPnlUsd,
                                displayCurrency,
                                fx,
                                false,
                                isEn
                              )}`}
                          )
                        </span>
                      </div>
                    </div>

                    <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-1.5">
                      <div className="text-[10px] text-emerald-400">
                        {isEn ? "New Effective Avg" : "Yeni Etkin Ort."}
                      </div>
                      <div className="font-bold text-emerald-300">
                        {sellPreview.isFullClose
                          ? isEn
                            ? "Position Closed"
                            : "Pozisyon Kapanır"
                          : sellPreview.becomesFreeRide
                          ? isEn
                            ? "FREE RIDE ($0)"
                            : "0 MALİYET (FREE RIDE)"
                          : formatUnitPrice(
                              sellPreview.newAvgUsd,
                              displayCurrency,
                              fx,
                              isEn
                            )}
                      </div>
                    </div>
                  </div>
                )}
              </div>
            )}

            <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-zinc-800/80">
              <button
                type="button"
                onClick={() => setIsSellModalOpen(false)}
                disabled={isSubmittingSell}
                className="rounded-xl border border-zinc-700 bg-zinc-900 px-4 py-2 text-xs sm:text-sm font-medium text-zinc-300 hover:bg-zinc-800 cursor-pointer"
              >
                {isEn ? "Cancel" : "İptal"}
              </button>
              <button
                type="submit"
                disabled={isSubmittingSell || Boolean(sellPreview?.exceeds)}
                className="inline-flex items-center gap-2 rounded-xl border border-rose-500/60 bg-rose-500/20 px-5 py-2 text-xs sm:text-sm font-semibold text-rose-200 hover:bg-rose-500/30 disabled:opacity-50 cursor-pointer"
              >
                {isSubmittingSell && <Loader2 className="size-4 animate-spin" />}
                <span>
                  {sellPreview?.isFullClose
                    ? isEn
                      ? "Sell All & Close Position"
                      : "Tümünü Sat & Pozisyonu Kapat"
                    : isEn
                    ? "Confirm Sell"
                    : "Satışı Kaydet"}
                </span>
              </button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      {/* Asset Purchase History (Lot Log) Detail Modal */}
      <Dialog
        open={Boolean(activeHistoryHolding)}
        onOpenChange={(open) => {
          if (!open) {
            setHistoryModalHoldingId(null);
            setConfirmDeleteTxId(null);
            setLotModalWarning(null);
          }
        }}
      >
        <DialogContent
          showCloseButton={false}
          className="sm:max-w-4xl max-h-[90vh] flex flex-col p-0 overflow-hidden border-zinc-800 bg-[#0d1017] text-zinc-100"
        >
          {activeHistoryHolding && (() => {
            const catMeta = getCategoryMeta(activeHistoryHolding.category);
            const lots = activeHistoryHolding.transactions || [];
            const isPos = activeHistoryHolding.pnlPct >= 0;
            return (
              <>
                {/* Modal Header with Top-Right ✕ */}
                <div className="flex items-center justify-between gap-4 border-b border-zinc-800/90 bg-[#0a0d14] px-6 py-4 shrink-0">
                  <div className="min-w-0 flex-1">
                    <DialogTitle className="flex flex-wrap items-center gap-2.5 text-base sm:text-lg font-bold text-zinc-100">
                      <History className="size-5 text-cyan-400 shrink-0" />
                      <span className="font-mono">{activeHistoryHolding.ticker}</span>
                      <span
                        className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${catMeta.badgeClass}`}
                      >
                        {catMeta.shortLabel}
                      </span>
                      <span className="text-xs font-normal text-zinc-400">
                        {isEn ? "Purchase History & Lot Log" : "Alım Geçmişi ve Lot Kayıtları"}
                      </span>
                    </DialogTitle>
                    <DialogDescription className="mt-1 text-xs text-zinc-400">
                      {isEn
                        ? "Dated purchase lots, weighted average cost basis, and live P&L breakdown."
                        : "Tarihli alım lotları, ağırlıklı ortalama maliyet tabanı ve güncel kâr/zarar özeti."}
                    </DialogDescription>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        const targetTicker = activeHistoryHolding.ticker;
                        const targetCat = activeHistoryHolding.category;
                        setHistoryModalHoldingId(null);
                        openAddModal({ ticker: targetTicker, category: targetCat });
                      }}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-500/50 bg-emerald-500/15 px-3 py-1.5 text-xs font-semibold text-emerald-300 hover:bg-emerald-500/25 transition-all cursor-pointer"
                    >
                      <Plus className="size-3.5" />
                      <span>{isEn ? "Buy" : "Alım"}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        const targetId = activeHistoryHolding.id;
                        setHistoryModalHoldingId(null);
                        openSellModal(targetId);
                      }}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-rose-500/50 bg-rose-500/15 px-3 py-1.5 text-xs font-semibold text-rose-300 hover:bg-rose-500/25 transition-all cursor-pointer"
                    >
                      <Minus className="size-3.5" />
                      <span>{isEn ? "Sell" : "Satış"}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setHistoryModalHoldingId(null);
                        setConfirmDeleteTxId(null);
                        setLotModalWarning(null);
                      }}
                      title={isEn ? "Close (Esc)" : "Kapat (Esc)"}
                      aria-label={isEn ? "Close" : "Kapat"}
                      className="inline-flex size-9 items-center justify-center rounded-xl border border-zinc-700/90 bg-[#161b26] text-sm font-bold text-zinc-200 hover:border-rose-500/50 hover:bg-rose-500/20 hover:text-rose-300 transition-all cursor-pointer"
                    >
                      ✕
                    </button>
                  </div>
                </div>

                {/* Top Summary Strip */}
                <div className="grid grid-cols-2 gap-3 border-b border-zinc-800/80 bg-[#0f131d] px-6 py-4 sm:grid-cols-3 lg:grid-cols-6 shrink-0">
                  <div className="rounded-xl border border-zinc-800/80 bg-[#0b0e16] p-3">
                    <div className="text-[10px] font-semibold uppercase tracking-wider text-zinc-500">
                      {isEn ? "Total Qty" : "Toplam Adet"}
                    </div>
                    <div className="mt-1 font-mono text-sm font-bold text-zinc-100">
                      {formatQuantity(activeHistoryHolding.quantity, hideBalances, isEn)}
                    </div>
                  </div>
                  <div className="rounded-xl border border-zinc-800/80 bg-[#0b0e16] p-3">
                    <div className="text-[10px] font-semibold uppercase tracking-wider text-zinc-500">
                      {isEn ? "Avg Cost" : "Ort. Maliyet"}
                    </div>
                    <div className="mt-1 font-mono text-sm font-bold text-cyan-300">
                      {activeHistoryHolding.isFreeRide ? (
                        <span className="inline-flex items-center rounded-md border border-emerald-500/40 bg-emerald-500/15 px-1.5 py-0.5 text-[11px] font-bold text-emerald-300">
                          {isEn ? "FREE RIDE" : "0 MALİYET"}
                        </span>
                      ) : (
                        formatUnitPrice(
                          activeHistoryHolding.avgCostUsd,
                          displayCurrency,
                          fx,
                          isEn
                        )
                      )}
                    </div>
                  </div>
                  <div className="rounded-xl border border-zinc-800/80 bg-[#0b0e16] p-3">
                    <div className="text-[10px] font-semibold uppercase tracking-wider text-zinc-500">
                      {isEn ? "Live Price" : "Güncel Fiyat"}
                    </div>
                    <div className="mt-1 font-mono text-sm font-bold text-zinc-100">
                      {formatUnitPrice(
                        activeHistoryHolding.unitPriceUsd,
                        displayCurrency,
                        fx,
                        isEn
                      )}
                    </div>
                  </div>
                  <div className="rounded-xl border border-zinc-800/80 bg-[#0b0e16] p-3">
                    <div className="text-[10px] font-semibold uppercase tracking-wider text-zinc-500">
                      {isEn ? "Total Cost" : "Toplam Maliyet"}
                    </div>
                    <div className="mt-1 font-mono text-sm font-bold text-zinc-300">
                      {formatCurrencyValue(
                        activeHistoryHolding.costBasisUsd,
                        displayCurrency,
                        fx,
                        hideBalances,
                        isEn
                      )}
                    </div>
                  </div>
                  <div className="rounded-xl border border-zinc-800/80 bg-[#0b0e16] p-3">
                    <div className="text-[10px] font-semibold uppercase tracking-wider text-zinc-500">
                      {isEn ? "Current Value" : "Güncel Değer"}
                    </div>
                    <div className="mt-1 font-mono text-sm font-bold text-emerald-300">
                      {formatCurrencyValue(
                        activeHistoryHolding.valueUsd,
                        displayCurrency,
                        fx,
                        hideBalances,
                        isEn
                      )}
                    </div>
                  </div>
                  <div className="rounded-xl border border-zinc-800/80 bg-[#0b0e16] p-3">
                    <div className="text-[10px] font-semibold uppercase tracking-wider text-zinc-500">
                      {isEn ? "Total P&L" : "Toplam Kâr/Zarar"}
                    </div>
                    {activeHistoryHolding.isFreeRide ? (
                      <div className="mt-1 font-mono">
                        <span className="inline-flex items-center rounded-md border border-emerald-500/40 bg-emerald-500/15 px-1.5 py-0.5 text-[10px] font-bold text-emerald-300">
                          {isEn ? "FREE RIDE" : "0 MALİYET"}
                        </span>
                        <div className="mt-0.5 text-[11px] text-emerald-300/85">
                          {hideBalances
                            ? "••••••"
                            : `+${formatCurrencyValue(
                                activeHistoryHolding.valueUsd,
                                displayCurrency,
                                fx,
                                false,
                                isEn
                              )}`}
                        </div>
                      </div>
                    ) : activeHistoryHolding.hasCostBasis ? (
                      <div className="mt-1 font-mono">
                        <div
                          className={`text-sm font-bold ${
                            isPos ? "text-emerald-400" : "text-rose-400"
                          }`}
                        >
                          {isPos ? "+" : ""}
                          {activeHistoryHolding.pnlPct.toFixed(2)}%
                        </div>
                        <div className="text-[11px] text-zinc-400">
                          {hideBalances
                            ? "••••••"
                            : `${
                                activeHistoryHolding.pnlUsd >= 0 ? "+" : ""
                              }${formatCurrencyValue(
                                activeHistoryHolding.pnlUsd,
                                displayCurrency,
                                fx,
                                false,
                                isEn
                              )}`}
                        </div>
                      </div>
                    ) : (
                      <div className="mt-1 font-mono text-sm text-zinc-500">—</div>
                    )}
                  </div>
                </div>

                {/* Warning Banner if any */}
                {lotModalWarning && (
                  <div className="mx-6 mt-4 flex items-center gap-2 rounded-xl border border-amber-500/40 bg-amber-500/10 px-3.5 py-2.5 text-xs text-amber-200 shrink-0">
                    <AlertTriangle className="size-4 shrink-0 text-amber-400" />
                    <span>{lotModalWarning}</span>
                  </div>
                )}

                {/* Purchase History Table */}
                <div className="flex-1 overflow-y-auto p-6">
                  {lots.length === 0 ? (
                    <div className="flex flex-col items-center justify-center gap-2 rounded-xl border border-zinc-800/80 bg-[#0a0d14] py-12 text-center">
                      <History className="size-8 text-zinc-600" />
                      <p className="text-sm font-medium text-zinc-300">
                        {isEn
                          ? "No purchase lots recorded yet."
                          : "Henüz kayıtlı alım lotu bulunmuyor."}
                      </p>
                    </div>
                  ) : (
                    <div className="overflow-x-auto rounded-xl border border-zinc-800/80 bg-[#0a0d14]">
                      <table className="w-full text-left border-collapse">
                        <thead>
                          <tr className="border-b border-zinc-800/80 bg-[#07090f] text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
                            <th className="py-3 pl-4 pr-3">
                              {isEn ? "Date" : "Tarih"}
                            </th>
                            <th className="px-3 py-3">
                              {isEn ? "Type" : "Tip"}
                            </th>
                            <th className="px-3 py-3 text-right">
                              {isEn ? "Quantity" : "Adet"}
                            </th>
                            <th className="px-3 py-3 text-right">
                              {isEn
                                ? `Unit Price (${displayCurrency} / USD)`
                                : `Birim Fiyat (${displayCurrency} / USD)`}
                            </th>
                            <th className="px-3 py-3 text-right">
                              {isEn
                                ? `Total Amount (${displayCurrency})`
                                : `Toplam İşlem Tutarı (${displayCurrency})`}
                            </th>
                            <th className="px-3 py-3">
                              {isEn ? "Note" : "Not"}
                            </th>
                            <th className="py-3 pl-3 pr-4 text-right">
                              {isEn ? "Action" : "İşlem"}
                            </th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-zinc-800/60 text-xs">
                          {lots.map((lot) => {
                            const lotDateStr = toInputDateString(lot.date);
                            const lotTotalUsd =
                              Number(lot.quantity || 0) *
                              Number(lot.unitPriceUsd || 0);
                            const isSellLot =
                              String(lot.type || "BUY").toUpperCase() === "SELL";
                            const isConfirmingTx = confirmDeleteTxId === lot.id;
                            const isDeletingThis = deletingTxId === lot.id;

                            return (
                              <tr
                                key={lot.id}
                                className="hover:bg-[#131823]/70 transition-colors"
                              >
                                <td className="py-3 pl-4 pr-3 font-mono text-zinc-300 whitespace-nowrap">
                                  <span className="inline-flex items-center gap-1.5">
                                    <Calendar className="size-3 text-zinc-500" />
                                    {lotDateStr}
                                  </span>
                                </td>
                                <td className="px-3 py-3 whitespace-nowrap">
                                  <span
                                    className={`inline-flex items-center rounded-md border px-2 py-0.5 font-mono text-[10px] font-bold ${
                                      isSellLot
                                        ? "border-rose-500/40 bg-rose-500/15 text-rose-300"
                                        : "border-emerald-500/40 bg-emerald-500/15 text-emerald-300"
                                    }`}
                                  >
                                    {isSellLot
                                      ? isEn
                                        ? "SELL"
                                        : "SATIŞ"
                                      : isEn
                                      ? "BUY"
                                      : "ALIM"}
                                  </span>
                                </td>
                                <td className="px-3 py-3 text-right font-mono font-semibold text-zinc-100">
                                  {isSellLot ? "-" : "+"}
                                  {formatQuantity(lot.quantity, hideBalances, isEn)}
                                </td>
                                <td className="px-3 py-3 text-right font-mono text-zinc-200">
                                  <div>
                                    {formatUnitPrice(
                                      lot.unitPriceUsd,
                                      displayCurrency,
                                      fx,
                                      isEn
                                    )}
                                  </div>
                                  {displayCurrency !== "USD" && (
                                    <div className="text-[10px] text-zinc-500">
                                      ({formatUnitPrice(lot.unitPriceUsd, "USD", fx, isEn)})
                                    </div>
                                  )}
                                </td>
                                <td className="px-3 py-3 text-right font-mono font-semibold text-cyan-300">
                                  {formatCurrencyValue(
                                    lotTotalUsd,
                                    displayCurrency,
                                    fx,
                                    hideBalances,
                                    isEn
                                  )}
                                </td>
                                <td className="px-3 py-3 text-zinc-400 max-w-xs truncate">
                                  {lot.note || "—"}
                                </td>
                                <td className="py-3 pl-3 pr-4 text-right whitespace-nowrap">
                                  {isConfirmingTx ? (
                                    <div className="inline-flex items-center justify-end gap-1.5">
                                      <button
                                        type="button"
                                        disabled={isDeletingThis}
                                        onClick={() =>
                                          handleDeleteTransaction(
                                            activeHistoryHolding.id,
                                            lot.id
                                          )
                                        }
                                        className="rounded-lg border border-rose-500/50 bg-rose-500/20 px-2 py-1 text-[11px] font-semibold text-rose-200 hover:bg-rose-500/30 disabled:opacity-50 cursor-pointer"
                                      >
                                        {isDeletingThis
                                          ? "..."
                                          : isEn
                                          ? "Confirm"
                                          : "Sil"}
                                      </button>
                                      <button
                                        type="button"
                                        disabled={isDeletingThis}
                                        onClick={() => setConfirmDeleteTxId(null)}
                                        className="rounded-lg border border-zinc-700 bg-zinc-900 px-2 py-1 text-[11px] text-zinc-300 hover:bg-zinc-800 cursor-pointer"
                                      >
                                        {isEn ? "Cancel" : "İptal"}
                                      </button>
                                    </div>
                                  ) : (
                                    <button
                                      type="button"
                                      onClick={() => setConfirmDeleteTxId(lot.id)}
                                      className="inline-flex size-7 items-center justify-center rounded-lg border border-zinc-800 bg-[#141822] text-zinc-400 hover:border-rose-500/40 hover:text-rose-400 transition-all cursor-pointer"
                                      title={
                                        isEn ? "Delete Lot" : "Lotu Sil"
                                      }
                                    >
                                      <Trash2 className="size-3.5" />
                                    </button>
                                  )}
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              </>
            );
          })()}
        </DialogContent>
      </Dialog>

      {/* Fixed Largest Size Fullscreen Chart / Donut Popup Modal */}
      <Dialog
        open={expandedChartModal !== null}
        onOpenChange={(open) => {
          if (!open) setExpandedChartModal(null);
        }}
      >
        <DialogContent
          showCloseButton={false}
          className="!max-w-[98vw] w-[98vw] h-[94vh] flex flex-col p-0 overflow-hidden bg-slate-950/95 border border-slate-800/90 rounded-2xl shadow-[0_25px_70px_rgba(0,0,0,0.85)] backdrop-blur-xl text-zinc-100"
        >
          {/* Popup Header with Top-Right ✕ Button */}
          <div className="flex items-center justify-between gap-4 border-b border-zinc-800/90 bg-[#0d111a] px-6 py-4 shrink-0">
            <div className="min-w-0 flex-1">
              <DialogTitle className="flex flex-wrap items-center gap-2.5 text-base sm:text-lg font-bold text-zinc-100">
                {expandedChartModal === "history" && (
                  <>
                    <Activity className="size-5 text-emerald-400 shrink-0" />
                    <span>
                      {isEn
                        ? "📈 Portfolio Value Change & Growth Chart (Inception to Date)"
                        : "📈 Portföy Değer Değişimi & Büyüme Grafiği (Başlangıçtan Günümüze)"}
                    </span>
                    {categoryFilter !== "ALL" && (
                      <span
                        className={`inline-flex items-center rounded-full border px-2.5 py-0.5 font-mono text-xs font-bold ${
                          getCategoryMeta(categoryFilter).badgeClass
                        }`}
                      >
                        {categoryFilter}
                      </span>
                    )}
                  </>
                )}
                {expandedChartModal === "macro" && (
                  <>
                    <PieChart className="size-5 text-emerald-400 shrink-0" />
                    <span>
                      {isEn
                        ? "1. Macro Asset Class Allocation"
                        : "1. Ana Varlık Sınıfı Dağılımı"}
                    </span>
                  </>
                )}
                {expandedChartModal === "intra-category" && (
                  <>
                    <Layers className="size-5 text-amber-400 shrink-0" />
                    <span>
                      {isEn
                        ? "2. Asset & Intra-Category Weight Analysis (%)"
                        : "2. Ürün & Kategori İçi Ağırlık Analizi (%)"}
                    </span>
                    <span className="rounded-full border border-zinc-800 bg-zinc-900 px-2.5 py-0.5 font-mono text-xs text-zinc-400">
                      {deepDiveSlices.length} {isEn ? "Assets" : "Ürün"}
                    </span>
                  </>
                )}
              </DialogTitle>
              <DialogDescription className="mt-1 text-xs text-zinc-400">
                {expandedChartModal === "history"
                  ? isEn
                    ? "Interactive historical performance across categories and time ranges."
                    : "Kategoriler ve zaman aralıkları bazında interaktif tarihsel büyüme analizi."
                  : expandedChartModal === "macro"
                  ? isEn
                    ? "Crypto vs Cash (EUR/USD/TRY) vs Equities vs Commodities"
                    : "Kripto vs Nakit (EUR/USD/TRY) vs Borsa vs Emtia"
                  : deepDiveCategory === "ALL"
                  ? isEn
                    ? "Top 10 + Other donut ring & full holdings list"
                    : "İlk 10 + Diğer halka görünümü & tüm ürün listesi"
                  : isEn
                  ? "% distribution within the selected bucket"
                  : "Seçili sepetin kendi içindeki % dağılımı"}
              </DialogDescription>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              {expandedChartModal === "history" && (
                <button
                  type="button"
                  data-testid="portfolio-screenshot-modal-btn"
                  onClick={handleCapturePortfolioScreenshot}
                  disabled={isLoadingHistory || activeChartPoints.length === 0}
                  title={
                    isEn
                      ? "Take Portrait Screenshot & Chart Summary"
                      : "Dikey Ekran Görüntüsü & Grafik Özeti Al"
                  }
                  aria-label={
                    isEn
                      ? "Take Portrait Screenshot & Chart Summary"
                      : "Dikey Ekran Görüntüsü & Grafik Özeti Al"
                  }
                  className="inline-flex size-9 items-center justify-center rounded-xl border border-zinc-700/90 bg-[#161b26] text-zinc-200 hover:border-emerald-500/50 hover:bg-emerald-500/20 hover:text-emerald-300 disabled:opacity-40 transition-all cursor-pointer shrink-0"
                >
                  <Camera className="size-4" />
                </button>
              )}
              <button
                type="button"
                onClick={() => setExpandedChartModal(null)}
                title={isEn ? "Close (Esc)" : "Kapat (Esc)"}
                aria-label={isEn ? "Close" : "Kapat"}
                className="inline-flex size-9 items-center justify-center rounded-xl border border-zinc-700/90 bg-[#161b26] text-sm font-bold text-zinc-200 hover:border-rose-500/50 hover:bg-rose-500/20 hover:text-rose-300 transition-all cursor-pointer shrink-0"
              >
                ✕
              </button>
            </div>
          </div>

          {/* Popup Body */}
          <div className="flex-1 overflow-y-auto p-6">
            {expandedChartModal === "history" && (
              <div className="flex h-full flex-col justify-between gap-5">
                <div className="flex flex-col gap-4 rounded-xl border border-zinc-800/80 bg-[#0f131d] p-4 lg:flex-row lg:items-center lg:justify-between">
                  <div className="flex flex-wrap items-baseline gap-3">
                    {!hideBalances && (
                      <span
                        className={`font-mono text-2xl sm:text-3xl font-bold ${
                          isPeriodPositive ? "text-emerald-400" : "text-rose-400"
                        }`}
                      >
                        {isPeriodPositive ? "+" : ""}
                        {formatCurrencyValue(
                          periodStats.changeUsd,
                          displayCurrency,
                          fx,
                          false,
                          isEn
                        )}
                      </span>
                    )}

                    <span
                      className={`inline-flex items-center gap-1 rounded-full border font-mono font-bold ${
                        hideBalances
                          ? "px-3.5 py-1 text-lg sm:text-xl"
                          : "px-2.5 py-0.5 text-xs"
                      } ${
                        isPeriodPositive
                          ? "border-emerald-500/40 bg-emerald-500/15 text-emerald-300"
                          : "border-rose-500/40 bg-rose-500/15 text-rose-300"
                      }`}
                    >
                      {isPeriodPositive ? (
                        <TrendingUp className={hideBalances ? "size-4" : "size-3.5"} />
                      ) : (
                        <TrendingDown className={hideBalances ? "size-4" : "size-3.5"} />
                      )}
                      <span>
                        {isPeriodPositive ? "+" : ""}
                        {periodStats.changePct.toFixed(2)}%
                      </span>
                    </span>

                    {hideBalances ? (
                      <span className="font-mono text-xs sm:text-sm text-zinc-400">
                        {formatShortTrDate(periodStats.startDate, isEn)} →{" "}
                        {formatShortTrDate(periodStats.endDate, isEn)} (
                        <strong className="text-zinc-200">
                          {periodStats.barCount} {isEn ? "bars" : "bar"}
                        </strong>
                        )
                      </span>
                    ) : (
                      <span className="font-mono text-xs sm:text-sm text-zinc-400">
                        {isEn ? "Start" : "Başlangıç"} (
                        {formatShortTrDate(periodStats.startDate, isEn)}):{" "}
                        <strong className="text-zinc-200">
                          {formatCurrencyValue(
                            periodStats.startVal,
                            displayCurrency,
                            fx,
                            false,
                            isEn
                          )}
                        </strong>{" "}
                        → {isEn ? "Current:" : "Güncel:"}{" "}
                        <strong className="text-zinc-100">
                          {formatCurrencyValue(
                            periodStats.endVal,
                            displayCurrency,
                            fx,
                            false,
                            isEn
                          )}
                        </strong>
                      </span>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-3">
                    {activeChartPoints.length > 0 && (
                      <div className="flex flex-wrap items-center gap-2 font-mono text-xs">
                        <span className="rounded-lg border border-emerald-500/25 bg-emerald-500/10 px-2.5 py-1 text-emerald-300">
                          {isEn ? "High:" : "Zirve (High):"}{" "}
                          <strong>
                            {hideBalances
                              ? `${periodStats.highPct >= 0 ? "+" : ""}${periodStats.highPct.toFixed(2)}%`
                              : formatCurrencyValue(
                                  periodStats.highVal,
                                  displayCurrency,
                                  fx,
                                  false,
                                  isEn
                                )}
                          </strong>{" "}
                          <span className="text-emerald-400/75">
                            ({formatShortTrDate(periodStats.highDate, isEn)})
                          </span>
                        </span>
                        <span className="rounded-lg border border-rose-500/25 bg-rose-500/10 px-2.5 py-1 text-rose-300">
                          {isEn ? "Low:" : "Dip (Low):"}{" "}
                          <strong>
                            {hideBalances
                              ? `${periodStats.lowPct >= 0 ? "+" : ""}${periodStats.lowPct.toFixed(2)}%`
                              : formatCurrencyValue(
                                  periodStats.lowVal,
                                  displayCurrency,
                                  fx,
                                  false,
                                  isEn
                                )}
                          </strong>{" "}
                          <span className="text-rose-400/75">
                            ({formatShortTrDate(periodStats.lowDate, isEn)})
                          </span>
                        </span>
                      </div>
                    )}

                    {/* 5 Category Selector Pills */}
                    <div className="inline-flex flex-wrap items-center gap-0.5 rounded-xl border border-zinc-800 bg-[#121620] p-1">
                      {(
                        [
                          { id: "ALL", label: isEn ? "ALL" : "TÜMÜ" },
                          { id: "CRYPTO", label: "CRYPTO" },
                          { id: "STOCKS", label: "STOCKS" },
                          { id: "BIST", label: "BIST" },
                          { id: "COMMODITIES", label: "COMMODITIES" },
                        ] as const
                      ).map((catOpt) => (
                        <button
                          key={catOpt.id}
                          type="button"
                          onClick={() => setCategoryFilter(catOpt.id)}
                          className={`rounded-lg px-2.5 py-1 text-xs font-mono font-semibold transition-all cursor-pointer ${
                            categoryFilter === catOpt.id
                              ? "bg-emerald-500/20 text-emerald-300 border border-emerald-500/40"
                              : "text-zinc-400 hover:text-zinc-200 border border-transparent"
                          }`}
                        >
                          {catOpt.label}
                        </button>
                      ))}
                    </div>

                    {/* TradingView Chart Type Selector Pills (Line | Candles, Default Line) */}
                    <div
                      className="inline-flex items-center rounded-xl border border-zinc-800 bg-[#121620] p-1"
                      title={
                        isEn
                          ? "Chart Style: Line or Candlesticks"
                          : "Grafik Görünümü: Çizgi veya Mum"
                      }
                    >
                      <button
                        type="button"
                        onClick={() => setChartType("line")}
                        className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition-all cursor-pointer ${
                          chartType === "line"
                            ? "bg-emerald-500/20 text-emerald-300 border border-emerald-500/40"
                            : "text-zinc-400 hover:text-zinc-200 border border-transparent"
                        }`}
                      >
                        📈 {isEn ? "Line" : "Çizgi"}
                      </button>
                      <button
                        type="button"
                        onClick={() => setChartType("candles")}
                        className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition-all cursor-pointer ${
                          chartType === "candles"
                            ? "bg-emerald-500/20 text-emerald-300 border border-emerald-500/40"
                            : "text-zinc-400 hover:text-zinc-200 border border-transparent"
                        }`}
                      >
                        🕯️ {isEn ? "Candles" : "Mum"}
                      </button>
                    </div>

                    {/* TradingView Timeframe / Interval Selector Pills (1H | 4H | D | W | M) */}
                    <div
                      className="inline-flex items-center rounded-xl border border-zinc-800 bg-[#121620] p-1"
                      title={
                        isEn
                          ? "TradingView Candle / Bar Interval"
                          : "TradingView Zaman Dilimi (Periyot)"
                      }
                    >
                      {CHART_INTERVAL_OPTIONS.map((tf) => (
                        <button
                          key={tf.id}
                          type="button"
                          onClick={() => setChartInterval(tf.id)}
                          title={isEn ? tf.titleEn : tf.titleTr}
                          className={`rounded-lg px-2.5 py-1 font-mono text-xs font-bold transition-all cursor-pointer ${
                            chartInterval === tf.id
                              ? "bg-emerald-500/20 text-emerald-300 border border-emerald-500/40"
                              : "text-zinc-400 hover:text-zinc-200 border border-transparent"
                          }`}
                        >
                          {tf.label}
                        </button>
                      ))}
                    </div>

                    {/* Time Range Pills */}
                    <div className="inline-flex items-center rounded-xl border border-zinc-800 bg-[#121620] p-1">
                      {(
                        [
                          { id: "1M", label: isEn ? "1M" : "1A" },
                          { id: "3M", label: isEn ? "3M" : "3A" },
                          { id: "6M", label: isEn ? "6M" : "6A" },
                          { id: "1Y", label: "1Y" },
                          {
                            id: "ALL",
                            label: isEn ? "All" : "Tümü",
                          },
                        ] as Array<{ id: HistoryRange; label: string }>
                      ).map((r) => (
                        <button
                          key={r.id}
                          type="button"
                          onClick={() => setHistoryRange(r.id)}
                          className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition-all cursor-pointer ${
                            historyRange === r.id
                              ? "bg-emerald-500/20 text-emerald-300 border border-emerald-500/40"
                              : "text-zinc-400 hover:text-zinc-200 border border-transparent"
                          }`}
                        >
                          {r.label}
                        </button>
                      ))}
                    </div>

                    {/* Scale Mode Selector Pills (Log | Reg, Default Log) */}
                    <div
                      className="inline-flex items-center rounded-xl border border-zinc-800 bg-[#121620] p-1 font-mono"
                      title={
                        isEn
                          ? "Value Scale: Logarithmic (Log) or Regular (Reg)"
                          : "Değer Ölçeği: Logaritmik (Log) veya Normal (Reg)"
                      }
                    >
                      <button
                        type="button"
                        onClick={() => setChartScaleMode("log")}
                        className={`rounded-lg px-2.5 py-1 text-xs font-bold transition-all cursor-pointer ${
                          chartScaleMode === "log"
                            ? "bg-emerald-500/20 text-emerald-300 border border-emerald-500/40"
                            : "text-zinc-400 hover:text-zinc-200 border border-transparent"
                        }`}
                      >
                        Log
                      </button>
                      <button
                        type="button"
                        onClick={() => setChartScaleMode("linear")}
                        className={`rounded-lg px-2.5 py-1 text-xs font-bold transition-all cursor-pointer ${
                          chartScaleMode === "linear"
                            ? "bg-emerald-500/20 text-emerald-300 border border-emerald-500/40"
                            : "text-zinc-400 hover:text-zinc-200 border border-transparent"
                        }`}
                      >
                        Reg
                      </button>
                    </div>
                  </div>
                </div>

                <div className="flex-1 w-full flex items-center">
                  {isLoadingHistory ? (
                    <div className="flex h-full w-full items-center justify-center">
                      <div className="flex items-center gap-2.5 text-sm text-zinc-400">
                        <Loader2 className="size-5 animate-spin text-emerald-400" />
                        <span>
                          {isEn
                            ? "Loading historical timeframe series..."
                            : "Seçili zaman dilimi için tarihsel seri yükleniyor..."}
                        </span>
                      </div>
                    </div>
                  ) : (
                    <div className="w-full">
                      <PortfolioHistoryAreaChart
                        points={visibleHistoryPoints}
                        fullData={fullCategoryHistoryPoints}
                        displayCurrency={displayCurrency}
                        fx={fx}
                        hideBalances={hideBalances}
                        isEn={isEn}
                        height={460}
                        scaleMode={chartScaleMode}
                        chartType={chartType}
                        enableWheelZoom={true}
                        onVisibleRangeChange={setChartVisiblePoints}
                      />
                    </div>
                  )}
                </div>
              </div>
            )}

            {expandedChartModal === "macro" && (
              <div className="flex h-full flex-col items-center gap-8 lg:flex-row">
                <div className="flex items-center justify-center p-4 shrink-0">
                  <SvgDonutChart
                    slices={categorySlices}
                    centerTopLabel={isEn ? "Asset Class" : "Varlık Sınıfı"}
                    centerBottomLabel={`${
                      categorySlices.filter((s) => s.valueUsd > 0).length
                    } ${isEn ? "Categories" : "Kategori"}`}
                    activeLabel={hoveredChart1Label}
                    onHoverLabel={setHoveredChart1Label}
                    displayCurrency={displayCurrency}
                    fx={fx}
                    hideBalances={hideBalances}
                    isEn={isEn}
                    size={320}
                  />
                </div>

                <div className="h-full w-full flex-1 space-y-3 overflow-y-auto pr-2">
                  {categorySlices.map((s, idx) => {
                    const isHovered = hoveredChart1Label === s.label;
                    return (
                      <div
                        key={s.label}
                        onMouseEnter={() => setHoveredChart1Label(s.label)}
                        onMouseLeave={() => setHoveredChart1Label(null)}
                        className={`space-y-2 rounded-xl border px-4 py-3 transition-colors cursor-pointer ${
                          isHovered
                            ? "border-zinc-700 bg-zinc-800/70"
                            : "border-zinc-800/80 bg-[#0f131d] hover:bg-zinc-800/40"
                        }`}
                      >
                        <div className="flex items-center justify-between text-sm">
                          <div className="flex items-center gap-2.5">
                            <span className="w-6 font-mono text-xs text-zinc-500">
                              #{idx + 1}
                            </span>
                            <span
                              className="size-3 rounded-full shrink-0"
                              style={{ backgroundColor: s.color }}
                            />
                            <span className="font-semibold text-zinc-100">
                              {s.label}
                            </span>
                          </div>
                          <div className="flex items-center gap-4 font-mono">
                            <span className="text-zinc-300 text-xs sm:text-sm">
                              {formatCurrencyValue(
                                s.valueUsd,
                                displayCurrency,
                                fx,
                                hideBalances,
                                isEn
                              )}
                            </span>
                            <span className="w-16 text-right font-bold text-emerald-300 text-sm">
                              %{s.pct.toFixed(2)}
                            </span>
                          </div>
                        </div>
                        <div className="h-2.5 w-full overflow-hidden rounded-full bg-zinc-800/90">
                          <div
                            className="h-full rounded-full transition-all duration-500"
                            style={{
                              width: `${Math.min(100, Math.max(0, s.pct))}%`,
                              backgroundColor: s.color,
                            }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {expandedChartModal === "intra-category" && (
              <div className="flex h-full flex-col gap-5">
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-zinc-800/80 bg-[#0f131d] px-4 py-3 shrink-0">
                  <span className="text-xs sm:text-sm font-semibold text-zinc-300">
                    {isEn
                      ? "Select Category Bucket:"
                      : "Kategori Sepeti Seçin:"}
                  </span>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        setDeepDiveCategory("ALL");
                        setHoveredChart3Label(null);
                      }}
                      className={`rounded-lg px-3 py-1.5 text-xs font-mono font-semibold transition-all cursor-pointer border ${
                        deepDiveCategory === "ALL"
                          ? "border-emerald-500/50 bg-emerald-500/20 text-emerald-300"
                          : "border-zinc-800 bg-[#141822] text-zinc-400 hover:text-zinc-200"
                      }`}
                    >
                      {isEn ? "ALL Portfolio" : "TÜMÜ (Tüm Portföy)"}
                    </button>
                    {visibleCategories.map((c) => (
                      <button
                        key={c.id}
                        type="button"
                        onClick={() => {
                          setDeepDiveCategory(c.id);
                          setHoveredChart3Label(null);
                        }}
                        className={`rounded-lg px-3 py-1.5 text-xs font-mono font-semibold transition-all cursor-pointer border ${
                          deepDiveCategory === c.id
                            ? "border-emerald-500/50 bg-emerald-500/20 text-emerald-300"
                            : "border-zinc-800 bg-[#141822] text-zinc-400 hover:text-zinc-200"
                        }`}
                      >
                        {c.shortLabel} {isEn ? "Bucket" : "Sepeti"}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="flex flex-1 flex-col items-center gap-8 overflow-hidden lg:flex-row">
                  <div className="flex items-center justify-center p-4 shrink-0">
                    <SvgDonutChart
                      slices={
                        deepDiveCategory === "ALL"
                          ? allHoldingsDonutSlices
                          : deepDiveSlices
                      }
                      centerTopLabel={
                        deepDiveCategory === "ALL"
                          ? isEn
                            ? "Largest"
                            : "En Yüksek"
                          : isEn
                          ? `Within ${deepDiveCategory}`
                          : `${deepDiveCategory} İçi`
                      }
                      centerBottomLabel={
                        deepDiveCategory === "ALL"
                          ? topHolding
                            ? `${topHolding.ticker} %${topHolding.weightPct.toFixed(1)}`
                            : "—"
                          : `${deepDiveSlices.length} ${
                              isEn ? "Assets" : "Varlık"
                            }`
                      }
                      activeLabel={hoveredChart3Label}
                      onHoverLabel={setHoveredChart3Label}
                      displayCurrency={displayCurrency}
                      fx={fx}
                      hideBalances={hideBalances}
                      isEn={isEn}
                      size={320}
                    />
                  </div>

                  <div className="h-full w-full flex-1 space-y-2.5 overflow-y-auto pr-2">
                    {deepDiveSlices.length === 0 ? (
                      <p className="text-sm text-zinc-500 italic">
                        {deepDiveCategory === "ALL"
                          ? isEn
                            ? "No assets added yet."
                            : "Henüz ürün eklenmedi."
                          : isEn
                          ? `No assets in ${deepDiveCategory} category yet.`
                          : `${deepDiveCategory} kategorisinde henüz varlık bulunmuyor.`}
                      </p>
                    ) : (
                      deepDiveSlices.map((s, idx) => {
                        const isHovered = hoveredChart3Label === s.label;
                        return (
                          <div
                            key={s.label}
                            onMouseEnter={() => setHoveredChart3Label(s.label)}
                            onMouseLeave={() => setHoveredChart3Label(null)}
                            className={`space-y-1.5 rounded-xl border px-4 py-2.5 transition-colors cursor-pointer ${
                              isHovered
                                ? "border-zinc-700 bg-zinc-800/70"
                                : "border-zinc-800/80 bg-[#0f131d] hover:bg-zinc-800/40"
                            }`}
                          >
                            <div className="flex items-center justify-between text-sm">
                              <div className="flex items-center gap-2.5">
                                <span className="w-7 font-mono text-xs text-zinc-500">
                                  #{idx + 1}
                                </span>
                                <span
                                  className="size-3 rounded-full shrink-0"
                                  style={{ backgroundColor: s.color }}
                                />
                                <span className="font-mono font-bold text-zinc-100">
                                  {s.label}
                                </span>
                              </div>
                              <div className="flex items-center gap-4 font-mono">
                                <span className="text-xs sm:text-sm text-zinc-300">
                                  {formatCurrencyValue(
                                    s.valueUsd,
                                    displayCurrency,
                                    fx,
                                    hideBalances,
                                    isEn
                                  )}
                                </span>
                                <span className="w-16 text-right font-bold text-amber-300 text-sm">
                                  %{s.pct.toFixed(2)}
                                </span>
                              </div>
                            </div>
                            <div className="h-2 w-full overflow-hidden rounded-full bg-zinc-800/90">
                              <div
                                className="h-full rounded-full transition-all duration-500"
                                style={{
                                  width: `${Math.min(100, Math.max(0, s.pct))}%`,
                                  backgroundColor: s.color,
                                }}
                              />
                            </div>
                          </div>
                        );
                      })
                    )}
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Popup Bottom Navigation Bar (Previous / Next) */}
          {expandedChartModal && (
            <div className="flex items-center justify-between gap-4 border-t border-zinc-800/90 bg-[#0d111a] px-6 py-3.5 shrink-0">
              <button
                type="button"
                onClick={() => {
                  const idx = CHART_MODAL_ORDER.indexOf(expandedChartModal);
                  const prevIdx =
                    (idx - 1 + CHART_MODAL_ORDER.length) %
                    CHART_MODAL_ORDER.length;
                  setExpandedChartModal(CHART_MODAL_ORDER[prevIdx]);
                }}
                className="inline-flex items-center gap-1.5 rounded-xl border border-zinc-700/80 bg-[#141822] px-4 py-2 text-xs sm:text-sm font-semibold text-zinc-200 hover:border-emerald-500/40 hover:text-emerald-300 transition-all cursor-pointer"
              >
                <ChevronLeft className="size-4" />
                <span>{isEn ? "Previous" : "Önceki"}</span>
              </button>

              <span className="font-mono text-xs font-semibold text-zinc-400">
                {CHART_MODAL_ORDER.indexOf(expandedChartModal) + 1} /{" "}
                {CHART_MODAL_ORDER.length}
              </span>

              <button
                type="button"
                onClick={() => {
                  const idx = CHART_MODAL_ORDER.indexOf(expandedChartModal);
                  const nextIdx = (idx + 1) % CHART_MODAL_ORDER.length;
                  setExpandedChartModal(CHART_MODAL_ORDER[nextIdx]);
                }}
                className="inline-flex items-center gap-1.5 rounded-xl border border-zinc-700/80 bg-[#141822] px-4 py-2 text-xs sm:text-sm font-semibold text-zinc-200 hover:border-emerald-500/40 hover:text-emerald-300 transition-all cursor-pointer"
              >
                <span>{isEn ? "Next" : "Sonraki"}</span>
                <ChevronRight className="size-4" />
              </button>
            </div>
          )}
        </DialogContent>
      </Dialog>

      {/* Portrait Screenshot & Chart Summary Preview Modal */}
      <Dialog
        open={screenshotModalOpen}
        onOpenChange={(open) => setScreenshotModalOpen(open)}
      >
        <DialogContent className="sm:max-w-[540px] max-h-[94vh] flex flex-col border-zinc-800 bg-[#0d1017] p-4 sm:p-5 text-zinc-100 overflow-hidden">
          <DialogHeader className="shrink-0">
            <DialogTitle className="flex items-center gap-2 text-base font-bold text-zinc-100">
              <Camera className="size-4 text-emerald-400" />
              <span>
                {isEn
                  ? "Portrait Chart Screenshot & Summary"
                  : "Dikey Grafik Ekran Görüntüsü & Özet Kartı"}
              </span>
            </DialogTitle>
            <DialogDescription className="text-xs text-zinc-400">
              {hideBalances
                ? isEn
                  ? "Privacy mode active: only percentage growth & relative summary metrics are included."
                  : "Gizlilik modu aktif: yalnızca yüzdesel büyüme ve % özet verileri yer alır."
                : isEn
                ? `Balances visible: includes ${displayCurrency} net change, percentage return, and period summary.`
                : `Bakiyeler açık: ${displayCurrency} cinsinden net değişim, % getiri ve dönem özeti yer alır.`}
            </DialogDescription>
          </DialogHeader>

          <div className="my-2 flex-1 overflow-y-auto flex items-center justify-center rounded-xl border border-zinc-800/80 bg-[#07090e] p-2">
            {screenshotDataUrl && (
              <img
                src={screenshotDataUrl}
                alt={
                  isEn
                    ? "Portfolio Portrait Screenshot"
                    : "Portföy Dikey Ekran Görüntüsü"
                }
                className="max-h-[68vh] w-auto rounded-lg object-contain shadow-2xl"
              />
            )}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-zinc-800/80 shrink-0">
            <span className="font-mono text-[11px] text-zinc-500 truncate max-w-[210px]">
              {screenshotFileName}
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleCopyScreenshotImage}
                className="inline-flex items-center gap-1.5 rounded-xl border border-zinc-700/80 bg-[#141822] px-3.5 py-2 text-xs font-semibold text-zinc-200 hover:border-emerald-500/40 hover:text-emerald-300 transition-all cursor-pointer"
              >
                {copiedScreenshot ? (
                  <>
                    <Check className="size-3.5 text-emerald-400" />
                    <span className="text-emerald-300">
                      {isEn ? "Copied!" : "Kopyalandı!"}
                    </span>
                  </>
                ) : (
                  <>
                    <Copy className="size-3.5 text-zinc-400" />
                    <span>{isEn ? "Copy Image" : "Resmi Kopyala"}</span>
                  </>
                )}
              </button>
              <button
                type="button"
                onClick={handleDownloadScreenshotAgain}
                className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-500/50 bg-emerald-500/20 px-4 py-2 text-xs font-semibold text-emerald-200 hover:bg-emerald-500/30 transition-all cursor-pointer"
              >
                <Download className="size-3.5 text-emerald-300" />
                <span>{isEn ? "Download PNG" : "PNG İndir"}</span>
              </button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
