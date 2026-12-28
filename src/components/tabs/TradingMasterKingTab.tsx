"use client";

import React, { useState, useEffect, useCallback, useMemo } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { useLanguage } from "@/lib/i18n";
import { maskMonetaryValues, PRIVACY_MASK_TOKEN } from "@/lib/privacy-mask";
import {
  Crown,
  Sparkles,
  Loader2,
  RefreshCw,
  Trash2,
  Clock,
  CheckCircle2,
  ArrowUpRight,
  ArrowDownRight,
  FileText,
  Calendar,
  TrendingUp,
  ShieldCheck,
  AlertCircle,
  Layers,
  Eye,
  EyeOff,
} from "lucide-react";

interface MasterKingReportItem {
  id: string;
  jobId: string | null;
  title: string;
  language: string;
  summary: string;
  marketRegime: string;
  actionVerdict: string;
  highlightsJson: unknown;
  contentMd: string;
  portfolioSnapshotJson: unknown;
  customNote: string | null;
  modelUsed: string;
  createdAt: string;
  updatedAt: string;
}

interface RecentTransactionItem {
  id: string;
  ticker: string;
  category: string;
  type: string;
  quantity: number;
  unitPriceUsd: number;
  totalUsd: number;
  date: string;
  note: string | null;
}

interface PortfolioSummaryData {
  asOf: string;
  totalHoldingsCount: number;
  totalTransactionsCount: number;
  buyCount: number;
  sellCount: number;
  totalUsd: number;
  totalEur: number;
  totalTry: number;
  totalBtc: number;
  cashUsd: number;
  cashSharePct: number;
}

interface ActiveMasterKingJob {
  jobId: string;
  startedAt: number;
  language: "TR" | "EN";
  customNote: string;
}

const ACTIVE_JOB_STORAGE_KEY = "vsftrade_master_king_active_job";

function formatElapsed(sec: number): string {
  const safe = Math.max(0, Math.floor(sec));
  const mm = String(Math.floor(safe / 60)).padStart(2, "0");
  const ss = String(safe % 60).padStart(2, "0");
  return `${mm}:${ss}`;
}

function formatDateTime(iso: string, isEn: boolean): string {
  try {
    return new Date(iso).toLocaleString(isEn ? "en-US" : "tr-TR", {
      day: "2-digit",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  } catch {
    return iso;
  }
}

function formatShortDate(iso: string): string {
  try {
    return new Date(iso).toISOString().slice(0, 10);
  } catch {
    return iso.slice(0, 10);
  }
}

function formatPrice(val: number): string {
  if (!Number.isFinite(val)) return "0";
  if (val >= 100) {
    return val.toLocaleString("en-US", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    });
  }
  if (val >= 1) {
    return val.toLocaleString("en-US", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 4,
    });
  }
  return val.toLocaleString("en-US", {
    minimumFractionDigits: 4,
    maximumFractionDigits: 6,
  });
}

function formatQty(val: number): string {
  if (!Number.isFinite(val)) return "0";
  if (val >= 100) return val.toLocaleString("en-US", { maximumFractionDigits: 2 });
  if (val >= 1) return val.toLocaleString("en-US", { maximumFractionDigits: 4 });
  return val.toLocaleString("en-US", { maximumFractionDigits: 6 });
}

function getRegimeBadgeClass(regime: string): string {
  const u = (regime || "").toUpperCase();
  if (u.includes("RISK_ON") || u.includes("BULL")) {
    return "border-emerald-500/45 bg-emerald-500/15 text-emerald-300";
  }
  if (u.includes("ACCUM")) {
    return "border-emerald-500/45 bg-emerald-500/15 text-emerald-300";
  }
  if (u.includes("CAUT") || u.includes("NEUTRAL")) {
    return "border-amber-500/45 bg-amber-500/15 text-amber-300";
  }
  if (u.includes("RISK_OFF") || u.includes("BEAR")) {
    return "border-rose-500/45 bg-rose-500/15 text-rose-300";
  }
  return "border-zinc-700 bg-zinc-800/80 text-zinc-300";
}

function getVerdictBadgeClass(verdict: string): string {
  const u = (verdict || "").toUpperCase();
  if (u.includes("DEPLOY") || u.includes("ACCUM") || u.includes("BUY")) {
    return "border-emerald-500/45 bg-emerald-500/15 text-emerald-300";
  }
  if (u.includes("PROFIT") || u.includes("TRIM") || u.includes("SELL")) {
    return "border-amber-500/45 bg-amber-500/15 text-amber-300";
  }
  if (u.includes("DEFEN") || u.includes("CASH") || u.includes("WAIT")) {
    return "border-rose-500/45 bg-rose-500/15 text-rose-300";
  }
  return "border-emerald-500/45 bg-emerald-500/15 text-emerald-300";
}

