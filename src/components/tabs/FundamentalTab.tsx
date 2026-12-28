"use client";

import * as React from "react";
import { type FundamentalFormValues } from "@/lib/validations";
import {
  formatLocalDate,
  filesToDataUrls,
  parseAttachmentUrl,
  type ParsedAttachment,
  type AttachmentType,
} from "@/lib/utils";
import { FundamentalForm } from "@/components/forms/FundamentalForm";
import { JournalSummary } from "@/components/JournalSummary";
import { usePhoneLayout } from "@/lib/use-phone-layout";
import { cardProps } from "@/lib/phone-card";
import { useLanguage } from "@/lib/i18n";
import limits from "../../../scripts/gate/limits.json";
import {
  Table,
  TableHeader,
  TableBody,
  TableHead,
  TableRow,
  TableCell,
} from "@/components/ui/table";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {
  Pagination,
  PaginationContent,
  PaginationItem,
  PaginationLink,
  PaginationNext,
  PaginationPrevious,
} from "@/components/ui/pagination";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import {
  Plus,
  Image as ImageIcon,
  FileText,
  FileSpreadsheet,
  ExternalLink,
  Calendar,
  Eye,
  Pencil,
  Trash2,
  Loader2,
  Search,
  ArrowUpDown,
  ChevronLeft,
  ChevronRight,
  Upload,
  Download,
  X,
  Filter,
} from "lucide-react";

const ITEMS_PER_PAGE = 10;

export interface FundamentalRecord {
  id: string;
  asset: string;
  date: string;
  note: string;
  attachments: string[];
}

function getAttachmentIcon(type: AttachmentType) {
  switch (type) {
    case "IMG":
      return <ImageIcon className="size-4 text-emerald-400" />;
    case "PDF":
      return <FileText className="size-4 text-rose-400" />;
    case "DOCX":
      return <FileSpreadsheet className="size-4 text-amber-400" />;
    default:
      return <FileText className="size-4 text-zinc-400" />;
  }
}

function MiniCandlestickSvg() {
  return (
    <svg
      viewBox="0 0 56 28"
      className="w-full h-full"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
    >
      <line x1="8" y1="6" x2="8" y2="22" stroke="#f43f5e" strokeWidth="1.2" />
      <rect x="6" y="10" width="4" height="8" rx="0.5" fill="#f43f5e" />
      <line x1="16" y1="8" x2="16" y2="24" stroke="#10b981" strokeWidth="1.2" />
      <rect x="14" y="11" width="4" height="9" rx="0.5" fill="#10b981" />
      <line x1="24" y1="5" x2="24" y2="20" stroke="#10b981" strokeWidth="1.2" />
      <rect x="22" y="8" width="4" height="8" rx="0.5" fill="#10b981" />
      <line x1="32" y1="9" x2="32" y2="23" stroke="#f43f5e" strokeWidth="1.2" />
      <rect x="30" y="12" width="4" height="7" rx="0.5" fill="#f43f5e" />
      <line x1="40" y1="4" x2="40" y2="19" stroke="#10b981" strokeWidth="1.2" />
      <rect x="38" y="7" width="4" height="9" rx="0.5" fill="#10b981" />
      <line x1="48" y1="3" x2="48" y2="16" stroke="#10b981" strokeWidth="1.2" />
      <rect x="46" y="5" width="4" height="8" rx="0.5" fill="#10b981" />
    </svg>
  );
}

function parseDateTimestamp(dateStr: string): number {
  if (!dateStr) return 0;
  if (/^\d{2}\.\d{2}\.\d{4}$/.test(dateStr)) {
    const [dd, mm, yyyy] = dateStr.split(".").map(Number);
    return new Date(yyyy, mm - 1, dd).getTime();
  }
  const time = new Date(dateStr).getTime();
  return Number.isNaN(time) ? 0 : time;
}

function toDateInputString(dateStr: string): string {
  if (!dateStr) return new Date().toISOString().split("T")[0];
  if (/^\d{4}-\d{2}-\d{2}/.test(dateStr)) {
    return dateStr.slice(0, 10);
  }
  if (/^\d{2}\.\d{2}\.\d{4}$/.test(dateStr)) {
    const [dd, mm, yyyy] = dateStr.split(".");
    return `${yyyy}-${mm}-${dd}`;
  }
  const ts = parseDateTimestamp(dateStr);
  if (!ts) return new Date().toISOString().split("T")[0];
  const d = new Date(ts);
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  return `${yyyy}-${mm}-${dd}`;
}

function formatRelativeDate(dateStr: string, isEn = true): string {
  const ts = parseDateTimestamp(dateStr);
  if (!ts) return "";
  const now = new Date();
  const todayStart = new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate()
  ).getTime();
  const targetDate = new Date(ts);
  const targetStart = new Date(
    targetDate.getFullYear(),
    targetDate.getMonth(),
    targetDate.getDate()
  ).getTime();
  const diffDays = Math.round((todayStart - targetStart) / (1000 * 60 * 60 * 24));

  if (diffDays <= 0) return isEn ? "Today" : "Bugün";
  if (diffDays === 1) return isEn ? "Yesterday" : "Dün";
  if (diffDays < 30) return isEn ? `${diffDays}d ago` : `${diffDays} gün önce`;
  const diffMonths = Math.floor(diffDays / 30);
  if (diffMonths < 12)
    return isEn ? `${diffMonths}mo ago` : `${diffMonths} ay önce`;
  const diffYears = Math.floor(diffDays / 365);
  return isEn ? `${diffYears}y ago` : `${diffYears} yıl önce`;
}

function getPaginationItems(
  currentPage: number,
  totalPages: number
): (number | "ellipsis")[] {
  if (totalPages <= 7) {
    return Array.from({ length: totalPages }, (_, idx) => idx + 1);
  }
  const items: (number | "ellipsis")[] = [1];
  const leftSibling = Math.max(2, currentPage - 1);
  const rightSibling = Math.min(totalPages - 1, currentPage + 1);

  if (leftSibling > 2) {
    items.push("ellipsis");
  }
  for (let p = leftSibling; p <= rightSibling; p++) {
    items.push(p);
  }
  if (rightSibling < totalPages - 1) {
    items.push("ellipsis");
  }
  items.push(totalPages);
  return items;
}

