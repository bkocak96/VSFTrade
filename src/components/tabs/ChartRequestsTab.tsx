"use client";

import * as React from "react";
import { useLanguage } from "@/lib/i18n";
import { useTheme } from "@/lib/theme";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  Send,
  RefreshCw,
  Trash2,
  Copy,
  Check,
  ExternalLink,
  Download,
  ChevronLeft,
  ChevronRight,
  X,
  Image as ImageIcon,
  Sparkles,
  Clock,
  CheckCircle2,
  AlertCircle,
  Loader2,
  Link2,
  Search,
  ZoomIn,
  Zap,
  Bot,
} from "lucide-react";

export interface ChartRequestRecord {
  id: string;
  symbol: string;
  chartType: "TECHNICAL" | "ONCHAIN" | string;
  timeframe: string;
  tradingViewLinks: string[];
  note: string;
  status: "PENDING" | "IN_PROGRESS" | "COMPLETED" | "FAILED" | string;
  generatedCharts: string[];
  analysisText: string | null;
  promptDispatchedAt: string | null;
  createdAt: string;
  updatedAt: string;
  dispatchStatus?: string;
  mode?: "ZERO_TOKEN_LOCAL" | "AGENT_DISPATCH" | string;
  jobError?: string;
  jobErrorEn?: string;
}

const CHART_TYPES = [
  { value: "TECHNICAL", en: "Technical Analysis", tr: "Teknik Analiz" },
  { value: "ONCHAIN", en: "On-Chain Valuation", tr: "On-Chain Değerleme" },
] as const;

function getStatusBadgeClass(status: string, isLight: boolean): string {
  switch (status) {
    case "COMPLETED":
      return isLight
        ? "border-emerald-300 bg-emerald-50 text-emerald-700"
        : "border-emerald-500/40 bg-emerald-500/15 text-emerald-300";
    case "IN_PROGRESS":
      return isLight
        ? "border-emerald-300 bg-emerald-50 text-emerald-700"
        : "border-emerald-500/40 bg-emerald-500/15 text-emerald-300";
    case "FAILED":
      return isLight
        ? "border-rose-300 bg-rose-50 text-rose-700"
        : "border-rose-500/40 bg-rose-500/15 text-rose-300";
    default:
      return isLight
        ? "border-amber-300 bg-amber-50 text-amber-700"
        : "border-amber-500/40 bg-amber-500/15 text-amber-300";
  }
}

function formatStatus(status: string, isEn: boolean): string {
  switch (status) {
    case "COMPLETED":
      return isEn ? "COMPLETED" : "TAMAMLANDI";
    case "IN_PROGRESS":
      return isEn ? "IN PROGRESS" : "ÜRETİLİYOR";
    case "FAILED":
      return isEn ? "FAILED" : "HATA";
    default:
      return isEn ? "PENDING" : "BEKLİYOR";
  }
}

function formatChartType(type: string, isEn: boolean): string {
  switch (type) {
    case "ONCHAIN":
      return isEn ? "ON-CHAIN" : "ON-CHAIN";
    default:
      return isEn ? "TECHNICAL" : "TEKNİK";
  }
}

function formatDateTime(iso: string, isEn: boolean): string {
  try {
    const d = new Date(iso);
    return d.toLocaleString(isEn ? "en-US" : "tr-TR", {
      year: "numeric",
      month: "short",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
    });
  } catch {
    return iso;
  }
}

function getChartFileUrl(fileName: string): string {
  return `/api/chart-requests/file?name=${encodeURIComponent(fileName)}`;
}

