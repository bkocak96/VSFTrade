"use client";

import * as React from "react";
import {
  type TopicFormValues,
  type MaterialFormValues,
} from "@/lib/validations";
import { useLanguage } from "@/lib/i18n";
import { TopicForm } from "@/components/forms/TopicForm";
import { MaterialForm } from "@/components/forms/MaterialForm";
import { Separator } from "@/components/ui/separator";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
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
  Upload,
  FileText,
  Image as ImageIcon,
  FileSpreadsheet,
  FolderOpen,
  ExternalLink,
  Download,
  Trash2,
  Loader2,
  Search,
  Video,
  BookOpen,
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  Star,
  Pencil,
  LayoutGrid,
  ZoomIn,
  ZoomOut,
  RotateCcw,
  X,
  Check,
  Sparkles,
} from "lucide-react";

export interface PaMaterialRecord {
  id: string;
  title: string;
  type: "LESSON" | "IMG" | "VIDEO" | "PDF" | "DOCX" | string;
  content?: string | null;
  fileUrl: string;
  attachments?: string[];
  isFavorite?: boolean;
  topicId: string;
}

export interface PaTopicRecord {
  id: string;
  title: string;
  order?: number;
  materials: PaMaterialRecord[];
}

type TypeFilterMode = "ALL" | "LESSON" | "CHARTS" | "PDF" | "VIDEO";
type WorkspaceViewMode = "READER" | "GRID";

function getDocumentCardIcon(type: string, compact = false) {
  const boxCls = compact
    ? "flex size-7 items-center justify-center rounded-lg border shrink-0"
    : "flex size-11 items-center justify-center rounded-xl border group-hover:scale-105 transition-transform shrink-0";
  const iconCls = compact ? "size-3.5" : "size-5";

  switch (type) {
    case "LESSON":
      return (
        <div
          className={`${boxCls} bg-indigo-500/15 border-indigo-500/30 text-indigo-400`}
        >
          <BookOpen className={iconCls} />
        </div>
      );
    case "VIDEO":
      return (
        <div
          className={`${boxCls} bg-sky-500/15 border-sky-500/30 text-sky-400`}
        >
          <Video className={iconCls} />
        </div>
      );
    case "PDF":
      return (
        <div
          className={`${boxCls} bg-rose-500/15 border-rose-500/30 text-rose-400`}
        >
          <FileText className={iconCls} />
        </div>
      );
    case "IMG":
      return (
        <div
          className={`${boxCls} bg-emerald-500/15 border-emerald-500/30 text-emerald-400`}
        >
          <ImageIcon className={iconCls} />
        </div>
      );
    case "DOCX":
      return (
        <div
          className={`${boxCls} bg-amber-500/15 border-amber-500/30 text-amber-400`}
        >
          <FileSpreadsheet className={iconCls} />
        </div>
      );
    default:
      return (
        <div
          className={`${boxCls} bg-zinc-500/15 border-zinc-500/30 text-zinc-400`}
        >
          <FileText className={iconCls} />
        </div>
      );
  }
}

function getFileTypeBadgeStyle(type: string) {
  switch (type) {
    case "LESSON":
      return "bg-indigo-500/15 text-indigo-300 border-indigo-500/30";
    case "VIDEO":
      return "bg-sky-500/15 text-sky-300 border-sky-500/30";
    case "PDF":
      return "bg-rose-500/15 text-rose-300 border-rose-500/30";
    case "IMG":
      return "bg-emerald-500/15 text-emerald-300 border-emerald-500/30";
    case "DOCX":
      return "bg-amber-500/15 text-amber-300 border-amber-500/30";
    default:
      return "bg-zinc-500/15 text-zinc-300 border-zinc-500/30";
  }
}

function isPdfUrl(url: string): boolean {
  if (!url || url.startsWith("#")) return false;
  return /\.pdf($|\?)/i.test(url) || url.startsWith("data:application/pdf");
}

function getAllMaterialPdfs(doc: PaMaterialRecord): string[] {
  const pdfs: string[] = [];
  if (
    doc.fileUrl &&
    !doc.fileUrl.startsWith("#") &&
    (doc.type === "PDF" || isPdfUrl(doc.fileUrl))
  ) {
    pdfs.push(doc.fileUrl);
  }
  if (Array.isArray(doc.attachments)) {
    for (const a of doc.attachments) {
      if (a && isPdfUrl(a) && !pdfs.includes(a)) {
        pdfs.push(a);
      }
    }
  }
  return pdfs;
}

function getAllMaterialImages(doc: PaMaterialRecord): string[] {
  const imgs: string[] = [];
  if (Array.isArray(doc.attachments)) {
    for (const a of doc.attachments) {
      if (
        a &&
        !a.startsWith("#") &&
        !isPdfUrl(a) &&
        !/\.(docx|doc|mp4|webm|mov)$/i.test(a)
      ) {
        imgs.push(a);
      }
    }
  }
  if (
    doc.fileUrl &&
    !doc.fileUrl.startsWith("#") &&
    !doc.fileUrl.includes("drive.google.com") &&
    !isPdfUrl(doc.fileUrl) &&
    (doc.type === "IMG" || /\.(png|jpg|jpeg|webp|gif)$/i.test(doc.fileUrl))
  ) {
    if (!imgs.includes(doc.fileUrl)) imgs.unshift(doc.fileUrl);
  }
  return imgs;
}

function sortPaTopics(list: PaTopicRecord[]): PaTopicRecord[] {
  const getOrd = (t: PaTopicRecord) => {
    const m = String(t.title).trim().match(/^(\d+)[\.\)\-\s]/);
    if (m) return parseInt(m[1], 10);
    return t.order && t.order > 0 ? t.order : Number.MAX_SAFE_INTEGER;
  };
  return [...list].sort((a, b) => {
    const diff = getOrd(a) - getOrd(b);
    if (diff !== 0) return diff;
    return a.title.localeCompare(b.title, "tr", { numeric: true });
  });
}

function extractModuleNumberBadge(title: string, fallbackIndex: number) {
  const m = String(title).trim().match(/^(\d+)[\.\)\-\s]+\s*(.*)$/);
  if (m) {
    return {
      num: m[1].padStart(2, "0"),
      cleanTitle: m[2] || title,
    };
  }
  return {
    num: String(fallbackIndex + 1).padStart(2, "0"),
    cleanTitle: title,
  };
}

function normalizeDiscordMarkdown(raw: string): string {
  if (!raw) return "";
  // Fix multiline Discord bold markers like "**#BTC\n**Text" -> "**#BTC**\nText"
  return raw
    .replace(/\*\*([^\n*]+?)\r?\n\*\*/g, "**$1**\n")
    .replace(/\*\*([^\n*]+?)\s+\*\*/g, "**$1** ");
}

function stripMarkdownForPreview(raw?: string | null): string {
  if (!raw) return "";
  return normalizeDiscordMarkdown(raw)
    .replace(/\*\*([^*]+)\*\*/g, "$1")
    .replace(/\*([^*]+)\*/g, "$1")
    .replace(/^#+\s*/gm, "")
    .trim();
}

function renderInlineMarkdownTokens(text: string): React.ReactNode[] {
  const cleaned = text.replace(/\*\*/g, (m) => m);
  // Tokenize URLs, **bold**, *italic*, and #HASHTAG badges
  const tokenRegex =
    /(https?:\/\/[^\s)]+)|(\*\*[^*]+\*\*)|(\*[^*\s][^*]*\*)|(#[A-Za-z0-9_ÇĞİÖŞÜçğıöşü+-]{2,})/g;
  const parts: React.ReactNode[] = [];
  let lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = tokenRegex.exec(cleaned)) !== null) {
    if (match.index > lastIndex) {
      parts.push(
        cleaned.slice(lastIndex, match.index).replace(/\*\*/g, "")
      );
    }
    const full = match[0];
    if (match[1]) {
      parts.push(
        <a
          key={`url-${match.index}`}
          href={full}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1 text-emerald-400 underline underline-offset-4 hover:text-emerald-300 break-all font-medium"
        >
          {full}
          <ExternalLink className="size-3 shrink-0" />
        </a>
      );
    } else if (match[2]) {
      const inner = full.slice(2, -2).trim();
      if (/^#[A-Za-z0-9_ÇĞİÖŞÜçğıöşü &+-]+$/.test(inner)) {
        const subTags = inner
          .split(/\s*&\s*/)
          .map((s) => s.trim())
          .filter(Boolean);
        parts.push(
          <span
            key={`btag-${match.index}`}
            className="inline-flex flex-wrap items-center gap-1.5 mr-1.5 align-middle"
          >
            {subTags.map((st, idx) => (
              <span
                key={idx}
                className="inline-flex items-center rounded-md border border-emerald-500/40 bg-emerald-500/15 px-2 py-0.5 font-mono text-xs font-semibold text-emerald-300"
              >
                {st.startsWith("#") ? st : `#${st}`}
              </span>
            ))}
          </span>
        );
      } else {
        parts.push(
          <strong
            key={`bold-${match.index}`}
            className="font-semibold text-white bg-zinc-800/60 px-1 py-0.5 rounded"
          >
            { renderInlineMarkdownTokens(inner) }
          </strong>
        );
      }
    } else if (match[3]) {
      const inner = full.slice(1, -1).trim();
      parts.push(
        <em key={`em-${match.index}`} className="italic text-emerald-200/90">
          {inner}
        </em>
      );
    } else if (match[4]) {
      parts.push(
        <span
          key={`tag-${match.index}`}
          className="inline-flex items-center rounded-md border border-emerald-500/35 bg-emerald-500/15 px-2 py-0.5 font-mono text-xs font-semibold text-emerald-300 mr-1"
        >
          {full}
        </span>
      );
    }
    lastIndex = tokenRegex.lastIndex;
  }

  if (lastIndex < cleaned.length) {
    parts.push(cleaned.slice(lastIndex).replace(/\*\*/g, ""));
  }

  return parts;
}

