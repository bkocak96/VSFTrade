"use client";

import * as React from "react";
import { createPortal } from "react-dom";
import { Button } from "@/components/ui/button";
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
import {
  CloudDownload,
  RotateCcw,
  Loader2,
  CheckCircle2,
  Shield,
  Database,
  Sparkles,
  Search,
  RefreshCw,
  FileJson,
  Eye,
  Copy,
  Check,
  X,
  ChevronLeft,
  ChevronRight,
  HardDriveDownload,
  PackageCheck,
} from "lucide-react";
import { getLocalTodayInputValue } from "@/lib/utils";
import { useLanguage } from "@/lib/i18n";

type AdminTab = "backup" | "database";

type DbTableKey =
  | "techAnalysis"
  | "fundamental"
  | "portfolioHolding"
  | "portfolioTransaction"
  | "faSafetyScoreHistory"
  | "paTopic"
  | "paMaterial"
  | "tradingViewScript"
  | "backtestStrategy"
  | "backtestRun"
  | "backtestTrade"
  | "livetestTrade"
  | "marketDataSync"
  | "marketCandle";

interface AdminDatabaseResponse {
  counts: Record<DbTableKey, number> & { totalRecords: number };
  tables: Record<DbTableKey, Array<Record<string, any>>>;
}

const DB_TABLE_META: Array<{
  key: DbTableKey;
  modelName: string;
  labelEn: string;
  labelTr: string;
}> = [
  {
    key: "techAnalysis",
    modelName: "TechAnalysis",
    labelEn: "Trading Journal (TA)",
    labelTr: "İşlem Günlüğü (TA)",
  },
  {
    key: "fundamental",
    modelName: "Fundamental",
    labelEn: "Fundamental & On-Chain",
    labelTr: "Temel & On-Chain",
  },
  {
    key: "portfolioHolding",
    modelName: "PortfolioHolding",
    labelEn: "Portfolio Holdings",
    labelTr: "Portföy Varlıkları",
  },
  {
    key: "portfolioTransaction",
    modelName: "PortfolioTransaction",
    labelEn: "Portfolio Transactions (Lots)",
    labelTr: "Portföy Alım Geçmişi (Lotlar)",
  },
  {
    key: "faSafetyScoreHistory",
    modelName: "FaSafetyScoreHistory",
    labelEn: "FA Safety Score History",
    labelTr: "FA Güven Skoru Geçmişi",
  },
  {
    key: "paTopic",
    modelName: "PaTopic",
    labelEn: "PA Class Topics",
    labelTr: "PA Eğitim Konuları",
  },
  {
    key: "paMaterial",
    modelName: "PaMaterial",
    labelEn: "PA Class Materials",
    labelTr: "PA Eğitim Materyalleri",
  },
  {
    key: "tradingViewScript",
    modelName: "TradingViewScript",
    labelEn: "TradingView Scripts",
    labelTr: "TradingView İndikatörleri",
  },
  {
    key: "backtestStrategy",
    modelName: "BacktestStrategy",
    labelEn: "Backtest Strategies",
    labelTr: "Backtest Stratejileri",
  },
  {
    key: "backtestRun",
    modelName: "BacktestRun",
    labelEn: "Backtest Runs",
    labelTr: "Backtest Oturumları",
  },
  {
    key: "backtestTrade",
    modelName: "BacktestTrade",
    labelEn: "Backtest Trades",
    labelTr: "Backtest İşlemleri",
  },
  {
    key: "livetestTrade",
    modelName: "LivetestTrade",
    labelEn: "Livetest Trades (TA Bot Journal)",
    labelTr: "Livetest İşlemleri (TA Bot Günlüğü)",
  },
  {
    key: "marketDataSync",
    modelName: "MarketDataSync",
    labelEn: "Market Data Sync",
    labelTr: "Piyasa Veri Envanteri",
  },
  {
    key: "marketCandle",
    modelName: "MarketCandle",
    labelEn: "Market Candles (OHLCV)",
    labelTr: "Piyasa Mumları (OHLCV)",
  },
];

function formatShortDate(val: unknown): string {
  if (!val) return "—";
  const str = String(val);
  if (/^\d{4}-\d{2}-\d{2}/.test(str)) return str.slice(0, 10);
  const d = new Date(str);
  if (Number.isNaN(d.getTime())) return str;
  return d.toISOString().slice(0, 10);
}

function truncateText(val: unknown, maxLen = 88): string {
  if (val === null || val === undefined) return "—";
  const clean = String(val).replace(/\s+/g, " ").trim();
  if (!clean) return "—";
  return clean.length > maxLen ? `${clean.slice(0, maxLen)}…` : clean;
}

