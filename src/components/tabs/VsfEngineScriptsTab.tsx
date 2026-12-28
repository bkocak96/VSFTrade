"use client";

import * as React from "react";
import {
  Plus,
  Code2,
  Copy,
  Check,
  Download,
  Trash2,
  Eye,
  Search,
  Image as ImageIcon,
  FileCode,
  X,
  Loader2,
  Star,
  Pencil,
  LayoutGrid,
  Cpu,
  Sliders,
  ChevronLeft,
  ChevronRight,
  ZoomIn,
  ZoomOut,
  RotateCcw,
  Layers,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import { useLanguage } from "@/lib/i18n";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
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

export type VsfScriptTag =
  | "TA_SCRIPT"
  | "ONCHAIN_BTC"
  | "ONCHAIN_ETH"
  | "ONCHAIN_SCRIPT"
  | "OWNER_SCRIPT"
  | "PRO_SCRIPT";

export interface VsfEngineScriptItem {
  id: string;
  title: string;
  description?: string | null;
  code: string;
  language: string;
  scriptType: string;
  scriptTag?: string;
  fileUrl?: string | null;
  attachments: string[];
  isFavorite?: boolean;
  createdAt: string;
  updatedAt?: string;
}

function normalizeScriptTagValue(tag?: string | null): VsfScriptTag {
  const s = String(tag || "").toUpperCase().trim();
  if (s === "ONCHAIN_BTC" || s === "ONCHAIN_ETH" || s === "ONCHAIN_SCRIPT") {
    return "ONCHAIN_SCRIPT";
  }
  if (s === "OWNER_SCRIPT") return "OWNER_SCRIPT";
  if (s === "PRO_SCRIPT") return "PRO_SCRIPT";
  return "TA_SCRIPT";
}

function getScriptTagLabel(tag?: string | null): string {
  const t = normalizeScriptTagValue(tag);
  if (t === "ONCHAIN_SCRIPT") return "Onchain Script";
  if (t === "OWNER_SCRIPT") return "Owner Script";
  if (t === "PRO_SCRIPT") return "Pro Script";
  return "TA Script";
}

function getScriptTagBadgeClass(tag?: string | null): string {
  const t = normalizeScriptTagValue(tag);
  if (t === "ONCHAIN_SCRIPT") {
    return "border-emerald-500/40 bg-emerald-500/15 text-emerald-300";
  }
  return "border-blue-500/40 bg-blue-500/15 text-blue-300";
}

export interface VsfEngineParam {
  name: string;
  type: string;
  defaultValue: string;
}

type ViewMode = "STUDIO" | "GRID";
type CodeStudioTab = "CODE" | "PARAMS";

const TS_KEYWORDS = new Set([
  "import",
  "export",
  "from",
  "default",
  "const",
  "let",
  "var",
  "function",
  "return",
  "if",
  "else",
  "for",
  "while",
  "switch",
  "case",
  "break",
  "continue",
  "new",
  "class",
  "extends",
  "implements",
  "interface",
  "type",
  "enum",
  "async",
  "await",
  "try",
  "catch",
  "finally",
  "throw",
  "typeof",
  "keyof",
  "readonly",
  "as",
  "true",
  "false",
  "null",
  "undefined",
  "number",
  "string",
  "boolean",
  "void",
  "unknown",
  "any",
]);

function extractVsfParams(code: string): VsfEngineParam[] {
  if (!code) return [];
  const results: VsfEngineParam[] = [];
  const seen = new Set<string>();

  // Match `export const defaultParams = { ... }` or `const params = { ... }`
  const blockMatch = code.match(
    /(?:export\s+)?const\s+(?:defaultParams|DEFAULT_PARAMS|params|PARAMS|config|CONFIG)\s*(?::[^=]+)?=\s*\{([\s\S]*?)\}/
  );
  if (blockMatch && blockMatch[1]) {
    const lines = blockMatch[1].split(/\r?\n/);
    for (const rawLine of lines) {
      const line = rawLine.replace(/\/\/.*$/, "").trim();
      const m = line.match(/^([A-Za-z_][A-Za-z0-9_]*)\s*:\s*([^,}]+)/);
      if (m) {
        const name = m[1];
        const val = m[2].trim().replace(/,$/, "");
        if (!seen.has(name)) {
          seen.add(name);
          const inferredType =
            val === "true" || val === "false"
              ? "boolean"
              : /^["'`]/.test(val)
              ? "string"
              : /^-?\d+(?:\.\d+)?$/.test(val)
              ? "number"
              : "expr";
          results.push({ name, type: inferredType, defaultValue: val });
        }
      }
    }
  }
  return results;
}

function renderTsCodeTokens(codeLine: string): React.ReactNode[] {
  let commentIdx = -1;
  let inQuote: string | null = null;
  for (let i = 0; i < codeLine.length; i++) {
    const ch = codeLine[i];
    const prev = i > 0 ? codeLine[i - 1] : "";
    if (inQuote) {
      if (ch === inQuote && prev !== "\\") inQuote = null;
      continue;
    }
    if (ch === '"' || ch === "'" || ch === "`") {
      inQuote = ch;
      continue;
    }
    if (ch === "/" && codeLine[i + 1] === "/") {
      commentIdx = i;
      break;
    }
  }

  const mainPart =
    commentIdx === -1 ? codeLine : codeLine.slice(0, commentIdx);
  const commentPart = commentIdx === -1 ? "" : codeLine.slice(commentIdx);

  const nodes: React.ReactNode[] = [];
  const tokenRegex =
    /("(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|`(?:\\.|[^`\\])*`)|(#[0-9A-Fa-f]{6,8}\b)|(\b(?:Math|Array|Object|Map|Set|Date|Promise|JSON|Number|String|ISeriesPrimitive|LineStyle|PriceScaleMode|CandlestickSeries|LineSeries)\b)|(\b[A-Za-z_][A-Za-z0-9_]*\b)|(\b\d+(?:\.\d+)?\b)/g;

  let lastIdx = 0;
  let match: RegExpExecArray | null;
  while ((match = tokenRegex.exec(mainPart)) !== null) {
    if (match.index > lastIdx) {
      nodes.push(mainPart.slice(lastIdx, match.index));
    }
    const [full, strTok, hexTok, builtinTok, identTok, numTok] = match;
    if (strTok) {
      nodes.push(
        <span key={match.index} className="text-amber-300">
          {strTok}
        </span>
      );
    } else if (hexTok) {
      nodes.push(
        <span key={match.index} className="text-rose-300 font-semibold">
          {hexTok}
        </span>
      );
    } else if (builtinTok) {
      nodes.push(
        <span key={match.index} className="text-emerald-300">
          {builtinTok}
        </span>
      );
    } else if (identTok) {
      if (TS_KEYWORDS.has(identTok)) {
        nodes.push(
          <span key={match.index} className="text-emerald-400 font-semibold">
            {identTok}
          </span>
        );
      } else {
        nodes.push(
          <span key={match.index} className="text-slate-100">
            {identTok}
          </span>
        );
      }
    } else if (numTok) {
      nodes.push(
        <span key={match.index} className="text-blue-300">
          {numTok}
        </span>
      );
    } else {
      nodes.push(full);
    }
    lastIdx = match.index + full.length;
  }

  if (lastIdx < mainPart.length) {
    nodes.push(mainPart.slice(lastIdx));
  }
  if (commentPart) {
    nodes.push(
      <span key="cmt" className="text-slate-500 italic">
        {commentPart}
      </span>
    );
  }
  return nodes.length > 0 ? nodes : [" "];
}

function sortScriptsWithFavorites(
  list: VsfEngineScriptItem[]
): VsfEngineScriptItem[] {
  return [...list].sort((a, b) => {
    const favDiff = Number(Boolean(b.isFavorite)) - Number(Boolean(a.isFavorite));
    if (favDiff !== 0) return favDiff;
    return (
      new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()
    );
  });
}

const DEFAULT_TEMPLATE_CODE = `// VSF Native Chart Engine — TypeScript Indicator / Overlay
// Target: lightweight-charts v5 (ISeriesPrimitive / LineSeries)

export interface VsfCandle {
  time: number;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
}

export const defaultParams = {
  length: 50,
  color: "#0C0F16",
  lineWidth: 2,
};

export function computeIndicator(
  candles: VsfCandle[],
  params = defaultParams
) {
  const out: Array<{ time: number; value: number }> = [];
  let sum = 0;
  for (let i = 0; i < candles.length; i++) {
    sum += candles[i].close;
    if (i >= params.length) {
      sum -= candles[i - params.length].close;
    }
    if (i >= params.length - 1) {
      out.push({ time: candles[i].time, value: sum / params.length });
    }
  }
  return out;
}
`;

export function VsfEngineScriptsTab() {
  const { isEn } = useLanguage();

  const [scripts, setScripts] = React.useState<VsfEngineScriptItem[]>([]);
  const [loading, setLoading] = React.useState<boolean>(true);
  const [searchQuery, setSearchQuery] = React.useState<string>("");
  const [tagFilter, setTagFilter] = React.useState<"ALL" | VsfScriptTag>("ALL");
  const [viewMode, setViewMode] = React.useState<ViewMode>("STUDIO");
  const [selectedId, setSelectedId] = React.useState<string | null>(null);
  const [studioTab, setStudioTab] = React.useState<CodeStudioTab>("CODE");
  const [copiedId, setCopiedId] = React.useState<string | null>(null);

  // Add Modal State
  const [isAddOpen, setIsAddOpen] = React.useState<boolean>(false);
  const [title, setTitle] = React.useState<string>("");
  const [description, setDescription] = React.useState<string>("");
  const [language, setLanguage] = React.useState<string>("typescript");
  const [scriptType, setScriptType] = React.useState<string>("INDICATOR");
  const [scriptTag, setScriptTag] = React.useState<VsfScriptTag>("TA_SCRIPT");
  const [code, setCode] = React.useState<string>("");
  const [scriptFile, setScriptFile] = React.useState<File | null>(null);
  const [imageFiles, setImageFiles] = React.useState<File[]>([]);
  const [isSubmitting, setIsSubmitting] = React.useState<boolean>(false);
  const [formError, setFormError] = React.useState<string | null>(null);

  // Edit Modal State
  const [isEditOpen, setIsEditOpen] = React.useState<boolean>(false);
  const [editTitle, setEditTitle] = React.useState<string>("");
  const [editDescription, setEditDescription] = React.useState<string>("");
  const [editLanguage, setEditLanguage] = React.useState<string>("typescript");
  const [editScriptType, setEditScriptType] =
    React.useState<string>("INDICATOR");
  const [editScriptTag, setEditScriptTag] =
    React.useState<VsfScriptTag>("TA_SCRIPT");
  const [editCode, setEditCode] = React.useState<string>("");
  const [editScriptFile, setEditScriptFile] = React.useState<File | null>(null);
  const [isSavingEdit, setIsSavingEdit] = React.useState<boolean>(false);

  // Image attachments & lightbox
  const [activeChartIdx, setActiveChartIdx] = React.useState<number>(0);
  const [isUpdatingImages, setIsUpdatingImages] = React.useState<boolean>(false);
  const [lightboxOpen, setLightboxOpen] = React.useState<boolean>(false);
  const [lightboxZoom, setLightboxZoom] = React.useState<number>(1);

  const fetchScripts = React.useCallback(async () => {
    try {
      setLoading(true);
      const res = await fetch("/api/vsf-scripts", { cache: "no-store" });
      if (!res.ok) throw new Error("Failed to fetch VSF Engine scripts");
      const data: VsfEngineScriptItem[] = await res.json();
      const sorted = sortScriptsWithFavorites(Array.isArray(data) ? data : []);
      setScripts(sorted);
      setSelectedId((prev) => {
        if (prev && sorted.some((s) => s.id === prev)) return prev;
        return sorted.length > 0 ? sorted[0].id : null;
      });
    } catch (err) {
      console.error("Failed to fetch VSF Engine scripts:", err);
    } finally {
      setLoading(false);
    }
  }, []);

  React.useEffect(() => {
    void fetchScripts();
  }, [fetchScripts]);

  const filteredScripts = React.useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return scripts.filter((s) => {
      if (
        tagFilter !== "ALL" &&
        normalizeScriptTagValue(s.scriptTag) !== tagFilter
      ) {
        return false;
      }
      if (!q) return true;
      return (
        s.title.toLowerCase().includes(q) ||
        (s.description || "").toLowerCase().includes(q) ||
        s.code.toLowerCase().includes(q) ||
        s.scriptType.toLowerCase().includes(q) ||
        getScriptTagLabel(s.scriptTag).toLowerCase().includes(q) ||
        s.language.toLowerCase().includes(q)
      );
    });
  }, [scripts, searchQuery, tagFilter]);

  const activeScript = React.useMemo(() => {
    if (filteredScripts.length === 0) return null;
    return (
      filteredScripts.find((s) => s.id === selectedId) || filteredScripts[0]
    );
  }, [filteredScripts, selectedId]);

  React.useEffect(() => {
    setActiveChartIdx(0);
  }, [activeScript?.id]);

  const parsedParams = React.useMemo(
    () => (activeScript ? extractVsfParams(activeScript.code) : []),
    [activeScript]
  );

  const codeLines = React.useMemo(
    () => (activeScript ? activeScript.code.split(/\r?\n/) : []),
    [activeScript]
  );

  const handleCopyCode = async (script: VsfEngineScriptItem) => {
    try {
      await navigator.clipboard.writeText(script.code);
      setCopiedId(script.id);
      setTimeout(() => setCopiedId(null), 1800);
    } catch {
      // ignore clipboard errors
    }
  };

  const handleDownloadCode = (script: VsfEngineScriptItem) => {
    const ext = script.language === "javascript" ? "js" : "ts";
    const safeName =
      script.title
        .trim()
        .replace(/[^a-zA-Z0-9_-]+/g, "_")
        .replace(/^_+|_+$/g, "") || "VSF_Engine_Script";
    const blob = new Blob([script.code], {
      type: "text/plain;charset=utf-8",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${safeName}.${ext}`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  const handleToggleFavorite = async (
    script: VsfEngineScriptItem,
    e?: React.MouseEvent
  ) => {
    if (e) e.stopPropagation();
    const nextFav = !script.isFavorite;
    setScripts((prev) =>
      sortScriptsWithFavorites(
        prev.map((s) =>
          s.id === script.id ? { ...s, isFavorite: nextFav } : s
        )
      )
    );
    try {
      const res = await fetch(`/api/vsf-scripts/${script.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ isFavorite: nextFav }),
      });
      if (!res.ok) throw new Error("Failed to toggle favorite");
      const updated: VsfEngineScriptItem = await res.json();
      setScripts((prev) =>
        sortScriptsWithFavorites(
          prev.map((s) => (s.id === updated.id ? updated : s))
        )
      );
    } catch (err) {
      console.error("Failed to toggle VSF Engine script favorite:", err);
    }
  };

  const handleUploadImagesToExisting = React.useCallback(
    async (target: VsfEngineScriptItem, files: File[]) => {
      if (files.length === 0) return;
      setIsUpdatingImages(true);
      try {
        const formData = new FormData();
        formData.append(
          "keepAttachments",
          JSON.stringify(target.attachments || [])
        );
        for (const f of files) {
          formData.append("files", f);
        }
        const res = await fetch(`/api/vsf-scripts/${target.id}`, {
          method: "PATCH",
          body: formData,
        });
        if (!res.ok) throw new Error("Failed to upload preview image");
        const updated: VsfEngineScriptItem = await res.json();
        setScripts((prev) =>
          sortScriptsWithFavorites(
            prev.map((s) => (s.id === updated.id ? updated : s))
          )
        );
        setActiveChartIdx(Math.max(0, (updated.attachments?.length || 1) - 1));
      } catch (err) {
        console.error("Error uploading preview image:", err);
      } finally {
        setIsUpdatingImages(false);
      }
    },
    []
  );

  const handleRemoveExistingImage = async (
    target: VsfEngineScriptItem,
    removeIdx: number
  ) => {
    setIsUpdatingImages(true);
    try {
      const nextAttachments = (target.attachments || []).filter(
        (_, i) => i !== removeIdx
      );
      const res = await fetch(`/api/vsf-scripts/${target.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ attachments: nextAttachments }),
      });
      if (!res.ok) throw new Error("Failed to remove image");
      const updated: VsfEngineScriptItem = await res.json();
      setScripts((prev) =>
        sortScriptsWithFavorites(
          prev.map((s) => (s.id === updated.id ? updated : s))
        )
      );
      setActiveChartIdx((prev) =>
        Math.max(0, Math.min(prev, nextAttachments.length - 1))
      );
    } catch (err) {
      console.error("Error removing image:", err);
    } finally {
      setIsUpdatingImages(false);
    }
  };

  // Clipboard paste support for screenshots
  React.useEffect(() => {
    const handlePaste = (e: ClipboardEvent) => {
      const items = e.clipboardData?.items;
      if (!items) return;
      const pastedImages: File[] = [];
      for (let i = 0; i < items.length; i++) {
        const item = items[i];
        if (item.type.startsWith("image/")) {
          const blob = item.getAsFile();
          if (blob) {
            const ext = blob.type.split("/")[1] || "png";
            pastedImages.push(
              new File(
                [blob],
                `vsf-preview-${Date.now()}-${i}.${ext}`,
                { type: blob.type }
              )
            );
          }
        }
      }
      if (pastedImages.length === 0) return;

      if (isAddOpen) {
        e.preventDefault();
        setImageFiles((prev) => [...prev, ...pastedImages]);
      } else if (!isEditOpen && viewMode === "STUDIO" && activeScript) {
        const tag = (e.target as HTMLElement)?.tagName;
        if (tag === "INPUT" || tag === "TEXTAREA") return;
        e.preventDefault();
        void handleUploadImagesToExisting(activeScript, pastedImages);
      }
    };
    window.addEventListener("paste", handlePaste);
    return () => window.removeEventListener("paste", handlePaste);
  }, [
    isAddOpen,
    isEditOpen,
    viewMode,
    activeScript,
    handleUploadImagesToExisting,
  ]);

  const resetAddForm = () => {
    setTitle("");
    setDescription("");
    setLanguage("typescript");
    setScriptType("INDICATOR");
    setScriptTag("TA_SCRIPT");
    setCode("");
    setScriptFile(null);
    setImageFiles([]);
    setFormError(null);
  };

  const handleScriptFileChange = async (
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setScriptFile(file);
    if (!title.trim()) {
      setTitle(file.name.replace(/\.(ts|tsx|js|jsx|txt)$/i, ""));
    }
    if (/\.jsx?$/i.test(file.name)) {
      setLanguage("javascript");
    } else {
      setLanguage("typescript");
    }
    try {
      const text = await file.text();
      setCode(text);
    } catch (err) {
      console.error(err);
    }
  };

  const handleCreateScript = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || (!code.trim() && !scriptFile)) {
      setFormError(
        isEn
          ? "Title and script code (or .ts/.js file) are required."
          : "Başlık ve script kodu (veya .ts/.js dosyası) zorunludur."
      );
      return;
    }

    setIsSubmitting(true);
    setFormError(null);
    try {
      const formData = new FormData();
      formData.append("title", title.trim());
      formData.append("description", description.trim());
      formData.append("language", language);
      formData.append("scriptType", scriptType);
      formData.append("scriptTag", scriptTag);
      formData.append("code", code);
      if (scriptFile) formData.append("scriptFile", scriptFile);
      for (const img of imageFiles) {
        formData.append("files", img);
      }

      const res = await fetch("/api/vsf-scripts", {
        method: "POST",
        body: formData,
      });
      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        throw new Error(errData.error || "Failed to create script");
      }
      const created: VsfEngineScriptItem = await res.json();
      setScripts((prev) => sortScriptsWithFavorites([...prev, created]));
      setSelectedId(created.id);
      resetAddForm();
      setIsAddOpen(false);
    } catch (err) {
      setFormError(
        err instanceof Error ? err.message : "Failed to save script"
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleOpenEdit = (script: VsfEngineScriptItem) => {
    setEditTitle(script.title);
    setEditDescription(script.description ?? "");
    setEditLanguage(script.language || "typescript");
    setEditScriptType(script.scriptType || "INDICATOR");
    setEditScriptTag(normalizeScriptTagValue(script.scriptTag));
    setEditCode(script.code);
    setEditScriptFile(null);
    setIsEditOpen(true);
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeScript || !editTitle.trim() || !editCode.trim()) return;
    setIsSavingEdit(true);
    try {
      let res: Response;
      if (editScriptFile) {
        const formData = new FormData();
        formData.append("title", editTitle.trim());
        formData.append("description", editDescription.trim());
        formData.append("language", editLanguage);
        formData.append("scriptType", editScriptType);
        formData.append("scriptTag", editScriptTag);
        formData.append("code", editCode);
        formData.append("scriptFile", editScriptFile);
        res = await fetch(`/api/vsf-scripts/${activeScript.id}`, {
          method: "PATCH",
          body: formData,
        });
      } else {
        res = await fetch(`/api/vsf-scripts/${activeScript.id}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            title: editTitle.trim(),
            description: editDescription.trim() || null,
            language: editLanguage,
            scriptType: editScriptType,
            scriptTag: editScriptTag,
            code: editCode,
          }),
        });
      }
      if (!res.ok) throw new Error("Failed to update script");
      const updated: VsfEngineScriptItem = await res.json();
      setScripts((prev) =>
        sortScriptsWithFavorites(
          prev.map((s) => (s.id === updated.id ? updated : s))
        )
      );
      setIsEditOpen(false);
    } catch (err) {
      console.error("Failed to update VSF Engine script:", err);
    } finally {
      setIsSavingEdit(false);
    }
  };

  const handleDeleteScript = async (id: string) => {
    try {
      const res = await fetch(`/api/vsf-scripts/${id}`, { method: "DELETE" });
      if (!res.ok) throw new Error("Failed to delete script");
      setScripts((prev) => {
        const remaining = prev.filter((s) => s.id !== id);
        if (selectedId === id) {
          setSelectedId(remaining.length > 0 ? remaining[0].id : null);
        }
        return remaining;
      });
    } catch (err) {
      console.error("Failed to delete VSF Engine script:", err);
    }
  };

  return (
    <div className="space-y-5">
      {/* Header Bar */}
      <div className="flex flex-col gap-3 rounded-2xl border border-[#1E293B] bg-[#070A12]/90 p-4 sm:flex-row sm:items-center sm:justify-between backdrop-blur-md">
        <div className="flex items-center gap-3">
          <div className="inline-flex size-10 items-center justify-center rounded-xl border border-emerald-500/30 bg-emerald-500/10 text-[#1ECB85]">
            <Cpu className="size-5" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-lg font-bold tracking-tight text-white">
                VSF Scripts
              </h2>
              <Badge
                variant="outline"
                className="border-emerald-500/40 bg-emerald-500/10 font-mono text-[10px] text-emerald-300"
              >
                {scripts.length} {isEn ? "SCRIPTS" : "SCRİPT"}
              </Badge>
            </div>
            <p className="text-xs text-slate-400">
              {isEn
                ? "Native TypeScript / JavaScript indicators, overlays, and PA engine scripts for VSF Native Charts — isolated from TradingView Pine Scripts."
                : "VSF Yerel Grafik Motoru için TypeScript / JavaScript indikatör, katman ve PA script arşivi — TradingView Pine Scriptlerinden tamamen bağımsız."}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Tag Filter */}
          <div className="inline-flex items-center rounded-lg border border-[#1E293B] bg-[#0B101B] p-0.5">
            {(
              [
                { id: "ALL", label: isEn ? "All" : "Tümü" },
                { id: "TA_SCRIPT", label: isEn ? "TA Scripts" : "TA Scriptleri" },
                { id: "ONCHAIN_SCRIPT", label: isEn ? "Onchain Scripts" : "Onchain Scriptleri" },
              ] as const
            ).map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setTagFilter(item.id)}
                className={`rounded-md px-2.5 py-1.5 font-mono text-[11px] font-semibold transition-colors cursor-pointer ${
                  tagFilter === item.id
                    ? "bg-emerald-500/20 text-emerald-300"
                    : "text-slate-400 hover:text-slate-200"
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>

          {/* Search */}
          <div className="relative w-full sm:w-56">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-slate-400" />
            <Input
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={
                isEn ? "Search VSF scripts..." : "VSF script ara..."
              }
              className="h-9 border-[#1E293B] bg-[#0B101B] pl-8 text-xs text-slate-100 placeholder:text-slate-500"
            />
          </div>

          {/* View Mode Switcher */}
          <div className="inline-flex items-center rounded-lg border border-[#1E293B] bg-[#0B101B] p-0.5">
            <button
              type="button"
              onClick={() => setViewMode("STUDIO")}
              className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                viewMode === "STUDIO"
                  ? "bg-emerald-500/20 text-emerald-300"
                  : "text-slate-400 hover:text-slate-200"
              }`}
            >
              <Code2 className="size-3.5" />
              <span>Studio</span>
            </button>
            <button
              type="button"
              onClick={() => setViewMode("GRID")}
              className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                viewMode === "GRID"
                  ? "bg-emerald-500/20 text-emerald-300"
                  : "text-slate-400 hover:text-slate-200"
              }`}
            >
              <LayoutGrid className="size-3.5" />
              <span>{isEn ? "Grid" : "Kartlar"}</span>
            </button>
          </div>

          {/* New Script Button */}
          <Button
            type="button"
            onClick={() => {
              resetAddForm();
              setCode(DEFAULT_TEMPLATE_CODE);
              setIsAddOpen(true);
            }}
            className="h-9 bg-[#1ECB85] text-[#0C0F16] font-semibold hover:bg-emerald-400 cursor-pointer"
          >
            <Plus className="mr-1.5 size-4" />
            {isEn ? "New Engine Script" : "Yeni Motor Scripti"}
          </Button>
        </div>
      </div>

      {/* Main Content */}
      {loading ? (
        <div className="flex min-h-[360px] items-center justify-center rounded-2xl border border-[#1E293B] bg-[#070A12]/80">
          <Loader2 className="size-6 animate-spin text-[#1ECB85]" />
        </div>
      ) : filteredScripts.length === 0 ? (
        <div className="flex min-h-[380px] flex-col items-center justify-center rounded-2xl border border-[#1E293B] bg-[#070A12]/80 px-6 py-16 text-center">
          <div className="mb-4 inline-flex size-14 items-center justify-center rounded-2xl border border-emerald-500/30 bg-emerald-500/10 text-[#1ECB85]">
            <Cpu className="size-7" />
          </div>
          <h3 className="text-base font-bold text-white">
            {searchQuery
              ? isEn
                ? "No matching VSF scripts"
                : "Eşleşen VSF scripti bulunamadı"
              : isEn
              ? "No VSF Scripts Yet"
              : "Henüz VSF Scripti Yok"}
          </h3>
          <p className="mt-1.5 max-w-md text-xs text-slate-400">
            {isEn
              ? "Create your first TypeScript / JavaScript indicator, overlay, or PA strategy script for the VSF Native Chart Engine."
              : "VSF Yerel Grafik Motoru için ilk TypeScript / JavaScript indikatör, katman veya PA strateji scriptinizi ekleyin."}
          </p>
          {!searchQuery && (
            <Button
              type="button"
              onClick={() => {
                resetAddForm();
                setCode(DEFAULT_TEMPLATE_CODE);
                setIsAddOpen(true);
              }}
              className="mt-5 bg-[#1ECB85] text-[#0C0F16] font-semibold hover:bg-emerald-400 cursor-pointer"
            >
              <Plus className="mr-1.5 size-4" />
              {isEn ? "Add First Engine Script" : "İlk Motor Scriptini Ekle"}
            </Button>
          )}
        </div>
      ) : viewMode === "GRID" ? (
        /* GRID VIEW */
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {filteredScripts.map((script) => {
            const lineCount = script.code.split(/\r?\n/).length;
            return (
              <div
                key={script.id}
                onClick={() => {
                  setSelectedId(script.id);
                  setViewMode("STUDIO");
                }}
                className="group flex flex-col justify-between rounded-2xl border border-[#1E293B] bg-[#070A12]/90 p-4 transition-all hover:border-emerald-500/40 cursor-pointer"
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <h3 className="truncate text-sm font-bold text-white group-hover:text-emerald-300">
                        {script.title}
                      </h3>
                      <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                        <span className="rounded bg-emerald-500/15 px-1.5 py-0.5 font-mono text-[10px] font-bold text-emerald-300">
                          {script.language === "javascript" ? "JS" : "TS"}
                        </span>
                        <span className="rounded bg-slate-800 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-slate-300">
                          {script.scriptType}
                        </span>
                        <span
                          className={`rounded px-1.5 py-0.5 font-mono text-[10px] font-bold border ${getScriptTagBadgeClass(
                            script.scriptTag
                          )}`}
                        >
                          {getScriptTagLabel(script.scriptTag)}
                        </span>
                        <span className="font-mono text-[10px] text-slate-500">
                          {lineCount} {isEn ? "lines" : "satır"}
                        </span>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={(e) => handleToggleFavorite(script, e)}
                      className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-amber-400 cursor-pointer"
                    >
                      <Star
                        className={`size-4 ${
                          script.isFavorite
                            ? "fill-amber-400 text-amber-400"
                            : ""
                        }`}
                      />
                    </button>
                  </div>

                  {script.description && (
                    <p className="mt-2.5 line-clamp-2 text-xs text-slate-400">
                      {script.description}
                    </p>
                  )}

                  {script.attachments && script.attachments.length > 0 && (
                    <div className="mt-3 overflow-hidden rounded-xl border border-[#1E293B] bg-[#04060B]">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={script.attachments[0]}
                        alt={script.title}
                        className="h-36 w-full object-cover"
                      />
                    </div>
                  )}
                </div>

                <div className="mt-4 flex items-center justify-between border-t border-[#1E293B] pt-3">
                  <span className="font-mono text-[10px] text-slate-500">
                    {new Date(script.createdAt).toLocaleDateString()}
                  </span>
                  <div className="flex items-center gap-1.5">
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      onClick={(e) => {
                        e.stopPropagation();
                        void handleCopyCode(script);
                      }}
                      className="h-7 px-2 text-xs text-slate-300 hover:text-white cursor-pointer"
                    >
                      {copiedId === script.id ? (
                        <Check className="size-3.5 text-emerald-400" />
                      ) : (
                        <Copy className="size-3.5" />
                      )}
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleDownloadCode(script);
                      }}
                      className="h-7 px-2 text-xs text-slate-300 hover:text-white cursor-pointer"
                    >
                      <Download className="size-3.5" />
                    </Button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        /* STUDIO VIEW */
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
          {/* Left Script List */}
          <div className="lg:col-span-4 xl:col-span-3 space-y-2 max-h-[720px] overflow-y-auto pr-1">
            {filteredScripts.map((script) => {
              const isSelected = activeScript?.id === script.id;
              const lineCount = script.code.split(/\r?\n/).length;
              return (
                <div
                  key={script.id}
                  onClick={() => setSelectedId(script.id)}
                  className={`rounded-xl border p-3 transition-all cursor-pointer ${
                    isSelected
                      ? "border-emerald-500/60 bg-emerald-500/10 shadow-[0_0_18px_rgba(30,203,133,0.12)]"
                      : "border-[#1E293B] bg-[#070A12]/80 hover:border-slate-700"
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="truncate text-sm font-semibold text-white">
                        {script.title}
                      </div>
                      <div className="mt-1 flex items-center gap-1.5">
                        <span className="rounded bg-emerald-500/15 px-1.5 py-0.5 font-mono text-[10px] font-bold text-emerald-300">
                          {script.language === "javascript" ? "JS" : "TS"}
                        </span>
                        <span className="rounded bg-slate-800/90 px-1.5 py-0.5 font-mono text-[10px] text-slate-300">
                          {script.scriptType}
                        </span>
                        <span
                          className={`rounded px-1.5 py-0.5 font-mono text-[10px] font-bold border ${getScriptTagBadgeClass(
                            script.scriptTag
                          )}`}
                        >
                          {getScriptTagLabel(script.scriptTag)}
                        </span>
                        <span className="font-mono text-[10px] text-slate-500">
                          {lineCount}L
                        </span>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={(e) => handleToggleFavorite(script, e)}
                      className="shrink-0 rounded p-1 text-slate-400 hover:text-amber-400 cursor-pointer"
                    >
                      <Star
                        className={`size-3.5 ${
                          script.isFavorite
                            ? "fill-amber-400 text-amber-400"
                            : ""
                        }`}
                      />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Right Code Studio & Preview */}
          {activeScript && (
            <div className="lg:col-span-8 xl:col-span-9 space-y-4">
              <div className="overflow-hidden rounded-2xl border border-[#1E293B] bg-[#070A12]/95">
                {/* Studio Top Bar */}
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#1E293B] px-4 py-3">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-base font-bold text-white">
                        {activeScript.title}
                      </h3>
                      <Badge className="bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 font-mono text-[10px]">
                        {activeScript.language === "javascript"
                          ? "JavaScript (.js)"
                          : "TypeScript (.ts)"}
                      </Badge>
                      <Badge className="bg-slate-800 text-slate-200 font-mono text-[10px]">
                        {activeScript.scriptType}
                      </Badge>
                      <Badge
                        className={`font-mono text-[10px] border ${getScriptTagBadgeClass(
                          activeScript.scriptTag
                        )}`}
                      >
                        {getScriptTagLabel(activeScript.scriptTag)}
                      </Badge>
                    </div>
                    {activeScript.description && (
                      <p className="mt-1 text-xs text-slate-400">
                        {activeScript.description}
                      </p>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => handleCopyCode(activeScript)}
                      className="h-8 border-[#1E293B] bg-[#0B101B] text-xs text-slate-200 hover:bg-slate-800 cursor-pointer"
                    >
                      {copiedId === activeScript.id ? (
                        <>
                          <Check className="mr-1.5 size-3.5 text-emerald-400" />
                          {isEn ? "Copied" : "Kopyalandı"}
                        </>
                      ) : (
                        <>
                          <Copy className="mr-1.5 size-3.5" />
                          {isEn ? "Copy" : "Kopyala"}
                        </>
                      )}
                    </Button>

                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => handleDownloadCode(activeScript)}
                      className="h-8 border-[#1E293B] bg-[#0B101B] text-xs text-slate-200 hover:bg-slate-800 cursor-pointer"
                    >
                      <Download className="mr-1.5 size-3.5" />
                      .{activeScript.language === "javascript" ? "js" : "ts"}
                    </Button>

                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => handleOpenEdit(activeScript)}
                      className="h-8 border-[#1E293B] bg-[#0B101B] text-xs text-slate-200 hover:bg-slate-800 cursor-pointer"
                    >
                      <Pencil className="mr-1.5 size-3.5" />
                      {isEn ? "Edit" : "Düzenle"}
                    </Button>

                    <AlertDialog>
                      <AlertDialogTrigger
                        render={
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            className="h-8 border-rose-500/30 bg-rose-500/10 text-xs text-rose-300 hover:bg-rose-500/20 cursor-pointer"
                          />
                        }
                      >
                        <Trash2 className="size-3.5" />
                      </AlertDialogTrigger>
                      <AlertDialogContent className="border-[#1E293B] bg-[#070A12] text-slate-100">
                        <AlertDialogHeader>
                          <AlertDialogTitle>
                            {isEn
                              ? "Delete VSF Engine Script?"
                              : "VSF Scripti Silinsin mi?"}
                          </AlertDialogTitle>
                          <AlertDialogDescription className="text-slate-400">
                            {isEn
                              ? `"${activeScript.title}" will be permanently removed from VSF Scripts (TradingView Scripts are never affected).`
                              : `"${activeScript.title}" VSF Scripts listesinden kalıcı olarak silinecektir (TradingView Scriptleri etkilenmez).`}
                          </AlertDialogDescription>
                        </AlertDialogHeader>
                        <AlertDialogFooter>
                          <AlertDialogCancel className="border-[#1E293B] bg-[#0B101B] text-slate-200">
                            {isEn ? "Cancel" : "İptal"}
                          </AlertDialogCancel>
                          <AlertDialogAction
                            onClick={() => handleDeleteScript(activeScript.id)}
                            className="bg-rose-600 text-white hover:bg-rose-500"
                          >
                            {isEn ? "Delete" : "Sil"}
                          </AlertDialogAction>
                        </AlertDialogFooter>
                      </AlertDialogContent>
                    </AlertDialog>
                  </div>
                </div>

                {/* Code / Params Sub-Tabs */}
                <div className="flex items-center justify-between border-b border-[#1E293B] bg-[#050810] px-4 py-2">
                  <div className="inline-flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => setStudioTab("CODE")}
                      className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1 font-mono text-xs font-semibold transition-colors cursor-pointer ${
                        studioTab === "CODE"
                          ? "bg-emerald-500/15 text-emerald-300"
                          : "text-slate-400 hover:text-slate-200"
                      }`}
                    >
                      <FileCode className="size-3.5" />
                      <span>
                        {isEn ? "Source Code" : "Kaynak Kod"} ({codeLines.length})
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setStudioTab("PARAMS")}
                      className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1 font-mono text-xs font-semibold transition-colors cursor-pointer ${
                        studioTab === "PARAMS"
                          ? "bg-emerald-500/15 text-emerald-300"
                          : "text-slate-400 hover:text-slate-200"
                      }`}
                    >
                      <Sliders className="size-3.5" />
                      <span>
                        {isEn ? "Parameters" : "Parametreler"} (
                        {parsedParams.length})
                      </span>
                    </button>
                  </div>

                  {activeScript.fileUrl && (
                    <span className="hidden font-mono text-[11px] text-slate-500 sm:inline">
                      {activeScript.fileUrl}
                    </span>
                  )}
                </div>

                {/* Code Viewer or Params Table */}
                {studioTab === "CODE" ? (
                  <div className="max-h-[460px] overflow-auto bg-[#04060B] p-4 font-mono text-xs leading-6">
                    {codeLines.map((line, idx) => (
                      <div key={idx} className="flex gap-4 hover:bg-white/[0.03]">
                        <span className="w-9 shrink-0 select-none text-right text-slate-600">
                          {idx + 1}
                        </span>
                        <pre className="whitespace-pre text-slate-200">
                          {renderTsCodeTokens(line)}
                        </pre>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="p-4">
                    {parsedParams.length === 0 ? (
                      <div className="rounded-xl border border-[#1E293B] bg-[#04060B] p-6 text-center text-xs text-slate-400">
                        {isEn
                          ? "No `defaultParams` / `params` object detected in this script."
                          : "Bu scriptte `defaultParams` / `params` nesnesi algılanmadı."}
                      </div>
                    ) : (
                      <div className="overflow-hidden rounded-xl border border-[#1E293B]">
                        <table className="w-full text-left font-mono text-xs">
                          <thead className="bg-[#0B101B] text-slate-400">
                            <tr>
                              <th className="px-3 py-2">
                                {isEn ? "Parameter" : "Parametre"}
                              </th>
                              <th className="px-3 py-2">
                                {isEn ? "Type" : "Tip"}
                              </th>
                              <th className="px-3 py-2">
                                {isEn ? "Default" : "Varsayılan"}
                              </th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-[#1E293B] bg-[#04060B]">
                            {parsedParams.map((p) => (
                              <tr key={p.name}>
                                <td className="px-3 py-2 font-semibold text-emerald-300">
                                  {p.name}
                                </td>
                                <td className="px-3 py-2 text-emerald-300">
                                  {p.type}
                                </td>
                                <td className="px-3 py-2 text-amber-300">
                                  {p.defaultValue}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* Preview Screenshots Panel */}
              <div className="rounded-2xl border border-[#1E293B] bg-[#070A12]/90 p-4">
                <div className="mb-3 flex items-center justify-between">
                  <div className="flex items-center gap-2 text-xs font-semibold text-slate-200">
                    <Layers className="size-4 text-[#1ECB85]" />
                    <span>
                      {isEn
                        ? "Chart Preview Attachments (Ctrl+V to paste)"
                        : "Grafik Önizleme Görselleri (Yapıştırmak için Ctrl+V)"}
                    </span>
                  </div>
                  <label className="inline-flex items-center gap-1.5 rounded-lg border border-[#1E293B] bg-[#0B101B] px-2.5 py-1 text-xs font-medium text-slate-200 hover:border-emerald-500/40 cursor-pointer">
                    {isUpdatingImages ? (
                      <Loader2 className="size-3.5 animate-spin" />
                    ) : (
                      <ImageIcon className="size-3.5 text-[#1ECB85]" />
                    )}
                    <span>{isEn ? "Add Image" : "Görsel Ekle"}</span>
                    <input
                      type="file"
                      accept="image/*"
                      multiple
                      className="hidden"
                      onChange={(e) => {
                        const files = e.target.files
                          ? Array.from(e.target.files)
                          : [];
                        if (files.length > 0) {
                          void handleUploadImagesToExisting(activeScript, files);
                        }
                        e.target.value = "";
                      }}
                    />
                  </label>
                </div>

                {activeScript.attachments &&
                activeScript.attachments.length > 0 ? (
                  <div className="space-y-3">
                    <div className="relative overflow-hidden rounded-xl border border-[#1E293B] bg-[#04060B]">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={
                          activeScript.attachments[
                            Math.min(
                              activeChartIdx,
                              activeScript.attachments.length - 1
                            )
                          ]
                        }
                        alt={activeScript.title}
                        onClick={() => {
                          setLightboxZoom(1);
                          setLightboxOpen(true);
                        }}
                        className="max-h-72 w-full object-contain cursor-zoom-in"
                      />
                      <div className="absolute right-2 top-2 flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => {
                            setLightboxZoom(1);
                            setLightboxOpen(true);
                          }}
                          className="rounded-lg bg-black/70 p-1.5 text-white hover:bg-black cursor-pointer"
                        >
                          <Eye className="size-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            handleRemoveExistingImage(
                              activeScript,
                              Math.min(
                                activeChartIdx,
                                activeScript.attachments.length - 1
                              )
                            )
                          }
                          className="rounded-lg bg-rose-600/80 p-1.5 text-white hover:bg-rose-600 cursor-pointer"
                        >
                          <Trash2 className="size-3.5" />
                        </button>
                      </div>
                    </div>

                    {activeScript.attachments.length > 1 && (
                      <div className="flex items-center justify-center gap-2">
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          onClick={() =>
                            setActiveChartIdx((i) =>
                              i > 0
                                ? i - 1
                                : activeScript.attachments.length - 1
                            )
                          }
                          className="h-7 border-[#1E293B] bg-[#0B101B]"
                        >
                          <ChevronLeft className="size-3.5" />
                        </Button>
                        <span className="font-mono text-xs text-slate-400">
                          {activeChartIdx + 1} /{" "}
                          {activeScript.attachments.length}
                        </span>
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          onClick={() =>
                            setActiveChartIdx((i) =>
                              i < activeScript.attachments.length - 1
                                ? i + 1
                                : 0
                            )
                          }
                          className="h-7 border-[#1E293B] bg-[#0B101B]"
                        >
                          <ChevronRight className="size-3.5" />
                        </Button>
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="rounded-xl border border-dashed border-[#1E293B] py-6 text-center text-xs text-slate-500">
                    {isEn
                      ? "No preview screenshots yet. Upload or paste (Ctrl+V) a VSF Native Chart screenshot."
                      : "Henüz önizleme görseli yok. Görsel yükleyin veya Ctrl+V ile yapıştırın."}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      )}

      {/* CREATE DIALOG */}
      <Dialog open={isAddOpen} onOpenChange={setIsAddOpen}>
        <DialogContent className="max-w-3xl border-[#1E293B] bg-[#070A12] text-slate-100">
          <DialogHeader>
            <DialogTitle>
              {isEn ? "New VSF Script" : "Yeni VSF Scripti"}
            </DialogTitle>
            <DialogDescription className="text-slate-400">
              {isEn
                ? "Add a TypeScript or JavaScript indicator/overlay/strategy script for the VSF Native Chart Engine."
                : "VSF Yerel Grafik Motoru için TypeScript veya JavaScript indikatör/katman/strateji scripti ekleyin."}
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleCreateScript} className="space-y-4">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div className="sm:col-span-2">
                <label className="mb-1 block text-xs font-medium text-slate-300">
                  {isEn ? "Script Title" : "Script Başlığı"}
                </label>
                <Input
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="VSF — 50W / 200W Cycle MA"
                  className="border-[#1E293B] bg-[#0B101B] text-sm"
                  required
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-300">
                  {isEn ? "Type / Language" : "Tür / Dil"}
                </label>
                <div className="flex gap-1.5">
                  <select
                    value={scriptType}
                    onChange={(e) => setScriptType(e.target.value)}
                    className="h-9 flex-1 rounded-md border border-[#1E293B] bg-[#0B101B] px-2 text-xs text-slate-100"
                  >
                    <option value="INDICATOR">INDICATOR</option>
                    <option value="OVERLAY">OVERLAY</option>
                    <option value="STRATEGY">STRATEGY</option>
                  </select>
                  <select
                    value={language}
                    onChange={(e) => setLanguage(e.target.value)}
                    className="h-9 w-20 rounded-md border border-[#1E293B] bg-[#0B101B] px-2 text-xs text-slate-100"
                  >
                    <option value="typescript">TS</option>
                    <option value="javascript">JS</option>
                  </select>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div className="sm:col-span-2">
                <label className="mb-1 block text-xs font-medium text-slate-300">
                  {isEn ? "Description (Optional)" : "Açıklama (Opsiyonel)"}
                </label>
                <Input
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder={
                    isEn
                      ? "Brief summary of what this VSF Engine script computes or draws..."
                      : "Bu VSF scriptinin ne hesapladığını veya çizdiğini özetleyin..."
                  }
                  className="border-[#1E293B] bg-[#0B101B] text-xs"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-300">
                  {isEn ? "Chart Tag" : "Grafik Etiketi"}
                </label>
                <select
                  value={scriptTag}
                  onChange={(e) =>
                    setScriptTag(normalizeScriptTagValue(e.target.value))
                  }
                  className="h-9 w-full rounded-md border border-[#1E293B] bg-[#0B101B] px-2 text-xs text-slate-100"
                >
                  <option value="TA_SCRIPT">TA Script (VSF Charts)</option>
                  <option value="ONCHAIN_SCRIPT">
                    Onchain Script (BTC & ETH)
                  </option>
                </select>
              </div>
            </div>

            <div>
              <div className="mb-1 flex items-center justify-between">
                <label className="text-xs font-medium text-slate-300">
                  {isEn
                    ? "VSF Engine Code (.ts / .js)"
                    : "VSF Motor Kodu (.ts / .js)"}
                </label>
                <label className="inline-flex items-center gap-1 text-[11px] text-emerald-400 hover:underline cursor-pointer">
                  <FileCode className="size-3.5" />
                  <span>
                    {scriptFile
                      ? scriptFile.name
                      : isEn
                      ? "Load from .ts/.js file"
                      : ".ts/.js dosyasından yükle"}
                  </span>
                  <input
                    type="file"
                    accept=".ts,.tsx,.js,.jsx,.txt"
                    className="hidden"
                    onChange={handleScriptFileChange}
                  />
                </label>
              </div>
              <Textarea
                value={code}
                onChange={(e) => setCode(e.target.value)}
                rows={12}
                className="border-[#1E293B] bg-[#04060B] font-mono text-xs text-slate-100"
                required
              />
            </div>

            {imageFiles.length > 0 && (
              <div className="flex flex-wrap gap-2">
                {imageFiles.map((f, idx) => (
                  <span
                    key={idx}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-[#1E293B] bg-[#0B101B] px-2 py-1 text-xs text-slate-300"
                  >
                    <ImageIcon className="size-3 text-[#1ECB85]" />
                    <span className="max-w-[160px] truncate">{f.name}</span>
                    <button
                      type="button"
                      onClick={() =>
                        setImageFiles((prev) =>
                          prev.filter((_, i) => i !== idx)
                        )
                      }
                      className="text-slate-400 hover:text-rose-400 cursor-pointer"
                    >
                      <X className="size-3" />
                    </button>
                  </span>
                ))}
              </div>
            )}

            {formError && (
              <p className="text-xs font-medium text-rose-400">{formError}</p>
            )}

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setIsAddOpen(false)}
                className="border-[#1E293B] bg-[#0B101B] text-slate-200"
              >
                {isEn ? "Cancel" : "İptal"}
              </Button>
              <Button
                type="submit"
                disabled={isSubmitting}
                className="bg-[#1ECB85] text-[#0C0F16] font-semibold hover:bg-emerald-400 cursor-pointer"
              >
                {isSubmitting && (
                  <Loader2 className="mr-1.5 size-4 animate-spin" />
                )}
                {isEn ? "Save Script" : "Scripti Kaydet"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* EDIT DIALOG */}
      <Dialog open={isEditOpen} onOpenChange={setIsEditOpen}>
        <DialogContent className="max-w-3xl border-[#1E293B] bg-[#070A12] text-slate-100">
          <DialogHeader>
            <DialogTitle>
              {isEn ? "Edit VSF Script" : "VSF Scriptini Düzenle"}
            </DialogTitle>
          </DialogHeader>
          <form onSubmit={handleSaveEdit} className="space-y-4">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div className="sm:col-span-2">
                <label className="mb-1 block text-xs font-medium text-slate-300">
                  {isEn ? "Script Title" : "Script Başlığı"}
                </label>
                <Input
                  value={editTitle}
                  onChange={(e) => setEditTitle(e.target.value)}
                  className="border-[#1E293B] bg-[#0B101B] text-sm"
                  required
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-300">
                  {isEn ? "Type / Language" : "Tür / Dil"}
                </label>
                <div className="flex gap-1.5">
                  <select
                    value={editScriptType}
                    onChange={(e) => setEditScriptType(e.target.value)}
                    className="h-9 flex-1 rounded-md border border-[#1E293B] bg-[#0B101B] px-2 text-xs text-slate-100"
                  >
                    <option value="INDICATOR">INDICATOR</option>
                    <option value="OVERLAY">OVERLAY</option>
                    <option value="STRATEGY">STRATEGY</option>
                  </select>
                  <select
                    value={editLanguage}
                    onChange={(e) => setEditLanguage(e.target.value)}
                    className="h-9 w-20 rounded-md border border-[#1E293B] bg-[#0B101B] px-2 text-xs text-slate-100"
                  >
                    <option value="typescript">TS</option>
                    <option value="javascript">JS</option>
                  </select>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div className="sm:col-span-2">
                <label className="mb-1 block text-xs font-medium text-slate-300">
                  {isEn ? "Description" : "Açıklama"}
                </label>
                <Input
                  value={editDescription}
                  onChange={(e) => setEditDescription(e.target.value)}
                  className="border-[#1E293B] bg-[#0B101B] text-xs"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-300">
                  {isEn ? "Chart Tag" : "Grafik Etiketi"}
                </label>
                <select
                  value={editScriptTag}
                  onChange={(e) =>
                    setEditScriptTag(normalizeScriptTagValue(e.target.value))
                  }
                  className="h-9 w-full rounded-md border border-[#1E293B] bg-[#0B101B] px-2 text-xs text-slate-100"
                >
                  {/* US-252/255: kısıtlı etiket genele açılamaz; yalnız Owner ile Pro arasında değişir */}
                  {editScriptTag === "OWNER_SCRIPT" || editScriptTag === "PRO_SCRIPT" ? (
                    <>
                      <option value="OWNER_SCRIPT">Owner Script (VSF Charts)</option>
                      <option value="PRO_SCRIPT">Pro Script (VSF Charts)</option>
                    </>
                  ) : (
                    <>
                      <option value="TA_SCRIPT">TA Script (VSF Charts)</option>
                      <option value="ONCHAIN_SCRIPT">
                        Onchain Script (BTC & ETH)
                      </option>
                    </>
                  )}
                </select>
              </div>
            </div>

            <div>
              <div className="mb-1 flex items-center justify-between">
                <label className="text-xs font-medium text-slate-300">
                  {isEn ? "VSF Engine Code" : "VSF Motor Kodu"}
                </label>
                <label className="inline-flex items-center gap-1 text-[11px] text-emerald-400 hover:underline cursor-pointer">
                  <FileCode className="size-3.5" />
                  <span>
                    {editScriptFile
                      ? editScriptFile.name
                      : isEn
                      ? "Replace from .ts/.js"
                      : ".ts/.js ile değiştir"}
                  </span>
                  <input
                    type="file"
                    accept=".ts,.tsx,.js,.jsx,.txt"
                    className="hidden"
                    onChange={async (e) => {
                      const f = e.target.files?.[0];
                      if (!f) return;
                      setEditScriptFile(f);
                      try {
                        setEditCode(await f.text());
                      } catch {
                        // ignore
                      }
                    }}
                  />
                </label>
              </div>
              <Textarea
                value={editCode}
                onChange={(e) => setEditCode(e.target.value)}
                rows={12}
                className="border-[#1E293B] bg-[#04060B] font-mono text-xs text-slate-100"
                required
              />
            </div>

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setIsEditOpen(false)}
                className="border-[#1E293B] bg-[#0B101B] text-slate-200"
              >
                {isEn ? "Cancel" : "İptal"}
              </Button>
              <Button
                type="submit"
                disabled={isSavingEdit}
                className="bg-[#1ECB85] text-[#0C0F16] font-semibold hover:bg-emerald-400 cursor-pointer"
              >
                {isSavingEdit && (
                  <Loader2 className="mr-1.5 size-4 animate-spin" />
                )}
                {isEn ? "Save Changes" : "Değişiklikleri Kaydet"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* IMAGE LIGHTBOX */}
      {lightboxOpen &&
        activeScript &&
        activeScript.attachments &&
        activeScript.attachments.length > 0 && (
          <div
            role="dialog"
            aria-modal="true"
            onClick={() => setLightboxOpen(false)}
            className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-black/90 p-4 backdrop-blur-sm"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="mb-3 flex items-center gap-2 rounded-[2px] border border-slate-700 bg-[#0C0F16] px-3 py-1.5"
            >
              <button
                type="button"
                onClick={() => setLightboxZoom((z) => Math.max(0.5, z - 0.25))}
                className="p-1 text-slate-300 hover:text-white cursor-pointer"
              >
                <ZoomOut className="size-4" />
              </button>
              <span className="font-mono text-xs text-slate-300">
                {Math.round(lightboxZoom * 100)}%
              </span>
              <button
                type="button"
                onClick={() => setLightboxZoom((z) => Math.min(3, z + 0.25))}
                className="p-1 text-slate-300 hover:text-white cursor-pointer"
              >
                <ZoomIn className="size-4" />
              </button>
              <button
                type="button"
                onClick={() => setLightboxZoom(1)}
                className="p-1 text-slate-300 hover:text-white cursor-pointer"
              >
                <RotateCcw className="size-4" />
              </button>
              <button
                type="button"
                onClick={() => setLightboxOpen(false)}
                className="ml-2 p-1 text-rose-400 hover:text-rose-300 cursor-pointer"
              >
                <X className="size-4" />
              </button>
            </div>
            <div
              onClick={(e) => e.stopPropagation()}
              className="max-h-[85vh] max-w-[92vw] overflow-auto"
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={
                  activeScript.attachments[
                    Math.min(
                      activeChartIdx,
                      activeScript.attachments.length - 1
                    )
                  ]
                }
                alt={activeScript.title}
                style={{ transform: `scale(${lightboxZoom})` }}
                className="origin-center transition-transform"
              />
            </div>
          </div>
        )}
    </div>
  );
}
