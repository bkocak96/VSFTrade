import { NextRequest, NextResponse } from "next/server";
import fs from "fs";
import path from "path";
import {
  ScoreCacheEntry,
  loadFaScoreCache,
  saveFaScoreCache,
  extractSafetyScoreFromPdf,
  upsertFaSafetyScoresToDb,
  getAllFaSafetyScoresFromDb,
} from "@/lib/fa-score-history";
import { publishedReports } from "@/lib/published-reports";

export interface AnalysisPdfItem {
  id: string;
  name: string;
  title: string;
  ticker: string;
  reportType: "TA" | "FA";
  category: string;
  language: string;
  relativePath: string;
  size: number;
  modifiedAt: string;
  viewUrl: string;
  downloadUrl: string;
  safetyScore?: number | null;
  taMode?: "trading" | "investing" | null;
  taTimeframe?: string | null;
  /** US-214: yalnızca yayınlanabilir (1W Spot kripto, TR+EN) raporlarda dolu */
  publishStatus?: "none" | "published" | "changed";
}

const DEFAULT_CATEGORIES = ["Crypto", "Stocks", "BIST", "Commodities"];
const DEFAULT_LANGUAGES = ["Turkish", "English"];

function ensureDefaultFolders(baseDir: string) {
  for (const rType of ["TA", "FA"] as const) {
    for (const cat of DEFAULT_CATEGORIES) {
      for (const lang of DEFAULT_LANGUAGES) {
        const typedDir = path.join(baseDir, rType, cat, lang);
        if (!fs.existsSync(typedDir)) {
          fs.mkdirSync(typedDir, { recursive: true });
        }
      }
    }
  }
}

function parsePdfMetadata(
  fullPath: string,
  relativePath: string,
  fileName: string,
  stat: fs.Stats,
  faScoreCache: Record<string, ScoreCacheEntry>,
  onCacheUpdated: () => void
): AnalysisPdfItem {
  const normalized = relativePath.replace(/\\/g, "/");
  const parts = normalized.split("/");

  let reportType: "TA" | "FA" = "TA";
  let category = "General";
  let language = "All";

  if (parts[0] === "TA" || parts[0] === "FA") {
    reportType = parts[0];
    category = parts[1] || "General";
    language = parts[2] || "All";
  } else {
    if (parts.length >= 3) {
      category = parts[0];
      language = parts[1];
    } else if (parts.length === 2) {
      category = parts[0];
    }
    if (/(?:_FA_|Fundamental|Temel_Analiz)/i.test(fileName)) {
      reportType = "FA";
    } else {
      reportType = "TA";
    }
  }

  const baseName = fileName.replace(/\.pdf$/i, "");
  const tokens = baseName.split("_").filter(Boolean);
  const ticker = tokens.length > 0 ? tokens[0].toUpperCase() : "REPORT";
  const title = baseName.replace(/_/g, " ");

  let safetyScore: number | null = null;
  if (reportType === "FA") {
    const mtimeRounded = Math.round(stat.mtimeMs);
    const cached = faScoreCache[normalized];
    if (
      cached &&
      Math.abs(cached.mtimeMs - mtimeRounded) < 5 &&
      typeof cached.score === "number"
    ) {
      safetyScore = cached.score;
    } else {
      safetyScore = extractSafetyScoreFromPdf(fullPath);
      faScoreCache[normalized] = { mtimeMs: mtimeRounded, score: safetyScore };
      onCacheUpdated();
    }
  }

  let taMode: "trading" | "investing" | null = null;
  let taTimeframe: string | null = null;
  if (reportType === "TA") {
    taMode = /_Spot_/i.test(fileName) ? "investing" : "trading";
    const tfMatch = /^[A-Z0-9.-]+_(1W|3D|1D|12H|4H|1H|15M|1M)_/i.exec(fileName);
    if (tfMatch && tfMatch[1]) {
      taTimeframe = tfMatch[1].toUpperCase();
    }
  }

  return {
    id: normalized,
    name: fileName,
    title,
    ticker,
    reportType,
    category,
    language,
    relativePath: normalized,
    size: stat.size,
    modifiedAt: stat.mtime.toISOString(),
    viewUrl: `/api/analysis-pdfs/file?path=${encodeURIComponent(normalized)}`,
    downloadUrl: `/api/analysis-pdfs/file?path=${encodeURIComponent(normalized)}&download=1`,
    safetyScore,
    taMode,
    taTimeframe,
  };
}

function scanAnalysisDir(
  dir: string,
  rootDir: string,
  faScoreCache: Record<string, ScoreCacheEntry>,
  onCacheUpdated: () => void,
  results: AnalysisPdfItem[] = []
): AnalysisPdfItem[] {
  if (!fs.existsSync(dir)) return results;

  const entries = fs.readdirSync(dir, { withFileTypes: true });
  for (const entry of entries) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      scanAnalysisDir(fullPath, rootDir, faScoreCache, onCacheUpdated, results);
    } else if (entry.isFile() && entry.name.toLowerCase().endsWith(".pdf")) {
      const stat = fs.statSync(fullPath);
      const relPath = path.relative(rootDir, fullPath);
      results.push(
        parsePdfMetadata(
          fullPath,
          relPath,
          entry.name,
          stat,
          faScoreCache,
          onCacheUpdated
        )
      );
    }
  }

  return results;
}

