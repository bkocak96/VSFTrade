import { prisma } from "@/lib/prisma";
import { scheduleDatabaseJsonSync } from "@/lib/auto-backup-sync";
import crypto from "crypto";
import fs from "fs";
import path from "path";
import zlib from "zlib";

export interface ScoreCacheEntry {
  mtimeMs: number;
  score: number | null;
}

const FA_SCORE_CACHE_PATH = path.join(
  process.cwd(),
  "data",
  "fa-scores-cache.json"
);

export function loadFaScoreCache(): Record<string, ScoreCacheEntry> {
  try {
    if (fs.existsSync(FA_SCORE_CACHE_PATH)) {
      const raw = fs.readFileSync(FA_SCORE_CACHE_PATH, "utf8");
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === "object") {
        return parsed as Record<string, ScoreCacheEntry>;
      }
    }
  } catch {
    // Ignore cache read error
  }
  return {};
}

export function saveFaScoreCache(cache: Record<string, ScoreCacheEntry>) {
  try {
    const dataDir = path.dirname(FA_SCORE_CACHE_PATH);
    if (!fs.existsSync(dataDir)) {
      fs.mkdirSync(dataDir, { recursive: true });
    }
    fs.writeFileSync(
      FA_SCORE_CACHE_PATH,
      JSON.stringify(cache, null, 2),
      "utf8"
    );
  } catch {
    // Ignore cache write error
  }
}

function extractTextFromPdfBuffer(pdfBuf: Buffer): string {
  const str = pdfBuf.toString("latin1");
  const objs = new Map<number, { body: string; dec: string | null }>();
  const objRe = /(\d+)\s+0\s+obj\b/g;
  let m: RegExpExecArray | null;

  while ((m = objRe.exec(str)) !== null) {
    const id = Number(m[1]);
    const start = m.index + m[0].length;
    const endObj = str.indexOf("endobj", start);
    if (endObj === -1) continue;
    const body = str.slice(start, endObj);
    const sIdx = body.indexOf("stream");
    let dec: string | null = null;
    if (sIdx !== -1) {
      const absS = start + sIdx + 6;
      const nl =
        str[absS] === "\r"
          ? absS + 2
          : str[absS] === "\n"
          ? absS + 1
          : -1;
      const absE = str.indexOf("endstream", nl);
      if (nl !== -1 && absE !== -1) {
        try {
          dec = zlib.inflateSync(pdfBuf.subarray(nl, absE)).toString("latin1");
        } catch {
          dec = null;
        }
      }
    }
    objs.set(id, { body, dec });
  }

  const cmaps = new Map<number, Map<number, string>>();
  for (const [id, o] of objs.entries()) {
    if (o.dec && o.dec.includes("begincmap")) {
      const map = new Map<number, string>();
      for (const b of o.dec.matchAll(/beginbfchar([\s\S]*?)endbfchar/g)) {
        for (const pair of b[1].matchAll(
          /<([0-9A-Fa-f]+)>\s*<([0-9A-Fa-f]+)>/g
        )) {
          const k = parseInt(pair[1], 16);
          const hex = pair[2];
          let chars = "";
          for (let i = 0; i < hex.length; i += 4) {
            chars += String.fromCodePoint(parseInt(hex.slice(i, i + 4), 16));
          }
          map.set(k, chars);
        }
      }
      for (const b of o.dec.matchAll(/beginbfrange([\s\S]*?)endbfrange/g)) {
        for (const r of b[1].matchAll(
          /<([0-9A-Fa-f]+)>\s*<([0-9A-Fa-f]+)>\s*<([0-9A-Fa-f]+)>/g
        )) {
          const s = parseInt(r[1], 16);
          const e = parseInt(r[2], 16);
          const dst = parseInt(r[3], 16);
          for (let k = s; k <= e; k++) {
            map.set(k, String.fromCodePoint(dst + (k - s)));
          }
        }
      }
      cmaps.set(id, map);
    }
  }

  const fontCMap = new Map<number, Map<number, string>>();
  for (const [id, o] of objs.entries()) {
    const tu = o.body.match(/\/ToUnicode\s+(\d+)\s+0\s+R/);
    if (tu && cmaps.has(Number(tu[1]))) {
      fontCMap.set(id, cmaps.get(Number(tu[1]))!);
    }
  }

  const fontNameMap = new Map<string, Map<number, string>>();
  for (const [, o] of objs.entries()) {
    for (const fm of o.body.matchAll(/\/(F\d+)\s+(\d+)\s+0\s+R/g)) {
      const fId = Number(fm[2]);
      if (fontCMap.has(fId)) {
        fontNameMap.set(fm[1], fontCMap.get(fId)!);
      }
    }
  }

  const pages: string[] = [];
  for (const [, o] of objs.entries()) {
    if (o.dec && o.dec.includes("BT") && o.dec.includes("ET")) {
      let curFont: Map<number, string> | null = null;
      let curLine = "";

      const tokens = o.dec.matchAll(
        /\b(BT|ET)\b|\/(F\d+)\s+[\d.]+\s+Tf|([\d.-]+)\s+([\d.-]+)\s+Td|\[([\s\S]*?)\]\s*TJ|<([0-9A-Fa-f]+)>\s*Tj/g
      );

      for (const t of tokens) {
        if (t[1] === "ET") {
          if (curLine && !curLine.endsWith(" ")) curLine += " ";
        } else if (t[2]) {
          curFont = fontNameMap.get(t[2]) || curFont;
        } else if (t[3] && t[4]) {
          const dy = parseFloat(t[4]);
          if (Math.abs(dy) > 1 && curLine && !curLine.endsWith(" ")) {
            curLine += " ";
          }
        } else if (t[5] !== undefined || t[6] !== undefined) {
          const raw = t[5] !== undefined ? t[5] : `<${t[6]}>`;
          for (const hm of raw.matchAll(
            /<([0-9A-Fa-f]+)>|(-?\d+(?:\.\d+)?)/g
          )) {
            if (hm[1]) {
              const hex = hm[1];
              for (let i = 0; i < hex.length; i += 4) {
                const code = parseInt(hex.slice(i, i + 4), 16);
                curLine +=
                  (curFont && curFont.get(code)) ?? String.fromCharCode(code);
              }
            } else if (hm[2] && parseFloat(hm[2]) < -120) {
              if (!curLine.endsWith(" ")) curLine += " ";
            }
          }
        }
      }
      if (curLine.trim()) pages.push(curLine.trim());
    }
  }

  return pages.join(" ");
}

