"use client";

import * as React from "react";
import { createPortal } from "react-dom";
import { type TechAnalysisFormValues } from "@/lib/validations";
import {
  formatLocalDate,
  filesToDataUrls,
  parseAttachmentUrl,
  type ParsedAttachment,
  type AttachmentType,
} from "@/lib/utils";
import { TechAnalysisForm } from "@/components/forms/TechAnalysisForm";
import { JournalSummary } from "@/components/JournalSummary";
import { usePhoneLayout } from "@/lib/use-phone-layout";
import { cardProps } from "@/lib/phone-card";
import { useLanguage } from "@/lib/i18n";
import limits from "../../../scripts/gate/limits.json";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import {
  Table,
  TableHeader,
  TableBody,
  TableHead,
  TableRow,
  TableCell,
} from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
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
  Tag,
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
  Filter,
  Check,
  RotateCcw,
  X,
} from "lucide-react";

export type TechnicalCategory =
  | "BTC/ETH"
  | "ALTCOINS"
  | "STOCKS"
  | "BIST"
  | "COMMODITIES";

export const TECHNICAL_CATEGORIES: TechnicalCategory[] = [
  "BTC/ETH",
  "ALTCOINS",
  "STOCKS",
  "BIST",
  "COMMODITIES",
];

export type TradeStatus = "Active" | "Pending" | "Canceled" | "Final";

export const ALL_STATUSES: TradeStatus[] = [
  "Active",
  "Pending",
  "Canceled",
  "Final",
];

function formatCategoryLabel(category: TechnicalCategory | string, isEn: boolean): string {
  if (isEn) return category;
  switch (category) {
    case "ALTCOINS":
      return "ALTCOINLER";
    case "STOCKS":
      return "ABD HİSSELERİ";
    case "COMMODITIES":
      return "EMTİALAR";
    default:
      return category;
  }
}

function formatStatusLabel(status: TradeStatus | string, isEn: boolean): string {
  if (isEn) return status;
  switch (status) {
    case "Active":
      return "Aktif";
    case "Pending":
      return "Bekleyen";
    case "Canceled":
      return "İptal";
    case "Final":
      return "Sonuçlandı";
    default:
      return status;
  }
}

const ITEMS_PER_PAGE = 10;

export interface TechAnalysisRecord {
  id: string;
  category: string;
  ticker: string;
  date: string;
  status: TradeStatus;
  note: string;
  attachments: string[];
}

