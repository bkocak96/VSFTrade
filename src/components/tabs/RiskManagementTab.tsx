"use client";

import * as React from "react";
import {
  ShieldAlert,
  ShieldCheck,
  BookOpen,
  Sparkles,
  Loader2,
  AlertTriangle,
  Activity,
  Clock,
  Layers,
  Brain,
  Scale,
  FileWarning,
  ChevronLeft,
  ChevronRight,
  Lock,
  History,
  CheckCircle2,
  Eye,
  EyeOff,
} from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import type { CroPortfolioStats, CroReport } from "@/app/api/cro-audit/route";
import { useLanguage } from "@/lib/i18n";
import { maskMonetaryValues, PRIVACY_MASK_TOKEN } from "@/lib/privacy-mask";

function formatRiskLevelLabel(level?: string, isEn = true): string {
  if (!level) return isEn ? "Unknown" : "Bilinmiyor";
  if (!isEn) return level;
  switch (level) {
    case "Düşük":
      return "Low";
    case "Orta":
      return "Medium";
    case "Yüksek":
      return "High";
    case "Kritik":
      return "Critical";
    default:
      return level;
  }
}

function getRiskBadgeStyle(level?: string) {
  switch (level) {
    case "Düşük":
      return {
        bg: "bg-emerald-500/15 border-emerald-500/40 text-emerald-300",
        dot: "bg-emerald-400",
        bar: "bg-emerald-500",
        stroke: "#10b981",
        glow: "rgba(16,185,129,0.35)",
      };
    case "Orta":
      return {
        bg: "bg-amber-500/15 border-amber-500/40 text-amber-300",
        dot: "bg-amber-400",
        bar: "bg-amber-500",
        stroke: "#f59e0b",
        glow: "rgba(245,158,11,0.35)",
      };
    case "Yüksek":
      return {
        bg: "bg-orange-500/15 border-orange-500/40 text-orange-300",
        dot: "bg-orange-400",
        bar: "bg-orange-500",
        stroke: "#f97316",
        glow: "rgba(249,115,22,0.35)",
      };
    case "Kritik":
      return {
        bg: "bg-rose-500/15 border-rose-500/40 text-rose-300",
        dot: "bg-rose-400",
        bar: "bg-rose-500",
        stroke: "#f43f5e",
        glow: "rgba(244,63,94,0.35)",
      };
    default:
      return {
        bg: "bg-zinc-800 border-zinc-700 text-zinc-300",
        dot: "bg-zinc-400",
        bar: "bg-zinc-500",
        stroke: "#10b981",
        glow: "rgba(16,185,129,0.25)",
      };
  }
}

/**
 * Renders inline bold/code markdown with special glowing pill styling for uppercase tickers,
 * PA terms (1R, 0.5R, RL, EQ, RH, OTE), $ prices, and % percentages.
 */
function renderInlineFormatted(text: string): React.ReactNode[] {
  const tokens = text.split(
    /(\*\*[^*]+\*\*|`[^`]+`|••••••|\$\d[\d.,]*[KkMmBb]?|%[-+]?\d[\d.,]*|[-+]?\d[\d.,]*%|\b(?:0\.5R|1R|2R|3R|RL|EQ|RH|OTE)\b)/g
  );
  return tokens.map((tok, idx) => {
    if (!tok) return null;

    if (tok === PRIVACY_MASK_TOKEN) {
      return (
        <span
          key={idx}
          className="mx-0.5 inline-flex items-center rounded border border-amber-500/30 bg-amber-500/10 px-1.5 py-0.5 font-mono text-[11px] font-semibold tracking-wider text-amber-300/90 select-none"
        >
          {tok}
        </span>
      );
    }

    if (tok.startsWith("**") && tok.endsWith("**")) {
      const inner = tok.slice(2, -2);
      const trimmed = inner.trim();
      const isTickerOrPa =
        /^[A-Z0-9./+-]{2,12}$/.test(trimmed) && /[A-Z]/.test(trimmed);
      if (isTickerOrPa) {
        return (
          <span
            key={idx}
            className="mx-0.5 inline-flex items-center rounded-md border border-emerald-500/35 bg-emerald-500/12 px-1.5 py-0.5 font-mono text-xs font-bold text-emerald-300 shadow-[0_0_8px_rgba(16,185,129,0.12)]"
          >
            {inner}
          </span>
        );
      }
      return (
        <strong key={idx} className="font-semibold text-zinc-100">
          {inner}
        </strong>
      );
    }

    if (tok.startsWith("`") && tok.endsWith("`")) {
      const inner = tok.slice(1, -1);
      return (
        <code
          key={idx}
          className="mx-0.5 rounded border border-zinc-700/80 bg-[#141821] px-1.5 py-0.5 font-mono text-xs text-amber-300"
        >
          {inner}
        </code>
      );
    }

    if (/^\$\d[\d.,]*[KkMmBb]?$/.test(tok)) {
      return (
        <span
          key={idx}
          className="mx-0.5 inline-flex items-center rounded border border-cyan-500/30 bg-cyan-500/10 px-1.5 py-0.5 font-mono text-[11px] font-semibold text-cyan-300"
        >
          {tok}
        </span>
      );
    }

    if (/^(?:%[-+]?\d[\d.,]*|[-+]?\d[\d.,]*%)$/.test(tok)) {
      return (
        <span
          key={idx}
          className="mx-0.5 inline-flex items-center rounded border border-indigo-500/30 bg-indigo-500/10 px-1.5 py-0.5 font-mono text-[11px] font-semibold text-indigo-300"
        >
          {tok}
        </span>
      );
    }

    if (/^(?:0\.5R|1R|2R|3R|RL|EQ|RH|OTE)$/.test(tok)) {
      return (
        <span
          key={idx}
          className="mx-0.5 inline-flex items-center rounded border border-amber-500/35 bg-amber-500/12 px-1.5 py-0.5 font-mono text-[11px] font-bold text-amber-300"
        >
          {tok}
        </span>
      );
    }

    return <React.Fragment key={idx}>{tok}</React.Fragment>;
  });
}

type SectionAccent = "rose" | "emerald" | "amber" | "purple";

const SECTION_ACCENT_STYLES: Record<
  SectionAccent,
  {
    leftBorder: string;
    dot: string;
    headingText: string;
    numBadge: string;
    titlePill: string;
  }
> = {
  rose: {
    leftBorder: "border-l-2 border-l-rose-500/70",
    dot: "bg-rose-400",
    headingText: "text-rose-300",
    numBadge: "border-rose-500/35 bg-rose-500/15 text-rose-300",
    titlePill: "text-rose-200",
  },
  emerald: {
    leftBorder: "border-l-2 border-l-emerald-500/70",
    dot: "bg-emerald-400",
    headingText: "text-emerald-300",
    numBadge: "border-emerald-500/35 bg-emerald-500/15 text-emerald-300",
    titlePill: "text-emerald-200",
  },
  amber: {
    leftBorder: "border-l-2 border-l-amber-500/70",
    dot: "bg-amber-400",
    headingText: "text-amber-300",
    numBadge: "border-amber-500/35 bg-amber-500/15 text-amber-300",
    titlePill: "text-amber-200",
  },
  purple: {
    leftBorder: "border-l-2 border-l-purple-500/70",
    dot: "bg-purple-400",
    headingText: "text-purple-300",
    numBadge: "border-purple-500/35 bg-purple-500/15 text-purple-300",
    titlePill: "text-purple-200",
  },
};

/**
 * Structured markdown renderer for CRO report sections with per-section accent styling.
 */
function FormattedCroMarkdown({
  content,
  accentColor = "emerald",
  isEn = true,
  hideBalances = true,
}: {
  content: string;
  accentColor?: SectionAccent;
  isEn?: boolean;
  hideBalances?: boolean;
}) {
  const accent = SECTION_ACCENT_STYLES[accentColor];

  if (!content) {
    return (
      <p className="text-sm text-zinc-500 italic">
        {isEn ? "No content in this section." : "Bu bölümde içerik yok."}
      </p>
    );
  }

  const displayContent = maskMonetaryValues(content, hideBalances);
  const lines = displayContent.split(/\r?\n/);
  const elements: React.ReactNode[] = [];

  lines.forEach((rawLine, index) => {
    const line = rawLine.trim();
    if (!line) {
      elements.push(<div key={`sp-${index}`} className="h-2" />);
      return;
    }

    if (line.startsWith("### ")) {
      elements.push(
        <h4
          key={index}
          className={`mt-3 mb-1.5 flex items-center gap-2 text-sm font-bold tracking-wide uppercase ${accent.headingText}`}
        >
          <span className={`size-1.5 rounded-full ${accent.dot}`} />
          <span>{renderInlineFormatted(line.replace(/^###\s+/, ""))}</span>
        </h4>
      );
      return;
    }

    if (line.startsWith("## ") || line.startsWith("# ")) {
      elements.push(
        <h3
          key={index}
          className="mt-3 mb-2 text-base font-bold text-zinc-100 border-b border-zinc-800/80 pb-1"
        >
          {renderInlineFormatted(line.replace(/^#+\s+/, ""))}
        </h3>
      );
      return;
    }

    if (/^[-*•]\s+/.test(line)) {
      const body = line.replace(/^[-*•]\s+/, "");
      const leadBoldMatch = body.match(/^\*\*([^*]+?)\*\*(:?\s*)(.*)$/);
      if (leadBoldMatch && leadBoldMatch[3].trim().length > 0) {
        const rawTitle = leadBoldMatch[1].replace(/:$/, "").trim();
        const restBody = leadBoldMatch[3].trim();
        elements.push(
          <div
            key={index}
            className={`my-2 rounded-xl border border-zinc-800/60 bg-[#0b0e15]/90 px-3.5 py-2.5 text-sm leading-relaxed text-zinc-300 shadow-sm ${accent.leftBorder}`}
          >
            <div className="mb-1 flex items-center gap-2">
              <span className={`size-1.5 shrink-0 rounded-full ${accent.dot}`} />
              <span className={`font-semibold tracking-tight ${accent.titlePill}`}>
                {renderInlineFormatted(`**${rawTitle}**`)}
              </span>
            </div>
            <div className="pl-3.5 text-zinc-300">
              {renderInlineFormatted(restBody)}
            </div>
          </div>
        );
        return;
      }

      elements.push(
        <div
          key={index}
          className={`my-1.5 flex items-start gap-2.5 rounded-lg border border-zinc-800/50 bg-[#0c0e14]/80 px-3 py-2 text-sm leading-relaxed text-zinc-300 ${accent.leftBorder}`}
        >
          <span className={`mt-1.5 size-1.5 shrink-0 rounded-full ${accent.dot}`} />
          <div className="min-w-0 flex-1">{renderInlineFormatted(body)}</div>
        </div>
      );
      return;
    }

    const numMatch = line.match(/^(\d+)[.)]\s+(.+)$/);
    if (numMatch) {
      const body = numMatch[2];
      const leadBoldMatch = body.match(/^\*\*([^*]+?)\*\*(:?\s*)(.*)$/);
      elements.push(
        <div
          key={index}
          className={`my-2 flex items-start gap-3 rounded-xl border border-zinc-800/60 bg-[#0d1017]/95 px-3.5 py-2.5 text-sm leading-relaxed text-zinc-300 ${accent.leftBorder}`}
        >
          <span
            className={`mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-md border font-mono text-xs font-bold ${accent.numBadge}`}
          >
            {numMatch[1]}
          </span>
          <div className="min-w-0 flex-1">
            {leadBoldMatch && leadBoldMatch[3].trim().length > 0 ? (
              <>
                <div className={`mb-0.5 font-semibold ${accent.titlePill}`}>
                  {renderInlineFormatted(
                    `**${leadBoldMatch[1].replace(/:$/, "").trim()}**`
                  )}
                </div>
                <div className="text-zinc-300">
                  {renderInlineFormatted(leadBoldMatch[3].trim())}
                </div>
              </>
            ) : (
              renderInlineFormatted(body)
            )}
          </div>
        </div>
      );
      return;
    }

    elements.push(
      <p key={index} className="my-1 text-sm leading-relaxed text-zinc-300">
        {renderInlineFormatted(line)}
      </p>
    );
  });

  return <div className="space-y-0.5">{elements}</div>;
}