export function FundamentalTab({
  onSaveError,
  imagesOnly = false,
  unlimited = false,
}: {
  /** US-173: üyede dosya seçici yalnızca PNG/JPG/WebP */
  imagesOnly?: boolean;
  /** US-181: sahip; kayıt sayacı (üye sınırı) gösterilmez */
  unlimited?: boolean;
  /** US-173: üye sayfasında reddedilen kayıt/ek nedenini gösterir */
  onSaveError?: (message: string) => void;
} = {}) {
  const { isEn } = useLanguage();
  const phone = usePhoneLayout();
  const [records, setRecords] = React.useState<FundamentalRecord[]>([]);
  const [isLoading, setIsLoading] = React.useState(true);

  // Search, Asset Filter, Sort, and Pagination States
  const [searchQuery, setSearchQuery] = React.useState("");
  const [selectedAssetFilter, setSelectedAssetFilter] =
    React.useState<string>("ALL");
  const [sortOrder, setSortOrder] = React.useState<"asc" | "desc">("desc");
  const [currentPage, setCurrentPage] = React.useState(1);

  // Unified Split-View Inspection Modal state
  const [inspectRecord, setInspectRecord] =
    React.useState<FundamentalRecord | null>(null);
  const [inspectAttachmentIdx, setInspectAttachmentIdx] = React.useState(0);

  // Edit Record Modal state
  const [editingRecord, setEditingRecord] =
    React.useState<FundamentalRecord | null>(null);
  const [editAsset, setEditAsset] = React.useState("");
  const [editDate, setEditDate] = React.useState("");
  const [editNote, setEditNote] = React.useState("");
  const [editAttachments, setEditAttachments] = React.useState<string[]>([]);
  const [isSavingEdit, setIsSavingEdit] = React.useState(false);

  const [isNewModalOpen, setIsNewModalOpen] = React.useState(false);

  const fetchRecords = React.useCallback(async () => {
    setIsLoading(true);
    for (let attempt = 1; attempt <= 4; attempt++) {
      try {
        const res = await fetch("/api/fundamentals", { cache: "no-store" });
        if (res.ok) {
          const data: FundamentalRecord[] = await res.json();
          setRecords(data);
          setIsLoading(false);
          return;
        }
      } catch {
        // Wait before retrying while local DB warms up
      }
      if (attempt < 4) {
        await new Promise((r) => setTimeout(r, 1200));
      }
    }
    setIsLoading(false);
  }, []);

  React.useEffect(() => {
    fetchRecords();
  }, [fetchRecords]);

  // Reset page when search, asset filter, or sort changes
  React.useEffect(() => {
    setCurrentPage(1);
  }, [searchQuery, selectedAssetFilter, sortOrder]);

  // Unique assets with counts for the Asset header dropdown
  const availableAssets = React.useMemo(() => {
    const counts = new Map<string, number>();
    for (const item of records) {
      const a = item.asset.trim().toUpperCase();
      if (!a) continue;
      counts.set(a, (counts.get(a) ?? 0) + 1);
    }
    return Array.from(counts.entries())
      .sort((a, b) => a[0].localeCompare(b[0]))
      .map(([asset, count]) => ({ asset, count }));
  }, [records]);

  const kpiStats = React.useMemo(() => {
    const totalRecords = records.length;
    const uniqueAssets = new Set(
      records.map((r) => r.asset.trim().toUpperCase())
    ).size;
    const totalAttachments = records.reduce(
      (sum, r) => sum + (Array.isArray(r.attachments) ? r.attachments.length : 0),
      0
    );
    return { totalRecords, uniqueAssets, totalAttachments };
  }, [records]);

  // Data Pipeline: Main Data -> Filter (Asset Dropdown & Global Search on Asset + Note) -> Sort (Date) -> Paginate (Slice 10)
  const filteredAndSortedRecords = React.useMemo(() => {
    const query = searchQuery.trim().toLowerCase();

    return records
      .filter((item) => {
        if (
          selectedAssetFilter !== "ALL" &&
          item.asset.trim().toUpperCase() !== selectedAssetFilter
        ) {
          return false;
        }
        if (
          query &&
          !item.asset.toLowerCase().includes(query) &&
          !item.note.toLowerCase().includes(query)
        ) {
          return false;
        }
        return true;
      })
      .sort((a, b) => {
        const timeA = parseDateTimestamp(a.date);
        const timeB = parseDateTimestamp(b.date);
        return sortOrder === "asc" ? timeA - timeB : timeB - timeA;
      });
  }, [records, selectedAssetFilter, searchQuery, sortOrder]);

  const totalPages = Math.max(
    1,
    Math.ceil(filteredAndSortedRecords.length / ITEMS_PER_PAGE)
  );

  const paginatedRecords = React.useMemo(() => {
    const startIndex = (currentPage - 1) * ITEMS_PER_PAGE;
    return filteredAndSortedRecords.slice(
      startIndex,
      startIndex + ITEMS_PER_PAGE
    );
  }, [filteredAndSortedRecords, currentPage]);

  const handleToggleDateSort = () => {
    setSortOrder((prev) => (prev === "desc" ? "asc" : "desc"));
  };

  const openInspectModal = (record: FundamentalRecord, attachmentIndex = 0) => {
    setInspectRecord(record);
    setInspectAttachmentIdx(attachmentIndex);
  };

  const openEditModal = (record: FundamentalRecord) => {
    setEditingRecord(record);
    setEditAsset(record.asset);
    setEditDate(toDateInputString(record.date));
    setEditNote(record.note);
    setEditAttachments([...(record.attachments ?? [])]);
  };

  // Support Ctrl+V image pasting inside Edit Record Modal
  React.useEffect(() => {
    if (!editingRecord) return;
    const handlePaste = async (e: ClipboardEvent) => {
      const items = e.clipboardData?.items;
      if (!items) return;
      const imageFiles: File[] = [];
      for (let i = 0; i < items.length; i++) {
        const item = items[i];
        if (item.type.startsWith("image/")) {
          const file = item.getAsFile();
          if (file) imageFiles.push(file);
        }
      }
      if (imageFiles.length > 0) {
        const dataUrls = await filesToDataUrls(imageFiles);
        setEditAttachments((prev) => [...prev, ...dataUrls]);
      }
    };
    window.addEventListener("paste", handlePaste);
    return () => window.removeEventListener("paste", handlePaste);
  }, [editingRecord]);

  const handleEditFileSelect = async (
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const fileList = e.target.files;
    if (!fileList || fileList.length === 0) return;
    const dataUrls = await filesToDataUrls(Array.from(fileList));
    setEditAttachments((prev) => [...prev, ...dataUrls]);
    e.target.value = "";
  };

  const handleSaveEdit = async () => {
    if (!editingRecord || !editAsset.trim() || !editNote.trim()) return;
    setIsSavingEdit(true);
    try {
      const res = await fetch(`/api/fundamentals/${editingRecord.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          asset: editAsset.trim().toUpperCase().replace(/\/USDT$/i, ""),
          date: editDate,
          note: editNote,
          attachments: editAttachments,
        }),
      });
      if (!res.ok) throw new Error((await res.json().catch(() => null))?.error ?? "Failed to update fundamental record");
      const updated: FundamentalRecord = await res.json();
      setRecords((prev) =>
        prev.map((item) => (item.id === updated.id ? updated : item))
      );
      setInspectRecord((prev) =>
        prev && prev.id === updated.id ? updated : prev
      );
      setEditingRecord(null);
    } catch (error) {
      console.error("Failed to save edited fundamental record:", error);
      onSaveError?.((error as Error).message);
    } finally {
      setIsSavingEdit(false);
    }
  };

  const handleCreateRecord = async (values: FundamentalFormValues) => {
    try {
      const encodedAttachments = await filesToDataUrls(values.attachments);
      const res = await fetch("/api/fundamentals", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          asset: values.asset.toUpperCase().replace(/\/USDT$/i, ""),
          date: values.date,
          note: values.note,
          attachments: encodedAttachments,
        }),
      });

      if (!res.ok) throw new Error((await res.json().catch(() => null))?.error ?? "Failed to create record");
      const created: FundamentalRecord = await res.json();
      setRecords((prev) => [created, ...prev]);
      setIsNewModalOpen(false);
    } catch (error) {
      console.error("Failed to create fundamental record:", error);
      onSaveError?.((error as Error).message);
      // US-178: üyede form içeriği korunur
      if (imagesOnly) return false;
    }
  };

  const handleDeleteRecord = async (id: string) => {
    try {
      const res = await fetch(`/api/fundamentals/${id}`, {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
      });
      if (!res.ok) throw new Error((await res.json().catch(() => null))?.error ?? "Failed to delete record");
      setRecords((prev) => prev.filter((item) => item.id !== id));
      setInspectRecord((prev) => (prev && prev.id === id ? null : prev));
    } catch (error) {
      console.error("Failed to delete fundamental record:", error);
      if (imagesOnly) onSaveError?.((error as Error).message);
    }
  };

  const inspectParsedAttachments: ParsedAttachment[] = React.useMemo(() => {
    if (!inspectRecord) return [];
    return (inspectRecord.attachments ?? []).map((url, idx) =>
      parseAttachmentUrl(url, idx)
    );
  }, [inspectRecord]);

  const currentInspectAttachment =
    inspectParsedAttachments[inspectAttachmentIdx] ??
    inspectParsedAttachments[0] ??
    null;

  const currentInspectRecordIdx = React.useMemo(() => {
    if (!inspectRecord) return -1;
    return filteredAndSortedRecords.findIndex((i) => i.id === inspectRecord.id);
  }, [inspectRecord, filteredAndSortedRecords]);

  const prevInspectRecord =
    currentInspectRecordIdx > 0
      ? filteredAndSortedRecords[currentInspectRecordIdx - 1]
      : null;

  const nextInspectRecord =
    currentInspectRecordIdx !== -1 &&
    currentInspectRecordIdx < filteredAndSortedRecords.length - 1
      ? filteredAndSortedRecords[currentInspectRecordIdx + 1]
      : null;

  const handleNavigateInspectRecord = React.useCallback(
    (target: FundamentalRecord | null) => {
      if (!target) return;
      setInspectRecord(target);
      setInspectAttachmentIdx(0);
      const targetIdx = filteredAndSortedRecords.findIndex(
        (i) => i.id === target.id
      );
      if (targetIdx !== -1) {
        const targetPage = Math.floor(targetIdx / ITEMS_PER_PAGE) + 1;
        setCurrentPage(targetPage);
      }
    },
    [filteredAndSortedRecords]
  );

  // Allow Left/Right arrow keys to navigate between fundamental records when inspection modal is open
  React.useEffect(() => {
    if (!inspectRecord || editingRecord) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
      if (e.key === "ArrowLeft" && prevInspectRecord) {
        e.preventDefault();
        handleNavigateInspectRecord(prevInspectRecord);
      } else if (e.key === "ArrowRight" && nextInspectRecord) {
        e.preventDefault();
        handleNavigateInspectRecord(nextInspectRecord);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [
    inspectRecord,
    editingRecord,
    prevInspectRecord,
    nextInspectRecord,
    handleNavigateInspectRecord,
  ]);

  return (
    <div data-vsf="journal-root" className="flex flex-col gap-6">
      {/* KPI Summary Cards */}
      {phone ? (
        <div data-vsf="kpis" className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div className="relative overflow-hidden rounded-2xl border border-emerald-500/40 bg-gradient-to-br from-emerald-950/50 via-[#09121C] to-[#060911] p-5 shadow-[0_0_28px_rgba(34,211,238,0.1)]">
            <div className="pointer-events-none absolute -top-10 -right-10 size-28 rounded-full bg-emerald-500/10 blur-2xl" />
            <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-emerald-300/80">
              <span data-vsf="long">
                {isEn
                  ? "On-Chain & Fundamental Logs:"
                  : <>Temel & <span lang="en">On-Chain</span> Kayıtları:</>}
              </span>
              <span data-vsf="short">{isEn ? "Entries" : "Kayıt"}</span>
            </p>
            <p className="mt-2 font-mono text-3xl font-bold tracking-tight text-emerald-400 drop-shadow-[0_0_12px_rgba(34,211,238,0.3)]">
              {kpiStats.totalRecords}
            </p>
          </div>

          <div className="relative overflow-hidden rounded-2xl border border-amber-500/40 bg-gradient-to-br from-amber-950/50 via-[#12100B] to-[#060911] p-5 shadow-[0_0_28px_rgba(245,158,11,0.09)]">
            <div className="pointer-events-none absolute -top-10 -right-10 size-28 rounded-full bg-amber-500/10 blur-2xl" />
            <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-amber-300/80">
              <span data-vsf="long">{isEn ? "Covered Assets:" : "İncelenen Varlıklar:"}</span>
              <span data-vsf="short">{isEn ? "Assets" : "Varlık"}</span>
            </p>
            <p className="mt-2 font-mono text-3xl font-bold tracking-tight text-amber-400 drop-shadow-[0_0_12px_rgba(245,158,11,0.3)]">
              {kpiStats.uniqueAssets}
            </p>
          </div>

          <div className="relative overflow-hidden rounded-2xl border border-[#1E293B] bg-gradient-to-br from-[#0F172A]/80 via-[#0A0F1A] to-[#060911] p-5 shadow-lg">
            <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-slate-400">
              <span data-vsf="long">{isEn ? "Research Attachments:" : "Araştırma Ekleri:"}</span>
              <span data-vsf="short">{isEn ? "Files" : "Ek"}</span>
            </p>
            <p className="mt-2 font-mono text-3xl font-bold tracking-tight text-white">
              {kpiStats.totalAttachments}
            </p>
          </div>
        </div>
      ) : (
        <JournalSummary
          items={[
            { label: isEn ? "Entries" : "Kayıt", value: kpiStats.totalRecords },
            { label: isEn ? "Assets" : "Varlık", value: kpiStats.uniqueAssets },
            { label: isEn ? "Files" : "Ek", value: kpiStats.totalAttachments },
          ]}
        />
      )}

      {/* Filter Toolbar: Asset & Note Global Search Input + Sort + New Record CTA */}
      <div data-vsf="journal-search-row" className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative w-full sm:w-96">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-slate-500" />
          <Input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={
              phone
                ? isEn
                  ? "Search asset or notes"
                  : "Varlık veya not ara"
                : isEn
                ? "Search asset or notes (e.g., ETH, unlock, accumulation)..."
                : "Varlık veya not ara (örn. ETH, kilit açılımı, akümülasyon)..."
            }
            className="h-10 rounded-xl pl-10 bg-[#080C16] border-[#1E293B] text-xs sm:text-sm text-zinc-100 placeholder:text-slate-500 focus-visible:border-emerald-500/60"
          />
        </div>

        <div className="flex items-center gap-3">
          <span data-vsf="long" className="text-xs text-slate-400">
            {isEn ? "Sort:" : "Sıralama:"}{" "}
            <button
              type="button"
              onClick={handleToggleDateSort}
              className="font-mono text-emerald-400 hover:underline cursor-pointer"
            >
              {sortOrder === "desc"
                ? isEn
                  ? "Newest First"
                  : "En Yeni"
                : isEn
                ? "Oldest First"
                : "En Eski"}
            </button>
          </span>

          {imagesOnly && !unlimited && (
            <span data-vsf="long" data-testid="journal-usage" className="font-mono text-[11px] text-slate-400">
              {records.length} / {limits.journalRecordsPerTab}
            </span>
          )}

          <Button
            onClick={() => setIsNewModalOpen(true)}
            data-vsf="journal-add"
            aria-label={isEn ? "New Record" : "Yeni Kayıt"}
            className="h-10 rounded-full bg-gradient-to-r from-emerald-500 to-emerald-500 hover:from-emerald-400 hover:to-emerald-400 text-zinc-950 font-bold px-4 shadow-[0_0_20px_rgba(16,185,129,0.28)] cursor-pointer"
          >
            <Plus className="size-4 mr-1 stroke-[2.5]" />
            <span data-vsf="long">{isEn ? "New Record" : "Yeni Kayıt"}</span>
          </Button>
        </div>
      </div>

      <div data-vsf="journal-table" className="rounded-2xl border border-[#1E293B] bg-[#070B14]/95 backdrop-blur-md overflow-hidden shadow-[0_20px_50px_rgba(0,0,0,0.65)]">
        <Table>
          <TableHeader>
            <TableRow className="border-b border-[#1E293B] bg-[#0B101E] hover:bg-[#0B101E]">
              <TableHead className="w-[155px] py-3 pl-5 pr-3 text-[11px] font-semibold uppercase tracking-[0.12em] text-slate-400">
                <div className="flex items-center gap-1.5">
                  <Filter
                    className={`size-3.5 shrink-0 ${
                      selectedAssetFilter !== "ALL"
                        ? "text-emerald-400"
                        : "text-slate-500"
                    }`}
                  />
                  <span data-vsf="selwrap">
                  <span data-vsf="short" aria-hidden="true">
                    {selectedAssetFilter === "ALL" ? (isEn ? "Asset" : "Varlık") : selectedAssetFilter} ▾
                  </span>
                  <select
                    aria-label={isEn ? "Filter by Asset" : "Varlığa Göre Filtrele"}
                    value={selectedAssetFilter}
                    onChange={(e) => setSelectedAssetFilter(e.target.value)}
                    title={isEn ? "Filter by Asset" : "Varlığa Göre Filtrele"}
                    className={`w-full rounded-lg border px-2 py-1 text-xs font-mono font-semibold outline-none cursor-pointer transition-colors ${
                      selectedAssetFilter !== "ALL"
                        ? "border-emerald-500/50 bg-emerald-500/15 text-emerald-300"
                        : "border-[#1E293B] bg-[#080C16] text-zinc-200 hover:border-slate-700"
                    }`}
                  >
                    <option
                      value="ALL"
                      className="bg-[#0e1117] text-zinc-200 font-sans font-medium"
                    >
                      {isEn ? "Asset (All)" : "Varlık (Tümü)"}
                    </option>
                    {availableAssets.map(({ asset, count }) => (
                      <option
                        key={asset}
                        value={asset}
                        className="bg-[#0e1117] text-zinc-100 font-mono"
                      >
                        {asset} ({count})
                      </option>
                    ))}
                  </select>
                  </span>
                  {selectedAssetFilter !== "ALL" && (
                    <button
                      type="button"
                      onClick={() => setSelectedAssetFilter("ALL")}
                      title={isEn ? "Clear asset filter" : "Varlık filtresini temizle"}
                      className="inline-flex size-5 shrink-0 items-center justify-center rounded text-emerald-400 hover:bg-emerald-500/20 cursor-pointer"
                    >
                      <X className="size-3" />
                    </button>
                  )}
                </div>
              </TableHead>
              <TableHead className="w-[140px] py-3.5 px-4 text-[11px] font-semibold uppercase tracking-[0.12em] text-slate-400">
                <button
                  type="button"
                  onClick={handleToggleDateSort}
                  className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.12em] text-slate-300 hover:text-emerald-400 transition-colors cursor-pointer"
                  title={
                    isEn
                      ? `Sort by Date (${
                          sortOrder === "desc" ? "Newest first" : "Oldest first"
                        })`
                      : `Tarihe Göre Sırala (${
                          sortOrder === "desc" ? "En yeni" : "En eski"
                        })`
                  }
                >
                  <span>{isEn ? "Date" : "Tarih"}</span>
                  <ArrowUpDown className="size-3.5 text-emerald-400" />
                </button>
              </TableHead>
              <TableHead className="min-w-[260px] py-3.5 px-4 text-[11px] font-semibold uppercase tracking-[0.12em] text-slate-400">
                {isEn ? "On-Chain / News Note" : <>Temel / <span lang="en">On-Chain</span> Notu</>}
              </TableHead>
              <TableHead className="w-[150px] py-3.5 px-4 text-[11px] font-semibold uppercase tracking-[0.12em] text-slate-400">
                {isEn ? "Chart / Docs" : "Grafik / Doküman"}
              </TableHead>
              <TableHead className="w-[130px] py-3.5 pr-5 text-right text-[11px] font-semibold uppercase tracking-[0.12em] text-slate-400">
                <span data-vsf="long">{isEn ? "Actions" : "İşlemler"}</span>
                {imagesOnly && !unlimited && (
                  <span data-vsf="short" data-testid="journal-usage-phone">
                    {records.length} / {limits.journalRecordsPerTab}
                  </span>
                )}
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {isLoading ? (
              <TableRow>
                <TableCell
                  colSpan={5}
                  className="h-32 text-center text-zinc-400"
                >
                  <div className="inline-flex items-center gap-2">
                    <Loader2 className="size-4 animate-spin text-emerald-400" />
                    <span>
                      {isEn
                        ? "Loading fundamental & on-chain records..."
                        : "Temel & on-chain kayıtları yükleniyor..."}
                    </span>
                  </div>
                </TableCell>
              </TableRow>
            ) : paginatedRecords.length === 0 ? (
              <TableRow>
                <TableCell
                  colSpan={5}
                  className="h-32 text-center text-zinc-500"
                >
                  {isEn
                    ? "No matching fundamental / on-chain records found."
                    : "Eşleşen temel / on-chain kaydı bulunamadı."}
                </TableCell>
              </TableRow>
            ) : (
              paginatedRecords.map((item) => {
                const parsedAttachments = (item.attachments ?? []).map(
                  (url, idx) => parseAttachmentUrl(url, idx)
                );
                const relDate = formatRelativeDate(item.date, isEn);

                return (
                  <TableRow
                    key={item.id}
                    {...cardProps(phone, () => openInspectModal(item, 0))}
                    className="border-b border-[#1E293B]/60 border-l-4 last:border-l-4 border-l-cyan-500/70 bg-gradient-to-r from-emerald-950/25 via-[#0B101D]/60 to-[#070B14] hover:from-emerald-950/45 hover:via-[#0E1628]/80 hover:to-[#0A101E] transition-all"
                  >
                    <TableCell className="py-3.5 pl-4 border-l-4 border-l-cyan-500/70">
                      <button
                        type="button"
                        onClick={() => openInspectModal(item, 0)}
                        title="Inspect record & charts"
                        className="inline-flex items-center justify-center rounded-lg border border-emerald-500/30 bg-[#0D1322] px-3 py-1 font-mono text-xs sm:text-sm font-bold tracking-wider text-zinc-100 hover:border-emerald-400/70 hover:text-emerald-300 transition-colors shadow-[0_0_12px_rgba(34,211,238,0.08)] cursor-pointer"
                      >
                        {item.asset}
                      </button>
                    </TableCell>
                    <TableCell className="py-3.5 px-4">
                      <div className="flex flex-col">
                        <span className="text-zinc-200 text-xs sm:text-sm font-mono font-semibold">
                          {formatLocalDate(item.date)}
                        </span>
                        {relDate && (
                          <span className="text-[11px] text-slate-400 font-medium">
                            {relDate}
                          </span>
                        )}
                      </div>
                    </TableCell>
                    <TableCell className="py-3.5 px-4 min-w-[260px] whitespace-pre-wrap break-words">
                      <button
                        type="button"
                        onClick={() => openInspectModal(item, 0)}
                        className="group flex items-start gap-2 w-full text-left text-zinc-100 hover:text-emerald-300 transition-colors cursor-pointer"
                        title="Click to inspect chart & full on-chain note"
                      >
                        <span className="line-clamp-2 text-xs sm:text-sm leading-relaxed whitespace-pre-wrap break-words">
                          {item.note}
                        </span>
                      </button>
                    </TableCell>
                    <TableCell data-empty={parsedAttachments.length === 0 || undefined} className="py-3.5 px-4">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        {parsedAttachments.length === 0 ? (
                          <span data-vsf="long" className="text-xs text-zinc-600">—</span>
                        ) : (
                          parsedAttachments.map((att, attIdx) => {
                            const isRealImgUrl =
                              att.type === "IMG" && !att.url.startsWith("#");

                            if (att.type === "IMG") {
                              return (
                                <button
                                  key={att.id}
                                  type="button"
                                  onClick={() => openInspectModal(item, attIdx)}
                                  title={`${att.title} (Click to inspect alongside note)`}
                                  className="group relative inline-flex h-10 w-16 items-center justify-center overflow-hidden rounded-lg border border-slate-700/80 bg-[#0A0F1A] hover:border-emerald-400/80 transition-all cursor-pointer shadow-inner"
                                >
                                  {isRealImgUrl ? (
                                    /* eslint-disable-next-line @next/next/no-img-element */
                                    <img
                                      src={att.url}
                                      alt={att.title}
                                      className="h-full w-full object-cover group-hover:scale-110 transition-transform"
                                    />
                                  ) : (
                                    <div className="p-1 w-full h-full">
                                      <MiniCandlestickSvg />
                                    </div>
                                  )}
                                </button>
                              );
                            }

                            if (att.type === "PDF") {
                              return (
                                <button
                                  key={att.id}
                                  type="button"
                                  onClick={() => openInspectModal(item, attIdx)}
                                  title={`${att.title} (Click to preview PDF inside modal)`}
                                  className="inline-flex items-center gap-1 rounded-md border border-rose-500/40 bg-rose-500/10 px-2 h-8 text-[11px] font-mono font-semibold text-rose-300 hover:bg-rose-500/20 hover:border-rose-400 transition-all cursor-pointer"
                                >
                                  {getAttachmentIcon(att.type)}
                                  <span>PDF</span>
                                </button>
                              );
                            }

                            return (
                              <a
                                key={att.id}
                                href={att.url}
                                target="_blank"
                                rel="noopener noreferrer"
                                download={att.title}
                                title={`Open / Download ${att.title} (${att.type})`}
                                className="inline-flex items-center justify-center size-8 rounded-md border border-zinc-700/80 bg-[#151821] hover:bg-zinc-800 hover:border-emerald-500/50 transition-all cursor-pointer"
                              >
                                {getAttachmentIcon(att.type)}
                              </a>
                            );
                          })
                        )}
                      </div>
                    </TableCell>
                    <TableCell className="py-3.5 pr-5 text-right">
                      <div className="inline-flex items-center justify-end gap-1.5">
                        <Button
                          variant="ghost"
                          size="icon-sm"
                          onClick={() => openInspectModal(item, 0)}
                          title="Inspect record & charts"
                          data-vsf="row-eye"
                          className="size-8 rounded-lg border border-zinc-700/80 bg-[#151821] text-zinc-300 hover:text-emerald-300 hover:border-emerald-500/50 hover:bg-zinc-800 cursor-pointer"
                        >
                          <Eye className="size-3.5" />
                        </Button>

                        <Button
                          variant="ghost"
                          size="icon-sm"
                          onClick={() => openEditModal(item)}
                          title="Edit record"
                          aria-label={isEn ? "Edit" : "Düzenle"}
                          className="size-8 rounded-lg border border-zinc-700/80 bg-[#151821] text-zinc-300 hover:text-amber-300 hover:border-amber-500/50 hover:bg-zinc-800 cursor-pointer"
                        >
                          <Pencil className="size-3.5" />
                        </Button>

                        <AlertDialog>
                          <AlertDialogTrigger
                            render={
                              <Button
                                variant="ghost"
                                size="icon-sm"
                                title="Delete record"
                                aria-label={isEn ? "Delete" : "Sil"}
                                className="size-8 rounded-lg border border-zinc-700/80 bg-[#151821] text-zinc-400 hover:text-rose-400 hover:border-rose-500/40 hover:bg-rose-500/10 cursor-pointer"
                              />
                            }
                          >
                            <Trash2 className="size-3.5" />
                          </AlertDialogTrigger>
                          <AlertDialogContent className="bg-[#0e1117] border border-zinc-800 text-zinc-100">
                            <AlertDialogHeader>
                              <AlertDialogTitle className="text-white">
                                {isEn ? "Are you sure?" : "Emin misiniz?"}
                              </AlertDialogTitle>
                              <AlertDialogDescription className="text-zinc-400">
                                {isEn ? (
                                  <>
                                    Are you sure? This action cannot be undone.
                                    This will permanently delete the{" "}
                                    <span className="font-mono font-semibold text-zinc-200">
                                      {item.asset}
                                    </span>{" "}
                                    on-chain record from the database.
                                  </>
                                ) : (
                                  <>
                                    Bu işlem geri alınamaz.{" "}
                                    <span className="font-mono font-semibold text-zinc-200">
                                      {item.asset}
                                    </span>{" "}
                                    temel / on-chain kaydı veritabanından kalıcı
                                    olarak silinecektir.
                                  </>
                                )}
                              </AlertDialogDescription>
                            </AlertDialogHeader>
                            <AlertDialogFooter className="bg-[#0b0d12] border-zinc-800">
                              <AlertDialogCancel className="border-zinc-700 bg-zinc-900 text-zinc-300 hover:bg-zinc-800 cursor-pointer">
                                {isEn ? "Cancel" : "İptal"}
                              </AlertDialogCancel>
                              <AlertDialogAction
                                onClick={() => handleDeleteRecord(item.id)}
                                className="bg-rose-600 hover:bg-rose-500 text-white font-semibold cursor-pointer"
                              >
                                {isEn ? "Delete" : "Sil"}
                              </AlertDialogAction>
                            </AlertDialogFooter>
                          </AlertDialogContent>
                        </AlertDialog>
                      </div>
                    </TableCell>
                  </TableRow>
                );
              })
            )}
          </TableBody>
        </Table>
      </div>

      {/* Pagination Footer */}
      <div className="flex flex-col sm:flex-row items-center justify-between gap-3 px-1">
        <p className="text-xs text-zinc-400">
          {isEn ? (
            <>
              Showing{" "}
              <span className="font-mono font-semibold text-zinc-200">
                {filteredAndSortedRecords.length === 0
                  ? 0
                  : (currentPage - 1) * ITEMS_PER_PAGE + 1}
              </span>{" "}
              to{" "}
              <span className="font-mono font-semibold text-zinc-200">
                {Math.min(
                  currentPage * ITEMS_PER_PAGE,
                  filteredAndSortedRecords.length
                )}
              </span>{" "}
              of{" "}
              <span className="font-mono font-semibold text-zinc-200">
                {filteredAndSortedRecords.length}
              </span>{" "}
              records
            </>
          ) : (
            <>
              Toplam{" "}
              <span className="font-mono font-semibold text-zinc-200">
                {filteredAndSortedRecords.length}
              </span>{" "}
              kayıttan{" "}
              <span className="font-mono font-semibold text-zinc-200">
                {filteredAndSortedRecords.length === 0
                  ? 0
                  : (currentPage - 1) * ITEMS_PER_PAGE + 1}
              </span>{" "}
              -{" "}
              <span className="font-mono font-semibold text-zinc-200">
                {Math.min(
                  currentPage * ITEMS_PER_PAGE,
                  filteredAndSortedRecords.length
                )}
              </span>{" "}
              arası gösteriliyor
            </>
          )}
        </p>

        <Pagination className="mx-0 w-auto">
          <PaginationContent className="flex-wrap justify-end">
            <PaginationItem>
              <PaginationPrevious
                href="#"
                text={isEn ? "Previous" : "Önceki"}
                onClick={(e) => {
                  e.preventDefault();
                  setCurrentPage((p) => Math.max(1, p - 1));
                }}
                className={
                  currentPage <= 1
                    ? "pointer-events-none opacity-40"
                    : "cursor-pointer hover:bg-zinc-800 text-zinc-200"
                }
              />
            </PaginationItem>

            {getPaginationItems(currentPage, totalPages).map((item, idx) =>
              item === "ellipsis" ? (
                <PaginationItem key={`ellipsis-${idx}`}>
                  <span className="flex size-8 items-center justify-center font-mono text-xs text-zinc-500 select-none">
                    ...
                  </span>
                </PaginationItem>
              ) : (
                <PaginationItem key={item}>
                  <PaginationLink
                    href="#"
                    isActive={item === currentPage}
                    onClick={(e) => {
                      e.preventDefault();
                      setCurrentPage(item);
                    }}
                    className={
                      item === currentPage
                        ? "border-emerald-500/50 bg-emerald-500/15 text-emerald-300 font-mono"
                        : "cursor-pointer hover:bg-zinc-800 text-zinc-400 font-mono"
                    }
                  >
                    {item}
                  </PaginationLink>
                </PaginationItem>
              )
            )}

            <PaginationItem>
              <PaginationNext
                href="#"
                text={isEn ? "Next" : "Sonraki"}
                onClick={(e) => {
                  e.preventDefault();
                  setCurrentPage((p) => Math.min(totalPages, p + 1));
                }}
                className={
                  currentPage >= totalPages
                    ? "pointer-events-none opacity-40"
                    : "cursor-pointer hover:bg-zinc-800 text-zinc-200"
                }
              />
            </PaginationItem>
          </PaginationContent>
        </Pagination>
      </div>

      {/* Fixed-Size Full Inspection Modal: Always w-[92vw] max-w-6xl h-[92vh] so Prev/Next buttons never shift */}
      <Dialog
        open={!!inspectRecord}
        onOpenChange={(open) => !open && setInspectRecord(null)}
      >
        <DialogContent
          showCloseButton={false}
          className="w-[92vw] sm:max-w-[92vw] max-w-6xl h-[92vh] max-h-[92vh] flex flex-col overflow-hidden bg-[#0e1117] border border-zinc-800 text-zinc-100 p-0"
        >
          {inspectRecord && (
            <div className="flex h-full w-full flex-col overflow-hidden">
              {/* 1. Fixed Top Header Bar (shrink-0) */}
              <div data-vsf="inspect-head" className="shrink-0 flex flex-wrap items-center justify-between gap-2.5 border-b border-zinc-800/90 bg-[#11151e] px-4 py-2.5">
                <div className="flex flex-wrap items-center gap-2.5">
                  <Badge
                    variant="outline"
                    className="font-mono text-sm font-bold bg-emerald-500/15 text-emerald-300 border-emerald-500/40 px-2.5 py-0.5"
                  >
                    {inspectRecord.asset}
                  </Badge>
                  <span className="text-xs sm:text-sm font-semibold text-zinc-200">
                    {isEn
                      ? "On-Chain & Fundamental Research"
                      : "Temel & On-Chain Araştırması"}
                  </span>
                  <span className="inline-flex items-center gap-1 font-mono text-xs text-zinc-300">
                    <Calendar className="size-3.5 text-emerald-400" />
                    {formatLocalDate(inspectRecord.date)}
                    {formatRelativeDate(inspectRecord.date, isEn) && (
                      <span className="text-zinc-500 font-sans">
                        ({formatRelativeDate(inspectRecord.date, isEn)})
                      </span>
                    )}
                  </span>
                </div>

                <div className="flex items-center gap-2">
                  <Button
                    data-vsf="inspect-edit"
                    aria-label={isEn ? "Edit Record" : "Kaydı Düzenle"}
                    type="button"
                    size="sm"
                    onClick={() => openEditModal(inspectRecord)}
                    className="h-7 rounded-full bg-zinc-800 hover:bg-zinc-700 text-zinc-100 border border-zinc-700 text-xs px-3 cursor-pointer"
                  >
                    <Pencil className="size-3 mr-1.5 text-emerald-400" />
                    <span data-vsf="long">{isEn ? "Edit Record" : "Kaydı Düzenle"}</span>
                  </Button>

                  <button
                    type="button"
                    onClick={() => setInspectRecord(null)}
                    data-vsf="inspect-close"
                    aria-label={isEn ? "Close" : "Kapat"}
                    title={isEn ? "Close (Esc)" : "Kapat (Esc)"}
                    className="inline-flex size-8 items-center justify-center rounded-lg border border-zinc-700/90 bg-[#161b26] text-zinc-200 hover:bg-rose-500/20 hover:border-rose-500/50 hover:text-rose-300 transition-all cursor-pointer shadow-sm"
                  >
                    <X className="size-4 stroke-[2.2]" />
                  </button>
                </div>
              </div>

              {/* 2. Flexible Middle Body (flex-1 min-h-0): Note on Top + Full-Height Stage Below */}
              <div data-vsf="inspect-body" className="flex-1 min-h-0 flex flex-col gap-2.5 px-4 py-3 overflow-hidden">
                {/* Note Box (shrink-0, up to 16vh scroll for long notes) */}
                <div data-vsf="inspect-note" className="shrink-0 max-h-[16vh] overflow-y-auto rounded-lg border border-zinc-800 bg-[#090b0f] px-3.5 py-2 text-xs sm:text-sm leading-relaxed text-zinc-100 whitespace-pre-wrap break-words">
                  {inspectRecord.note}
                </div>

                {/* Full-Height Chart / PDF / Empty Stage (always flex-1 min-h-0 so modal height never changes) */}
                {inspectParsedAttachments.length === 0 ? (
                  <div className="flex-1 min-h-0 flex flex-col items-center justify-center gap-3 rounded-xl border border-dashed border-zinc-800 bg-[#07090d] p-6 text-center">
                    <ImageIcon className="size-9 text-zinc-700" />
                    <div className="space-y-1">
                      <p className="text-sm font-medium text-zinc-400">
                        {isEn
                          ? "No image or PDF attached to this fundamental/on-chain record yet."
                          : "Bu temel/on-chain kaydına henüz görsel veya PDF eklenmemiş."}
                      </p>
                      <p className="text-xs text-zinc-500">
                        {phone
                          ? isEn ? "Use the button below to add one." : "Aşağıdaki düğmeyle ekleyebilirsiniz."
                          : isEn
                          ? "Use the button below to upload or paste an image from your clipboard."
                          : "Görsel eklemek veya panodan yapıştırmak için aşağıdaki butonu kullanabilirsiniz."}
                      </p>
                    </div>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => openEditModal(inspectRecord)}
                      className="h-8 border-zinc-700 bg-zinc-900/90 text-xs text-zinc-200 hover:bg-zinc-800 hover:border-emerald-500/50 cursor-pointer"
                    >
                      <Plus className="size-3.5 mr-1 text-emerald-400" />
                      {phone ? (isEn ? "Add Image" : "Görsel Ekle") : isEn ? "Add / Paste Image" : "Görsel Ekle / Yapıştır"}
                    </Button>
                  </div>
                ) : (
                  <div data-vsf="inspect-stage" className="flex-1 min-h-0 flex flex-col overflow-hidden rounded-xl border border-zinc-800 bg-[#07090d]">
                    {/* Slim Control Bar Above Chart / PDF */}
                    <div className="shrink-0 flex flex-wrap items-center justify-between gap-2 border-b border-zinc-800/80 bg-[#11141c] px-3 py-1.5">
                      <div className="flex items-center gap-2 overflow-x-auto">
                        <span className="rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2 py-0.5 font-mono text-[11px] font-semibold text-emerald-300">
                          {currentInspectAttachment?.type === "PDF"
                            ? "PDF"
                            : isEn
                            ? "Chart"
                            : "Grafik"}{" "}
                          {inspectAttachmentIdx + 1} /{" "}
                          {inspectParsedAttachments.length}
                        </span>

                        {inspectParsedAttachments.length > 1 && (
                          <div className="flex items-center gap-1.5">
                            {inspectParsedAttachments.map((att, idx) => {
                              const isSelected = idx === inspectAttachmentIdx;
                              const isRealImg =
                                att.type === "IMG" && !att.url.startsWith("#");
                              return (
                                <button
                                  key={att.id}
                                  type="button"
                                  onClick={() => setInspectAttachmentIdx(idx)}
                                  className={`relative h-7 w-12 shrink-0 overflow-hidden rounded border transition-all cursor-pointer flex items-center justify-center bg-zinc-900 ${
                                    isSelected
                                      ? "border-emerald-500 ring-1 ring-emerald-500/40"
                                      : "border-zinc-700 opacity-65 hover:opacity-100"
                                  }`}
                                  title={att.title}
                                >
                                  {isRealImg ? (
                                    /* eslint-disable-next-line @next/next/no-img-element */
                                    <img
                                      src={att.url}
                                      alt={att.title}
                                      className="h-full w-full object-cover"
                                    />
                                  ) : (
                                    <span className="flex items-center gap-0.5 text-[10px] font-mono text-rose-300">
                                      {getAttachmentIcon(att.type)}
                                    </span>
                                  )}
                                </button>
                              );
                            })}
                          </div>
                        )}
                      </div>

                      <div data-vsf="inspect-tools" className="flex items-center gap-1.5">
                        {inspectParsedAttachments.length > 1 && (
                          <>
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              onClick={() =>
                                setInspectAttachmentIdx((prev) =>
                                  prev <= 0
                                    ? inspectParsedAttachments.length - 1
                                    : prev - 1
                                )
                              }
                              className="h-7 rounded-md border-zinc-700 bg-zinc-900 px-2 text-xs text-zinc-200 hover:bg-zinc-800 cursor-pointer"
                            >
                              <ChevronLeft className="size-3.5 mr-0.5" />
                              {isEn ? "Prev Chart" : "Önceki Görsel"}
                            </Button>
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              onClick={() =>
                                setInspectAttachmentIdx((prev) =>
                                  prev >= inspectParsedAttachments.length - 1
                                    ? 0
                                    : prev + 1
                                )
                              }
                              className="h-7 rounded-md border-zinc-700 bg-zinc-900 px-2 text-xs text-zinc-200 hover:bg-zinc-800 cursor-pointer"
                            >
                              {isEn ? "Next Chart" : "Sonraki Görsel"}
                              <ChevronRight className="size-3.5 ml-0.5" />
                            </Button>
                          </>
                        )}

                        {currentInspectAttachment &&
                          !currentInspectAttachment.url.startsWith("#") && (
                            <>
                              <a
                                href={currentInspectAttachment.url}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex h-7 items-center gap-1 rounded-md bg-emerald-500/15 border border-emerald-500/30 px-2.5 text-[11px] font-semibold text-emerald-300 hover:bg-emerald-500/25 transition-colors"
                              >
                                <ExternalLink className="size-3" />
                                {isEn ? "Open Original" : "Orijinali Aç"}
                              </a>
                              <a
                                href={currentInspectAttachment.url}
                                download={currentInspectAttachment.title}
                                className="inline-flex h-7 items-center gap-1 rounded-md border border-zinc-700 bg-zinc-900 px-2.5 text-[11px] font-medium text-zinc-200 hover:bg-zinc-800 transition-colors"
                              >
                                <Download className="size-3 text-emerald-400" />
                                {isEn ? "Download" : "İndir"}
                              </a>
                            </>
                          )}
                      </div>
                    </div>

                    {/* Active Media Stage: Always fills flex-1 min-h-0 */}
                    <div data-vsf="inspect-media" className="flex-1 min-h-0 flex items-center justify-center overflow-hidden bg-[#07090d]">
                      {currentInspectAttachment?.type === "IMG" &&
                      !currentInspectAttachment.url.startsWith("#") ? (
                        /* eslint-disable-next-line @next/next/no-img-element */
                        <img
                          src={currentInspectAttachment.url}
                          alt={currentInspectAttachment.title}
                          className="h-full w-full object-contain p-1.5"
                        />
                      ) : currentInspectAttachment?.type === "PDF" &&
                        !currentInspectAttachment.url.startsWith("#") ? (
                        <iframe
                          src={currentInspectAttachment.url}
                          className="h-full w-full border-0 bg-[#07090d]"
                          title={currentInspectAttachment.title}
                        />
                      ) : (
                        <div className="flex flex-col items-center justify-center gap-3 py-10 text-center">
                          {currentInspectAttachment &&
                            getAttachmentIcon(currentInspectAttachment.type)}
                          <p className="text-sm text-zinc-300">
                            {currentInspectAttachment?.title}
                          </p>
                        </div>
                      )}
                    </div>
                  </div>
                )}
              </div>

              {/* 3. Fixed Bottom Sequential Record Navigation Bar (shrink-0, never moves) */}
              <div data-vsf="modal-pager" className="shrink-0 flex items-center justify-between gap-3 border-t border-zinc-800/90 bg-[#11151e] px-4 py-2.5">
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={!prevInspectRecord}
                  onClick={() => handleNavigateInspectRecord(prevInspectRecord)}
                  className="h-8 rounded-lg border-zinc-700 bg-[#161b26] px-3 text-xs font-medium text-zinc-100 hover:border-emerald-500/50 hover:bg-emerald-500/15 hover:text-emerald-300 disabled:opacity-40 cursor-pointer"
                >
                  <ChevronLeft className="size-4 mr-1" />
                  <span>{isEn ? "Prev Analysis" : "Önceki Analiz"}</span>
                  {prevInspectRecord && (
                    <span className="ml-1.5 rounded bg-black/40 px-1.5 py-0.5 font-mono text-[11px] font-bold text-emerald-300">
                      {prevInspectRecord.asset}
                    </span>
                  )}
                </Button>

                <div className="flex items-center gap-2 text-xs text-zinc-400">
                  {currentInspectRecordIdx !== -1 && (
                    <span className="rounded-full border border-zinc-700/80 bg-[#090b0f] px-3 py-0.5 font-mono text-xs font-semibold text-zinc-200">
                      {isEn ? "Analysis" : "Analiz"} {currentInspectRecordIdx + 1} /{" "}
                      {filteredAndSortedRecords.length}
                    </span>
                  )}
                  <span className="hidden sm:inline text-[11px] text-zinc-500">
                    {isEn
                      ? "(Use ← / → arrow keys to navigate)"
                      : "(← / → yön tuşları ile gezinebilirsiniz)"}
                  </span>
                </div>

                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={!nextInspectRecord}
                  onClick={() => handleNavigateInspectRecord(nextInspectRecord)}
                  className="h-8 rounded-lg border-zinc-700 bg-[#161b26] px-3 text-xs font-medium text-zinc-100 hover:border-emerald-500/50 hover:bg-emerald-500/15 hover:text-emerald-300 disabled:opacity-40 cursor-pointer"
                >
                  {nextInspectRecord && (
                    <span className="mr-1.5 rounded bg-black/40 px-1.5 py-0.5 font-mono text-[11px] font-bold text-emerald-300">
                      {nextInspectRecord.asset}
                    </span>
                  )}
                  <span>{isEn ? "Next Analysis" : "Sonraki Analiz"}</span>
                  <ChevronRight className="size-4 ml-1" />
                </Button>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>

      {/* Edit Record Modal */}
      <Dialog
        open={!!editingRecord}
        onOpenChange={(open) => !open && setEditingRecord(null)}
      >
        <DialogContent className="sm:max-w-xl max-h-[90vh] overflow-y-auto bg-[#0e1117] border border-zinc-800 text-zinc-100">
          <DialogHeader>
            <DialogTitle className="text-white flex items-center gap-2">
              <Pencil className="size-4 text-emerald-400" />
              {isEn
                ? "Edit Fundamental / On-Chain Record"
                : "Temel / On-Chain Kaydını Düzenle"}
            </DialogTitle>
            <DialogDescription className="text-zinc-400">
              {phone ? (
                isEn ? "Update asset, date, note or images." : "Varlığı, tarihi, notu veya görselleri güncelleyin."
              ) : isEn ? (
                <>
                  Update asset, date, note, or paste new research images (
                  <kbd className="rounded bg-zinc-800 px-1.5 py-0.5 font-mono text-[10px] text-emerald-300">
                    Ctrl+V
                  </kbd>
                  ).
                </>
              ) : (
                <>
                  Varlığı, tarihi, notu güncelleyin veya yeni araştırma
                  görselleri yapıştırın (
                  <kbd className="rounded bg-zinc-800 px-1.5 py-0.5 font-mono text-[10px] text-emerald-300">
                    Ctrl+V
                  </kbd>
                  ).
                </>
              )}
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 py-2">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-zinc-300">
                  {isEn ? "Asset / Token" : "Varlık / Token"}
                </label>
                <Input
                  value={editAsset}
                  onChange={(e) => setEditAsset(e.target.value)}
                  placeholder={isEn ? "e.g. BTC, ETH, ARB" : "Örn: BTC, ETH, ARB"}
                  className="bg-[#090a0f] border-zinc-800 text-zinc-100 font-mono uppercase focus-visible:border-emerald-500/60"
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-medium text-zinc-300">
                  {isEn ? "Date" : "Tarih"}
                </label>
                <Input
                  type="date"
                  value={editDate}
                  onChange={(e) => setEditDate(e.target.value)}
                  className="bg-[#090a0f] border-zinc-800 text-zinc-100 font-mono dark:[color-scheme:dark] focus-visible:border-emerald-500/60"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-medium text-zinc-300">
                {isEn
                  ? "On-Chain / Fundamental Note"
                  : "Temel / On-Chain Notu"}
              </label>
              <Textarea
                rows={6}
                value={editNote}
                onChange={(e) => setEditNote(e.target.value)}
                className="bg-[#090a0f] border-zinc-800 text-zinc-100 text-xs sm:text-sm leading-relaxed focus-visible:border-emerald-500/60"
              />
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <label className="text-xs font-medium text-zinc-300">
                  {isEn
                    ? `Research Attachments (${editAttachments.length})`
                    : `Araştırma Ekleri (${editAttachments.length})`}
                </label>
                <label className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-2.5 py-1 text-xs font-medium text-emerald-300 hover:bg-emerald-500/20 transition-colors cursor-pointer">
                  <Upload className="size-3.5" />
                  <span>{isEn ? "Upload Image" : "Görsel Yükle"}</span>
                  <input
                    type="file"
                    accept={imagesOnly ? "image/png,image/jpeg,image/webp" : "image/*,.pdf,.docx"}
                    multiple
                    onChange={handleEditFileSelect}
                    className="hidden"
                  />
                </label>
              </div>

              {editAttachments.length === 0 ? (
                <div className="rounded-xl border border-dashed border-zinc-800 bg-[#090a0f]/60 p-4 text-center text-xs text-zinc-500">
                  {phone ? (
                    isEn ? "No images attached." : "Görsel eklenmemiş."
                  ) : isEn ? (
                    <>
                      No attachments. Upload a file or press{" "}
                      <span className="font-mono text-zinc-300">Ctrl+V</span> to
                      paste a screenshot.
                    </>
                  ) : (
                    <>
                      Ek bulunmuyor. Dosya yükleyin veya ekran görüntüsü
                      yapıştırmak için{" "}
                      <span className="font-mono text-zinc-300">Ctrl+V</span>{" "}
                      tuşlarına basın.
                    </>
                  )}
                </div>
              ) : (
                <div className="grid grid-cols-3 sm:grid-cols-4 gap-2.5 pt-1">
                  {editAttachments.map((url, idx) => {
                    const parsed = parseAttachmentUrl(url, idx);
                    const isRealImg =
                      parsed.type === "IMG" && !parsed.url.startsWith("#");
                    return (
                      <div
                        key={`${idx}-${url.slice(0, 24)}`}
                        className="group relative h-20 overflow-hidden rounded-lg border border-zinc-800 bg-[#090a0f]"
                      >
                        {isRealImg ? (
                          /* eslint-disable-next-line @next/next/no-img-element */
                          <img
                            src={parsed.url}
                            alt={parsed.title}
                            className="h-full w-full object-cover"
                          />
                        ) : (
                          <div className="flex h-full w-full flex-col items-center justify-center gap-1 p-2 text-center">
                            {getAttachmentIcon(parsed.type)}
                            <span className="truncate w-full text-[10px] text-zinc-400">
                              {parsed.title}
                            </span>
                          </div>
                        )}
                        <button
                          type="button"
                          onClick={() =>
                            setEditAttachments((prev) =>
                              prev.filter((_, i) => i !== idx)
                            )
                          }
                          title={isEn ? "Remove attachment" : "Eki kaldır"}
                          className="absolute right-1 top-1 flex size-5 items-center justify-center rounded-full bg-zinc-950/85 text-zinc-300 hover:bg-rose-600 hover:text-white transition-colors cursor-pointer"
                        >
                          <X className="size-3" />
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>

          <DialogFooter className="bg-[#0b0d12] border-zinc-800 gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => setEditingRecord(null)}
              className="border-zinc-700 bg-zinc-900 text-zinc-300 hover:bg-zinc-800 cursor-pointer"
            >
              {isEn ? "Cancel" : "İptal"}
            </Button>
            <Button
              type="button"
              disabled={isSavingEdit || !editAsset.trim() || !editNote.trim()}
              onClick={handleSaveEdit}
              className="bg-emerald-500 hover:bg-emerald-400 text-zinc-950 font-semibold cursor-pointer"
            >
              {isSavingEdit ? (
                <>
                  <Loader2 className="size-4 mr-1.5 animate-spin" />
                  {isEn ? "Saving..." : "Kaydediliyor..."}
                </>
              ) : isEn ? (
                "Save Changes"
              ) : (
                "Değişiklikleri Kaydet"
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* + New Record Modal with React Hook Form + Zod */}
      <Dialog open={isNewModalOpen} onOpenChange={setIsNewModalOpen}>
        <DialogContent className="sm:max-w-lg bg-[#0e1117] border border-zinc-800 text-zinc-100">
          <DialogHeader>
            <DialogTitle className="text-white">
              {isEn
                ? "+ New Fundamental / On-Chain Record"
                : "+ Yeni Temel / On-Chain Kaydı"}
            </DialogTitle>
            <DialogDescription className="text-zinc-400">
              {isEn
                ? "Log a new on-chain metric, token unlock, or macro catalyst."
                : "Yeni bir on-chain metriği, kilit açılımı veya temel katalizör kaydedin."}
            </DialogDescription>
          </DialogHeader>

          <FundamentalForm
            imagesOnly={imagesOnly}
            onSubmitSuccess={handleCreateRecord}
            onCancel={() => setIsNewModalOpen(false)}
          />
        </DialogContent>
      </Dialog>
    </div>
  );
}
