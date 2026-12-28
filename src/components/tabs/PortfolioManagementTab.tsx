"use client";

import * as React from "react";
import { usePhoneLayout } from "@/lib/use-phone-layout";
import { PhoneHoldingList } from "@/components/PortfolioPhone";
import { AllocationBar } from "@/components/portfolio/AllocationBar";
import { HoldingsTable } from "@/components/portfolio/HoldingsTable";
import { PhoneTradeButtons, ValueHeader } from "@/components/portfolio/ValueHeader";
import { localizeError } from "@/lib/member-lang";
import {
  BALANCE_COIN,
  SettleBox,
  settleAmount,
  settleState,
  useSettlePreference,
} from "@/components/portfolio/SettleBox";
import { autoSyncLabel, useAutoSync } from "@/lib/use-auto-sync";
import {
  Wallet,
  Plus,
  Minus,
  Pencil,
  Trash2,
  Eye,
  EyeOff,
  PieChart,
  Layers,
  TrendingDown,
  Search,
  AlertTriangle,
  Loader2,
  Calendar,
  ArrowUpDown,
  Check,
  X,
  Camera,
  Download,
  Copy,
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
  PortfolioHistoryPoint,
  PortfolioHistorySummary,
} from "@/app/api/portfolio/history/route";
import { useLanguage } from "@/lib/i18n";
import limits from "../../../scripts/gate/limits.json";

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
  /** US-233: üyenin bakiye hareketi olan işleminde karşı taraftaki coin */
  linked?: string;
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

/** US-236: üyenin tek birimi USDT; sahip ve :3000 USD / EUR / TRY kullanır. */
type DisplayCurrency = "USD" | "EUR" | "TRY" | "USDT";

/** US-178: üye portföyünde 1 USDT kabul edilen stabil coinler; USDC yalnızca eski kayıtlarda kalır. */
const MEMBER_STABLES = new Set(["USDT", "USDC"]);

/** Yüzdeleri tek ondalığa yuvarlar; toplam tam 100 kalır (artan pay en büyük kalanlara). */
function toPercentShares(values: number[]): number[] {
  const total = values.reduce((a, b) => a + b, 0);
  if (total <= 0) return values.map(() => 0);
  const exact = values.map((v) => (v / total) * 1000);
  const shares = exact.map(Math.floor);
  const order = exact.map((v, i) => i).sort((a, b) => exact[b] - shares[b] - (exact[a] - shares[a]));
  const missing = 1000 - shares.reduce((a, b) => a + b, 0);
  for (let i = 0; i < missing; i++) shares[order[i]] += 1;
  return shares.map((v) => v / 10);
}
type HistoryRange = "1W" | "1M" | "3M" | "6M" | "1Y" | "2Y" | "ALL";
const HISTORY_RANGE_DAYS: Record<Exclude<HistoryRange, "ALL">, number> = {
  "1W": 7,
  "1M": 30,
  "3M": 90,
  "6M": 180,
  "1Y": 365,
  "2Y": 730,
};

const HISTORY_RANGE_OPTIONS: Array<{
  id: HistoryRange;
  labelEn: string;
  labelTr: string;
}> = [
  { id: "1W", labelEn: "1W", labelTr: "1H" },
  { id: "1M", labelEn: "1M", labelTr: "1A" },
  { id: "3M", labelEn: "3M", labelTr: "3A" },
  { id: "6M", labelEn: "6M", labelTr: "6A" },
  { id: "1Y", labelEn: "1Y", labelTr: "1Y" },
  { id: "2Y", labelEn: "2Y", labelTr: "2Y" },
  { id: "ALL", labelEn: "All", labelTr: "Tümü" },
];

/**
 * Grafik noktaları kendi gününün kuruyla önceden çevrilir; grafik ve
 * ekran görüntüsü bu birim kur ile yalnızca para birimi simgesini ekler.
 */
const UNIT_FX: LiveFxRates = {
  eurUsd: 1,
  usdTry: 1,
  eurTry: 1,
  btcUsd: 0,
  updatedAt: "",
};

function toDisplayPoint(
  p: PortfolioHistoryPoint,
  currency: DisplayCurrency
): PortfolioHistoryPoint {
  const rate =
    currency === "EUR" ? 1 / p.eurUsd : currency === "TRY" ? p.usdTry : 1;
  return {
    ...p,
    totalUsd: p.totalUsd * rate,
    cryptoUsd: p.cryptoUsd * rate,
    cashUsd: p.cashUsd * rate,
    stocksUsd: p.stocksUsd * rate,
    commoditiesUsd: p.commoditiesUsd * rate,
    bistUsd: p.bistUsd * rate,
  };
}

function formatLastSync(iso: string | null, isEn: boolean): string {
  if (!iso) return "—";
  const d = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, "0");
  const time = `${pad(d.getHours())}:${pad(d.getMinutes())}`;
  if (isEn) {
    const month = d.toLocaleString("en-GB", { month: "short" }).slice(0, 3);
    return `${d.getDate()} ${month} ${d.getFullYear()} ${time}`;
  }
  return `${pad(d.getDate())}.${pad(d.getMonth() + 1)}.${d.getFullYear()} ${time}`;
}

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
      "border-blue-500/40 bg-blue-500/12 text-blue-300",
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

// US-212: telefonda TR seçiliyken kullanılan kısa kategori adları
const TR_SHORT_CATEGORY: Record<string, string> = {
  ALL: "Tümü",
  CRYPTO: "Kripto",
  CASH: "Nakit",
  STOCKS: "ABD",
  BIST: "BIST",
  COMMODITIES: "Emtia",
};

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
): { val: number; symbol: string; suffix: string } {
  if (currency === "USDT") {
    return { val: amountUsd, symbol: "", suffix: ` ${currency}` };
  }
  const eurUsd = fx?.eurUsd || 1.1248;
  const usdTry = fx?.usdTry || 49.47;
  if (currency === "EUR") {
    return { val: eurUsd > 0 ? amountUsd / eurUsd : 0, symbol: "€", suffix: "" };
  }
  if (currency === "TRY") {
    return { val: amountUsd * usdTry, symbol: "₺", suffix: "" };
  }
  return { val: amountUsd, symbol: "$", suffix: "" };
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
  const { val, symbol, suffix } = convertUsdToDisplay(amountUsd, currency, fx);
  const absVal = Math.abs(val);
  const sign = val < 0 ? "-" : "";

  return `${sign}${symbol}${absVal.toLocaleString(isEn ? "en-US" : "tr-TR", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}${suffix}`;
}

function formatCompactAxisCurrency(
  amountUsd: number,
  currency: DisplayCurrency,
  fx: LiveFxRates | null,
  hideBalances = false
): string {
  if (hideBalances) return "••••";
  const { val, symbol, suffix } = convertUsdToDisplay(amountUsd, currency, fx);
  if (Math.abs(val) >= 1_000_000) {
    return `${symbol}${(val / 1_000_000).toFixed(2)}M${suffix}`;
  }
  if (Math.abs(val) >= 1_000) {
    return `${symbol}${(val / 1_000).toFixed(1)}k${suffix}`;
  }
  return `${symbol}${val.toFixed(0)}${suffix}`;
}