export function extractSafetyScoreFromPdf(fullPath: string): number | null {
  try {
    const pdfBuf = fs.readFileSync(fullPath);
    const text = extractTextFromPdfBuffer(pdfBuf);
    const labeledMatch = text.match(
      /(?:Temel\s+Yatırım\s+Güven\s+Skoru|Yatırım\s+Güven(?:liği)?\s+Skoru|GÜVEN(?:LİK)?\s*SKORU|SAFETY\s*SCORE|Güven(?:lik)?\s*Skoru|Investment\s+Safety\s+Score|Safety\s*Score|Fundamental\s+Safety\s+Score|Güven\s*Derecesi)[^0-9]{0,60}\b(100|[1-9]\d)\s*\/\s*100\b/i
    );
    if (labeledMatch) {
      return Number(labeledMatch[1]);
    }
    const fallbackMatch = text.match(/\b(100|[1-9]\d)\s*\/\s*100\b/);
    if (fallbackMatch) {
      return Number(fallbackMatch[1]);
    }
  } catch {
    // Ignore malformed PDF
  }
  return null;
}

export interface FaSafetyScoreRecord {
  id: string;
  ticker: string;
  category: string;
  reportDate: string;
  score: number;
  createdAt: Date;
  updatedAt: Date;
}

export interface FaLatestScoreEntry extends FaSafetyScoreRecord {
  previousScore?: number | null;
  previousDate?: string | null;
}

const ALIAS_TO_CANONICAL: Record<string, string> = {
  MONAD: "MON",
  MON: "MON",
  PPFB: "GOLD",
  PPFD: "SILVER",
  XAU: "GOLD",
  XAG: "SILVER",
};

export function normalizeFaTicker(ticker: string): string {
  const u = String(ticker || "").toUpperCase().trim();
  return ALIAS_TO_CANONICAL[u] || u;
}

/**
 * Upserts one or more (ticker, reportDate) FA Safety Scores into PostgreSQL "FaSafetyScoreHistory".
 * - First checks existing (ticker, reportDate) rows in 1 fast SELECT query.
 * - If (ticker, reportDate) does not exist: inserts a new historical record.
 * - If (ticker, reportDate) already exists AND the score or category changed: updates that date's record.
 * - Deleting a PDF from disk NEVER deletes records from this table.
 */