export function BackupControls({
  collapsed = false,
}: {
  collapsed?: boolean;
} = {}) {
  const { isEn } = useLanguage();
  const [mounted, setMounted] = React.useState(false);
  const [portalOpen, setPortalOpen] = React.useState(false);
  const [activeTab, setActiveTab] = React.useState<AdminTab>("backup");

  const [exportingMode, setExportingMode] = React.useState<"full" | "fresh" | null>(null);
  const [isRestoring, setIsRestoring] = React.useState(false);
  const [restoreProgress, setRestoreProgress] = React.useState<string | null>(null);
  const [pendingFile, setPendingFile] = React.useState<File | null>(null);
  const [statusMessage, setStatusMessage] = React.useState<string | null>(null);
  const fileInputRef = React.useRef<HTMLInputElement | null>(null);

  // Gemini API Key Settings state
  const [hasGeminiKey, setHasGeminiKey] = React.useState<boolean>(false);
  const [maskedGeminiKey, setMaskedGeminiKey] = React.useState<string | null>(null);
  const [apiKeyInput, setApiKeyInput] = React.useState<string>("");
  const [savingApiKey, setSavingApiKey] = React.useState<boolean>(false);

  // Reset All 7 AI Agents state
  const [resetAgentsConfirmOpen, setResetAgentsConfirmOpen] = React.useState<boolean>(false);
  const [resettingAgents, setResettingAgents] = React.useState<boolean>(false);
  const [resetAgentsResult, setResetAgentsResult] = React.useState<
    Array<{ key: string; title: string; newId: string | null }> | null
  >(null);

  // Database Explorer state
  const [dbData, setDbData] = React.useState<AdminDatabaseResponse | null>(null);
  const [dbLoading, setDbLoading] = React.useState(false);
  const [dbError, setDbError] = React.useState<string | null>(null);
  const [selectedTable, setSelectedTable] = React.useState<DbTableKey>("techAnalysis");
  const [searchQuery, setSearchQuery] = React.useState("");
  const [pageSize, setPageSize] = React.useState<number>(25);
  const [currentPage, setCurrentPage] = React.useState<number>(1);
  const [inspectedRow, setInspectedRow] = React.useState<Record<string, any> | null>(null);
  const [copiedJson, setCopiedJson] = React.useState(false);

  React.useEffect(() => {
    setMounted(true);
  }, []);

  const fetchApiSettings = React.useCallback(async () => {
    try {
      const res = await fetch("/api/admin/settings", { cache: "no-store" });
      if (!res.ok) return;
      const data = await res.json();
      setHasGeminiKey(Boolean(data.hasGeminiKey));
      setMaskedGeminiKey(data.maskedKey || null);
    } catch {
      // Ignore settings read error
    }
  }, []);

  React.useEffect(() => {
    if (portalOpen) {
      fetchApiSettings();
    }
  }, [portalOpen, fetchApiSettings]);

  const handleSaveGeminiKey = async (clear = false) => {
    try {
      setSavingApiKey(true);
      const keyToSend = clear ? "" : apiKeyInput.trim();
      const res = await fetch("/api/admin/settings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ geminiApiKey: keyToSend }),
      });
      if (!res.ok) throw new Error("Failed to save API key");
      const data = await res.json();
      setHasGeminiKey(Boolean(data.hasGeminiKey));
      setMaskedGeminiKey(data.maskedKey || null);
      setApiKeyInput("");
      setStatusMessage(
        clear
          ? isEn
            ? "Gemini API Key removed from local .env"
            : "Gemini API Anahtarı yerel .env dosyasından kaldırıldı"
          : isEn
          ? "Gemini API Key saved to local .env!"
          : "Gemini API Anahtarı yerel .env dosyasına kaydedildi!"
      );
      setTimeout(() => setStatusMessage(null), 4000);
    } catch {
      alert(
        isEn
          ? "Failed to update Gemini API Key."
          : "Gemini API Anahtarı güncellenirken hata oluştu."
      );
    } finally {
      setSavingApiKey(false);
    }
  };

  const handleResetAllAgents = async () => {
    try {
      setResettingAgents(true);
      setStatusMessage(null);
      const res = await fetch("/api/admin/reset-agents", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({}),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data?.success) {
        throw new Error(
          data?.error ||
            (isEn
              ? "Failed to reset all 10 AI agents."
              : "10 AI ajanın sohbetleri sıfırlanırken hata oluştu.")
        );
      }

      const agentsList = Array.isArray(data.agents) ? data.agents : [];
      setResetAgentsResult(agentsList);
      setResetAgentsConfirmOpen(false);
      setStatusMessage(
        isEn
          ? `All ${agentsList.length} AI agents (including Product Owner) reset to 0-token clean sessions!`
          : `PO dahil ${agentsList.length} AI ajanın tamamı 0-token temiz oturumlara sıfırlandı!`
      );
      setTimeout(() => setStatusMessage(null), 6000);
    } catch (err: any) {
      alert(
        err?.message ||
          (isEn
            ? "Failed to reset AI agents. Ensure Antigravity IDE is open."
            : "AI ajanları sıfırlanamadı. Antigravity IDE'nin açık olduğundan emin olun.")
      );
    } finally {
      setResettingAgents(false);
    }
  };

  const fetchDatabaseExplorer = React.useCallback(async () => {
    try {
      setDbLoading(true);
      setDbError(null);
      const res = await fetch("/api/admin/database", { cache: "no-store" });
      if (!res.ok) throw new Error("Failed to fetch database tables");
      const json = (await res.json()) as AdminDatabaseResponse;
      setDbData(json);
    } catch (err: any) {
      setDbError(err?.message || "Database error");
    } finally {
      setDbLoading(false);
    }
  }, []);

  React.useEffect(() => {
    if (portalOpen && activeTab === "database" && !dbData && !dbLoading) {
      fetchDatabaseExplorer();
    }
  }, [portalOpen, activeTab, dbData, dbLoading, fetchDatabaseExplorer]);

  React.useEffect(() => {
    setCurrentPage(1);
    setInspectedRow(null);
  }, [selectedTable, searchQuery, pageSize]);

  const handleExportBackup = async (mode: "full" | "fresh") => {
    try {
      setExportingMode(mode);
      setStatusMessage(null);
      const res = await fetch(`/api/backup?mode=${mode}&format=zip`);
      if (!res.ok) throw new Error("Failed to export backup");
      const blob = await res.blob();

      const today = getLocalTodayInputValue();
      const fileName =
        mode === "fresh"
          ? `VSFTrade_Fresh_Backup_${today}.zip`
          : `VSFTrade_Backup_${today}.zip`;

      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = fileName;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);

      setStatusMessage(
        mode === "fresh"
          ? isEn
            ? "Fresh Backup (without data) downloaded!"
            : "Verisiz Temiz Yedek (Fresh Backup) indirildi!"
          : isEn
          ? "Full Backup (with data) downloaded!"
          : "Verilerle Tam Yedek (.zip) indirildi!"
      );
      setTimeout(() => setStatusMessage(null), 5000);
    } catch (error) {
      console.error("Backup export error:", error);
      alert(
        isEn
          ? "An error occurred while exporting the backup."
          : "Yedek alınırken bir hata oluştu."
      );
    } finally {
      setExportingMode(null);
    }
  };

  const handleConfirmRestore = async () => {
    if (!pendingFile) return;

    try {
      setIsRestoring(true);
      setRestoreProgress(isEn ? "Preparing..." : "Hazırlanıyor...");

      const CHUNK_SIZE = 8 * 1024 * 1024; // 8 MB per chunk
      const totalChunks = Math.max(1, Math.ceil(pendingFile.size / CHUNK_SIZE));
      const uploadId = `${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;

      for (let chunkIndex = 0; chunkIndex < totalChunks; chunkIndex++) {
        const start = chunkIndex * CHUNK_SIZE;
        const end = Math.min(pendingFile.size, start + CHUNK_SIZE);
        const slice = pendingFile.slice(start, end);

        const pct = Math.round((end / pendingFile.size) * 100);
        setRestoreProgress(
          chunkIndex === totalChunks - 1
            ? isEn
              ? "Restoring database, code updates, and media..."
              : "Veritabanı, uygulama güncellemeleri ve görseller geri yükleniyor..."
            : isEn
            ? `Uploading backup: ${pct}%`
            : `Yedek yükleniyor: %${pct}`
        );

        const params = new URLSearchParams({
          uploadId,
          fileName: pendingFile.name,
          chunkIndex: String(chunkIndex),
          totalChunks: String(totalChunks),
        });

        const res = await fetch(`/api/backup?${params.toString()}`, {
          method: "POST",
          headers: { "Content-Type": "application/octet-stream" },
          body: slice,
        });

        if (!res.ok) {
          throw new Error("Failed to restore backup chunk");
        }
      }

      setPendingFile(null);
      setRestoreProgress(null);
      window.location.reload();
    } catch (error) {
      console.error("Restore error:", error);
      alert(
        isEn
          ? "Failed to restore backup file. Please make sure you selected a valid .zip or .json backup file."
          : "Yedek dosyası geri yüklenirken hata oluştu. Geçerli bir .zip veya .json yedek dosyası seçtiğinizden emin olun."
      );
    } finally {
      setIsRestoring(false);
      setRestoreProgress(null);
    }
  };

  const currentRows = React.useMemo(() => {
    const raw = dbData?.tables?.[selectedTable] ?? [];
    const q = searchQuery.trim().toLowerCase();
    if (!q) return raw;
    return raw.filter((row) => {
      return Object.values(row).some((val) => {
        if (val === null || val === undefined) return false;
        if (typeof val === "object") {
          return JSON.stringify(val).toLowerCase().includes(q);
        }
        return String(val).toLowerCase().includes(q);
      });
    });
  }, [dbData, selectedTable, searchQuery]);

  const totalPages = Math.max(1, Math.ceil(currentRows.length / pageSize));
  const safePage = Math.min(currentPage, totalPages);
  const pagedRows = React.useMemo(() => {
    const start = (safePage - 1) * pageSize;
    return currentRows.slice(start, start + pageSize);
  }, [currentRows, safePage, pageSize]);

  const handleExportSelectedTableJson = () => {
    if (!dbData) return;
    const rows = dbData.tables[selectedTable] ?? [];
    const blob = new Blob([JSON.stringify(rows, null, 2)], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `VSFTrade_${selectedTable}_${getLocalTodayInputValue()}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const handleCopyInspectedJson = async () => {
    if (!inspectedRow) return;
    try {
      await navigator.clipboard.writeText(JSON.stringify(inspectedRow, null, 2));
      setCopiedJson(true);
      setTimeout(() => setCopiedJson(false), 2000);
    } catch {
      // Ignore clipboard errors
    }
  };

  const isBusy = exportingMode !== null || isRestoring;

  return (
    <div className="flex flex-col gap-2 w-full">
      {!collapsed && statusMessage && (
        <span className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-2.5 py-1.5 text-xs font-medium text-emerald-300 shadow-[0_0_12px_rgba(16,185,129,0.15)]">
          <CheckCircle2 className="size-3.5 shrink-0" />
          <span className="truncate">{statusMessage}</span>
        </span>
      )}

      {!collapsed && restoreProgress && (
        <span className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-amber-500/40 bg-amber-500/10 px-2.5 py-1.5 text-xs font-medium text-amber-300">
          <Loader2 className="size-3.5 shrink-0 animate-spin" />
          <span className="truncate">{restoreProgress}</span>
        </span>
      )}

      {/* Single Corporate "Administer" Button in Sidebar Footer */}
      <Button
        variant="outline"
        size="sm"
        onClick={() => setPortalOpen(true)}
        className={`group h-11 w-full rounded-xl border-emerald-500/35 bg-gradient-to-r from-[#0d1424] via-[#111a2e] to-[#0d1424] text-xs sm:text-sm font-semibold text-slate-100 shadow-[0_0_18px_rgba(16,185,129,0.08)] hover:border-emerald-400/70 hover:bg-[#131f36] hover:text-white cursor-pointer transition-all ${
          collapsed ? "justify-center px-0" : "justify-between px-3.5"
        }`}
        title={
          isEn
            ? "Admin Portal: Backup with Data, Fresh Backup (without Data), Restore & Database Explorer"
            : "Yönetim Paneli: Verili Yedek, Verisiz Temiz Yedek (Fresh Backup), Geri Yükleme ve Veritabanı Gezgini"
        }
      >
        <span className="inline-flex items-center gap-2.5">
          {isBusy ? (
            <Loader2 className="size-4 animate-spin text-emerald-400 shrink-0" />
          ) : (
            <Shield className="size-4 text-emerald-400 shrink-0 transition-transform group-hover:scale-110" />
          )}
          {!collapsed && <span>Administer</span>}
        </span>
        {!collapsed && (
          <span className="rounded-md border border-slate-700/80 bg-[#070A12]/90 px-2 py-0.5 font-mono text-[10px] font-medium text-slate-400 group-hover:border-emerald-500/40 group-hover:text-emerald-300">
            {isEn ? "Backup • DB" : "Yedek • DB"}
          </span>
        )}
      </Button>

      <input
        ref={fileInputRef}
        type="file"
        accept=".zip,.json,application/zip,application/json"
        className="hidden"
        onChange={(e) => {
          if (e.target.files && e.target.files[0]) {
            setPendingFile(e.target.files[0]);
            e.target.value = "";
          }
        }}
      />

      {/* Full-Screen Administer Portal Modal */}
      {mounted &&
        portalOpen &&
        createPortal(
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-2 sm:p-5 backdrop-blur-md">
            <div className="relative flex h-full w-full max-w-[1620px] flex-col overflow-hidden rounded-2xl border border-[#1E293B] bg-[#070A12] text-slate-100 shadow-[0_0_60px_rgba(0,0,0,0.85)]">
              {/* Top Modal Header */}
              <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#1E293B] bg-[#0B101D] px-5 py-4">
                <div className="flex items-center gap-3">
                  <div className="flex size-10 items-center justify-center rounded-xl border border-emerald-500/40 bg-emerald-500/10 text-emerald-400 shadow-[0_0_15px_rgba(16,185,129,0.18)]">
                    <Shield className="size-5" />
                  </div>
                  <div>
                    <div className="flex items-center gap-2.5">
                      <h2 className="font-mono text-base sm:text-lg font-extrabold tracking-wide text-white">
                        {isEn
                          ? "VSF // ADMINISTER PORTAL"
                          : "VSF // YÖNETİM VE VERİTABANI MERKEZİ"}
                      </h2>
                      <span className="rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-0.5 font-mono text-[10px] font-bold uppercase tracking-wider text-emerald-300">
                        {isEn
                          ? "LOCAL POSTGRESQL + 10 AGENTS (0-TOKEN)"
                          : "YEREL POSTGRESQL + 10 AJAN (0-TOKEN)"}
                      </span>
                    </div>
                    <p className="text-xs text-slate-400">
                      {isEn
                        ? "Manage full backups, clean zero-data distribution packages, system restores, and inspect all PostgreSQL database tables."
                        : "Tam sistem yedeklerini, 0'dan kurulum için verisiz temiz paketleri, geri yüklemeleri yönetin ve tüm PostgreSQL veritabanı tablolarını inceleyin."}
                    </p>
                  </div>
                </div>

                {/* Center Navigation Tabs */}
                <div className="flex items-center gap-2">
                  <div className="inline-flex items-center gap-1 rounded-xl border border-[#1E293B] bg-[#04060B] p-1">
                    <button
                      type="button"
                      onClick={() => setActiveTab("backup")}
                      className={`inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-xs sm:text-sm font-semibold transition-all cursor-pointer ${
                        activeTab === "backup"
                          ? "bg-emerald-500/15 text-emerald-300 border border-emerald-500/50 shadow-[0_0_12px_rgba(16,185,129,0.18)]"
                          : "border border-transparent text-slate-400 hover:text-white"
                      }`}
                    >
                      <HardDriveDownload className="size-4" />
                      <span>
                        {isEn
                          ? "Backup & Restore Center"
                          : "Yedekleme & Geri Yükleme"}
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setActiveTab("database")}
                      className={`inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-xs sm:text-sm font-semibold transition-all cursor-pointer ${
                        activeTab === "database"
                          ? "bg-cyan-500/15 text-cyan-300 border border-cyan-500/50 shadow-[0_0_12px_rgba(34,211,238,0.18)]"
                          : "border border-transparent text-slate-400 hover:text-white"
                      }`}
                    >
                      <Database className="size-4" />
                      <span>
                        {isEn
                          ? "Database Explorer (All Tables)"
                          : "Veritabanı Gezgini (Tüm Tablolar)"}
                      </span>
                      {dbData?.counts?.totalRecords !== undefined && (
                        <span className="rounded-full bg-cyan-500/20 px-2 py-0.5 font-mono text-[11px] font-bold text-cyan-300">
                          {dbData.counts.totalRecords.toLocaleString()}
                        </span>
                      )}
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={() => setPortalOpen(false)}
                    className="inline-flex size-9 items-center justify-center rounded-xl border border-slate-700/80 bg-slate-900/90 text-slate-300 hover:border-red-500/50 hover:bg-red-500/15 hover:text-red-300 cursor-pointer transition-all"
                    title={isEn ? "Close Admin Portal" : "Yönetim Panelini Kapat"}
                  >
                    <X className="size-4" />
                  </button>
                </div>
              </div>

              {/* Status Banner inside Modal */}
              {(statusMessage || restoreProgress) && (
                <div className="border-b border-[#1E293B] bg-[#0B101D]/90 px-6 py-2.5 flex items-center justify-between">
                  {statusMessage && (
                    <div className="inline-flex items-center gap-2 text-xs sm:text-sm font-medium text-emerald-300">
                      <CheckCircle2 className="size-4 text-emerald-400 shrink-0" />
                      <span>{statusMessage}</span>
                    </div>
                  )}
                  {restoreProgress && (
                    <div className="inline-flex items-center gap-2 text-xs sm:text-sm font-medium text-amber-300">
                      <Loader2 className="size-4 animate-spin text-amber-400 shrink-0" />
                      <span>{restoreProgress}</span>
                    </div>
                  )}
                </div>
              )}

              {/* Modal Body */}
              <div className="flex-1 overflow-y-auto p-5 sm:p-6">
                {activeTab === "backup" ? (
                  <div className="mx-auto max-w-6xl space-y-6">
                    {/* 3-Column Bento Grid */}
                    <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
                      {/* Card 1: Backup with Data (Full Backup) */}
                      <div className="flex flex-col justify-between rounded-2xl border border-emerald-500/35 bg-gradient-to-b from-[#0c1622] to-[#080d18] p-6 shadow-xl">
                        <div>
                          <div className="flex items-center justify-between gap-2 mb-4">
                            <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/40 bg-emerald-500/10 px-3 py-1 font-mono text-[11px] font-bold uppercase tracking-wider text-emerald-300">
                              <CloudDownload className="size-3.5" />
                              {isEn
                                ? "FULL SYSTEM + USER DATA"
                                : "TAM SİSTEM + KULLANICI VERİLERİ"}
                            </span>
                          </div>

                          <h3 className="text-lg font-bold text-white mb-2">
                            {isEn
                              ? "Backup with Data"
                              : "Verilerle Yedekle (Tam Yedek)"}
                          </h3>

                          <p className="text-xs sm:text-sm text-slate-300 leading-relaxed mb-5">
                            {isEn
                              ? "Downloads the complete application, all 10 AI agent skill definitions (PO/SM, QA Verifier, System Architect, TA Bot, TA Optimizer, FA Bot, CRO, PineScript, Educator, Trading Master King), and all your personal data (Trading Journal, Portfolio, PA Class, TV Scripts, Backtests, TA/FA PDFs, chart images, CRO audits, and personal folders) as a single .zip archive."
                              : "Tüm uygulama kodlarını, 10 AI ajan yetenek tanımlarını (PO/SM, QA Verifier, System Architect, TA Bot, TA Optimizer, FA Bot, CRO, PineScript, Educator, Trading Master King) ve tüm kişisel verilerinizi (İşlem Günlüğü, Portföy, PA Eğitimi, TV İndikatörleri, Backtestler, TA/FA PDF raporları, grafik görselleri, CRO denetimleri ve kişisel klasörler) tek bir .zip arşivi olarak indirir."}
                          </p>

                          <ul className="space-y-2 text-xs text-slate-300 mb-6 border-t border-slate-800/80 pt-4">
                            <li className="flex items-center gap-2">
                              <span className="text-emerald-400 font-bold">✓</span>
                              <span>
                                {isEn
                                  ? "Full App Source Code (src/, prisma/, scripts/)"
                                  : "Tam Uygulama Kaynak Kodu (src/, prisma/, scripts/)"}
                              </span>
                            </li>
                            <li className="flex items-center gap-2">
                              <span className="text-emerald-400 font-bold">✓</span>
                              <span>
                                {isEn
                                  ? "All 10 AI Agent Skills & Playbooks (.agents/ — TA Optimizer, Educator & Trading Master King Included)"
                                  : "10 AI Ajan Kuralı ve Playbook Dosyaları (.agents/ — TA Optimizer, Educator & Trading Master King Dahil)"}
                              </span>
                            </li>
                            <li className="flex items-center gap-2">
                              <span className="text-emerald-400 font-bold">✓</span>
                              <span>
                                {isEn
                                  ? "All PostgreSQL Records (database.json)"
                                  : "Tüm PostgreSQL Veritabanı Kayıtları (database.json)"}
                              </span>
                            </li>
                            <li className="flex items-center gap-2">
                              <span className="text-emerald-400 font-bold">✓</span>
                              <span>
                                {isEn
                                  ? "All TA/FA PDF Reports, Chart Images, CRO Audits & Personal Archives"
                                  : "Tüm TA/FA PDF Raporları, Grafikler, CRO Denetimleri ve Kişisel Arşivler"}
                              </span>
                            </li>
                          </ul>
                        </div>

                        <Button
                          onClick={() => handleExportBackup("full")}
                          disabled={isBusy}
                          className="h-11 w-full rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-xs sm:text-sm shadow-[0_0_20px_rgba(16,185,129,0.25)] cursor-pointer transition-all"
                        >
                          {exportingMode === "full" ? (
                            <>
                              <Loader2 className="size-4 mr-2 animate-spin" />
                              {isEn
                                ? "Packaging Full Backup..."
                                : "Tam Yedek Hazırlanıyor..."}
                            </>
                          ) : (
                            <>
                              <CloudDownload className="size-4 mr-2" />
                              {isEn
                                ? "Backup with Data (.zip)"
                                : "Verilerle Yedekle (.zip)"}
                            </>
                          )}
                        </Button>
                      </div>

                      {/* Card 2: Backup without Data (Fresh Backup) */}
                      <div className="flex flex-col justify-between rounded-2xl border border-cyan-500/35 bg-gradient-to-b from-[#0b1724] to-[#080d18] p-6 shadow-xl">
                        <div>
                          <div className="flex items-center justify-between gap-2 mb-4">
                            <span className="inline-flex items-center gap-1.5 rounded-full border border-cyan-500/40 bg-cyan-500/10 px-3 py-1 font-mono text-[11px] font-bold uppercase tracking-wider text-cyan-300">
                              <Sparkles className="size-3.5" />
                              {isEn
                                ? "CLEAN APP + AGENT SKILLS ONLY"
                                : "TEMİZ UYGULAMA + AJAN SKİLLERİ"}
                            </span>
                          </div>

                          <h3 className="text-lg font-bold text-white mb-2">
                            {isEn
                              ? "Backup without Data (Fresh Backup)"
                              : "Verisiz Yedekle (Fresh Backup)"}
                          </h3>

                          <p className="text-xs sm:text-sm text-slate-300 leading-relaxed mb-5">
                            {isEn
                              ? "Exports a 100% functional clean installation package for another user starting from zero. Preserves all application code, installers, and all 10 AI agent skills/playbooks (including TA Optimizer, Educator & Trading Master King) while stripping out all personal trades, portfolio, PDFs, and media."
                              : "Başka bir kullanıcının 0'dan başlaması için %100 çalışır durumda temiz kurulum paketi üretir. Uygulama kodlarını, kurulum betiklerini ve 10 AI ajanın (TA Optimizer, Educator & Trading Master King dahil) tüm skill/playbook dosyalarını korur; kişisel analizlerinizi, portföyünüzü, PDF'leri ve eğitim verilerinizi dahil etmez."}
                          </p>

                          <ul className="space-y-2 text-xs text-slate-300 mb-6 border-t border-slate-800/80 pt-4">
                            <li className="flex items-center gap-2">
                              <span className="text-cyan-400 font-bold">✓</span>
                              <span>
                                {isEn
                                  ? "Full App Code, Prisma Schema & PC/Mac Installers"
                                  : "Tam Uygulama Kodu, Prisma Şeması ve PC/Mac Kurulum Betikleri"}
                              </span>
                            </li>
                            <li className="flex items-center gap-2">
                              <span className="text-cyan-400 font-bold">✓</span>
                              <span>
                                {isEn
                                  ? "All 10 AI Agent Skills, Engines & Methodology"
                                  : "10 AI Ajanın Tüm Skill, Rapor Motoru ve Metodoloji Dosyaları"}
                              </span>
                            </li>
                            <li className="flex items-center gap-2">
                              <span className="text-cyan-400 font-bold">✓</span>
                              <span>
                                {isEn
                                  ? "Empty Database & Clean Agent Registry Template"
                                  : "Sıfırlanmış Temiz Veritabanı ve Boş Ajan Kayıt Şablonu"}
                              </span>
                            </li>
                            <li className="flex items-center gap-2 text-slate-400">
                              <span className="text-rose-400 font-bold">✕</span>
                              <span>
                                {isEn
                                  ? "No Personal Trades, Portfolio, PDFs, Uploads, or Personal Folders"
                                  : "Kişisel İşlemler, Portföy, PDF Raporları, Görseller ve Kişisel Klasörler Yok"}
                              </span>
                            </li>
                          </ul>
                        </div>

                        <Button
                          onClick={() => handleExportBackup("fresh")}
                          disabled={isBusy}
                          className="h-11 w-full rounded-xl bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-bold text-xs sm:text-sm shadow-[0_0_20px_rgba(6,182,212,0.25)] cursor-pointer transition-all"
                        >
                          {exportingMode === "fresh" ? (
                            <>
                              <Loader2 className="size-4 mr-2 animate-spin" />
                              {isEn
                                ? "Packaging Fresh Backup..."
                                : "Temiz Yedek Hazırlanıyor..."}
                            </>
                          ) : (
                            <>
                              <PackageCheck className="size-4 mr-2" />
                              {isEn
                                ? "Backup without Data (.zip)"
                                : "Verisiz Temiz Yedek (.zip)"}
                            </>
                          )}
                        </Button>
                      </div>

                      {/* Card 3: Restore System */}
                      <div className="flex flex-col justify-between rounded-2xl border border-amber-500/35 bg-gradient-to-b from-[#1b1610] to-[#080d18] p-6 shadow-xl">
                        <div>
                          <div className="flex items-center justify-between gap-2 mb-4">
                            <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-500/40 bg-amber-500/10 px-3 py-1 font-mono text-[11px] font-bold uppercase tracking-wider text-amber-300">
                              <RotateCcw className="size-3.5" />
                              {isEn
                                ? "CHUNKED .ZIP / .JSON RESTORE"
                                : ".ZIP / .JSON GERİ YÜKLEME"}
                            </span>
                          </div>

                          <h3 className="text-lg font-bold text-white mb-2">
                            {isEn
                              ? "Restore System & Data"
                              : "Yedekten Geri Yükle (Restore)"}
                          </h3>

                          <p className="text-xs sm:text-sm text-slate-300 leading-relaxed mb-5">
                            {isEn
                              ? "Restore database records, chart attachments, TA/FA PDF reports, CRO audits, and newly developed application features from a previously exported .zip or .json backup archive across Windows and macOS."
                              : "Daha önce indirilmiş bir .zip veya .json yedek arşivinden veritabanı kayıtlarını, grafik görsellerini, TA/FA PDF raporlarını, CRO denetimlerini ve yeni geliştirilen uygulama özelliklerini Windows ve macOS arasında geri yükler."}
                          </p>

                          <ul className="space-y-2 text-xs text-slate-300 mb-6 border-t border-slate-800/80 pt-4">
                            <li className="flex items-center gap-2">
                              <span className="text-amber-400 font-bold">✓</span>
                              <span>
                                {isEn
                                  ? "Syncs Database, Uploads, PDFs, CRO Reports & Personal Folders"
                                  : "Veritabanı, Görseller, PDF Raporları, CRO Verileri ve Kişisel Klasörleri Eşitler"}
                              </span>
                            </li>
                            <li className="flex items-center gap-2">
                              <span className="text-amber-400 font-bold">✓</span>
                              <span>
                                {isEn
                                  ? "Syncs New App Features (src/, prisma/, public/, .agents/)"
                                  : "Yeni Uygulama Özelliklerini (src/, prisma/, public/, .agents/) Eşitler"}
                              </span>
                            </li>
                            <li className="flex items-center gap-2">
                              <span className="text-amber-400 font-bold">✓</span>
                              <span>
                                {isEn
                                  ? "Preserves Local Training Videos & Agent IDs"
                                  : "Yerel Eğitim Videolarını ve Makine Ajan ID'lerini Korur"}
                              </span>
                            </li>
                            <li className="flex items-center gap-2">
                              <span className="text-amber-400 font-bold">✓</span>
                              <span>
                                {isEn
                                  ? "100% Cross-Platform Compatible (Windows ↔ Mac)"
                                  : "%100 Çapraz Platform Uyumlu (Windows ↔ Mac)"}
                              </span>
                            </li>
                          </ul>
                        </div>

                        <Button
                          onClick={() => fileInputRef.current?.click()}
                          disabled={isBusy}
                          className="h-11 w-full rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs sm:text-sm shadow-[0_0_20px_rgba(245,158,11,0.25)] cursor-pointer transition-all"
                        >
                          {isRestoring ? (
                            <>
                              <Loader2 className="size-4 mr-2 animate-spin" />
                              {restoreProgress ||
                                (isEn ? "Restoring..." : "Geri Yükleniyor...")}
                            </>
                          ) : (
                            <>
                              <RotateCcw className="size-4 mr-2" />
                              {isEn
                                ? "Select Backup File & Restore"
                                : "Yedek Dosyası Seç & Geri Yükle"}
                            </>
                          )}
                        </Button>
                      </div>
                    </div>

                    {/* Local AI & API Configuration Card (Gemini Vision & Quick CRO Audit) */}
                    <div className="rounded-2xl border border-[#1E293B] bg-gradient-to-r from-[#0B101D] via-[#0e1628] to-[#0B101D] p-5 sm:p-6 shadow-xl">
                      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
                        <div className="space-y-1.5 max-w-2xl">
                          <div className="flex flex-wrap items-center gap-2.5">
                            <h3 className="text-sm sm:text-base font-bold text-white">
                              {isEn
                                ? "AI & API Configuration (Google Gemini API Key)"
                                : "AI & API Yapılandırması (Google Gemini API Anahtarı)"}
                            </h3>
                            {hasGeminiKey ? (
                              <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/40 bg-emerald-500/10 px-2.5 py-0.5 font-mono text-[11px] font-bold text-emerald-300">
                                <CheckCircle2 className="size-3.5" />
                                {isEn ? "Connected:" : "Bağlı:"} {maskedGeminiKey}
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-500/40 bg-amber-500/10 px-2.5 py-0.5 font-mono text-[11px] font-bold text-amber-300">
                                {isEn
                                  ? "Not Configured — Required for Vision AI & Quick CRO Button"
                                  : "Tanımlı Değil — Grafik Okuma (Vision AI) ve Hızlı CRO Butonu İçin Gerekli"}
                              </span>
                            )}
                          </div>
                          <p className="text-xs text-slate-400 leading-relaxed">
                            {isEn
                              ? "Used locally for TradingView chart price reading (Vision AI) and the in-app Quick CRO Audit button. Stored strictly in your local .env file and never included in Fresh Backups."
                              : "TradingView grafiklerinden otomatik fiyat okuma (Vision AI) ve uygulama içi Hızlı CRO Risk Analizi butonu için kullanılır. Yalnızca yerel .env dosyanızda tutulur ve Fresh Backup paketlerine asla dahil edilmez."}
                          </p>
                        </div>

                        <div className="flex flex-wrap sm:flex-nowrap items-center gap-2 w-full lg:w-auto">
                          <input
                            type="password"
                            value={apiKeyInput}
                            onChange={(e) => setApiKeyInput(e.target.value)}
                            placeholder={
                              hasGeminiKey
                                ? isEn
                                  ? "Paste new GEMINI_API_KEY to replace..."
                                  : "Değiştirmek için yeni GEMINI_API_KEY yapıştırın..."
                                : isEn
                                ? "Paste your Google AI Studio GEMINI_API_KEY..."
                                : "Google AI Studio GEMINI_API_KEY anahtarınızı yapıştırın..."
                            }
                            className="h-10 w-full sm:w-80 rounded-xl border border-[#1E293B] bg-[#04060B] px-3.5 font-mono text-xs text-slate-100 placeholder:text-slate-500 focus:border-emerald-500/60 focus:outline-none"
                          />
                          <Button
                            onClick={() => handleSaveGeminiKey(false)}
                            disabled={savingApiKey || !apiKeyInput.trim()}
                            className="h-10 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-xs px-4 cursor-pointer shrink-0"
                          >
                            {savingApiKey
                              ? isEn
                                ? "Saving..."
                                : "Kaydediliyor..."
                              : isEn
                              ? "Save API Key"
                              : "Anahtarı Kaydet"}
                          </Button>
                          {hasGeminiKey && (
                            <Button
                              variant="outline"
                              onClick={() => handleSaveGeminiKey(true)}
                              disabled={savingApiKey}
                              className="h-10 rounded-xl border-rose-500/40 bg-rose-500/10 text-rose-300 hover:bg-rose-500/20 text-xs px-3 cursor-pointer shrink-0"
                            >
                              {isEn ? "Remove" : "Kaldır"}
                            </Button>
                          )}
                        </div>
                      </div>
                    </div>

                    {/* Reset All 10 AI Agents Card (PO + 9 Specialists Zero-Token Clean Slate) */}
                    <div className="rounded-2xl border border-indigo-500/35 bg-gradient-to-r from-[#0B101D] via-[#101329] to-[#0B101D] p-5 sm:p-6 shadow-xl">
                      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
                        <div className="space-y-1.5 max-w-2xl">
                          <div className="flex flex-wrap items-center gap-2.5">
                            <h3 className="text-sm sm:text-base font-bold text-white">
                              {isEn
                                ? "Reset All 10 AI Agents (Zero-Token Clean Slate)"
                                : "Tüm Ajanların Sohbetlerini Sıfırla (PO Dahil 10 Ajan)"}
                            </h3>
                            <span className="inline-flex items-center gap-1.5 rounded-full border border-indigo-500/40 bg-indigo-500/15 px-2.5 py-0.5 font-mono text-[11px] font-bold text-indigo-300">
                              <RefreshCw className="size-3.5" />
                              {isEn
                                ? "PO + QA + DEV + TA + OPT + FA + CRO + PINE + EDU + TMK"
                                : "10 UZMAN AJAN • 0-TOKEN"}
                            </span>
                          </div>
                          <p className="text-xs text-slate-400 leading-relaxed">
                            {isEn
                              ? "Creates 10 brand-new 0-token conversations in Antigravity IDE for Product Owner, QA Verifier, System Architect, TA Bot, TA Optimizer, FA Bot, Chief Risk Officer (CRO), PineScript Dev, Educator, and Trading Master King, updates data/agent-registry.json automatically, and deletes the 10 old conversation histories."
                              : "Product Owner, QA Verifier, System Architect, TA Bot, TA Optimizer, FA Bot, Chief Risk Officer (CRO), PineScript Dev, Educator ve Trading Master King dahil 10 ajanın tamamı için Antigravity IDE'de 0-token yeni oturumlar açar, data/agent-registry.json adres defterini otomatik günceller ve eski 10 sohbet geçmişini siler."}
                          </p>
                        </div>

                        <div className="flex items-center gap-2 w-full lg:w-auto">
                          <Button
                            onClick={() => setResetAgentsConfirmOpen(true)}
                            disabled={resettingAgents || isBusy}
                            className="h-10 w-full lg:w-auto rounded-xl bg-indigo-500 hover:bg-indigo-400 text-white font-bold text-xs px-4 shadow-[0_0_20px_rgba(99,102,241,0.28)] cursor-pointer shrink-0 transition-all"
                          >
                            {resettingAgents ? (
                              <>
                                <Loader2 className="size-4 mr-2 animate-spin" />
                                {isEn
                                  ? "Resetting All 10 Agents..."
                                  : "10 Ajan Sıfırlanıyor..."}
                              </>
                            ) : (
                              <>
                                <RefreshCw className="size-4 mr-2" />
                                {isEn
                                  ? "Reset All 10 AI Agents (PO Included)"
                                  : "Tüm Ajanların Sohbetlerini Sıfırla (10 Ajan)"}
                              </>
                            )}
                          </Button>
                        </div>
                      </div>

                      {resetAgentsResult && resetAgentsResult.length > 0 && (
                        <div className="mt-4 rounded-xl border border-emerald-500/35 bg-emerald-500/10 p-3.5">
                          <div className="mb-2 flex items-center gap-2 text-xs font-bold text-emerald-300">
                            <CheckCircle2 className="size-4 shrink-0" />
                            <span>
                              {isEn
                                ? "New 0-Token Agent Sessions Created & Registered (data/agent-registry.json):"
                                : "Yeni 0-Token Ajan Oturumları Oluşturuldu ve Kaydedildi (data/agent-registry.json):"}
                            </span>
                          </div>
                          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
                            {resetAgentsResult.map((ag) => (
                              <div
                                key={ag.key}
                                className="flex items-center justify-between gap-2 rounded-lg border border-emerald-500/25 bg-[#070A12]/90 px-2.5 py-1.5 text-xs"
                              >
                                <span className="font-semibold text-white truncate">
                                  {ag.title}
                                </span>
                                <span className="font-mono text-[10px] text-emerald-300 shrink-0">
                                  {ag.newId ? `${ag.newId.slice(0, 8)}…` : "—"}
                                </span>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                ) : (
                  /* Tab 2: Database Explorer (All 7 Prisma Tables) */
                  <div className="flex flex-col gap-4 h-full">
                    {/* Top Table Selector Pills */}
                    <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#1E293B] bg-[#0B101D] p-3">
                      <div className="flex flex-wrap items-center gap-1.5">
                        {DB_TABLE_META.map((tbl) => {
                          const count = dbData?.counts?.[tbl.key] ?? 0;
                          const active = selectedTable === tbl.key;
                          return (
                            <button
                              key={tbl.key}
                              type="button"
                              onClick={() => setSelectedTable(tbl.key)}
                              className={`inline-flex items-center gap-2 rounded-lg px-3 py-1.5 text-xs font-semibold transition-all cursor-pointer border ${
                                active
                                  ? "border-cyan-500/60 bg-cyan-500/15 text-cyan-200 shadow-[0_0_12px_rgba(34,211,238,0.15)]"
                                  : "border-[#1E293B] bg-[#070A12] text-slate-400 hover:border-slate-700 hover:text-slate-200"
                              }`}
                            >
                              <span className="font-mono font-bold">
                                {tbl.modelName}
                              </span>
                              <span className="hidden xl:inline text-[11px] opacity-80">
                                ({isEn ? tbl.labelEn : tbl.labelTr})
                              </span>
                              <span
                                className={`rounded-full px-1.5 py-0.5 font-mono text-[10px] font-bold ${
                                  active
                                    ? "bg-cyan-500/25 text-cyan-200"
                                    : "bg-slate-800 text-slate-300"
                                }`}
                              >
                                {count.toLocaleString()}
                              </span>
                            </button>
                          );
                        })}
                      </div>

                      {/* Search, Page Size, Refresh & Export JSON */}
                      <div className="flex flex-wrap items-center gap-2">
                        <div className="relative">
                          <Search className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-slate-400" />
                          <input
                            type="text"
                            value={searchQuery}
                            onChange={(e) => setSearchQuery(e.target.value)}
                            placeholder={
                              isEn
                                ? "Search in selected table..."
                                : "Seçili tabloda ara..."
                            }
                            className="h-8 w-52 sm:w-64 rounded-lg border border-[#1E293B] bg-[#04060B] pl-8 pr-7 text-xs text-slate-100 placeholder:text-slate-500 focus:border-cyan-500/60 focus:outline-none"
                          />
                          {searchQuery && (
                            <button
                              type="button"
                              onClick={() => setSearchQuery("")}
                              className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white cursor-pointer"
                            >
                              <X className="size-3" />
                            </button>
                          )}
                        </div>

                        <select
                          value={pageSize}
                          onChange={(e) => setPageSize(Number(e.target.value))}
                          className="h-8 rounded-lg border border-[#1E293B] bg-[#04060B] px-2 text-xs text-slate-200 focus:border-cyan-500/60 focus:outline-none cursor-pointer"
                        >
                          <option value={25}>25 / {isEn ? "page" : "sayfa"}</option>
                          <option value={50}>50 / {isEn ? "page" : "sayfa"}</option>
                          <option value={100}>100 / {isEn ? "page" : "sayfa"}</option>
                        </select>

                        <Button
                          variant="outline"
                          size="sm"
                          onClick={fetchDatabaseExplorer}
                          disabled={dbLoading}
                          className="h-8 rounded-lg border-[#1E293B] bg-[#04060B] px-2.5 text-xs text-slate-200 hover:border-cyan-500/50 hover:text-cyan-300 cursor-pointer"
                        >
                          <RefreshCw
                            className={`size-3.5 mr-1.5 ${
                              dbLoading ? "animate-spin text-cyan-400" : ""
                            }`}
                          />
                          {isEn ? "Refresh" : "Yenile"}
                        </Button>

                        <Button
                          variant="outline"
                          size="sm"
                          onClick={handleExportSelectedTableJson}
                          disabled={!dbData}
                          className="h-8 rounded-lg border-[#1E293B] bg-[#04060B] px-2.5 text-xs text-emerald-300 hover:border-emerald-500/50 hover:bg-emerald-500/10 cursor-pointer"
                        >
                          <FileJson className="size-3.5 mr-1.5" />
                          {isEn ? "Export Table JSON" : "Tabloyu JSON İndir"}
                        </Button>
                      </div>
                    </div>

                    {/* Table & Inspector Split Area */}
                    {dbLoading && !dbData ? (
                      <div className="flex flex-1 items-center justify-center rounded-xl border border-[#1E293B] bg-[#0B101D]/60 p-12 text-slate-300">
                        <Loader2 className="size-5 mr-2.5 animate-spin text-cyan-400" />
                        <span className="text-sm">
                          {isEn
                            ? "Loading all PostgreSQL tables..."
                            : "Tüm PostgreSQL tabloları yükleniyor..."}
                        </span>
                      </div>
                    ) : dbError ? (
                      <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 p-6 text-sm text-rose-200">
                        {dbError}
                      </div>
                    ) : (
                      <div className="grid grid-cols-1 xl:grid-cols-3 gap-4 flex-1 min-h-0">
                        {/* Left/Main Table List */}
                        <div
                          className={`flex flex-col justify-between rounded-xl border border-[#1E293B] bg-[#0B101D] overflow-hidden ${
                            inspectedRow ? "xl:col-span-2" : "xl:col-span-3"
                          }`}
                        >
                          <div className="overflow-x-auto">
                            <table className="w-full text-left border-collapse text-xs">
                              <thead>
                                <tr className="border-b border-[#1E293B] bg-[#070A12] font-mono text-[11px] uppercase text-slate-400">
                                  {selectedTable === "techAnalysis" && (
                                    <>
                                      <th className="py-2.5 px-3">Ticker</th>
                                      <th className="py-2.5 px-3">Category</th>
                                      <th className="py-2.5 px-3">Status</th>
                                      <th className="py-2.5 px-3">Date</th>
                                      <th className="py-2.5 px-3">Note Preview</th>
                                      <th className="py-2.5 px-3">Files</th>
                                    </>
                                  )}
                                  {selectedTable === "fundamental" && (
                                    <>
                                      <th className="py-2.5 px-3">Asset</th>
                                      <th className="py-2.5 px-3">Date</th>
                                      <th className="py-2.5 px-3">Note Preview</th>
                                      <th className="py-2.5 px-3">Files</th>
                                    </>
                                  )}
                                  {selectedTable === "portfolioHolding" && (
                                    <>
                                      <th className="py-2.5 px-3">Ticker</th>
                                      <th className="py-2.5 px-3">Category</th>
                                      <th className="py-2.5 px-3">Quantity</th>
                                      <th className="py-2.5 px-3">Avg Cost ($)</th>
                                      <th className="py-2.5 px-3">Added Date</th>
                                    </>
                                  )}
                                  {selectedTable === "portfolioTransaction" && (
                                    <>
                                      <th className="py-2.5 px-3">Ticker</th>
                                      <th className="py-2.5 px-3">Type</th>
                                      <th className="py-2.5 px-3">Quantity</th>
                                      <th className="py-2.5 px-3">Unit Price ($)</th>
                                      <th className="py-2.5 px-3">Date</th>
                                    </>
                                  )}
                                  {selectedTable === "faSafetyScoreHistory" && (
                                    <>
                                      <th className="py-2.5 px-3">Ticker</th>
                                      <th className="py-2.5 px-3">Category</th>
                                      <th className="py-2.5 px-3">Safety Score</th>
                                      <th className="py-2.5 px-3">Report Date</th>
                                      <th className="py-2.5 px-3">Updated At</th>
                                    </>
                                  )}
                                  {selectedTable === "paTopic" && (
                                    <>
                                      <th className="py-2.5 px-3">Order</th>
                                      <th className="py-2.5 px-3">Topic Title</th>
                                      <th className="py-2.5 px-3">Materials Count</th>
                                    </>
                                  )}
                                  {selectedTable === "paMaterial" && (
                                    <>
                                      <th className="py-2.5 px-3">Title</th>
                                      <th className="py-2.5 px-3">Type</th>
                                      <th className="py-2.5 px-3">Topic</th>
                                      <th className="py-2.5 px-3">File / Media</th>
                                      <th className="py-2.5 px-3">Created</th>
                                    </>
                                  )}
                                  {selectedTable === "tradingViewScript" && (
                                    <>
                                      <th className="py-2.5 px-3">Title</th>
                                      <th className="py-2.5 px-3">Description</th>
                                      <th className="py-2.5 px-3">Code Size</th>
                                      <th className="py-2.5 px-3">Files</th>
                                      <th className="py-2.5 px-3">Created</th>
                                    </>
                                  )}
                                  {selectedTable === "backtestStrategy" && (
                                    <>
                                      <th className="py-2.5 px-3">Name</th>
                                      <th className="py-2.5 px-3">Type</th>
                                      <th className="py-2.5 px-3">HTF / LTF</th>
                                      <th className="py-2.5 px-3">Risk %</th>
                                      <th className="py-2.5 px-3">Counter-Trend</th>
                                    </>
                                  )}
                                  {selectedTable === "backtestRun" && (
                                    <>
                                      <th className="py-2.5 px-3">Run Name</th>
                                      <th className="py-2.5 px-3">Symbol</th>
                                      <th className="py-2.5 px-3">Trades</th>
                                      <th className="py-2.5 px-3">Win Rate</th>
                                      <th className="py-2.5 px-3">Net R</th>
                                      <th className="py-2.5 px-3">With / Counter R</th>
                                    </>
                                  )}
                                  {selectedTable === "backtestTrade" && (
                                    <>
                                      <th className="py-2.5 px-3">#</th>
                                      <th className="py-2.5 px-3">Direction</th>
                                      <th className="py-2.5 px-3">Market Trend</th>
                                      <th className="py-2.5 px-3">Alignment</th>
                                      <th className="py-2.5 px-3">Outcome</th>
                                      <th className="py-2.5 px-3">Realized R</th>
                                    </>
                                  )}
                                  {selectedTable === "livetestTrade" && (
                                    <>
                                      <th className="py-2.5 px-3">#</th>
                                      <th className="py-2.5 px-3">Symbol</th>
                                      <th className="py-2.5 px-3">Status</th>
                                      <th className="py-2.5 px-3">Direction</th>
                                      <th className="py-2.5 px-3">Alignment</th>
                                      <th className="py-2.5 px-3">Outcome / R</th>
                                    </>
                                  )}
                                  {selectedTable === "marketDataSync" && (
                                    <>
                                      <th className="py-2.5 px-3">Symbol</th>
                                      <th className="py-2.5 px-3">Timeframe</th>
                                      <th className="py-2.5 px-3">Source</th>
                                      <th className="py-2.5 px-3">Total Candles</th>
                                      <th className="py-2.5 px-3">Last Synced</th>
                                    </>
                                  )}
                                  {selectedTable === "marketCandle" && (
                                    <>
                                      <th className="py-2.5 px-3">Symbol</th>
                                      <th className="py-2.5 px-3">TF</th>
                                      <th className="py-2.5 px-3">Open Time</th>
                                      <th className="py-2.5 px-3">OHLC</th>
                                      <th className="py-2.5 px-3">Volume</th>
                                    </>
                                  )}
                                  <th className="py-2.5 px-3">ID</th>
                                  <th className="py-2.5 px-3 text-right">
                                    {isEn ? "Inspect" : "İncele"}
                                  </th>
                                </tr>
                              </thead>
                              <tbody className="divide-y divide-[#1E293B]/60">
                                {pagedRows.length === 0 ? (
                                  <tr>
                                    <td
                                      colSpan={8}
                                      className="py-8 text-center text-slate-400"
                                    >
                                      {isEn
                                        ? "No records found matching your filter."
                                        : "Filtrenizle eşleşen kayıt bulunamadı."}
                                    </td>
                                  </tr>
                                ) : (
                                  pagedRows.map((row, idx) => {
                                    const isSelected =
                                      inspectedRow && inspectedRow.id === row.id;
                                    return (
                                      <tr
                                        key={row.id || idx}
                                        onClick={() => setInspectedRow(row)}
                                        className={`cursor-pointer transition-colors ${
                                          isSelected
                                            ? "bg-cyan-500/15"
                                            : "hover:bg-slate-800/45"
                                        }`}
                                      >
                                        {selectedTable === "techAnalysis" && (
                                          <>
                                            <td className="py-2.5 px-3 font-mono font-bold text-emerald-300">
                                              {row.ticker}
                                            </td>
                                            <td className="py-2.5 px-3 font-mono text-slate-300">
                                              {row.category}
                                            </td>
                                            <td className="py-2.5 px-3">
                                              <span className="rounded-md border border-slate-700 bg-slate-900 px-2 py-0.5 font-mono text-[11px] text-slate-200">
                                                {row.status}
                                              </span>
                                            </td>
                                            <td className="py-2.5 px-3 font-mono text-slate-300 whitespace-nowrap">
                                              {formatShortDate(row.date)}
                                            </td>
                                            <td className="py-2.5 px-3 text-slate-300 max-w-md">
                                              {truncateText(row.note, 82)}
                                            </td>
                                            <td className="py-2.5 px-3 font-mono text-slate-400">
                                              {Array.isArray(row.attachments)
                                                ? row.attachments.length
                                                : 0}
                                            </td>
                                          </>
                                        )}

                                        {selectedTable === "fundamental" && (
                                          <>
                                            <td className="py-2.5 px-3 font-mono font-bold text-emerald-300">
                                              {row.asset}
                                            </td>
                                            <td className="py-2.5 px-3 font-mono text-slate-300 whitespace-nowrap">
                                              {formatShortDate(row.date)}
                                            </td>
                                            <td className="py-2.5 px-3 text-slate-300 max-w-lg">
                                              {truncateText(row.note, 95)}
                                            </td>
                                            <td className="py-2.5 px-3 font-mono text-slate-400">
                                              {Array.isArray(row.attachments)
                                                ? row.attachments.length
                                                : 0}
                                            </td>
                                          </>
                                        )}

                                        {selectedTable === "portfolioHolding" && (
                                          <>
                                            <td className="py-2.5 px-3 font-mono font-bold text-emerald-300">
                                              {row.ticker}
                                            </td>
                                            <td className="py-2.5 px-3 font-mono text-slate-300">
                                              {row.category}
                                            </td>
                                            <td className="py-2.5 px-3 font-mono font-semibold text-white">
                                              {Number(row.quantity).toLocaleString()}
                                            </td>
                                            <td className="py-2.5 px-3 font-mono text-cyan-300">
                                              ${Number(row.avgCostUsd || 0).toLocaleString(undefined, { maximumFractionDigits: 6 })}
                                            </td>
                                            <td className="py-2.5 px-3 font-mono text-slate-300">
                                              {formatShortDate(row.addedDate)}
                                            </td>
                                          </>
                                        )}

                                        {selectedTable === "portfolioTransaction" && (
                                          <>
                                            <td className="py-2.5 px-3 font-mono font-bold text-emerald-300">
                                              {row.ticker}
                                            </td>
                                            <td className="py-2.5 px-3 font-mono text-cyan-300">
                                              {row.type}
                                            </td>
                                            <td className="py-2.5 px-3 font-mono font-semibold text-white">
                                              {Number(row.quantity).toLocaleString()}
                                            </td>
                                            <td className="py-2.5 px-3 font-mono text-amber-300">
                                              ${Number(row.unitPriceUsd || 0).toLocaleString(undefined, { maximumFractionDigits: 6 })}
                                            </td>
                                            <td className="py-2.5 px-3 font-mono text-slate-300">
                                              {formatShortDate(row.date)}
                                            </td>
                                          </>
                                        )}

                                        {selectedTable === "faSafetyScoreHistory" && (
                                          <>
                                            <td className="py-2.5 px-3 font-mono font-bold text-emerald-300">
                                              {row.ticker}
                                            </td>
                                            <td className="py-2.5 px-3 font-mono text-slate-300">
                                              {row.category}
                                            </td>
                                            <td className="py-2.5 px-3">
                                              <span className="rounded-md border border-emerald-500/40 bg-emerald-500/15 px-2 py-0.5 font-mono font-bold text-emerald-300">
                                                {row.score} / 100
                                              </span>
                                            </td>
                                            <td className="py-2.5 px-3 font-mono text-slate-200">
                                              {row.reportDate}
                                            </td>
                                            <td className="py-2.5 px-3 font-mono text-slate-400">
                                              {formatShortDate(row.updatedAt)}
                                            </td>
                                          </>
                                        )}

                                        {selectedTable === "paTopic" && (
                                          <>
                                            <td className="py-2.5 px-3 font-mono font-bold text-cyan-300">
                                              #{row.order}
                                            </td>
                                            <td className="py-2.5 px-3 font-semibold text-white">
                                              {row.title}
                                            </td>
                                            <td className="py-2.5 px-3 font-mono text-slate-300">
                                              {row._count?.materials ?? 0}
                                            </td>
                                          </>
                                        )}

                                        {selectedTable === "paMaterial" && (
                                          <>
                                            <td className="py-2.5 px-3 font-semibold text-white">
                                              {row.title}
                                            </td>
                                            <td className="py-2.5 px-3 font-mono text-cyan-300">
                                              {row.type}
                                            </td>
                                            <td className="py-2.5 px-3 text-slate-300">
                                              {row.topic?.title || "—"}
                                            </td>
                                            <td className="py-2.5 px-3 font-mono text-slate-400">
                                              {row.fileUrl
                                                ? truncateText(row.fileUrl, 36)
                                                : `${
                                                    Array.isArray(row.attachments)
                                                      ? row.attachments.length
                                                      : 0
                                                  } files`}
                                            </td>
                                            <td className="py-2.5 px-3 font-mono text-slate-400">
                                              {formatShortDate(row.createdAt)}
                                            </td>
                                          </>
                                        )}

                                        {selectedTable === "tradingViewScript" && (
                                          <>
                                            <td className="py-2.5 px-3 font-semibold text-emerald-300">
                                              {row.title}
                                            </td>
                                            <td className="py-2.5 px-3 text-slate-300 max-w-md">
                                              {truncateText(row.description, 70)}
                                            </td>
                                            <td className="py-2.5 px-3 font-mono text-slate-300">
                                              {row.code
                                                ? `${String(row.code).length.toLocaleString()} chars`
                                                : "—"}
                                            </td>
                                            <td className="py-2.5 px-3 font-mono text-slate-400">
                                              {Array.isArray(row.attachments)
                                                ? row.attachments.length
                                                : 0}
                                            </td>
                                            <td className="py-2.5 px-3 font-mono text-slate-400">
                                              {formatShortDate(row.createdAt)}
                                            </td>
                                          </>
                                        )}

                                        {selectedTable === "backtestStrategy" && (
                                          <>
                                            <td className="py-2.5 px-3 font-semibold text-emerald-300">
                                              {row.name}
                                            </td>
                                            <td className="py-2.5 px-3 font-mono text-cyan-300">
                                              {row.type}
                                            </td>
                                            <td className="py-2.5 px-3 font-mono text-slate-300">
                                              {row.htfTimeframe} / {row.ltfTimeframe}
                                            </td>
                                            <td className="py-2.5 px-3 font-mono text-slate-200">
                                              {row.riskPerTradePct}%
                                            </td>
                                            <td className="py-2.5 px-3 font-mono text-slate-300">
                                              {row.allowCounterTrend ? "YES" : "NO"}
                                            </td>
                                          </>
                                        )}

                                        {selectedTable === "backtestRun" && (
                                          <>
                                            <td className="py-2.5 px-3 font-semibold text-white">
                                              {row.name}
                                            </td>
                                            <td className="py-2.5 px-3 font-mono font-bold text-emerald-300">
                                              {row.symbol} ({row.executionTf})
                                            </td>
                                            <td className="py-2.5 px-3 font-mono text-slate-200">
                                              {row.totalTrades}
                                            </td>
                                            <td className="py-2.5 px-3 font-mono text-cyan-300">
                                              {row.winRatePct}%
                                            </td>
                                            <td className="py-2.5 px-3 font-mono font-bold text-emerald-300">
                                              {Number(row.totalNetR || 0) >= 0 ? "+" : ""}
                                              {row.totalNetR}R
                                            </td>
                                            <td className="py-2.5 px-3 font-mono text-slate-300">
                                              {row.withTrendNetR}R / {row.counterTrendNetR}R
                                            </td>
                                          </>
                                        )}

                                        {selectedTable === "backtestTrade" && (
                                          <>
                                            <td className="py-2.5 px-3 font-mono text-slate-400">
                                              #{row.tradeIndex}
                                            </td>
                                            <td className="py-2.5 px-3 font-mono font-bold text-white">
                                              {row.direction}
                                            </td>
                                            <td className="py-2.5 px-3 font-mono text-slate-300">
                                              {row.marketTrend}
                                            </td>
                                            <td className="py-2.5 px-3 font-mono text-cyan-300">
                                              {row.trendAlignment}
                                            </td>
                                            <td className="py-2.5 px-3 font-mono text-slate-200">
                                              {row.outcome}
                                            </td>
                                            <td className="py-2.5 px-3 font-mono font-bold text-emerald-300">
                                              {Number(row.realizedR || 0) >= 0 ? "+" : ""}
                                              {row.realizedR}R
                                            </td>
                                          </>
                                        )}

                                        {selectedTable === "livetestTrade" && (
                                          <>
                                            <td className="py-2.5 px-3 font-mono text-slate-400">
                                              #{row.tradeIndex}
                                            </td>
                                            <td className="py-2.5 px-3 font-mono font-bold text-emerald-300">
                                              {row.symbol}
                                            </td>
                                            <td className="py-2.5 px-3 font-mono text-amber-300">
                                              {row.status}
                                            </td>
                                            <td className="py-2.5 px-3 font-mono font-bold text-white">
                                              {row.direction}
                                            </td>
                                            <td className="py-2.5 px-3 font-mono text-cyan-300">
                                              {row.trendAlignment}
                                            </td>
                                            <td className="py-2.5 px-3 font-mono font-bold text-emerald-300">
                                              {row.outcome} (
                                              {Number(row.realizedR || 0) >= 0 ? "+" : ""}
                                              {row.realizedR}R)
                                            </td>
                                          </>
                                        )}

                                        {selectedTable === "marketDataSync" && (
                                          <>
                                            <td className="py-2.5 px-3 font-mono font-bold text-emerald-300">
                                              {row.symbol}
                                            </td>
                                            <td className="py-2.5 px-3 font-mono text-cyan-300">
                                              {row.timeframe}
                                            </td>
                                            <td className="py-2.5 px-3 font-mono text-slate-300">
                                              {row.source}
                                            </td>
                                            <td className="py-2.5 px-3 font-mono text-white">
                                              {Number(row.totalCandles || 0).toLocaleString()}
                                            </td>
                                            <td className="py-2.5 px-3 font-mono text-slate-400">
                                              {formatShortDate(row.lastSyncedAt)}
                                            </td>
                                          </>
                                        )}

                                        {selectedTable === "marketCandle" && (
                                          <>
                                            <td className="py-2.5 px-3 font-mono font-bold text-emerald-300">
                                              {row.symbol}
                                            </td>
                                            <td className="py-2.5 px-3 font-mono text-cyan-300">
                                              {row.timeframe}
                                            </td>
                                            <td className="py-2.5 px-3 font-mono text-slate-300">
                                              {formatShortDate(row.openTime)}
                                            </td>
                                            <td className="py-2.5 px-3 font-mono text-slate-200">
                                              O:{row.open} H:{row.high} L:{row.low} C:{row.close}
                                            </td>
                                            <td className="py-2.5 px-3 font-mono text-slate-400">
                                              {Number(row.volume || 0).toLocaleString()}
                                            </td>
                                          </>
                                        )}

                                        <td className="py-2.5 px-3 font-mono text-[11px] text-slate-500">
                                          {String(row.id || "").slice(0, 8)}…
                                        </td>
                                        <td className="py-2.5 px-3 text-right">
                                          <button
                                            type="button"
                                            onClick={(e) => {
                                              e.stopPropagation();
                                              setInspectedRow(row);
                                            }}
                                            className="inline-flex items-center gap-1 rounded-md border border-slate-700 bg-slate-900 px-2 py-1 text-[11px] font-medium text-cyan-300 hover:border-cyan-500/50 hover:bg-cyan-500/15 cursor-pointer"
                                          >
                                            <Eye className="size-3" />
                                            <span>JSON</span>
                                          </button>
                                        </td>
                                      </tr>
                                    );
                                  })
                                )}
                              </tbody>
                            </table>
                          </div>

                          {/* Pagination Footer */}
                          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#1E293B] bg-[#070A12] px-4 py-2.5 text-xs text-slate-400">
                            <div>
                              {isEn ? "Showing " : "Gösterilen: "}
                              <span className="font-mono font-semibold text-white">
                                {currentRows.length === 0
                                  ? 0
                                  : (safePage - 1) * pageSize + 1}
                              </span>
                              {" – "}
                              <span className="font-mono font-semibold text-white">
                                {Math.min(safePage * pageSize, currentRows.length)}
                              </span>
                              {isEn ? " of " : " / "}
                              <span className="font-mono font-semibold text-cyan-300">
                                {currentRows.length.toLocaleString()}
                              </span>
                              {isEn ? " records" : " kayıt"}
                            </div>

                            <div className="flex items-center gap-2">
                              <Button
                                variant="outline"
                                size="sm"
                                disabled={safePage <= 1}
                                onClick={() =>
                                  setCurrentPage((p) => Math.max(1, p - 1))
                                }
                                className="h-7 rounded-lg border-[#1E293B] bg-[#0B101D] px-2.5 text-xs text-slate-200 cursor-pointer"
                              >
                                <ChevronLeft className="size-3.5 mr-1" />
                                {isEn ? "Prev" : "Önceki"}
                              </Button>
                              <span className="font-mono text-xs text-slate-300">
                                {safePage} / {totalPages}
                              </span>
                              <Button
                                variant="outline"
                                size="sm"
                                disabled={safePage >= totalPages}
                                onClick={() =>
                                  setCurrentPage((p) =>
                                    Math.min(totalPages, p + 1)
                                  )
                                }
                                className="h-7 rounded-lg border-[#1E293B] bg-[#0B101D] px-2.5 text-xs text-slate-200 cursor-pointer"
                              >
                                {isEn ? "Next" : "Sonraki"}
                                <ChevronRight className="size-3.5 ml-1" />
                              </Button>
                            </div>
                          </div>
                        </div>

                        {/* Right Row Inspector Drawer */}
                        {inspectedRow && (
                          <div className="flex flex-col rounded-xl border border-cyan-500/40 bg-[#0B101D] overflow-hidden">
                            <div className="flex items-center justify-between border-b border-[#1E293B] bg-[#070A12] px-4 py-3">
                              <div>
                                <div className="font-mono text-xs font-bold text-cyan-300">
                                  {isEn
                                    ? "RECORD INSPECTOR (RAW JSON)"
                                    : "KAYIT İNCELEYİCİ (HAM JSON)"}
                                </div>
                                <div className="font-mono text-[11px] text-slate-400">
                                  ID: {inspectedRow.id}
                                </div>
                              </div>
                              <div className="flex items-center gap-1.5">
                                <Button
                                  variant="outline"
                                  size="sm"
                                  onClick={handleCopyInspectedJson}
                                  className="h-7 rounded-lg border-slate-700 bg-slate-900 px-2.5 text-xs text-slate-200 hover:border-cyan-500/50 cursor-pointer"
                                >
                                  {copiedJson ? (
                                    <>
                                      <Check className="size-3.5 mr-1 text-emerald-400" />
                                      {isEn ? "Copied" : "Kopyalandı"}
                                    </>
                                  ) : (
                                    <>
                                      <Copy className="size-3.5 mr-1" />
                                      {isEn ? "Copy JSON" : "JSON Kopyala"}
                                    </>
                                  )}
                                </Button>
                                <button
                                  type="button"
                                  onClick={() => setInspectedRow(null)}
                                  className="inline-flex size-7 items-center justify-center rounded-lg border border-slate-700 bg-slate-900 text-slate-400 hover:text-white cursor-pointer"
                                >
                                  <X className="size-3.5" />
                                </button>
                              </div>
                            </div>

                            <div className="flex-1 overflow-y-auto p-4 space-y-3 max-h-[620px]">
                              {(inspectedRow.note ||
                                inspectedRow.content ||
                                inspectedRow.code) && (
                                <div className="rounded-lg border border-slate-800 bg-[#04060B] p-3">
                                  <div className="mb-1.5 font-mono text-[10px] font-bold uppercase tracking-wider text-emerald-400">
                                    {isEn
                                      ? "Full Text / Code Content"
                                      : "Tam Metin / Kod İçeriği"}
                                  </div>
                                  <pre className="whitespace-pre-wrap break-words font-mono text-xs text-slate-200 max-h-56 overflow-y-auto">
                                    {inspectedRow.note ||
                                      inspectedRow.content ||
                                      inspectedRow.code}
                                  </pre>
                                </div>
                              )}

                              <div className="rounded-lg border border-slate-800 bg-[#04060B] p-3">
                                <div className="mb-1.5 font-mono text-[10px] font-bold uppercase tracking-wider text-cyan-400">
                                  {isEn
                                    ? "PostgreSQL Record Fields (JSON)"
                                    : "PostgreSQL Kayıt Alanları (JSON)"}
                                </div>
                                <pre className="whitespace-pre-wrap break-words font-mono text-[11px] text-slate-300">
                                  {JSON.stringify(inspectedRow, null, 2)}
                                </pre>
                              </div>
                            </div>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>
          </div>,
          document.body
        )}

      {/* Restore Confirmation Dialog */}
      <AlertDialog
        open={!!pendingFile}
        onOpenChange={(open) => !open && !isRestoring && setPendingFile(null)}
      >
        <AlertDialogContent className="bg-[#0e1117] border border-zinc-800 text-zinc-100 z-[60]">
          <AlertDialogHeader>
            <AlertDialogTitle className="text-white">
              {isEn
                ? "Restore from Backup (Full System & Database)"
                : "Yedekten Geri Yükle (Tam Sistem & Veritabanı)"}
            </AlertDialogTitle>
            <AlertDialogDescription className="text-zinc-400">
              {isEn ? "Selected file: " : "Seçilen dosya: "}
              <span className="font-mono font-semibold text-emerald-400">
                {pendingFile?.name}
              </span>
              {isEn
                ? ". This will restore all database records (Trading Journal, Fundamental, Portfolio, PA Class, Scripts), chart attachments, TA/FA PDF reports, CRO risk audits, and application updates from the backup archive (your existing training videos and machine agent IDs will be preserved). Do you want to continue?"
                : ". Bu işlem mevcut veritabanı kayıtlarını (Trading Journal, Fundamental, Portföy, PA Class, Scriptler), görselleri, TA/FA PDF raporlarını, CRO risk raporlarını ve uygulama güncellemelerini yedek dosyasındaki verilerle geri yükleyecektir (mevcut eğitim videolarınız ve bu bilgisayardaki ajan ID kayıtlarınız korunur). Devam etmek istiyor musunuz?"}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter className="bg-[#0b0d12] border-zinc-800">
            <AlertDialogCancel
              disabled={isRestoring}
              className="border-zinc-700 bg-zinc-900 text-zinc-300 hover:bg-zinc-800 cursor-pointer"
            >
              {isEn ? "Cancel" : "İptal"}
            </AlertDialogCancel>
            <AlertDialogAction
              disabled={isRestoring}
              onClick={(e) => {
                e.preventDefault();
                handleConfirmRestore();
              }}
              className="bg-emerald-500 hover:bg-emerald-400 text-zinc-950 font-semibold cursor-pointer"
            >
              {isRestoring
                ? isEn
                  ? "Restoring..."
                  : "Yükleniyor..."
                : isEn
                ? "Restore Now"
                : "Şimdi Geri Yükle"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Reset All 10 AI Agents Confirmation Dialog */}
      <AlertDialog
        open={resetAgentsConfirmOpen}
        onOpenChange={(open) =>
          !open && !resettingAgents && setResetAgentsConfirmOpen(false)
        }
      >
        <AlertDialogContent className="bg-[#0e1117] border border-zinc-800 text-zinc-100 z-[60]">
          <AlertDialogHeader>
            <AlertDialogTitle className="text-white">
              {isEn
                ? "Reset All 10 AI Agents (Including Product Owner)?"
                : "Tüm Ajanların Sohbetlerini Sıfırla (PO Dahil 10 Ajan)?"}
            </AlertDialogTitle>
            <AlertDialogDescription className="text-zinc-400">
              {isEn
                ? "This will create 10 brand-new 0-token sessions in Antigravity IDE (Product Owner, QA Verifier, System Architect, TA Bot, TA Optimizer, FA Bot, CRO, PineScript Dev, Educator, Trading Master King), automatically update data/agent-registry.json, and permanently delete the 10 previous agent conversation histories. Do you want to continue?"
                : "Bu işlem Antigravity IDE içinde Product Owner, QA Verifier, System Architect, TA Bot, TA Optimizer, FA Bot, CRO, PineScript Dev, Educator ve Trading Master King olmak üzere 10 ajanın tamamı için 0-token yeni oturumlar açacak, data/agent-registry.json dosyasını otomatik güncelleyecek ve önceki 10 ajan sohbet geçmişini kalıcı olarak silecektir. Devam etmek istiyor musunuz?"}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter className="bg-[#0b0d12] border-zinc-800">
            <AlertDialogCancel
              disabled={resettingAgents}
              className="border-zinc-700 bg-zinc-900 text-zinc-300 hover:bg-zinc-800 cursor-pointer"
            >
              {isEn ? "Cancel" : "İptal"}
            </AlertDialogCancel>
            <AlertDialogAction
              disabled={resettingAgents}
              onClick={(e) => {
                e.preventDefault();
                handleResetAllAgents();
              }}
              className="bg-indigo-500 hover:bg-indigo-400 text-white font-semibold cursor-pointer"
            >
              {resettingAgents
                ? isEn
                  ? "Resetting 10 Agents..."
                  : "10 Ajan Sıfırlanıyor..."
                : isEn
                ? "Yes, Reset All 10 Agents"
                : "Evet, 10 Ajanı Sıfırla"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