function formatUnitPrice(
  priceUsd: number,
  currency: DisplayCurrency,
  fx: LiveFxRates | null,
  isEn = true
): string {
  if (!priceUsd || priceUsd <= 0) return "—";
  const { val, symbol, suffix } = convertUsdToDisplay(priceUsd, currency, fx);
  const locale = isEn ? "en-US" : "tr-TR";

  if (val >= 100) {
    return `${symbol}${val.toLocaleString(locale, {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    })}${suffix}`;
  }
  if (val >= 1) {
    return `${symbol}${val.toLocaleString(locale, {
      minimumFractionDigits: 2,
      maximumFractionDigits: 4,
    })}${suffix}`;
  }
  return `${symbol}${val.toLocaleString(locale, {
    minimumFractionDigits: 4,
    maximumFractionDigits: 6,
  })}${suffix}`;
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
  displayCurrency: DisplayCurrency;
  fx: LiveFxRates | null;
  /** US-206: dağılım tutarları USD'dir; gerçek kurla çevrilir. */
  liveFx: LiveFxRates | null;
  hideBalances: boolean;
  memberMode: boolean;
  /** Dağılım satırları; `name` görselde yazılan kısa addır, `valueUsd` USD'dir. */
  allocationItems: Array<{ name: string; pct: number; valueUsd: number; color: string }>;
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
    displayCurrency,
    fx,
    liveFx,
    hideBalances,
    memberMode,
    allocationItems,
    isEn,
  } = opts;

  // US-206: EN "59.2%", TR "%59.2"
  const pctText = (v: number, digits: number, signed = false) => {
    const sign = v < 0 && (signed || Number(v.toFixed(digits)) !== 0) ? "-" : signed ? "+" : "";
    const abs = Math.abs(v).toFixed(digits);
    return isEn ? `${sign}${abs}%` : `${sign}%${abs}`;
  };
  const tradeNote = isEn ? "Includes purchases and sales" : "Alım ve satışlar dahil";

  const isPositive = periodStats.changePct >= 0;
  const accentColor = isPositive ? "#1ECB85" : "#E03B42";
  const accentSoftBg = isPositive
    ? "rgba(30, 203, 133, 0.14)"
    : "rgba(224, 59, 66, 0.14)";
  const accentBorder = isPositive
    ? "rgba(30, 203, 133, 0.42)"
    : "rgba(224, 59, 66, 0.42)";

  // 1. Portrait Background (VSF Trade v1.3 Midnight Navy #0C0F16 -> #090C12)
  const bgGrad = ctx.createLinearGradient(0, 0, 0, logicalHeight);
  bgGrad.addColorStop(0, "#0C0F16");
  bgGrad.addColorStop(0.5, "#0D1119");
  bgGrad.addColorStop(1, "#090C12");
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, logicalWidth, logicalHeight);

  // VSF Tech Green top accent bar
  ctx.fillStyle = "#1ECB85";
  ctx.fillRect(0, 0, logicalWidth, 3.5);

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
    isPositive ? "rgba(30, 203, 133, 0.14)" : "rgba(224, 59, 66, 0.14)"
  );
  glowGrad.addColorStop(1, "rgba(12, 15, 22, 0)");
  ctx.fillStyle = glowGrad;
  ctx.fillRect(0, 0, logicalWidth, 320);

  // Outer Frame Border
  drawRoundedRectPath(ctx, 10, 10, logicalWidth - 20, logicalHeight - 20, 18);
  ctx.strokeStyle = "rgba(30, 39, 56, 0.9)";
  ctx.lineWidth = 1.2;
  ctx.stroke();

  // 2. Header Row (Official VSF Trade 3+2 Bare Green Brandmark + Bold White Wordmark + Category Pill)
  {
    const logoScale = 0.056; // 288 * 0.056 = 16.1px cap-height match with 20px Plus Jakarta Sans
    const logoOx = 22;
    const logoOy = 23.5;
    const drawPoly = (pts: [number, number][]) => {
      ctx.beginPath();
      pts.forEach(([px, py], i) => {
        const sx = logoOx + px * logoScale;
        const sy = logoOy + py * logoScale;
        if (i === 0) ctx.moveTo(sx, sy);
        else ctx.lineTo(sx, sy);
      });
      ctx.closePath();
      ctx.fill();
    };
    ctx.fillStyle = "#1ECB85";
    drawPoly([[225.2, 112], [315.2, 112], [276.8, 183.6], [172.2, 210.8]]);
    drawPoly([[156, 241], [260.6, 213.8], [209.5, 309.1], [105, 336.3]]);
    drawPoly([[88.8, 366.5], [193.3, 339.3], [160.8, 400], [70.8, 400]]);
    drawPoly([[351.2, 112], [441.2, 112], [356, 271], [251.4, 298.2]]);
    drawPoly([[235.2, 328.4], [339.8, 301.2], [286.8, 400], [196.8, 400]]);

    ctx.fillStyle = "#ffffff";
    ctx.font = "800 20px 'Plus Jakarta Sans', system-ui, -apple-system, sans-serif";
    ctx.textAlign = "left";
    ctx.fillText("VSF Trade", 53, 45);
  }

  const catLabel = memberMode
    ? isEn
      ? "CRYPTO PORTFOLIO"
      : "KRİPTO PORTFÖY"
    : categoryFilter === "ALL"
      ? isEn
        ? "ALL PORTFOLIO"
        : "TÜM PORTFÖY"
      : categoryFilter;
  const modePillText = catLabel;

  ctx.font = "700 10px 'JetBrains Mono', ui-monospace, SFMono-Regular, Menlo, monospace";
  const pillW = Math.min(250, Math.max(110, ctx.measureText(modePillText).width + 22));
  drawRoundedRectPath(ctx, logicalWidth - 26 - pillW, 25, pillW, 26, 7);
  ctx.fillStyle = "#131824";
  ctx.fill();
  ctx.strokeStyle = "#1E2738";
  ctx.stroke();

  ctx.fillStyle = "#e2e8f0";
  ctx.textAlign = "center";
  ctx.fillText(modePillText, logicalWidth - 26 - pillW / 2, 41.5);

  // Subtle divider line below brand header
  ctx.strokeStyle = "rgba(30, 39, 56, 0.85)";
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(26, 59);
  ctx.lineTo(logicalWidth - 26, 59);
  ctx.stroke();

  // Title & Active Date Range Subtitle
  ctx.textAlign = "left";
  ctx.fillStyle = "#f8fafc";
  ctx.font = "700 15.5px 'Plus Jakarta Sans', system-ui, -apple-system, sans-serif";
  ctx.fillText(
    isEn
      ? "Portfolio Growth & Performance Summary"
      : "Portföy Büyüme & Performans Özeti",
    26,
    80
  );

  const dateRangeLabel = `${formatShortTrDate(
    periodStats.startDate,
    isEn
  )} – ${formatShortTrDate(periodStats.endDate, isEn)}`;
  ctx.fillStyle = "#94a3b8";
  ctx.font = "500 11px 'JetBrains Mono', ui-monospace, SFMono-Regular, Menlo, monospace";
  ctx.fillText(dateRangeLabel, 26, 98);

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
  const changeLabel = `${isEn ? "VALUE CHANGE" : "DEĞER DEĞİŞİMİ"}${
    hideBalances ? "" : ` (${displayCurrency})`
  }`;
  ctx.fillText(changeLabel, 42, heroY + 24);
  const changeLabelW = ctx.measureText(changeLabel).width;
  ctx.fillStyle = "#71717a";
  ctx.font = "500 9px system-ui, -apple-system, sans-serif";
  ctx.fillText(tradeNote, 42 + changeLabelW + 8, heroY + 24);

  const signedPctStr = pctText(periodStats.changePct, 2, true);

  if (hideBalances) {
    // Privacy mode: Hero shows ONLY large percentage return (zero currency symbols, zero masks)
    ctx.fillStyle = accentColor;
    ctx.font = "bold 36px ui-monospace, SFMono-Regular, Menlo, monospace";
    ctx.fillText(signedPctStr, 42, heroY + 66);

    // Right badge: Period High % & Low %
    const rightBadgeText = `${isEn ? "Peak" : "Zirve"}: ${pctText(
      periodStats.highPct,
      2,
      true
    )}`;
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
      UNIT_FX,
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
        UNIT_FX,
        false,
        isEn
      )}  →  ${formatCurrencyValue(
        periodStats.endVal,
        displayCurrency,
        UNIT_FX,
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
    const padRight = displayCurrency === "USDT" ? 80 : 68;
    const padTop = chartBoxY + 20;
    const padBottom = 32;
    const plotW = chartBoxW - 16 - padRight;
    const plotH = chartBoxH - 20 - padBottom;
    const rightAxisX = padLeft + plotW;

    const values = pts.map((p) => p.totalUsd);
    const minVal = Math.min(...values);
    const maxVal = Math.max(...values);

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
    const getY = (val: number) =>
      padTop + plotH - ((safeLog(val) - effLogMin) / effLogRange) * plotH;

    const baseStartVal = Math.max(1e-9, pts[0].totalUsd);

    // 4 Y-axis grid levels
    const yTicks = [0, 0.33, 0.66, 1].map((t) => {
      const v = Math.pow(10, effLogMin + effLogRange * t);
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
        axisLabel = pctText(relPct, 1, true);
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

    // Area gradient
    const areaGrad = ctx.createLinearGradient(0, padTop, 0, padTop + plotH);
    if (isPositive) {
      areaGrad.addColorStop(0, "rgba(30, 203, 133, 0.32)");
      areaGrad.addColorStop(0.7, "rgba(30, 203, 133, 0.06)");
      areaGrad.addColorStop(1, "rgba(30, 203, 133, 0.0)");
    } else {
      areaGrad.addColorStop(0, "rgba(224, 59, 66, 0.32)");
      areaGrad.addColorStop(0.7, "rgba(224, 59, 66, 0.06)");
      areaGrad.addColorStop(1, "rgba(224, 59, 66, 0.0)");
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
      ? "rgba(30, 203, 133, 0.28)"
      : "rgba(224, 59, 66, 0.28)";
    ctx.fill();

    ctx.beginPath();
    ctx.arc(lastX, lastY, 3.2, 0, Math.PI * 2);
    ctx.fillStyle = accentColor;
    ctx.fill();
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
          title: isEn ? "Value Change (%)" : "Değer Değişimi (%)",
          value: signedPctStr,
          sub: `${formatShortTrDate(
            periodStats.startDate,
            isEn
          )} → ${formatShortTrDate(periodStats.endDate, isEn)}`,
          valueColor: accentColor,
        },
        {
          title: isEn ? "Period Peak (High %)" : "Dönem Zirvesi (High %)",
          value: pctText(periodStats.highPct, 2, true),
          sub: formatShortTrDate(periodStats.highDate, isEn) || "—",
          valueColor: "#1ECB85",
        },
        {
          title: isEn ? "Period Trough (Low %)" : "Dönem Dibi (Low %)",
          value: pctText(periodStats.lowPct, 2, true),
          sub: formatShortTrDate(periodStats.lowDate, isEn) || "—",
          valueColor: "#fb7185",
        },
        {
          title: isEn ? "HIGH / LOW SPREAD" : "ZİRVE / DİP FARKI",
          value: pctText(spreadPct, 2),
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
            UNIT_FX,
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
            UNIT_FX,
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
            UNIT_FX,
            false,
            isEn
          ),
          sub: formatShortTrDate(periodStats.highDate, isEn) || "—",
          valueColor: "#1ECB85",
        },
        {
          title: isEn ? "Period Low" : "Dönem Dibi (Low)",
          value: formatCurrencyValue(
            periodStats.lowVal,
            displayCurrency,
            UNIT_FX,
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

    // US-206: gizli moddaki değişim kartında da aynı not
    if (hideBalances && idx === 0) {
      ctx.textAlign = "right";
      ctx.font = "500 8.5px system-ui, -apple-system, sans-serif";
      ctx.fillText(tradeNote, x + cardW - 10, y + 37);
    }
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
    memberMode
      ? isEn
        ? "TOP HOLDINGS"
        : "EN BÜYÜK VARLIKLAR"
      : isEn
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

  const nonZeroSlices = allocationItems.filter((s) => s.pct > 0);
  let curBarX = barX;
  nonZeroSlices.forEach((s) => {
    const segW = Math.max(2, (s.pct / 100) * barW);
    ctx.fillStyle = s.color;
    ctx.fillRect(curBarX, barY, Math.min(segW, barX + barW - curBarX), barH);
    curBarX += segW;
  });

  // 2-row x 3-column grid (categories, or top 5 coins + Other for members) — zero horizontal overflow
  const cols = 3;
  const colW = (allocBoxW - 28) / cols;
  allocationItems.forEach((s, idx) => {
    const col = idx % cols;
    const row = Math.floor(idx / cols);
    const itemX = allocBoxX + 14 + col * colW;
    const itemY = barY + barH + 17 + row * 18;

    ctx.fillStyle = s.color;
    ctx.beginPath();
    ctx.arc(itemX + 4, itemY - 3.5, 3.5, 0, Math.PI * 2);
    ctx.fill();

    const amount = hideBalances
      ? ""
      : ` (${formatCompactAxisCurrency(s.valueUsd, displayCurrency, liveFx, false)})`;
    const detail = ` ${pctText(s.pct, 1)}${amount}`;
    // Sığmayan satır önce küçültülür (en az 8px), sonra ad kısaltılır
    const maxW = colW - 15;
    const setItemFont = (size: number) => {
      ctx.font = `600 ${size}px ui-monospace, SFMono-Regular, Menlo, monospace`;
    };
    let itemText = `${s.name}${detail}`;
    let size = 9.5;
    setItemFont(size);
    while (size > 8 && ctx.measureText(itemText).width > maxW) setItemFont((size -= 0.5));
    for (let len = s.name.length - 1; len >= 3 && ctx.measureText(itemText).width > maxW; len--) {
      itemText = `${s.name.slice(0, len)}…${detail}`;
    }

    ctx.fillStyle = "#d4d4d8";
    ctx.textAlign = "left";
    ctx.fillText(itemText, itemX + 11, itemY, colW - 15);
  });

  // Timestamp footer inside bottom-right of the allocation box
  ctx.textAlign = "right";
  ctx.fillStyle = "#64748b";
  ctx.font = "500 9.5px 'JetBrains Mono', ui-monospace, SFMono-Regular, Menlo, monospace";
  ctx.fillText(
    `© ${new Date().getFullYear()} VSF Trade${memberMode ? " · vsftrade.com" : ""} • ${new Date()
      .toISOString()
      .slice(0, 10)}`,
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
  enableWheelZoom?: boolean;
  onVisibleRangeChange?: (visiblePts: PortfolioHistoryPoint[]) => void;
}) {
  const phone = usePhoneLayout();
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

  const previousSeries = React.useRef<{ length: number; last: string } | null>(null);

  React.useEffect(() => {
    const prev = previousSeries.current;
    const last = allPoints[allPoints.length - 1]?.date ?? "";
    previousSeries.current = { length: allPoints.length, last };
    // US-157: otomatik turla yeni gün eklendiğinde kullanıcının yakınlaştırması korunur
    if (prev && prev.last && last > prev.last && allPoints.length > prev.length) {
      const added = allPoints.length - prev.length;
      setViewRange((view) =>
        view.end >= prev.length - 1
          ? { start: view.start + added, end: view.end + added }
          : view
      );
      return;
    }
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

  // US-212: telefonda grafik ölçeklenmez; etiketler okunur kalır
  const width = Math.max(phone ? 260 : 360, containerWidth);
  const padLeft = 16;
  // US-234: üyede eksen etiketi birim taşır
  const memberUnit = displayCurrency === "USDT";
  const padRight = memberUnit ? 90 : 78;
  const padTop = 18;
  const padBottom = 38;
  const plotW = Math.max(100, width - padLeft - padRight);
  const plotH = Math.max(120, height - padTop - padBottom);
  const rightAxisX = padLeft + plotW;

  const values = visiblePoints.map((p) => p.totalUsd);
  const minVal = Math.min(...values);
  const maxVal = Math.max(...values);

  // Logarithmic scale parameters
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
  const getY = (val: number) =>
    padTop + plotH - ((safeLog(val) - effLogMin) / effLogRange) * plotH;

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

  // Right Y-axis ticks (4 levels, logarithmic)
  const yTicks = [0, 0.33, 0.66, 1].map((t) => {
    const v = Math.pow(10, effLogMin + effLogRange * t);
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
  const hoveredX = hoverIdx !== null ? getX(hoverIdx) : 0;
  const hoveredY =
    hoverIdx !== null && hoveredPoint ? getY(hoveredPoint.totalUsd) : 0;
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
      {/* US-224/225: yalnızca yakınlaştırılmışken "Sıfırla" */}
      <div className="absolute top-0 left-0 z-10 text-[11px]">
        {isCustomZoom && (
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
        )}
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
              textAnchor={
                // US-212: telefonda uçtaki tarihler kırpılmaz
                idx === 0 ? "start" : phone && idx === visiblePoints.length - 1 ? "end" : "middle"
              }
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
          {/* US-234: üyede portföy yalnızca kriptodur; döküm toplamı yineler ve birimle sığmaz */}
          {!memberUnit && (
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
              <strong className="text-blue-300">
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
          )}
        </div>
      )}
    </div>
  );
}

export function PortfolioManagementTab({
  memberMode = false,
}: {
  /** US-173: yalnızca kripto; nakit, diğer kategoriler ve yenileme görünmez */
  memberMode?: boolean;
} = {}) {
  const { isEn } = useLanguage();
  const phone = usePhoneLayout();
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

  const [displayCurrency, setDisplayCurrency] = React.useState<DisplayCurrency>(memberMode ? "USDT" : "USD");
  const [hideBalances, setHideBalances] = React.useState<boolean>(false);
  const [excludeCash, setExcludeCash] = React.useState<boolean>(false);

  const [isLoadingHoldings, setIsLoadingHoldings] =
    React.useState<boolean>(true);
  const [isLoadingPrices, setIsLoadingPrices] = React.useState<boolean>(false);
  const [isLoadingHistory, setIsLoadingHistory] =
    React.useState<boolean>(true);
  const [errorMsg, setErrorMsg] = React.useState<string | null>(null);
  const [lastSyncedAt, setLastSyncedAt] = React.useState<string | null>(null);
  const [unsyncedAssets, setUnsyncedAssets] = React.useState<string[]>([]);
  const [isRefreshing, setIsRefreshing] = React.useState<boolean>(false);

  // Filters & Sorting for Table
  const [categoryFilter, setCategoryFilter] = React.useState<string>("ALL");
  const [searchQuery, setSearchQuery] = React.useState<string>("");
  const [sortBy, setSortBy] = React.useState<"weight" | "pnl" | "ticker">(
    "weight"
  );

  // Deep-dive chart category selector & interactive donut hover states
  const [hoveredChart1Label, setHoveredChart1Label] = React.useState<
    string | null
  >(null);
  const [hoveredChart3Label, setHoveredChart3Label] = React.useState<
    string | null
  >(null);
  const [chartVisiblePoints, setChartVisiblePoints] = React.useState<
    PortfolioHistoryPoint[]
  >([]);
  const [screenshotModalOpen, setScreenshotModalOpen] =
    React.useState<boolean>(false);
  const [screenshotDataUrl, setScreenshotDataUrl] = React.useState<string>("");
  // US-206: yalnızca görselin gizliliği; sayfadaki gizle/göster durumunu değiştirmez
  const [screenshotHidden, setScreenshotHidden] = React.useState<boolean>(false);
  const [screenshotFileName, setScreenshotFileName] =
    React.useState<string>("");
  const [copyFailed, setCopyFailed] = React.useState<boolean>(false);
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

  // US-233: yalnızca üye; sahibin EUR/TRY nakit kutusundan ayrıdır
  const [settlePreference, setSettlePreference] = useSettlePreference();

  const fetchPortfolioAndLivePrices = React.useCallback(
    async (silent = false, quiet = false) => {
      // quiet: otomatik tur sonrası okuma; yükleniyor ekranı ve hata mesajı yok
      try {
        if (!silent) setIsLoadingHoldings(true);
        if (!quiet) {
          setIsLoadingPrices(true);
          setIsLoadingHistory(true);
          setErrorMsg(null);
        }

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
          fetch("/api/portfolio/prices?source=db", { cache: "no-store" }),
          fetch("/api/portfolio/history", { cache: "no-store" }),
        ]);

        const complete = pricesRes.ok && historyRes.ok;
        if (pricesRes.ok) {
          const pricesData = await pricesRes.json();
          if (pricesData.prices) setPrices(pricesData.prices);
          if (pricesData.fx) setFx(pricesData.fx);
          setLastSyncedAt(pricesData.lastSyncedAt ?? null);
          setUnsyncedAssets(pricesData.unsynced ?? []);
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
        return complete;
      } catch (err) {
        if (quiet) return false;
        setErrorMsg(
          err instanceof Error
            ? err.message
            : isEn
            ? "An error occurred while loading data."
            : "Veriler yüklenirken hata oluştu."
        );
        return false;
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

  const autoSync = useAutoSync(
    React.useCallback(() => {
      void fetchPortfolioAndLivePrices(true, true);
    }, [fetchPortfolioAndLivePrices])
  );
  const autoLabel = autoSyncLabel(autoSync, isEn);

  // US-159: yalnızca DB'den yeniden okur; dış kaynaktan çekmek otomatik turun işidir
  const handleRefresh = React.useCallback(async () => {
    setIsRefreshing(true);
    setErrorMsg(null);
    const ok = await fetchPortfolioAndLivePrices(true, true);
    if (!ok) setErrorMsg(isEn ? "Refresh failed." : "Yenileme başarısız.");
    setIsRefreshing(false);
  }, [fetchPortfolioAndLivePrices, isEn]);

  // "Exclude Cash" toggle: hide CASH category from all totals, charts, history and table
  const visibleCategories = React.useMemo(
    () =>
      memberMode
        ? CATEGORIES.filter((c) => c.id === "CRYPTO")
        : excludeCash
        ? CATEGORIES.filter((c) => c.id !== "CASH")
        : CATEGORIES,
    [excludeCash, memberMode]
  );

  React.useEffect(() => {
    if (!excludeCash) return;
    setCategoryFilter((prev) => (prev === "CASH" ? "ALL" : prev));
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

  React.useEffect(() => {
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

  // Her nokta kendi gününün kuruyla seçili para birimine çevrilir
  const fullDisplayPoints = React.useMemo(
    () => fullCategoryHistoryPoints.map((p) => toDisplayPoint(p, displayCurrency)),
    [fullCategoryHistoryPoints, displayCurrency]
  );

  // Visible range; data shorter than the range is shown in full
  const visibleHistoryPoints = React.useMemo(
    () =>
      historyRange === "ALL"
        ? fullDisplayPoints
        : fullDisplayPoints.slice(-HISTORY_RANGE_DAYS[historyRange]),
    [fullDisplayPoints, historyRange]
  );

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
        endVal: convertUsdToDisplay(selectedCategoryLiveUsd, displayCurrency, fx).val,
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
  }, [activeChartPoints, historySummary, selectedCategoryLiveUsd, displayCurrency, fx]);

  // US-178: üye dağılımı — BTC/ETH, altcoin, stabil coin
  const allocation = React.useMemo(() => {
    const sum = (match: (ticker: string) => boolean) =>
      enrichedHoldings
        .filter((h) => match(h.ticker.toUpperCase()))
        .reduce((acc, h) => acc + h.valueUsd, 0);
    const isMajor = (t: string) => t === "BTC" || t === "ETH";
    const [major, alt, stable] = toPercentShares([
      sum(isMajor),
      sum((t) => !isMajor(t) && !MEMBER_STABLES.has(t)),
      sum((t) => MEMBER_STABLES.has(t)),
    ]);
    return [
      { label: "BTC/ETH", pct: major, color: "#10b981", bar: "bg-emerald-500", text: "text-emerald-300" },
      { label: "Altcoin", pct: alt, color: "#f59e0b", bar: "bg-amber-500/90", text: "text-amber-300" },
      { label: isEn ? "Stablecoin" : "Stabil coin", pct: stable, color: "#3b82f6", bar: "bg-blue-500", text: "text-blue-300" },
    ];
  }, [enrichedHoldings, isEn]);

  const totalLots = holdings.reduce((acc, h) => acc + (h.transactions?.length || 0), 0);
  const stableNote = isEn
    ? "Besides VSF Charts coins, only USDT can be added."
    : "VSF Charts coinlerine ek olarak yalnızca USDT eklenebilir.";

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

  /** halka 2 tek filtreyi (dağılım çubuğu) izler */
  const deepDiveCategory = categoryFilter as "ALL" | PortfolioHolding["category"];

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

  const usdtBalance = Number(holdings.find((h) => h.ticker === BALANCE_COIN)?.quantity) || 0;

  // US-233: tutar ekran biriminden bağımsız, gönderilen USDT birim fiyatıyla hesaplanır
  const amountOf = (quantity: string, displayPrice: string) =>
    settleAmount(
      Number(quantity.replace(",", ".")),
      convertDisplayToUsd(Number(displayPrice.replace(",", ".")), displayCurrency, fx)
    );
  const buySettles = memberMode && !editingItem && normalizedFormTicker !== BALANCE_COIN;
  const buySettleAmount = buySettles ? amountOf(formQuantity, formAvgCost) : 0;
  const buySettle = buySettles ? settleState(settlePreference, "buy", usdtBalance, buySettleAmount) : null;
  const sellSettles =
    memberMode && selectedSellHolding !== null && selectedSellHolding.ticker.toUpperCase() !== BALANCE_COIN;
  const sellSettleAmount = sellSettles && !sellPreview?.exceeds ? amountOf(sellQuantity, sellPrice) : 0;
  const sellSettle = sellSettles ? settleState(settlePreference, "sell", usdtBalance, sellSettleAmount) : null;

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
          settle: sellSettle?.settle,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setSellError(
          (data.error && localizeError(data.error)) ||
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
        { method: "DELETE", headers: { "Content-Type": "application/json" } }
      );
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setLotModalWarning(
          (data.error && localizeError(data.error)) ||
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
      if (!res.ok && memberMode) {
        window.alert(localizeError((await res.json().catch(() => null))?.error ?? (isEn ? "Update failed." : "Güncellenemedi.")));
      }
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

    // US-233: neden kutuda yazılıdır; kısmi düşme yapılmaz
    if (buySettle?.short) return;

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
            (data.error && localizeError(data.error)) ||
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
            settle: buySettle?.settle,
          }),
        });
        const data = await res.json();
        if (!res.ok) {
          setFormError(
            (data.error && localizeError(data.error)) ||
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
        headers: { "Content-Type": "application/json" },
      });
      if (!res.ok && memberMode) {
        window.alert(localizeError((await res.json().catch(() => null))?.error ?? (isEn ? "Delete failed." : "Silinemedi.")));
      }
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

  const isPeriodPositive = periodStats.changeUsd >= 0;

  const renderPortfolioScreenshot = (hidden: boolean) => {
    // US-206: üyede en büyük 5 coin + Diğer; diğerlerinde kategori (filtre varsa yalnızca o kategori)
    let allocationItems: Array<{ name: string; pct: number; valueUsd: number; color: string }>;
    if (memberMode) {
      const held = allHoldingsSorted.filter((h) => h.valueUsd > 0);
      const rest = held.slice(5);
      const rows = [
        ...held.slice(0, 5).map((h) => ({ name: h.label, valueUsd: h.valueUsd, color: h.color })),
        ...(rest.length > 0
          ? [
              {
                name: isEn ? "Other" : "Diğer",
                valueUsd: rest.reduce((acc, h) => acc + h.valueUsd, 0),
                color: "#475569",
              },
            ]
          : []),
      ];
      const shares = toPercentShares(rows.map((r) => r.valueUsd));
      allocationItems = rows.map((r, i) => ({ ...r, pct: shares[i] }));
    } else {
      const filtered = CATEGORIES.find((c) => c.id === categoryFilter);
      allocationItems = categorySlices
        .filter((slice) => !filtered || slice.color === filtered.color)
        .map((slice) => ({
          name:
            CATEGORIES.find((c) => c.color === slice.color)?.shortLabel ??
            slice.label.split(" ")[0].toUpperCase(),
          pct: filtered && slice.valueUsd > 0 ? 100 : slice.pct,
          valueUsd: slice.valueUsd,
          color: slice.color,
        }))
        .sort((a, b) => b.pct - a.pct);
    }

    const canvas = generatePortfolioScreenshotCanvas({
      visiblePoints: activeChartPoints,
      periodStats,
      categoryFilter,
      displayCurrency,
      fx: UNIT_FX,
      liveFx: fx,
      hideBalances: hidden,
      memberMode,
      allocationItems,
      isEn,
    });
    setScreenshotHidden(hidden);
    setScreenshotDataUrl(canvas.toDataURL("image/png"));
    setCopiedScreenshot(false);
    setCopyFailed(false);
  };

  const handleCapturePortfolioScreenshot = () => {
    const safeCat = categoryFilter === "ALL" ? "ALL" : categoryFilter;
    const startSlug = (periodStats.startDate || "").slice(0, 10) || "start";
    const endSlug = (periodStats.endDate || "").slice(0, 10) || "end";
    setScreenshotFileName(`VSFTrade_Portfolio_${safeCat}_${startSlug}_to_${endSlug}.png`);
    renderPortfolioScreenshot(hideBalances);
    setScreenshotModalOpen(true);
  };

  const screenshotDisabled =
    isLoadingHistory || activeChartPoints.length === 0 || enrichedHoldings.length === 0;

  const handleCopyScreenshotImage = React.useCallback(async () => {
    if (!screenshotDataUrl) return;
    setCopyFailed(false);
    try {
      // US-225: blob sözü olarak verilir; Safari tıklama iznini beklerken kaybetmez
      await navigator.clipboard.write([
        new ClipboardItem({ "image/png": fetch(screenshotDataUrl).then((res) => res.blob()) }),
      ]);
      setCopiedScreenshot(true);
      setTimeout(() => setCopiedScreenshot(false), 2500);
    } catch {
      setCopyFailed(true);
    }
  }, [screenshotDataUrl]);

  // Kısa ekranda alttaki düğmeye odaklanıp pencereyi kaydırmasın
  const screenshotDialogRef = React.useRef<HTMLDivElement>(null);

  const handleDownloadScreenshotAgain = React.useCallback(() => {
    if (!screenshotDataUrl) return;
    const link = document.createElement("a");
    link.href = screenshotDataUrl;
    link.download = screenshotFileName || "VSFTrade_Portfolio_Summary.png";
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  }, [screenshotDataUrl, screenshotFileName]);

  // US-212: telefonda TR seçiliyken İngilizce kalan adlar Türkçe yazılır
  const trPhone = phone && !isEn;
  const shortName = (id: string) =>
    trPhone ? TR_SHORT_CATEGORY[id] ?? id : id === "ALL" ? "ALL" : getCategoryMeta(id).shortLabel;
  const longName = (label: string) => (trPhone ? label.replace(/ \((Crypto|Cash|Stocks|Commodities)\)$/, "") : label);
  const money = (usd: number, currency: DisplayCurrency = displayCurrency) =>
    formatCurrencyValue(usd, currency, fx, hideBalances, isEn);

  // US-224: telefonda eskisi gibi açık; masaüstünde "Dağılım ayrıntısı" altında kapalı
  const donuts = (
      <div className={memberMode ? undefined : "@container"}>
      <div className={`grid grid-cols-1 gap-5 ${memberMode ? "" : "@min-[1130px]:grid-cols-2"}`}>
        {/* CHART 1: Macro Asset Class Allocation */}
        {!memberMode && (
        <div data-vsf="pf-donut" className="@container flex min-w-0 flex-col rounded-2xl border border-zinc-800/90 bg-[#0d1017]/95 p-5 shadow-lg">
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
          </div>

          <div className="flex flex-col items-center gap-5 @min-[32rem]:flex-row">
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
                    <div className="flex flex-wrap items-center justify-between gap-x-2 text-xs">
                      <div className="flex items-center gap-2">
                        <span
                          className="size-2.5 rounded-full shrink-0"
                          style={{ backgroundColor: s.color }}
                        />
                        <span className="font-medium text-zinc-200 truncate max-w-[130px]">
                          {longName(s.label)}
                        </span>
                      </div>
                      <div className="ml-auto flex items-center gap-2 font-mono">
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

        )}

        {/* CHART 2 (Unified): Asset & Intra-Category Weight Analysis (%) (ALL / Crypto / Cash / Stocks / BIST / Commodities) */}
        <div data-vsf="pf-donut" className={`${memberMode ? "" : "@container min-w-0 "}flex flex-col rounded-2xl border border-zinc-800/90 bg-[#0d1017]/95 p-5 shadow-lg`}>
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2 border-b border-zinc-800/80 pb-3">
            <div className="flex items-center gap-2.5">
              <Layers className="size-4 text-amber-400" />
              <div>
                <h3 className="text-sm font-bold text-zinc-100">
                  {memberMode
                    ? isEn
                      ? "Asset Weights (%)"
                      : "Ürün Ağırlıkları (%)"
                    : isEn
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

          </div>

          <div className={`flex flex-col items-center gap-5 ${memberMode ? "sm:flex-row" : "@min-[32rem]:flex-row"}`}>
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
                  : `${shortName(deepDiveCategory)} İçi`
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
                    : `${shortName(deepDiveCategory)} kategorisinde henüz varlık bulunmuyor.`}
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
                      <div className="flex flex-wrap items-center justify-between gap-x-2 text-xs">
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
                        <div className="ml-auto flex items-center gap-2 font-mono">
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
      </div>
  );

  const rangePills = (
              <div className="inline-flex items-center rounded-xl border border-zinc-800 bg-[#121620] p-1">
                {HISTORY_RANGE_OPTIONS.map((r) => (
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
                    {isEn ? r.labelEn : r.labelTr}
                  </button>
                ))}
              </div>
  );

  /** masaüstü yüzdeleri dağılım çubuğuyla aynı ondalık ayracını kullanır */
  const localPct = (text: string) => (isEn ? text : text.replace(".", ","));

  const assetClassName = (id: string) =>
    isEn
      ? id === "STOCKS" ? "US Stocks" : id === "BIST" ? "BIST" : id === "CASH" ? "Cash" : id === "CRYPTO" ? "Crypto" : "Commodities"
      : TR_SHORT_CATEGORY[id] ?? id;

  return (
    <div data-vsf="pf-root" className="space-y-6">
      {/* Error Banner */}
      {errorMsg && (
        <div className="flex items-center gap-3 rounded-xl border border-rose-500/40 bg-rose-500/10 px-4 py-3 text-sm text-rose-200">
          <AlertTriangle className="size-5 shrink-0 text-rose-400" />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* Değer + grafik (tek kart) */}
      <div data-vsf="pf-chart" className="rounded-2xl border border-zinc-800/90 bg-[#0d1017]/95 p-5 shadow-xl">
        <div className="mb-3 space-y-3">
          <ValueHeader
            isEn={isEn}
            phone={phone}
            label={
              categoryFilter === "ALL"
                ? isEn ? "Total portfolio value" : "Toplam portföy değeri"
                : `${assetClassName(categoryFilter)} ${isEn ? "value" : "değeri"}`
            }
            cashExcluded={excludeCash}
            total={money(selectedCategoryLiveUsd)}
            change={`${
              hideBalances
                ? ""
                : `${isPeriodPositive ? "+" : ""}${formatCurrencyValue(periodStats.changeUsd, displayCurrency, UNIT_FX, false, isEn)} · `
            }${isPeriodPositive ? "+" : ""}${localPct(periodStats.changePct.toFixed(2))}%`}
            positive={isPeriodPositive}
            period={
              activeChartPoints.length > 0
                ? `${formatShortTrDate(periodStats.startDate, isEn)} – ${formatShortTrDate(periodStats.endDate, isEn)}`
                : ""
            }
            currency={displayCurrency}
            unit={memberMode ? displayCurrency : undefined}
            onCurrency={memberMode ? undefined : setDisplayCurrency}
            hidden={hideBalances}
            onToggleHidden={() => setHideBalances((prev) => !prev)}
            refresh={memberMode ? undefined : { run: handleRefresh, busy: isLoadingPrices || isRefreshing }}
            cash={memberMode ? undefined : { toggle: () => setExcludeCash((prev) => !prev) }}
            onBuy={() => openAddModal()}
            onSell={() => openSellModal()}
            sellDisabled={holdings.length === 0}
            onScreenshot={handleCapturePortfolioScreenshot}
            screenshotDisabled={screenshotDisabled}
            details={[
              ...(memberMode && fx
                ? ([["1 BTC", formatCurrencyValue(fx.btcUsd, displayCurrency, fx, false, isEn)]] as Array<[string, string]>)
                : fx
                ? ([
                    ["EUR/USD", fx.eurUsd.toFixed(4)],
                    ["USD/TRY", fx.usdTry.toFixed(2)],
                    ["BTC", `$${fx.btcUsd.toLocaleString("en-US", { maximumFractionDigits: 0 })}`],
                  ] as Array<[string, string]>)
                : []),
              ...(memberMode ? [] : (["USD", "EUR", "TRY"] as DisplayCurrency[]))
                .filter((c) => c !== displayCurrency)
                .map((c): [string, string] => [`${isEn ? "In" : "Karşılığı"} ${c}`, money(selectedCategoryLiveUsd, c)]),
              [
                isEn ? "In BTC" : "Karşılığı BTC",
                hideBalances || !fx?.btcUsd ? "•••• BTC" : `₿ ${(selectedCategoryLiveUsd / fx.btcUsd).toFixed(4)}`,
              ],
              ...(activeChartPoints.length > 0
                ? ([
                    [isEn ? "High" : "Zirve", periodStats.highVal, periodStats.highPct, periodStats.highDate],
                    [isEn ? "Low" : "Dip", periodStats.lowVal, periodStats.lowPct, periodStats.lowDate],
                  ] as Array<[string, number, number, string]>).map(([name, value, pct, date]): [string, string] => [
                    name,
                    `${
                      hideBalances
                        ? `${pct >= 0 ? "+" : ""}${pct.toFixed(2)}%`
                        : formatCurrencyValue(value, displayCurrency, UNIT_FX, false, isEn)
                    } · ${formatShortTrDate(date, isEn)}`,
                  ])
                : []),
            ]}
          />
          {!phone && <div className="flex justify-end">{rangePills}</div>}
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
            fullData={fullDisplayPoints}
            displayCurrency={displayCurrency}
            fx={UNIT_FX}
            hideBalances={hideBalances}
            isEn={isEn}
            height={phone ? 210 : undefined}
            enableWheelZoom={false}
            onVisibleRangeChange={setChartVisiblePoints}
          />
        )}

        {phone && (
          <div className="mt-2 space-y-2">
            <div data-vsf="pf-ranges">{rangePills}</div>
            <PhoneTradeButtons
              isEn={isEn}
              onBuy={() => openAddModal()}
              onSell={() => openSellModal()}
              sellDisabled={holdings.length === 0}
            />
          </div>
        )}

        <p data-testid="portfolio-last-sync" className="mt-2 font-mono text-[11px] text-zinc-500">
          {isEn ? "Last sync:" : "Son senkronizasyon:"} {formatLastSync(lastSyncedAt, isEn)}
          {autoLabel && <span data-testid="portfolio-auto-status"> · {autoLabel}</span>}
          {unsyncedAssets.length > 0 && (
            <span className="text-amber-400" title={unsyncedAssets.join(", ")}>
              {" · "}
              {isEn
                ? `${unsyncedAssets.length} ${unsyncedAssets.length === 1 ? "asset" : "assets"} not updated`
                : `${unsyncedAssets.length} varlık güncellenemedi`}
            </span>
          )}
        </p>
      </div>

      <div data-vsf="pf-allocation" className="rounded-2xl border border-zinc-800/90 bg-[#0d1017]/95 p-5">
          <div data-testid={memberMode ? "portfolio-allocation" : undefined}>
            {memberMode ? (
              <>
                <AllocationBar
                  isEn={isEn}
                  phone={phone}
                  parts={allocation.map((part) => ({ id: part.label, label: part.label, pct: part.pct, color: part.color }))}
                />
              </>
            ) : (
              <AllocationBar
                isEn={isEn}
                phone={phone}
                filter={{ value: categoryFilter, change: setCategoryFilter }}
                parts={visibleCategories
                  .map((cat) => {
                    const items = enrichedHoldings.filter((h) => h.category === cat.id);
                    const usd = items.reduce((sum, h) => sum + h.valueUsd, 0);
                    return {
                      id: cat.id,
                      label: assetClassName(cat.id),
                      color: cat.color,
                      count: items.length,
                      pct: totalPortfolioUsd > 0 ? (usd / totalPortfolioUsd) * 100 : 0,
                    };
                  })
                  .filter((part) => part.count > 0 || part.id === categoryFilter)
                  .sort((a, b) => b.pct - a.pct)}
              />
            )}
          </div>
          <details data-testid="portfolio-allocation-details" className="mt-2">
            <summary className="w-fit cursor-pointer text-xs font-semibold text-zinc-400 hover:text-zinc-200">
              {isEn ? "Allocation details" : "Dağılım ayrıntısı"}
            </summary>
            <div className="mt-3">{donuts}</div>
          </details>
        </div>

      {/* Portfolio Holdings Database Table Section */}
      <div data-vsf="pf-list" className="rounded-2xl border border-zinc-800/90 bg-[#0d1017]/95 shadow-xl overflow-hidden">
        {/* Table Filter & Search Toolbar */}
        <div className={`flex flex-col gap-3 border-b border-zinc-800/80 sm:flex-row sm:items-center sm:justify-between ${phone ? "p-3" : "px-5 py-3"}`}>
          <div className="flex flex-wrap items-baseline gap-x-3">
              <h3 className="text-sm font-bold text-zinc-100">{isEn ? "Assets" : "Varlıklar"}</h3>
              {memberMode && (
                <span data-testid="portfolio-usage" className="font-mono text-[11px] text-zinc-500">
                  {isEn ? "Assets" : "Ürün"} {holdings.length} / {limits.holdings}
                  {" · "}
                  {isEn ? "Transactions" : "İşlem"} {totalLots} / {limits.lotsTotal}
                </span>
              )}
            </div>

          {/* Search & Sort Controls */}
          <div data-vsf="pf-list-tools" className="flex flex-wrap items-center gap-2.5">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 size-3.5 -translate-y-1/2 text-zinc-500" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={
                  memberMode || phone
                    ? isEn
                      ? "Search ticker..."
                      : "Ticker ara..."
                    : isEn
                    ? "Search ticker or category..."
                    : "Ticker veya kategori ara..."
                }
                className={`h-9 ${phone ? "w-full" : "w-44"} rounded-xl border border-zinc-800 bg-[#121620] pl-8 pr-3 text-xs text-zinc-100 placeholder:text-zinc-500 focus:border-emerald-500/60 focus:outline-none`}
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
                {memberMode ? (
                  isEn ? (
                    "Use the Buy button at the top right to add crypto listed in VSF Charts."
                  ) : (
                    "VSF Charts listesindeki kriptoları eklemek için sağ üstteki Alım butonunu kullanın."
                  )
                ) : isEn ? (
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
          (() => {
              const valueUsd = filteredTableRows.reduce((sum, r) => sum + (Number(r.valueUsd) || 0), 0);
              const costed = filteredTableRows.filter((r) => r.hasCostBasis);
              const cost = costed.reduce((sum, r) => sum + (Number(r.costBasisUsd) || 0), 0);
              const pnl = costed.reduce((sum, r) => sum + (Number(r.pnlUsd) || 0), 0);
              const signed = (usd: number) => (hideBalances ? "••••••" : `${usd >= 0 ? "+" : ""}${money(usd)}`);
              const editing = filteredTableRows.find((r) => r.id === inlineEditId);
              const find = (id: string) => filteredTableRows.find((r) => r.id === id);
              const freeRide = isEn ? "FREE RIDE" : "0 MALİYET";
              const openHistory = (id: string) => {
                setHistoryModalHoldingId(id);
                setConfirmDeleteTxId(null);
                setLotModalWarning(null);
              };
              const editQuantity = (id: string) => {
                const row = find(id);
                if (!row) return;
                setInlineEditId(id);
                setInlineQtyVal(String(row.quantity));
              };
              const editRow = (id: string) => {
                const row = find(id);
                if (row) openEditModal(row);
              };
              if (!phone) {
                return (
                  <HoldingsTable
                    isEn={isEn}
                    currency={displayCurrency}
                    rows={filteredTableRows.map((row) => {
                      const native = row.priceInfo?.nativeCurrency;
                      return {
                        id: row.id,
                        ticker: row.ticker,
                        color: getCategoryMeta(row.category).color,
                        hint: [memberMode ? null : assetClassName(row.category), row.priceInfo?.source].filter(Boolean).join(" · "),
                        lots: row.transactions?.length || 0,
                        quantity: formatQuantity(row.quantity, hideBalances, isEn),
                        price: formatUnitPrice(row.unitPriceUsd, displayCurrency, fx, isEn),
                        nativePrice:
                          !memberMode && native && native !== displayCurrency && row.priceInfo && row.priceInfo.nativePrice > 0
                            ? `${native === "TRY" ? "₺" : native === "EUR" ? "€" : "$"}${row.priceInfo.nativePrice.toLocaleString(isEn ? "en-US" : "tr-TR", { minimumFractionDigits: 2, maximumFractionDigits: 4 })}`
                            : undefined,
                        avgCost: row.avgCostUsd > 0 ? formatUnitPrice(row.avgCostUsd, displayCurrency, fx, isEn) : "—",
                        freeRide: row.isFreeRide,
                        value: money(row.valueUsd),
                        weight: isEn ? `${row.weightPct.toFixed(1)}%` : `%${localPct(row.weightPct.toFixed(1))}`,
                        pnlPct: row.isFreeRide ? freeRide : row.hasCostBasis ? `${row.pnlPct >= 0 ? "+" : ""}${localPct(row.pnlPct.toFixed(2))}%` : null,
                        pnl: row.isFreeRide ? signed(row.valueUsd) : row.hasCostBasis ? signed(row.pnlUsd) : "",
                        positive: row.isFreeRide || row.pnlPct >= 0,
                      };
                    })}
                    total={{
                      count: filteredTableRows.length,
                      value: money(valueUsd),
                      pnlPct: cost > 0 ? `${pnl >= 0 ? "+" : ""}${localPct(((pnl / cost) * 100).toFixed(2))}%` : null,
                      pnl: costed.length > 0 ? signed(pnl) : "",
                      positive: pnl >= 0,
                    }}
                    showAll={categoryFilter !== "ALL" || searchQuery.trim() !== ""}
                    sortByPnl={sortBy === "pnl"}
                    onSortPnl={() => setSortBy("pnl")}
                    quantityEditor={
                      editing
                        ? {
                            id: editing.id,
                            node: (
                              <span className="mt-1 flex items-center gap-1">
                                <input
                                  type="number"
                                  step="any"
                                  min="0"
                                  autoFocus
                                  aria-label={isEn ? "Quantity" : "Adet"}
                                  value={inlineQtyVal}
                                  onChange={(e) => setInlineQtyVal(e.target.value)}
                                  onKeyDown={(e) => {
                                    if (e.key === "Enter") handleSaveInlineQuantity(editing);
                                    else if (e.key === "Escape") setInlineEditId(null);
                                  }}
                                  disabled={isSavingInline}
                                  className="h-7 w-28 rounded-lg border border-emerald-500/60 bg-[#0c0f17] px-2 font-mono text-xs text-zinc-100 focus:outline-none"
                                />
                                <button
                                  type="button"
                                  disabled={isSavingInline}
                                  onClick={() => handleSaveInlineQuantity(editing)}
                                  aria-label={isEn ? "Save" : "Kaydet"}
                                  className="inline-flex size-7 cursor-pointer items-center justify-center rounded-lg border border-emerald-500/40 bg-emerald-500/20 text-emerald-300"
                                >
                                  <Check aria-hidden="true" className="size-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setInlineEditId(null)}
                                  aria-label={isEn ? "Cancel" : "İptal"}
                                  className="inline-flex size-7 cursor-pointer items-center justify-center rounded-lg border border-zinc-700 text-zinc-400"
                                >
                                  <X aria-hidden="true" className="size-3.5" />
                                </button>
                              </span>
                            ),
                          }
                        : null
                    }
                    onEditQuantity={editQuantity}
                    onHistory={openHistory}
                    onEdit={editRow}
                    confirmingId={confirmDeleteId}
                    onAskDelete={setConfirmDeleteId}
                    onDelete={handleDeleteHolding}
                  />
                );
              }
              return (
                <PhoneHoldingList
                  isEn={isEn}
                  showAll={categoryFilter !== "ALL" || searchQuery.trim() !== ""}
                  rows={filteredTableRows.map((row) => ({
                    id: row.id,
                    ticker: row.ticker,
                    color: getCategoryMeta(row.category).color,
                    quantity: formatQuantity(row.quantity, hideBalances, isEn),
                    weight: isEn ? `${row.weightPct.toFixed(1)}%` : `%${localPct(row.weightPct.toFixed(1))}`,
                    value: money(row.valueUsd),
                    pct: row.isFreeRide ? freeRide : row.hasCostBasis ? `${row.pnlPct >= 0 ? "+" : ""}${localPct(row.pnlPct.toFixed(2))}%` : "—",
                    pctClass: row.isFreeRide || (row.hasCostBasis && row.pnlPct >= 0) ? "text-emerald-400" : row.hasCostBasis ? "text-rose-400" : "text-zinc-500",
                    avgCost: row.isFreeRide ? freeRide : row.avgCostUsd > 0 ? formatUnitPrice(row.avgCostUsd, displayCurrency, fx, isEn) : "—",
                    price: `${formatUnitPrice(row.unitPriceUsd, displayCurrency, fx, isEn)}${
                      !memberMode && row.priceInfo?.nativeCurrency && row.priceInfo.nativeCurrency !== displayCurrency && row.priceInfo.nativePrice > 0
                        ? ` (${row.priceInfo.nativeCurrency === "TRY" ? "₺" : row.priceInfo.nativeCurrency === "EUR" ? "€" : "$"}${row.priceInfo.nativePrice.toLocaleString(isEn ? "en-US" : "tr-TR", { minimumFractionDigits: 2, maximumFractionDigits: 4 })})`
                        : ""
                    }`,
                    pnl: row.isFreeRide ? signed(row.valueUsd) : row.hasCostBasis ? signed(row.pnlUsd) : "—",
                    lots: row.transactions?.length || 0,
                  }))}
                  total={{
                    count: filteredTableRows.length,
                    value: money(valueUsd),
                    pct: cost > 0 ? `${pnl >= 0 ? "+" : ""}${localPct(((pnl / cost) * 100).toFixed(2))}%` : "",
                    pctClass: pnl >= 0 ? "text-emerald-400" : "text-rose-400",
                    pnl: costed.length > 0 ? signed(pnl) : "",
                  }}
                  quantityEditor={
                    editing
                      ? {
                          id: editing.id,
                          node: (
                            <div className="flex min-w-0 flex-1 items-center gap-1.5">
                              <input
                                type="number"
                                step="any"
                                min="0"
                                autoFocus
                                aria-label={isEn ? "Quantity" : "Adet"}
                                value={inlineQtyVal}
                                onChange={(e) => setInlineQtyVal(e.target.value)}
                                onKeyDown={(e) => {
                                  if (e.key === "Enter") handleSaveInlineQuantity(editing);
                                  else if (e.key === "Escape") setInlineEditId(null);
                                }}
                                disabled={isSavingInline}
                                className="w-full min-w-0 border border-emerald-500/60 bg-[#0c0f17] px-2 font-mono text-zinc-100 focus:outline-none"
                              />
                              <button
                                type="button"
                                disabled={isSavingInline}
                                onClick={() => handleSaveInlineQuantity(editing)}
                                aria-label={isEn ? "Save" : "Kaydet"}
                                className="flex size-10 shrink-0 cursor-pointer items-center justify-center border border-emerald-500/40 bg-emerald-500/20 text-emerald-300"
                              >
                                <Check aria-hidden="true" className="size-4" />
                              </button>
                              <button
                                type="button"
                                onClick={() => setInlineEditId(null)}
                                aria-label={isEn ? "Cancel" : "İptal"}
                                className="flex size-10 shrink-0 cursor-pointer items-center justify-center border border-zinc-700 text-zinc-400"
                              >
                                <X aria-hidden="true" className="size-4" />
                              </button>
                            </div>
                          ),
                        }
                      : null
                  }
                  onEditQuantity={editQuantity}
                  onHistory={openHistory}
                  onEdit={editRow}
                  confirmingId={confirmDeleteId}
                  onAskDelete={setConfirmDeleteId}
                  onDelete={handleDeleteHolding}
                />
              );
            })()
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
              {memberMode
                ? stableNote
                : editingItem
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
            <div className={memberMode ? "hidden" : "space-y-1.5"}>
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
                    {isEn ? c.labelEn : longName(c.label)}
                  </option>
                ))}
              </select>
            </div>

            {/* Ticker (with existing portfolio datalist autocomplete in Buy mode) */}
            <div className="space-y-1.5">
              <label className="block text-xs font-semibold uppercase tracking-wider text-zinc-300">
                {isEn ? "Asset Symbol (Ticker)" : trPhone ? "Ürün Kodu" : <>Ürün Kodu (<span lang="en">Ticker</span>)</>}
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
                      ? "e.g., AAPL, MSFT, NVDA"
                      : "Örn: AAPL, MSFT, NVDA"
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
                      {h.ticker}
                      {!memberMode && ` (${trPhone ? shortName(h.category) : h.category})`}
                    </option>
                  ))}
                </datalist>
              )}
            </div>

            {/* Quantity & Avg Buy Price */}
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <label className="block text-xs font-semibold uppercase tracking-wider text-zinc-300">
                  {isEn ? "Quantity / Amount" : <>Adet / Miktar (<span lang="en">Quantity</span>)</>}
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
            {!memberMode && !editingItem && (() => {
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

            {buySettles && (
              <SettleBox
                side="buy"
                checked={settlePreference}
                onChange={setSettlePreference}
                balance={usdtBalance}
                amount={buySettleAmount}
                hideBalances={hideBalances}
                disabled={isSubmitting}
                isEn={isEn}
              />
            )}

            {/* Weighted Average Cost Merge Live Preview Banner */}
            {!editingItem && matchedExistingHolding && (
              <div className="rounded-xl border border-emerald-500/35 bg-emerald-500/10 p-3.5 text-xs space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-emerald-300">
                    {isEn
                      ? `"${matchedExistingHolding.ticker}" Already in Portfolio — Weighted Average Merge`
                      : `"${matchedExistingHolding.ticker}" Portföyde Mevcut — Ağırlıklı Ortalama Birleştirme`}
                  </span>
                  <span className="rounded bg-emerald-500/20 px-1.5 py-0.5 font-mono text-[10px] font-bold text-emerald-200">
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
                disabled={isSubmitting || buySettle?.short}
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
                      {h.ticker}
                      {!memberMode && ` (${trPhone ? shortName(h.category) : h.category})`} —{" "}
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
            {!memberMode && selectedSellHolding && (() => {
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

            {sellSettles && (
              <SettleBox
                side="sell"
                checked={settlePreference}
                onChange={setSettlePreference}
                balance={usdtBalance}
                amount={sellSettleAmount}
                hideBalances={hideBalances}
                disabled={isSubmittingSell}
                isEn={isEn}
              />
            )}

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
                            ? memberMode
                            ? "FREE RIDE (0)"
                            : "FREE RIDE ($0)"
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
                <div data-vsf="lots-head" className="flex items-center justify-between gap-4 border-b border-zinc-800/90 bg-[#0a0d14] px-6 py-4 shrink-0">
                  <div className="min-w-0 flex-1">
                    <DialogTitle className="flex flex-wrap items-center gap-2.5 text-base sm:text-lg font-bold text-zinc-100">
                      <History className="size-5 text-emerald-400 shrink-0" />
                      <span className="font-mono">{activeHistoryHolding.ticker}</span>
                      {!memberMode && (
                      <span
                        className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${catMeta.badgeClass}`}
                      >
                        {shortName(catMeta.id)}
                      </span>
                      )}
                      <span className="text-xs font-normal text-zinc-400">
                        {isEn ? "Purchase History & Lot Log" : "Alım Geçmişi ve Lot Kayıtları"}
                        {memberMode && ` · ${lots.length} / ${limits.lotsPerHolding}`}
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
                      data-vsf="lots-close"
                      className="inline-flex size-9 items-center justify-center rounded-xl border border-zinc-700/90 bg-[#161b26] text-sm font-bold text-zinc-200 hover:border-rose-500/50 hover:bg-rose-500/20 hover:text-rose-300 transition-all cursor-pointer"
                    >
                      ✕
                    </button>
                  </div>
                </div>

                {/* Top Summary Strip */}
                <div data-vsf="lots-summary" className="grid grid-cols-2 gap-3 border-b border-zinc-800/80 bg-[#0f131d] px-6 py-4 sm:grid-cols-3 lg:grid-cols-6 shrink-0">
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
                    <div className="mt-1 font-mono text-sm font-bold text-emerald-300">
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
                <div data-vsf="lots-body" className="flex-1 overflow-y-auto p-6">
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
                    <div data-vsf="lots-table" className="overflow-x-auto rounded-xl border border-zinc-800/80 bg-[#0a0d14]">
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
                              {memberMode
                                ? `${isEn ? "Unit Price" : "Birim Fiyat"} (${displayCurrency})`
                                : isEn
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
                                <td data-label={isEn ? "Quantity" : "Adet"} className="px-3 py-3 text-right font-mono font-semibold text-zinc-100">
                                  {isSellLot ? "-" : "+"}
                                  {formatQuantity(lot.quantity, hideBalances, isEn)}
                                </td>
                                <td data-label={isEn ? "Price" : "Birim Fiyat"} className="px-3 py-3 text-right font-mono text-zinc-200">
                                  <div>
                                    {formatUnitPrice(
                                      lot.unitPriceUsd,
                                      displayCurrency,
                                      fx,
                                      isEn
                                    )}
                                  </div>
                                  {!memberMode && displayCurrency !== "USD" && (
                                    <div className="text-[10px] text-zinc-500">
                                      ({formatUnitPrice(lot.unitPriceUsd, "USD", fx, isEn)})
                                    </div>
                                  )}
                                </td>
                                <td data-label={isEn ? "Total" : "Tutar"} className="px-3 py-3 text-right font-mono font-semibold text-emerald-300">
                                  {formatCurrencyValue(
                                    lotTotalUsd,
                                    displayCurrency,
                                    fx,
                                    hideBalances,
                                    isEn
                                  )}
                                </td>
                                <td data-empty={!lot.note || undefined} className="px-3 py-3 text-zinc-400 max-w-xs truncate">
                                  {lot.note || <span data-vsf="long">—</span>}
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
                                        onClick={() => {
                                          setConfirmDeleteTxId(null);
                                          setLotModalWarning(null);
                                        }}
                                        className="rounded-lg border border-zinc-700 bg-zinc-900 px-2 py-1 text-[11px] text-zinc-300 hover:bg-zinc-800 cursor-pointer"
                                      >
                                        {isEn ? "Cancel" : "İptal"}
                                      </button>
                                    </div>
                                  ) : (
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setConfirmDeleteTxId(lot.id);
                                        setLotModalWarning(
                                          lot.linked
                                            ? isEn
                                              ? `The linked ${lot.linked} entry is not reversed automatically.`
                                              : `Bağlı ${lot.linked} hareketi kendiliğinden geri alınmaz.`
                                            : null
                                        );
                                      }}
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

      {/* Portrait Screenshot & Chart Summary Preview Modal */}
      <Dialog
        open={screenshotModalOpen}
        onOpenChange={(open) => setScreenshotModalOpen(open)}
      >
        <DialogContent
          ref={screenshotDialogRef}
          initialFocus={screenshotDialogRef}
          className="sm:max-w-[540px] max-h-[min(94dvh,calc(100dvh-2*max(env(safe-area-inset-top),env(safe-area-inset-bottom))))] flex flex-col border-zinc-800 bg-[#0d1017] p-4 sm:p-5 text-zinc-100 overflow-y-auto">
          <DialogHeader className="shrink-0 pr-9">
            <DialogTitle className="flex items-center gap-2 text-base font-bold text-zinc-100 max-sm:leading-snug">
              <Camera className="size-4 shrink-0 text-emerald-400" />
              <span>
                {isEn
                  ? "Portrait Chart Screenshot & Summary"
                  : "Dikey Grafik Ekran Görüntüsü & Özet Kartı"}
              </span>
            </DialogTitle>
            <DialogDescription className="text-xs text-zinc-400">
              {screenshotHidden
                ? isEn
                  ? "Privacy mode active: only percentage growth & relative summary metrics are included."
                  : "Gizlilik modu aktif: yalnızca yüzdesel büyüme ve % özet verileri yer alır."
                : isEn
                ? `Balances visible: includes ${displayCurrency} net change, percentage change, and period summary.`
                : `Bakiyeler açık: ${displayCurrency} cinsinden net değişim, % değişim ve dönem özeti yer alır.`}
            </DialogDescription>
          </DialogHeader>

          <div className="relative my-2 min-h-[240px] shrink basis-[calc(68dvh+1rem+2px)] rounded-xl border border-zinc-800/80 bg-[#07090e]">
            {screenshotDataUrl && (
              <img
                src={screenshotDataUrl}
                alt={
                  isEn
                    ? "Portfolio Portrait Screenshot"
                    : "Portföy Dikey Ekran Görüntüsü"
                }
                className="absolute inset-2 m-auto h-auto max-h-[calc(100%-1rem)] w-auto max-w-[calc(100%-1rem)] rounded-lg shadow-2xl"
              />
            )}
          </div>

          {copyFailed && (
            <p role="alert" data-testid="portfolio-copy-failed" className="shrink-0 text-xs text-amber-300">
              {isEn
                ? "The browser blocked copying. Use Download PNG instead."
                : "Tarayıcı kopyalamayı engelledi. PNG İndir'i kullanın."}
            </p>
          )}
          <div data-vsf="shot-bar" className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-zinc-800/80 shrink-0">
            <span className="font-mono text-[11px] text-zinc-500 truncate max-w-[210px]">
              {screenshotFileName}
            </span>
            <div data-vsf="shot-actions" className="flex flex-wrap items-center justify-end gap-2">
              <button
                type="button"
                data-testid="portfolio-screenshot-privacy-btn"
                onClick={() => renderPortfolioScreenshot(!screenshotHidden)}
                className="inline-flex items-center gap-1.5 rounded-xl border border-zinc-700/80 bg-[#141822] px-3.5 py-2 text-xs font-semibold text-zinc-200 hover:border-emerald-500/40 hover:text-emerald-300 transition-all cursor-pointer"
              >
                {screenshotHidden ? (
                  <Eye className="size-3.5 text-zinc-400" />
                ) : (
                  <EyeOff className="size-3.5 text-zinc-400" />
                )}
                <span>
                  {screenshotHidden
                    ? isEn
                      ? "Show amounts"
                      : "Tutarları göster"
                    : isEn
                    ? "Hide amounts"
                    : "Tutarları gizle"}
                </span>
              </button>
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