/**
 * Semi-circle SVG gauge (0-100) for the Executive Risk Summary card.
 */
function CroSemiCircleGauge({
  score,
  level,
  isEn = true,
}: {
  score: number;
  level: string;
  isEn?: boolean;
}) {
  const clamped = Math.min(100, Math.max(0, score));
  const style = getRiskBadgeStyle(level);
  const radius = 58;
  const circumference = Math.PI * radius;
  const strokeDashoffset = circumference * (1 - clamped / 100);

  return (
    <div className="flex flex-col items-center justify-center rounded-xl border border-zinc-800/80 bg-[#090c12]/90 px-5 py-3.5 shadow-inner">
      <div className="relative flex flex-col items-center">
        <svg
          width="156"
          height="92"
          viewBox="0 0 156 92"
          className="overflow-visible"
        >
          <defs>
            <filter id="croGaugeGlow" x="-20%" y="-20%" width="140%" height="140%">
              <feDropShadow
                dx="0"
                dy="0"
                stdDeviation="4"
                floodColor={style.stroke}
                floodOpacity="0.45"
              />
            </filter>
          </defs>
          {/* Background Track Arc */}
          <path
            d="M 20 76 A 58 58 0 0 1 136 76"
            fill="none"
            stroke="#1f2430"
            strokeWidth="11"
            strokeLinecap="round"
          />
          {/* Value Arc */}
          <path
            d="M 20 76 A 58 58 0 0 1 136 76"
            fill="none"
            stroke={style.stroke}
            strokeWidth="11"
            strokeLinecap="round"
            strokeDasharray={circumference}
            strokeDashoffset={strokeDashoffset}
            filter="url(#croGaugeGlow)"
            className="transition-all duration-700 ease-out"
          />
          {/* Scale labels */}
          <text
            x="14"
            y="89"
            textAnchor="middle"
            className="fill-zinc-500 font-mono text-[9px]"
          >
            0
          </text>
          <text
            x="78"
            y="11"
            textAnchor="middle"
            className="fill-zinc-500 font-mono text-[9px]"
          >
            50
          </text>
          <text
            x="142"
            y="89"
            textAnchor="middle"
            className="fill-zinc-500 font-mono text-[9px]"
          >
            100
          </text>
        </svg>

        <div className="-mt-9 flex flex-col items-center">
          <div className="flex items-baseline gap-0.5 font-mono">
            <span className="text-2xl font-extrabold tracking-tight text-zinc-100">
              {clamped}
            </span>
            <span className="text-xs font-medium text-zinc-500">/100</span>
          </div>
          <span
            className={`mt-1 inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${style.bg}`}
          >
            <span className={`size-1.5 rounded-full ${style.dot}`} />
            {formatRiskLevelLabel(level, isEn)} Risk
          </span>
        </div>
      </div>
    </div>
  );
}

type CroSectionFilter = "ALL" | "SEC1" | "SEC2" | "SEC3" | "SEC4";