function getStatusBadgeStyle(status: string) {
  switch (status) {
    case "Active":
      return "rounded-full bg-emerald-500/15 text-emerald-400 border-emerald-500/50 shadow-[0_0_12px_rgba(16,185,129,0.2)] hover:bg-emerald-500/25";
    case "Pending":
      return "rounded-full bg-amber-500/15 text-amber-400 border-amber-500/50 shadow-[0_0_12px_rgba(245,158,11,0.18)] hover:bg-amber-500/25";
    case "Canceled":
      return "rounded-full bg-rose-500/15 text-rose-400 border-rose-500/50 hover:bg-rose-500/25";
    case "Final":
    default:
      return "rounded-full bg-zinc-800/80 text-zinc-300 border-zinc-600/60 hover:bg-zinc-700/80";
  }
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

export function TechnicalAnalysisTab({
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
  const [analyses, setAnalyses] = React.useState<TechAnalysisRecord[]>([]);
  const [isLoading, setIsLoading] = React.useState(true);
  const [selectedCategory, setSelectedCategory] =
    React.useState<TechnicalCategory>("BTC/ETH");

  // Search, Ticker Filter, Status Multi-Select (Default: Active & Pending), Sort, and Pagination States
  const [searchQuery, setSearchQuery] = React.useState("");
  const [selectedTickerFilter, setSelectedTickerFilter] =
    React.useState<string>("ALL");
  const [selectedStatuses, setSelectedStatuses] = React.useState<string[]>([
    "Active",
    "Pending",
  ]);
  const [isStatusFilterOpen, setIsStatusFilterOpen] = React.useState(false);
  const [statusPopoverPos, setStatusPopoverPos] = React.useState<{
    top: number;
    left: number;
  } | null>(null);
  const statusFilterTriggerRef = React.useRef<HTMLButtonElement | null>(null);
  const statusFilterPopoverRef = React.useRef<HTMLDivElement | null>(null);
  const [sortOrder, setSortOrder] = React.useState<"asc" | "desc">("desc");
  const [currentPage, setCurrentPage] = React.useState(1);

  // Unified Split-View Inspection Modal state
  const [inspectRecord, setInspectRecord] =
    React.useState<TechAnalysisRecord | null>(null);
  const [inspectAttachmentIdx, setInspectAttachmentIdx] = React.useState(0);

  // Edit Setup Modal state
  const [editingRecord, setEditingRecord] =
    React.useState<TechAnalysisRecord | null>(null);
  const [editTicker, setEditTicker] = React.useState("");
  const [editCategory, setEditCategory] =
    React.useState<TechnicalCategory>("BTC/ETH");
  const [editDate, setEditDate] = React.useState("");
  const [editStatus, setEditStatus] = React.useState<TradeStatus>("Active");
  const [editNote, setEditNote] = React.useState("");
  const [editAttachments, setEditAttachments] = React.useState<string[]>([]);
  const [isSavingEdit, setIsSavingEdit] = React.useState(false);

  const [isNewModalOpen, setIsNewModalOpen] = React.useState(false);

  const fetchAnalyses = React.useCallback(async () => {
    setIsLoading(true);
    for (let attempt = 1; attempt <= 4; attempt++) {
      try {
        const res = await fetch("/api/tech-analysis", { cache: "no-store" });
        if (res.ok) {
          const data: TechAnalysisRecord[] = await res.json();
          setAnalyses(data);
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
    fetchAnalyses();
  }, [fetchAnalyses]);

  // Reset ticker filter when category changes
  React.useEffect(() => {
    setSelectedTickerFilter("ALL");
  }, [selectedCategory]);

  // Reset to page 1 when category, search query, ticker filter, status filter, or sort changes
  React.useEffect(() => {
    setCurrentPage(1);
  }, [
    selectedCategory,
    searchQuery,
    selectedTickerFilter,
    selectedStatuses,
    sortOrder,
  ]);

  // Dynamic KPI Metrics (computed from all analyses)
  const kpiMetrics = React.useMemo(() => {
    const activeCount = analyses.filter((a) => a.status === "Active").length;
    const pendingCount = analyses.filter((a) => a.status === "Pending").length;
    const uniqueTickers = new Set(
      analyses.map((a) => a.ticker.trim().toUpperCase())
    ).size;
    const totalAttachments = analyses.reduce(
      (sum, a) => sum + (Array.isArray(a.attachments) ? a.attachments.length : 0),
      0
    );

    return {
      activeCount,
      pendingCount,
      uniqueTickers,
      totalAttachments,
    };
  }, [analyses]);

  // Category Counts (respecting current status filter and global search query)
  const categoryCounts = React.useMemo(() => {
    const counts: Record<TechnicalCategory, number> = {
      "BTC/ETH": 0,
      ALTCOINS: 0,
      STOCKS: 0,
      BIST: 0,
      COMMODITIES: 0,
    };
    const query = searchQuery.trim().toLowerCase();

    for (const item of analyses) {
      if (
        query &&
        !item.ticker.toLowerCase().includes(query) &&
        !item.note.toLowerCase().includes(query)
      ) {
        continue;
      }
      if (
        selectedStatuses.length > 0 &&
        !selectedStatuses.includes(item.status)
      ) {
        continue;
      }
      const cat = (item.category || "ALTCOINS") as TechnicalCategory;
      if (counts[cat] !== undefined) {
        counts[cat] += 1;
      }
    }
    return counts;
  }, [analyses, searchQuery, selectedStatuses]);

  // Unique tickers inside current category for the Ticker Header Filter dropdown
  const availableTickersInCategory = React.useMemo(() => {
    const counts = new Map<string, number>();
    for (const item of analyses) {
      const itemCategory = item.category || "ALTCOINS";
      if (itemCategory !== selectedCategory) continue;
      if (
        selectedStatuses.length > 0 &&
        !selectedStatuses.includes(item.status)
      ) {
        continue;
      }
      const t = item.ticker.trim().toUpperCase();
      if (!t) continue;
      counts.set(t, (counts.get(t) ?? 0) + 1);
    }
    return Array.from(counts.entries())
      .map(([ticker, count]) => ({ ticker, count }))
      .sort((a, b) => b.count - a.count || a.ticker.localeCompare(b.ticker));
  }, [analyses, selectedCategory, selectedStatuses]);

  // Data Pipeline: Main Data -> Filter (Category + Ticker Header Filter + Global Search [Ticker + Note] + Status Multi-Select) -> Sort (Date) -> Paginate (Slice)
  const filteredAndSortedItems = React.useMemo(() => {
    const query = searchQuery.trim().toLowerCase();

    return analyses
      .filter((item) => {
        const itemCategory = item.category || "ALTCOINS";
        if (itemCategory !== selectedCategory) return false;

        if (
          selectedTickerFilter !== "ALL" &&
          item.ticker.trim().toUpperCase() !== selectedTickerFilter
        ) {
          return false;
        }

        if (
          query &&
          !item.ticker.toLowerCase().includes(query) &&
          !item.note.toLowerCase().includes(query)
        ) {
          return false;
        }

        if (
          selectedStatuses.length > 0 &&
          !selectedStatuses.includes(item.status)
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
  }, [
    analyses,
    selectedCategory,
    selectedTickerFilter,
    searchQuery,
    selectedStatuses,
    sortOrder,
  ]);

  const totalPages = Math.max(
    1,
    Math.ceil(filteredAndSortedItems.length / ITEMS_PER_PAGE)
  );

  const paginatedItems = React.useMemo(() => {
    const startIndex = (currentPage - 1) * ITEMS_PER_PAGE;
    return filteredAndSortedItems.slice(
      startIndex,
      startIndex + ITEMS_PER_PAGE
    );
  }, [filteredAndSortedItems, currentPage]);

  const handleToggleDateSort = () => {
    setSortOrder((prev) => (prev === "desc" ? "asc" : "desc"));
  };

  const handleKpiFilterToggle = (targetStatus: "Active" | "Pending") => {
    setSelectedStatuses((prev) => {
      const isOnlyTarget = prev.length === 1 && prev[0] === targetStatus;
      return isOnlyTarget ? ["Active", "Pending"] : [targetStatus];
    });
  };

  const openInspectModal = (record: TechAnalysisRecord, attachmentIndex = 0) => {
    setInspectRecord(record);
    setInspectAttachmentIdx(attachmentIndex);
  };

  const openEditModal = (record: TechAnalysisRecord) => {
    setEditingRecord(record);
    setEditTicker(record.ticker);
    setEditCategory(
      (TECHNICAL_CATEGORIES.includes(record.category as TechnicalCategory)
        ? record.category
        : "ALTCOINS") as TechnicalCategory
    );
    setEditDate(toDateInputString(record.date));
    setEditStatus(record.status);
    setEditNote(record.note);
    setEditAttachments([...(record.attachments ?? [])]);
  };

  // Support Ctrl+V image pasting inside Edit Setup Modal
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
    if (!editingRecord || !editTicker.trim() || !editNote.trim()) return;
    setIsSavingEdit(true);
    try {
      const res = await fetch(`/api/tech-analysis/${editingRecord.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ticker: editTicker.trim().toUpperCase().replace(/\/USDT$/i, ""),
          category: editCategory,
          date: editDate,
          status: editStatus,
          note: editNote,
          attachments: editAttachments,
        }),
      });
      if (!res.ok) throw new Error((await res.json().catch(() => null))?.error ?? "Failed to update setup");
      const updated: TechAnalysisRecord = await res.json();
      setAnalyses((prev) =>
        prev.map((item) => (item.id === updated.id ? updated : item))
      );
      setInspectRecord((prev) =>
        prev && prev.id === updated.id ? updated : prev
      );
      setEditingRecord(null);
    } catch (error) {
      console.error("Failed to save edited setup:", error);
      onSaveError?.((error as Error).message);
    } finally {
      setIsSavingEdit(false);
    }
  };

  const handleCreateAnalysis = async (values: TechAnalysisFormValues) => {
    try {
      const encodedAttachments = await filesToDataUrls(values.attachments);
      const res = await fetch("/api/tech-analysis", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ticker: values.ticker.toUpperCase().replace(/\/USDT$/i, ""),
          category: selectedCategory,
          date: values.date,
          status: values.status,
          note: values.note,
          attachments: encodedAttachments,
        }),
      });

      if (!res.ok) throw new Error((await res.json().catch(() => null))?.error ?? "Failed to create record");
      const created: TechAnalysisRecord = await res.json();
      setAnalyses((prev) => [created, ...prev]);
      setIsNewModalOpen(false);
    } catch (error) {
      console.error("Failed to create technical analysis:", error);
      onSaveError?.((error as Error).message);
      // US-178: üyede form içeriği korunur
      if (imagesOnly) return false;
    }
  };

  const handleDeleteAnalysis = async (id: string) => {
    try {
      const res = await fetch(`/api/tech-analysis/${id}`, {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
      });
      if (!res.ok) throw new Error((await res.json().catch(() => null))?.error ?? "Failed to delete record");
      setAnalyses((prev) => prev.filter((item) => item.id !== id));
      setInspectRecord((prev) => (prev && prev.id === id ? null : prev));
    } catch (error) {
      console.error("Failed to delete technical analysis:", error);
      if (imagesOnly) onSaveError?.((error as Error).message);
    }
  };

  const handleUpdateStatus = async (
    id: string,
    newStatus: TechAnalysisRecord["status"]
  ) => {
    const previousAnalyses = analyses;
    setAnalyses((prev) =>
      prev.map((item) =>
        item.id === id ? { ...item, status: newStatus } : item
      )
    );
    setInspectRecord((prev) =>
      prev && prev.id === id ? { ...prev, status: newStatus } : prev
    );

    try {
      const res = await fetch(`/api/tech-analysis/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: newStatus }),
      });
      if (!res.ok) throw new Error((await res.json().catch(() => null))?.error ?? "Failed to update status");
    } catch (error) {
      if (imagesOnly) onSaveError?.((error as Error).message);
      console.error("Failed to update status:", error);
      setAnalyses(previousAnalyses);
    }
  };

  const isAllSelected =
    selectedStatuses.length === 0 ||
    selectedStatuses.length === ALL_STATUSES.length;
  const isDefaultStatuses =
    selectedStatuses.length === 2 &&
    selectedStatuses.includes("Active") &&
    selectedStatuses.includes("Pending");
  const isOnlyActiveFiltered =
    selectedStatuses.length === 1 && selectedStatuses[0] === "Active";
  const isOnlyPendingFiltered =
    selectedStatuses.length === 1 && selectedStatuses[0] === "Pending";

  const handleToggleStatusPopover = (triggerEl: HTMLButtonElement) => {
    statusFilterTriggerRef.current = triggerEl;
    setIsStatusFilterOpen((prev) => {
      const next = !prev;
      if (next) {
        const rect = triggerEl.getBoundingClientRect();
        const popoverWidth = 236;
        const left = Math.min(
          Math.max(12, rect.left),
          Math.max(12, window.innerWidth - popoverWidth - 12)
        );
        setStatusPopoverPos({
          top: rect.bottom + 6,
          left,
        });
      }
      return next;
    });
  };

  const handleToggleStatusOption = (status: TradeStatus) => {
    setSelectedStatuses((prev) => {
      if (prev.length === 0) {
        return ALL_STATUSES.filter((s) => s !== status);
      }
      if (prev.includes(status)) {
        return prev.filter((s) => s !== status);
      }
      return [...prev, status];
    });
  };

  const handleToggleAllStatuses = () => {
    setSelectedStatuses(
      isAllSelected ? ["Active", "Pending"] : [...ALL_STATUSES]
    );
  };

  const handleResetDefaultStatuses = () => {
    setSelectedStatuses(["Active", "Pending"]);
  };

  React.useEffect(() => {
    if (!isStatusFilterOpen) return;

    const handleMouseDown = (e: MouseEvent) => {
      const target = e.target as Node;
      if (
        statusFilterPopoverRef.current?.contains(target) ||
        statusFilterTriggerRef.current?.contains(target)
      ) {
        return;
      }
      setIsStatusFilterOpen(false);
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setIsStatusFilterOpen(false);
      }
    };

    const handleViewportChange = () => {
      setIsStatusFilterOpen(false);
    };

    document.addEventListener("mousedown", handleMouseDown);
    document.addEventListener("keydown", handleKeyDown);
    window.addEventListener("resize", handleViewportChange);
    window.addEventListener("scroll", handleViewportChange, true);
    return () => {
      document.removeEventListener("mousedown", handleMouseDown);
      document.removeEventListener("keydown", handleKeyDown);
      window.removeEventListener("resize", handleViewportChange);
      window.removeEventListener("scroll", handleViewportChange, true);
    };
  }, [isStatusFilterOpen]);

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
    return filteredAndSortedItems.findIndex((i) => i.id === inspectRecord.id);
  }, [inspectRecord, filteredAndSortedItems]);

  const prevInspectRecord =
    currentInspectRecordIdx > 0
      ? filteredAndSortedItems[currentInspectRecordIdx - 1]
      : null;

  const nextInspectRecord =
    currentInspectRecordIdx !== -1 &&
    currentInspectRecordIdx < filteredAndSortedItems.length - 1
      ? filteredAndSortedItems[currentInspectRecordIdx + 1]
      : null;

  const handleNavigateInspectRecord = React.useCallback(
    (target: TechAnalysisRecord | null) => {
      if (!target) return;
      setInspectRecord(target);
      setInspectAttachmentIdx(0);
      const targetIdx = filteredAndSortedItems.findIndex(
        (i) => i.id === target.id
      );
      if (targetIdx !== -1) {
        const targetPage = Math.floor(targetIdx / ITEMS_PER_PAGE) + 1;
        setCurrentPage(targetPage);
      }
    },
    [filteredAndSortedItems]
  );

  // Allow Left/Right arrow keys to navigate between analyses when inspection modal is open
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
      {/* Concept 2: 4 KPI Summary Cards Row (Active & Pending are interactive quick-filters) */}
      {phone ? (
        <div data-vsf="kpis" className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {/* Card 1: Active Setups (Clickable Filter — Neutral Surface) */}
          <button
            type="button"
            onClick={() => handleKpiFilterToggle("Active")}
            aria-pressed={isOnlyActiveFiltered}
            title={
              isEn
                ? "Click to filter only Active setups (click again to reset)"
                : "Yalnızca Aktif kurulumları filtrelemek için tıklayın (sıfırlamak için tekrar tıklayın)"
            }
            className="group relative text-left overflow-hidden rounded-2xl border border-[#1E293B] bg-gradient-to-br from-[#0D1424] via-[#090E1A] to-[#060911] p-5 shadow-lg transition-all cursor-pointer hover:border-slate-600/80"
          >
            <div className="flex items-end justify-between">
              <div>
                <div className="flex items-center gap-2">
                  <p className="text-xs font-medium tracking-wide text-slate-300">
                    <span data-vsf="long">{isEn ? "Active Setups" : "Aktif Kurulumlar"}</span>
                    <span data-vsf="short">{isEn ? "Active" : "Aktif"}</span>
                  </p>
                  {isOnlyActiveFiltered && (
                    <span data-vsf="long" className="rounded-full bg-emerald-500/20 border border-emerald-500/40 px-2 py-0.2 text-[10px] font-mono font-semibold text-emerald-300">
                      {isEn ? "FILTERED" : "FİLTRELİ"}
                    </span>
                  )}
                </div>
                <p className="mt-2 font-mono text-3xl font-bold tracking-tight text-white">
                  {kpiMetrics.activeCount}
                </p>
              </div>
              {/* Emerald Sparkline SVG */}
              <svg
                viewBox="0 0 120 42"
                className="h-11 w-28 overflow-visible"
                fill="none"
              >
                <defs>
                  <linearGradient
                    id="emeraldGlow"
                    x1="0"
                    y1="0"
                    x2="0"
                    y2="1"
                  >
                    <stop offset="0%" stopColor="#10b981" stopOpacity="0.35" />
                    <stop offset="100%" stopColor="#10b981" stopOpacity="0.0" />
                  </linearGradient>
                </defs>
                <path
                  d="M2 36 L16 30 L28 34 L42 20 L54 26 L68 14 L80 22 L94 10 L106 18 L118 6 L118 40 L2 40 Z"
                  fill="url(#emeraldGlow)"
                />
                <path
                  d="M2 36 L16 30 L28 34 L42 20 L54 26 L68 14 L80 22 L94 10 L106 18 L118 6"
                  stroke="#34d399"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
            </div>
          </button>

          {/* Card 2: Pending Orders (Clickable Filter — Neutral Surface) */}
          <button
            type="button"
            onClick={() => handleKpiFilterToggle("Pending")}
            aria-pressed={isOnlyPendingFiltered}
            data-kpi="pending"
            title={
              isEn
                ? "Click to filter only Pending orders (click again to reset)"
                : "Yalnızca Bekleyen emirleri filtrelemek için tıklayın (sıfırlamak için tekrar tıklayın)"
            }
            className="group relative text-left overflow-hidden rounded-2xl border border-[#1E293B] bg-gradient-to-br from-[#0D1424] via-[#090E1A] to-[#060911] p-5 shadow-lg transition-all cursor-pointer hover:border-slate-600/80"
          >
            <div className="flex items-end justify-between">
              <div>
                <div className="flex items-center gap-2">
                  <p className="text-xs font-medium tracking-wide text-slate-300">
                    <span data-vsf="long">{isEn ? "Pending Orders" : "Bekleyen Emirler"}</span>
                    <span data-vsf="short">{isEn ? "Pending" : "Bekleyen"}</span>
                  </p>
                  {isOnlyPendingFiltered && (
                    <span data-vsf="long" className="rounded-full bg-amber-500/20 border border-amber-500/40 px-2 py-0.2 text-[10px] font-mono font-semibold text-amber-300">
                      {isEn ? "FILTERED" : "FİLTRELİ"}
                    </span>
                  )}
                </div>
                <p className="mt-2 font-mono text-3xl font-bold tracking-tight text-amber-400">
                  {kpiMetrics.pendingCount}
                </p>
              </div>
              {/* Amber Sparkline SVG */}
              <svg
                viewBox="0 0 120 42"
                className="h-11 w-28 overflow-visible"
                fill="none"
              >
                <defs>
                  <linearGradient id="amberGlow" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#f59e0b" stopOpacity="0.3" />
                    <stop offset="100%" stopColor="#f59e0b" stopOpacity="0.0" />
                  </linearGradient>
                </defs>
                <path
                  d="M2 34 L20 28 L36 31 L52 18 L70 23 L88 14 L104 17 L118 9 L118 40 L2 40 Z"
                  fill="url(#amberGlow)"
                />
                <path
                  d="M2 34 L20 28 L36 31 L52 18 L70 23 L88 14 L104 17 L118 9"
                  stroke="#fbbf24"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
            </div>
          </button>

          {/* Card 3: Tracked Tickers */}
          <div className="relative overflow-hidden rounded-2xl border border-[#1E293B] bg-gradient-to-br from-[#0D1424] via-[#090E1A] to-[#060911] p-5 shadow-lg">
            <p className="text-xs font-medium tracking-wide text-slate-300">
              <span data-vsf="long">{isEn ? "Tracked Tickers" : "Takip Edilen Pariteler"}</span>
              <span data-vsf="short">{isEn ? "Tickers" : "Parite"}</span>
            </p>
            <p className="mt-2 font-mono text-3xl font-bold tracking-tight text-white">
              {kpiMetrics.uniqueTickers}
            </p>
          </div>

          {/* Card 4: Chart Attachments */}
          <div className="relative overflow-hidden rounded-2xl border border-[#1E293B] bg-gradient-to-br from-[#0D1424] via-[#090E1A] to-[#060911] p-5 shadow-lg">
            <p className="text-xs font-medium tracking-wide text-slate-300">
              <span data-vsf="long">{isEn ? "Chart Attachments" : "Grafik Ekleri"}</span>
              <span data-vsf="short">{isEn ? "Charts" : "Grafik"}</span>
            </p>
            <p className="mt-2 font-mono text-3xl font-bold tracking-tight text-emerald-400">
              {kpiMetrics.totalAttachments}
            </p>
          </div>
        </div>
      ) : (
        <JournalSummary
          items={[
            {
              label: isEn ? "Active" : "Aktif",
              value: kpiMetrics.activeCount,
              filter: {
                pressed: isOnlyActiveFiltered,
                toggle: () => handleKpiFilterToggle("Active"),
                title: isEn
                  ? "Click to filter only Active setups (click again to reset)"
                  : "Yalnızca Aktif kurulumları filtrelemek için tıklayın (sıfırlamak için tekrar tıklayın)",
                tone: "emerald",
              },
            },
            {
              label: isEn ? "Pending" : "Bekleyen",
              value: kpiMetrics.pendingCount,
              filter: {
                pressed: isOnlyPendingFiltered,
                toggle: () => handleKpiFilterToggle("Pending"),
                title: isEn
                  ? "Click to filter only Pending orders (click again to reset)"
                  : "Yalnızca Bekleyen emirleri filtrelemek için tıklayın (sıfırlamak için tekrar tıklayın)",
                tone: "amber",
              },
            },
            { label: isEn ? "Tickers" : "Parite", value: kpiMetrics.uniqueTickers },
            { label: isEn ? "Charts" : "Grafik", value: kpiMetrics.totalAttachments },
          ]}
        />
      )}

      <Tabs
        value={selectedCategory}
        onValueChange={(val) => setSelectedCategory(val as TechnicalCategory)}
        className="w-full"
      >
        {/* Orbital Telemetry Control Bar: Category Pills + Search Input + Status Filter Pills + New Setup CTA */}
        <div className="flex flex-col gap-3 xl:flex-row xl:items-center xl:justify-between">
          {/* Category Segmented Pill Selector with Live Counters */}
          <TabsList className="h-auto w-full sm:w-fit flex flex-wrap justify-start gap-1 rounded-full border border-[#1E293B] bg-[#0B101E] p-1.5">
            {TECHNICAL_CATEGORIES.map((category) => {
              const count = categoryCounts[category] ?? 0;
              return (
                <TabsTrigger
                  key={category}
                  value={category}
                  className="rounded-full px-3.5 py-1.5 text-xs font-semibold tracking-wider text-slate-400 border border-transparent data-active:border-emerald-500/50 data-active:bg-[#131C31] data-active:text-white data-active:shadow-[0_0_16px_rgba(34,211,238,0.15)] hover:text-slate-200 transition-all cursor-pointer inline-flex items-center gap-1.5"
                >
                  <span>{formatCategoryLabel(category, isEn)}</span>
                  <span className="rounded-full bg-[#182238] px-1.5 py-0.2 font-mono text-[10px] font-medium text-slate-300">
                    {count}
                  </span>
                </TabsTrigger>
              );
            })}
          </TabsList>

          {/* Right side controls: Search Input + Status Multi-Select + New Setup Button */}
          <div data-vsf="journal-search-row" className="flex flex-wrap items-center gap-3">
            {/* Ticker & Notes Global Search Input */}
            <div className="relative flex-1 sm:w-72 xl:w-80">
              <Search className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-slate-500" />
              <Input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={
                  phone
                    ? isEn
                      ? "Search ticker or notes"
                      : "Ticker veya not ara"
                    : isEn
                    ? "Search ticker or notes (e.g., ARB, FVG, support)..."
                    : "Ticker veya not ara (örn. ARB, FVG, destek)..."
                }
                className="h-10 rounded-full pl-10 bg-[#0B101E] border-[#1E293B] text-xs sm:text-sm text-slate-100 placeholder:text-slate-500 focus-visible:border-emerald-500/60"
              />
            </div>

            {imagesOnly && !unlimited && (
              <span data-vsf="long" data-testid="journal-usage" className="font-mono text-[11px] text-slate-400">
                {analyses.length} / {limits.journalRecordsPerTab}
              </span>
            )}

            <Button
              onClick={() => setIsNewModalOpen(true)}
              data-vsf="journal-add"
              aria-label={isEn ? "New Setup" : "Yeni Kurulum"}
              className="h-10 rounded-full bg-emerald-500 hover:bg-emerald-400 text-zinc-950 font-semibold px-4 shadow-[0_0_20px_rgba(16,185,129,0.25)] cursor-pointer"
            >
              <Plus className="size-4 mr-1 stroke-[2.5]" />
              <span data-vsf="long">{isEn ? "New Setup" : "Yeni Kurulum"}</span>
            </Button>
          </div>
        </div>

        {TECHNICAL_CATEGORIES.map((category) => (
          <TabsContent key={category} value={category} className="mt-4">
            <div data-vsf="journal-table" className="rounded-2xl border border-[#1E293B] bg-[#070B14]/95 backdrop-blur-md overflow-hidden shadow-[0_20px_50px_rgba(0,0,0,0.6)]">
              <Table>
                <TableHeader>
                  <TableRow className="border-b border-[#1E293B] bg-[#0B101E] hover:bg-[#0B101E]">
                    <TableHead className="w-[155px] py-3 pl-5 pr-3 text-xs font-medium tracking-wide text-slate-400">
                      <div className="flex items-center gap-1.5">
                        <Filter
                          className={`size-3.5 shrink-0 ${
                            selectedTickerFilter !== "ALL"
                              ? "text-emerald-400"
                              : "text-slate-500"
                          }`}
                        />
                        <span data-vsf="selwrap">
                        <span data-vsf="short" aria-hidden="true">
                          {selectedTickerFilter === "ALL" ? (isEn ? "Ticker" : "Parite") : selectedTickerFilter} ▾
                        </span>
                        <select
                          aria-label={isEn ? "Filter by Ticker" : "Pariteye Göre Filtrele"}
                          value={selectedTickerFilter}
                          onChange={(e) =>
                            setSelectedTickerFilter(e.target.value)
                          }
                          title={isEn ? "Filter by Ticker" : "Pariteye Göre Filtrele"}
                          className={`w-full rounded-md border px-2 py-1 text-xs font-mono font-semibold outline-none cursor-pointer transition-colors ${
                            selectedTickerFilter !== "ALL"
                              ? "border-emerald-500/50 bg-emerald-500/15 text-emerald-300"
                              : "border-[#1E293B] bg-[#070B14] text-slate-200 hover:border-slate-700"
                          }`}
                        >
                          <option
                            value="ALL"
                            className="bg-[#0e1117] text-zinc-200 font-sans font-medium"
                          >
                            {isEn ? "Ticker (All)" : "Parite (Tümü)"}
                          </option>
                          {availableTickersInCategory.map(({ ticker, count }) => (
                            <option
                              key={ticker}
                              value={ticker}
                              className="bg-[#0e1117] text-zinc-100 font-mono"
                            >
                              {ticker} ({count})
                            </option>
                          ))}
                        </select>
                        </span>
                        {selectedTickerFilter !== "ALL" && (
                          <button
                            type="button"
                            onClick={() => setSelectedTickerFilter("ALL")}
                            title={isEn ? "Clear ticker filter" : "Parite filtresini temizle"}
                            className="inline-flex size-5 shrink-0 items-center justify-center rounded text-emerald-400 hover:bg-emerald-500/20 cursor-pointer"
                          >
                            <X className="size-3" />
                          </button>
                        )}
                      </div>
                    </TableHead>
                    <TableHead className="w-[140px] py-3.5 px-4 text-xs font-medium tracking-wide text-slate-400">
                      <button
                        type="button"
                        onClick={handleToggleDateSort}
                        className="inline-flex items-center gap-1.5 text-xs font-medium tracking-wide text-slate-300 hover:text-emerald-400 transition-colors cursor-pointer"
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
                    <TableHead className="w-[165px] py-3.5 px-4 text-xs font-medium tracking-wide text-slate-400">
                      <button
                        type="button"
                        onClick={(e) => handleToggleStatusPopover(e.currentTarget)}
                        aria-haspopup="dialog"
                        aria-expanded={isStatusFilterOpen}
                        title={
                          isEn
                            ? "Filter by Status (multi-select)"
                            : "Duruma göre filtrele (çoklu seçim)"
                        }
                        className="inline-flex items-center gap-1.5 text-xs font-medium tracking-wide text-slate-400 hover:text-white transition-colors cursor-pointer"
                      >
                        <Filter className="size-3.5 text-emerald-400" />
                        <span>
                          {isAllSelected
                            ? isEn
                              ? "Status (All)"
                              : "Durum (Tümü)"
                            : isEn
                            ? `Status (${selectedStatuses.length})`
                            : `Durum (${selectedStatuses.length})`}
                        </span>
                      </button>
                      {isStatusFilterOpen &&
                        statusPopoverPos &&
                        typeof document !== "undefined" &&
                        createPortal(
                          <div
                            ref={statusFilterPopoverRef}
                            role="dialog"
                            aria-label={
                              isEn ? "Filter by Status" : "Durum Filtresi"
                            }
                            style={{
                              position: "fixed",
                              top: `${statusPopoverPos.top}px`,
                              left: `${statusPopoverPos.left}px`,
                            }}
                            className="sf-status-filter-popover z-50 w-[236px] rounded-xl border border-[#1E293B] bg-[#0B101E] p-2 shadow-2xl"
                          >
                            <button
                              type="button"
                              onClick={handleToggleAllStatuses}
                              className="flex w-full items-center justify-between rounded-md px-2.5 py-2 text-xs font-medium text-slate-200 hover:bg-slate-800/70 transition-colors cursor-pointer"
                            >
                              <span className="inline-flex items-center gap-2">
                                <span
                                  className={`inline-flex size-4 items-center justify-center rounded border ${
                                    isAllSelected
                                      ? "border-emerald-500 bg-emerald-500 text-zinc-950"
                                      : "border-slate-500/70 bg-transparent"
                                  }`}
                                >
                                  {isAllSelected && (
                                    <Check className="size-3 stroke-[3]" />
                                  )}
                                </span>
                                <span>{isEn ? "All" : "Tümü"}</span>
                              </span>
                              <span className="font-mono text-[10px] text-slate-400">
                                {ALL_STATUSES.length}
                              </span>
                            </button>

                            <div className="my-1.5 h-px bg-slate-800/80" />

                            <div className="flex flex-col gap-0.5">
                              {ALL_STATUSES.map((status) => {
                                const isChecked =
                                  selectedStatuses.length === 0 ||
                                  selectedStatuses.includes(status);
                                const dotClass =
                                  status === "Active"
                                    ? "bg-emerald-400"
                                    : status === "Pending"
                                    ? "bg-amber-400"
                                    : status === "Canceled"
                                    ? "bg-rose-400"
                                    : "bg-slate-400";
                                return (
                                  <button
                                    key={status}
                                    type="button"
                                    onClick={() =>
                                      handleToggleStatusOption(status)
                                    }
                                    className="flex w-full items-center justify-between rounded-md px-2.5 py-1.5 text-xs font-medium text-slate-200 hover:bg-slate-800/70 transition-colors cursor-pointer"
                                  >
                                    <span className="inline-flex items-center gap-2">
                                      <span
                                        className={`inline-flex size-4 items-center justify-center rounded border ${
                                          isChecked
                                            ? "border-emerald-500 bg-emerald-500 text-zinc-950"
                                            : "border-slate-500/70 bg-transparent"
                                        }`}
                                      >
                                        {isChecked && (
                                          <Check className="size-3 stroke-[3]" />
                                        )}
                                      </span>
                                      <span
                                        className={`size-2 rounded-full ${dotClass}`}
                                      />
                                      <span>
                                        {formatStatusLabel(status, isEn)}
                                      </span>
                                    </span>
                                  </button>
                                );
                              })}
                            </div>

                            <div className="my-1.5 h-px bg-slate-800/80" />

                            <button
                              type="button"
                              onClick={handleResetDefaultStatuses}
                              disabled={isDefaultStatuses}
                              className="flex w-full items-center justify-center gap-1.5 rounded-md px-2.5 py-1.5 text-[11px] font-medium text-emerald-400 hover:bg-emerald-500/10 disabled:opacity-45 disabled:cursor-default transition-colors cursor-pointer"
                            >
                              <RotateCcw className="size-3" />
                              <span>
                                {isEn
                                  ? "Default (Active & Pending)"
                                  : "Varsayılan (Aktif & Bekleyen)"}
                              </span>
                            </button>
                          </div>,
                          document.body
                        )}
                    </TableHead>
                    <TableHead className="min-w-[260px] py-3.5 px-4 text-xs font-medium tracking-wide text-slate-400">
                      {isEn ? "Notes" : "Analiz Notları"}
                    </TableHead>
                    <TableHead className="w-[150px] py-3.5 px-4 text-xs font-medium tracking-wide text-slate-400">
                      {isEn ? "Chart" : "Grafik"}
                    </TableHead>
                    <TableHead className="w-[130px] py-3.5 pr-5 text-right text-xs font-medium tracking-wide text-slate-400">
                      <span data-vsf="long">{isEn ? "Actions" : "İşlemler"}</span>
                      {imagesOnly && !unlimited && (
                        <span data-vsf="short" data-testid="journal-usage-phone">
                          {analyses.length} / {limits.journalRecordsPerTab}
                        </span>
                      )}
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {isLoading ? (
                    <TableRow>
                      <TableCell
                        colSpan={6}
                        className="h-32 text-center text-zinc-400"
                      >
                        <div className="inline-flex items-center gap-2">
                          <Loader2 className="size-4 animate-spin text-emerald-400" />
                          <span>
                            {isEn
                              ? "Loading technical analyses..."
                              : "Teknik analizler yükleniyor..."}
                          </span>
                        </div>
                      </TableCell>
                    </TableRow>
                  ) : paginatedItems.length === 0 ? (
                    <TableRow>
                      <TableCell
                        colSpan={6}
                        className="h-32 text-center text-zinc-500"
                      >
                        {isEn
                          ? `No matching technical analysis records in ${category}.`
                          : `${formatCategoryLabel(
                              category,
                              isEn
                            )} kategorisinde eşleşen teknik analiz kaydı bulunamadı.`}
                      </TableCell>
                    </TableRow>
                  ) : (
                    paginatedItems.map((item) => {
                      const parsedAttachments = (item.attachments ?? []).map(
                        (url, idx) => parseAttachmentUrl(url, idx)
                      );
                      const relDate = formatRelativeDate(item.date, isEn);
                      return (
                        <TableRow
                          key={item.id}
                          {...cardProps(phone, () => openInspectModal(item, 0))}
                          className="border-b border-[#1E293B]/60 hover:bg-[#0D121C]/60 transition-colors"
                        >
                          {/* Ticker Monospace Chip */}
                          <TableCell className="py-3.5 pl-5">
                            <button
                              type="button"
                              onClick={() => openInspectModal(item, 0)}
                              title="Inspect setup & charts"
                              className="inline-flex items-center justify-center rounded-xl border border-[#28354E] bg-[#11192C]/90 px-3.5 py-1.5 font-mono text-xs sm:text-sm font-bold tracking-wider text-white hover:border-emerald-400/70 hover:text-emerald-300 shadow-inner transition-all cursor-pointer"
                            >
                              {item.ticker}
                            </button>
                          </TableCell>

                          {/* Date + Relative Time */}
                          <TableCell className="py-3.5 px-4">
                            <div className="flex flex-col">
                              <span className="text-slate-100 text-xs sm:text-sm font-mono font-medium">
                                {formatLocalDate(item.date)}
                              </span>
                              {relDate && (
                                <span className="text-[11px] text-slate-400 font-medium">
                                  {relDate}
                                </span>
                              )}
                            </div>
                          </TableCell>

                          {/* Glowing Interactive Uppercase Status Pill Select */}
                          <TableCell className="py-3.5 px-4">
                            <div data-vsf="status-wrap" className="relative inline-flex items-center">
                              <span
                                data-vsf="short"
                                aria-hidden="true"
                                className={`rounded-full border font-mono text-[11px] font-bold uppercase ${getStatusBadgeStyle(item.status)}`}
                              >
                                {formatStatusLabel(item.status, isEn)} ▾
                              </span>
                              <select
                                aria-label={isEn ? `${item.ticker} status` : `${item.ticker} durumu`}
                                value={item.status}
                                onChange={(e) =>
                                  handleUpdateStatus(
                                    item.id,
                                    e.target.value as TechAnalysisRecord["status"]
                                  )
                                }
                                title={isEn ? "Click to change status" : "Durumu değiştirmek için tıklayın"}
                                className={`appearance-none rounded-full border font-mono text-[11px] font-bold uppercase tracking-wider pl-3 pr-6 py-0.5 cursor-pointer outline-none transition-all hover:brightness-125 ${getStatusBadgeStyle(
                                  item.status
                                )}`}
                              >
                                {ALL_STATUSES.map((st) => (
                                  <option
                                    key={st}
                                    value={st}
                                    className="bg-[#0e1117] text-zinc-100 font-mono uppercase"
                                  >
                                    {formatStatusLabel(st, isEn)}
                                  </option>
                                ))}
                              </select>
                              <svg
                                viewBox="0 0 12 12"
                                className="pointer-events-none absolute right-2 size-3 opacity-75"
                                fill="none"
                              >
                                <path
                                  d="M3 4.5L6 7.5L9 4.5"
                                  stroke="currentColor"
                                  strokeWidth="1.5"
                                  strokeLinecap="round"
                                  strokeLinejoin="round"
                                />
                              </svg>
                            </div>
                          </TableCell>

                          {/* Notes (Opens Unified Split-View Modal) */}
                          <TableCell className="py-3.5 px-4 min-w-[260px] whitespace-pre-wrap break-words">
                            <button
                              type="button"
                              onClick={() => openInspectModal(item, 0)}
                              className="group flex items-start gap-2 w-full text-left text-slate-200 hover:text-emerald-300 transition-colors cursor-pointer"
                              title="Click to inspect chart & full analysis note"
                            >
                              <span className="line-clamp-2 text-xs sm:text-sm whitespace-pre-wrap break-words">
                                {item.note}
                              </span>
                            </button>
                          </TableCell>

                          {/* Inline Chart Thumbnail / Attachments (Opens Inspection Modal) */}
                          <TableCell data-empty={parsedAttachments.length === 0 || undefined} className="py-3.5 px-4">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              {parsedAttachments.length === 0 ? (
                                <span data-vsf="long" className="text-xs text-slate-600">—</span>
                              ) : (
                                parsedAttachments.map((att, attIdx) => {
                                  const isRealImgUrl =
                                    att.type === "IMG" &&
                                    !att.url.startsWith("#");

                                  if (att.type === "IMG") {
                                    return (
                                      <button
                                        key={att.id}
                                        type="button"
                                        onClick={() =>
                                          openInspectModal(item, attIdx)
                                        }
                                        title={`${att.title} (Click to inspect alongside note)`}
                                        className="group relative inline-flex h-10 w-16 items-center justify-center overflow-hidden rounded-lg border border-[#26334D] bg-[#070B14] hover:border-emerald-400/80 transition-all cursor-pointer shadow-inner"
                                      >
                                        {isRealImgUrl ? (
                                          /* eslint-disable-next-line @next/next/no-img-element */
                                          <img
                                            src={att.url}
                                            alt={att.title}
                                            className="h-full w-full object-cover brightness-90 contrast-95 group-hover:brightness-100 group-hover:scale-110 transition-all"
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
                                        onClick={() =>
                                          openInspectModal(item, attIdx)
                                        }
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

                          {/* Metallic Square Action Buttons: Inspect (Eye) | Edit (Pencil) | Delete (Trash2) */}
                          <TableCell className="py-3.5 pr-5 text-right">
                            <div className="inline-flex items-center justify-end gap-1.5">
                              <Button
                                variant="ghost"
                                size="icon-sm"
                                onClick={() => openInspectModal(item, 0)}
                                title="Inspect setup & charts"
                                data-vsf="row-eye"
                                className="size-8 rounded-lg border border-zinc-700/80 bg-[#151821] text-zinc-300 hover:text-emerald-300 hover:border-emerald-500/50 hover:bg-zinc-800 cursor-pointer"
                              >
                                <Eye className="size-3.5" />
                              </Button>

                              <Button
                                variant="ghost"
                                size="icon-sm"
                                onClick={() => openEditModal(item)}
                                title="Edit setup"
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
                                          Are you sure? This action cannot be
                                          undone. This will permanently delete the{" "}
                                          <span className="font-mono font-semibold text-zinc-200">
                                            {item.ticker}
                                          </span>{" "}
                                          analysis record from the database.
                                        </>
                                      ) : (
                                        <>
                                          Bu işlem geri alınamaz.{" "}
                                          <span className="font-mono font-semibold text-zinc-200">
                                            {item.ticker}
                                          </span>{" "}
                                          analiz kaydı veritabanından kalıcı olarak
                                          silinecektir.
                                        </>
                                      )}
                                    </AlertDialogDescription>
                                  </AlertDialogHeader>
                                  <AlertDialogFooter className="bg-[#0b0d12] border-zinc-800">
                                    <AlertDialogCancel className="border-zinc-700 bg-zinc-900 text-zinc-300 hover:bg-zinc-800 cursor-pointer">
                                      {isEn ? "Cancel" : "İptal"}
                                    </AlertDialogCancel>
                                    <AlertDialogAction
                                      onClick={() =>
                                        handleDeleteAnalysis(item.id)
                                      }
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
            <div className="mt-4 flex flex-col sm:flex-row items-center justify-between gap-3 px-1">
              <p className="text-xs text-zinc-400">
                {isEn ? (
                  <>
                    Showing{" "}
                    <span className="font-mono font-semibold text-zinc-200">
                      {filteredAndSortedItems.length === 0
                        ? 0
                        : (currentPage - 1) * ITEMS_PER_PAGE + 1}
                    </span>{" "}
                    to{" "}
                    <span className="font-mono font-semibold text-zinc-200">
                      {Math.min(
                        currentPage * ITEMS_PER_PAGE,
                        filteredAndSortedItems.length
                      )}
                    </span>{" "}
                    of{" "}
                    <span className="font-mono font-semibold text-zinc-200">
                      {filteredAndSortedItems.length}
                    </span>{" "}
                    records
                  </>
                ) : (
                  <>
                    Toplam{" "}
                    <span className="font-mono font-semibold text-zinc-200">
                      {filteredAndSortedItems.length}
                    </span>{" "}
                    kayıttan{" "}
                    <span className="font-mono font-semibold text-zinc-200">
                      {filteredAndSortedItems.length === 0
                        ? 0
                        : (currentPage - 1) * ITEMS_PER_PAGE + 1}
                    </span>{" "}
                    -{" "}
                    <span className="font-mono font-semibold text-zinc-200">
                      {Math.min(
                        currentPage * ITEMS_PER_PAGE,
                        filteredAndSortedItems.length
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

                  {getPaginationItems(currentPage, totalPages).map(
                    (item, idx) =>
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
          </TabsContent>
        ))}
      </Tabs>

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
                  <span className="inline-flex items-center justify-center rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-2.5 py-0.5 font-mono text-sm font-bold tracking-wider text-emerald-300">
                    {inspectRecord.ticker}
                  </span>
                  <Badge
                    data-vsf="long"
                    variant="outline"
                    className={getStatusBadgeStyle(inspectRecord.status)}
                  >
                    {formatStatusLabel(inspectRecord.status, isEn)}
                  </Badge>
                  <span className="inline-flex items-center gap-1 text-xs text-zinc-400">
                    <Tag className="size-3.5 text-emerald-400" />
                    {formatCategoryLabel(inspectRecord.category, isEn)}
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

                <div className="flex flex-wrap items-center gap-2">
                  {/* Quick Status Switcher inside Modal */}
                  <div className="flex items-center gap-1 rounded-full border border-zinc-800 bg-[#090b0f] p-0.5">
                    {ALL_STATUSES.map((st) => {
                      const isCurrent = inspectRecord.status === st;
                      return (
                        <button
                          key={st}
                          type="button"
                          onClick={() =>
                            handleUpdateStatus(
                              inspectRecord.id,
                              st as TechAnalysisRecord["status"]
                            )
                          }
                          className={`rounded-full px-2.5 py-0.5 text-[11px] font-mono font-semibold uppercase transition-all cursor-pointer border ${
                            isCurrent
                              ? getStatusBadgeStyle(st)
                              : "border-transparent text-zinc-500 hover:text-zinc-200"
                          }`}
                        >
                          {formatStatusLabel(st, isEn)}
                        </button>
                      );
                    })}
                  </div>

                  <Button
                    data-vsf="inspect-edit"
                    aria-label={isEn ? "Edit Setup" : "Kurulumu Düzenle"}
                    type="button"
                    size="sm"
                    onClick={() => {
                      const rec = inspectRecord;
                      openEditModal(rec);
                    }}
                    className="h-7 rounded-full bg-zinc-800 hover:bg-zinc-700 text-zinc-100 border border-zinc-700 text-xs px-3 cursor-pointer"
                  >
                    <Pencil className="size-3 mr-1.5 text-emerald-400" />
                    <span data-vsf="long">{isEn ? "Edit Setup" : "Kurulumu Düzenle"}</span>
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
                {/* Note Box (shrink-0, up to 16vh scroll for long reports) */}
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
                          ? "No chart or PDF attached to this analysis record yet."
                          : "Bu analiz kaydına henüz grafik veya PDF eklenmemiş."}
                      </p>
                      <p className="text-xs text-zinc-500">
                        {phone
                          ? isEn ? "Use the button below to add one." : "Aşağıdaki düğmeyle ekleyebilirsiniz."
                          : isEn
                          ? "Use the button below to upload or paste a chart from your clipboard."
                          : "Grafik eklemek veya panodan yapıştırmak için aşağıdaki butonu kullanabilirsiniz."}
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
                      {phone ? (isEn ? "Add Chart" : "Grafik Ekle") : isEn ? "Add / Paste Chart" : "Grafik Ekle / Yapıştır"}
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
                              {isEn ? "Prev Chart" : "Önceki Grafik"}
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
                              {isEn ? "Next Chart" : "Sonraki Grafik"}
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

              {/* 3. Fixed Bottom Sequential Analysis Navigation Bar (shrink-0, never moves) */}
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
                    <span data-vsf="long" className="ml-1.5 rounded bg-black/40 px-1.5 py-0.5 font-mono text-[11px] font-bold text-emerald-300">
                      {prevInspectRecord.ticker}
                    </span>
                  )}
                </Button>

                <div className="flex items-center gap-2 text-xs text-zinc-400">
                  {currentInspectRecordIdx !== -1 && (
                    <span className="rounded-full border border-zinc-700/80 bg-[#090b0f] px-3 py-0.5 font-mono text-xs font-semibold text-zinc-200">
                      {isEn ? "Analysis" : "Analiz"} {currentInspectRecordIdx + 1} /{" "}
                      {filteredAndSortedItems.length}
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
                    <span data-vsf="long" className="mr-1.5 rounded bg-black/40 px-1.5 py-0.5 font-mono text-[11px] font-bold text-emerald-300">
                      {nextInspectRecord.ticker}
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

      {/* Part 3: Edit Setup Modal */}
      <Dialog
        open={!!editingRecord}
        onOpenChange={(open) => !open && setEditingRecord(null)}
      >
        <DialogContent className="sm:max-w-xl max-h-[90vh] overflow-y-auto bg-[#0e1117] border border-zinc-800 text-zinc-100">
          <DialogHeader>
            <DialogTitle className="text-white flex items-center gap-2">
              <Pencil className="size-4 text-emerald-400" />
              {isEn ? "Edit Trade Setup" : "İşlem Kurulumunu Düzenle"}
            </DialogTitle>
            <DialogDescription className="text-zinc-400">
              {phone ? (
                isEn ? "Update ticker, category, status, note or images." : "Pariteyi, kategoriyi, durumu, notu veya görselleri güncelleyin."
              ) : isEn ? (
                <>
                  Update ticker, category, status, note, or paste new chart
                  images (
                  <kbd className="rounded bg-zinc-800 px-1.5 py-0.5 font-mono text-[10px] text-emerald-300">
                    Ctrl+V
                  </kbd>
                  ).
                </>
              ) : (
                <>
                  Pariteyi, kategoriyi, durumu, notu güncelleyin veya yeni
                  grafik görselleri yapıştırın (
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
                  {isEn ? "Ticker Symbol" : "Parite Sembolü"}
                </label>
                <Input
                  value={editTicker}
                  onChange={(e) => setEditTicker(e.target.value)}
                  placeholder={isEn ? "e.g. BTC, ETH, SOL" : "Örn: BTC, ETH, SOL"}
                  className="bg-[#090a0f] border-zinc-800 text-zinc-100 font-mono uppercase focus-visible:border-emerald-500/60"
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-medium text-zinc-300">
                  {isEn ? "Category" : "Kategori"}
                </label>
                <select
                  value={editCategory}
                  onChange={(e) =>
                    setEditCategory(e.target.value as TechnicalCategory)
                  }
                  className="h-9 w-full rounded-lg border border-zinc-800 bg-[#090a0f] px-3 text-xs font-semibold text-zinc-100 outline-none focus:border-emerald-500/60"
                >
                  {TECHNICAL_CATEGORIES.map((cat) => (
                    <option key={cat} value={cat} className="bg-[#0e1117]">
                      {formatCategoryLabel(cat, isEn)}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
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

              <div className="space-y-1.5">
                <label className="text-xs font-medium text-zinc-300">
                  {isEn ? "Status" : "Durum"}
                </label>
                <select
                  value={editStatus}
                  onChange={(e) => setEditStatus(e.target.value as TradeStatus)}
                  className="h-9 w-full rounded-lg border border-zinc-800 bg-[#090a0f] px-3 text-xs font-mono font-bold uppercase text-zinc-100 outline-none focus:border-emerald-500/60"
                >
                  {ALL_STATUSES.map((st) => (
                    <option key={st} value={st} className="bg-[#0e1117]">
                      {formatStatusLabel(st, isEn)}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-medium text-zinc-300">
                {isEn
                  ? "Analysis Note & Setup Scenarios"
                  : "Analiz Notu & Kurulum Senaryoları"}
              </label>
              <Textarea
                rows={6}
                value={editNote}
                onChange={(e) => setEditNote(e.target.value)}
                className="bg-[#090a0f] border-zinc-800 text-zinc-100 text-xs sm:text-sm leading-relaxed focus-visible:border-emerald-500/60"
              />
            </div>

            {/* Attachments Management */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <label className="text-xs font-medium text-zinc-300">
                  {isEn
                    ? `Charts & Attachments (${editAttachments.length})`
                    : `Grafikler & Ekler (${editAttachments.length})`}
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
                    isEn ? "No charts attached." : "Grafik eklenmemiş."
                  ) : isEn ? (
                    <>
                      No charts attached. Upload a file or press{" "}
                      <span className="font-mono text-zinc-300">Ctrl+V</span> to
                      paste a chart screenshot.
                    </>
                  ) : (
                    <>
                      Grafik eklenmemiş. Dosya yükleyin veya ekran görüntüsü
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
              disabled={isSavingEdit || !editTicker.trim() || !editNote.trim()}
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

      {/* + New Trade Setup Modal with React Hook Form + Zod */}
      <Dialog open={isNewModalOpen} onOpenChange={setIsNewModalOpen}>
        <DialogContent className="sm:max-w-lg bg-[#0e1117] border border-zinc-800 text-zinc-100">
          <DialogHeader>
            <DialogTitle className="text-white">
              {isEn ? "+ New Trade Setup" : "+ Yeni İşlem Kurulumu"}
            </DialogTitle>
            <DialogDescription className="text-zinc-400">
              {isEn ? (
                <>
                  Create a new trade setup record under{" "}
                  <span className="text-emerald-400 font-semibold">
                    {selectedCategory}
                  </span>
                  .
                </>
              ) : (
                <>
                  <span className="text-emerald-400 font-semibold">
                    {formatCategoryLabel(selectedCategory, isEn)}
                  </span>{" "}
                  kategorisi altında yeni bir işlem kurulumu oluşturun.
                </>
              )}
            </DialogDescription>
          </DialogHeader>

          <TechAnalysisForm
            imagesOnly={imagesOnly}
            onSubmitSuccess={handleCreateAnalysis}
            onCancel={() => setIsNewModalOpen(false)}
          />
        </DialogContent>
      </Dialog>
    </div>
  );
}