export async function upsertFaSafetyScoresToDb(
  entries: Array<{
    ticker: string;
    category: string;
    reportDate: string;
    score: number;
  }>,
  options?: {
    onlyInsertMissing?: boolean;
  }
): Promise<number> {
  if (!Array.isArray(entries) || entries.length === 0) return 0;

  // Deduplicate by (ticker, reportDate) within the batch
  const deduped = new Map<
    string,
    { ticker: string; category: string; reportDate: string; score: number }
  >();

  for (const item of entries) {
    const ticker = String(item.ticker || "").toUpperCase().trim();
    const reportDate = String(item.reportDate || "").trim();
    const score = Math.round(Number(item.score));
    if (
      !ticker ||
      !/^\d{4}-\d{2}-\d{2}$/.test(reportDate) ||
      !Number.isFinite(score) ||
      score < 0 ||
      score > 100
    ) {
      continue;
    }
    const category = String(item.category || "Stocks").trim();
    deduped.set(`${ticker}__${reportDate}`, {
      ticker,
      category,
      reportDate,
      score,
    });
  }

  if (deduped.size === 0) return 0;

  // Fetch existing records in 1 query to avoid redundant writes
  const existingRows = await getAllFaSafetyScoresFromDb();
  const existingMap = new Map<string, { score: number; category: string }>();
  for (const r of existingRows) {
    existingMap.set(`${r.ticker.toUpperCase()}__${r.reportDate}`, {
      score: Number(r.score),
      category: r.category,
    });
  }

  let affected = 0;
  for (const [key, entry] of deduped.entries()) {
    const prev = existingMap.get(key);
    if (options?.onlyInsertMissing && prev) {
      continue;
    }
    if (prev && prev.score === entry.score && prev.category === entry.category) {
      continue;
    }

    const id = crypto.randomUUID();
    const count = await prisma.$executeRaw`
      INSERT INTO "FaSafetyScoreHistory" ("id", "ticker", "category", "reportDate", "score", "createdAt", "updatedAt")
      VALUES (${id}, ${entry.ticker}, ${entry.category}, ${entry.reportDate}, ${entry.score}, NOW(), NOW())
      ON CONFLICT ("ticker", "reportDate")
      DO UPDATE SET
        "score" = EXCLUDED."score",
        "category" = EXCLUDED."category",
        "updatedAt" = NOW()
      WHERE "FaSafetyScoreHistory"."score" IS DISTINCT FROM EXCLUDED."score"
         OR "FaSafetyScoreHistory"."category" IS DISTINCT FROM EXCLUDED."category"
    `;
    affected += Number(count) || 0;
  }

  if (affected > 0) {
    scheduleDatabaseJsonSync();
  }

  return affected;
}

/**
 * Deletes rows for specific tickers from "FaSafetyScoreHistory" ONLY when explicitly requested by user.
 */
export async function deleteFaSafetyScoresByTickersFromDb(
  tickers: string[]
): Promise<number> {
  const cleaned = Array.from(
    new Set(
      (tickers || [])
        .map((t) => String(t || "").toUpperCase().trim())
        .filter(Boolean)
    )
  );
  if (cleaned.length === 0) return 0;

  let deleted = 0;
  for (const ticker of cleaned) {
    const count = await prisma.$executeRaw`
      DELETE FROM "FaSafetyScoreHistory"
      WHERE UPPER("ticker") = ${ticker}
    `;
    deleted += Number(count) || 0;
  }

  if (deleted > 0) {
    scheduleDatabaseJsonSync();
  }

  return deleted;
}

/**
 * Clears all rows from "FaSafetyScoreHistory" (used during full Backup Restore).
 */
export async function clearFaSafetyScoresFromDb(): Promise<void> {
  await prisma.$executeRaw`DELETE FROM "FaSafetyScoreHistory"`;
  scheduleDatabaseJsonSync();
}

/**
 * 100% Read-Only query returning all historical FA safety score records ordered by reportDate DESC.
 */
export async function getAllFaSafetyScoresFromDb(): Promise<
  FaSafetyScoreRecord[]
> {
  try {
    const rows = await prisma.$queryRaw<FaSafetyScoreRecord[]>`
      SELECT "id", "ticker", "category", "reportDate", "score", "createdAt", "updatedAt"
      FROM "FaSafetyScoreHistory"
      ORDER BY "reportDate" DESC, "updatedAt" DESC, "ticker" ASC
    `;
    return Array.isArray(rows) ? rows : [];
  } catch (err) {
    console.warn("getAllFaSafetyScoresFromDb error:", err);
    return [];
  }
}

/**
 * 100% Read-Only query returning the latest FA safety score per unique ticker
 * (plus previousScore/previousDate if historical records exist for earlier dates),
 * along with the full history array.
 */
export async function getLatestFaSafetyScoresMapFromDb(): Promise<{
  latestByTicker: Map<string, FaLatestScoreEntry>;
  uniqueAssetCount: number;
  allHistory: FaSafetyScoreRecord[];
}> {
  const allHistory = await getAllFaSafetyScoresFromDb();
  const latestByTicker = new Map<string, FaLatestScoreEntry>();
  const canonicalSet = new Set<string>();

  for (const row of allHistory) {
    const rawTicker = String(row.ticker || "").toUpperCase().trim();
    if (!rawTicker) continue;
    const canonical = normalizeFaTicker(rawTicker);
    canonicalSet.add(canonical);

    for (const key of new Set([rawTicker, canonical])) {
      const existing = latestByTicker.get(key);
      if (!existing) {
        latestByTicker.set(key, {
          ...row,
          previousScore: null,
          previousDate: null,
        });
      } else if (
        existing.previousScore === null &&
        row.reportDate < existing.reportDate
      ) {
        existing.previousScore = row.score;
        existing.previousDate = row.reportDate;
      }
    }
  }

  return {
    latestByTicker,
    uniqueAssetCount: canonicalSet.size,
    allHistory,
  };
}