function renderInlineMarkdown(text: string): React.ReactNode[] {
  const tokens: React.ReactNode[] = [];
  const pattern = /(\*\*[^*]+\*\*|`[^`]+`|\*[^*]+\*)/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  let keyIdx = 0;

  while ((match = pattern.exec(text)) !== null) {
    if (match.index > lastIndex) {
      tokens.push(text.slice(lastIndex, match.index));
    }
    const raw = match[0];
    if (raw.startsWith("**") && raw.endsWith("**")) {
      tokens.push(
        <strong key={`b-${keyIdx++}`} className="font-semibold text-zinc-100">
          {raw.slice(2, -2)}
        </strong>
      );
    } else if (raw.startsWith("`") && raw.endsWith("`")) {
      tokens.push(
        <code
          key={`c-${keyIdx++}`}
          className="rounded border border-zinc-700/80 bg-zinc-900/90 px-1.5 py-0.5 font-mono text-[11px] text-amber-300"
        >
          {raw.slice(1, -1)}
        </code>
      );
    } else if (raw.startsWith("*") && raw.endsWith("*")) {
      tokens.push(
        <em key={`i-${keyIdx++}`} className="italic text-zinc-200">
          {raw.slice(1, -1)}
        </em>
      );
    }
    lastIndex = pattern.lastIndex;
  }

  if (lastIndex < text.length) {
    tokens.push(text.slice(lastIndex));
  }
  return tokens;
}

function isTableSeparatorLine(line: string): boolean {
  const trimmed = line.trim();
  if (!trimmed.includes("|")) return false;
  const cleaned = trimmed.replace(/^\|/, "").replace(/\|$/, "");
  const cells = cleaned.split("|").map((c) => c.trim());
  return (
    cells.length >= 2 &&
    cells.every((c) => /^:?-{2,}:?$/.test(c))
  );
}

function parseTableCells(line: string): string[] {
  const trimmed = line.trim().replace(/^\|/, "").replace(/\|$/, "");
  return trimmed.split("|").map((c) => c.trim());
}

function isEmptyTableRow(cells: string[]): boolean {
  return cells.every((c) => {
    const t = c.trim();
    return t === "" || t === "-" || t === "—" || t === "–";
  });
}

function isMergedAssetAndSafetyTable(headers: string[]): boolean {
  if (headers.length !== 8) return false;
  const h0 = headers[0].toLowerCase();
  const h4 = headers[4].toLowerCase();
  const leftMatches =
    h0.includes("category") ||
    h0.includes("asset class") ||
    h0.includes("kategori") ||
    h0.includes("varlık sınıfı");
  const rightMatches =
    h4.includes("safety tier") ||
    h4.includes("cro safety") ||
    h4.includes("güven katman") ||
    h4.includes("guven katman");
  return leftMatches && rightMatches;
}

function renderSingleTableCard(
  headers: string[],
  rows: string[][],
  key: string,
  cardTitle?: string
) {
  const cleanRows = rows.filter((r) => !isEmptyTableRow(r));
  return (
    <div
      key={key}
      className="overflow-x-auto rounded-lg border border-zinc-800/90 bg-[#080b11]"
    >
      {cardTitle && (
        <div className="border-b border-zinc-800/90 bg-[#111726] px-3 py-2 font-mono text-[11px] font-bold uppercase tracking-wider text-amber-300">
          {cardTitle}
        </div>
      )}
      <table className="w-full border-collapse text-left text-xs">
        <thead>
          <tr className="border-b border-zinc-800 bg-[#0f1420]">
            {headers.map((cell, ci) => (
              <th
                key={ci}
                className="px-3 py-2 font-mono text-[11px] font-bold uppercase tracking-wider text-zinc-200 whitespace-nowrap"
              >
                {renderInlineMarkdown(cell)}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-zinc-800/70">
          {cleanRows.map((row, ri) => (
            <tr key={ri} className="hover:bg-zinc-900/50 transition-colors">
              {headers.map((_, ci) => (
                <td
                  key={ci}
                  className="px-3 py-2 text-zinc-300 align-top leading-relaxed"
                >
                  {renderInlineMarkdown(row[ci] || "")}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function StrategyMarkdownRenderer({
  content,
  hideBalances,
  isEn,
}: {
  content: string;
  hideBalances: boolean;
  isEn: boolean;
}) {
  const maskedContent = useMemo(
    () => maskMonetaryValues(content, hideBalances),
    [content, hideBalances]
  );

  const blocks = useMemo(() => {
    const lines = maskedContent.replace(/\r\n/g, "\n").split("\n");
    const elements: React.ReactNode[] = [];
    let i = 0;
    let blockKey = 0;

    const consumeTableAt = (
      startIdx: number
    ): { headers: string[]; rows: string[][]; nextIdx: number } | null => {
      if (
        startIdx + 1 >= lines.length ||
        !lines[startIdx].trim().includes("|") ||
        !isTableSeparatorLine(lines[startIdx + 1])
      ) {
        return null;
      }
      const headers = parseTableCells(lines[startIdx]);
      let idx = startIdx + 2;
      const rows: string[][] = [];
      while (idx < lines.length && lines[idx].trim().includes("|")) {
        rows.push(parseTableCells(lines[idx]));
        idx++;
      }
      return { headers, rows, nextIdx: idx };
    };

    while (i < lines.length) {
      const line = lines[i];
      const trimmed = line.trim();

      if (!trimmed) {
        i++;
        continue;
      }

      // Horizontal rule
      if (/^(?:---|\*\*\*|___)$/.test(trimmed)) {
        elements.push(
          <hr key={`hr-${blockKey++}`} className="my-4 border-zinc-800/90" />
        );
        i++;
        continue;
      }

      // Headings
      const headingMatch = trimmed.match(/^(#{1,4})\s+(.+)$/);
      if (headingMatch) {
        const level = headingMatch[1].length;
        const headingText = headingMatch[2];
        if (level === 1) {
          elements.push(
            <h1
              key={`h1-${blockKey++}`}
              className="mt-5 mb-2.5 border-b border-zinc-800 pb-2 text-lg font-bold tracking-tight text-amber-300"
            >
              {renderInlineMarkdown(headingText)}
            </h1>
          );
        } else if (level === 2) {
          elements.push(
            <h2
              key={`h2-${blockKey++}`}
              className="mt-5 mb-2 flex items-center gap-2 border-b border-zinc-800/80 pb-1.5 text-base font-bold text-emerald-300"
            >
              {renderInlineMarkdown(headingText)}
            </h2>
          );
        } else if (level === 3) {
          elements.push(
            <h3
              key={`h3-${blockKey++}`}
              className="mt-4 mb-1.5 text-sm font-bold text-emerald-300"
            >
              {renderInlineMarkdown(headingText)}
            </h3>
          );
        } else {
          elements.push(
            <h4
              key={`h4-${blockKey++}`}
              className="mt-3 mb-1 text-xs font-bold uppercase tracking-wider text-zinc-300"
            >
              {renderInlineMarkdown(headingText)}
            </h4>
          );
        }
        i++;
        continue;
      }

      // GFM Table (with auto-split for 8-col merged Asset Class + CRO Safety Tier & side-by-side consecutive 3-5 col tables)
      const firstTable = consumeTableAt(i);
      if (firstTable) {
        i = firstTable.nextIdx;

        // Case A: Merged 8-column dual table -> auto-split into two independent 4-column cards side-by-side
        if (isMergedAssetAndSafetyTable(firstTable.headers)) {
          const leftHeaders = firstTable.headers.slice(0, 4);
          const rightHeaders = firstTable.headers.slice(4, 8);
          const leftRows = firstTable.rows.map((r) => r.slice(0, 4));
          const rightRows = firstTable.rows.map((r) => r.slice(4, 8));
          const keyBase = `dual-split-${blockKey++}`;
          elements.push(
            <div
              key={keyBase}
              className="my-3 grid grid-cols-1 gap-4 xl:grid-cols-2 items-start"
            >
              {renderSingleTableCard(
                leftHeaders,
                leftRows,
                `${keyBase}-left`,
                isEn ? "Asset Class Breakdown" : "Varlık Sınıfı Dağılımı"
              )}
              {renderSingleTableCard(
                rightHeaders,
                rightRows,
                `${keyBase}-right`,
                isEn ? "CRO Safety-Tier Breakdown" : "CRO Güven Katmanı Dağılımı"
              )}
            </div>
          );
          continue;
        }

        // Case B: Two consecutive independent 3-5 column tables -> render side-by-side in 2 cards
        if (firstTable.headers.length >= 3 && firstTable.headers.length <= 5) {
          let lookahead = i;
          while (lookahead < lines.length && lines[lookahead].trim() === "") {
            lookahead++;
          }
          const secondTable = consumeTableAt(lookahead);
          if (
            secondTable &&
            secondTable.headers.length >= 3 &&
            secondTable.headers.length <= 5
          ) {
            i = secondTable.nextIdx;
            const hLeft = firstTable.headers[0]?.toLowerCase() || "";
            const hRight = secondTable.headers[0]?.toLowerCase() || "";
            const isAssetSafetyPair =
              (hLeft.includes("category") ||
                hLeft.includes("asset class") ||
                hLeft.includes("kategori")) &&
              (hRight.includes("safety tier") ||
                hRight.includes("cro safety") ||
                hRight.includes("güven katman"));
            const keyBase = `dual-seq-${blockKey++}`;
            elements.push(
              <div
                key={keyBase}
                className="my-3 grid grid-cols-1 gap-4 xl:grid-cols-2 items-start"
              >
                {renderSingleTableCard(
                  firstTable.headers,
                  firstTable.rows,
                  `${keyBase}-left`,
                  isAssetSafetyPair
                    ? isEn
                      ? "Asset Class Breakdown"
                      : "Varlık Sınıfı Dağılımı"
                    : undefined
                )}
                {renderSingleTableCard(
                  secondTable.headers,
                  secondTable.rows,
                  `${keyBase}-right`,
                  isAssetSafetyPair
                    ? isEn
                      ? "CRO Safety-Tier Breakdown"
                      : "CRO Güven Katmanı Dağılımı"
                    : undefined
                )}
              </div>
            );
            continue;
          }
        }

        elements.push(
          <div key={`tbl-wrap-${blockKey++}`} className="my-3">
            {renderSingleTableCard(
              firstTable.headers,
              firstTable.rows,
              `tbl-${blockKey}`
            )}
          </div>
        );
        continue;
      }

      // Blockquote
      if (trimmed.startsWith(">")) {
        const quoteLines: string[] = [];
        while (i < lines.length && lines[i].trim().startsWith(">")) {
          quoteLines.push(lines[i].trim().replace(/^>\s?/, ""));
          i++;
        }
        elements.push(
          <blockquote
            key={`bq-${blockKey++}`}
            className="my-3 rounded-r-lg border-l-2 border-amber-500/70 bg-amber-500/5 px-3.5 py-2 text-xs leading-relaxed text-zinc-300"
          >
            {quoteLines.map((ql, qi) => (
              <p key={qi} className={qi > 0 ? "mt-1" : ""}>
                {renderInlineMarkdown(ql)}
              </p>
            ))}
          </blockquote>
        );
        continue;
      }

      // Unordered list
      if (/^[-*•]\s+/.test(trimmed)) {
        const listItems: string[] = [];
        while (i < lines.length && /^[-*•]\s+/.test(lines[i].trim())) {
          listItems.push(lines[i].trim().replace(/^[-*•]\s+/, ""));
          i++;
        }
        elements.push(
          <ul
            key={`ul-${blockKey++}`}
            className="my-2.5 space-y-1.5 pl-4 text-xs sm:text-[13px] leading-relaxed text-zinc-300 list-disc marker:text-emerald-400"
          >
            {listItems.map((li, liIdx) => (
              <li key={liIdx}>{renderInlineMarkdown(li)}</li>
            ))}
          </ul>
        );
        continue;
      }

      // Ordered list
      if (/^\d+[.)]\s+/.test(trimmed)) {
        const listItems: string[] = [];
        while (i < lines.length && /^\d+[.)]\s+/.test(lines[i].trim())) {
          listItems.push(lines[i].trim().replace(/^\d+[.)]\s+/, ""));
          i++;
        }
        elements.push(
          <ol
            key={`ol-${blockKey++}`}
            className="my-2.5 space-y-1.5 pl-5 text-xs sm:text-[13px] leading-relaxed text-zinc-300 list-decimal marker:text-amber-400 marker:font-mono"
          >
            {listItems.map((li, liIdx) => (
              <li key={liIdx}>{renderInlineMarkdown(li)}</li>
            ))}
          </ol>
        );
        continue;
      }

      // Paragraph
      const paraLines: string[] = [];
      while (
        i < lines.length &&
        lines[i].trim() !== "" &&
        !/^(#{1,4}\s+|[-*•]\s+|\d+[.)]\s+|>|---|\*\*\*|___)/.test(
          lines[i].trim()
        ) &&
        !(
          lines[i].trim().includes("|") &&
          i + 1 < lines.length &&
          isTableSeparatorLine(lines[i + 1])
        )
      ) {
        paraLines.push(lines[i].trim());
        i++;
      }
      if (paraLines.length > 0) {
        elements.push(
          <p
            key={`p-${blockKey++}`}
            className="my-2 text-xs sm:text-[13px] leading-relaxed text-zinc-300"
          >
            {renderInlineMarkdown(paraLines.join(" "))}
          </p>
        );
      } else {
        i++;
      }
    }

    return elements;
  }, [maskedContent, isEn]);

  return <div className="space-y-1">{blocks}</div>;
}

export function TradingMasterKingTab() {
  const { isEn } = useLanguage();

  const [hideBalances, setHideBalances] = useState<boolean>(true);
  const [reports, setReports] = useState<MasterKingReportItem[]>([]);
  const [recentTransactions, setRecentTransactions] = useState<
    RecentTransactionItem[]
  >([]);
  const [portfolioSummary, setPortfolioSummary] =
    useState<PortfolioSummaryData | null>(null);
  const [selectedReportId, setSelectedReportId] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [customNote, setCustomNote] = useState<string>("");
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [activeJob, setActiveJob] = useState<ActiveMasterKingJob | null>(null);
  const [elapsedSec, setElapsedSec] = useState<number>(0);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [pendingDeleteId, setPendingDeleteId] = useState<string | null>(null);

  const fetchDashboardData = useCallback(
    async (selectId?: string | null) => {
      setIsLoading(true);
      try {
        const res = await fetch("/api/master-king", { cache: "no-store" });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const data = await res.json();
        const nextReports: MasterKingReportItem[] = Array.isArray(data.reports)
          ? data.reports
          : [];
        setReports(nextReports);
        setRecentTransactions(
          Array.isArray(data.recentTransactions) ? data.recentTransactions : []
        );
        setPortfolioSummary(data.portfolioSummary || null);

        if (selectId) {
          setSelectedReportId(selectId);
        } else {
          setSelectedReportId((prev) => {
            if (prev && nextReports.some((r) => r.id === prev)) return prev;
            return nextReports.length > 0 ? nextReports[0].id : null;
          });
        }
      } catch (err) {
        console.error("Failed to fetch Master King data:", err);
        setErrorMsg(
          isEn
            ? "Failed to load Trading Master King reports."
            : "Trading Master King raporları yüklenirken hata oluştu."
        );
      } finally {
        setIsLoading(false);
      }
    },
    [isEn]
  );

  // Initial load + restore any in-flight job from localStorage
  useEffect(() => {
    void fetchDashboardData();
    try {
      const saved = localStorage.getItem(ACTIVE_JOB_STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved) as ActiveMasterKingJob;
        if (
          parsed?.jobId &&
          parsed?.startedAt &&
          Date.now() - parsed.startedAt < 1000 * 60 * 20
        ) {
          setActiveJob(parsed);
        } else {
          localStorage.removeItem(ACTIVE_JOB_STORAGE_KEY);
        }
      }
    } catch {
      // Ignore storage errors
    }
  }, [fetchDashboardData]);

  // Real-time MM:SS timer while generating
  useEffect(() => {
    if (!activeJob) {
      setElapsedSec(0);
      return;
    }
    const updateElapsed = () => {
      setElapsedSec(Math.floor((Date.now() - activeJob.startedAt) / 1000));
    };
    updateElapsed();
    const timer = setInterval(updateElapsed, 1000);
    return () => clearInterval(timer);
  }, [activeJob]);

  // Poll GET /api/master-king?jobId=... while activeJob is running
  useEffect(() => {
    if (!activeJob) return;
    let cancelled = false;

    const pollJob = async () => {
      try {
        const res = await fetch(
          `/api/master-king?jobId=${encodeURIComponent(activeJob.jobId)}`,
          { cache: "no-store" }
        );
        if (!res.ok || cancelled) return;
        const data = await res.json();
        if (data?.status === "failed") {
          if (cancelled) return;
          setActiveJob(null);
          try {
            localStorage.removeItem(ACTIVE_JOB_STORAGE_KEY);
          } catch {
            // Ignore storage errors
          }
          setErrorMsg((isEn ? data.errorEn : data.error) || "failed");
          return;
        }
        if (data?.status === "completed" && data?.report) {
          if (cancelled) return;
          setActiveJob(null);
          try {
            localStorage.removeItem(ACTIVE_JOB_STORAGE_KEY);
          } catch {
            // Ignore storage errors
          }
          setSuccessMsg(
            isEn
              ? "New Trading Master King strategy report generated and archived!"
              : "Yeni Trading Master King strateji & aksiyon planı raporu üretildi ve arşivlendi!"
          );
          setTimeout(() => setSuccessMsg(null), 6000);
          await fetchDashboardData(data.report.id);
        }
      } catch {
        // Retry on next tick
      }
    };

    const interval = setInterval(pollJob, 3000);
    void pollJob();
    return () => {
      cancelled = true;
      clearInterval(interval);
    };
  }, [activeJob, fetchDashboardData, isEn]);

  const handleGenerateReport = async () => {
    if (isSubmitting || activeJob) return;
    setErrorMsg(null);
    setSuccessMsg(null);
    setIsSubmitting(true);

    try {
      const targetLang: "TR" | "EN" = isEn ? "EN" : "TR";
      const res = await fetch("/api/master-king", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          language: targetLang,
          customNote: customNote.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok || !data?.jobId) {
        throw new Error(
          data?.error ||
            (isEn
              ? "Failed to trigger Trading Master King."
              : "Trading Master King ajanı tetiklenemedi.")
        );
      }

      const nextJob: ActiveMasterKingJob = {
        jobId: data.jobId,
        startedAt: data.startedAt || Date.now(),
        language: targetLang,
        customNote: customNote.trim(),
      };
      setActiveJob(nextJob);
      setCustomNote("");
      try {
        localStorage.setItem(ACTIVE_JOB_STORAGE_KEY, JSON.stringify(nextJob));
      } catch {
        // Ignore storage errors
      }
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : isEn
          ? "Unexpected error while starting report generation."
          : "Rapor üretimi başlatılırken beklenmeyen bir hata oluştu."
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDeleteReport = (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    setPendingDeleteId(id);
  };

  const confirmDeleteReport = async () => {
    const id = pendingDeleteId;
    if (!id) return;
    setPendingDeleteId(null);

    setDeletingId(id);
    try {
      const res = await fetch(
        `/api/master-king?id=${encodeURIComponent(id)}`,
        { method: "DELETE" }
      );
      if (!res.ok) throw new Error("Delete failed");
      setReports((prev) => {
        const next = prev.filter((r) => r.id !== id);
        if (selectedReportId === id) {
          setSelectedReportId(next.length > 0 ? next[0].id : null);
        }
        return next;
      });
    } catch (err) {
      console.error("Failed to delete report:", err);
      setErrorMsg(
        isEn ? "Failed to delete report." : "Rapor silinirken hata oluştu."
      );
    } finally {
      setDeletingId(null);
    }
  };

  const selectedReport = useMemo(
    () => reports.find((r) => r.id === selectedReportId) || null,
    [reports, selectedReportId]
  );

  const selectedHighlights = useMemo<string[]>(() => {
    if (!selectedReport || !Array.isArray(selectedReport.highlightsJson)) {
      return [];
    }
    return selectedReport.highlightsJson
      .map((item) => String(item ?? "").trim())
      .filter(Boolean);
  }, [selectedReport]);

  return (
    <div className="space-y-5">
      {/* Top Control Header */}
      <div className="rounded-xl border border-amber-500/30 bg-[#0d1017]/95 p-4 shadow-lg">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2.5">
              <div className="flex size-9 items-center justify-center rounded-lg border border-amber-500/40 bg-amber-500/12 text-amber-400">
                <Crown className="size-4.5" />
              </div>
              <h2 className="font-mono text-sm sm:text-base font-bold text-zinc-100">
                {isEn
                  ? "Trading Master King — Portfolio Strategy & Action Plan"
                  : "Trading Master King — Portföy Strateji & Aksiyon Planı"}
              </h2>
            </div>
            <p className="text-xs text-zinc-400 pl-0 sm:pl-11">
              {isEn
                ? "Reads live Portfolio Holdings, BUY/SELL Transaction History, FA Safety Scores, and the Monthly Plan to produce an institutional strategy & action report without resetting agent memory."
                : "Canlı Portföy Varlıklarını, BUY/SELL İşlem Geçmişini, FA Güven Skorlarını ve Aylık Planı okuyarak ajan hafızasını sıfırlamadan kurumsal strateji ve aksiyon raporu üretir."}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setHideBalances((prev) => !prev)}
              aria-pressed={hideBalances}
              className={`h-9 gap-1.5 text-xs font-medium cursor-pointer transition-colors ${
                hideBalances
                  ? "border-amber-500/45 bg-amber-500/12 text-amber-300 hover:bg-amber-500/20"
                  : "border-zinc-800 bg-[#12161f] text-zinc-300 hover:border-emerald-500/40 hover:text-emerald-300"
              }`}
            >
              {hideBalances ? (
                <EyeOff className="size-3.5" />
              ) : (
                <Eye className="size-3.5" />
              )}
              <span>
                {isEn
                  ? hideBalances
                    ? "Balances Hidden"
                    : "Show Balances"
                  : hideBalances
                  ? "Bakiyeler Gizli"
                  : "Bakiyeleri Göster"}
              </span>
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => void fetchDashboardData()}
              disabled={isLoading}
              className="h-9 gap-1.5 border-zinc-800 bg-[#12161f] text-xs text-zinc-300 hover:border-amber-500/40 hover:text-amber-300 cursor-pointer"
            >
              <RefreshCw
                className={`size-3.5 ${isLoading ? "animate-spin" : ""}`}
              />
              <span>{isEn ? "Refresh" : "Yenile"}</span>
            </Button>
          </div>
        </div>

        {/* Focus Note Input + Generate Action Bar */}
        <div className="mt-4 flex flex-col gap-2.5 sm:flex-row sm:items-center border-t border-zinc-800/80 pt-3.5">
          <div className="relative flex-1">
            <Input
              value={customNote}
              onChange={(e) => setCustomNote(e.target.value)}
              disabled={isSubmitting || Boolean(activeJob)}
              placeholder={
                isEn
                  ? "Optional focus note (e.g., Monthly contribution arrived, review recent buys...)"
                  : "İsteğe bağlı odak notu (örn. Aylık birikim geldi, son alımlarımı yorumla...)"
              }
              className="h-9 border-zinc-800 bg-[#090b10] text-xs text-zinc-100 placeholder:text-zinc-500 focus-visible:border-amber-500/60"
            />
          </div>
          <Button
            type="button"
            onClick={handleGenerateReport}
            disabled={isSubmitting || Boolean(activeJob)}
            className="h-9 gap-2 border border-[#1ECB85] bg-[#1ECB85] px-4 text-xs font-bold text-[#0C0F16] hover:bg-[#1ECB85]/90 disabled:opacity-50 cursor-pointer shrink-0"
          >
            {isSubmitting || activeJob ? (
              <Loader2 className="size-3.5 animate-spin" />
            ) : (
              <Crown className="size-3.5" />
            )}
            <span>
              {activeJob
                ? isEn
                  ? `Generating... (${formatElapsed(elapsedSec)})`
                  : `Üretiliyor... (${formatElapsed(elapsedSec)})`
                : isEn
                ? "👑 Generate Strategy Report"
                : "👑 Güncel Durum & Plan Raporu Üret"}
            </span>
          </Button>
        </div>
      </div>

      {/* Error / Success Alerts */}
      {errorMsg && (
        <div className="flex items-center justify-between gap-2 rounded-xl border border-rose-500/45 bg-rose-500/12 px-4 py-3 text-xs text-rose-200">
          <div className="flex items-center gap-2">
            <AlertCircle className="size-4 text-rose-400 shrink-0" />
            <span>{errorMsg}</span>
          </div>
          <button
            type="button"
            onClick={() => setErrorMsg(null)}
            className="text-rose-300 hover:text-white cursor-pointer text-xs font-mono"
          >
            ✕
          </button>
        </div>
      )}

      {successMsg && (
        <div className="flex items-center justify-between gap-2 rounded-xl border border-emerald-500/45 bg-emerald-500/12 px-4 py-3 text-xs text-emerald-200">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="size-4 text-emerald-400 shrink-0" />
            <span>{successMsg}</span>
          </div>
          <button
            type="button"
            onClick={() => setSuccessMsg(null)}
            className="text-emerald-300 hover:text-white cursor-pointer text-xs font-mono"
          >
            ✕
          </button>
        </div>
      )}

      {/* Live Generation Progress Card */}
      {activeJob && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-[2px] border border-[#1ECB85]/45 bg-[#1ECB85]/10 px-4 py-3.5">
          <div className="flex items-center gap-3">
            <Loader2 className="size-5 animate-spin text-amber-400 shrink-0" />
            <div>
              <div className="text-xs sm:text-sm font-bold text-amber-200">
                {isEn
                  ? "Trading Master King is analyzing your portfolio, BUY/SELL history & action plan..."
                  : "Trading Master King portföyünüzü, BUY/SELL geçmişinizi ve gelecek planını analiz ediyor..."}
              </div>
              <div className="text-[11px] text-amber-200/75 font-mono">
                {isEn
                  ? `Memory Preserved • Job: ${activeJob.jobId}`
                  : `Hafıza Korunuyor • Görev: ${activeJob.jobId}`}
              </div>
            </div>
          </div>
          <Badge
            variant="outline"
            className="border-amber-500/50 bg-black/40 font-mono text-xs font-bold text-amber-300"
          >
            ⏱️ {formatElapsed(elapsedSec)}
          </Badge>
        </div>
      )}

      {/* Main 2-Column Workspace: Left ~70% Report Viewer | Right ~30% Recent Transactions + Archive */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12 items-start">
        {/* Left Main Area (~70%) */}
        <div className="lg:col-span-8 space-y-4">
          {isLoading ? (
            <div className="flex h-72 items-center justify-center rounded-xl border border-zinc-800/80 bg-[#0d1017]/70">
              <div className="flex items-center gap-2.5 text-sm text-zinc-400">
                <RefreshCw className="size-4 animate-spin text-amber-400" />
                <span>
                  {isEn
                    ? "Loading Trading Master King reports..."
                    : "Trading Master King raporları yükleniyor..."}
                </span>
              </div>
            </div>
          ) : !selectedReport ? (
            <div className="flex min-h-[380px] flex-col items-center justify-center gap-4 rounded-xl border border-dashed border-amber-500/30 bg-[#0d1017]/75 px-6 py-12 text-center">
              <div className="flex size-14 items-center justify-center rounded-[2px] border border-[#1ECB85]/40 bg-[#1ECB85]/12 text-[#1ECB85]">
                <Crown className="size-7" />
              </div>
              <div className="space-y-1.5 max-w-lg">
                <h3 className="font-mono text-base font-bold text-zinc-100">
                  {isEn
                    ? "No Strategy Reports Generated Yet"
                    : "Henüz Strateji & Aksiyon Planı Raporu Üretilmedi"}
                </h3>
                <p className="text-xs leading-relaxed text-zinc-400">
                  {isEn
                    ? "Click the button below to trigger Trading Master King. It will evaluate your live holdings, recent BUY/SELL transactions, cash allocation buckets, and produce a structured action plan."
                    : "Aşağıdaki butona tıklayarak Trading Master King ajanını tetikleyin. Canlı varlıklarınızı, son BUY/SELL işlemlerinizi, nakit kova durumunu ve aylık planınızı değerlendirip kurumsal aksiyon raporu üretecektir."}
                </p>
              </div>
              <Button
                type="button"
                onClick={handleGenerateReport}
                disabled={isSubmitting || Boolean(activeJob)}
                className="gap-2 bg-[#1ECB85] px-5 text-xs font-bold text-[#0C0F16] hover:bg-[#1ECB85]/90 cursor-pointer"
              >
                <Sparkles className="size-4" />
                <span>
                  {isEn
                    ? "👑 Generate Strategy Report"
                    : "👑 Güncel Durum & Plan Raporu Üret"}
                </span>
              </Button>
            </div>
          ) : (
            <article className="rounded-xl border border-zinc-800/90 bg-[#0d1017]/95 shadow-xl overflow-hidden">
              {/* Report Institutional Header */}
              <div className="border-b border-zinc-800/90 bg-[#101521]/90 p-5 space-y-3">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="space-y-1.5 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge
                        variant="outline"
                        className="border-zinc-700 bg-zinc-800/80 font-mono text-[10px] text-zinc-300"
                      >
                        {selectedReport.language}
                      </Badge>
                      <span className="inline-flex items-center gap-1 font-mono text-[11px] text-zinc-400">
                        <Calendar className="size-3" />
                        {formatDateTime(selectedReport.createdAt, isEn)}
                      </span>
                    </div>
                    <h3 className="text-base sm:text-lg font-bold text-zinc-100 leading-snug">
                      {maskMonetaryValues(selectedReport.title, hideBalances)}
                    </h3>
                  </div>

                  {/* Regime & Verdict Badges */}
                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <Badge
                      variant="outline"
                      className={`font-mono text-[11px] font-bold ${getRegimeBadgeClass(
                        selectedReport.marketRegime
                      )}`}
                    >
                      <TrendingUp className="size-3 mr-1" />
                      {isEn ? "Regime:" : "Rejim:"} {selectedReport.marketRegime}
                    </Badge>
                    <Badge
                      variant="outline"
                      className={`font-mono text-[11px] font-bold ${getVerdictBadgeClass(
                        selectedReport.actionVerdict
                      )}`}
                    >
                      <ShieldCheck className="size-3 mr-1" />
                      {isEn ? "Verdict:" : "Karar:"}{" "}
                      {selectedReport.actionVerdict}
                    </Badge>
                  </div>
                </div>

                {selectedReport.customNote && (
                  <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/8 px-3 py-2 text-xs text-emerald-200">
                    <span className="font-mono font-semibold text-emerald-300 mr-1.5">
                      {isEn ? "Focus Note:" : "Odak Notu:"}
                    </span>
                    <span>
                      {maskMonetaryValues(
                        selectedReport.customNote,
                        hideBalances
                      )}
                    </span>
                  </div>
                )}

                {selectedReport.summary && (
                  <div className="rounded-lg border border-zinc-800 bg-[#090b10]/90 p-3.5 text-xs sm:text-[13px] leading-relaxed text-zinc-200">
                    {maskMonetaryValues(selectedReport.summary, hideBalances)}
                  </div>
                )}

                {selectedHighlights.length > 0 && (
                  <div className="space-y-1.5 pt-1">
                    <div className="font-mono text-[10px] font-bold uppercase tracking-wider text-zinc-400">
                      {isEn ? "Key Strategic Highlights" : "Öne Çıkan Stratejik Maddeler"}
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {selectedHighlights.map((hl, idx) => (
                        <div
                          key={idx}
                          className="flex items-start gap-2 rounded-lg border border-emerald-500/25 bg-emerald-500/6 px-3 py-2 text-xs text-zinc-200"
                        >
                          <CheckCircle2 className="size-3.5 text-emerald-400 shrink-0 mt-0.5" />
                          <span className="leading-snug">
                            {maskMonetaryValues(hl, hideBalances)}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              {/* Markdown Report Body */}
              <div className="p-5 sm:p-6">
                <StrategyMarkdownRenderer
                  content={selectedReport.contentMd}
                  hideBalances={hideBalances}
                  isEn={isEn}
                />
              </div>
            </article>
          )}
        </div>

        {/* Right Panel (~30%): Recent BUY/SELL Transactions + Past Plan Archive */}
        <div className="lg:col-span-4 space-y-5">
          {/* Card 1: Recent Portfolio Transactions (BUY / SELL Summary) */}
          <section className="rounded-xl border border-zinc-800/90 bg-[#0d1017]/95 overflow-hidden">
            <div className="flex items-center justify-between border-b border-zinc-800/90 bg-[#11151f]/95 px-4 py-3">
              <div className="flex items-center gap-2 min-w-0">
                <Layers className="size-4 text-emerald-400 shrink-0" />
                <h3 className="font-mono text-xs sm:text-sm font-bold text-zinc-100 truncate">
                  {isEn
                    ? "Recent Portfolio Trades"
                    : "Son Portföy İşlemleri (Buy/Sell)"}
                </h3>
              </div>
              <Badge
                variant="outline"
                className="border-zinc-700 bg-zinc-800/80 font-mono text-[10px] text-zinc-300 shrink-0"
              >
                {recentTransactions.length}
              </Badge>
            </div>

            {portfolioSummary && (
              <div className="grid grid-cols-3 divide-x divide-zinc-800/80 border-b border-zinc-800/80 bg-[#090b10] text-center">
                <div className="px-2 py-2">
                  <div className="font-mono text-[10px] text-zinc-500">
                    {isEn ? "Holdings" : "Varlık"}
                  </div>
                  <div className="font-mono text-xs font-bold text-zinc-100">
                    {portfolioSummary.totalHoldingsCount}
                  </div>
                </div>
                <div className="px-2 py-2">
                  <div className="font-mono text-[10px] text-zinc-500">
                    BUY / SELL
                  </div>
                  <div className="font-mono text-xs font-bold">
                    <span className="text-emerald-400">
                      {portfolioSummary.buyCount}
                    </span>
                    <span className="text-zinc-500 mx-1">/</span>
                    <span className="text-rose-400">
                      {portfolioSummary.sellCount}
                    </span>
                  </div>
                </div>
                <div className="px-2 py-2">
                  <div className="font-mono text-[10px] text-zinc-500">
                    {isEn ? "Cash %" : "Nakit %"}
                  </div>
                  <div className="font-mono text-xs font-bold text-emerald-300">
                    %{portfolioSummary.cashSharePct}
                  </div>
                </div>
              </div>
            )}

            <div className="max-h-72 overflow-y-auto divide-y divide-zinc-800/70">
              {recentTransactions.length === 0 ? (
                <div className="px-4 py-8 text-center text-xs text-zinc-500">
                  {isEn
                    ? "No BUY/SELL transactions recorded yet."
                    : "Henüz kayıtlı BUY/SELL portföy işlemi bulunmuyor."}
                </div>
              ) : (
                recentTransactions.slice(0, 15).map((tx) => {
                  const isBuy = tx.type === "BUY";
                  return (
                    <div
                      key={tx.id}
                      className="flex items-center justify-between gap-2 px-3.5 py-2.5 hover:bg-[#11151f]/70 transition-colors"
                    >
                      <div className="flex min-w-0 items-center gap-2">
                        <span
                          className={`inline-flex items-center gap-0.5 rounded border px-1.5 py-0.5 font-mono text-[10px] font-bold shrink-0 ${
                            isBuy
                              ? "border-emerald-500/40 bg-emerald-500/12 text-emerald-300"
                              : "border-rose-500/40 bg-rose-500/12 text-rose-300"
                          }`}
                        >
                          {isBuy ? (
                            <ArrowDownRight className="size-2.5" />
                          ) : (
                            <ArrowUpRight className="size-2.5" />
                          )}
                          {tx.type}
                        </span>
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <span className="font-mono text-xs font-bold text-zinc-100">
                              {tx.ticker}
                            </span>
                            <span className="font-mono text-[10px] text-zinc-500">
                              {formatShortDate(tx.date)}
                            </span>
                          </div>
                          <div className="font-mono text-[10px] text-zinc-400 truncate">
                            {formatQty(tx.quantity)} @{" "}
                            {hideBalances
                              ? PRIVACY_MASK_TOKEN
                              : `$${formatPrice(tx.unitPriceUsd)}`}
                          </div>
                        </div>
                      </div>
                      <div className="text-right shrink-0">
                        <div className="font-mono text-xs font-semibold text-zinc-200">
                          {hideBalances
                            ? PRIVACY_MASK_TOKEN
                            : `$${formatPrice(tx.totalUsd)}`}
                        </div>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </section>

          {/* Card 2: Past Strategy Plans Archive */}
          <section className="rounded-xl border border-zinc-800/90 bg-[#0d1017]/95 overflow-hidden">
            <div className="flex items-center justify-between border-b border-zinc-800/90 bg-[#11151f]/95 px-4 py-3">
              <div className="flex items-center gap-2 min-w-0">
                <FileText className="size-4 text-amber-400 shrink-0" />
                <h3 className="font-mono text-xs sm:text-sm font-bold text-zinc-100 truncate">
                  {isEn ? "Strategy Plan Archive" : "Geçmiş Plan Arşivi"}
                </h3>
              </div>
              <Badge
                variant="outline"
                className="border-amber-500/40 bg-amber-500/10 font-mono text-[10px] text-amber-300 shrink-0"
              >
                {reports.length}
              </Badge>
            </div>

            <div className="max-h-[420px] overflow-y-auto divide-y divide-zinc-800/70">
              {reports.length === 0 ? (
                <div className="px-4 py-8 text-center text-xs text-zinc-500">
                  {isEn
                    ? "Archived strategy plans will appear here."
                    : "Üretilen strateji planları burada arşivlenecektir."}
                </div>
              ) : (
                reports.map((rep) => {
                  const isSelected = rep.id === selectedReportId;
                  return (
                    <div
                      key={rep.id}
                      onClick={() => setSelectedReportId(rep.id)}
                      className={`group flex items-start justify-between gap-2 px-3.5 py-3 transition-colors cursor-pointer ${
                        isSelected
                          ? "bg-amber-500/10 border-l-2 border-amber-400"
                          : "hover:bg-[#11151f]/80 border-l-2 border-transparent"
                      }`}
                    >
                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="font-medium text-xs text-zinc-100 line-clamp-2 group-hover:text-amber-300 transition-colors">
                          {maskMonetaryValues(rep.title, hideBalances)}
                        </div>
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="inline-flex items-center gap-1 font-mono text-[10px] text-zinc-400">
                            <Clock className="size-2.5" />
                            {formatDateTime(rep.createdAt, isEn)}
                          </span>
                          <span
                            className={`rounded border px-1 py-0.5 font-mono text-[9px] font-bold ${getVerdictBadgeClass(
                              rep.actionVerdict
                            )}`}
                          >
                            {rep.actionVerdict}
                          </span>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={(e) => void handleDeleteReport(rep.id, e)}
                        disabled={deletingId === rep.id}
                        title={isEn ? "Delete Report" : "Raporu Sil"}
                        className="mt-0.5 rounded p-1.5 text-zinc-500 hover:bg-rose-500/15 hover:text-rose-400 transition-colors cursor-pointer shrink-0"
                      >
                        {deletingId === rep.id ? (
                          <Loader2 className="size-3.5 animate-spin" />
                        ) : (
                          <Trash2 className="size-3.5" />
                        )}
                      </button>
                    </div>
                  );
                })
              )}
            </div>
          </section>
        </div>
      </div>

      <AlertDialog
        open={Boolean(pendingDeleteId)}
        onOpenChange={(open) => {
          if (!open) setPendingDeleteId(null);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {isEn ? "Delete Strategy Report?" : "Strateji Raporu Silinsin mi?"}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {isEn
                ? "Are you sure you want to permanently remove this strategy report from the archive?"
                : "Bu strateji raporunu arşivden kalıcı olarak silmek istediğinize emin misiniz?"}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>
              {isEn ? "Cancel" : "İptal"}
            </AlertDialogCancel>
            <AlertDialogAction
              onClick={() => void confirmDeleteReport()}
              className="bg-[#E03B42] text-white hover:bg-[#E03B42]/90"
            >
              {isEn ? "Delete" : "Sil"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
