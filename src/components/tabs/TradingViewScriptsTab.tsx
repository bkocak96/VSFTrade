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
  Terminal,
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

export interface TradingViewScript {
  id: string;
  title: string;
  description?: string | null;
  code: string;
  fileUrl?: string | null;
  attachments: string[];
  isFavorite?: boolean;
  createdAt: string;
}

export interface PineMetaBadges {
  version: string;
  scriptType: "INDICATOR" | "STRATEGY";
  overlayMode: "OVERLAY" | "PANE";
  lineCount: number;
}

export interface ParsedPineInput {
  varName: string;
  inputType: string;
  defval: string;
  title: string;
  group: string;
  tooltip?: string;
}

type TvViewMode = "STUDIO" | "GRID";
type CodeStudioTab = "CODE" | "INPUTS";

export function extractPineMetadata(code: string): PineMetaBadges {
  const safeCode = code || "";
  const verMatch = safeCode.match(/\/\/@version\s*=\s*(\d+)/i);
  const version = verMatch ? `v${verMatch[1]}` : "v5";

  const isStrategy = /\bstrategy\s*\(/i.test(safeCode);
  const scriptType: "INDICATOR" | "STRATEGY" = isStrategy
    ? "STRATEGY"
    : "INDICATOR";

  // Extract indicator(...) or strategy(...) header block (supports multi-line)
  const declMatch = safeCode.match(
    /\b(?:indicator|strategy|study)\s*\(([\s\S]*?)\)/i
  );
  const declBody = declMatch ? declMatch[1] : safeCode.slice(0, 600);
  const overlayTrue = /\boverlay\s*=\s*true\b/i.test(declBody);
  const overlayMode: "OVERLAY" | "PANE" = overlayTrue ? "OVERLAY" : "PANE";

  const lineCount = safeCode ? safeCode.split(/\r?\n/).length : 0;

  return {
    version,
    scriptType,
    overlayMode,
    lineCount,
  };
}

function splitTopLevelArgs(argStr: string): string[] {
  const args: string[] = [];
  let current = "";
  let depthParen = 0;
  let depthBracket = 0;
  let inQuote: string | null = null;

  for (let i = 0; i < argStr.length; i++) {
    const ch = argStr[i];
    const prev = i > 0 ? argStr[i - 1] : "";

    if (inQuote) {
      current += ch;
      if (ch === inQuote && prev !== "\\") {
        inQuote = null;
      }
      continue;
    }

    if (ch === '"' || ch === "'") {
      inQuote = ch;
      current += ch;
      continue;
    }

    if (ch === "(") depthParen++;
    else if (ch === ")") depthParen = Math.max(0, depthParen - 1);
    else if (ch === "[") depthBracket++;
    else if (ch === "]") depthBracket = Math.max(0, depthBracket - 1);

    if (ch === "," && depthParen === 0 && depthBracket === 0) {
      args.push(current.trim());
      current = "";
    } else {
      current += ch;
    }
  }

  if (current.trim()) {
    args.push(current.trim());
  }
  return args;
}

function stripSurroundingQuotes(s: string): string {
  const trimmed = s.trim();
  if (
    (trimmed.startsWith('"') && trimmed.endsWith('"')) ||
    (trimmed.startsWith("'") && trimmed.endsWith("'"))
  ) {
    return trimmed.slice(1, -1);
  }
  return trimmed;
}

export function parsePineInputs(code: string): ParsedPineInput[] {
  if (!code) return [];

  // 1. Collect string constants (e.g. string GRP_TF = "1 · Timeframe" or grp_imb = "Imbalance")
  const groupConstMap = new Map<string, string>();
  const constRegex =
    /(?:^|\n)\s*(?:(?:var|const)\s+)?(?:string\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(["'])((?:\\.|(?!\2).)*)\2/g;
  let cm: RegExpExecArray | null;
  while ((cm = constRegex.exec(code)) !== null) {
    groupConstMap.set(cm[1], cm[3]);
  }

  // 2. Scan for input.*(...) or input(...) calls
  const results: ParsedPineInput[] = [];
  const callStartRegex =
    /(?:(?:int|float|bool|string|color)\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=\s*input(?:\.([a-z_]+))?\s*\(/gi;

  let m: RegExpExecArray | null;
  while ((m = callStartRegex.exec(code)) !== null) {
    const varName = m[1];
    const rawSubType = (m[2] || "def").toLowerCase();
    const openParenIdx = m.index + m[0].length - 1;

    // Balance parentheses from openParenIdx
    let depth = 0;
    let inQuote: string | null = null;
    let endIdx = -1;
    for (let i = openParenIdx; i < code.length; i++) {
      const ch = code[i];
      const prev = i > 0 ? code[i - 1] : "";
      if (inQuote) {
        if (ch === inQuote && prev !== "\\") {
          inQuote = null;
        }
        continue;
      }
      if (ch === '"' || ch === "'") {
        inQuote = ch;
        continue;
      }
      if (ch === "(") depth++;
      else if (ch === ")") {
        depth--;
        if (depth === 0) {
          endIdx = i;
          break;
        }
      }
    }

    if (endIdx === -1) continue;
    const argsBody = code.slice(openParenIdx + 1, endIdx);
    const tokens = splitTopLevelArgs(argsBody);

    let defval = "";
    let title = "";
    let group = "General Settings";
    let tooltip: string | undefined;

    const positional: string[] = [];
    for (const tok of tokens) {
      const kvMatch = tok.match(/^([A-Za-z_][A-Za-z0-9_]*)\s*=\s*([\s\S]+)$/);
      if (kvMatch) {
        const key = kvMatch[1].trim();
        const val = kvMatch[2].trim();
        if (key === "defval") {
          defval = stripSurroundingQuotes(val);
        } else if (key === "title") {
          title = stripSurroundingQuotes(val);
        } else if (key === "group") {
          const stripped = stripSurroundingQuotes(val);
          group = groupConstMap.get(stripped) || stripped;
        } else if (key === "tooltip") {
          tooltip = stripSurroundingQuotes(val);
        }
      } else {
        positional.push(tok);
      }
    }

    if (!defval && positional.length > 0) {
      defval = stripSurroundingQuotes(positional[0]);
    }
    if (!title && positional.length > 1) {
      title = stripSurroundingQuotes(positional[1]);
    }
    if (!title) {
      title = varName;
    }

    results.push({
      varName,
      inputType: rawSubType,
      defval: defval.replace(/\s+/g, " ").trim(),
      title,
      group,
      tooltip,
    });
  }

  return results;
}

const PINE_KEYWORDS = new Set([
  "indicator",
  "strategy",
  "library",
  "study",
  "if",
  "else",
  "for",
  "while",
  "switch",
  "var",
  "varip",
  "const",
  "type",
  "method",
  "export",
  "import",
  "true",
  "false",
  "na",
  "and",
  "or",
  "not",
  "int",
  "float",
  "bool",
  "string",
  "color",
  "line",
  "box",
  "label",
  "table",
  "array",
  "matrix",
  "map",
]);

function renderPineCodeTokens(codeLine: string): React.ReactNode[] {
  // Check for full-line directive like //@version=6
  if (/^\s*\/\/@version\s*=\s*\d+/.test(codeLine)) {
    return [
      <span
        key="ver"
        className="text-amber-300 font-bold bg-amber-500/10 px-1.5 py-0.5 rounded"
      >
        {codeLine}
      </span>,
    ];
  }

  // Split line into code part and trailing // comment (outside quotes)
  let commentIdx = -1;
  let inQuote: string | null = null;
  for (let i = 0; i < codeLine.length; i++) {
    const ch = codeLine[i];
    const prev = i > 0 ? codeLine[i - 1] : "";
    if (inQuote) {
      if (ch === inQuote && prev !== "\\") inQuote = null;
      continue;
    }
    if (ch === '"' || ch === "'") {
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
    /("(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*')|(#[0-9A-Fa-f]{6,8}\b)|(\b(?:input|ta|math|str|array|matrix|map|color|line|box|label|table|request|timeframe|syminfo|barstate|strategy|chart|runtime)\.[A-Za-z_][A-Za-z0-9_]*\b)|(\b(?:plot|plotshape|plotchar|plotarrow|plotcandle|plotbar|bgcolor|fill|hline|alert|alertcondition)\b)|(\b[A-Za-z_][A-Za-z0-9_]*\b)|(\b\d+(?:\.\d+)?\b)/g;

  let lastIdx = 0;
  let match: RegExpExecArray | null;
  while ((match = tokenRegex.exec(mainPart)) !== null) {
    if (match.index > lastIdx) {
      nodes.push(mainPart.slice(lastIdx, match.index));
    }
    const tok = match[0];
    if (match[1]) {
      // String literal
      nodes.push(
        <span key={`s-${match.index}`} className="text-amber-300">
          {tok}
        </span>
      );
    } else if (match[2]) {
      // Hex color literal
      nodes.push(
        <span
          key={`hex-${match.index}`}
          className="text-rose-300 font-semibold"
        >
          {tok}
        </span>
      );
    } else if (match[3]) {
      // Namespaced built-in (input.*, ta.*, box.*, line.*, color.*)
      nodes.push(
        <span key={`ns-${match.index}`} className="text-blue-300 font-medium">
          {tok}
        </span>
      );
    } else if (match[4]) {
      // Plot / drawing functions
      nodes.push(
        <span
          key={`pl-${match.index}`}
          className="text-emerald-300 font-semibold"
        >
          {tok}
        </span>
      );
    } else if (match[5]) {
      // Identifier or keyword
      if (PINE_KEYWORDS.has(tok)) {
        nodes.push(
          <span
            key={`kw-${match.index}`}
            className="text-blue-300 font-semibold"
          >
            {tok}
          </span>
        );
      } else {
        nodes.push(
          <span key={`id-${match.index}`} className="text-zinc-100">
            {tok}
          </span>
        );
      }
    } else if (match[6]) {
      // Number literal
      nodes.push(
        <span key={`num-${match.index}`} className="text-orange-300">
          {tok}
        </span>
      );
    }
    lastIdx = tokenRegex.lastIndex;
  }

  if (lastIdx < mainPart.length) {
    nodes.push(mainPart.slice(lastIdx));
  }

  if (commentPart) {
    nodes.push(
      <span key="comment" className="text-zinc-500 italic">
        {commentPart}
      </span>
    );
  }

  return nodes;
}

export function TradingViewScriptsTab() {
  const { isEn } = useLanguage();
  const [scripts, setScripts] = React.useState<TradingViewScript[]>([]);
  const [isLoading, setIsLoading] = React.useState(true);
  const [searchQuery, setSearchQuery] = React.useState("");
  const [viewMode, setViewMode] = React.useState<TvViewMode>("STUDIO");
  const [codeTab, setCodeTab] = React.useState<CodeStudioTab>("CODE");

  const [selectedScriptId, setSelectedScriptId] = React.useState<string>("");
  const [copiedId, setCopiedId] = React.useState<string | null>(null);

  // Interactive Chart Carousel & Lightbox state
  const [activeChartIdx, setActiveChartIdx] = React.useState(0);
  const [isLightboxOpen, setIsLightboxOpen] = React.useState(false);
  const [lightboxZoom, setLightboxZoom] = React.useState<number>(100);
  const [isUpdatingImages, setIsUpdatingImages] = React.useState(false);
  const studioAddImageInputRef = React.useRef<HTMLInputElement | null>(null);

  // Upload New Script Modal state
  const [isAddOpen, setIsAddOpen] = React.useState(false);
  const [isSubmitting, setIsSubmitting] = React.useState(false);
  const [formError, setFormError] = React.useState<string | null>(null);
  const [title, setTitle] = React.useState("");
  const [description, setDescription] = React.useState("");
  const [code, setCode] = React.useState("");
  const [pineFile, setPineFile] = React.useState<File | null>(null);
  const [imageFiles, setImageFiles] = React.useState<File[]>([]);

  // Edit Existing Script Modal state
  const [isEditOpen, setIsEditOpen] = React.useState(false);
  const [editTitle, setEditTitle] = React.useState("");
  const [editDescription, setEditDescription] = React.useState("");
  const [editCode, setEditCode] = React.useState("");
  const [editPineFile, setEditPineFile] = React.useState<File | null>(null);
  const [isSavingEdit, setIsSavingEdit] = React.useState(false);

  const sortScriptsWithFavorites = React.useCallback(
    (list: TradingViewScript[]) => {
      return [...list].sort((a, b) => {
        const favDiff = Number(Boolean(b.isFavorite)) - Number(Boolean(a.isFavorite));
        if (favDiff !== 0) return favDiff;
        return (
          new Date(a.createdAt || 0).getTime() -
          new Date(b.createdAt || 0).getTime()
        );
      });
    },
    []
  );

  const fetchScripts = React.useCallback(async () => {
    setIsLoading(true);
    try {
      const res = await fetch("/api/tv-scripts", { cache: "no-store" });
      if (!res.ok) throw new Error("Failed to fetch scripts");
      const rawData: TradingViewScript[] = await res.json();
      const sorted = sortScriptsWithFavorites(rawData);
      setScripts(sorted);
      if (sorted.length > 0) {
        setSelectedScriptId((prev) =>
          prev && sorted.some((s) => s.id === prev) ? prev : sorted[0].id
        );
      }
    } catch (error) {
      console.error(error);
    } finally {
      setIsLoading(false);
    }
  }, [sortScriptsWithFavorites]);

  React.useEffect(() => {
    fetchScripts();
  }, [fetchScripts]);

  const filteredScripts = React.useMemo(() => {
    const q = searchQuery.toLowerCase().trim();
    const base = !q
      ? scripts
      : scripts.filter(
          (s) =>
            s.title.toLowerCase().includes(q) ||
            (s.description && s.description.toLowerCase().includes(q)) ||
            s.code.toLowerCase().includes(q)
        );
    return sortScriptsWithFavorites(base);
  }, [scripts, searchQuery, sortScriptsWithFavorites]);

  const activeScript = React.useMemo(() => {
    return (
      filteredScripts.find((s) => s.id === selectedScriptId) ??
      scripts.find((s) => s.id === selectedScriptId) ??
      filteredScripts[0] ??
      scripts[0] ??
      null
    );
  }, [filteredScripts, scripts, selectedScriptId]);

  React.useEffect(() => {
    setActiveChartIdx(0);
    setLightboxZoom(100);
  }, [activeScript?.id]);

  const activeScriptMeta = React.useMemo(
    () =>
      activeScript
        ? extractPineMetadata(activeScript.code)
        : {
            version: "v5",
            scriptType: "INDICATOR" as const,
            overlayMode: "PANE" as const,
            lineCount: 0,
          },
    [activeScript]
  );

  const activeScriptInputs = React.useMemo(
    () => (activeScript ? parsePineInputs(activeScript.code) : []),
    [activeScript]
  );

  const groupedInputs = React.useMemo(() => {
    const map = new Map<string, ParsedPineInput[]>();
    for (const inp of activeScriptInputs) {
      const grp = inp.group || "General Settings";
      const list = map.get(grp) || [];
      list.push(inp);
      map.set(grp, list);
    }
    return Array.from(map.entries());
  }, [activeScriptInputs]);

  const activeCodeLines = React.useMemo(
    () => (activeScript?.code ? activeScript.code.split(/\r?\n/) : []),
    [activeScript?.code]
  );

  const handleUploadImagesToExistingScript = React.useCallback(
    async (targetScript: TradingViewScript, filesToUpload: File[]) => {
      if (!filesToUpload.length) return;
      setIsUpdatingImages(true);
      try {
        const formData = new FormData();
        filesToUpload.forEach((f) => formData.append("files", f));
        const res = await fetch(`/api/tv-scripts/${targetScript.id}`, {
          method: "PATCH",
          body: formData,
        });
        if (!res.ok) throw new Error("Failed to upload images");
        const updated: TradingViewScript = await res.json();
        setScripts((prev) =>
          sortScriptsWithFavorites(
            prev.map((s) => (s.id === updated.id ? updated : s))
          )
        );
        if (updated.attachments?.length > 0) {
          setActiveChartIdx(updated.attachments.length - 1);
        }
      } catch (err) {
        console.error("Error uploading screenshots:", err);
      } finally {
        setIsUpdatingImages(false);
      }
    },
    [sortScriptsWithFavorites]
  );

  const handleRemoveExistingImage = async (
    targetScript: TradingViewScript,
    removeIdx: number
  ) => {
    setIsUpdatingImages(true);
    try {
      const nextAttachments = (targetScript.attachments || []).filter(
        (_, i) => i !== removeIdx
      );
      const res = await fetch(`/api/tv-scripts/${targetScript.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ attachments: nextAttachments }),
      });
      if (!res.ok) throw new Error("Failed to remove image");
      const updated: TradingViewScript = await res.json();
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

  // Clipboard paste support (Add Modal OR directly in Pine Studio)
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
            const file = new File(
              [blob],
              `script-preview-${Date.now()}-${i}.${ext}`,
              { type: blob.type }
            );
            pastedImages.push(file);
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
        handleUploadImagesToExistingScript(activeScript, pastedImages);
      }
    };

    window.addEventListener("paste", handlePaste);
    return () => window.removeEventListener("paste", handlePaste);
  }, [
    isAddOpen,
    isEditOpen,
    viewMode,
    activeScript,
    handleUploadImagesToExistingScript,
  ]);

  const handleToggleFavorite = async (
    script: TradingViewScript,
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
      const res = await fetch(`/api/tv-scripts/${script.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ isFavorite: nextFav }),
      });
      if (!res.ok) throw new Error("Failed to toggle favorite");
      const updated: TradingViewScript = await res.json();
      setScripts((prev) =>
        sortScriptsWithFavorites(
          prev.map((s) => (s.id === updated.id ? updated : s))
        )
      );
    } catch (err) {
      console.error("Failed to toggle script favorite:", err);
    }
  };

  const handleOpenEditScript = (script: TradingViewScript) => {
    setEditTitle(script.title);
    setEditDescription(script.description ?? "");
    setEditCode(script.code);
    setEditPineFile(null);
    setIsEditOpen(true);
  };

  const handleSaveScriptEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeScript || !editTitle.trim() || !editCode.trim()) return;
    setIsSavingEdit(true);
    try {
      if (editPineFile) {
        const formData = new FormData();
        formData.append("title", editTitle.trim());
        formData.append("description", editDescription.trim());
        formData.append("code", editCode);
        formData.append("pineFile", editPineFile);
        const res = await fetch(`/api/tv-scripts/${activeScript.id}`, {
          method: "PATCH",
          body: formData,
        });
        if (!res.ok) throw new Error("Failed to update script");
        const updated: TradingViewScript = await res.json();
        setScripts((prev) =>
          sortScriptsWithFavorites(
            prev.map((s) => (s.id === updated.id ? updated : s))
          )
        );
      } else {
        const res = await fetch(`/api/tv-scripts/${activeScript.id}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            title: editTitle.trim(),
            description: editDescription.trim() || null,
            code: editCode,
          }),
        });
        if (!res.ok) throw new Error("Failed to update script");
        const updated: TradingViewScript = await res.json();
        setScripts((prev) =>
          sortScriptsWithFavorites(
            prev.map((s) => (s.id === updated.id ? updated : s))
          )
        );
      }
      setIsEditOpen(false);
    } catch (err) {
      console.error("Failed to update script:", err);
    } finally {
      setIsSavingEdit(false);
    }
  };

  const handlePineFileChange = async (
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setPineFile(file);
    if (!title.trim()) {
      setTitle(file.name.replace(/\.(pine|txt)$/i, ""));
    }
    try {
      const text = await file.text();
      setCode(text);
    } catch (err) {
      console.error(err);
    }
  };

  const handleImageFilesChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files.length > 0) {
      const added = Array.from(e.target.files);
      setImageFiles((prev) => [...prev, ...added]);
    }
  };

  const removeImageFile = (idx: number) => {
    setImageFiles((prev) => prev.filter((_, i) => i !== idx));
  };

  const resetForm = () => {
    setTitle("");
    setDescription("");
    setCode("");
    setPineFile(null);
    setImageFiles([]);
    setFormError(null);
  };

  const handleCreateScript = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    if (!title.trim()) {
      setFormError(
        isEn ? "Please enter a script title." : "Lütfen script başlığı girin."
      );
      return;
    }
    if (!code.trim() && !pineFile) {
      setFormError(
        isEn
          ? "Please paste Pine Script code or select a .pine file."
          : "Lütfen Pine Script kodunu yapıştırın veya .pine dosyası seçin."
      );
      return;
    }

    setIsSubmitting(true);
    try {
      const formData = new FormData();
      formData.append("title", title.trim());
      if (description.trim()) {
        formData.append("description", description.trim());
      }
      formData.append("code", code);
      if (pineFile) {
        formData.append("pineFile", pineFile);
      }
      imageFiles.forEach((img) => {
        formData.append("files", img);
      });

      const res = await fetch("/api/tv-scripts", {
        method: "POST",
        body: formData,
      });

      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(
          err.error ||
            (isEn ? "Failed to save script" : "Script kaydedilemedi")
        );
      }

      const created: TradingViewScript = await res.json();
      resetForm();
      setIsAddOpen(false);
      await fetchScripts();
      setSelectedScriptId(created.id);
      setViewMode("STUDIO");
    } catch (error: any) {
      setFormError(
        error.message || (isEn ? "An error occurred" : "Bir hata oluştu")
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleCopyCode = async (script: TradingViewScript) => {
    try {
      await navigator.clipboard.writeText(script.code);
      setCopiedId(script.id);
      setTimeout(() => {
        setCopiedId((prev) => (prev === script.id ? null : prev));
      }, 2000);
    } catch (err) {
      console.error("Failed to copy code:", err);
    }
  };

  const handleDownloadPine = (script: TradingViewScript) => {
    const blob = new Blob([script.code], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `${script.title.replace(/[^a-zA-Z0-9_-]/g, "_")}.pine`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const handleDeleteScript = async (id: string) => {
    try {
      const res = await fetch(`/api/tv-scripts/${id}`, { method: "DELETE" });
      if (!res.ok) throw new Error("Failed to delete");
      setScripts((prev) => {
        const remaining = prev.filter((s) => s.id !== id);
        if (selectedScriptId === id) {
          setSelectedScriptId(remaining[0]?.id ?? "");
        }
        return remaining;
      });
    } catch (err) {
      console.error("Failed to delete script:", err);
    }
  };

  const activeAttachments = activeScript?.attachments ?? [];
  const activeChartUrl =
    activeAttachments[activeChartIdx] ?? activeAttachments[0] ?? null;

  return (
    <div className="space-y-5">
      {/* Top Studio Header & Controls */}
      <div className="flex flex-col lg:flex-row justify-between items-start lg:items-center gap-4 border-b border-zinc-800/80 pb-4">
        <div>
          <h2 className="text-xl font-bold tracking-tight text-zinc-100 flex items-center gap-2.5">
            <Code2 className="h-5 w-5 text-emerald-400" />
            <span>TradingView Pine Studio</span>
            <Badge className="bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 font-mono text-xs">
              {scripts.length}
            </Badge>
          </h2>
          <p className="text-xs text-zinc-400 mt-1">
            {isEn
              ? "Split-screen PineScript v5/v6 IDE studio, automatic input parameter inspector, and interactive chart showcase."
              : "Bölünmüş ekran PineScript v5/v6 kod stüdyosu, otomatik parametre ayrıştırıcı ve interaktif grafik vitrini."}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 w-full lg:w-auto">
          <div className="relative flex-1 sm:w-64">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-zinc-500" />
            <Input
              placeholder={
                isEn
                  ? "Search script, input, or code..."
                  : "Script, parametre veya kod ara..."
              }
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="pl-9 pr-7 bg-[#0d0f14] border-zinc-800/90 text-zinc-100 h-9 text-xs rounded-full focus-visible:border-emerald-500/60"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery("")}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-zinc-500 hover:text-zinc-300 cursor-pointer"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          {/* View Switcher: Pine Studio vs Card Grid */}
          <div className="inline-flex items-center rounded-full border border-zinc-800 bg-[#090b10] p-0.5">
            <button
              type="button"
              onClick={() => setViewMode("STUDIO")}
              className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-medium transition-all cursor-pointer ${
                viewMode === "STUDIO"
                  ? "bg-emerald-500 text-zinc-950 font-semibold shadow-sm"
                  : "text-zinc-400 hover:text-zinc-200"
              }`}
            >
              <Terminal className="h-3.5 w-3.5" />
              <span>Pine Studio</span>
            </button>
            <button
              type="button"
              onClick={() => setViewMode("GRID")}
              className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-medium transition-all cursor-pointer ${
                viewMode === "GRID"
                  ? "bg-emerald-500 text-zinc-950 font-semibold shadow-sm"
                  : "text-zinc-400 hover:text-zinc-200"
              }`}
            >
              <LayoutGrid className="h-3.5 w-3.5" />
              <span>{isEn ? "Card Grid" : "Kart Vitrini"}</span>
            </button>
          </div>

          <Button
            onClick={() => setIsAddOpen(true)}
            className="rounded-full bg-emerald-500 hover:bg-emerald-400 text-zinc-950 font-semibold h-9 px-4 shadow-[0_0_20px_rgba(16,185,129,0.25)] cursor-pointer"
          >
            <Plus className="mr-1.5 h-4 w-4 stroke-[2.5]" />
            {isEn ? "Upload Script" : "Script Yükle"}
          </Button>
        </div>
      </div>

      {/* Main Content Area */}
      {isLoading ? (
        <div className="py-20 flex flex-col items-center justify-center text-zinc-400 gap-2">
          <Loader2 className="h-6 w-6 animate-spin text-emerald-400" />
          <span className="text-sm">
            {isEn
              ? "Loading TradingView Pine Studio..."
              : "TradingView Pine Studio yükleniyor..."}
          </span>
        </div>
      ) : filteredScripts.length === 0 ? (
        <div className="py-16 text-center border border-dashed border-zinc-800 rounded-2xl bg-[#0d1017]/60 space-y-3">
          <FileCode className="h-10 w-10 text-emerald-400/50 mx-auto" />
          <div className="text-zinc-300 font-medium">
            {isEn
              ? "No TradingView Scripts found"
              : "Eşleşen TradingView Script bulunamadı"}
          </div>
          <p className="text-xs text-zinc-500 max-w-md mx-auto">
            {isEn
              ? 'Use the "Upload Script" button at the top right to add your own Pine Script files and indicator screenshots.'
              : "Sağ üstteki “Script Yükle” butonunu kullanarak kendi Pine Script dosyalarınızı ve indikatör görsellerinizi ekleyebilirsiniz."}
          </p>
        </div>
      ) : viewMode === "STUDIO" && activeScript ? (
        /* SPLIT-SCREEN PINE STUDIO WORKSPACE */
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* Left Panel: Script Explorer & Favorites */}
          <div className="lg:col-span-4 xl:col-span-3 flex flex-col rounded-2xl border border-zinc-800/90 bg-[#0c0e13]/95 overflow-hidden shadow-2xl lg:sticky lg:top-4 max-h-[calc(100vh-120px)]">
            <div className="px-4 py-3 bg-[#11141c] border-b border-zinc-800/80 flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-wider text-zinc-300 flex items-center gap-1.5">
                <Layers className="h-3.5 w-3.5 text-emerald-400" />
                {isEn ? "Script Explorer" : "Script Gezgini"}
              </span>
              <span className="font-mono text-[11px] text-zinc-400">
                {filteredScripts.length} {isEn ? "scripts" : "script"}
              </span>
            </div>

            <div className="flex-1 overflow-y-auto p-2.5 space-y-1.5">
              {filteredScripts.map((script) => {
                const isSelected = activeScript.id === script.id;
                const meta = extractPineMetadata(script.code);
                const imgCount = script.attachments?.length ?? 0;

                return (
                  <div
                    key={script.id}
                    onClick={() => setSelectedScriptId(script.id)}
                    className={`group relative rounded-xl border p-3 transition-all cursor-pointer ${
                      isSelected
                        ? "border-emerald-500/50 bg-emerald-500/10 shadow-[0_0_20px_rgba(16,185,129,0.1)]"
                        : "border-zinc-800/80 bg-[#0f131b]/80 hover:border-zinc-700 hover:bg-[#131822]"
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5">
                          <h4
                            className={`text-xs sm:text-sm font-semibold leading-snug line-clamp-1 ${
                              isSelected
                                ? "text-emerald-300"
                                : "text-zinc-100 group-hover:text-white"
                            }`}
                          >
                            {script.title}
                          </h4>
                        </div>
                        {script.description && (
                          <p className="text-[11px] text-zinc-400 line-clamp-1 mt-0.5">
                            {script.description}
                          </p>
                        )}
                      </div>

                      <button
                        type="button"
                        onClick={(e) => handleToggleFavorite(script, e)}
                        title={
                          script.isFavorite
                            ? isEn
                              ? "Unpin favorite"
                              : "Favorilerden çıkar"
                            : isEn
                            ? "Pin to top"
                            : "En üste sabitle (Favori)"
                        }
                        className={`p-1 rounded-md transition-colors cursor-pointer shrink-0 ${
                          script.isFavorite
                            ? "text-amber-400"
                            : "text-zinc-500 hover:text-amber-300"
                        }`}
                      >
                        <Star
                          className={`h-3.5 w-3.5 ${
                            script.isFavorite ? "fill-amber-400" : ""
                          }`}
                        />
                      </button>
                    </div>

                    {/* Auto-parsed Pine Meta Badges */}
                    <div className="flex flex-wrap items-center gap-1.5 mt-2.5">
                      <span className="rounded bg-amber-500/15 border border-amber-500/30 px-1.5 py-0 font-mono text-[10px] font-semibold text-amber-300">
                        {meta.version}
                      </span>
                      <span
                        className={`rounded px-1.5 py-0 font-mono text-[10px] font-semibold border ${
                          meta.scriptType === "STRATEGY"
                            ? "bg-blue-500/15 border-blue-500/30 text-blue-300"
                            : "bg-blue-500/15 border-blue-500/30 text-blue-300"
                        }`}
                      >
                        {meta.scriptType}
                      </span>
                      <span className="rounded bg-zinc-800/90 border border-zinc-700 px-1.5 py-0 font-mono text-[10px] text-zinc-300">
                        {meta.overlayMode}
                      </span>
                      <span className="rounded bg-emerald-500/10 border border-emerald-500/25 px-1.5 py-0 font-mono text-[10px] text-emerald-300">
                        {meta.lineCount}L
                      </span>
                      {imgCount > 0 && (
                        <span className="inline-flex items-center gap-0.5 rounded bg-zinc-900 border border-zinc-700 px-1.5 py-0 font-mono text-[10px] text-zinc-300">
                          <ImageIcon className="h-2.5 w-2.5 text-emerald-400" />
                          {imgCount}
                        </span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Right Panel: Active Script Studio Workspace */}
          <div className="lg:col-span-8 xl:col-span-9 flex flex-col rounded-2xl border border-zinc-800/90 bg-[#0c0e13]/95 overflow-hidden shadow-2xl space-y-5 p-4 sm:p-6">
            {/* Active Script Studio Header */}
            <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 pb-4 border-b border-zinc-800/80">
              <div className="space-y-2 min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge
                    variant="outline"
                    className="border-amber-500/40 bg-amber-500/15 text-amber-300 font-mono text-[11px] font-bold"
                  >
                    Pine {activeScriptMeta.version}
                  </Badge>
                  <Badge
                    variant="outline"
                    className={
                      activeScriptMeta.scriptType === "STRATEGY"
                        ? "border-blue-500/40 bg-blue-500/15 text-blue-300 font-mono text-[11px]"
                        : "border-blue-500/40 bg-blue-500/15 text-blue-300 font-mono text-[11px]"
                    }
                  >
                    {activeScriptMeta.scriptType}
                  </Badge>
                  <Badge
                    variant="outline"
                    className="border-zinc-700 bg-zinc-900 text-zinc-300 font-mono text-[11px]"
                  >
                    {activeScriptMeta.overlayMode}
                  </Badge>
                  <Badge
                    variant="outline"
                    className="border-emerald-500/35 bg-emerald-500/10 text-emerald-300 font-mono text-[11px]"
                  >
                    {activeScriptMeta.lineCount} {isEn ? "lines" : "satır"}
                  </Badge>
                  <Badge
                    variant="outline"
                    className="border-emerald-500/35 bg-emerald-500/10 text-emerald-300 font-mono text-[11px]"
                  >
                    {activeScriptInputs.length} {isEn ? "inputs" : "parametre"}
                  </Badge>
                </div>

                <h3 className="text-lg sm:text-xl font-bold text-white leading-snug break-words">
                  {activeScript.title}
                </h3>

                {activeScript.description && (
                  <p className="text-xs sm:text-sm text-zinc-300/90 leading-relaxed whitespace-pre-wrap bg-[#090b10] border border-zinc-800/80 rounded-xl p-3">
                    {activeScript.description}
                  </p>
                )}
              </div>

              {/* Studio Action Toolbar */}
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => handleToggleFavorite(activeScript)}
                  className={`h-8 px-2.5 text-xs cursor-pointer ${
                    activeScript.isFavorite
                      ? "border-amber-500/50 bg-amber-500/15 text-amber-300 hover:bg-amber-500/25"
                      : "border-zinc-700 bg-zinc-900 text-zinc-300 hover:text-amber-300"
                  }`}
                >
                  <Star
                    className={`h-3.5 w-3.5 mr-1 ${
                      activeScript.isFavorite
                        ? "fill-amber-400 text-amber-400"
                        : ""
                    }`}
                  />
                  {activeScript.isFavorite
                    ? isEn
                      ? "Pinned"
                      : "Sabitlendi"
                    : isEn
                    ? "Pin"
                    : "Sabitle"}
                </Button>

                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => handleOpenEditScript(activeScript)}
                  className="h-8 px-3 text-xs border-emerald-500/40 bg-emerald-500/10 text-emerald-300 hover:bg-emerald-500/20 cursor-pointer"
                >
                  <Pencil className="h-3.5 w-3.5 mr-1" />
                  {isEn ? "Edit Script" : "Scripti Düzenle"}
                </Button>

                <Button
                  type="button"
                  size="sm"
                  onClick={() => handleCopyCode(activeScript)}
                  className="h-8 px-3 text-xs bg-emerald-500 hover:bg-emerald-400 text-zinc-950 font-semibold cursor-pointer"
                >
                  {copiedId === activeScript.id ? (
                    <>
                      <Check className="h-3.5 w-3.5 mr-1" />
                      {isEn ? "Copied" : "Kopyalandı"}
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5 mr-1" />
                      {isEn ? "Copy Code" : "Kodu Kopyala"}
                    </>
                  )}
                </Button>

                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => handleDownloadPine(activeScript)}
                  className="h-8 px-2.5 text-xs border-zinc-700 bg-zinc-900 text-zinc-200 hover:bg-zinc-800 cursor-pointer"
                >
                  <Download className="h-3.5 w-3.5 mr-1 text-emerald-400" />
                  .pine
                </Button>

                <AlertDialog>
                  <AlertDialogTrigger
                    className="inline-flex items-center justify-center rounded-lg h-8 w-8 border border-zinc-800 bg-zinc-900/90 text-zinc-400 hover:text-rose-400 hover:border-rose-500/40 transition-colors cursor-pointer"
                    title={isEn ? "Delete script" : "Scripti sil"}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </AlertDialogTrigger>
                  <AlertDialogContent className="bg-[#0e1117] border-zinc-800 text-zinc-100">
                    <AlertDialogHeader>
                      <AlertDialogTitle>
                        {isEn ? "Delete Script" : "Scripti Sil"}
                      </AlertDialogTitle>
                      <AlertDialogDescription className="text-zinc-400">
                        {isEn
                          ? `Are you sure you want to delete "${activeScript.title}"?`
                          : `“${activeScript.title}” scriptini silmek istediğinize emin misiniz?`}
                      </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                      <AlertDialogCancel className="bg-zinc-900 border-zinc-700 text-zinc-300 cursor-pointer">
                        {isEn ? "Cancel" : "İptal"}
                      </AlertDialogCancel>
                      <AlertDialogAction
                        onClick={() => handleDeleteScript(activeScript.id)}
                        className="bg-rose-600 hover:bg-rose-500 text-white cursor-pointer"
                      >
                        {isEn ? "Delete" : "Sil"}
                      </AlertDialogAction>
                    </AlertDialogFooter>
                  </AlertDialogContent>
                </AlertDialog>
              </div>
            </div>

            {/* Top Section: Interactive Indicator / Chart Showcase */}
            <div className="rounded-xl border border-zinc-800/90 bg-[#080a0f] overflow-hidden">
              <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 bg-[#10141d] border-b border-zinc-800/80">
                <div className="flex items-center gap-2">
                  <ImageIcon className="h-4 w-4 text-emerald-400" />
                  <span className="text-xs font-semibold text-zinc-200">
                    {isEn
                      ? "Indicator Chart Showcase"
                      : "İndikatör Grafik Vitrini"}
                  </span>
                  {activeAttachments.length > 0 && (
                    <Badge
                      variant="outline"
                      className="border-emerald-500/40 bg-emerald-500/15 text-emerald-300 font-mono text-[10px]"
                    >
                      {activeChartIdx + 1} / {activeAttachments.length}
                    </Badge>
                  )}
                </div>

                <div className="flex items-center gap-2">
                  <input
                    ref={studioAddImageInputRef}
                    type="file"
                    accept="image/*"
                    multiple
                    className="hidden"
                    onChange={(e) => {
                      if (e.target.files && e.target.files.length > 0) {
                        handleUploadImagesToExistingScript(
                          activeScript,
                          Array.from(e.target.files)
                        );
                        e.target.value = "";
                      }
                    }}
                  />
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={isUpdatingImages}
                    onClick={() => studioAddImageInputRef.current?.click()}
                    className="h-7 px-2.5 text-[11px] border-emerald-500/40 bg-emerald-500/10 text-emerald-300 hover:bg-emerald-500/20 cursor-pointer"
                  >
                    {isUpdatingImages ? (
                      <Loader2 className="h-3 w-3 mr-1 animate-spin" />
                    ) : (
                      <Plus className="h-3 w-3 mr-1" />
                    )}
                    {isEn
                      ? "Add Screenshot (Ctrl+V)"
                      : "Görsel Ekle (Ctrl+V)"}
                  </Button>

                  {activeChartUrl && (
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => {
                        setLightboxZoom(100);
                        setIsLightboxOpen(true);
                      }}
                      className="h-7 px-2.5 text-[11px] border-zinc-700 bg-zinc-900 text-zinc-200 hover:bg-zinc-800 cursor-pointer"
                    >
                      <ZoomIn className="h-3.5 w-3.5 mr-1 text-emerald-400" />
                      {isEn ? "Full Zoom" : "Tam Ekran & Zoom"}
                    </Button>
                  )}
                </div>
              </div>

              {activeChartUrl ? (
                <div className="p-3 sm:p-4 space-y-3">
                  <div className="relative group/stage flex items-center justify-center rounded-xl border border-zinc-800/80 bg-[#05070a] p-2 min-h-[240px]">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={activeChartUrl}
                      alt={`${activeScript.title} preview ${
                        activeChartIdx + 1
                      }`}
                      onClick={() => {
                        setLightboxZoom(100);
                        setIsLightboxOpen(true);
                      }}
                      className="w-full h-auto max-h-[54vh] object-contain rounded-lg cursor-zoom-in"
                    />

                    <button
                      type="button"
                      disabled={isUpdatingImages}
                      onClick={() =>
                        handleRemoveExistingImage(activeScript, activeChartIdx)
                      }
                      title={isEn ? "Remove image" : "Görseli kaldır"}
                      className="absolute top-3 right-3 inline-flex items-center justify-center rounded-lg bg-black/80 border border-zinc-700 p-1.5 text-zinc-400 hover:text-rose-400 hover:border-rose-500/50 opacity-0 group-hover/stage:opacity-100 transition-opacity cursor-pointer"
                    >
                      <X className="h-4 w-4" />
                    </button>

                    {activeAttachments.length > 1 && (
                      <>
                        <button
                          type="button"
                          onClick={() =>
                            setActiveChartIdx((prev) =>
                              prev > 0
                                ? prev - 1
                                : activeAttachments.length - 1
                            )
                          }
                          className="absolute left-3 top-1/2 -translate-y-1/2 inline-flex h-9 w-9 items-center justify-center rounded-full bg-black/80 border border-zinc-700 text-zinc-200 hover:border-emerald-500 hover:text-emerald-300 cursor-pointer shadow-lg"
                        >
                          <ChevronLeft className="h-5 w-5" />
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setActiveChartIdx((prev) =>
                              prev < activeAttachments.length - 1
                                ? prev + 1
                                : 0
                            )
                          }
                          className="absolute right-3 top-1/2 -translate-y-1/2 inline-flex h-9 w-9 items-center justify-center rounded-full bg-black/80 border border-zinc-700 text-zinc-200 hover:border-emerald-500 hover:text-emerald-300 cursor-pointer shadow-lg"
                        >
                          <ChevronRight className="h-5 w-5" />
                        </button>
                      </>
                    )}
                  </div>

                  {/* Thumbnail Strip */}
                  {activeAttachments.length > 1 && (
                    <div className="flex items-center gap-2.5 overflow-x-auto pb-1">
                      {activeAttachments.map((imgUrl, idx) => {
                        const isThumbActive = idx === activeChartIdx;
                        return (
                          <button
                            key={`${imgUrl}-${idx}`}
                            type="button"
                            onClick={() => setActiveChartIdx(idx)}
                            className={`relative h-16 w-28 shrink-0 rounded-lg overflow-hidden border-2 transition-all cursor-pointer ${
                              isThumbActive
                                ? "border-emerald-400 ring-2 ring-emerald-500/30"
                                : "border-zinc-800 opacity-65 hover:opacity-100"
                            }`}
                          >
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img
                              src={imgUrl}
                              alt={`Preview ${idx + 1}`}
                              className="h-full w-full object-cover"
                            />
                            <span className="absolute bottom-1 right-1 rounded bg-black/80 px-1.5 py-0 font-mono text-[9px] text-zinc-200">
                              #{idx + 1}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              ) : (
                <div
                  onClick={() => studioAddImageInputRef.current?.click()}
                  className="m-4 rounded-xl border border-dashed border-zinc-800 bg-[#090b10]/60 py-6 px-4 text-center text-xs text-zinc-500 hover:border-emerald-500/40 hover:text-zinc-300 transition-colors cursor-pointer"
                >
                  {isEn
                    ? "No chart screenshots attached yet. Click here or press Ctrl+V to paste directly."
                    : "Henüz grafik ekran görüntüsü eklenmemiş. Görsel seçmek için tıklayın veya doğrudan Ctrl+V ile yapıştırın."}
                </div>
              )}
            </div>

            {/* Bottom Section: Tabbed Code Studio (Pine Code vs Inputs Summary) */}
            <div className="rounded-xl border border-zinc-800/90 bg-[#07090d] overflow-hidden">
              <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 bg-[#10141d] border-b border-zinc-800/90">
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setCodeTab("CODE")}
                    className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-all cursor-pointer ${
                      codeTab === "CODE"
                        ? "bg-emerald-500/20 border border-emerald-500/40 text-emerald-300"
                        : "text-zinc-400 hover:text-zinc-200 border border-transparent"
                    }`}
                  >
                    <Terminal className="h-3.5 w-3.5" />
                    <span>
                      {isEn ? "PineScript Code" : "Pine Kodu"} (
                      {activeScriptMeta.lineCount})
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setCodeTab("INPUTS")}
                    className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-all cursor-pointer ${
                      codeTab === "INPUTS"
                        ? "bg-emerald-500/20 border border-emerald-500/40 text-emerald-300"
                        : "text-zinc-400 hover:text-zinc-200 border border-transparent"
                    }`}
                  >
                    <Sliders className="h-3.5 w-3.5" />
                    <span>
                      {isEn
                        ? "Parameters / Inputs Summary"
                        : "Parametreler / Inputs Özeti"}{" "}
                      ({activeScriptInputs.length})
                    </span>
                  </button>
                </div>

                <div className="flex items-center gap-2">
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => handleCopyCode(activeScript)}
                    className="h-7 px-2.5 text-[11px] border-emerald-500/40 bg-emerald-500/10 text-emerald-300 hover:bg-emerald-500/20 cursor-pointer"
                  >
                    {copiedId === activeScript.id ? (
                      <>
                        <Check className="h-3 w-3 mr-1" />
                        {isEn ? "Copied" : "Kopyalandı"}
                      </>
                    ) : (
                      <>
                        <Copy className="h-3 w-3 mr-1" />
                        {isEn ? "Copy Code" : "Kodu Kopyala"}
                      </>
                    )}
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => handleDownloadPine(activeScript)}
                    className="h-7 px-2.5 text-[11px] border-zinc-700 bg-zinc-900 text-zinc-200 hover:bg-zinc-800 cursor-pointer"
                  >
                    <Download className="h-3 w-3 mr-1 text-emerald-400" />
                    {isEn ? "Download .pine" : ".pine İndir"}
                  </Button>
                </div>
              </div>

              {codeTab === "CODE" ? (
                /* Line-Numbered & Syntax-Highlighted PineScript IDE View */
                <div className="max-h-[540px] overflow-auto font-mono text-xs leading-relaxed select-text">
                  <table className="w-full border-collapse">
                    <tbody>
                      {activeCodeLines.map((lineText, idx) => (
                        <tr
                          key={idx}
                          className="hover:bg-zinc-800/30 transition-colors"
                        >
                          <td className="select-none w-12 px-3 py-0.5 text-right text-[11px] text-zinc-600 bg-[#05070a] border-r border-zinc-800/80 align-top">
                            {idx + 1}
                          </td>
                          <td className="px-4 py-0.5 whitespace-pre text-zinc-200 align-top">
                            {renderPineCodeTokens(lineText)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                /* Automatically Parsed Inputs / Parameters Summary View */
                <div className="p-4 max-h-[540px] overflow-y-auto space-y-4">
                  {groupedInputs.length === 0 ? (
                    <div className="py-10 text-center text-xs text-zinc-500">
                      {isEn
                        ? "This script does not define any user-configurable input.* parameters."
                        : "Bu script içerisinde kullanıcı tarafından değiştirilebilir input.* parametresi tanımlanmamış."}
                    </div>
                  ) : (
                    groupedInputs.map(([groupName, groupItems]) => (
                      <div
                        key={groupName}
                        className="rounded-xl border border-zinc-800/90 bg-[#0b0e15] overflow-hidden"
                      >
                        <div className="px-4 py-2 bg-[#121722] border-b border-zinc-800/80 flex items-center justify-between">
                          <span className="text-xs font-semibold text-emerald-300">
                            {groupName}
                          </span>
                          <Badge
                            variant="outline"
                            className="border-zinc-700 bg-zinc-900 text-zinc-400 font-mono text-[10px]"
                          >
                            {groupItems.length}
                          </Badge>
                        </div>
                        <div className="divide-y divide-zinc-800/60">
                          {groupItems.map((item, i) => (
                            <div
                              key={`${item.varName}-${i}`}
                              className="px-4 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 hover:bg-zinc-800/20"
                            >
                              <div className="min-w-0 flex-1">
                                <div className="flex items-center gap-2">
                                  <span className="text-xs font-semibold text-zinc-100">
                                    {item.title}
                                  </span>
                                  <code className="rounded bg-zinc-900 border border-zinc-800 px-1.5 py-0 font-mono text-[10px] text-zinc-400">
                                    {item.varName}
                                  </code>
                                </div>
                                {item.tooltip && (
                                  <p className="text-[11px] text-zinc-400 mt-0.5 line-clamp-2">
                                    {item.tooltip}
                                  </p>
                                )}
                              </div>

                              <div className="flex items-center gap-2 shrink-0">
                                <Badge
                                  variant="outline"
                                  className="border-blue-500/30 bg-blue-500/10 text-blue-300 font-mono text-[10px] uppercase"
                                >
                                  {item.inputType}
                                </Badge>
                                <span className="rounded-md bg-emerald-500/15 border border-emerald-500/30 px-2.5 py-0.5 font-mono text-xs font-semibold text-emerald-300">
                                  {item.defval || "—"}
                                </span>
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    ))
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      ) : (
        /* 3-COLUMN CARD SHOWCASE GRID VIEW */
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {filteredScripts.map((script) => {
            const firstImage = script.attachments?.[0];
            const meta = extractPineMetadata(script.code);
            const inputsCount = parsePineInputs(script.code).length;

            return (
              <div
                key={script.id}
                onClick={() => {
                  setSelectedScriptId(script.id);
                  setViewMode("STUDIO");
                }}
                className="group relative flex flex-col justify-between rounded-xl border border-zinc-800/90 bg-[#0d1017]/90 hover:bg-[#11151f] hover:border-emerald-500/40 transition-all duration-200 overflow-hidden shadow-lg cursor-pointer"
              >
                <div>
                  {firstImage ? (
                    <div className="relative h-44 w-full bg-[#07090d] border-b border-zinc-800/80 overflow-hidden">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={firstImage}
                        alt={script.title}
                        className="w-full h-full object-cover object-center brightness-90 contrast-95 group-hover:brightness-100 group-hover:scale-[1.03] transition-all duration-300"
                      />
                      <div className="absolute inset-0 bg-gradient-to-t from-[#0d1017] via-transparent to-transparent opacity-80" />
                      {script.attachments.length > 1 && (
                        <Badge className="absolute top-2.5 right-2.5 bg-black/75 text-emerald-300 border border-emerald-500/30 text-[11px]">
                          +{script.attachments.length}{" "}
                          {isEn ? "Images" : "Görsel"}
                        </Badge>
                      )}
                    </div>
                  ) : (
                    <div className="h-32 w-full bg-[#07090d] border-b border-zinc-800/80 p-3 overflow-hidden relative">
                      <pre className="text-[10px] font-mono text-emerald-300/60 leading-relaxed select-none overflow-hidden">
                        {script.code.slice(0, 320)}
                      </pre>
                      <div className="absolute inset-0 bg-gradient-to-t from-[#0d1017] via-[#0d1017]/30 to-transparent" />
                    </div>
                  )}

                  <div className="p-4 space-y-2.5">
                    <div className="flex items-start justify-between gap-2">
                      <h3
                        className="font-semibold text-base text-zinc-100 group-hover:text-emerald-300 transition-colors line-clamp-1"
                        title={script.title}
                      >
                        {script.title}
                      </h3>

                      <button
                        type="button"
                        onClick={(e) => handleToggleFavorite(script, e)}
                        className={`p-1 rounded-md transition-colors cursor-pointer shrink-0 ${
                          script.isFavorite
                            ? "text-amber-400"
                            : "text-zinc-500 hover:text-amber-300"
                        }`}
                      >
                        <Star
                          className={`h-4 w-4 ${
                            script.isFavorite ? "fill-amber-400" : ""
                          }`}
                        />
                      </button>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5">
                      <Badge
                        variant="outline"
                        className="border-amber-500/35 bg-amber-500/10 text-amber-300 text-[10px] font-mono"
                      >
                        {meta.version}
                      </Badge>
                      <Badge
                        variant="outline"
                        className="border-blue-500/35 bg-blue-500/10 text-blue-300 text-[10px] font-mono"
                      >
                        {meta.scriptType}
                      </Badge>
                      <Badge
                        variant="outline"
                        className="border-zinc-700 bg-zinc-900 text-zinc-300 text-[10px] font-mono"
                      >
                        {meta.overlayMode}
                      </Badge>
                      <Badge
                        variant="outline"
                        className="bg-emerald-500/10 text-emerald-300 border-emerald-500/30 text-[10px] font-mono"
                      >
                        {meta.lineCount}L
                      </Badge>
                      {inputsCount > 0 && (
                        <Badge
                          variant="outline"
                          className="border-emerald-500/30 bg-emerald-500/10 text-emerald-300 text-[10px] font-mono"
                        >
                          {inputsCount} inputs
                        </Badge>
                      )}
                    </div>

                    {script.description && (
                      <p className="text-xs text-zinc-400 line-clamp-2 leading-relaxed">
                        {script.description}
                      </p>
                    )}
                  </div>
                </div>

                {/* Card Footer */}
                <div
                  className="px-4 py-3 bg-[#090b10]/90 border-t border-zinc-800/70 flex items-center justify-between gap-2"
                  onClick={(e) => e.stopPropagation()}
                >
                  <div className="flex items-center gap-1.5">
                    <Button
                      size="sm"
                      variant="secondary"
                      onClick={() => handleCopyCode(script)}
                      className="h-8 px-2.5 text-xs bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-300 border border-emerald-500/30 cursor-pointer"
                    >
                      {copiedId === script.id ? (
                        <>
                          <Check className="h-3.5 w-3.5 mr-1 text-emerald-400" />
                          {isEn ? "Copied" : "Kopyalandı"}
                        </>
                      ) : (
                        <>
                          <Copy className="h-3.5 w-3.5 mr-1" />
                          {isEn ? "Copy Code" : "Kodu Kopyala"}
                        </>
                      )}
                    </Button>

                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => {
                        setSelectedScriptId(script.id);
                        setViewMode("STUDIO");
                      }}
                      className="h-8 px-2.5 text-xs text-zinc-300 hover:text-white hover:bg-zinc-800/80 cursor-pointer"
                    >
                      <Eye className="h-3.5 w-3.5 mr-1" />
                      {isEn ? "Open Studio" : "Stüdyoda Aç"}
                    </Button>
                  </div>

                  <div className="flex items-center gap-1">
                    <Button
                      size="icon"
                      variant="ghost"
                      onClick={() => handleDownloadPine(script)}
                      className="h-8 w-8 text-zinc-400 hover:text-emerald-300 cursor-pointer"
                      title={isEn ? "Download as .pine" : ".pine Olarak İndir"}
                    >
                      <Download className="h-4 w-4" />
                    </Button>

                    <AlertDialog>
                      <AlertDialogTrigger
                        className="inline-flex items-center justify-center rounded-lg h-8 w-8 text-zinc-500 hover:text-rose-400 hover:bg-zinc-800/80 transition-colors cursor-pointer"
                        title={isEn ? "Delete" : "Sil"}
                      >
                        <Trash2 className="h-4 w-4" />
                      </AlertDialogTrigger>
                      <AlertDialogContent className="bg-[#0e1117] border-zinc-800 text-zinc-100">
                        <AlertDialogHeader>
                          <AlertDialogTitle>
                            {isEn ? "Delete Script" : "Scripti Sil"}
                          </AlertDialogTitle>
                          <AlertDialogDescription className="text-zinc-400">
                            {isEn
                              ? `Are you sure you want to delete "${script.title}"?`
                              : `“${script.title}” scriptini silmek istediğinize emin misiniz?`}
                          </AlertDialogDescription>
                        </AlertDialogHeader>
                        <AlertDialogFooter>
                          <AlertDialogCancel className="bg-zinc-900 border-zinc-700 text-zinc-300 cursor-pointer">
                            {isEn ? "Cancel" : "İptal"}
                          </AlertDialogCancel>
                          <AlertDialogAction
                            onClick={() => handleDeleteScript(script.id)}
                            className="bg-rose-600 hover:bg-rose-500 text-white cursor-pointer"
                          >
                            {isEn ? "Delete" : "Sil"}
                          </AlertDialogAction>
                        </AlertDialogFooter>
                      </AlertDialogContent>
                    </AlertDialog>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Upload New Script Modal */}
      <Dialog
        open={isAddOpen}
        onOpenChange={(open) => {
          setIsAddOpen(open);
          if (!open) resetForm();
        }}
      >
        <DialogContent className="sm:max-w-[650px] max-h-[90vh] overflow-y-auto bg-[#0e1117] border-zinc-800 text-zinc-100">
          <DialogHeader>
            <DialogTitle className="text-white">
              {isEn
                ? "Upload TradingView Script (.pine)"
                : "TradingView Script Yükle (.pine)"}
            </DialogTitle>
            <DialogDescription className="text-zinc-400">
              {isEn
                ? "Upload your .pine file or paste Pine Script code directly. You can attach indicator screenshots (with Ctrl+V)."
                : ".pine dosyanızı yükleyin veya doğrudan Pine Script kodunu yapıştırın. İndikatör ekran görüntülerini (Ctrl+V ile) ekleyebilirsiniz."}
            </DialogDescription>
          </DialogHeader>

          {formError && (
            <div className="rounded-lg border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-xs text-rose-300">
              {formError}
            </div>
          )}

          <form onSubmit={handleCreateScript} className="space-y-4 mt-2">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-zinc-300">
                  {isEn ? "Script Name *" : "Script Adı *"}
                </label>
                <Input
                  placeholder={
                    isEn
                      ? "e.g., Market Maker Signal / Custom VWAP"
                      : "Örn: Market Maker Signal / Custom VWAP"
                  }
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  className="bg-[#090b10] border-zinc-800 text-zinc-100 focus-visible:border-emerald-500"
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-medium text-zinc-300">
                  {isEn
                    ? "Select .pine File (Optional)"
                    : ".pine Dosyası Seç (Opsiyonel)"}
                </label>
                <Input
                  type="file"
                  accept=".pine,.txt"
                  onChange={handlePineFileChange}
                  className="bg-[#090b10] border-zinc-800 cursor-pointer text-xs text-zinc-300"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-medium text-zinc-300">
                {isEn
                  ? "Description / Usage Notes"
                  : "Açıklama / Kullanım Notu"}
              </label>
              <Textarea
                placeholder={
                  isEn
                    ? "What the indicator does, which timeframes it is used on..."
                    : "İndikatörün ne işe yaradığı, hangi zaman dilimlerinde kullanıldığı..."
                }
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                className="bg-[#090b10] border-zinc-800 min-h-[70px] text-sm text-zinc-100 focus-visible:border-emerald-500"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-medium text-zinc-300">
                {isEn ? "Pine Script Code *" : "Pine Script Kodu *"}
              </label>
              <Textarea
                placeholder="//@version=6&#10;indicator('My Script', overlay=true)..."
                value={code}
                onChange={(e) => setCode(e.target.value)}
                className="bg-[#07090d] border-zinc-800 min-h-[180px] font-mono text-xs text-emerald-200 focus-visible:border-emerald-500"
              />
            </div>

            <div className="space-y-2">
              <label className="text-xs font-medium text-zinc-300">
                {isEn ? (
                  <>
                    Chart Screenshots (Choose Files or Paste with{" "}
                    <kbd className="px-1.5 py-0.5 text-[10px] bg-zinc-800 text-emerald-300 rounded border border-zinc-700">
                      Ctrl+V
                    </kbd>
                    )
                  </>
                ) : (
                  <>
                    Grafik Ekran Görüntüleri (Dosya Seç veya{" "}
                    <kbd className="px-1.5 py-0.5 text-[10px] bg-zinc-800 text-emerald-300 rounded border border-zinc-700">
                      Ctrl+V
                    </kbd>{" "}
                    Yapıştır)
                  </>
                )}
              </label>
              <Input
                type="file"
                accept="image/*"
                multiple
                onChange={handleImageFilesChange}
                className="bg-[#090b10] border-zinc-800 cursor-pointer text-xs text-zinc-300"
              />
              {imageFiles.length > 0 && (
                <div className="flex flex-wrap gap-2 pt-1">
                  {imageFiles.map((img, i) => (
                    <div
                      key={i}
                      className="flex items-center gap-1.5 bg-emerald-500/10 border border-emerald-500/30 text-emerald-300 px-2.5 py-1 rounded-md text-xs"
                    >
                      <ImageIcon className="h-3.5 w-3.5 shrink-0" />
                      <span className="truncate max-w-[160px]">{img.name}</span>
                      <button
                        type="button"
                        onClick={() => removeImageFile(i)}
                        className="text-zinc-400 hover:text-rose-400 ml-1"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t border-zinc-800">
              <Button
                type="button"
                variant="outline"
                onClick={() => setIsAddOpen(false)}
                className="border-zinc-700 bg-zinc-900 text-zinc-300 hover:bg-zinc-800 cursor-pointer"
              >
                {isEn ? "Cancel" : "İptal"}
              </Button>
              <Button
                type="submit"
                disabled={isSubmitting}
                className="bg-emerald-500 hover:bg-emerald-400 text-zinc-950 font-semibold cursor-pointer"
              >
                {isSubmitting
                  ? isEn
                    ? "Saving..."
                    : "Kaydediliyor..."
                  : isEn
                  ? "Save Script"
                  : "Scripti Kaydet"}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      {/* Edit Existing Script & Code Modal */}
      <Dialog open={isEditOpen} onOpenChange={setIsEditOpen}>
        <DialogContent className="sm:max-w-[760px] max-h-[90vh] overflow-y-auto bg-[#0e1117] border-zinc-800 text-zinc-100">
          <DialogHeader>
            <DialogTitle className="text-white">
              {isEn
                ? "Edit TradingView Script & Pine Code"
                : "TradingView Script & Pine Kodunu Düzenle"}
            </DialogTitle>
            <DialogDescription className="text-zinc-400">
              {isEn
                ? "Update script title, usage notes, or edit the PineScript source code directly."
                : "Script başlığını, kullanım notlarını veya doğrudan PineScript kaynak kodunu güncelleyin."}
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleSaveScriptEdit} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-zinc-300">
                  {isEn ? "Script Title *" : "Script Başlığı *"}
                </label>
                <Input
                  value={editTitle}
                  onChange={(e) => setEditTitle(e.target.value)}
                  className="bg-[#090b10] border-zinc-800 text-zinc-100 focus-visible:border-emerald-500"
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-medium text-zinc-300">
                  {isEn
                    ? "Replace from .pine File (Optional)"
                    : ".pine Dosyasından Yükle (Opsiyonel)"}
                </label>
                <Input
                  type="file"
                  accept=".pine,.txt"
                  onChange={async (e) => {
                    const f = e.target.files?.[0];
                    if (!f) return;
                    setEditPineFile(f);
                    try {
                      const txt = await f.text();
                      setEditCode(txt);
                    } catch {
                      // ignore
                    }
                  }}
                  className="bg-[#090b10] border-zinc-800 cursor-pointer text-xs text-zinc-300"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-medium text-zinc-300">
                {isEn
                  ? "Description / Usage Notes"
                  : "Açıklama / Kullanım Notu"}
              </label>
              <Textarea
                value={editDescription}
                onChange={(e) => setEditDescription(e.target.value)}
                className="bg-[#090b10] border-zinc-800 min-h-[75px] text-xs text-zinc-100"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-medium text-zinc-300">
                {isEn ? "Pine Script Source Code *" : "Pine Script Kaynak Kodu *"}
              </label>
              <Textarea
                value={editCode}
                onChange={(e) => setEditCode(e.target.value)}
                className="bg-[#07090d] border-zinc-800 min-h-[280px] font-mono text-xs text-emerald-200 leading-relaxed"
              />
            </div>

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setIsEditOpen(false)}
                className="border-zinc-700 bg-zinc-900 text-zinc-300 cursor-pointer"
              >
                {isEn ? "Cancel" : "İptal"}
              </Button>
              <Button
                type="submit"
                disabled={isSavingEdit}
                className="bg-emerald-500 hover:bg-emerald-400 text-zinc-950 font-semibold cursor-pointer"
              >
                {isSavingEdit ? (
                  <Loader2 className="h-4 w-4 animate-spin mr-1.5" />
                ) : (
                  <Check className="h-4 w-4 mr-1.5" />
                )}
                {isEn ? "Save Changes" : "Değişiklikleri Kaydet"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Full-Screen Chart Zoom Lightbox */}
      <Dialog open={isLightboxOpen} onOpenChange={setIsLightboxOpen}>
        <DialogContent className="w-[96vw] sm:max-w-[96vw] max-w-7xl h-[92vh] max-h-[92vh] flex flex-col bg-[#06080c] border border-zinc-800 text-zinc-100 p-4">
          <DialogHeader className="shrink-0 pb-2 border-b border-zinc-800/80">
            <div className="flex flex-wrap items-center justify-between gap-3 pr-8">
              <div className="flex items-center gap-2">
                <DialogTitle className="text-sm sm:text-base font-bold text-white line-clamp-1">
                  {activeScript?.title}
                </DialogTitle>
                {activeAttachments.length > 1 && (
                  <Badge
                    variant="outline"
                    className="border-emerald-500/40 bg-emerald-500/15 text-emerald-300 font-mono text-xs"
                  >
                    {activeChartIdx + 1} / {activeAttachments.length}
                  </Badge>
                )}
              </div>

              <div className="flex items-center gap-1.5">
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => setLightboxZoom((z) => Math.max(100, z - 25))}
                  className="h-7 px-2 text-xs border-zinc-700 bg-zinc-900 text-zinc-200 cursor-pointer"
                >
                  <ZoomOut className="h-3.5 w-3.5" />
                </Button>
                {[100, 150, 200].map((z) => (
                  <button
                    key={z}
                    type="button"
                    onClick={() => setLightboxZoom(z)}
                    className={`rounded-md px-2 py-1 font-mono text-xs border cursor-pointer ${
                      lightboxZoom === z
                        ? "border-emerald-500/50 bg-emerald-500/20 text-emerald-300 font-semibold"
                        : "border-zinc-800 bg-zinc-900 text-zinc-400 hover:text-zinc-200"
                    }`}
                  >
                    {z}%
                  </button>
                ))}
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => setLightboxZoom((z) => Math.min(250, z + 25))}
                  className="h-7 px-2 text-xs border-zinc-700 bg-zinc-900 text-zinc-200 cursor-pointer"
                >
                  <ZoomIn className="h-3.5 w-3.5" />
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => setLightboxZoom(100)}
                  className="h-7 px-2 text-xs border-zinc-700 bg-zinc-900 text-zinc-200 cursor-pointer"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                </Button>
              </div>
            </div>
          </DialogHeader>

          <div className="relative flex-1 overflow-auto flex items-center justify-center bg-[#040508] rounded-xl border border-zinc-900 p-2">
            {activeChartUrl && (
              /* eslint-disable-next-line @next/next/no-img-element */
              <img
                src={activeChartUrl}
                alt={activeScript?.title || "Script preview"}
                style={{
                  width: lightboxZoom === 100 ? "auto" : `${lightboxZoom}%`,
                  maxWidth: lightboxZoom === 100 ? "100%" : "none",
                  maxHeight: lightboxZoom === 100 ? "80vh" : "none",
                }}
                className="object-contain transition-all duration-150 rounded"
              />
            )}

            {activeAttachments.length > 1 && (
              <>
                <button
                  type="button"
                  onClick={() =>
                    setActiveChartIdx((prev) =>
                      prev > 0 ? prev - 1 : activeAttachments.length - 1
                    )
                  }
                  className="fixed left-8 top-1/2 -translate-y-1/2 inline-flex h-10 w-10 items-center justify-center rounded-full bg-black/85 border border-zinc-700 text-zinc-100 hover:border-emerald-500 hover:text-emerald-300 cursor-pointer shadow-xl"
                >
                  <ChevronLeft className="h-6 w-6" />
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setActiveChartIdx((prev) =>
                      prev < activeAttachments.length - 1 ? prev + 1 : 0
                    )
                  }
                  className="fixed right-8 top-1/2 -translate-y-1/2 inline-flex h-10 w-10 items-center justify-center rounded-full bg-black/85 border border-zinc-700 text-zinc-100 hover:border-emerald-500 hover:text-emerald-300 cursor-pointer shadow-xl"
                >
                  <ChevronRight className="h-6 w-6" />
                </button>
              </>
            )}
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