export function RiskManagementTab() {
  const { isEn } = useLanguage();
  const [hideBalances, setHideBalances] = React.useState<boolean>(true);
  const [reports, setReports] = React.useState<CroReport[]>([]);
  const [selectedReportId, setSelectedReportId] = React.useState<string | null>(
    null
  );
  const [stats, setStats] = React.useState<CroPortfolioStats | null>(null);
  const [playbookContent, setPlaybookContent] = React.useState<string>("");
  const [isLoadingData, setIsLoadingData] = React.useState<boolean>(true);
  const [isGenerating, setIsGenerating] = React.useState<boolean>(false);
  const [errorMsg, setErrorMsg] = React.useState<string | null>(null);
  const [isPlaybookOpen, setIsPlaybookOpen] = React.useState<boolean>(false);
  const [activeSectionFilter, setActiveSectionFilter] =
    React.useState<CroSectionFilter>("ALL");

  const fetchCroData = React.useCallback(async () => {
    try {
      setIsLoadingData(true);
      setErrorMsg(null);
      const res = await fetch("/api/cro-audit", { cache: "no-store" });
      if (!res.ok) {
        throw new Error(isEn ? "Failed to load CRO data." : "CRO verileri yüklenemedi.");
      }
      const data = await res.json();
      const loadedReports: CroReport[] = Array.isArray(data.reports)
        ? data.reports
        : [];
      setReports(loadedReports);
      setStats(data.stats || null);
      setPlaybookContent(data.playbookContent || "");
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : isEn
          ? "An unknown error occurred."
          : "Bilinmeyen bir hata oluştu."
      );
    } finally {
      setIsLoadingData(false);
    }
  }, [isEn]);

  React.useEffect(() => {
    fetchCroData();
  }, [fetchCroData]);

  // Filter CRO reports according to the selected global language pack (ENG vs TR)
  const filteredReports = React.useMemo(
    () =>
      reports.filter(
        (r) => (r.language || "TR") === (isEn ? "ENG" : "TR")
      ),
    [reports, isEn]
  );

  // Sync selectedReportId when language pack (isEn) or reports list changes
  React.useEffect(() => {
    setSelectedReportId((prevId) => {
      if (filteredReports.length === 0) return null;
      if (prevId && filteredReports.some((r) => r.id === prevId)) {
        return prevId;
      }
      if (prevId) {
        const prevReport = reports.find((r) => r.id === prevId);
        if (prevReport?.pairId) {
          const twin = filteredReports.find(
            (r) => r.pairId === prevReport.pairId
          );
          if (twin) return twin.id;
        }
      }
      return filteredReports[0].id;
    });
  }, [filteredReports, reports]);

  const handleGenerateReport = async () => {
    try {
      setIsGenerating(true);
      setErrorMsg(null);
      const res = await fetch("/api/cro-audit", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({}),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(
          data.error ||
            (isEn ? "Failed to generate risk analysis." : "Risk analizi üretilemedi.")
        );
      }
      if (Array.isArray(data.reports)) {
        const nextReports: CroReport[] = data.reports;
        setReports(nextReports);
        const targetLang = isEn ? "ENG" : "TR";
        const preferredNew =
          (isEn ? data.enReport : data.trReport) ||
          nextReports.find((r) => (r.language || "TR") === targetLang) ||
          data.report;
        if (preferredNew?.id) {
          setSelectedReportId(preferredNew.id);
        }
      } else if (data.report?.id) {
        setSelectedReportId(data.report.id);
      }
      if (data.stats) {
        setStats(data.stats);
      }
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : isEn
          ? "An error occurred while generating the risk report."
          : "Risk raporu üretilirken bir hata oluştu."
      );
    } finally {
      setIsGenerating(false);
    }
  };

  const selectedIndex = React.useMemo(() => {
    if (!selectedReportId) return 0;
    const idx = filteredReports.findIndex((r) => r.id === selectedReportId);
    return idx >= 0 ? idx : 0;
  }, [filteredReports, selectedReportId]);

  const currentReport = filteredReports[selectedIndex] || null;
  const kpiScoreReport = currentReport || reports[0] || null;
  const riskStyle = getRiskBadgeStyle(kpiScoreReport?.riskLevel);

  const cryptoOpenCount = stats
    ? (stats.categoryBreakdown["BTC/ETH"]?.active || 0) +
      (stats.categoryBreakdown["BTC/ETH"]?.pending || 0) +
      (stats.categoryBreakdown["ALTCOINS"]?.active || 0) +
      (stats.categoryBreakdown["ALTCOINS"]?.pending || 0)
    : 0;
  const totalOpenAndPending = stats
    ? stats.activeCount + stats.pendingCount
    : 0;
  const cryptoConcentrationPct =
    totalOpenAndPending > 0
      ? Math.round((cryptoOpenCount / totalOpenAndPending) * 100)
      : 0;

  return (
    <div className="space-y-6">
      {/* Top CRO Command Bar */}
      <div className="flex flex-col gap-4 rounded-2xl border border-zinc-800/90 bg-[#0d1017]/95 p-5 shadow-xl sm:flex-row sm:items-center sm:justify-between">
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="flex size-9 items-center justify-center rounded-xl border border-emerald-500/40 bg-emerald-500/15 text-emerald-400 shadow-[0_0_18px_rgba(16,185,129,0.2)]">
              <ShieldAlert className="size-5" />
            </div>
            <h2 className="text-lg sm:text-xl font-bold tracking-tight text-zinc-100">
              {isEn
                ? "Chief Risk Officer (CRO) — Portfolio & Strategy Audit"
                : "Chief Risk Officer (CRO) — Portföy & Strateji Denetimi"}
            </h2>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-0.5 text-[11px] font-medium text-emerald-300">
              <Lock className="size-3" />
              <span>{isEn ? "100% Read-Only" : "%100 Salt-Okunur (Read-Only)"}</span>
            </span>
          </div>
          <p className="text-xs sm:text-sm text-zinc-400">
            {isEn
              ? "100% read-only portfolio risk audit powered by CRO_PLAYBOOK.md rules, 5-layer macro correlation filter, and On-Chain metrics."
              : "CRO_PLAYBOOK.md kuralları, 5'li makro korelasyon filtresi ve On-Chain verileriyle %100 salt-okunur portföy risk denetimi."}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => setHideBalances((prev) => !prev)}
            title={
              hideBalances
                ? isEn
                  ? "Show Balances"
                  : "Bakiyeleri Göster"
                : isEn
                ? "Hide Balances"
                : "Bakiyeleri Gizle"
            }
            className="inline-flex items-center gap-2 rounded-xl border border-zinc-700/80 bg-[#141822] px-3.5 py-2.5 text-xs sm:text-sm font-medium text-zinc-200 hover:border-zinc-600 hover:bg-[#1a202c] transition-all cursor-pointer"
          >
            {hideBalances ? (
              <EyeOff className="size-4 text-amber-400" />
            ) : (
              <Eye className="size-4 text-zinc-400" />
            )}
            <span>
              {hideBalances
                ? isEn
                  ? "Show Balances"
                  : "Bakiyeleri Göster"
                : isEn
                ? "Hide Balances"
                : "Bakiyeleri Gizle"}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setIsPlaybookOpen(true)}
            className="inline-flex items-center gap-2 rounded-xl border border-zinc-700/80 bg-[#141822] px-3.5 py-2.5 text-xs sm:text-sm font-medium text-zinc-200 hover:border-zinc-600 hover:bg-[#1a202c] transition-all cursor-pointer"
          >
            <BookOpen className="size-4 text-emerald-400" />
            <span>{isEn ? "📖 CRO Rules (Playbook)" : "📖 CRO Kuralları (Playbook)"}</span>
          </button>

          <button
            type="button"
            onClick={handleGenerateReport}
            disabled={isGenerating}
            className="inline-flex items-center gap-2 rounded-xl border border-emerald-500/60 bg-emerald-500/20 px-4 py-2.5 text-xs sm:text-sm font-semibold text-emerald-200 shadow-[0_0_24px_rgba(16,185,129,0.25)] hover:bg-emerald-500/30 disabled:opacity-60 disabled:cursor-not-allowed transition-all cursor-pointer"
          >
            {isGenerating ? (
              <>
                <Loader2 className="size-4 animate-spin text-emerald-300" />
                <span>{isEn ? "Auditing..." : "Denetleniyor..."}</span>
              </>
            ) : (
              <>
                <Sparkles className="size-4 text-emerald-300" />
                <span>
                  {isEn ? "🛡️ Generate New Risk Audit" : "🛡️ Yeni Risk Analizi Üret"}
                </span>
              </>
            )}
          </button>
        </div>
      </div>

      {/* Live Portfolio KPI Summary Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5">
        {/* KPI 1: Active Setups */}
        <div className="rounded-xl border border-zinc-800/90 border-t-2 border-t-emerald-500/70 bg-[#0d1017]/90 p-4 shadow-md">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
              {isEn ? "Open Trades (Active)" : "Açık İşlemler (Active)"}
            </span>
            <Activity className="size-4 text-emerald-400" />
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-2xl font-bold font-mono text-emerald-400">
              {stats ? stats.activeCount : "—"}
            </span>
            <span className="text-xs text-zinc-500">
              {isEn ? "active positions/setups" : "aktif pozisyon/kurulum"}
            </span>
          </div>
          {stats && stats.activeSetups.length > 0 && (
            <div className="mt-3 flex flex-wrap gap-1">
              {Array.from(new Set(stats.activeSetups.map((s) => s.ticker)))
                .slice(0, 8)
                .map((ticker) => (
                  <span
                    key={ticker}
                    className="rounded border border-emerald-500/30 bg-emerald-500/10 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-emerald-300"
                  >
                    {ticker}
                  </span>
                ))}
              {new Set(stats.activeSetups.map((s) => s.ticker)).size > 8 && (
                <span className="rounded border border-zinc-800 bg-zinc-900 px-1.5 py-0.5 font-mono text-[10px] text-zinc-400">
                  +{new Set(stats.activeSetups.map((s) => s.ticker)).size - 8}
                </span>
              )}
            </div>
          )}
        </div>

        {/* KPI 2: Pending Setups */}
        <div className="rounded-xl border border-zinc-800/90 border-t-2 border-t-amber-500/70 bg-[#0d1017]/90 p-4 shadow-md">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
              {isEn ? "Pending Orders (Pending)" : "Bekleyen Emirler (Pending)"}
            </span>
            <Clock className="size-4 text-amber-400" />
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-2xl font-bold font-mono text-amber-400">
              {stats ? stats.pendingCount : "—"}
            </span>
            <span className="text-xs text-zinc-500">
              {isEn ? "queued setups" : "pusudaki kurulum"}
            </span>
          </div>
          {stats && stats.pendingSetups.length > 0 && (
            <div className="mt-3 flex flex-wrap gap-1">
              {Array.from(new Set(stats.pendingSetups.map((s) => s.ticker)))
                .slice(0, 8)
                .map((ticker) => (
                  <span
                    key={ticker}
                    className="rounded border border-amber-500/30 bg-amber-500/10 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-amber-300"
                  >
                    {ticker}
                  </span>
                ))}
              {new Set(stats.pendingSetups.map((s) => s.ticker)).size > 8 && (
                <span className="rounded border border-zinc-800 bg-zinc-900 px-1.5 py-0.5 font-mono text-[10px] text-zinc-400">
                  +{new Set(stats.pendingSetups.map((s) => s.ticker)).size - 8}
                </span>
              )}
            </div>
          )}
        </div>

        {/* KPI 3: Concentration & Stale Audit */}
        <div className="rounded-xl border border-zinc-800/90 border-t-2 border-t-cyan-500/70 bg-[#0d1017]/90 p-4 shadow-md">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
              {isEn ? "Portfolio Concentration & Hygiene" : "Portföy Yoğunlaşma & Hijyen"}
            </span>
            <Layers className="size-4 text-cyan-400" />
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-2xl font-bold font-mono text-zinc-100">
              %
              {stats?.livePortfolio && stats.livePortfolio.totalUsd > 0
                ? stats.livePortfolio.cryptoSharePct.toFixed(1)
                : cryptoConcentrationPct}
            </span>
            <span className="text-xs text-zinc-400">
              {isEn ? "Crypto Weight" : "Kripto Ağırlığı"}
              {stats?.livePortfolio && stats.livePortfolio.totalUsd > 0
                ? isEn
                  ? ` (Cash: %${stats.livePortfolio.cashSharePct.toFixed(1)})`
                  : ` (Nakit: %${stats.livePortfolio.cashSharePct.toFixed(1)})`
                : ""}
            </span>
          </div>
          <div className="mt-3 flex flex-wrap items-center gap-2 text-[11px]">
            <span className="inline-flex items-center gap-1 rounded border border-rose-500/30 bg-rose-500/10 px-2 py-0.5 text-rose-300">
              <span>{isEn ? "Stale (14d+):" : "Bayat (14g+):"}</span>
              <strong className="font-mono">{stats ? stats.staleCount : 0}</strong>
            </span>
            <span className="inline-flex items-center gap-1 rounded border border-amber-500/30 bg-amber-500/10 px-2 py-0.5 text-amber-300">
              <span>{isEn ? "Status Alert:" : "Statü Uyarısı:"}</span>
              <strong className="font-mono">
                {stats ? stats.potentialMismatchCount : 0}
              </strong>
            </span>
          </div>
        </div>

        {/* KPI 4: Portfolio FA Safety Score (0-100) */}
        <div className="rounded-xl border border-zinc-800/90 border-t-2 border-t-emerald-400/80 bg-[#0d1017]/90 p-4 shadow-md">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
              {isEn ? "🛡️ Portfolio FA Safety Score" : "🛡️ Portföy FA Güven Skoru"}
            </span>
            <ShieldCheck className="size-4 text-emerald-400" />
          </div>
          {stats?.livePortfolio?.faSafetySummary ? (
            <>
              <div className="mt-2 flex items-baseline gap-2">
                <span className="text-2xl font-bold font-mono text-emerald-400">
                  {stats.livePortfolio.faSafetySummary.weightedRiskAssetsScore.toFixed(1)}
                  <span className="text-sm font-normal text-zinc-500">/100</span>
                </span>
                <span className="text-[11px] text-zinc-400">
                  ({isEn ? "Total Portfolio:" : "Kasa Genel:"}{" "}
                  <strong className="font-mono text-zinc-200">
                    {stats.livePortfolio.faSafetySummary.weightedPortfolioScore.toFixed(1)}
                  </strong>
                  )
                </span>
              </div>
              <div className="mt-3 flex flex-wrap items-center gap-1.5 text-[10.5px]">
                <span className="inline-flex items-center gap-1 rounded border border-emerald-500/30 bg-emerald-500/10 px-1.5 py-0.5 text-emerald-300">
                  <span>{isEn ? "🟢 Core (≥85):" : "🟢 Omurga (≥85):"}</span>
                  <strong className="font-mono">
                    %{stats.livePortfolio.faSafetySummary.tiers.high.pctOfTotal.toFixed(1)}
                  </strong>
                </span>
                <span className="inline-flex items-center gap-1 rounded border border-rose-500/30 bg-rose-500/10 px-1.5 py-0.5 text-rose-300">
                  <span>{isEn ? "🔴 Speculative (<65):" : "🔴 Spekülatif (<65):"}</span>
                  <strong className="font-mono">
                    %{stats.livePortfolio.faSafetySummary.tiers.speculative.pctOfTotal.toFixed(1)} (
                    {stats.livePortfolio.faSafetySummary.tiers.speculative.count})
                  </strong>
                </span>
              </div>
            </>
          ) : (
            <div className="mt-3 text-xs text-zinc-500">
              {isEn ? "Calculating FA Safety Scores..." : "FA Güven Skorları hesaplanıyor..."}
            </div>
          )}
        </div>

        {/* KPI 5: Latest CRO Risk Score */}
        <div className="rounded-xl border border-zinc-800/90 border-t-2 border-t-indigo-500/70 bg-[#0d1017]/90 p-4 shadow-md">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
              {isEn ? "Latest CRO Risk Score" : "Son CRO Risk Skoru"}
            </span>
            <ShieldAlert className="size-4 text-indigo-400" />
          </div>
          {kpiScoreReport ? (
            <>
              <div className="mt-2 flex items-center gap-2.5">
                <span className="text-2xl font-bold font-mono text-zinc-100">
                  {kpiScoreReport.riskScore}
                  <span className="text-sm font-normal text-zinc-500">/100</span>
                </span>
                <span
                  className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-semibold ${riskStyle.bg}`}
                >
                  <span className={`size-1.5 rounded-full ${riskStyle.dot}`} />
                  {formatRiskLevelLabel(kpiScoreReport.riskLevel, isEn)} Risk
                </span>
              </div>
              <div className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-zinc-800">
                <div
                  className={`h-full transition-all ${riskStyle.bar}`}
                  style={{
                    width: `${Math.min(100, Math.max(5, kpiScoreReport.riskScore))}%`,
                  }}
                />
              </div>
            </>
          ) : (
            <div className="mt-3 text-xs text-zinc-500">
              {isEn
                ? "No report generated yet. Start your first audit using the top-right button."
                : "Henüz rapor üretilmedi. Sağ üstteki butonla ilk denetimi başlatın."}
            </div>
          )}
        </div>
      </div>

      {/* Loading State Banner when AI is generating */}
      {isGenerating && (
        <div className="rounded-2xl border border-emerald-500/40 bg-emerald-500/10 p-6 shadow-[0_0_30px_rgba(16,185,129,0.12)]">
          <div className="flex flex-col items-center justify-center gap-3 text-center">
            <Loader2 className="size-8 animate-spin text-emerald-400" />
            <div className="space-y-1">
              <h3 className="text-base font-bold text-emerald-200">
                {isEn
                  ? "CRO Agent is auditing portfolio, macro correlations, and TraderSF rules (Bilingual ENG + TR)..."
                  : "CRO Ajanı portföyü, makro korelasyonları ve TraderSF kurallarını çift dilli (ENG + TR) denetliyor..."}
              </h3>
              <p className="text-xs text-emerald-300/80">
                {isEn
                  ? `Reading CRO_PLAYBOOK.md • Scanning ${stats?.activeCount ?? 0} Active & ${stats?.pendingCount ?? 0} Pending trades • Cross-checking with BTC/ETH, FA Safety Scores (0–100) and On-Chain metrics (~10-20s)`
                  : `CRO_PLAYBOOK.md okunuyor • ${stats?.activeCount ?? 0} Active & ${stats?.pendingCount ?? 0} Pending işlem taranıyor • BTC/ETH, FA Güven Skorları (0–100) ve On-Chain verileriyle çapraz kontrol yapılıyor (~10-20 sn)`}
              </p>
            </div>
          </div>
        </div>
      )}

      {/* Error Message Banner */}
      {errorMsg && (
        <div className="flex items-center gap-3 rounded-xl border border-rose-500/40 bg-rose-500/10 px-4 py-3 text-sm text-rose-200">
          <AlertTriangle className="size-5 shrink-0 text-rose-400" />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* Live FA Safety Score & Portfolio Quality Matrix Card (Always visible when stats loaded) */}
      {!isLoadingData && stats?.livePortfolio?.faSafetySummary && (
        <div className="rounded-2xl border border-zinc-800/90 bg-[#0d1017]/95 p-5 shadow-lg">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2 border-b border-zinc-800/80 pb-3">
            <div className="flex items-center gap-2.5">
              <div className="flex size-8 items-center justify-center rounded-lg border border-emerald-500/35 bg-emerald-500/12 text-emerald-400">
                <ShieldCheck className="size-4" />
              </div>
              <div>
                <h3 className="text-sm sm:text-base font-bold text-zinc-100">
                  {isEn
                    ? "🛡️ FA Safety Score & Portfolio Quality Matrix (0–100 Safety Audit)"
                    : "🛡️ FA Güven Skoru & Portföy Kalite Matrisi (0–100 Safety Audit)"}
                </h3>
                <p className="text-xs text-zinc-400">
                  {isEn
                    ? "Dollar-weighted investment safety and quality-weight cross-audit based on the latest reports generated by FA Bot"
                    : "FA Bot tarafından üretilen en güncel raporlara göre dolar ağırlıklı yatırım güvenliği ve kalite-ağırlık çapraz denetimi"}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className="rounded-md border border-emerald-500/35 bg-emerald-500/10 px-2.5 py-1 text-emerald-300">
                {isEn ? "Risk Assets Avg:" : "Riskli Varlıklar Ort.:"}{" "}
                <strong className="font-mono">
                  {stats.livePortfolio.faSafetySummary.weightedRiskAssetsScore.toFixed(1)}/100
                </strong>
              </span>
              <span className="rounded-md border border-cyan-500/35 bg-cyan-500/10 px-2.5 py-1 text-cyan-300">
                {isEn ? "Total Portfolio (incl. Cash):" : "Kasa Genel (Nakit Dahil):"}{" "}
                <strong className="font-mono">
                  {stats.livePortfolio.faSafetySummary.weightedPortfolioScore.toFixed(1)}/100
                </strong>
              </span>
              <span className="rounded-md border border-zinc-800 bg-[#0a0d13] px-2.5 py-1 text-zinc-400">
                {isEn ? "Indexed FA Pool:" : "Taranan FA Havuzu:"}{" "}
                <strong className="font-mono text-zinc-200">
                  {stats.livePortfolio.faSafetySummary.totalUniqueFaAssetsIndexed}{" "}
                  {isEn ? "Unique Assets" : "Tekil Varlık"}
                </strong>{" "}
                ({stats.livePortfolio.faSafetySummary.ratedHoldingsCount}/
                {stats.livePortfolio.totalHoldingsCount}{" "}
                {isEn ? "Portfolio Matched" : "Portföy Eşleşmesi"})
              </span>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
            {/* Column 1: Category Weighted Safety & 3-Tier Distribution */}
            <div className="flex flex-col justify-between rounded-xl border border-zinc-800/80 bg-[#0a0d13]/90 p-4 space-y-3">
              <div>
                <h4 className="text-xs font-bold uppercase tracking-wider text-cyan-300 mb-2.5">
                  {isEn
                    ? "Category Weighted Safety & Tier Distribution"
                    : "Kategori Bazlı Ağırlıklı Güven & Kademe Dağılımı"}
                </h4>
                <div className="space-y-2">
                  {(["COMMODITIES", "STOCKS", "BIST", "CRYPTO", "CASH"] as const)
                    .filter((cat) => stats.livePortfolio?.faSafetySummary?.categoryScores[cat])
                    .map((cat) => {
                      const cInfo =
                        stats.livePortfolio!.faSafetySummary!.categoryScores[cat];
                      const scoreColor =
                        cInfo.weightedScore >= 85
                          ? "text-emerald-400"
                          : cInfo.weightedScore >= 65
                          ? "text-amber-400"
                          : "text-rose-400";
                      return (
                        <div
                          key={cat}
                          className="flex items-center justify-between rounded-lg border border-zinc-800/70 bg-[#111520] px-2.5 py-1.5 text-xs"
                        >
                          <div className="flex items-center gap-2">
                            <span className="font-mono font-bold text-zinc-200">
                              {cat}
                            </span>
                            <span className="text-[11px] text-zinc-400">
                              (%{cInfo.pct.toFixed(1)} • {cInfo.count}{" "}
                              {isEn ? "assets" : "varlık"})
                            </span>
                          </div>
                          <span className={`font-mono font-bold ${scoreColor}`}>
                            {cInfo.weightedScore.toFixed(1)}/100
                          </span>
                        </div>
                      );
                    })}
                </div>
              </div>

              {/* 3-Tier Horizontal Bar */}
              <div className="space-y-1.5 pt-2 border-t border-zinc-800/80">
                <div className="flex justify-between text-[11px] text-zinc-400">
                  <span className="text-emerald-300 font-medium">
                    🟢 ≥85: %{stats.livePortfolio.faSafetySummary.tiers.high.pctOfTotal.toFixed(1)}
                  </span>
                  <span className="text-amber-300 font-medium">
                    🟡 65–84: %{stats.livePortfolio.faSafetySummary.tiers.medium.pctOfTotal.toFixed(1)}
                  </span>
                  <span className="text-rose-300 font-medium">
                    🔴 &lt;65: %{stats.livePortfolio.faSafetySummary.tiers.speculative.pctOfTotal.toFixed(1)}
                  </span>
                </div>
                <div className="flex h-2 w-full overflow-hidden rounded-full bg-zinc-800">
                  <div
                    className="bg-emerald-500 h-full"
                    style={{
                      width: `${stats.livePortfolio.faSafetySummary.tiers.high.pctOfTotal}%`,
                    }}
                  />
                  <div
                    className="bg-amber-500 h-full"
                    style={{
                      width: `${stats.livePortfolio.faSafetySummary.tiers.medium.pctOfTotal}%`,
                    }}
                  />
                  <div
                    className="bg-rose-500 h-full"
                    style={{
                      width: `${stats.livePortfolio.faSafetySummary.tiers.speculative.pctOfTotal}%`,
                    }}
                  />
                </div>
              </div>
            </div>

            {/* Column 2: High-Safety Backbone Assets (>= 85/100) */}
            <div className="rounded-xl border border-emerald-500/25 bg-[#0a0d13]/90 p-4 space-y-2.5">
              <div className="flex items-center justify-between">
                <h4 className="text-xs font-bold uppercase tracking-wider text-emerald-300">
                  {isEn
                    ? "🟢 Core Backbone Assets (Safety ≥ 85/100)"
                    : "🟢 Omurga Varlıklar (Güven ≥ 85/100)"}
                </h4>
                <span className="rounded border border-emerald-500/30 bg-emerald-500/10 px-2 py-0.5 font-mono text-[10px] font-semibold text-emerald-300">
                  {stats.livePortfolio.faSafetySummary.tiers.high.count}{" "}
                  {isEn ? "Assets" : "Varlık"} • %
                  {stats.livePortfolio.faSafetySummary.tiers.high.pctOfTotal.toFixed(1)}{" "}
                  {isEn ? "Portfolio" : "Kasa"}
                </span>
              </div>
              <p className="text-[11px] text-zinc-400">
                {isEn
                  ? "Institutional backbone positions with the highest balance sheet, cash flow, or physical backing quality:"
                  : "Bilanço, nakit akışı veya fiziki teminat kalitesi en yüksek kurumsal omurga pozisyonları:"}
              </p>
              <div className="flex flex-wrap gap-1.5 pt-1">
                {stats.livePortfolio.faSafetySummary.tiers.high.items
                  .filter((item) => item.category !== "CASH")
                  .slice(0, 14)
                  .map((item) => (
                    <span
                      key={`${item.category}-${item.ticker}`}
                      className="inline-flex items-center gap-1 rounded-md border border-emerald-500/35 bg-emerald-500/10 px-2 py-1 font-mono text-[11px] text-emerald-200"
                    >
                      <strong className="text-emerald-300">{item.ticker}</strong>
                      <span className="text-emerald-400/90">{item.score}</span>
                      <span className="text-[10px] text-zinc-400">
                        (%{item.weightPct})
                      </span>
                    </span>
                  ))}
              </div>
            </div>

            {/* Column 3: Speculative (< 65/100) & Quality-Weight Alerts */}
            <div className="rounded-xl border border-rose-500/25 bg-[#0a0d13]/90 p-4 space-y-2.5">
              <div className="flex items-center justify-between">
                <h4 className="text-xs font-bold uppercase tracking-wider text-rose-300">
                  {isEn
                    ? "🔴 Speculative (<65) & Weight Alerts"
                    : "🔴 Spekülatif (<65) & Ağırlık Uyarıları"}
                </h4>
                <span className="rounded border border-rose-500/30 bg-rose-500/10 px-2 py-0.5 font-mono text-[10px] font-semibold text-rose-300">
                  {stats.livePortfolio.faSafetySummary.tiers.speculative.count}{" "}
                  {isEn ? "Speculative" : "Spekülatif"} • %
                  {stats.livePortfolio.faSafetySummary.tiers.speculative.pctOfTotal.toFixed(2)}
                </span>
              </div>

              {stats.livePortfolio.faSafetySummary.highWeightLowSafetyAlerts
                .length > 0 && (
                <div className="space-y-1.5">
                  {stats.livePortfolio.faSafetySummary.highWeightLowSafetyAlerts
                    .slice(0, 3)
                    .map((al) => (
                      <div
                        key={al.ticker}
                        className="rounded-lg border border-amber-500/35 bg-amber-500/10 px-2.5 py-1.5 text-[11px] text-amber-200"
                      >
                        <strong className="font-mono text-amber-300">
                          ⚠️ {al.ticker} ({al.score}/100 • %{al.weightPct}):
                        </strong>{" "}
                        <span>
                          {maskMonetaryValues(
                            isEn
                              ? al.score < 65
                                ? `Speculative / low-safety (${al.score}/100) asset carrying ${al.weightPct}% ($${al.valueUsd.toFixed(
                                    0
                                  )}) weight (strict stop-loss and 2x principal recovery required).`
                                : `Safety score is ${al.score}/100 (<85 Medium Safety), yet it accounts for ${al.weightPct}% ($${al.valueUsd.toFixed(
                                    0
                                  )}) of the entire portfolio (High Single-Asset Concentration Risk).`
                              : al.reason,
                            hideBalances
                          )}
                        </span>
                      </div>
                    ))}
                </div>
              )}

              <div className="flex flex-wrap gap-1.5 pt-1">
                {stats.livePortfolio.faSafetySummary.tiers.speculative.items.map(
                  (item) => (
                    <span
                      key={`${item.category}-${item.ticker}`}
                      className="inline-flex items-center gap-1 rounded-md border border-rose-500/35 bg-rose-500/10 px-2 py-0.5 font-mono text-[11px] text-rose-200"
                    >
                      <strong className="text-rose-300">{item.ticker}</strong>
                      <span className="text-rose-400">{item.score}</span>
                      <span className="text-[10px] text-zinc-400">
                        (%{item.weightPct})
                      </span>
                    </span>
                  )
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Report History Navigation & Selected Report View (Filtered by Active Language Pack) */}
      {isLoadingData ? (
        <div className="flex h-64 items-center justify-center rounded-2xl border border-zinc-800/80 bg-[#0d1017]/60">
          <div className="flex items-center gap-3 text-sm text-zinc-400">
            <Loader2 className="size-5 animate-spin text-emerald-400" />
            <span>
              {isEn
                ? "Loading CRO Risk Management data..."
                : "CRO Risk Yönetimi verileri yükleniyor..."}
            </span>
          </div>
        </div>
      ) : currentReport ? (
        <div className="space-y-5">
          {/* History Selector & Metadata Bar */}
          <div className="flex flex-col gap-3 rounded-xl border border-zinc-800/90 bg-[#0d1017]/95 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex flex-wrap items-center gap-2.5">
              <History className="size-4 text-emerald-400" />
              <span className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
                {isEn
                  ? `Audit Report History (${filteredReports.length} ENG Reports):`
                  : `Denetim Raporu Geçmişi (${filteredReports.length} TR Rapor):`}
              </span>
              <select
                value={currentReport.id}
                onChange={(e) => setSelectedReportId(e.target.value)}
                className="rounded-lg border border-zinc-700/80 bg-[#141822] px-3 py-1.5 text-xs font-medium text-zinc-100 focus:border-emerald-500 focus:outline-none"
              >
                {filteredReports.map((rep, idx) => {
                  const dt = new Date(rep.createdAt).toLocaleString(
                    isEn ? "en-US" : "tr-TR",
                    {
                      day: "2-digit",
                      month: "short",
                      year: "numeric",
                      hour: "2-digit",
                      minute: "2-digit",
                    }
                  );
                  return (
                    <option key={rep.id} value={rep.id}>
                      #{filteredReports.length - idx} — {dt} (
                      {formatRiskLevelLabel(rep.riskLevel, isEn)} Risk:{" "}
                      {rep.riskScore}/100) [
                      {rep.source === "cro-agent"
                        ? isEn
                          ? "CRO Agent"
                          : "CRO Ajanı"
                        : "Web AI"}
                      ]
                    </option>
                  );
                })}
              </select>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={selectedIndex >= filteredReports.length - 1}
                onClick={() =>
                  setSelectedReportId(
                    filteredReports[selectedIndex + 1]?.id || null
                  )
                }
                className="inline-flex items-center gap-1 rounded-lg border border-zinc-800 bg-[#141822] px-2.5 py-1 text-xs font-medium text-zinc-300 hover:bg-zinc-800 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
              >
                <ChevronLeft className="size-3.5" />
                <span>{isEn ? "Previous Report" : "Önceki Rapor"}</span>
              </button>
              <button
                type="button"
                disabled={selectedIndex <= 0}
                onClick={() =>
                  setSelectedReportId(
                    filteredReports[selectedIndex - 1]?.id || null
                  )
                }
                className="inline-flex items-center gap-1 rounded-lg border border-zinc-800 bg-[#141822] px-2.5 py-1 text-xs font-medium text-zinc-300 hover:bg-zinc-800 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
              >
                <span>{isEn ? "Next Report" : "Sonraki Rapor"}</span>
                <ChevronRight className="size-3.5" />
              </button>
            </div>
          </div>

          {/* Executive Summary Card with Visual SVG Semi-Circle Gauge */}
          <div className="rounded-2xl border border-emerald-500/35 bg-gradient-to-br from-[#0e151d] via-[#0d1017] to-[#111520] p-5 shadow-lg">
            <div className="flex flex-col gap-5 lg:flex-row lg:items-center">
              {/* Left: Semi-Circle Gauge */}
              <div className="shrink-0">
                <CroSemiCircleGauge
                  score={currentReport.riskScore}
                  level={currentReport.riskLevel}
                  isEn={isEn}
                />
              </div>

              {/* Right: Executive Summary & Audit Metadata */}
              <div className="min-w-0 flex-1 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-800/80 pb-2.5">
                  <div className="flex items-center gap-2">
                    <CheckCircle2 className="size-4 text-emerald-400" />
                    <h3 className="text-sm font-bold uppercase tracking-wider text-emerald-300">
                      {isEn
                        ? "Executive Risk Summary"
                        : "Yönetici Özeti (Executive Risk Summary)"}
                    </h3>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 text-xs text-zinc-400">
                    <span className="rounded-md border border-zinc-800 bg-[#0a0d13] px-2 py-0.5">
                      {isEn ? "Audit Date:" : "Denetim Tarihi:"}{" "}
                      <strong className="font-mono text-zinc-200">
                        {new Date(currentReport.createdAt).toLocaleString(
                          isEn ? "en-US" : "tr-TR"
                        )}
                      </strong>
                    </span>
                    <span className="rounded-md border border-zinc-800 bg-[#0a0d13] px-2 py-0.5">
                      {isEn ? "Source:" : "Kaynak:"}{" "}
                      <strong className="text-emerald-300">
                        {currentReport.source === "cro-agent"
                          ? isEn
                            ? "CRO Agent"
                            : "CRO Ajanı"
                          : "Web AI"}
                      </strong>
                    </span>
                    <span className="rounded-md border border-zinc-800 bg-[#0a0d13] px-2 py-0.5">
                      {isEn ? "Scanned Setups:" : "Taranan Kurulum:"}{" "}
                      <strong className="font-mono text-zinc-200">
                        {currentReport.portfolioSnapshot
                          ? `${currentReport.portfolioSnapshot.activeCount} Active / ${currentReport.portfolioSnapshot.pendingCount} Pending`
                          : stats
                            ? `${stats.activeCount} Active / ${stats.pendingCount} Pending`
                            : "—"}
                      </strong>
                    </span>
                  </div>
                </div>

                <p className="text-sm sm:text-base leading-relaxed text-zinc-200">
                  {renderInlineFormatted(
                    maskMonetaryValues(currentReport.executiveSummary, hideBalances)
                  )}
                </p>
              </div>
            </div>
          </div>

          {/* Section Filter Tabs (View Mode Selector) */}
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-zinc-800/90 bg-[#0d1017]/95 p-2">
            <div className="flex flex-wrap items-center gap-1.5">
              {(
                [
                  {
                    id: "ALL",
                    label: isEn ? "All Sections (2x2 Grid)" : "Tüm Bölümler (2x2 Grid)",
                  },
                  {
                    id: "SEC1",
                    label: isEn
                      ? "1. 🚨 Exposure & Correlation"
                      : "1. 🚨 Yığılma & Korelasyon",
                  },
                  {
                    id: "SEC2",
                    label: isEn
                      ? "2. 📐 Strategy & Rule Audit"
                      : "2. 📐 Strateji & Kural Denetimi",
                  },
                  {
                    id: "SEC3",
                    label: isEn ? "3. 🧹 Status & Hygiene" : "3. 🧹 Statü & Hijyen",
                  },
                  {
                    id: "SEC4",
                    label: isEn
                      ? "4. 🧠 Psychology & Scorecard"
                      : "4. 🧠 Psikoloji & Karne",
                  },
                ] as { id: CroSectionFilter; label: string }[]
              ).map((tab) => {
                const isActive = activeSectionFilter === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setActiveSectionFilter(tab.id)}
                    className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-all cursor-pointer ${
                      isActive
                        ? "border border-emerald-500/50 bg-emerald-500/15 text-emerald-200 shadow-[0_0_12px_rgba(16,185,129,0.18)]"
                        : "border border-transparent text-zinc-400 hover:bg-zinc-800/70 hover:text-zinc-200"
                    }`}
                  >
                    {tab.label}
                  </button>
                );
              })}
            </div>
            {activeSectionFilter !== "ALL" && (
              <span className="px-2 text-[11px] text-zinc-400">
                {isEn ? "Full-Width (Focus) View Active" : "Tam Genişlik (Odak) Görünümü Aktif"}
              </span>
            )}
          </div>

          {/* 4 Main CRO Audit Sections */}
          <div className="grid grid-cols-1 gap-5 xl:grid-cols-2">
            {/* Section 1: Exposure & Macro Correlation */}
            {(activeSectionFilter === "ALL" ||
              activeSectionFilter === "SEC1") && (
              <div
                className={`flex flex-col rounded-2xl border border-zinc-800/90 border-t-2 border-t-rose-500/60 bg-[#0d1017]/95 p-5 shadow-lg ${
                  activeSectionFilter !== "ALL" ? "xl:col-span-2" : ""
                }`}
              >
                <div className="mb-4 flex items-center gap-3 border-b border-zinc-800/80 pb-3">
                  <div className="flex size-8 items-center justify-center rounded-lg border border-rose-500/35 bg-rose-500/12 text-rose-400">
                    <AlertTriangle className="size-4" />
                  </div>
                  <div>
                    <h3 className="text-base font-bold text-zinc-100">
                      {isEn
                        ? "1. 🚨 Portfolio Exposure & Macro Correlation Risks"
                        : "1. 🚨 Portföy Yığılma & Makro Korelasyon Riskleri"}
                    </h3>
                    <p className="text-xs text-zinc-400">
                      {isEn
                        ? "Active/Pending breakdown, BTC/ETH/OTHERS correlation & On-Chain alignment"
                        : "Açık/Bekleyen dağılımı, BTC/ETH/OTHERS korelasyonu & On-Chain uyumu"}
                    </p>
                  </div>
                </div>
                <div className="flex-1">
                  <FormattedCroMarkdown
                    content={currentReport.sections.exposureAndCorrelation}
                    accentColor="rose"
                    isEn={isEn}
                    hideBalances={hideBalances}
                  />
                </div>
              </div>
            )}

            {/* Section 2: TraderSF Strategy & Rule Audit */}
            {(activeSectionFilter === "ALL" ||
              activeSectionFilter === "SEC2") && (
              <div
                className={`flex flex-col rounded-2xl border border-zinc-800/90 border-t-2 border-t-emerald-500/60 bg-[#0d1017]/95 p-5 shadow-lg ${
                  activeSectionFilter !== "ALL" ? "xl:col-span-2" : ""
                }`}
              >
                <div className="mb-4 flex items-center gap-3 border-b border-zinc-800/80 pb-3">
                  <div className="flex size-8 items-center justify-center rounded-lg border border-emerald-500/35 bg-emerald-500/12 text-emerald-400">
                    <Scale className="size-4" />
                  </div>
                  <div>
                    <h3 className="text-base font-bold text-zinc-100">
                      {isEn
                        ? "2. 📐 TraderSF Strategy & Rule Audit"
                        : "2. 📐 TraderSF Strateji & Kural Denetimi"}
                    </h3>
                    <p className="text-xs text-zinc-400">
                      {isEn
                        ? "RL deviation/reclaim, EQ 50% TP + Breakeven, OTE pyramiding & risk-free trades"
                        : "RL deviasyon/reclaim, EQ %50 TP + Breakeven, OTE piramit & 0 maliyetli işlemler"}
                    </p>
                  </div>
                </div>
                <div className="flex-1">
                  <FormattedCroMarkdown
                    content={currentReport.sections.strategyAudit}
                    accentColor="emerald"
                    isEn={isEn}
                    hideBalances={hideBalances}
                  />
                </div>
              </div>
            )}

            {/* Section 3: Status Mismatch & Stale Setups */}
            {(activeSectionFilter === "ALL" ||
              activeSectionFilter === "SEC3") && (
              <div
                className={`flex flex-col rounded-2xl border border-zinc-800/90 border-t-2 border-t-amber-500/60 bg-[#0d1017]/95 p-5 shadow-lg ${
                  activeSectionFilter !== "ALL" ? "xl:col-span-2" : ""
                }`}
              >
                <div className="mb-4 flex items-center gap-3 border-b border-zinc-800/80 pb-3">
                  <div className="flex size-8 items-center justify-center rounded-lg border border-amber-500/35 bg-amber-500/12 text-amber-400">
                    <FileWarning className="size-4" />
                  </div>
                  <div>
                    <h3 className="text-base font-bold text-zinc-100">
                      {isEn
                        ? "3. 🧹 Status Mismatches & Stale Setups"
                        : "3. 🧹 Statü Uyumsuzlukları & Bayatlamış (Stale) Analizler"}
                    </h3>
                    <p className="text-xs text-zinc-400">
                      {isEn
                        ? "Notes mentioning closed/sold positions and setups not updated for 14+ days (Read-Only List)"
                        : "Notunda kapattım/sattım geçenler ve 14+ gün güncellenmemiş kayıtlar (Salt-Okunur Liste)"}
                    </p>
                  </div>
                </div>
                <div className="flex-1">
                  <FormattedCroMarkdown
                    content={currentReport.sections.statusAndStaleAudit}
                    accentColor="amber"
                    isEn={isEn}
                    hideBalances={hideBalances}
                  />
                </div>
              </div>
            )}

            {/* Section 4: Psychology, Profit Protection & Performance */}
            {(activeSectionFilter === "ALL" ||
              activeSectionFilter === "SEC4") && (
              <div
                className={`flex flex-col rounded-2xl border border-zinc-800/90 border-t-2 border-t-purple-500/60 bg-[#0d1017]/95 p-5 shadow-lg ${
                  activeSectionFilter !== "ALL" ? "xl:col-span-2" : ""
                }`}
              >
                <div className="mb-4 flex items-center gap-3 border-b border-zinc-800/80 pb-3">
                  <div className="flex size-8 items-center justify-center rounded-lg border border-purple-500/35 bg-purple-500/12 text-purple-400">
                    <Brain className="size-4" />
                  </div>
                  <div>
                    <h3 className="text-base font-bold text-zinc-100">
                      {isEn
                        ? "4. 🧠 Psychology, Profit Protection & Performance Scorecard"
                        : "4. 🧠 Psikoloji, Kâr Koruma & Performans Karnesi"}
                    </h3>
                    <p className="text-xs text-zinc-400">
                      {isEn
                        ? "Strengths (Edge), profit leakage points (Leak), and concrete action plan"
                        : "Güçlü yönler (Edge), kâr sızıntısı noktaları (Leak) ve somut aksiyon planı"}
                    </p>
                  </div>
                </div>
                <div className="flex-1">
                  <FormattedCroMarkdown
                    content={currentReport.sections.psychologyAndPerformance}
                    accentColor="purple"
                    isEn={isEn}
                    hideBalances={hideBalances}
                  />
                </div>
              </div>
            )}
          </div>
        </div>
      ) : (
        <div className="flex flex-col items-center justify-center gap-4 rounded-2xl border border-zinc-800/80 bg-[#0d1017]/70 p-12 text-center">
          <ShieldAlert className="size-12 text-emerald-400/80" />
          <div className="max-w-lg space-y-1.5">
            <h3 className="text-lg font-bold text-zinc-100">
              {isEn
                ? reports.length > 0
                  ? "No English (ENG) CRO Audit Report Found Yet"
                  : "No CRO Risk Analysis Report Found Yet"
                : "Henüz CRO Risk Analizi Raporu Bulunmuyor"}
            </h3>
            <p className="text-sm text-zinc-400">
              {isEn ? (
                reports.length > 0 ? (
                  <>
                    No English (<code>ENG</code>) CRO audit report found yet. Existing
                    historical audits ({reports.length}) are available under the{" "}
                    <strong>TR</strong> language pack, or click{" "}
                    <strong>&ldquo;🛡️ Generate New Risk Audit&rdquo;</strong> above to
                    generate a new bilingual (<strong>ENG + TR</strong>) audit.
                  </>
                ) : (
                  <>
                    Click the <strong>&ldquo;🛡️ Generate New Risk Audit&rdquo;</strong>{" "}
                    button at the top right to audit all your open/pending trades against{" "}
                    <code>CRO_PLAYBOOK.md</code> rules.
                  </>
                )
              ) : (
                <>
                  Sağ üstteki <strong>&ldquo;🛡️ Yeni Risk Analizi Üret&rdquo;</strong>{" "}
                  butonuna tıklayarak tüm açık/bekleyen işlemlerinizi{" "}
                  <code>CRO_PLAYBOOK.md</code> kurallarına göre denetleyebilirsiniz.
                </>
              )}
            </p>
          </div>
          <button
            type="button"
            onClick={handleGenerateReport}
            disabled={isGenerating}
            className="inline-flex items-center gap-2 rounded-xl border border-emerald-500/60 bg-emerald-500/20 px-5 py-2.5 text-sm font-semibold text-emerald-200 hover:bg-emerald-500/30 transition-all cursor-pointer"
          >
            <Sparkles className="size-4 text-emerald-300" />
            <span>
              {isEn
                ? reports.length > 0
                  ? "🛡️ Generate New Bilingual (ENG + TR) CRO Audit"
                  : "🛡️ Generate First CRO Risk Audit"
                : "🛡️ İlk CRO Risk Analizini Üret"}
            </span>
          </button>
        </div>
      )}

      {/* Playbook Viewer Modal (Fixed Large Size per User Rule) */}
      <Dialog open={isPlaybookOpen} onOpenChange={setIsPlaybookOpen}>
        <DialogContent className="w-[92vw] sm:max-w-[92vw] max-w-6xl h-[92vh] max-h-[92vh] flex flex-col overflow-hidden border-zinc-800 bg-[#0b0d13] text-zinc-100 p-0">
          <DialogHeader className="shrink-0 border-b border-zinc-800/90 px-6 py-4 pr-14">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <DialogTitle className="flex items-center gap-2.5 text-lg font-bold text-zinc-100">
                <BookOpen className="size-5 text-emerald-400" />
                <span>
                  {isEn
                    ? "Shared CRO Rule & Memory File (CRO_PLAYBOOK.md)"
                    : "Ortak CRO Kural & Hafıza Dosyası (CRO_PLAYBOOK.md)"}
                </span>
              </DialogTitle>
              <button
                type="button"
                onClick={() => setHideBalances((prev) => !prev)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-700/80 bg-[#141822] px-3 py-1.5 text-xs font-medium text-zinc-200 hover:border-zinc-600 hover:bg-[#1a202c] transition-all cursor-pointer"
              >
                {hideBalances ? (
                  <EyeOff className="size-3.5 text-amber-400" />
                ) : (
                  <Eye className="size-3.5 text-zinc-400" />
                )}
                <span>
                  {hideBalances
                    ? isEn
                      ? "Show Balances"
                      : "Bakiyeleri Göster"
                    : isEn
                    ? "Hide Balances"
                    : "Bakiyeleri Gizle"}
                </span>
              </button>
            </div>
            <DialogDescription className="text-xs text-zinc-400">
              {isEn ? "File Path:" : "Dosya Yolu:"}{" "}
              <code className="text-emerald-300">
                ./CRO_PLAYBOOK.md
              </code>{" "}
              {isEn
                ? "— Every new rule you teach the Antigravity CRO Agent is stored here and read live by both the web app and the agent."
                : "— Antigravity CRO Ajanı ile öğrettiğiniz her yeni kural buraya eklenir ve hem web uygulaması hem de ajan tarafından canlı okunur."}
            </DialogDescription>
          </DialogHeader>
          <div className="flex-1 overflow-y-auto p-6">
            <pre className="whitespace-pre-wrap font-mono text-xs sm:text-sm leading-relaxed text-zinc-200 bg-[#080a0e] p-5 rounded-xl border border-zinc-800/80">
              {maskMonetaryValues(playbookContent, hideBalances)}
            </pre>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