function RichLessonMarkdown({ content }: { content: string }) {
  const normalized = normalizeDiscordMarkdown(content);
  const lines = normalized.split(/\r?\n/);

  return (
    <div className="space-y-2.5 text-sm leading-relaxed text-zinc-200">
      {lines.map((rawLine, idx) => {
        const line = rawLine.trim();
        if (!line) {
          return <div key={idx} className="h-1.5" />;
        }

        // Pure tag line like "**#BTC**" or "**#BTC & #CRYPTO**"
        const pureBoldTagMatch = line.match(
          /^\*\*(#[A-Za-z0-9_ÇĞİÖŞÜçğıöşü\s&+-]+)\*\*$/
        );
        if (pureBoldTagMatch) {
          const inner = pureBoldTagMatch[1].trim();
          const tags = inner
            .split(/\s*&\s*/)
            .map((t) => t.trim())
            .filter(Boolean);
          return (
            <div key={idx} className="flex flex-wrap items-center gap-2 pt-0.5">
              {tags.map((tg, tIdx) => (
                <span
                  key={tIdx}
                  className="inline-flex items-center gap-1 rounded-full border border-emerald-500/40 bg-emerald-500/15 px-2.5 py-0.5 font-mono text-xs font-semibold text-emerald-300 shadow-sm"
                >
                  <Sparkles className="size-3 text-emerald-400" />
                  {tg.startsWith("#") ? tg : `#${tg}`}
                </span>
              ))}
            </div>
          );
        }

        // Markdown Headings (# Heading, ## Heading, ### Heading) vs #Tag Title
        const headingMatch = line.match(/^(#{1,3})\s+(.+)$/);
        if (headingMatch) {
          const level = headingMatch[1].length;
          const titleText = headingMatch[2].trim();
          return (
            <div
              key={idx}
              className={`font-bold text-white tracking-tight ${
                level === 1
                  ? "text-base sm:text-lg border-b border-zinc-800/80 pb-1.5 pt-1 text-emerald-300"
                  : level === 2
                  ? "text-sm sm:text-base pt-1 text-emerald-200"
                  : "text-sm text-zinc-100"
              }`}
            >
              {renderInlineMarkdownTokens(titleText)}
            </div>
          );
        }

        // Single-word or two-word hashtag header without space like "#Diagonal Trendline"
        const hashHeaderMatch = line.match(/^#([A-Za-z0-9_ÇĞİÖŞÜçğıöşü]+)(?:\s+(.+))?$/);
        if (hashHeaderMatch && hashHeaderMatch[2]) {
          return (
            <div
              key={idx}
              className="flex flex-wrap items-center gap-2 font-semibold text-white pt-1"
            >
              <span className="inline-flex items-center rounded-md border border-emerald-500/40 bg-emerald-500/15 px-2 py-0.5 font-mono text-xs font-semibold text-emerald-300">
                #{hashHeaderMatch[1]}
              </span>
              <span className="text-sm sm:text-base text-emerald-200">
                {renderInlineMarkdownTokens(hashHeaderMatch[2])}
              </span>
            </div>
          );
        }

        // Bullet list item ("- item", "-item", "• item")
        const bulletMatch = line.match(/^(?:[-•]\s*|-\s*)(.+)$/);
        if (bulletMatch && (line.startsWith("-") || line.startsWith("•"))) {
          return (
            <div key={idx} className="flex items-start gap-2.5 pl-1">
              <span className="mt-2 size-1.5 rounded-full bg-emerald-400 shrink-0" />
              <div className="flex-1 text-zinc-200">
                {renderInlineMarkdownTokens(bulletMatch[1].trim())}
              </div>
            </div>
          );
        }

        // Numbered list item ("1. item" or "1) item")
        const numListMatch = line.match(/^(\d+)[\.\)]\s+(.+)$/);
        if (numListMatch) {
          return (
            <div key={idx} className="flex items-start gap-2.5 pl-1">
              <span className="font-mono text-xs font-bold text-emerald-400 mt-0.5 shrink-0">
                {numListMatch[1]}.
              </span>
              <div className="flex-1 text-zinc-200">
                {renderInlineMarkdownTokens(numListMatch[2].trim())}
              </div>
            </div>
          );
        }

        // Blockquote ("> quote")
        if (line.startsWith(">")) {
          return (
            <blockquote
              key={idx}
              className="border-l-2 border-emerald-500/60 bg-emerald-500/5 pl-3.5 py-1.5 rounded-r-lg text-zinc-300 italic"
            >
              {renderInlineMarkdownTokens(line.replace(/^>\s*/, ""))}
            </blockquote>
          );
        }

        return (
          <p key={idx} className="text-zinc-200 leading-relaxed break-words">
            {renderInlineMarkdownTokens(line)}
          </p>
        );
      })}
    </div>
  );
}

export function PriceActionClassTab() {
  const { isEn } = useLanguage();
  const [topics, setTopics] = React.useState<PaTopicRecord[]>([]);
  const [isLoading, setIsLoading] = React.useState(true);
  const [searchQuery, setSearchQuery] = React.useState("");
  const [typeFilter, setTypeFilter] = React.useState<TypeFilterMode>("ALL");
  const [viewMode, setViewMode] = React.useState<WorkspaceViewMode>("READER");

  const [selectedTopicId, setSelectedTopicId] = React.useState<string>("");
  const [selectedDocId, setSelectedDocId] = React.useState<string>("");
  const [expandedTopicIds, setExpandedTopicIds] = React.useState<
    Record<string, boolean>
  >({});

  // Carousel & Zoom Lightbox state
  const [activeImageIdx, setActiveImageIdx] = React.useState(0);
  const [isLightboxOpen, setIsLightboxOpen] = React.useState(false);
  const [lightboxZoom, setLightboxZoom] = React.useState<number>(100);

  // Modals: New Topic, Edit Topic, Add Material, Edit Material
  const [isNewTopicModalOpen, setIsNewTopicModalOpen] = React.useState(false);
  const [editingTopic, setEditingTopic] = React.useState<PaTopicRecord | null>(
    null
  );
  const [editTopicTitle, setEditTopicTitle] = React.useState("");
  const [isSavingTopicEdit, setIsSavingTopicEdit] = React.useState(false);

  const [isUploadModalOpen, setIsUploadModalOpen] = React.useState(false);
  const [uploadProgress, setUploadProgress] = React.useState<string | null>(
    null
  );

  // Edit Material state
  const [isEditMaterialOpen, setIsEditMaterialOpen] = React.useState(false);
  const [editMatTitle, setEditMatTitle] = React.useState("");
  const [editMatType, setEditMatType] = React.useState("LESSON");
  const [editMatTopicId, setEditMatTopicId] = React.useState("");
  const [editMatContent, setEditMatContent] = React.useState("");
  const [editMatFileUrl, setEditMatFileUrl] = React.useState("");
  const [editMatAttachments, setEditMatAttachments] = React.useState<string[]>(
    []
  );
  const [editMatNewFiles, setEditMatNewFiles] = React.useState<File[]>([]);
  const [isSavingMaterialEdit, setIsSavingMaterialEdit] = React.useState(false);
  const [isQuickUploadingImg, setIsQuickUploadingImg] = React.useState(false);
  const readerAddImageInputRef = React.useRef<HTMLInputElement | null>(null);

  const fetchTopics = React.useCallback(async () => {
    setIsLoading(true);
    for (let attempt = 1; attempt <= 4; attempt++) {
      try {
        const res = await fetch("/api/pa-class/topics", { cache: "no-store" });
        if (res.ok) {
          const rawData: PaTopicRecord[] = await res.json();
          const data = sortPaTopics(rawData);
          setTopics(data);
          if (data.length > 0) {
            const firstTopic = data[0];
            setSelectedTopicId((prev) =>
              prev && data.some((t) => t.id === prev) ? prev : firstTopic.id
            );
            setExpandedTopicIds((prev) =>
              Object.keys(prev).length > 0
                ? prev
                : { [firstTopic.id]: true }
            );
            const firstMat = firstTopic.materials?.[0];
            if (firstMat) {
              setSelectedDocId((prev) => prev || firstMat.id);
            }
          }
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
    fetchTopics();
  }, [fetchTopics]);

  const matchesMaterialFilter = React.useCallback(
    (doc: PaMaterialRecord, topicTitle: string) => {
      // Type filter
      if (typeFilter === "LESSON" && doc.type !== "LESSON") return false;
      if (
        typeFilter === "CHARTS" &&
        getAllMaterialImages(doc).length === 0
      ) {
        return false;
      }
      if (
        typeFilter === "PDF" &&
        doc.type !== "PDF" &&
        getAllMaterialPdfs(doc).length === 0
      ) {
        return false;
      }
      if (typeFilter === "VIDEO" && doc.type !== "VIDEO") return false;

      // Global full-text search across topic title, lesson title, and lesson content
      const q = searchQuery.trim().toLowerCase();
      if (!q) return true;
      return (
        topicTitle.toLowerCase().includes(q) ||
        doc.title.toLowerCase().includes(q) ||
        (doc.content ? doc.content.toLowerCase().includes(q) : false)
      );
    },
    [searchQuery, typeFilter]
  );

  const filteredTopics = React.useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const isFiltering = q.length > 0 || typeFilter !== "ALL";

    return topics
      .map((topic) => {
        const matchingMats = (topic.materials ?? []).filter((m) =>
          matchesMaterialFilter(m, topic.title)
        );
        return {
          ...topic,
          materials: matchingMats,
          _topicTitleMatches: q ? topic.title.toLowerCase().includes(q) : true,
        };
      })
      .filter((topic) => {
        if (!isFiltering) return true;
        return topic.materials.length > 0 || (typeFilter === "ALL" && topic._topicTitleMatches);
      });
  }, [topics, searchQuery, typeFilter, matchesMaterialFilter]);

  const favoriteMaterials = React.useMemo(() => {
    const favs: Array<{ doc: PaMaterialRecord; topicTitle: string }> = [];
    for (const t of topics) {
      for (const m of t.materials ?? []) {
        if (m.isFavorite) {
          favs.push({ doc: m, topicTitle: t.title });
        }
      }
    }
    return favs;
  }, [topics]);

  // Flat list of all visible lessons in curriculum order for seamless Prev/Next navigation
  const flatVisibleLessons = React.useMemo(() => {
    const list: Array<{ doc: PaMaterialRecord; topic: PaTopicRecord }> = [];
    const sourceTopics = filteredTopics.length > 0 ? filteredTopics : topics;
    for (const t of sourceTopics) {
      for (const m of t.materials ?? []) {
        list.push({ doc: m, topic: t });
      }
    }
    return list;
  }, [filteredTopics, topics]);

  const activeTopic = React.useMemo(() => {
    return (
      filteredTopics.find((t) => t.id === selectedTopicId) ??
      topics.find((t) => t.id === selectedTopicId) ??
      filteredTopics[0] ??
      topics[0] ??
      null
    );
  }, [filteredTopics, topics, selectedTopicId]);

  const selectedDocEntry = React.useMemo(() => {
    if (selectedDocId) {
      for (const t of topics) {
        const found = (t.materials ?? []).find((m) => m.id === selectedDocId);
        if (found) return { doc: found, topic: t };
      }
    }
    if (activeTopic && activeTopic.materials?.length > 0) {
      return { doc: activeTopic.materials[0], topic: activeTopic };
    }
    if (flatVisibleLessons.length > 0) {
      return flatVisibleLessons[0];
    }
    return null;
  }, [selectedDocId, topics, activeTopic, flatVisibleLessons]);

  const selectedDoc = selectedDocEntry?.doc ?? null;
  const selectedDocTopic = selectedDocEntry?.topic ?? activeTopic;

  // Reset active image index when switching lessons
  React.useEffect(() => {
    setActiveImageIdx(0);
    setLightboxZoom(100);
  }, [selectedDoc?.id]);

  const activeDocImages = React.useMemo(
    () => (selectedDoc ? getAllMaterialImages(selectedDoc) : []),
    [selectedDoc]
  );

  // Keyboard navigation for chart carousel & lightbox
  React.useEffect(() => {
    if (activeDocImages.length <= 1) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
      if (e.key === "ArrowLeft") {
        setActiveImageIdx((prev) =>
          prev > 0 ? prev - 1 : activeDocImages.length - 1
        );
      } else if (e.key === "ArrowRight") {
        setActiveImageIdx((prev) =>
          prev < activeDocImages.length - 1 ? prev + 1 : 0
        );
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [activeDocImages.length]);

  const currentFlatIdx = React.useMemo(() => {
    if (!selectedDoc) return -1;
    return flatVisibleLessons.findIndex((item) => item.doc.id === selectedDoc.id);
  }, [selectedDoc, flatVisibleLessons]);

  const prevLessonEntry =
    currentFlatIdx > 0 ? flatVisibleLessons[currentFlatIdx - 1] : null;
  const nextLessonEntry =
    currentFlatIdx !== -1 && currentFlatIdx < flatVisibleLessons.length - 1
      ? flatVisibleLessons[currentFlatIdx + 1]
      : null;

  const selectLesson = (doc: PaMaterialRecord, topicId?: string) => {
    const tId = topicId || doc.topicId;
    setSelectedTopicId(tId);
    setSelectedDocId(doc.id);
    setExpandedTopicIds((prev) => ({ ...prev, [tId]: true }));
    setViewMode("READER");
  };

  const handleToggleTopicAccordion = (topic: PaTopicRecord) => {
    setSelectedTopicId(topic.id);
    setExpandedTopicIds((prev) => {
      const nextOpen = !prev[topic.id];
      return { ...prev, [topic.id]: nextOpen };
    });
    if (topic.materials?.length > 0 && viewMode === "READER") {
      const alreadyInTopic = topic.materials.some(
        (m) => m.id === selectedDocId
      );
      if (!alreadyInTopic) {
        setSelectedDocId(topic.materials[0].id);
      }
    }
  };

  const handleAddTopic = async (values: TopicFormValues) => {
    try {
      const res = await fetch("/api/pa-class/topics", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title: values.title }),
      });

      if (!res.ok) throw new Error("Failed to create topic");
      const created: PaTopicRecord = await res.json();
      setTopics((prev) => sortPaTopics([...prev, created]));
      setSelectedTopicId(created.id);
      setExpandedTopicIds((prev) => ({ ...prev, [created.id]: true }));
      setIsNewTopicModalOpen(false);
    } catch (error) {
      console.error("Failed to create PA topic:", error);
    }
  };

  const handleOpenEditTopic = (topic: PaTopicRecord, e: React.MouseEvent) => {
    e.stopPropagation();
    setEditingTopic(topic);
    setEditTopicTitle(topic.title);
  };

  const handleSaveTopicEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingTopic || editTopicTitle.trim().length < 2) return;
    setIsSavingTopicEdit(true);
    try {
      const res = await fetch("/api/pa-class/topics", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: editingTopic.id,
          title: editTopicTitle.trim(),
        }),
      });
      if (!res.ok) throw new Error("Failed to update topic");
      const updated: PaTopicRecord = await res.json();
      setTopics((prev) =>
        sortPaTopics(prev.map((t) => (t.id === updated.id ? updated : t)))
      );
      setEditingTopic(null);
    } catch (error) {
      console.error("Failed to update PA topic:", error);
    } finally {
      setIsSavingTopicEdit(false);
    }
  };

  const handleDeleteTopic = async (topicId: string) => {
    try {
      const res = await fetch(`/api/pa-class/topics?id=${topicId}`, {
        method: "DELETE",
      });
      if (!res.ok) throw new Error("Failed to delete topic");

      setTopics((prev) => {
        const remaining = prev.filter((t) => t.id !== topicId);
        if (selectedTopicId === topicId) {
          setSelectedTopicId(remaining[0]?.id ?? "");
          setSelectedDocId(remaining[0]?.materials?.[0]?.id ?? "");
        }
        return remaining;
      });
    } catch (error) {
      console.error("Failed to delete PA topic:", error);
    }
  };

  const handleToggleFavorite = async (
    doc: PaMaterialRecord,
    e?: React.MouseEvent
  ) => {
    if (e) e.stopPropagation();
    const nextFav = !doc.isFavorite;
    // Optimistic update
    setTopics((prev) =>
      prev.map((t) => ({
        ...t,
        materials: (t.materials ?? []).map((m) =>
          m.id === doc.id ? { ...m, isFavorite: nextFav } : m
        ),
      }))
    );

    try {
      const res = await fetch("/api/pa-class/materials", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: doc.id, isFavorite: nextFav }),
      });
      if (!res.ok) throw new Error("Failed to toggle favorite");
      const updated: PaMaterialRecord = await res.json();
      setTopics((prev) =>
        prev.map((t) => ({
          ...t,
          materials: (t.materials ?? []).map((m) =>
            m.id === updated.id ? updated : m
          ),
        }))
      );
    } catch (err) {
      console.error("Failed to toggle favorite:", err);
    }
  };

  const uploadFileInChunks = async (
    file: File,
    fileIndex: number,
    totalFiles: number
  ): Promise<string> => {
    const CHUNK_SIZE = 8 * 1024 * 1024;
    const totalChunks = Math.max(1, Math.ceil(file.size / CHUNK_SIZE));
    const uploadId = `${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    let uploadedUrl = "";

    for (let chunkIndex = 0; chunkIndex < totalChunks; chunkIndex++) {
      const start = chunkIndex * CHUNK_SIZE;
      const end = Math.min(file.size, start + CHUNK_SIZE);
      const blob = file.slice(start, end);

      const pct = Math.round((end / file.size) * 100);
      const mbDone = (end / (1024 * 1024)).toFixed(0);
      const mbTotal = (file.size / (1024 * 1024)).toFixed(0);
      setUploadProgress(
        totalFiles > 1
          ? isEn
            ? `Uploading (${fileIndex + 1}/${totalFiles}): ${pct}% (${mbDone} MB / ${mbTotal} MB)`
            : `Yükleniyor (${fileIndex + 1}/${totalFiles}): %${pct} (${mbDone} MB / ${mbTotal} MB)`
          : isEn
          ? `Uploading: ${pct}% (${mbDone} MB / ${mbTotal} MB)`
          : `Yükleniyor: %${pct} (${mbDone} MB / ${mbTotal} MB)`
      );

      const params = new URLSearchParams({
        uploadId,
        fileName: file.name,
        chunkIndex: String(chunkIndex),
      });

      const res = await fetch(
        `/api/pa-class/upload-chunk?${params.toString()}`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/octet-stream",
          },
          body: blob,
        }
      );

      if (!res.ok) {
        throw new Error(`Chunk ${chunkIndex + 1}/${totalChunks} upload failed`);
      }

      const data = await res.json();
      uploadedUrl = data.fileUrl;
    }

    return uploadedUrl;
  };

  const handleUploadMaterial = async (
    values: MaterialFormValues & { files?: File[] }
  ) => {
    if (!activeTopic) return;
    try {
      setUploadProgress(null);
      const files = values.files ?? [];
      const uploadedUrls: string[] = [];

      for (let i = 0; i < files.length; i++) {
        const url = await uploadFileInChunks(files[i], i, files.length);
        uploadedUrls.push(url);
      }

      setUploadProgress(isEn ? "Saving..." : "Kaydediliyor...");

      let mainFileUrl = values.fileUrl?.trim() || "";
      let attachmentUrls: string[] = [];

      if (uploadedUrls.length > 0) {
        if (
          values.type === "VIDEO" ||
          values.type === "PDF" ||
          values.type === "DOCX"
        ) {
          mainFileUrl = uploadedUrls[0];
          attachmentUrls = uploadedUrls.slice(1);
        } else {
          if (!mainFileUrl) mainFileUrl = uploadedUrls[0];
          attachmentUrls = uploadedUrls;
        }
      }

      const res = await fetch("/api/pa-class/materials", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          title: values.title,
          type: values.type,
          topicId: activeTopic.id,
          content: values.content || null,
          fileUrl: mainFileUrl,
          attachments: attachmentUrls,
        }),
      });

      if (!res.ok) throw new Error("Failed to upload material");
      const created: PaMaterialRecord = await res.json();

      setTopics((prev) =>
        prev.map((topic) =>
          topic.id === activeTopic.id
            ? { ...topic, materials: [...(topic.materials ?? []), created] }
            : topic
        )
      );
      setSelectedDocId(created.id);
      setViewMode("READER");
      setUploadProgress(null);
      setIsUploadModalOpen(false);
    } catch (error) {
      console.error("Failed to upload PA material:", error);
      setUploadProgress(null);
    }
  };

  const handleOpenEditMaterial = (doc: PaMaterialRecord) => {
    setEditMatTitle(doc.title);
    setEditMatType(doc.type || "LESSON");
    setEditMatTopicId(doc.topicId);
    setEditMatContent(doc.content ?? "");
    setEditMatFileUrl(doc.fileUrl ?? "");
    setEditMatAttachments(getAllMaterialImages(doc));
    setEditMatNewFiles([]);
    setIsEditMaterialOpen(true);
  };

  const handleSaveMaterialEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedDoc || !editMatTitle.trim()) return;
    setIsSavingMaterialEdit(true);
    try {
      const formData = new FormData();
      formData.append("id", selectedDoc.id);
      formData.append("title", editMatTitle.trim());
      formData.append("type", editMatType);
      formData.append("topicId", editMatTopicId || selectedDoc.topicId);
      formData.append("content", editMatContent);
      formData.append("fileUrl", editMatFileUrl.trim());
      formData.append("keepAttachments", JSON.stringify(editMatAttachments));
      editMatNewFiles.forEach((f) => formData.append("files", f));

      const res = await fetch(`/api/pa-class/materials?id=${selectedDoc.id}`, {
        method: "PATCH",
        body: formData,
      });
      if (!res.ok) throw new Error("Failed to update PA material");
      const updated: PaMaterialRecord = await res.json();

      setTopics((prev) =>
        prev.map((topic) => {
          const withoutOld = (topic.materials ?? []).filter(
            (m) => m.id !== updated.id
          );
          if (topic.id === updated.topicId) {
            const existedInTopic = (topic.materials ?? []).some(
              (m) => m.id === updated.id
            );
            return {
              ...topic,
              materials: existedInTopic
                ? (topic.materials ?? []).map((m) =>
                    m.id === updated.id ? updated : m
                  )
                : [...withoutOld, updated],
            };
          }
          return { ...topic, materials: withoutOld };
        })
      );
      setSelectedTopicId(updated.topicId);
      setIsEditMaterialOpen(false);
    } catch (err) {
      console.error("Failed to update PA material:", err);
    } finally {
      setIsSavingMaterialEdit(false);
    }
  };

  const handleAppendImagesToDoc = React.useCallback(
    async (doc: PaMaterialRecord, files: File[]) => {
      if (!files.length) return;
      setIsQuickUploadingImg(true);
      try {
        const formData = new FormData();
        formData.append("id", doc.id);
        formData.append(
          "keepAttachments",
          JSON.stringify(getAllMaterialImages(doc))
        );
        files.forEach((f) => formData.append("files", f));

        const res = await fetch(`/api/pa-class/materials?id=${doc.id}`, {
          method: "PATCH",
          body: formData,
        });
        if (!res.ok) throw new Error("Failed to attach images");
        const updated: PaMaterialRecord = await res.json();
        setTopics((prev) =>
          prev.map((t) => ({
            ...t,
            materials: (t.materials ?? []).map((m) =>
              m.id === updated.id ? updated : m
            ),
          }))
        );
        const nextImgs = getAllMaterialImages(updated);
        if (nextImgs.length > 0) {
          setActiveImageIdx(nextImgs.length - 1);
        }
      } catch (err) {
        console.error("Failed to attach images to PA material:", err);
      } finally {
        setIsQuickUploadingImg(false);
      }
    },
    []
  );

  const handleRemoveImageFromDoc = async (
    doc: PaMaterialRecord,
    removeIndex: number
  ) => {
    setIsQuickUploadingImg(true);
    try {
      const currentImgs = getAllMaterialImages(doc);
      const removedUrl = currentImgs[removeIndex];
      const nextImgs = currentImgs.filter((_, i) => i !== removeIndex);
      const nextFileUrl =
        doc.fileUrl === removedUrl ? nextImgs[0] || "" : doc.fileUrl;

      const res = await fetch("/api/pa-class/materials", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: doc.id,
          fileUrl: nextFileUrl,
          attachments: nextImgs,
        }),
      });
      if (!res.ok) throw new Error("Failed to remove image");
      const updated: PaMaterialRecord = await res.json();
      setTopics((prev) =>
        prev.map((t) => ({
          ...t,
          materials: (t.materials ?? []).map((m) =>
            m.id === updated.id ? updated : m
          ),
        }))
      );
      setActiveImageIdx((prev) => Math.max(0, Math.min(prev, nextImgs.length - 1)));
    } catch (err) {
      console.error("Failed to remove image:", err);
    } finally {
      setIsQuickUploadingImg(false);
    }
  };

  // Global Ctrl+V clipboard image paste support inside Edit Material modal OR directly in Inline Reader
  React.useEffect(() => {
    if (isUploadModalOpen || isNewTopicModalOpen) return;
    const handlePaste = (e: ClipboardEvent) => {
      const items = e.clipboardData?.items;
      if (!items) return;

      const pastedFiles: File[] = [];
      for (let i = 0; i < items.length; i++) {
        const item = items[i];
        if (item.type.startsWith("image/")) {
          const blob = item.getAsFile();
          if (blob) {
            const ext = blob.type.split("/")[1] || "png";
            pastedFiles.push(
              new File([blob], `pa-chart-${Date.now()}-${i}.${ext}`, {
                type: blob.type,
              })
            );
          }
        }
      }

      if (pastedFiles.length === 0) return;

      if (isEditMaterialOpen) {
        e.preventDefault();
        setEditMatNewFiles((prev) => [...prev, ...pastedFiles]);
      } else if (viewMode === "READER" && selectedDoc) {
        const tag = (e.target as HTMLElement)?.tagName;
        if (tag === "INPUT" || tag === "TEXTAREA") return;
        e.preventDefault();
        handleAppendImagesToDoc(selectedDoc, pastedFiles);
      }
    };

    window.addEventListener("paste", handlePaste);
    return () => window.removeEventListener("paste", handlePaste);
  }, [
    isUploadModalOpen,
    isNewTopicModalOpen,
    isEditMaterialOpen,
    viewMode,
    selectedDoc,
    handleAppendImagesToDoc,
  ]);

  const handleDeleteDocument = async (docId: string) => {
    try {
      const res = await fetch(`/api/pa-class/materials?id=${docId}`, {
        method: "DELETE",
      });
      if (!res.ok) throw new Error("Failed to delete material");

      setTopics((prev) =>
        prev.map((topic) => ({
          ...topic,
          materials: (topic.materials ?? []).filter((m) => m.id !== docId),
        }))
      );
      if (selectedDoc?.id === docId) {
        const remaining = flatVisibleLessons.filter(
          (item) => item.doc.id !== docId
        );
        setSelectedDocId(remaining[0]?.doc.id ?? "");
      }
    } catch (error) {
      console.error("Failed to delete PA material:", error);
    }
  };

  const totalMaterialsCount = React.useMemo(
    () => topics.reduce((acc, t) => acc + (t.materials?.length ?? 0), 0),
    [topics]
  );

  const activeChartUrl =
    activeDocImages[activeImageIdx] ?? activeDocImages[0] ?? null;

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Left Sidebar: Accordion Curriculum Tree + Favorites + Global Search */}
        <div className="lg:col-span-4 xl:col-span-3 flex flex-col rounded-2xl border border-zinc-800/90 bg-[#0c0e13]/95 overflow-hidden shadow-2xl lg:sticky lg:top-4 max-h-[calc(100vh-120px)] min-h-[620px]">
          <div className="p-4 flex items-center justify-between gap-2 bg-[#11141c]">
            <div>
              <h3 className="text-sm font-semibold text-zinc-100 flex items-center gap-2">
                <BookOpen className="size-4 text-emerald-400" />
                <span>{isEn ? "PA Academy" : "PA Akademi"}</span>
              </h3>
              <p className="text-[11px] text-zinc-400 mt-0.5">
                {isEn
                  ? `${topics.length} Modules • ${totalMaterialsCount} Lessons`
                  : `${topics.length} Modül • ${totalMaterialsCount} Ders`}
              </p>
            </div>
            <Button
              size="sm"
              onClick={() => setIsNewTopicModalOpen(true)}
              className="rounded-full bg-emerald-500 hover:bg-emerald-400 text-zinc-950 font-semibold h-8 px-3 shadow-[0_0_15px_rgba(16,185,129,0.2)] cursor-pointer"
            >
              <Plus className="size-3.5 mr-1 stroke-[2.5]" />
              {isEn ? "New Module" : "Yeni Konu"}
            </Button>
          </div>

          {/* Global Full-Text Search & Type Filter Pills */}
          <div className="px-3 pb-3 space-y-2.5 bg-[#11141c]">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 size-3.5 -translate-y-1/2 text-zinc-500" />
              <Input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={
                  isEn
                    ? "Search topics, lessons, or #tags..."
                    : "Konu, ders başlığı veya #etiket ara..."
                }
                className="h-8 rounded-full pl-8 pr-7 text-xs bg-[#090b0f] border-zinc-800 text-zinc-100 placeholder:text-zinc-500 focus-visible:border-emerald-500"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery("")}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-zinc-500 hover:text-zinc-300 cursor-pointer"
                >
                  <X className="size-3.5" />
                </button>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-1">
              {(
                [
                  { id: "ALL", tr: "Tümü", en: "All" },
                  { id: "LESSON", tr: "Ders", en: "Lesson" },
                  { id: "CHARTS", tr: "Grafikli", en: "With Charts" },
                  { id: "PDF", tr: "PDF", en: "PDF" },
                  { id: "VIDEO", tr: "Video", en: "Video" },
                ] as const
              ).map((pill) => {
                const active = typeFilter === pill.id;
                return (
                  <button
                    key={pill.id}
                    type="button"
                    onClick={() => setTypeFilter(pill.id)}
                    className={`rounded-full px-2.5 py-0.5 text-[11px] font-medium transition-all cursor-pointer border ${
                      active
                        ? "bg-emerald-500/20 border-emerald-500/50 text-emerald-300 shadow-sm"
                        : "bg-[#090b0f] border-zinc-800 text-zinc-400 hover:text-zinc-200 hover:border-zinc-700"
                    }`}
                  >
                    {isEn ? pill.en : pill.tr}
                  </button>
                );
              })}
            </div>
          </div>

          <Separator className="bg-zinc-800/90" />

          {/* Flexible Accordion Curriculum Tree */}
          <div className="flex-1 overflow-y-auto p-2.5 space-y-2">
            {/* Pinned Favorites / Starred Rules Section */}
            {favoriteMaterials.length > 0 && (
              <div className="rounded-xl border border-amber-500/30 bg-amber-500/5 p-2 space-y-1">
                <div className="flex items-center justify-between px-1.5 py-0.5">
                  <span className="text-[11px] font-semibold text-amber-300 flex items-center gap-1.5">
                    <Star className="size-3.5 fill-amber-400 text-amber-400" />
                    {isEn
                      ? "Starred Rules / Favorites"
                      : "Yıldızlı Kurallar / Favoriler"}
                  </span>
                  <Badge
                    variant="outline"
                    className="border-amber-500/40 bg-amber-500/15 text-amber-300 font-mono text-[10px] px-1.5 py-0"
                  >
                    {favoriteMaterials.length}
                  </Badge>
                </div>
                <div className="space-y-0.5">
                  {favoriteMaterials.map(({ doc }) => {
                    const isSelected = selectedDoc?.id === doc.id;
                    return (
                      <button
                        key={`fav-${doc.id}`}
                        type="button"
                        onClick={() => selectLesson(doc)}
                        className={`w-full flex items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 text-left text-xs transition-colors cursor-pointer ${
                          isSelected
                            ? "bg-amber-500/20 text-amber-200 font-medium border border-amber-500/40"
                            : "text-zinc-300 hover:bg-zinc-800/70 hover:text-white"
                        }`}
                      >
                        <span className="truncate flex-1">{doc.title}</span>
                        <Star className="size-3 shrink-0 fill-amber-400 text-amber-400" />
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {isLoading ? (
              <div className="flex items-center justify-center py-12 text-zinc-400 text-xs gap-2">
                <Loader2 className="size-4 animate-spin text-emerald-400" />
                <span>
                  {isEn ? "Loading curriculum..." : "Müfredat yükleniyor..."}
                </span>
              </div>
            ) : filteredTopics.length === 0 ? (
              <div className="py-12 px-3 text-center text-xs text-zinc-500">
                {isEn
                  ? "No matching lessons or modules found."
                  : "Arama kriterine uygun konu veya ders bulunamadı."}
              </div>
            ) : (
              filteredTopics.map((topic, topicIdx) => {
                const isActiveTopic = activeTopic?.id === topic.id;
                const isSearchActive =
                  searchQuery.trim().length > 0 || typeFilter !== "ALL";
                const isExpanded =
                  isSearchActive ||
                  Boolean(expandedTopicIds[topic.id]) ||
                  isActiveTopic;
                const count = topic.materials?.length ?? 0;
                const { num, cleanTitle } = extractModuleNumberBadge(
                  topic.title,
                  topicIdx
                );

                return (
                  <div
                    key={topic.id}
                    className={`rounded-xl border transition-all overflow-hidden ${
                      isActiveTopic
                        ? "border-emerald-500/40 bg-[#111621]"
                        : "border-zinc-800/70 bg-[#0e1118]/80 hover:border-zinc-700/80"
                    }`}
                  >
                    {/* Module Header Row */}
                    <div
                      className={`group flex items-center justify-between gap-1.5 px-2.5 py-2.5 transition-colors ${
                        isActiveTopic
                          ? "bg-emerald-500/10 text-emerald-200"
                          : "text-zinc-200 hover:bg-zinc-800/50"
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => handleToggleTopicAccordion(topic)}
                        className="flex flex-1 items-center gap-2 min-w-0 text-left cursor-pointer"
                      >
                        <span
                          className={`inline-flex size-6 shrink-0 items-center justify-center rounded-md font-mono text-[11px] font-bold border ${
                            isActiveTopic
                              ? "border-emerald-500/50 bg-emerald-500/20 text-emerald-300"
                              : "border-zinc-700 bg-zinc-900 text-zinc-400"
                          }`}
                        >
                          {num}
                        </span>
                        <span className="text-xs font-semibold leading-snug break-words flex-1">
                          {cleanTitle}
                        </span>
                        {isExpanded ? (
                          <ChevronDown className="size-3.5 shrink-0 text-zinc-400" />
                        ) : (
                          <ChevronRight className="size-3.5 shrink-0 text-zinc-500" />
                        )}
                      </button>

                      <div className="flex items-center gap-0.5 shrink-0">
                        <Badge
                          variant="outline"
                          className={`text-[10px] font-mono px-1.5 py-0 ${
                            isActiveTopic
                              ? "border-emerald-500/40 bg-emerald-500/20 text-emerald-300"
                              : "border-zinc-700 bg-zinc-900 text-zinc-400"
                          }`}
                        >
                          {count}
                        </Badge>

                        <button
                          type="button"
                          onClick={(e) => handleOpenEditTopic(topic, e)}
                          title={isEn ? "Rename module" : "Konu başlığını düzenle"}
                          className="opacity-0 group-hover:opacity-100 focus:opacity-100 inline-flex size-6 items-center justify-center rounded-md text-zinc-400 hover:text-emerald-300 hover:bg-emerald-500/10 transition-all cursor-pointer"
                        >
                          <Pencil className="size-3" />
                        </button>

                        <AlertDialog>
                          <AlertDialogTrigger
                            render={
                              <button
                                type="button"
                                onClick={(e) => e.stopPropagation()}
                                title={
                                  isEn
                                    ? `Delete "${topic.title}"`
                                    : `"${topic.title}" konusunu sil`
                                }
                                className="opacity-0 group-hover:opacity-100 focus:opacity-100 inline-flex size-6 items-center justify-center rounded-md text-zinc-400 hover:text-rose-400 hover:bg-rose-500/10 transition-all cursor-pointer"
                              />
                            }
                          >
                            <Trash2 className="size-3" />
                          </AlertDialogTrigger>
                          <AlertDialogContent className="bg-[#0e1117] border border-zinc-800 text-zinc-100">
                            <AlertDialogHeader>
                              <AlertDialogTitle className="text-white">
                                {isEn ? "Delete Topic?" : "Konu Silinsin mi?"}
                              </AlertDialogTitle>
                              <AlertDialogDescription className="text-zinc-400">
                                {isEn ? (
                                  <>
                                    Are you sure? This will permanently delete{" "}
                                    <span className="font-semibold text-zinc-200">
                                      {topic.title}
                                    </span>{" "}
                                    and all {count} materials inside it.
                                  </>
                                ) : (
                                  <>
                                    Emin misiniz? Bu işlem{" "}
                                    <span className="font-semibold text-zinc-200">
                                      {topic.title}
                                    </span>{" "}
                                    konusunu ve içindeki {count} materyali kalıcı
                                    olarak silecektir.
                                  </>
                                )}
                              </AlertDialogDescription>
                            </AlertDialogHeader>
                            <AlertDialogFooter className="bg-[#0b0d12] border-zinc-800">
                              <AlertDialogCancel className="border-zinc-700 bg-zinc-900 text-zinc-300 hover:bg-zinc-800 cursor-pointer">
                                {isEn ? "Cancel" : "İptal"}
                              </AlertDialogCancel>
                              <AlertDialogAction
                                onClick={() => handleDeleteTopic(topic.id)}
                                className="bg-rose-600 hover:bg-rose-500 text-white font-semibold cursor-pointer"
                              >
                                {isEn ? "Delete" : "Sil"}
                              </AlertDialogAction>
                            </AlertDialogFooter>
                          </AlertDialogContent>
                        </AlertDialog>
                      </div>
                    </div>

                    {/* Accordion Lesson Sub-Rows */}
                    {isExpanded && count > 0 && (
                      <div className="border-t border-zinc-800/70 bg-[#090b10]/90 p-1.5 space-y-0.5">
                        {topic.materials.map((doc, idx) => {
                          const isDocSelected =
                            selectedDoc?.id === doc.id && viewMode === "READER";
                          const imgs = getAllMaterialImages(doc);
                          return (
                            <div
                              key={doc.id}
                              onClick={() => selectLesson(doc, topic.id)}
                              className={`group/doc flex items-center justify-between gap-2 rounded-lg px-2 py-1.5 text-left transition-all cursor-pointer ${
                                isDocSelected
                                  ? "bg-emerald-500/15 border border-emerald-500/40 text-emerald-200 shadow-sm"
                                  : "text-zinc-400 hover:bg-zinc-800/60 hover:text-zinc-100 border border-transparent"
                              }`}
                            >
                              <div className="flex items-center gap-2 min-w-0 flex-1">
                                <span className="font-mono text-[10px] text-zinc-500 w-4 shrink-0">
                                  {idx + 1}.
                                </span>
                                <span className="text-xs leading-snug line-clamp-1 flex-1">
                                  {doc.title}
                                </span>
                              </div>

                              <div className="flex items-center gap-1 shrink-0">
                                {imgs.length > 0 && (
                                  <span className="inline-flex items-center gap-0.5 rounded bg-emerald-500/10 border border-emerald-500/25 px-1 py-0 font-mono text-[9px] text-emerald-400">
                                    <ImageIcon className="size-2.5" />
                                    {imgs.length}
                                  </span>
                                )}
                                <button
                                  type="button"
                                  onClick={(e) => handleToggleFavorite(doc, e)}
                                  title={
                                    doc.isFavorite
                                      ? isEn
                                        ? "Remove from favorites"
                                        : "Favorilerden çıkar"
                                      : isEn
                                      ? "Pin to favorites"
                                      : "Favorilere sabitle"
                                  }
                                  className={`p-0.5 rounded transition-opacity cursor-pointer ${
                                    doc.isFavorite
                                      ? "opacity-100 text-amber-400"
                                      : "opacity-0 group-hover/doc:opacity-100 text-zinc-500 hover:text-amber-300"
                                  }`}
                                >
                                  <Star
                                    className={`size-3 ${
                                      doc.isFavorite ? "fill-amber-400" : ""
                                    }`}
                                  />
                                </button>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </div>

        {/* Right Main Workspace: Inline Reader (Default) OR Topic Grid */}
        <div className="lg:col-span-8 xl:col-span-9 flex flex-col rounded-2xl border border-zinc-800/90 bg-[#0c0e13]/95 overflow-hidden shadow-2xl min-h-[620px]">
          {/* Workspace Top Bar */}
          <div className="p-4 sm:px-5 flex flex-wrap items-center justify-between gap-3 bg-[#11141c] border-b border-zinc-800/90">
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <Badge
                  variant="outline"
                  className="border-emerald-500/35 bg-emerald-500/10 text-emerald-300 font-mono text-[11px]"
                >
                  {(selectedDocTopic ?? activeTopic)?.title ??
                    (isEn ? "Curriculum" : "Müfredat")}
                </Badge>
                {activeTopic && (
                  <button
                    type="button"
                    onClick={(e) => handleOpenEditTopic(activeTopic, e)}
                    className="inline-flex items-center gap-1 rounded-md border border-zinc-700/80 bg-zinc-900/90 px-2 py-0.5 text-[11px] text-zinc-400 hover:text-emerald-300 hover:border-emerald-500/40 transition-colors cursor-pointer"
                  >
                    <Pencil className="size-3" />
                    <span>{isEn ? "Rename Topic" : "Konu Adını Düzenle"}</span>
                  </button>
                )}
              </div>
              <p className="text-xs text-zinc-400 mt-1">
                {viewMode === "READER"
                  ? isEn
                    ? "Inline Academy Reader — Read formatted notes, inspect charts with zoom, or press Ctrl+V to attach new screenshots."
                    : "Satır İçi Akademi Okuyucusu — Formatlı ders notlarını okuyun, grafikleri tam ekran inceleyin veya Ctrl+V ile grafik yapıştırın."
                  : isEn
                  ? `Showing ${activeTopic?.materials?.length ?? 0} lessons in card grid view — click any card to open in Inline Reader.`
                  : `Kart özetinde ${activeTopic?.materials?.length ?? 0} ders listeleniyor — satır içi okuyucuda açmak için bir karta tıklayın.`}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {/* View Switcher: Inline Reader vs Topic Grid */}
              <div className="inline-flex items-center rounded-full border border-zinc-800 bg-[#090b10] p-0.5">
                <button
                  type="button"
                  onClick={() => setViewMode("READER")}
                  className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-medium transition-all cursor-pointer ${
                    viewMode === "READER"
                      ? "bg-emerald-500 text-zinc-950 font-semibold shadow-sm"
                      : "text-zinc-400 hover:text-zinc-200"
                  }`}
                >
                  <BookOpen className="size-3.5" />
                  <span>{isEn ? "Reader" : "Okuyucu"}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode("GRID")}
                  className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-medium transition-all cursor-pointer ${
                    viewMode === "GRID"
                      ? "bg-emerald-500 text-zinc-950 font-semibold shadow-sm"
                      : "text-zinc-400 hover:text-zinc-200"
                  }`}
                >
                  <LayoutGrid className="size-3.5" />
                  <span>{isEn ? "Topic Grid" : "Kart Özeti"}</span>
                </button>
              </div>

              <Button
                size="sm"
                onClick={() => setIsUploadModalOpen(true)}
                disabled={!activeTopic}
                className="rounded-full bg-emerald-500 hover:bg-emerald-400 text-zinc-950 font-semibold h-8 px-3.5 shadow-[0_0_20px_rgba(16,185,129,0.25)] cursor-pointer"
              >
                <Upload className="size-3.5 mr-1.5 stroke-[2.5]" />
                {isEn ? "Add Lesson / Media" : "Ders / Medya Ekle"}
              </Button>
            </div>
          </div>

          {/* Main Content Body */}
          <div className="p-4 sm:p-6 flex-1 flex flex-col">
            {isLoading ? (
              <div className="flex flex-col items-center justify-center h-80 text-center">
                <Loader2 className="size-6 animate-spin text-emerald-400 mb-2" />
                <p className="text-sm text-zinc-400">
                  {isEn
                    ? "Loading academy materials..."
                    : "Akademi materyalleri yükleniyor..."}
                </p>
              </div>
            ) : viewMode === "READER" && selectedDoc ? (
              /* INLINE ACADEMY READER MODE */
              <div className="flex-1 flex flex-col justify-between gap-6">
                <div className="space-y-5">
                  {/* Lesson Header & Actions */}
                  <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3 rounded-xl border border-zinc-800/90 bg-[#11151f]/90 p-4">
                    <div className="flex items-start gap-3 min-w-0 flex-1">
                      {getDocumentCardIcon(selectedDoc.type)}
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2 mb-1">
                          <Badge
                            variant="outline"
                            className={`font-mono text-[10px] font-semibold uppercase px-2 py-0 ${getFileTypeBadgeStyle(
                              selectedDoc.type
                            )}`}
                          >
                            {selectedDoc.type}
                          </Badge>
                          {activeDocImages.length > 0 && (
                            <Badge
                              variant="outline"
                              className="border-emerald-500/35 bg-emerald-500/10 text-emerald-300 font-mono text-[10px]"
                            >
                              {isEn
                                ? `${activeDocImages.length} Chart${
                                    activeDocImages.length > 1 ? "s" : ""
                                  }`
                                : `${activeDocImages.length} Grafik`}
                            </Badge>
                          )}
                          {currentFlatIdx !== -1 && (
                            <span className="font-mono text-[11px] text-zinc-400">
                              {isEn ? "Lesson" : "Ders"} {currentFlatIdx + 1} /{" "}
                              {flatVisibleLessons.length}
                            </span>
                          )}
                        </div>
                        <h2 className="text-base sm:text-lg font-bold text-white leading-snug break-words">
                          {selectedDoc.title}
                        </h2>
                      </div>
                    </div>

                    {/* Favorite Star, Edit Lesson, Open Link, Delete */}
                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => handleToggleFavorite(selectedDoc)}
                        className={`h-8 px-2.5 text-xs cursor-pointer ${
                          selectedDoc.isFavorite
                            ? "border-amber-500/50 bg-amber-500/15 text-amber-300 hover:bg-amber-500/25"
                            : "border-zinc-700 bg-zinc-900 text-zinc-300 hover:text-amber-300 hover:border-amber-500/40"
                        }`}
                      >
                        <Star
                          className={`size-3.5 mr-1 ${
                            selectedDoc.isFavorite
                              ? "fill-amber-400 text-amber-400"
                              : ""
                          }`}
                        />
                        {selectedDoc.isFavorite
                          ? isEn
                            ? "Starred"
                            : "Yıldızlı"
                          : isEn
                          ? "Star Rule"
                          : "Yıldızla"}
                      </Button>

                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => handleOpenEditMaterial(selectedDoc)}
                        className="h-8 px-3 text-xs border-emerald-500/40 bg-emerald-500/10 text-emerald-300 hover:bg-emerald-500/20 cursor-pointer"
                      >
                        <Pencil className="size-3.5 mr-1" />
                        {isEn ? "Edit Lesson" : "Dersi Düzenle"}
                      </Button>

                      {selectedDoc.fileUrl &&
                        !selectedDoc.fileUrl.startsWith("#") && (
                          <a
                            href={selectedDoc.fileUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center justify-center gap-1 rounded-lg border border-zinc-700 bg-zinc-900 px-2.5 h-8 text-xs font-medium text-zinc-200 hover:bg-zinc-800 transition-colors"
                          >
                            <ExternalLink className="size-3.5 text-emerald-400" />
                            <span>{isEn ? "Original" : "Orijinal"}</span>
                          </a>
                        )}

                      <AlertDialog>
                        <AlertDialogTrigger
                          render={
                            <Button
                              variant="ghost"
                              size="icon-sm"
                              title={
                                isEn ? "Delete material" : "Materyali sil"
                              }
                              className="size-8 rounded-lg border border-zinc-700/80 bg-[#0d1017]/90 text-zinc-400 hover:text-rose-400 hover:border-rose-500/40 hover:bg-rose-500/10 cursor-pointer"
                            />
                          }
                        >
                          <Trash2 className="size-3.5" />
                        </AlertDialogTrigger>
                        <AlertDialogContent className="bg-[#0e1117] border border-zinc-800 text-zinc-100">
                          <AlertDialogHeader>
                            <AlertDialogTitle className="text-white">
                              {isEn
                                ? "Delete Material?"
                                : "Materyal Silinsin mi?"}
                            </AlertDialogTitle>
                            <AlertDialogDescription className="text-zinc-400">
                              {isEn ? (
                                <>
                                  Are you sure? This will permanently delete{" "}
                                  <span className="font-semibold text-zinc-200">
                                    {selectedDoc.title}
                                  </span>
                                  .
                                </>
                              ) : (
                                <>
                                  Emin misiniz? Bu işlem{" "}
                                  <span className="font-semibold text-zinc-200">
                                    {selectedDoc.title}
                                  </span>{" "}
                                  materyalini kalıcı olarak silecektir.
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
                                handleDeleteDocument(selectedDoc.id)
                              }
                              className="bg-rose-600 hover:bg-rose-500 text-white font-semibold cursor-pointer"
                            >
                              {isEn ? "Delete" : "Sil"}
                            </AlertDialogAction>
                          </AlertDialogFooter>
                        </AlertDialogContent>
                      </AlertDialog>
                    </div>
                  </div>

                  {/* Top Section: Rich Formatted Lesson Note */}
                  {selectedDoc.content && (
                    <div className="rounded-xl border border-zinc-800/90 bg-[#090b10] p-5 shadow-inner">
                      <div className="flex items-center justify-between mb-3 pb-2 border-b border-zinc-800/80">
                        <span className="text-xs font-semibold uppercase tracking-wider text-emerald-400 flex items-center gap-1.5">
                          <BookOpen className="size-3.5" />
                          {isEn
                            ? "Price Action Rule & Lesson Notes"
                            : "Price Action Kuralı & Ders Notu"}
                        </span>
                      </div>
                      <RichLessonMarkdown content={selectedDoc.content} />
                    </div>
                  )}

                  {/* Inline PDF Viewer */}
                  {getAllMaterialPdfs(selectedDoc).length > 0 && (
                    <div className="space-y-4">
                      {getAllMaterialPdfs(selectedDoc).map((pdfUrl, idx) => (
                        <div
                          key={`${pdfUrl}-${idx}`}
                          className="overflow-hidden rounded-xl border border-zinc-800 bg-[#07090d]"
                        >
                          <div className="flex items-center justify-between border-b border-zinc-800/80 bg-[#11141c] px-4 py-2.5">
                            <div className="flex items-center gap-2 text-xs font-medium text-zinc-200">
                              <FileText className="size-4 text-rose-400" />
                              <span>
                                {selectedDoc.title}
                                {getAllMaterialPdfs(selectedDoc).length > 1
                                  ? ` (PDF ${idx + 1})`
                                  : ""}
                              </span>
                            </div>
                            <div className="flex items-center gap-2">
                              <a
                                href={pdfUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 rounded-md border border-emerald-500/35 bg-emerald-500/15 px-2.5 py-1 text-[11px] font-semibold text-emerald-300 hover:bg-emerald-500/25 transition-colors"
                              >
                                <ExternalLink className="size-3" />
                                {isEn ? "Open in New Tab" : "Yeni Sekmede Aç"}
                              </a>
                              <a
                                href={pdfUrl}
                                download
                                className="inline-flex items-center gap-1 rounded-md border border-zinc-700 bg-zinc-900 px-2.5 py-1 text-[11px] font-medium text-zinc-200 hover:bg-zinc-800 transition-colors"
                              >
                                <Download className="size-3 text-emerald-400" />
                                {isEn ? "Download" : "İndir"}
                              </a>
                            </div>
                          </div>
                          <iframe
                            src={`${pdfUrl}#toolbar=1&navpanes=0&view=FitH`}
                            className="w-full h-[68vh] rounded-b-xl border-0 bg-[#07090d]"
                            title={`${selectedDoc.title} PDF ${idx + 1}`}
                          />
                        </div>
                      ))}
                    </div>
                  )}

                  {/* Video Player or Google Drive Link */}
                  {selectedDoc.type === "VIDEO" && selectedDoc.fileUrl && (
                    <div className="rounded-xl border border-zinc-800 bg-[#07090d] p-4">
                      {selectedDoc.fileUrl.includes("drive.google.com") ? (
                        <div className="flex flex-col items-center justify-center gap-3 py-8 text-center">
                          <Video className="size-12 text-sky-400" />
                          <p className="text-sm font-medium text-zinc-200">
                            {isEn
                              ? "Google Drive Video Archive / Lesson"
                              : "Google Drive Video Arşivi / Ders"}
                          </p>
                          <a
                            href={selectedDoc.fileUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-2 rounded-full bg-sky-500 hover:bg-sky-400 text-zinc-950 font-semibold px-5 py-2 text-xs transition-colors"
                          >
                            <ExternalLink className="size-4" />
                            {isEn
                              ? "Open Google Drive Videos"
                              : "Google Drive Videolarını Aç"}
                          </a>
                        </div>
                      ) : (
                        <video
                          src={selectedDoc.fileUrl}
                          controls
                          className="w-full max-h-[65vh] rounded-lg bg-black"
                        />
                      )}
                    </div>
                  )}

                  {/* Bottom Section: Interactive Chart Stage & Thumbnail Strip */}
                  <div className="rounded-xl border border-zinc-800/90 bg-[#080a0f] overflow-hidden">
                    <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 bg-[#10141d] border-b border-zinc-800/80">
                      <div className="flex items-center gap-2">
                        <ImageIcon className="size-4 text-emerald-400" />
                        <span className="text-xs font-semibold text-zinc-200">
                          {isEn
                            ? "Interactive Chart Stage"
                            : "İnteraktif Grafik Sahnesi"}
                        </span>
                        {activeDocImages.length > 0 && (
                          <Badge
                            variant="outline"
                            className="border-emerald-500/40 bg-emerald-500/15 text-emerald-300 font-mono text-[10px]"
                          >
                            {activeImageIdx + 1} / {activeDocImages.length}
                          </Badge>
                        )}
                      </div>

                      <div className="flex items-center gap-2">
                        <input
                          ref={readerAddImageInputRef}
                          type="file"
                          accept="image/*"
                          multiple
                          className="hidden"
                          onChange={(e) => {
                            if (
                              e.target.files &&
                              e.target.files.length > 0 &&
                              selectedDoc
                            ) {
                              handleAppendImagesToDoc(
                                selectedDoc,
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
                          disabled={isQuickUploadingImg}
                          onClick={() =>
                            readerAddImageInputRef.current?.click()
                          }
                          className="h-7 px-2.5 text-[11px] border-emerald-500/40 bg-emerald-500/10 text-emerald-300 hover:bg-emerald-500/20 cursor-pointer"
                        >
                          {isQuickUploadingImg ? (
                            <Loader2 className="size-3 mr-1 animate-spin" />
                          ) : (
                            <Plus className="size-3 mr-1" />
                          )}
                          {isEn
                            ? "Add Chart (or Ctrl+V)"
                            : "Grafik Ekle (veya Ctrl+V)"}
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
                            <ZoomIn className="size-3.5 mr-1 text-emerald-400" />
                            {isEn ? "Full Zoom" : "Tam Ekran & Zoom"}
                          </Button>
                        )}
                      </div>
                    </div>

                    {activeChartUrl ? (
                      <div className="p-3 sm:p-4 space-y-3">
                        {/* Active Chart Stage */}
                        <div className="relative group/stage flex items-center justify-center rounded-xl border border-zinc-800/80 bg-[#05070a] p-2 min-h-[260px]">
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img
                            src={activeChartUrl}
                            alt={`${selectedDoc.title} - Chart ${
                              activeImageIdx + 1
                            }`}
                            onClick={() => {
                              setLightboxZoom(100);
                              setIsLightboxOpen(true);
                            }}
                            className="w-full h-auto max-h-[62vh] object-contain rounded-lg cursor-zoom-in"
                          />

                          {/* Remove current chart button */}
                          <button
                            type="button"
                            disabled={isQuickUploadingImg}
                            onClick={() =>
                              handleRemoveImageFromDoc(
                                selectedDoc,
                                activeImageIdx
                              )
                            }
                            title={
                              isEn ? "Remove this chart" : "Bu grafiği kaldır"
                            }
                            className="absolute top-3 right-3 inline-flex items-center justify-center rounded-lg bg-black/80 border border-zinc-700 p-1.5 text-zinc-400 hover:text-rose-400 hover:border-rose-500/50 opacity-0 group-hover/stage:opacity-100 transition-opacity cursor-pointer"
                          >
                            <X className="size-4" />
                          </button>

                          {/* Prev / Next Overlay Arrows when multiple charts exist */}
                          {activeDocImages.length > 1 && (
                            <>
                              <button
                                type="button"
                                onClick={() =>
                                  setActiveImageIdx((prev) =>
                                    prev > 0
                                      ? prev - 1
                                      : activeDocImages.length - 1
                                  )
                                }
                                className="absolute left-3 top-1/2 -translate-y-1/2 inline-flex size-9 items-center justify-center rounded-full bg-black/80 border border-zinc-700 text-zinc-200 hover:border-emerald-500 hover:text-emerald-300 transition-colors cursor-pointer shadow-lg"
                                title={isEn ? "Previous chart" : "Önceki grafik"}
                              >
                                <ChevronLeft className="size-5" />
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  setActiveImageIdx((prev) =>
                                    prev < activeDocImages.length - 1
                                      ? prev + 1
                                      : 0
                                  )
                                }
                                className="absolute right-3 top-1/2 -translate-y-1/2 inline-flex size-9 items-center justify-center rounded-full bg-black/80 border border-zinc-700 text-zinc-200 hover:border-emerald-500 hover:text-emerald-300 transition-colors cursor-pointer shadow-lg"
                                title={isEn ? "Next chart" : "Sonraki grafik"}
                              >
                                <ChevronRight className="size-5" />
                              </button>
                            </>
                          )}
                        </div>

                        {/* Thumbnail Strip */}
                        {activeDocImages.length > 1 && (
                          <div className="flex items-center gap-2.5 overflow-x-auto pb-1 pt-1">
                            {activeDocImages.map((imgUrl, idx) => {
                              const isThumbActive = idx === activeImageIdx;
                              return (
                                <button
                                  key={`${imgUrl}-${idx}`}
                                  type="button"
                                  onClick={() => setActiveImageIdx(idx)}
                                  className={`relative h-16 w-28 shrink-0 rounded-lg overflow-hidden border-2 transition-all cursor-pointer ${
                                    isThumbActive
                                      ? "border-emerald-400 ring-2 ring-emerald-500/30 scale-[1.02]"
                                      : "border-zinc-800 opacity-65 hover:opacity-100 hover:border-zinc-600"
                                  }`}
                                >
                                  {/* eslint-disable-next-line @next/next/no-img-element */}
                                  <img
                                    src={imgUrl}
                                    alt={`Thumbnail ${idx + 1}`}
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
                        onClick={() => readerAddImageInputRef.current?.click()}
                        className="m-4 rounded-xl border border-dashed border-zinc-800 bg-[#090b10]/60 py-8 px-4 text-center text-xs text-zinc-500 hover:border-emerald-500/40 hover:text-zinc-300 transition-colors cursor-pointer"
                      >
                        <ImageIcon className="size-7 text-zinc-600 mx-auto mb-2" />
                        <p>
                          {isEn
                            ? "No chart image attached to this lesson yet. Click here or press Ctrl+V to paste a chart screenshot."
                            : "Bu derse henüz grafik görseli eklenmemiş. Görsel seçmek için tıklayın veya doğrudan Ctrl+V ile grafik yapıştırın."}
                        </p>
                      </div>
                    )}
                  </div>
                </div>

                {/* Seamless Lesson Footer Navigation (Across Modules) */}
                <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 pt-4 border-t border-zinc-800/80">
                  <Button
                    type="button"
                    variant="outline"
                    disabled={!prevLessonEntry}
                    onClick={() =>
                      prevLessonEntry &&
                      selectLesson(
                        prevLessonEntry.doc,
                        prevLessonEntry.topic.id
                      )
                    }
                    className="h-10 rounded-xl border-zinc-800 bg-[#11151f] px-4 text-xs font-medium text-zinc-200 hover:border-emerald-500/50 hover:bg-emerald-500/10 hover:text-emerald-300 disabled:opacity-40 cursor-pointer justify-start"
                  >
                    <ChevronLeft className="size-4 mr-2 shrink-0 text-emerald-400" />
                    <div className="text-left truncate">
                      <div className="text-[10px] text-zinc-500">
                        {isEn ? "Previous Lesson" : "Önceki Ders"}
                      </div>
                      <div className="truncate max-w-[210px] font-semibold">
                        {prevLessonEntry
                          ? prevLessonEntry.doc.title
                          : isEn
                          ? "Start of Curriculum"
                          : "Müfredat Başı"}
                      </div>
                    </div>
                  </Button>

                  <Button
                    type="button"
                    variant="outline"
                    disabled={!nextLessonEntry}
                    onClick={() =>
                      nextLessonEntry &&
                      selectLesson(
                        nextLessonEntry.doc,
                        nextLessonEntry.topic.id
                      )
                    }
                    className="h-10 rounded-xl border-zinc-800 bg-[#11151f] px-4 text-xs font-medium text-zinc-200 hover:border-emerald-500/50 hover:bg-emerald-500/10 hover:text-emerald-300 disabled:opacity-40 cursor-pointer justify-end"
                  >
                    <div className="text-right truncate">
                      <div className="text-[10px] text-zinc-500">
                        {isEn ? "Next Lesson" : "Sonraki Ders"}
                      </div>
                      <div className="truncate max-w-[210px] font-semibold">
                        {nextLessonEntry
                          ? nextLessonEntry.doc.title
                          : isEn
                          ? "End of Curriculum"
                          : "Müfredat Sonu"}
                      </div>
                    </div>
                    <ChevronRight className="size-4 ml-2 shrink-0 text-emerald-400" />
                  </Button>
                </div>
              </div>
            ) : (activeTopic?.materials?.length ?? 0) === 0 ? (
              <div className="flex flex-col items-center justify-center h-72 text-center">
                <FolderOpen className="size-10 text-zinc-600 mb-2" />
                <p className="text-sm font-medium text-zinc-300">
                  {isEn
                    ? "No lessons or materials found for this selection"
                    : "Bu seçim için ders veya materyal bulunamadı"}
                </p>
                <p className="text-xs text-zinc-500 mt-1">
                  {isEn
                    ? 'Click "Add Lesson / Media" to add notes, charts, or videos.'
                    : "Not, grafik veya video eklemek için “Ders / Medya Ekle” butonuna tıklayın."}
                </p>
              </div>
            ) : (
              /* TOPIC CARD GRID VIEW */
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {(activeTopic?.materials ?? []).map((doc) => {
                  const images = getAllMaterialImages(doc);
                  const firstImg = images[0];
                  const cleanPreview = stripMarkdownForPreview(doc.content);

                  return (
                    <div
                      key={doc.id}
                      onClick={() => selectLesson(doc, activeTopic?.id)}
                      className="group relative flex flex-col justify-between gap-3 rounded-xl border border-zinc-800/90 bg-[#11141c]/90 p-4 text-left hover:border-emerald-500/50 hover:bg-[#151923] transition-all cursor-pointer shadow-lg"
                    >
                      {/* Top-Right Favorite & Delete Controls */}
                      <div
                        className="absolute top-3 right-3 z-10 flex items-center gap-1"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <button
                          type="button"
                          onClick={(e) => handleToggleFavorite(doc, e)}
                          title={
                            doc.isFavorite
                              ? isEn
                                ? "Remove from favorites"
                                : "Favorilerden çıkar"
                              : isEn
                              ? "Add to favorites"
                              : "Favorilere ekle"
                          }
                          className={`inline-flex size-7 items-center justify-center rounded-lg border transition-colors cursor-pointer ${
                            doc.isFavorite
                              ? "border-amber-500/40 bg-amber-500/15 text-amber-400"
                              : "border-zinc-700/80 bg-[#0d1017]/90 text-zinc-400 hover:text-amber-300"
                          }`}
                        >
                          <Star
                            className={`size-3.5 ${
                              doc.isFavorite ? "fill-amber-400" : ""
                            }`}
                          />
                        </button>

                        <AlertDialog>
                          <AlertDialogTrigger
                            render={
                              <Button
                                variant="ghost"
                                size="icon-sm"
                                title={
                                  isEn ? "Delete material" : "Materyali sil"
                                }
                                className="size-7 rounded-lg border border-zinc-700/80 bg-[#0d1017]/90 text-zinc-400 hover:text-rose-400 hover:border-rose-500/40 hover:bg-rose-500/10 cursor-pointer"
                              />
                            }
                          >
                            <Trash2 className="size-3.5" />
                          </AlertDialogTrigger>
                          <AlertDialogContent className="bg-[#0e1117] border border-zinc-800 text-zinc-100">
                            <AlertDialogHeader>
                              <AlertDialogTitle className="text-white">
                                {isEn
                                  ? "Delete Material?"
                                  : "Materyal Silinsin mi?"}
                              </AlertDialogTitle>
                              <AlertDialogDescription className="text-zinc-400">
                                {isEn ? (
                                  <>
                                    Are you sure? This will permanently delete{" "}
                                    <span className="font-semibold text-zinc-200">
                                      {doc.title}
                                    </span>
                                    .
                                  </>
                                ) : (
                                  <>
                                    Emin misiniz? Bu işlem{" "}
                                    <span className="font-semibold text-zinc-200">
                                      {doc.title}
                                    </span>{" "}
                                    materyalini kalıcı olarak silecektir.
                                  </>
                                )}
                              </AlertDialogDescription>
                            </AlertDialogHeader>
                            <AlertDialogFooter className="bg-[#0b0d12] border-zinc-800">
                              <AlertDialogCancel className="border-zinc-700 bg-zinc-900 text-zinc-300 hover:bg-zinc-800 cursor-pointer">
                                {isEn ? "Cancel" : "İptal"}
                              </AlertDialogCancel>
                              <AlertDialogAction
                                onClick={() => handleDeleteDocument(doc.id)}
                                className="bg-rose-600 hover:bg-rose-500 text-white font-semibold cursor-pointer"
                              >
                                {isEn ? "Delete" : "Sil"}
                              </AlertDialogAction>
                            </AlertDialogFooter>
                          </AlertDialogContent>
                        </AlertDialog>
                      </div>

                      <div className="space-y-3">
                        <div className="flex items-start gap-3 pr-16">
                          {getDocumentCardIcon(doc.type)}
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-2 mb-1">
                              <Badge
                                variant="outline"
                                className={`font-mono text-[10px] font-semibold uppercase px-2 py-0 ${getFileTypeBadgeStyle(
                                  doc.type
                                )}`}
                              >
                                {doc.type}
                              </Badge>
                              {images.length > 0 && (
                                <span className="text-[11px] font-mono text-emerald-400">
                                  {isEn
                                    ? `${images.length} Chart${
                                        images.length > 1 ? "s" : ""
                                      }`
                                    : `${images.length} Grafik`}
                                </span>
                              )}
                            </div>
                            <h4 className="text-sm font-semibold text-zinc-100 group-hover:text-emerald-300 transition-colors line-clamp-2">
                              {doc.title}
                            </h4>
                          </div>
                        </div>

                        {cleanPreview && (
                          <p className="text-xs text-zinc-300/90 line-clamp-3 whitespace-pre-wrap leading-relaxed bg-[#090b0f]/80 rounded-lg p-3 border border-zinc-800/70">
                            {cleanPreview}
                          </p>
                        )}

                        {firstImg && (
                          <div className="relative h-40 w-full overflow-hidden rounded-lg border border-zinc-800 bg-[#080a0e]">
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img
                              src={firstImg}
                              alt={doc.title}
                              className="h-full w-full object-cover group-hover:scale-105 transition-transform duration-300"
                            />
                            {images.length > 1 && (
                              <span className="absolute bottom-2 right-2 rounded-md bg-black/80 border border-zinc-700 px-2 py-0.5 font-mono text-[10px] text-emerald-300">
                                +{images.length - 1}{" "}
                                {isEn ? "more" : "görsel daha"}
                              </span>
                            )}
                          </div>
                        )}
                      </div>

                      <div className="flex items-center justify-between pt-2 border-t border-zinc-800/60 text-[11px] text-zinc-400">
                        <span>
                          {isEn
                            ? "Click to open in Inline Reader"
                            : "Satır içi okuyucuda açmak için tıklayın"}
                        </span>
                        <BookOpen className="size-3.5 text-zinc-500 group-hover:text-emerald-400 transition-colors" />
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Add New Topic Modal */}
      <Dialog open={isNewTopicModalOpen} onOpenChange={setIsNewTopicModalOpen}>
        <DialogContent className="sm:max-w-md bg-[#0e1117] border border-zinc-800 text-zinc-100">
          <DialogHeader>
            <DialogTitle className="text-white">
              {isEn ? "+ Add New PA Topic" : "+ Yeni PA Konusu Ekle"}
            </DialogTitle>
            <DialogDescription className="text-zinc-400">
              {isEn
                ? "Create a new topic module in the Price Action Academy sidebar."
                : "Price Action Akademisi sol menüsüne yeni bir konu modülü ekleyin."}
            </DialogDescription>
          </DialogHeader>

          <TopicForm
            onSubmitSuccess={handleAddTopic}
            onCancel={() => setIsNewTopicModalOpen(false)}
          />
        </DialogContent>
      </Dialog>

      {/* Edit Topic Title Modal */}
      <Dialog
        open={!!editingTopic}
        onOpenChange={(open) => !open && setEditingTopic(null)}
      >
        <DialogContent className="sm:max-w-md bg-[#0e1117] border border-zinc-800 text-zinc-100">
          <DialogHeader>
            <DialogTitle className="text-white">
              {isEn ? "Edit Module Title" : "Konu Başlığını Düzenle"}
            </DialogTitle>
            <DialogDescription className="text-zinc-400">
              {isEn
                ? "Update the curriculum module title."
                : "Müfredat modülünün başlığını güncelleyin."}
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSaveTopicEdit} className="space-y-4">
            <Input
              value={editTopicTitle}
              onChange={(e) => setEditTopicTitle(e.target.value)}
              placeholder={isEn ? "Module title..." : "Konu başlığı..."}
              className="bg-[#090b10] border-zinc-800 text-zinc-100 focus-visible:border-emerald-500"
            />
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setEditingTopic(null)}
                className="border-zinc-700 bg-zinc-900 text-zinc-300 cursor-pointer"
              >
                {isEn ? "Cancel" : "İptal"}
              </Button>
              <Button
                type="submit"
                disabled={isSavingTopicEdit || editTopicTitle.trim().length < 2}
                className="bg-emerald-500 hover:bg-emerald-400 text-zinc-950 font-semibold cursor-pointer"
              >
                {isSavingTopicEdit ? (
                  <Loader2 className="size-4 animate-spin mr-1.5" />
                ) : (
                  <Check className="size-4 mr-1.5" />
                )}
                {isEn ? "Save" : "Kaydet"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Upload Material Modal */}
      <Dialog open={isUploadModalOpen} onOpenChange={setIsUploadModalOpen}>
        <DialogContent className="sm:max-w-lg bg-[#0e1117] border border-zinc-800 text-zinc-100">
          <DialogHeader>
            <DialogTitle className="text-white">
              {isEn ? "Add Lesson / Media to Topic" : "Konuya Ders / Medya Ekle"}
            </DialogTitle>
            <DialogDescription className="text-zinc-400">
              {isEn ? "Adding to " : "Eklenecek konu: "}
              <span className="text-emerald-400 font-medium">
                {activeTopic?.title}
              </span>
            </DialogDescription>
          </DialogHeader>

          {uploadProgress && (
            <div className="flex items-center gap-2.5 rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-3.5 py-2.5 text-xs font-medium text-emerald-300">
              <Loader2 className="size-4 animate-spin shrink-0 text-emerald-400" />
              <span>{uploadProgress}</span>
            </div>
          )}

          <MaterialForm
            onSubmitSuccess={handleUploadMaterial}
            onCancel={() => setIsUploadModalOpen(false)}
          />
        </DialogContent>
      </Dialog>

      {/* Edit Existing Lesson / Material Modal */}
      <Dialog open={isEditMaterialOpen} onOpenChange={setIsEditMaterialOpen}>
        <DialogContent className="sm:max-w-2xl max-h-[90vh] overflow-y-auto bg-[#0e1117] border border-zinc-800 text-zinc-100">
          <DialogHeader>
            <DialogTitle className="text-white">
              {isEn ? "Edit Lesson / Material" : "Dersi / Materyali Düzenle"}
            </DialogTitle>
            <DialogDescription className="text-zinc-400">
              {isEn
                ? "Update lesson title, notes, module, or manage chart images (supports Ctrl+V paste)."
                : "Ders başlığını, notlarını, modülünü veya grafik görsellerini (Ctrl+V desteğiyle) güncelleyin."}
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleSaveMaterialEdit} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="sm:col-span-2 space-y-1.5">
                <label className="text-xs font-medium text-zinc-300">
                  {isEn ? "Lesson Title *" : "Ders Başlığı *"}
                </label>
                <Input
                  value={editMatTitle}
                  onChange={(e) => setEditMatTitle(e.target.value)}
                  className="bg-[#090b10] border-zinc-800 text-zinc-100 focus-visible:border-emerald-500"
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-medium text-zinc-300">
                  {isEn ? "Content Type" : "İçerik Türü"}
                </label>
                <select
                  value={editMatType}
                  onChange={(e) => setEditMatType(e.target.value)}
                  className="w-full h-9 rounded-md border border-zinc-800 bg-[#090b10] px-3 text-xs text-zinc-100 focus:border-emerald-500 focus:outline-none"
                >
                  <option value="LESSON">LESSON</option>
                  <option value="IMG">IMG</option>
                  <option value="PDF">PDF</option>
                  <option value="VIDEO">VIDEO</option>
                  <option value="DOCX">DOCX</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-zinc-300">
                  {isEn ? "Curriculum Module" : "Müfredat Konusu"}
                </label>
                <select
                  value={editMatTopicId}
                  onChange={(e) => setEditMatTopicId(e.target.value)}
                  className="w-full h-9 rounded-md border border-zinc-800 bg-[#090b10] px-3 text-xs text-zinc-100 focus:border-emerald-500 focus:outline-none"
                >
                  {topics.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.title}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-medium text-zinc-300">
                  {isEn
                    ? "External File / Video URL (Optional)"
                    : "Dosya / Video Bağlantısı (Opsiyonel)"}
                </label>
                <Input
                  value={editMatFileUrl}
                  onChange={(e) => setEditMatFileUrl(e.target.value)}
                  placeholder="https://... or /uploads/pa/..."
                  className="bg-[#090b10] border-zinc-800 text-xs text-zinc-100"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-medium text-zinc-300">
                {isEn
                  ? "Lesson Notes (Supports **Bold**, #Tags, Lists)"
                  : "Ders Notu (**Kalın**, #Etiket ve Liste destekli)"}
              </label>
              <Textarea
                value={editMatContent}
                onChange={(e) => setEditMatContent(e.target.value)}
                className="min-h-[140px] bg-[#090b10] border-zinc-800 text-xs text-zinc-100 font-mono leading-relaxed"
              />
            </div>

            {/* Existing & New Chart Attachments */}
            <div className="space-y-2 rounded-xl border border-zinc-800 bg-[#090b10] p-3">
              <div className="flex items-center justify-between">
                <label className="text-xs font-medium text-zinc-300">
                  {isEn
                    ? `Attached Charts (${editMatAttachments.length}) — Paste with Ctrl+V`
                    : `Ekli Grafikler (${editMatAttachments.length}) — Ctrl+V ile Yapıştır`}
                </label>
                <Input
                  type="file"
                  accept="image/*"
                  multiple
                  onChange={(e) => {
                    if (e.target.files && e.target.files.length > 0) {
                      setEditMatNewFiles((prev) => [
                        ...prev,
                        ...Array.from(e.target.files!),
                      ]);
                    }
                  }}
                  className="max-w-[220px] h-8 bg-[#0e1117] border-zinc-800 text-xs cursor-pointer"
                />
              </div>

              {editMatAttachments.length > 0 && (
                <div className="grid grid-cols-3 sm:grid-cols-4 gap-2 pt-1">
                  {editMatAttachments.map((url, idx) => (
                    <div
                      key={`${url}-${idx}`}
                      className="relative group rounded-lg overflow-hidden border border-zinc-800 bg-black h-20"
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={url}
                        alt=""
                        className="h-full w-full object-cover"
                      />
                      <button
                        type="button"
                        onClick={() =>
                          setEditMatAttachments((prev) =>
                            prev.filter((_, i) => i !== idx)
                          )
                        }
                        className="absolute top-1 right-1 rounded bg-black/80 p-1 text-zinc-300 hover:text-rose-400 cursor-pointer"
                      >
                        <X className="size-3" />
                      </button>
                    </div>
                  ))}
                </div>
              )}

              {editMatNewFiles.length > 0 && (
                <div className="flex flex-wrap gap-1.5 pt-1">
                  {editMatNewFiles.map((f, idx) => (
                    <span
                      key={idx}
                      className="inline-flex items-center gap-1 rounded-md border border-emerald-500/30 bg-emerald-500/10 px-2 py-0.5 text-[11px] text-emerald-300"
                    >
                      <ImageIcon className="size-3" />
                      <span className="truncate max-w-[140px]">{f.name}</span>
                      <button
                        type="button"
                        onClick={() =>
                          setEditMatNewFiles((prev) =>
                            prev.filter((_, i) => i !== idx)
                          )
                        }
                        className="hover:text-rose-400 cursor-pointer"
                      >
                        <X className="size-3" />
                      </button>
                    </span>
                  ))}
                </div>
              )}
            </div>

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setIsEditMaterialOpen(false)}
                className="border-zinc-700 bg-zinc-900 text-zinc-300 cursor-pointer"
              >
                {isEn ? "Cancel" : "İptal"}
              </Button>
              <Button
                type="submit"
                disabled={isSavingMaterialEdit}
                className="bg-emerald-500 hover:bg-emerald-400 text-zinc-950 font-semibold cursor-pointer"
              >
                {isSavingMaterialEdit ? (
                  <Loader2 className="size-4 animate-spin mr-1.5" />
                ) : (
                  <Check className="size-4 mr-1.5" />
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
                  {selectedDoc?.title}
                </DialogTitle>
                {activeDocImages.length > 1 && (
                  <Badge
                    variant="outline"
                    className="border-emerald-500/40 bg-emerald-500/15 text-emerald-300 font-mono text-xs"
                  >
                    {activeImageIdx + 1} / {activeDocImages.length}
                  </Badge>
                )}
              </div>

              {/* Zoom Controls */}
              <div className="flex items-center gap-1.5">
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() =>
                    setLightboxZoom((z) => Math.max(100, z - 25))
                  }
                  className="h-7 px-2 text-xs border-zinc-700 bg-zinc-900 text-zinc-200 cursor-pointer"
                >
                  <ZoomOut className="size-3.5" />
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
                  onClick={() =>
                    setLightboxZoom((z) => Math.min(250, z + 25))
                  }
                  className="h-7 px-2 text-xs border-zinc-700 bg-zinc-900 text-zinc-200 cursor-pointer"
                >
                  <ZoomIn className="size-3.5" />
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => setLightboxZoom(100)}
                  className="h-7 px-2 text-xs border-zinc-700 bg-zinc-900 text-zinc-200 cursor-pointer"
                  title={isEn ? "Reset zoom" : "Yakınlaştırmayı sıfırla"}
                >
                  <RotateCcw className="size-3.5" />
                </Button>
              </div>
            </div>
          </DialogHeader>

          <div className="relative flex-1 overflow-auto flex items-center justify-center bg-[#040508] rounded-xl border border-zinc-900 p-2">
            {activeChartUrl && (
              /* eslint-disable-next-line @next/next/no-img-element */
              <img
                src={activeChartUrl}
                alt={selectedDoc?.title || "Chart"}
                style={{
                  width: lightboxZoom === 100 ? "auto" : `${lightboxZoom}%`,
                  maxWidth: lightboxZoom === 100 ? "100%" : "none",
                  maxHeight: lightboxZoom === 100 ? "80vh" : "none",
                }}
                className="object-contain transition-all duration-150 rounded"
              />
            )}

            {activeDocImages.length > 1 && (
              <>
                <button
                  type="button"
                  onClick={() =>
                    setActiveImageIdx((prev) =>
                      prev > 0 ? prev - 1 : activeDocImages.length - 1
                    )
                  }
                  className="fixed left-8 top-1/2 -translate-y-1/2 inline-flex size-10 items-center justify-center rounded-full bg-black/85 border border-zinc-700 text-zinc-100 hover:border-emerald-500 hover:text-emerald-300 cursor-pointer shadow-xl"
                >
                  <ChevronLeft className="size-6" />
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setActiveImageIdx((prev) =>
                      prev < activeDocImages.length - 1 ? prev + 1 : 0
                    )
                  }
                  className="fixed right-8 top-1/2 -translate-y-1/2 inline-flex size-10 items-center justify-center rounded-full bg-black/85 border border-zinc-700 text-zinc-100 hover:border-emerald-500 hover:text-emerald-300 cursor-pointer shadow-xl"
                >
                  <ChevronRight className="size-6" />
                </button>
              </>
            )}
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