export function ChartRequestsTab() {
  const { isEn } = useLanguage();
  const { theme } = useTheme();
  const isLight = theme === "light";

  const [requests, setRequests] = React.useState<ChartRequestRecord[]>([]);
  const [loading, setLoading] = React.useState<boolean>(true);
  const [refreshing, setRefreshing] = React.useState<boolean>(false);

  // Form state
  const [symbol, setSymbol] = React.useState<string>("ETHUSDT");
  const [chartType, setChartType] = React.useState<string>("TECHNICAL");
  const [linksText, setLinksText] = React.useState<string>("");
  const [note, setNote] = React.useState<string>("");
  const [submitting, setSubmitting] = React.useState<boolean>(false);
  const [feedback, setFeedback] = React.useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  // Search filter
  const [searchQuery, setSearchQuery] = React.useState<string>("");

  const [deletingId, setDeletingId] = React.useState<string | null>(null);
  const [confirmDeleteReq, setConfirmDeleteReq] =
    React.useState<ChartRequestRecord | null>(null);

  // Copy feedback
  const [copiedId, setCopiedId] = React.useState<string | null>(null);

  // Fullscreen image viewer modal state
  const [lightbox, setLightbox] = React.useState<{
    request: ChartRequestRecord;
    index: number;
  } | null>(null);

  const fetchRequests = React.useCallback(async (isSilent = false) => {
    if (!isSilent) setLoading(true);
    else setRefreshing(true);
    try {
      const res = await fetch("/api/chart-requests", { cache: "no-store" });
      if (res.ok) {
        const data = await res.json();
        if (Array.isArray(data)) {
          setRequests(data);
        }
      }
    } catch (err) {
      console.error("Failed to fetch chart requests:", err);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  React.useEffect(() => {
    void fetchRequests(false);
  }, [fetchRequests]);

  // Ajan işi sürerken durumu yenile (tamamlandı veya başarısız)
  const hasRunningRequest = requests.some((r) => r.status === "IN_PROGRESS");
  React.useEffect(() => {
    if (!hasRunningRequest) return;
    const timer = setInterval(() => void fetchRequests(true), 10000);
    return () => clearInterval(timer);
  }, [hasRunningRequest, fetchRequests]);

  // Keyboard navigation for lightbox
  React.useEffect(() => {
    if (!lightbox) return;
    const onKeyDown = (e: KeyboardEvent) => {
      const total = lightbox.request.generatedCharts.length;
      if (e.key === "Escape") {
        setLightbox(null);
      } else if (e.key === "ArrowLeft" && total > 1) {
        setLightbox((prev) =>
          prev
            ? { ...prev, index: prev.index <= 0 ? total - 1 : prev.index - 1 }
            : null
        );
      } else if (e.key === "ArrowRight" && total > 1) {
        setLightbox((prev) =>
          prev
            ? { ...prev, index: prev.index >= total - 1 ? 0 : prev.index + 1 }
            : null
        );
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [lightbox]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanSymbol = symbol.trim().toUpperCase();
    if (!cleanSymbol) {
      setFeedback({
        type: "error",
        text: isEn ? "Please enter a symbol." : "Lütfen bir sembol girin.",
      });
      return;
    }

    const links = linksText
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);
    const trimmedNote = note.trim();

    if (
      trimmedNote.length === 0 &&
      chartType === "TECHNICAL" &&
      links.length === 0
    ) {
      setFeedback({
        type: "error",
        text: isEn
          ? "Please enter at least one TradingView link for technical chart generation."
          : "Teknik grafik üretimi için en az bir TradingView linki girin.",
      });
      return;
    }

    setSubmitting(true);
    setFeedback(null);
    try {
      const res = await fetch("/api/chart-requests", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          symbol: cleanSymbol,
          chartType,
          tradingViewLinks: links,
          note: trimmedNote,
          dispatchToAgent: true,
        }),
      });

      if (!res.ok) {
        const errBody = await res.json().catch(() => ({}));
        if (errBody?.id) {
          setRequests((prev) => [errBody as ChartRequestRecord, ...prev]);
        }
        throw new Error(errBody.error || "Request failed");
      }

      const created: ChartRequestRecord = await res.json();
      setRequests((prev) => [created, ...prev]);
      setLinksText("");
      setNote("");
      const isLocal = created.mode === "ZERO_TOKEN_LOCAL";
      const chartCount = created.generatedCharts?.length || 0;
      const tfSuffix =
        created.timeframe && created.timeframe.toUpperCase() !== "AUTO"
          ? ` (${created.timeframe})`
          : "";
      setFeedback({
        type: "success",
        text: isLocal
          ? isEn
            ? `${chartCount} chart(s) generated locally with 0 AI tokens for ${created.symbol}${tfSuffix}.`
            : `${created.symbol}${tfSuffix} için ${chartCount} grafik 0 AI token ile yerel olarak üretildi.`
          : isEn
          ? `Chart request for ${created.symbol}${tfSuffix} created & dispatched to TA Bot.`
          : `${created.symbol}${tfSuffix} grafik talebi oluşturuldu ve TA Bot'a iletildi.`,
      });
    } catch (err) {
      setFeedback({
        type: "error",
        text:
          err instanceof Error
            ? err.message
            : isEn
            ? "Failed to create request."
            : "Talep oluşturulamadı.",
      });
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async (id: string) => {
    setDeletingId(id);
    try {
      const res = await fetch(`/api/chart-requests/${id}`, {
        method: "DELETE",
      });
      if (res.ok) {
        setRequests((prev) => prev.filter((item) => item.id !== id));
        if (lightbox?.request.id === id) setLightbox(null);
        setConfirmDeleteReq(null);
      }
    } catch (err) {
      console.error("Delete chart request failed:", err);
    } finally {
      setDeletingId(null);
    }
  };

  const handleCopyText = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      setTimeout(() => {
        setCopiedId((prev) => (prev === id ? null : prev));
      }, 2000);
    } catch {
      // Fallback copy
      const ta = document.createElement("textarea");
      ta.value = text;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand("copy");
      document.body.removeChild(ta);
      setCopiedId(id);
      setTimeout(() => {
        setCopiedId((prev) => (prev === id ? null : prev));
      }, 2000);
    }
  };

  const filteredRequests = React.useMemo(() => {
    const q = searchQuery.trim().toUpperCase();
    return requests.filter((r) => {
      if (
        q &&
        !r.symbol.toUpperCase().includes(q) &&
        !r.note.toUpperCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [requests, searchQuery]);

  const currentLightboxFile = lightbox
    ? lightbox.request.generatedCharts[lightbox.index]
    : null;

  const isZeroTokenMode = note.trim().length === 0;

  // Theme-aware reusable class bundles
  const cardSurface = isLight
    ? "border-slate-200 bg-white shadow-sm"
    : "border-[#1E293B] bg-[#080C15]/90 shadow-xl backdrop-blur-md";

  const dividerBorder = isLight ? "border-slate-200" : "border-[#1E293B]/80";

  const inputSurface = isLight
    ? "border-slate-200 bg-slate-50 text-slate-900 placeholder:text-slate-400 focus:border-emerald-500 focus:bg-white"
    : "border-[#1E293B] bg-[#05080F] text-slate-100 placeholder:text-slate-600 focus:border-emerald-500/60";

  const subBoxSurface = isLight
    ? "border-slate-200 bg-slate-50 text-slate-700"
    : "border-[#1E293B]/80 bg-[#05080F]/80 text-slate-200";

  return (
    <div className="space-y-6">
      {/* Page Title & Summary Header */}
      <div
        className={`flex flex-wrap items-center justify-between gap-4 rounded-2xl border p-5 ${cardSurface}`}
      >
        <div>
          <div className="flex items-center gap-2.5">
            <span
              className={`inline-flex size-9 items-center justify-center rounded-xl border ${
                isLight
                  ? "border-emerald-200 bg-emerald-50 text-emerald-600"
                  : "border-emerald-500/40 bg-emerald-500/10 text-emerald-400"
              }`}
            >
              <ImageIcon className="size-4.5" />
            </span>
            <div>
              <h2
                className={`text-lg font-bold tracking-tight ${
                  isLight ? "text-slate-900" : "text-slate-100"
                }`}
              >
                {isEn ? "Chart Requests" : "Grafik Talepleri"}
              </h2>
              <p
                className={`text-xs ${
                  isLight ? "text-slate-600" : "text-slate-400"
                }`}
              >
                {isEn
                  ? "Request VSF Trade branded technical & on-chain charts with TradingView links and notes — dispatched directly to TA Bot."
                  : "TradingView linkleri ve notlarınızla VSF Trade markalı teknik ve on-chain grafikler talep edin — doğrudan TA Bot ajanına iletilir."}
              </p>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <Badge
            variant="outline"
            className={`px-3 py-1 font-mono text-xs ${
              isLight
                ? "border-slate-200 bg-slate-100 text-slate-700"
                : "border-slate-700 bg-slate-900/80 text-slate-300"
            }`}
          >
            {isEn ? "Total:" : "Toplam:"} {requests.length}
          </Badge>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => void fetchRequests(true)}
            disabled={refreshing}
            className={`cursor-pointer ${
              isLight
                ? "border-slate-200 bg-white text-slate-700 hover:border-emerald-400 hover:bg-emerald-50 hover:text-emerald-700"
                : "border-[#1E293B] bg-[#0c1220] text-slate-200 hover:border-emerald-500/40 hover:bg-emerald-500/10 hover:text-emerald-300"
            }`}
          >
            <RefreshCw
              className={`size-3.5 mr-1.5 ${refreshing ? "animate-spin" : ""}`}
            />
            {isEn ? "Refresh" : "Yenile"}
          </Button>
        </div>
      </div>

      {/* Create Request Form */}
      <form
        onSubmit={handleSubmit}
        className={`rounded-2xl border p-5 space-y-4 ${cardSurface}`}
      >
        <div
          className={`flex items-center justify-between gap-2 border-b pb-3 ${dividerBorder}`}
        >
          <div
            className={`flex items-center gap-2 text-sm font-semibold ${
              isLight ? "text-slate-900" : "text-slate-100"
            }`}
          >
            <Sparkles
              className={`size-4 ${
                isLight ? "text-emerald-600" : "text-emerald-400"
              }`}
            />
            <span>
              {isEn ? "New Branded Chart Request" : "Yeni Markalı Grafik Talebi"}
            </span>
          </div>
          <Badge
            variant="outline"
            className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 font-mono text-[11px] font-bold ${
              isZeroTokenMode
                ? isLight
                  ? "border-emerald-300 bg-emerald-50 text-emerald-700"
                  : "border-emerald-500/45 bg-emerald-500/15 text-emerald-300"
                : isLight
                ? "border-emerald-300 bg-emerald-50 text-emerald-700"
                : "border-emerald-500/45 bg-emerald-500/15 text-emerald-300"
            }`}
          >
            {isZeroTokenMode ? (
              <>
                <Zap className="size-3" />
                <span>{isEn ? "0-Token Local" : "0-Token Yerel"}</span>
              </>
            ) : (
              <>
                <Bot className="size-3" />
                <span>{isEn ? "Agent Mode" : "Ajan Modu"}</span>
              </>
            )}
          </Badge>
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {/* Symbol */}
          <div className="space-y-1.5">
            <label
              className={`block text-xs font-medium ${
                isLight ? "text-slate-700" : "text-slate-300"
              }`}
            >
              {isEn ? "Symbol / Asset" : "Sembol / Varlık"}
            </label>
            <input
              type="text"
              value={symbol}
              onChange={(e) => setSymbol(e.target.value)}
              placeholder="ETHUSDT, BTCUSDT..."
              required
              className={`w-full rounded-xl border px-3.5 py-2 font-mono text-sm focus:outline-none ${inputSurface}`}
            />
          </div>

          {/* Chart Type */}
          <div className="space-y-1.5">
            <label
              className={`block text-xs font-medium ${
                isLight ? "text-slate-700" : "text-slate-300"
              }`}
            >
              {isEn ? "Chart Type" : "Grafik Türü"}
            </label>
            <select
              value={chartType}
              onChange={(e) => setChartType(e.target.value)}
              className={`w-full rounded-xl border px-3.5 py-2 text-sm focus:outline-none ${inputSurface}`}
            >
              {CHART_TYPES.map((t) => (
                <option key={t.value} value={t.value}>
                  {isEn ? t.en : t.tr}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          {/* TradingView Links */}
          <div className="space-y-1.5">
            <label
              className={`block text-xs font-medium ${
                isLight ? "text-slate-700" : "text-slate-300"
              }`}
            >
              {isEn
                ? "TradingView Link(s) (one per line)"
                : "TradingView Link(leri) (her satırda bir link)"}
            </label>
            <textarea
              rows={3}
              value={linksText}
              onChange={(e) => setLinksText(e.target.value)}
              placeholder={
                isEn
                  ? "https://www.tradingview.com/x/...\nhttps://www.tradingview.com/chart/..."
                  : "https://www.tradingview.com/x/...\nhttps://www.tradingview.com/chart/..."
              }
              className={`w-full rounded-xl border px-3.5 py-2.5 font-mono text-xs focus:outline-none resize-y ${inputSurface}`}
            />
          </div>

          {/* Note / Instructions */}
          <div className="space-y-1.5">
            <label
              className={`block text-xs font-medium ${
                isLight ? "text-slate-700" : "text-slate-300"
              }`}
            >
              {isEn ? "Note & Instructions" : "Not & Talimatlar"}
            </label>
            <textarea
              rows={3}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder={
                isEn
                  ? "Specify zones, S&R levels, CVDD/on-chain bands, or short English X post angle..."
                  : "Supply/Demand bölgeleri, S&R seviyeleri, CVDD/on-chain bantları veya İngilizce X paylaşım açısını belirtin..."
              }
              className={`w-full rounded-xl border px-3.5 py-2.5 text-sm focus:outline-none resize-y ${inputSurface}`}
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <div
            className={`text-xs ${
              isLight ? "text-slate-600" : "text-slate-400"
            }`}
          >
            {feedback ? (
              <span
                className={`inline-flex items-center gap-1.5 font-medium ${
                  feedback.type === "success"
                    ? isLight
                      ? "text-emerald-700"
                      : "text-emerald-400"
                    : isLight
                    ? "text-rose-700"
                    : "text-rose-400"
                }`}
              >
                {feedback.type === "success" ? (
                  <CheckCircle2 className="size-3.5 shrink-0" />
                ) : (
                  <AlertCircle className="size-3.5 shrink-0" />
                )}
                {feedback.text}
              </span>
            ) : (
              <span>
                {isZeroTokenMode
                  ? isEn
                    ? "Empty note: Converts your TradingView snapshot directly with 0 AI tokens via Native VSF Vector Engine (timeframe auto-detected)."
                    : "Not boş: TradingView grafiğinizi 0 AI token ile Native VSF Vector Engine üzerinden doğrudan dönüştürür (zaman dilimi otomatik okunur)."
                  : isEn
                  ? "Note provided: Saves to PostgreSQL and dispatches custom instructions to TA Bot."
                  : "Not girildi: PostgreSQL'e kaydedilir ve özel talimatlarınız TA Bot'a iletilir."}
              </span>
            )}
          </div>

          <Button
            type="submit"
            disabled={submitting}
            className={`rounded-xl border px-5 py-2.5 text-sm font-semibold cursor-pointer ${
              isZeroTokenMode
                ? isLight
                  ? "border-emerald-600 bg-emerald-600 text-white hover:bg-emerald-700 shadow-sm"
                  : "border-emerald-500/50 bg-emerald-500/20 text-emerald-200 hover:bg-emerald-500/30 shadow-[0_0_20px_rgba(16,185,129,0.18)]"
                : isLight
                ? "border-emerald-600 bg-emerald-600 text-white hover:bg-emerald-700 shadow-sm"
                : "border-emerald-500/50 bg-emerald-500/20 text-emerald-200 hover:bg-emerald-500/30 shadow-[0_0_20px_rgba(6,182,212,0.18)]"
            }`}
          >
            {submitting ? (
              <Loader2 className="size-4 mr-2 animate-spin" />
            ) : isZeroTokenMode ? (
              <Zap className="size-4 mr-2" />
            ) : (
              <Send className="size-4 mr-2" />
            )}
            {submitting
              ? isZeroTokenMode
                ? isEn
                  ? "Generating Locally..."
                  : "Yerel Üretiliyor..."
                : isEn
                ? "Dispatching..."
                : "Gönderiliyor..."
              : isZeroTokenMode
              ? isEn
                ? "Generate Chart (0-Token)"
                : "Grafik Üret (0-Token)"
              : isEn
              ? "Request & Dispatch to TA Bot"
              : "Talep Et & TA Bot'a Gönder"}
          </Button>
        </div>
      </form>

      {/* Search Bar */}
      <div className="flex items-center justify-end">
        <div className="relative w-full sm:w-64">
          <Search
            className={`pointer-events-none absolute left-3 top-1/2 size-3.5 -translate-y-1/2 ${
              isLight ? "text-slate-400" : "text-slate-500"
            }`}
          />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={
              isEn ? "Search symbol or note..." : "Sembol veya not ara..."
            }
            className={`w-full rounded-xl border pl-9 pr-3 py-1.5 text-xs focus:outline-none ${
              isLight
                ? "border-slate-200 bg-white text-slate-900 placeholder:text-slate-400 focus:border-emerald-500"
                : "border-[#1E293B] bg-[#080C15] text-slate-200 placeholder:text-slate-500 focus:border-emerald-500/50"
            }`}
          />
        </div>
      </div>

      {/* Request Cards List */}
      {loading ? (
        <div
          className={`flex items-center justify-center rounded-2xl border py-16 text-sm ${
            isLight
              ? "border-slate-200 bg-white text-slate-600"
              : "border-[#1E293B] bg-[#080C15]/80 text-slate-400"
          }`}
        >
          <Loader2
            className={`size-4 mr-2 animate-spin ${
              isLight ? "text-emerald-600" : "text-emerald-400"
            }`}
          />
          {isEn ? "Loading chart requests..." : "Grafik talepleri yükleniyor..."}
        </div>
      ) : filteredRequests.length === 0 ? (
        <div
          className={`rounded-2xl border border-dashed py-14 text-center ${
            isLight
              ? "border-slate-300 bg-slate-50/70"
              : "border-[#1E293B] bg-[#080C15]/60"
          }`}
        >
          <ImageIcon
            className={`mx-auto mb-3 size-8 ${
              isLight ? "text-slate-400" : "text-slate-600"
            }`}
          />
          <p
            className={`text-sm font-medium ${
              isLight ? "text-slate-700" : "text-slate-300"
            }`}
          >
            {isEn
              ? "No chart requests yet."
              : "Henüz grafik talebi bulunmuyor."}
          </p>
          <p
            className={`mt-1 text-xs ${
              isLight ? "text-slate-500" : "text-slate-500"
            }`}
          >
            {isEn
              ? "Submit a symbol, TradingView link, and note above to generate your first VSF Trade branded chart."
              : "İlk VSF Trade markalı grafiğinizi üretmek için yukarıdan sembol, TradingView linki ve not girin."}
          </p>
        </div>
      ) : (
        <div className="space-y-5">
          {filteredRequests.map((req) => {
            const isDeleting = deletingId === req.id;
            const hasValidTf =
              Boolean(req.timeframe?.trim()) &&
              req.timeframe.trim().toUpperCase() !== "AUTO";

            return (
              <div
                key={req.id}
                className={`rounded-2xl border p-5 space-y-4 ${cardSurface}`}
              >
                {/* Card Header */}
                <div
                  className={`flex flex-wrap items-center justify-between gap-3 border-b pb-3 ${dividerBorder}`}
                >
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={`inline-flex items-center rounded-lg border px-2.5 py-0.5 font-mono text-sm font-bold tracking-wider ${
                        isLight
                          ? "border-emerald-300 bg-emerald-50 text-emerald-700"
                          : "border-emerald-500/40 bg-emerald-500/10 text-emerald-300"
                      }`}
                    >
                      {req.symbol}
                    </span>
                    <Badge
                      variant="outline"
                      className={`font-mono text-[11px] font-bold ${getStatusBadgeClass(
                        req.status,
                        isLight
                      )}`}
                    >
                      {formatStatus(req.status, isEn)}
                    </Badge>
                    <Badge
                      variant="outline"
                      className={`font-mono text-[11px] ${
                        isLight
                          ? "border-slate-200 bg-slate-100 text-slate-700"
                          : "border-slate-700 bg-slate-900/90 text-slate-300"
                      }`}
                    >
                      {formatChartType(req.chartType, isEn)}
                    </Badge>
                    {hasValidTf && (
                      <Badge
                        variant="outline"
                        className={`font-mono text-[11px] ${
                          isLight
                            ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                            : "border-emerald-500/30 bg-emerald-500/10 text-emerald-300"
                        }`}
                      >
                        {req.timeframe}
                      </Badge>
                    )}
                    <span
                      className={`inline-flex items-center gap-1 font-mono text-xs ${
                        isLight ? "text-slate-500" : "text-slate-400"
                      }`}
                    >
                      <Clock className="size-3 text-slate-400" />
                      {formatDateTime(req.createdAt, isEn)}
                    </span>
                  </div>

                  <div className="flex items-center gap-2">
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      disabled={isDeleting}
                      onClick={() => setConfirmDeleteReq(req)}
                      className={`h-8 rounded-lg px-2.5 text-xs cursor-pointer ${
                        isLight
                          ? "border-rose-200 bg-rose-50 text-rose-600 hover:bg-rose-100"
                          : "border-rose-500/30 bg-rose-500/10 text-rose-300 hover:bg-rose-500/20"
                      }`}
                      title={isEn ? "Delete Request" : "Talebi Sil"}
                    >
                      {isDeleting ? (
                        <Loader2 className="size-3.5 animate-spin" />
                      ) : (
                        <Trash2 className="size-3.5" />
                      )}
                    </Button>
                  </div>
                </div>

                {/* TradingView Links & User Note */}
                {(req.tradingViewLinks.length > 0 || req.note) && (
                  <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
                    {req.tradingViewLinks.length > 0 && (
                      <div
                        className={`rounded-xl border p-3 space-y-1.5 ${subBoxSurface}`}
                      >
                        <div
                          className={`flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider ${
                            isLight ? "text-slate-600" : "text-slate-400"
                          }`}
                        >
                          <Link2
                            className={`size-3 ${
                              isLight ? "text-emerald-600" : "text-emerald-400"
                            }`}
                          />
                          <span>
                            {isEn ? "TradingView Links" : "TradingView Linkleri"}
                          </span>
                        </div>
                        <div className="flex flex-col gap-1">
                          {req.tradingViewLinks.map((url, idx) => (
                            <a
                              key={`${req.id}-link-${idx}`}
                              href={url}
                              target="_blank"
                              rel="noopener noreferrer"
                              className={`inline-flex items-center gap-1.5 truncate font-mono text-xs hover:underline ${
                                isLight
                                  ? "text-emerald-700 hover:text-emerald-800"
                                  : "text-emerald-400 hover:text-emerald-300"
                              }`}
                            >
                              <ExternalLink className="size-3 shrink-0" />
                              <span className="truncate">{url}</span>
                            </a>
                          ))}
                        </div>
                      </div>
                    )}

                    {req.note && (
                      <div
                        className={`rounded-xl border p-3 space-y-1 ${subBoxSurface}`}
                      >
                        <div
                          className={`text-[11px] font-semibold uppercase tracking-wider ${
                            isLight ? "text-slate-600" : "text-slate-400"
                          }`}
                        >
                          {isEn ? "Request Note" : "Talep Notu"}
                        </div>
                        <p
                          className={`whitespace-pre-wrap text-xs leading-relaxed ${
                            isLight ? "text-slate-800" : "text-slate-200"
                          }`}
                        >
                          {req.note}
                        </p>
                      </div>
                    )}
                  </div>
                )}

                {/* Generated Charts Grid */}
                {req.generatedCharts.length > 0 ? (
                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <span
                        className={`text-xs font-semibold uppercase tracking-wider ${
                          isLight ? "text-emerald-700" : "text-emerald-400"
                        }`}
                      >
                        {isEn
                          ? `Generated Charts (${req.generatedCharts.length})`
                          : `Üretilen Grafikler (${req.generatedCharts.length})`}
                      </span>
                      <span
                        className={`text-[11px] ${
                          isLight ? "text-slate-500" : "text-slate-500"
                        }`}
                      >
                        {isEn
                          ? "Click any chart for fullscreen view"
                          : "Tam ekran incelemek için grafiğe tıklayın"}
                      </span>
                    </div>
                    <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                      {req.generatedCharts.map((fileName, idx) => {
                        const imgUrl = getChartFileUrl(fileName);
                        return (
                          <button
                            key={`${req.id}-chart-${idx}`}
                            type="button"
                            onClick={() =>
                              setLightbox({ request: req, index: idx })
                            }
                            className={`group relative overflow-hidden rounded-xl border text-left transition-all cursor-pointer ${
                              isLight
                                ? "border-slate-200 bg-white hover:border-emerald-500 hover:shadow-md"
                                : "border-[#1E293B] bg-[#04070D] hover:border-emerald-500/60 hover:shadow-[0_0_24px_rgba(16,185,129,0.16)]"
                            }`}
                          >
                            <div className="relative aspect-[16/10] w-full overflow-hidden bg-white">
                              {/* eslint-disable-next-line @next/next/no-img-element */}
                              <img
                                src={imgUrl}
                                alt={fileName}
                                className="h-full w-full object-contain transition-transform duration-300 group-hover:scale-[1.015]"
                              />
                              <div className="pointer-events-none absolute inset-0 flex items-center justify-center bg-slate-950/0 transition-colors group-hover:bg-slate-950/25">
                                <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-400/50 bg-slate-950/85 px-3 py-1 text-xs font-semibold text-emerald-300 opacity-0 transition-opacity group-hover:opacity-100">
                                  <ZoomIn className="size-3.5" />
                                  {isEn
                                    ? "Inspect Fullscreen"
                                    : "Tam Ekran İncele"}
                                </span>
                              </div>
                            </div>
                            <div
                              className={`flex items-center justify-between gap-2 border-t px-3 py-2 ${
                                isLight
                                  ? "border-slate-200 bg-slate-50"
                                  : "border-[#1E293B] bg-[#090E1A]"
                              }`}
                            >
                              <span
                                className={`truncate font-mono text-[11px] ${
                                  isLight ? "text-slate-700" : "text-slate-300"
                                }`}
                              >
                                {fileName}
                              </span>
                              <span
                                className={`shrink-0 font-mono text-[10px] ${
                                  isLight ? "text-slate-500" : "text-slate-500"
                                }`}
                              >
                                #{idx + 1}
                              </span>
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                ) : (
                  <div
                    className={`flex items-center gap-2 rounded-xl border border-dashed px-4 py-3 text-xs ${
                      isLight
                        ? "border-slate-300 bg-slate-50 text-slate-600"
                        : "border-slate-800 bg-[#05080F]/60 text-slate-400"
                    }`}
                  >
                    {req.status === "IN_PROGRESS" ? (
                      <Loader2
                        className={`size-3.5 animate-spin shrink-0 ${
                          isLight ? "text-emerald-600" : "text-emerald-400"
                        }`}
                      />
                    ) : (
                      <Clock
                        className={`size-3.5 shrink-0 ${
                          isLight ? "text-amber-600" : "text-amber-400"
                        }`}
                      />
                    )}
                    <span>
                      {req.status === "IN_PROGRESS"
                        ? isEn
                          ? "TA Bot is preparing your VSF Trade branded chart(s)..."
                          : "TA Bot VSF Trade markalı grafik(ler)inizi hazırlıyor..."
                        : req.status === "FAILED" && req.jobError
                        ? (isEn ? req.jobErrorEn : req.jobError)
                        : isEn
                        ? "Awaiting generated chart files."
                        : "Üretilen grafik dosyaları bekleniyor."}
                    </span>
                  </div>
                )}

                {/* Analysis / X Post Box with Copy Button */}
                {req.analysisText && (
                  <div
                    className={`rounded-xl border p-4 space-y-2.5 ${
                      isLight
                        ? "border-emerald-200 bg-emerald-50/40"
                        : "border-emerald-500/25 bg-[#060B14]"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className={`text-xs font-semibold uppercase tracking-wider ${
                          isLight ? "text-emerald-700" : "text-emerald-400"
                        }`}
                      >
                        {isEn
                          ? "X / Twitter Analysis Copy"
                          : "X / Twitter Analiz Metni"}
                      </span>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() =>
                          void handleCopyText(req.id, req.analysisText || "")
                        }
                        className={`h-7 rounded-lg px-3 text-xs font-semibold cursor-pointer ${
                          isLight
                            ? "border-emerald-300 bg-white text-emerald-700 hover:bg-emerald-50"
                            : "border-emerald-500/40 bg-emerald-500/15 text-emerald-300 hover:bg-emerald-500/25"
                        }`}
                      >
                        {copiedId === req.id ? (
                          <>
                            <Check className="size-3.5 mr-1.5" />
                            {isEn ? "Copied!" : "Kopyalandı!"}
                          </>
                        ) : (
                          <>
                            <Copy className="size-3.5 mr-1.5" />
                            {isEn ? "Copy" : "Kopyala"}
                          </>
                        )}
                      </Button>
                    </div>
                    <p
                      className={`whitespace-pre-wrap text-sm leading-relaxed ${
                        isLight ? "text-slate-800" : "text-slate-200"
                      }`}
                    >
                      {req.analysisText}
                    </p>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Delete Confirmation Dialog */}
      <Dialog
        open={!!confirmDeleteReq}
        onOpenChange={(open) => !open && setConfirmDeleteReq(null)}
      >
        <DialogContent
          className={`max-w-md border ${
            isLight
              ? "border-slate-200 bg-white text-slate-900"
              : "border-[#1E293B] bg-[#0a0f1a] text-slate-100"
          }`}
        >
          <DialogTitle
            className={`flex items-center gap-2 text-base font-bold ${
              isLight ? "text-slate-900" : "text-slate-100"
            }`}
          >
            <AlertCircle
              className={`size-4.5 shrink-0 ${
                isLight ? "text-rose-600" : "text-rose-400"
              }`}
            />
            <span>
              {isEn ? "Confirm Deletion" : "Silme İşlemini Onayla"}
            </span>
          </DialogTitle>
          {confirmDeleteReq && (
            <div className="space-y-4 pt-1">
              <p
                className={`text-sm leading-relaxed ${
                  isLight ? "text-slate-700" : "text-slate-300"
                }`}
              >
                {isEn
                  ? "Are you sure you want to delete this chart request and its generated chart image(s)?"
                  : "Bu grafik talebini ve üretilen grafik görsel(ler)ini silmek istediğinize emin misiniz?"}
              </p>

              <div
                className={`rounded-xl border px-3.5 py-2.5 text-xs space-y-1 ${
                  isLight
                    ? "border-slate-200 bg-slate-50"
                    : "border-[#1E293B] bg-[#05080F]"
                }`}
              >
                <div
                  className={`flex items-center gap-2 font-mono font-bold ${
                    isLight ? "text-emerald-700" : "text-emerald-300"
                  }`}
                >
                  <span>{confirmDeleteReq.symbol}</span>
                  {confirmDeleteReq.timeframe &&
                    confirmDeleteReq.timeframe.toUpperCase() !== "AUTO" && (
                      <>
                        <span className="text-slate-400">•</span>
                        <span
                          className={
                            isLight ? "text-emerald-700" : "text-emerald-300"
                          }
                        >
                          {confirmDeleteReq.timeframe}
                        </span>
                      </>
                    )}
                  <span className="text-slate-400">•</span>
                  <span
                    className={isLight ? "text-slate-700" : "text-slate-300"}
                  >
                    {formatChartType(confirmDeleteReq.chartType, isEn)}
                  </span>
                </div>
                {confirmDeleteReq.generatedCharts.length > 0 && (
                  <p
                    className={`text-[11px] ${
                      isLight ? "text-rose-600" : "text-rose-300/90"
                    }`}
                  >
                    {isEn
                      ? `${confirmDeleteReq.generatedCharts.length} generated PNG file(s) will also be removed from disk.`
                      : `Üretilen ${confirmDeleteReq.generatedCharts.length} PNG dosyası da diskten silinecektir.`}
                  </p>
                )}
              </div>

              <div className="flex items-center justify-end gap-2 pt-1">
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={deletingId === confirmDeleteReq.id}
                  onClick={() => setConfirmDeleteReq(null)}
                  className={`rounded-lg px-4 text-xs cursor-pointer ${
                    isLight
                      ? "border-slate-200 bg-white text-slate-700 hover:bg-slate-100"
                      : "border-[#1E293B] bg-[#0c1220] text-slate-300 hover:text-white"
                  }`}
                >
                  {isEn ? "Cancel" : "İptal"}
                </Button>
                <Button
                  type="button"
                  size="sm"
                  disabled={deletingId === confirmDeleteReq.id}
                  onClick={() => void handleDelete(confirmDeleteReq.id)}
                  className={`rounded-lg border px-4 text-xs font-semibold cursor-pointer ${
                    isLight
                      ? "border-rose-600 bg-rose-600 text-white hover:bg-rose-700"
                      : "border-rose-500/50 bg-rose-500/20 text-rose-200 hover:bg-rose-500/30"
                  }`}
                >
                  {deletingId === confirmDeleteReq.id ? (
                    <Loader2 className="size-3.5 mr-1.5 animate-spin" />
                  ) : (
                    <Trash2 className="size-3.5 mr-1.5" />
                  )}
                  {isEn ? "Delete" : "Sil"}
                </Button>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>

      {/* Fixed-Size Fullscreen Chart Inspection Modal (Standard UI Rule: top-right X, bottom Previous/Next) */}
      <Dialog
        open={!!lightbox}
        onOpenChange={(open) => !open && setLightbox(null)}
      >
        <DialogContent
          showCloseButton={false}
          className={`w-[94vw] sm:max-w-[94vw] max-w-[94vw] h-[92vh] max-h-[92vh] flex flex-col overflow-hidden border p-0 ${
            isLight
              ? "bg-white border-slate-200 text-slate-900"
              : "bg-[#0a0e17] border-zinc-800 text-zinc-100"
          }`}
        >
          <DialogTitle className="sr-only">
            {lightbox
              ? `${lightbox.request.symbol} Chart Preview`
              : "Chart Preview"}
          </DialogTitle>
          {lightbox && currentLightboxFile && (
            <div className="flex h-full w-full flex-col overflow-hidden">
              {/* Top Bar with File Info & Top-Right X */}
              <div
                className={`shrink-0 flex items-center justify-between gap-3 border-b px-4 py-2.5 ${
                  isLight
                    ? "border-slate-200 bg-slate-50"
                    : "border-zinc-800/90 bg-[#0e1320]"
                }`}
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <span
                    className={`rounded-md border px-2 py-0.5 font-mono text-xs font-bold shrink-0 ${
                      isLight
                        ? "border-emerald-300 bg-emerald-50 text-emerald-700"
                        : "border-emerald-500/40 bg-emerald-500/10 text-emerald-300"
                    }`}
                  >
                    {lightbox.request.symbol}
                  </span>
                  <span
                    className={`truncate font-mono text-xs ${
                      isLight ? "text-slate-700" : "text-zinc-300"
                    }`}
                  >
                    {currentLightboxFile}
                  </span>
                  <span
                    className={`font-mono text-xs shrink-0 ${
                      isLight ? "text-slate-500" : "text-zinc-500"
                    }`}
                  >
                    ({lightbox.index + 1} /{" "}
                    {lightbox.request.generatedCharts.length})
                  </span>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <a
                    href={getChartFileUrl(currentLightboxFile)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className={`inline-flex h-7 items-center gap-1 rounded-md border px-2.5 text-[11px] font-semibold transition-colors ${
                      isLight
                        ? "border-emerald-300 bg-emerald-50 text-emerald-700 hover:bg-emerald-100"
                        : "border-emerald-500/30 bg-emerald-500/15 text-emerald-300 hover:bg-emerald-500/25"
                    }`}
                  >
                    <ExternalLink className="size-3" />
                    {isEn ? "Open Original" : "Orijinali Aç"}
                  </a>
                  <a
                    href={getChartFileUrl(currentLightboxFile)}
                    download={currentLightboxFile}
                    className={`inline-flex h-7 items-center gap-1 rounded-md border px-2.5 text-[11px] font-medium transition-colors ${
                      isLight
                        ? "border-slate-200 bg-white text-slate-700 hover:bg-slate-100"
                        : "border-zinc-700 bg-zinc-900 text-zinc-200 hover:bg-zinc-800"
                    }`}
                  >
                    <Download
                      className={`size-3 ${
                        isLight ? "text-emerald-600" : "text-emerald-400"
                      }`}
                    />
                    {isEn ? "Download" : "İndir"}
                  </a>
                  <button
                    type="button"
                    onClick={() => setLightbox(null)}
                    aria-label={isEn ? "Close" : "Kapat"}
                    className={`inline-flex size-8 items-center justify-center rounded-lg border cursor-pointer ${
                      isLight
                        ? "border-slate-200 bg-white text-slate-600 hover:border-rose-300 hover:bg-rose-50 hover:text-rose-600"
                        : "border-zinc-700 bg-zinc-900 text-zinc-300 hover:border-rose-500/50 hover:bg-rose-500/15 hover:text-rose-300"
                    }`}
                  >
                    <X className="size-4" />
                  </button>
                </div>
              </div>

              {/* Center Image Viewport */}
              <div
                className={`flex-1 min-h-0 flex items-center justify-center overflow-hidden p-3 ${
                  isLight ? "bg-slate-100" : "bg-[#05070c]"
                }`}
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={getChartFileUrl(currentLightboxFile)}
                  alt={currentLightboxFile}
                  className="max-h-full max-w-full object-contain rounded-lg shadow-2xl"
                />
              </div>

              {/* Bottom Fixed Previous / Next Navigation Bar */}
              <div
                className={`shrink-0 flex items-center justify-between gap-3 border-t px-4 py-2.5 ${
                  isLight
                    ? "border-slate-200 bg-slate-50"
                    : "border-zinc-800/90 bg-[#0e1320]"
                }`}
              >
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={lightbox.request.generatedCharts.length <= 1}
                  onClick={() =>
                    setLightbox((prev) => {
                      if (!prev) return null;
                      const len = prev.request.generatedCharts.length;
                      return {
                        ...prev,
                        index: prev.index <= 0 ? len - 1 : prev.index - 1,
                      };
                    })
                  }
                  className={`h-8 rounded-lg px-3 text-xs cursor-pointer disabled:opacity-40 ${
                    isLight
                      ? "border-slate-200 bg-white text-slate-700 hover:bg-slate-100"
                      : "border-zinc-700 bg-zinc-900 text-zinc-200 hover:bg-zinc-800"
                  }`}
                >
                  <ChevronLeft className="size-4 mr-1" />
                  {isEn ? "Previous" : "Önceki"}
                </Button>

                <span
                  className={`font-mono text-xs ${
                    isLight ? "text-slate-600" : "text-zinc-400"
                  }`}
                >
                  {lightbox.index + 1} /{" "}
                  {lightbox.request.generatedCharts.length}
                </span>

                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={lightbox.request.generatedCharts.length <= 1}
                  onClick={() =>
                    setLightbox((prev) => {
                      if (!prev) return null;
                      const len = prev.request.generatedCharts.length;
                      return {
                        ...prev,
                        index: prev.index >= len - 1 ? 0 : prev.index + 1,
                      };
                    })
                  }
                  className={`h-8 rounded-lg px-3 text-xs cursor-pointer disabled:opacity-40 ${
                    isLight
                      ? "border-slate-200 bg-white text-slate-700 hover:bg-slate-100"
                      : "border-zinc-700 bg-zinc-900 text-zinc-200 hover:bg-zinc-800"
                  }`}
                >
                  {isEn ? "Next" : "Sonraki"}
                  <ChevronRight className="size-4 ml-1" />
                </Button>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