export async function GET(request: NextRequest) {
  try {
    const typeFilter = request.nextUrl.searchParams.get("type")?.toUpperCase();
    const analysisRoot = path.join(process.cwd(), "Analysis");
    ensureDefaultFolders(analysisRoot);

    const faScoreCache = loadFaScoreCache();
    let cacheDirty = false;

    let items = scanAnalysisDir(
      analysisRoot,
      analysisRoot,
      faScoreCache,
      () => {
        cacheDirty = true;
      }
    );

    // Inherit safetyScore between Turkish & English pairs of the same FA analysis if one side was null
    const pairScoreMap = new Map<string, number>();
    for (const item of items) {
      if (item.reportType === "FA" && typeof item.safetyScore === "number") {
        const datePart = item.name.match(/(\d{4}-\d{2}-\d{2})/)?.[1] || "";
        pairScoreMap.set(`${item.category}__${item.ticker}__${datePart}`, item.safetyScore);
      }
    }
    for (const item of items) {
      if (item.reportType === "FA" && item.safetyScore === null) {
        const datePart = item.name.match(/(\d{4}-\d{2}-\d{2})/)?.[1] || "";
        const siblingScore = pairScoreMap.get(`${item.category}__${item.ticker}__${datePart}`);
        if (typeof siblingScore === "number") {
          item.safetyScore = siblingScore;
        }
      }
    }

    if (cacheDirty) {
      saveFaScoreCache(faScoreCache);
    }

    // Sync all FA PDF safety scores (ticker + reportDate -> score) into PostgreSQL FaSafetyScoreHistory.
    // New dates insert new rows; modified score on the same date updates that date's row; deleted PDFs keep their DB history.
    const dbScoreEntries: Array<{
      ticker: string;
      category: string;
      reportDate: string;
      score: number;
    }> = [];
    for (const item of items) {
      if (item.reportType === "FA" && typeof item.safetyScore === "number") {
        const dateMatch = item.name.match(/_(\d{4}-\d{2}-\d{2})\.pdf$/i);
        const reportDate = dateMatch
          ? dateMatch[1]
          : item.modifiedAt.slice(0, 10);
        dbScoreEntries.push({
          ticker: item.ticker,
          category: item.category,
          reportDate,
          score: item.safetyScore,
        });
      }
    }
    if (dbScoreEntries.length > 0) {
      await upsertFaSafetyScoresToDb(dbScoreEntries, {
        onlyInsertMissing: true,
      }).catch((err) =>
        console.warn("Failed to sync FA safety scores to DB:", err)
      );
    }

    // Build historical score map (ticker -> sorted descending reportDate records) for quarterly/historical delta display
    const scoreHistory: Record<
      string,
      Array<{ reportDate: string; score: number }>
    > = {};
    let dbScores: Array<{
      ticker: string;
      category: string;
      reportDate: string;
      score: number;
      updatedAt: string;
    }> = [];
    if (!typeFilter || typeFilter === "FA") {
      try {
        const historyRows = await getAllFaSafetyScoresFromDb();
        dbScores = historyRows.map((r) => ({
          ticker: String(r.ticker || "").toUpperCase().trim(),
          category: String(r.category || "Stocks").trim(),
          reportDate: String(r.reportDate || "").trim(),
          score: Number(r.score),
          updatedAt:
            r.updatedAt instanceof Date
              ? r.updatedAt.toISOString()
              : String(r.updatedAt || new Date().toISOString()),
        }));
        for (const r of historyRows) {
          const t = String(r.ticker || "").toUpperCase().trim();
          const c = String(r.category || "").trim();
          const d = String(r.reportDate || "").trim();
          const s = Number(r.score);
          if (!t || !d || !Number.isFinite(s)) continue;

          for (const key of [`${c}__${t}`, t]) {
            if (!scoreHistory[key]) {
              scoreHistory[key] = [];
            }
            if (!scoreHistory[key].some((entry) => entry.reportDate === d)) {
              scoreHistory[key].push({ reportDate: d, score: s });
            }
          }
        }
      } catch (err) {
        console.warn("Failed to load FA scoreHistory map:", err);
      }
    }

    try {
      const statuses = publishedReports().publishStatuses();
      for (const item of items) item.publishStatus = statuses.get(item.relativePath);
    } catch (err) {
      console.warn("Failed to read report publish state:", err);
    }

    if (typeFilter === "TA" || typeFilter === "FA") {
      items = items.filter((item) => item.reportType === typeFilter);
    }
    items.sort((a, b) => new Date(b.modifiedAt).getTime() - new Date(a.modifiedAt).getTime());

    return NextResponse.json({
      items,
      categories: DEFAULT_CATEGORIES,
      languages: DEFAULT_LANGUAGES,
      scoreHistory,
      dbScores,
    });
  } catch (error) {
    console.error("Error scanning Analysis directory:", error);
    return NextResponse.json(
      { error: "Failed to read Analysis directory" },
      { status: 500 }
    );
  }
}

export async function DELETE(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const relPath = searchParams.get("path");
    if (!relPath) {
      return NextResponse.json({ error: "Missing path parameter" }, { status: 400 });
    }

    const analysisRoot = path.resolve(process.cwd(), "Analysis");
    const targetPath = path.resolve(analysisRoot, relPath);

    if (!targetPath.startsWith(analysisRoot + path.sep)) {
      return NextResponse.json({ error: "Invalid file path" }, { status: 400 });
    }

    if (!fs.existsSync(targetPath)) {
      return NextResponse.json({ error: "File not found" }, { status: 404 });
    }

    fs.unlinkSync(targetPath);
    try {
      publishedReports().forget(path.relative(analysisRoot, targetPath).replace(/\\/g, "/"));
    } catch (err) {
      console.warn("Failed to drop report publish record:", err);
    }
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Error deleting Analysis PDF:", error);
    return NextResponse.json({ error: "Failed to delete PDF" }, { status: 500 });
  }
}
