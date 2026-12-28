import { NextRequest, NextResponse } from "next/server";
import fs from "fs";
import path from "path";
import { execFile } from "child_process";
import { promisify } from "util";
import { prisma } from "@/lib/prisma";
import {
  CLAUDE_MODEL_OPUS,
  CLAUDE_MODEL_SONNET,
  buildClaudePrompt,
  pendingJobView,
  releaseJobs,
  reserveJobs,
  scratchDirFor,
  startJob,
} from "@/lib/claude-ta-runner";
import {
  conflictResponse,
  dryRunInfo,
  rejectUntrustedRequest,
  runnerInfo,
} from "@/lib/agent-request";

import {
  TA_HELPER_SCRIPT,
  buildTaPrompt,
  fetchLiveMarketSnapshot,
  fetchTaArchiveBlockForTicker,
  getLocalTodayDateString,
  isFromScratchNote,
  levelsMemoryBlock,
  normalizeTaReportTimeframe,
  readTaDelta,
} from "@/lib/ta-report-prompt";

const execFileAsync = promisify(execFile);

async function tryZeroTokenTaFastRefresh(params: {
  ticker: string;
  category: string;
  timeframe: string;
  taMode: "trading" | "investing";
}): Promise<{ ok: boolean; reason: string; deltaStatus?: string }> {
  const { ticker, category, timeframe, taMode } = params;
  const cwd = process.cwd();
  const helperScript = TA_HELPER_SCRIPT;
  const refreshScript = path.join(
    cwd,
    ".agents",
    "skills",
    "role-ta-bot",
    "scripts",
    "refresh_ta_report_from_memory.js"
  );

  if (!fs.existsSync(helperScript) || !fs.existsSync(refreshScript)) {
    return { ok: false, reason: "SCRIPTS_MISSING" };
  }

  try {
    const { deltaStatus, snapMode } = await readTaDelta(
      ticker,
      category,
      timeframe
    );

    if (deltaStatus !== "UNCHANGED_FAST_REFRESH") {
      return { ok: false, reason: `DELTA_${deltaStatus}`, deltaStatus };
    }
    if (snapMode !== taMode) {
      return {
        ok: false,
        reason: `MODE_MISMATCH_${snapMode}_VS_${taMode}`,
        deltaStatus,
      };
    }

    const { stdout: refreshOut } = await execFileAsync(
      process.execPath,
      [refreshScript, ticker, category, timeframe, taMode],
      {
        cwd,
        env: { ...process.env, NO_AUTO_RESET: "1" },
        timeout: 90000,
        windowsHide: true,
        maxBuffer: 10 * 1024 * 1024,
      }
    );

    if (String(refreshOut || "").includes("SELF_AUDIT_OK")) {
      return { ok: true, reason: "ZERO_TOKEN_FAST_REFRESH", deltaStatus };
    }
    return { ok: false, reason: "MISSING_SELF_AUDIT_OK", deltaStatus };
  } catch (err) {
    console.warn("0-Token TA Fast Refresh fallback to TA Bot:", err);
    return { ok: false, reason: "FALLBACK_ON_ERROR" };
  }
}
import {
  extractSafetyScoreFromPdf,
  getLatestFaSafetyScoresMapFromDb,
  loadFaScoreCache,
  saveFaScoreCache,
  upsertFaSafetyScoresToDb,
} from "@/lib/fa-score-history";

const EN_MONTHS = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];
const TR_MONTHS = [
  "Ocak", "Şubat", "Mart", "Nisan", "Mayıs", "Haziran",
  "Temmuz", "Ağustos", "Eylül", "Ekim", "Kasım", "Aralık",
];

/**
 * Shared, strict 3-dimension live research block used by BOTH the full FA report prompt
 * and the score-only prompt, so both pipelines research identically (min. 6 searches,
 * current month/year targeted queries, mandatory latest-news dimension + evidence list).
 */
function buildFaResearchBlock(
  ticker: string,
  category: string,
  todayDate: string
): string {
  return "";
}

function buildFaPrompt(
  ticker: string,
  category: string,
  todayDate: string,
  customNote: string,
  liveMarketSnapshot: string | null,
  faBaselineBlock: string
): string {
  // Bring your own methodology: write your instructions for this agent here.
  return [
    "Follow the rules in .agents/skills/role-fa-bot/SKILL.md.",
    "Task input:",
    JSON.stringify(Array.from(arguments)),
  ].join("\n");
}

function buildFaScoreOnlyPrompt(
  ticker: string,
  category: string,
  todayDate: string,
  customNote: string,
  liveMarketSnapshot: string | null,
  faBaselineBlock: string
): string {
  // Bring your own methodology: write your instructions for this agent here.
  return [
    "Follow the rules in .agents/skills/role-fa-bot/SKILL.md.",
    "Task input:",
    JSON.stringify(Array.from(arguments)),
  ].join("\n");
}

const MAX_PARALLEL_WAVE_SIZE = 5;

function parseNormalizedTickers(body: Record<string, unknown>): string[] {
  const rawList: string[] = [];
  if (Array.isArray(body.tickers)) {
    for (const entry of body.tickers) {
      rawList.push(String(entry || ""));
    }
  } else if (typeof body.tickers === "string") {
    rawList.push(...body.tickers.split(/[,;\s]+/));
  }
  if (rawList.length === 0 && typeof body.ticker === "string") {
    rawList.push(...body.ticker.split(/[,;\s]+/));
  }

  const unique: string[] = [];
  const seen = new Set<string>();
  for (const item of rawList) {
    const cleaned = item
      .toUpperCase()
      .trim()
      .replace(/[^A-Z0-9._-]/g, "");
    if (cleaned && !seen.has(cleaned)) {
      seen.add(cleaned);
      unique.push(cleaned);
      if (unique.length >= MAX_PARALLEL_WAVE_SIZE) break;
    }
  }
  return unique;
}

function buildExpectedPathsForTicker(
  ticker: string,
  reportType: "FA" | "TA",
  category: string,
  todayDate: string,
  scoreOnly: boolean,
  taMode: "trading" | "investing",
  timeframe = "1W"
): { tr: string; en: string } {
  if (scoreOnly) {
    return {
      tr: `PostgreSQL FaSafetyScoreHistory (${ticker} • ${category})`,
      en: `0–100 Safety Score Leaderboard (${todayDate})`,
    };
  }
  if (reportType === "FA") {
    return {
      tr: `FA/${category}/Turkish/${ticker}_Temel_Analiz_Raporu_${todayDate}.pdf`,
      en: `FA/${category}/English/${ticker}_Fundamental_Analysis_Report_${todayDate}.pdf`,
    };
  }
  const tf = normalizeTaReportTimeframe(timeframe);
  if (taMode === "investing") {
    return {
      tr: `TA/${category}/Turkish/${ticker}_${tf}_Teknik_Analiz_Spot_Raporu_${todayDate}.pdf`,
      en: `TA/${category}/English/${ticker}_${tf}_Technical_Analysis_Spot_Report_${todayDate}.pdf`,
    };
  }
  return {
    tr: `TA/${category}/Turkish/${ticker}_${tf}_Teknik_Analiz_Trading_Raporu_${todayDate}.pdf`,
    en: `TA/${category}/English/${ticker}_${tf}_Technical_Analysis_Trading_Report_${todayDate}.pdf`,
  };
}

interface BatchTickerContext {
  ticker: string;
  liveMarketSnapshot: string | null;
  faBaselineBlock: string;
  taArchiveBlock: string;
  levelsMemory: string;
  expectedPaths: { tr: string; en: string };
}

/** Bu uç yerel süreç başlattığı için yabancı kaynaklı istekleri reddeder. */
function jobKeyFor(params: {
  reportType: "FA" | "TA";
  ticker: string;
  category: string;
  scoreOnly: boolean;
  timeframe: string;
  taMode: string;
}): string {
  const { reportType, ticker, category } = params;
  return reportType === "TA"
    ? `ta|${ticker}|${category}|${params.timeframe}|${params.taMode}`
    : `fa|${ticker}|${category}|${params.scoreOnly ? "score" : "report"}`;
}

async function findUpdatedFaScore(ticker: string, startedAt: number) {
  const minUpdated = new Date(Math.max(0, startedAt - 5000));
  const rows = await prisma.$queryRaw<
    Array<{ score: number; reportDate: string; updatedAt: Date }>
  >`
    SELECT "score", "reportDate", "updatedAt"
    FROM "FaSafetyScoreHistory"
    WHERE UPPER("ticker") = ${ticker}
      AND "updatedAt" >= ${minUpdated}
    ORDER BY "updatedAt" DESC
    LIMIT 1
  `;
  return Array.isArray(rows) && rows.length > 0 ? rows[0] : null;
}

export async function POST(request: NextRequest) {
  // Ayrılan ama süreci henüz başlamayan işler; hata olursa serbest bırakılır
  let reservedKeys: string[] = [];
  let reservedAt = 0;
  try {
    const rejected = rejectUntrustedRequest(request);
    if (rejected) return rejected;

    const body = (await request.json().catch(() => ({}))) as Record<
      string,
      unknown
    >;
    const tickers = parseNormalizedTickers(body);

    if (tickers.length === 0) {
      return NextResponse.json(
        { error: "Lütfen geçerli bir Ticker / Varlık sembolü girin (Örn: NVDA, BTC, THYAO)." },
        { status: 400 }
      );
    }

    const rawTicker = tickers[0];
    const batchMode = tickers.length > 1;

    const reportType: "FA" | "TA" =
      String(body.reportType || "FA").toUpperCase() === "TA" ? "TA" : "FA";

    const validCategories = ["Stocks", "Crypto", "BIST", "Commodities"];

    const requestedCat = String(body.category || "").trim();
    const category = validCategories.includes(requestedCat)
      ? requestedCat
      : reportType === "FA"
      ? "Stocks"
      : "Crypto";

    const customNote = String(body.customNote || "").trim();
    const scoreOnly = reportType === "FA" && Boolean(body.scoreOnly);
    const taMode: "trading" | "investing" =
      reportType === "TA" &&
      String(body.taMode || "").trim().toLowerCase() === "investing"
        ? "investing"
        : "trading";
    const timeframe =
      reportType === "TA"
        ? normalizeTaReportTimeframe(
            body.timeframe,
            taMode === "trading" ? "4H" : "1W"
          )
        : "1W";
    const dryRun = Boolean(body.dryRun);
    const todayDate = getLocalTodayDateString();
    const startedAt = Date.now();

    // Ensure target directories exist (when generating full PDF reports)
    if (!scoreOnly) {
      const analysisRoot = path.join(process.cwd(), "Analysis");
      for (const lang of ["Turkish", "English"]) {
        const dir = path.join(analysisRoot, reportType, category, lang);
        if (!fs.existsSync(dir)) {
          fs.mkdirSync(dir, { recursive: true });
        }
      }
    }

    const agent = reportType === "TA" ? "ta-bot" : "fa-bot";
    // US-164: FA işleri Opus, TA işleri Sonnet
    const model = reportType === "FA" ? CLAUDE_MODEL_OPUS : CLAUDE_MODEL_SONNET;
    const targetAgentId = `claude-code:${agent}`;
    const targetAgentName =
      reportType === "FA"
        ? "FA Bot (Claude Code • Opus 5.6)"
        : "TA Bot (Claude Code • Sonnet 5.6)";

    const expectedPathsByTicker: Record<string, { tr: string; en: string }> = {};
    for (const t of tickers) {
      expectedPathsByTicker[t] = buildExpectedPathsForTicker(
        t,
        reportType,
        category,
        todayDate,
        scoreOnly,
        taMode,
        timeframe
      );
    }
    const expectedPaths = expectedPathsByTicker[rawTicker];

    const jobKeys = tickers.map((ticker) =>
      jobKeyFor({ reportType, ticker, category, scoreOnly, timeframe, taMode })
    );
    if (!dryRun) {
      const busyKey = reserveJobs(jobKeys, startedAt);
      if (busyKey) {
        const busyTicker = busyKey.split("|")[1];
        return conflictResponse(
          `${busyTicker} için ${reportType} işi zaten çalışıyor.`,
          `A ${reportType} job for ${busyTicker} is already running.`
        );
      }
      reservedKeys = jobKeys;
      reservedAt = startedAt;
    }

    // 0-Token Deterministic TA Fast Refresh (US-142+):
    // Only when single TA request has NO customNote (so any special instruction or "0'dan" always wakes TA Bot),
    // and Delta Check confirms UNCHANGED_FAST_REFRESH with exact reportMode match.
    // Any structural change (new MSB, violated zone, invalidation breach, >10%/15% move, >21d) falls through to TA Bot.
    if (reportType === "TA" && !batchMode && !dryRun && customNote.length === 0) {
      const fastRes = await tryZeroTokenTaFastRefresh({
        ticker: rawTicker,
        category,
        timeframe,
        taMode,
      });
      if (fastRes.ok) {
        releaseJobs(jobKeys, startedAt);
        return NextResponse.json({
          success: true,
          dryRun: false,
          batchMode: false,
          scoreOnly: false,
          fastRefresh: true,
          mode: "ZERO_TOKEN_FAST_REFRESH",
          deltaStatus: fastRes.deltaStatus || "UNCHANGED_FAST_REFRESH",
          jobId: `TA_FAST__${rawTicker}__${startedAt}`,
          ticker: rawTicker,
          tickers,
          reportType,
          taMode,
          timeframe,
          category,
          targetAgentId,
          targetAgentName: "TA Bot (0-Token Memory Fast Refresh)",
          startedAt,
          expectedPaths,
          expectedPathsByTicker,
        });
      }
    }

    // Load shared FA score baseline once if FA mode
    let faScoresMap: Awaited<ReturnType<typeof getLatestFaSafetyScoresMapFromDb>> | null =
      null;
    if (reportType === "FA") {
      try {
        faScoresMap = await getLatestFaSafetyScoresMapFromDb();
      } catch {
        faScoresMap = null;
      }
    }

    const batchContexts: BatchTickerContext[] = await Promise.all(
      tickers.map(async (t) => {
        const liveMarketSnapshot = await fetchLiveMarketSnapshot(t, category);
        let faBaselineBlock = "";
        if (reportType === "FA" && faScoresMap) {
          const existingLatest = faScoresMap.latestByTicker.get(t);
          const tickerHistory = faScoresMap.allHistory
            .filter((h) => h.ticker.toUpperCase() === t)
            .slice(0, 5);
          if (existingLatest) {
            const histStr = tickerHistory
              .map((h) => `${h.reportDate}: ${h.score}/100`)
              .join(" | ");
            faBaselineBlock = `\n\n📊 **MEVCUT VERİTABANI GÜVEN SKORU GEÇMİŞİ (\`FaSafetyScoreHistory\` — ${t}):**\n> **Son Kayıtlı Skor:** **${existingLatest.score} / 100** (Tarih: \`${existingLatest.reportDate}\`${
              existingLatest.previousScore !== null &&
              existingLatest.previousScore !== undefined
                ? `, Önceki: ${existingLatest.previousScore}/100 (${existingLatest.previousDate})`
                : ""
            })\n> **Son Tarihçe:** ${histStr}\n> 📌 Yeni skoru belirlerken bu geçmiş skoru baz al ve değişim nedenini güncel verilerle gerekçelendir.`;
          } else {
            faBaselineBlock = `\n\n📊 **MEVCUT VERİTABANI GÜVEN SKORU GEÇMİŞİ (\`FaSafetyScoreHistory\` — ${t}):**\n> Veritabanında \`${t}\` için henüz kayıtlı bir geçmiş Güven Skoru bulunmuyor (İlk kez puanlanacak).`;
          }
        }
        const taArchiveBlock =
          reportType === "TA" && !isFromScratchNote(customNote)
            ? await fetchTaArchiveBlockForTicker(t)
            : "";
        const levelsMemory =
          reportType === "TA" ? await levelsMemoryBlock(t, timeframe) : "";
        return {
          ticker: t,
          levelsMemory,
          liveMarketSnapshot,
          faBaselineBlock,
          taArchiveBlock,
          expectedPaths: expectedPathsByTicker[t],
        };
      })
    );

    // Her varlık kendi tekil prompt'unu ve kendi sürecini alır
    const runs = batchContexts.map((context, idx) => {
      const ticker = context.ticker;
      const scratchDir = scratchDirFor(ticker, startedAt);
      const basePrompt =
        reportType === "TA"
          ? buildTaPrompt(
              ticker,
              category,
              todayDate,
              customNote,
              context.liveMarketSnapshot,
              context.taArchiveBlock,
              taMode,
              timeframe
            ) + context.levelsMemory
          : (scoreOnly ? buildFaScoreOnlyPrompt : buildFaPrompt)(
              ticker,
              category,
              todayDate,
              customNote,
              context.liveMarketSnapshot,
              context.faBaselineBlock
            );
      return {
        ticker,
        key: jobKeys[idx],
        scratchDir,
        prompt: buildClaudePrompt(basePrompt, scratchDir),
      };
    });

    if (!dryRun) {
      const reportRoot = path.join(
        process.cwd(),
        "Analysis",
        reportType,
        category
      );
      for (const run of runs) {
        startJob({
          key: run.key,
          startedAt,
          agent,
          model,
          prompt: run.prompt,
          scratchDir: run.scratchDir,
          workerId: run.ticker,
          verify: async () =>
            scoreOnly
              ? (await findUpdatedFaScore(run.ticker, startedAt)) !== null
              : ["Turkish", "English"].every(
                  (lang) =>
                    findGeneratedPdfInDir(
                      path.join(reportRoot, lang),
                      `${reportType}/${category}/${lang}`,
                      run.ticker,
                      startedAt,
                      reportType === "TA" ? taMode : null,
                      reportType === "TA" ? timeframe : null
                    ).ready
                ),
        });
      }
      reservedKeys = [];
    }

    return NextResponse.json({
      success: true,
      dryRun,
      batchMode,
      scoreOnly,
      jobId: `${reportType}${scoreOnly ? "_SCORE" : ""}${batchMode ? "_BATCH" : ""}__${tickers.join("_")}__${startedAt}`,
      ticker: rawTicker,
      tickers,
      reportType,
      ...(reportType === "TA" ? { taMode, timeframe } : {}),
      category,
      targetAgentId,
      targetAgentName,
      startedAt,
      expectedPaths,
      expectedPathsByTicker,
      ...runnerInfo(agent, model),
      ...(dryRun
        ? {
            ...dryRunInfo(agent, model),
            ...(batchMode
              ? { prompts: runs.map((run) => run.prompt) }
              : { prompt: runs[0].prompt }),
          }
        : {}),
    });
  } catch (error) {
    releaseJobs(reservedKeys, reservedAt);
    console.error("Error in POST /api/analysis-pdfs/generate:", error);
    return NextResponse.json(
      { error: "Rapor üretim isteği başlatılırken sunucu hatası oluştu." },
      { status: 500 }
    );
  }
}

function findGeneratedPdfInDir(
  dirPath: string,
  relPrefix: string,
  ticker: string,
  startedAt: number,
  taMode: "trading" | "investing" | null = null,
  timeframe: string | null = null
): { ready: boolean; relPath: string | null; fullPath: string | null; mtimeMs: number } {
  if (!fs.existsSync(dirPath)) {
    return { ready: false, relPath: null, fullPath: null, mtimeMs: 0 };
  }

  const prefixUpper = `${ticker.toUpperCase()}_`;
  const tfUpper = timeframe ? normalizeTaReportTimeframe(timeframe) : null;
  const entries = fs.readdirSync(dirPath, { withFileTypes: true });
  let bestModeMatch: {
    relPath: string;
    fullPath: string;
    mtimeMs: number;
  } | null = null;
  let bestFallbackMatch: {
    relPath: string;
    fullPath: string;
    mtimeMs: number;
  } | null = null;

  for (const entry of entries) {
    if (!entry.isFile() || !entry.name.toLowerCase().endsWith(".pdf")) continue;
    const upperName = entry.name.toUpperCase();
    if (!upperName.startsWith(prefixUpper)) continue;

    // Prevent same-day collision between Trading and Spot TA reports
    if (taMode === "investing" && upperName.includes("_TRADING_")) continue;
    if (taMode === "trading" && upperName.includes("_SPOT_")) continue;

    // If file has an explicit TF tag and caller requested a specific TF, require matching TF
    const fileTfMatch = /^[A-Z0-9.-]+_(1W|3D|1D|12H|4H|1H|15M|1M)_/.exec(upperName);
    if (tfUpper && fileTfMatch && fileTfMatch[1] !== tfUpper) continue;

    const fullPath = path.join(dirPath, entry.name);
    const stat = fs.statSync(fullPath);

    // Must be modified after job started (with 10s grace window) and non-empty (> 5KB)
    if (stat.mtimeMs >= startedAt - 10000 && stat.size > 5000) {
      const relPath = `${relPrefix}/${entry.name}`;
      const isExactModeTag =
        ((taMode === "investing" && upperName.includes("_SPOT_")) ||
          (taMode === "trading" && upperName.includes("_TRADING_"))) &&
        (!tfUpper || Boolean(fileTfMatch && fileTfMatch[1] === tfUpper));

      if (isExactModeTag) {
        if (!bestModeMatch || stat.mtimeMs > bestModeMatch.mtimeMs) {
          bestModeMatch = { relPath, fullPath, mtimeMs: stat.mtimeMs };
        }
      } else if (!bestFallbackMatch || stat.mtimeMs > bestFallbackMatch.mtimeMs) {
        bestFallbackMatch = { relPath, fullPath, mtimeMs: stat.mtimeMs };
      }
    }
  }

  const bestMatch = bestModeMatch || bestFallbackMatch;
  if (!bestMatch) {
    return { ready: false, relPath: null, fullPath: null, mtimeMs: 0 };
  }

  return {
    ready: true,
    relPath: bestMatch.relPath,
    fullPath: bestMatch.fullPath,
    mtimeMs: bestMatch.mtimeMs,
  };
}

export async function GET(request: NextRequest) {
  try {
    const sp = request.nextUrl.searchParams;
    const rawTickersParam = String(sp.get("tickers") || "").trim();
    const batchTickers = rawTickersParam
      ? Array.from(
          new Set(
            rawTickersParam
              .split(/[,;\s]+/)
              .map((s) =>
                s
                  .toUpperCase()
                  .trim()
                  .replace(/[^A-Z0-9._-]/g, "")
              )
              .filter(Boolean)
          )
        )
      : [];
    const ticker = String(sp.get("ticker") || "")
      .toUpperCase()
      .trim()
      .replace(/[^A-Z0-9._-]/g, "");
    const reportType: "FA" | "TA" =
      String(sp.get("reportType") || "FA").toUpperCase() === "TA"
        ? "TA"
        : "FA";
    const category = String(sp.get("category") || "Stocks").trim();
    const startedAt = Number(sp.get("startedAt") || 0);
    const scoreOnly =
      sp.get("scoreOnly") === "1" || sp.get("scoreOnly") === "true";
    const taModeRaw = String(sp.get("taMode") || "").trim().toLowerCase();
    const taMode: "trading" | "investing" | null =
      reportType === "TA" &&
      (taModeRaw === "investing" || taModeRaw === "trading")
        ? taModeRaw
        : null;
    const tfParamRaw = String(sp.get("timeframe") || "").trim();
    const timeframe: string | null =
      reportType === "TA" && tfParamRaw
        ? normalizeTaReportTimeframe(tfParamRaw)
        : null;

    // Parallel Batch Polling Mode (?tickers=NVDA,MSFT,AAPL)
    if (batchTickers.length > 0) {
      const analysisRoot = path.join(process.cwd(), "Analysis");
      const trDir = path.join(analysisRoot, reportType, category, "Turkish");
      const enDir = path.join(analysisRoot, reportType, category, "English");
      const minUpdated = new Date(Math.max(0, startedAt - 5000));

      const faScoreCache = reportType === "FA" && !scoreOnly ? loadFaScoreCache() : {};
      let cacheDirty = false;
      const dbUpserts: Array<{
        ticker: string;
        category: string;
        reportDate: string;
        score: number;
      }> = [];

      const items = await Promise.all(
        batchTickers.map(async (t) => {
          if (scoreOnly && reportType === "FA") {
            const found = await findUpdatedFaScore(t, startedAt);
            const completed = Boolean(found && typeof found.score === "number");
            const pendingScore = completed
              ? null
              : pendingJobView(
                  jobKeyFor({ reportType, ticker: t, category, scoreOnly, timeframe: "", taMode: "" }),
                  startedAt
                );
            return {
              ticker: t,
              status: (completed
                ? "completed"
                : pendingScore?.status === "failed"
                ? "failed"
                : "running") as "running" | "completed" | "failed",
              ...(pendingScore?.status === "failed"
                ? { error: pendingScore.error, errorEn: pendingScore.errorEn }
                : {}),
              trReady: completed,
              enReady: completed,
              trFile: null as string | null,
              enFile: null as string | null,
              safetyScore: completed && found ? Number(found.score) : null,
            };
          }

          const trCheck = findGeneratedPdfInDir(
            trDir,
            `${reportType}/${category}/Turkish`,
            t,
            startedAt,
            taMode,
            timeframe
          );
          const enCheck = findGeneratedPdfInDir(
            enDir,
            `${reportType}/${category}/English`,
            t,
            startedAt,
            taMode,
            timeframe
          );
          const trReady = trCheck.ready;
          const enReady = enCheck.ready;
          const completed = trReady && enReady;

          let safetyScore: number | null = null;
          if (reportType === "FA" && (trReady || enReady)) {
            let trScore: number | null = null;
            let enScore: number | null = null;
            if (trCheck.fullPath && trCheck.relPath) {
              trScore = extractSafetyScoreFromPdf(trCheck.fullPath);
              if (typeof trScore === "number") {
                faScoreCache[trCheck.relPath] = {
                  mtimeMs: Math.round(trCheck.mtimeMs),
                  score: trScore,
                };
                cacheDirty = true;
              }
            }
            if (enCheck.fullPath && enCheck.relPath) {
              enScore = extractSafetyScoreFromPdf(enCheck.fullPath);
              if (typeof enScore === "number") {
                faScoreCache[enCheck.relPath] = {
                  mtimeMs: Math.round(enCheck.mtimeMs),
                  score: enScore,
                };
                cacheDirty = true;
              }
            }
            safetyScore = trScore ?? enScore ?? null;
            if (safetyScore !== null) {
              if (trCheck.relPath && trScore === null) {
                faScoreCache[trCheck.relPath] = {
                  mtimeMs: Math.round(trCheck.mtimeMs),
                  score: safetyScore,
                };
                cacheDirty = true;
              }
              if (enCheck.relPath && enScore === null) {
                faScoreCache[enCheck.relPath] = {
                  mtimeMs: Math.round(enCheck.mtimeMs),
                  score: safetyScore,
                };
                cacheDirty = true;
              }
              if (completed) {
                const refName = trCheck.relPath || enCheck.relPath || "";
                const dateMatch = refName.match(/_(\d{4}-\d{2}-\d{2})\.pdf$/i);
                const reportDate = dateMatch
                  ? dateMatch[1]
                  : getLocalTodayDateString();
                dbUpserts.push({
                  ticker: t,
                  category,
                  reportDate,
                  score: safetyScore,
                });
              }
            }
          }

          const pending = completed
            ? null
            : pendingJobView(
                jobKeyFor({
                  reportType,
                  ticker: t,
                  category,
                  scoreOnly,
                  timeframe: timeframe || "",
                  taMode: taMode || "",
                }),
                startedAt
              );

          return {
            ticker: t,
            status: (completed
              ? "completed"
              : pending?.status === "failed"
              ? "failed"
              : "running") as
              | "running"
              | "completed"
              | "failed",
            trReady,
            enReady,
            trFile: trCheck.relPath,
            enFile: enCheck.relPath,
            safetyScore,
            ...(pending?.status === "failed"
              ? { error: pending.error, errorEn: pending.errorEn }
              : {}),
          };
        })
      );

      if (cacheDirty) {
        saveFaScoreCache(faScoreCache);
      }
      if (dbUpserts.length > 0) {
        await upsertFaSafetyScoresToDb(dbUpserts).catch((err) =>
          console.warn("Failed to upsert batch FA scores to DB:", err)
        );
      }

      const completedCount = items.filter((i) => i.status === "completed").length;
      const totalCount = items.length;
      const allCompleted = totalCount > 0 && completedCount === totalCount;
      // Başarısız varlık dalgayı kilitlemez: çalışan kalmayınca dalga biter
      const anyRunning = items.some((i) => i.status === "running");
      const batchStatus = allCompleted
        ? "completed"
        : anyRunning
        ? "running"
        : completedCount > 0
        ? "completed"
        : "failed";

      return NextResponse.json({
        batchMode: true,
        reportType,
        category,
        scoreOnly,
        status: batchStatus,
        completedCount,
        totalCount,
        items,
      });
    }

    if (!ticker) {
      return NextResponse.json(
        { error: "Missing ticker parameter" },
        { status: 400 }
      );
    }

    if (scoreOnly && reportType === "FA") {
      const found = await findUpdatedFaScore(ticker, startedAt);
      const completed = Boolean(found && typeof found.score === "number");
      const pending = completed
        ? null
        : pendingJobView(
            jobKeyFor({ reportType, ticker, category, scoreOnly, timeframe: "", taMode: "" }),
            startedAt
          );

      return NextResponse.json({
        ticker,
        reportType,
        category,
        scoreOnly: true,
        status: completed
          ? "completed"
          : pending?.status === "failed"
          ? "failed"
          : "running",
        ...(pending?.status === "failed"
          ? { error: pending.error, errorEn: pending.errorEn }
          : {}),
        trReady: completed,
        enReady: completed,
        trFile: null,
        enFile: null,
        safetyScore: completed && found ? Number(found.score) : null,
      });
    }

    const analysisRoot = path.join(process.cwd(), "Analysis");
    const trDir = path.join(analysisRoot, reportType, category, "Turkish");
    const enDir = path.join(analysisRoot, reportType, category, "English");

    const trCheck = findGeneratedPdfInDir(
      trDir,
      `${reportType}/${category}/Turkish`,
      ticker,
      startedAt,
      taMode,
      timeframe
    );
    const enCheck = findGeneratedPdfInDir(
      enDir,
      `${reportType}/${category}/English`,
      ticker,
      startedAt,
      taMode,
      timeframe
    );

    const trReady = trCheck.ready;
    const enReady = enCheck.ready;
    const completed = trReady && enReady;

    let safetyScore: number | null = null;

    if (reportType === "FA" && (trReady || enReady)) {
      const faScoreCache = loadFaScoreCache();
      let cacheDirty = false;

      let trScore: number | null = null;
      let enScore: number | null = null;

      if (trCheck.fullPath && trCheck.relPath) {
        trScore = extractSafetyScoreFromPdf(trCheck.fullPath);
        if (typeof trScore === "number") {
          faScoreCache[trCheck.relPath] = {
            mtimeMs: Math.round(trCheck.mtimeMs),
            score: trScore,
          };
          cacheDirty = true;
        }
      }

      if (enCheck.fullPath && enCheck.relPath) {
        enScore = extractSafetyScoreFromPdf(enCheck.fullPath);
        if (typeof enScore === "number") {
          faScoreCache[enCheck.relPath] = {
            mtimeMs: Math.round(enCheck.mtimeMs),
            score: enScore,
          };
          cacheDirty = true;
        }
      }

      safetyScore = trScore ?? enScore ?? null;

      // Sync sibling score if one language extracted cleanly
      if (safetyScore !== null) {
        if (trCheck.relPath && trScore === null) {
          faScoreCache[trCheck.relPath] = {
            mtimeMs: Math.round(trCheck.mtimeMs),
            score: safetyScore,
          };
          cacheDirty = true;
        }
        if (enCheck.relPath && enScore === null) {
          faScoreCache[enCheck.relPath] = {
            mtimeMs: Math.round(enCheck.mtimeMs),
            score: safetyScore,
          };
          cacheDirty = true;
        }
      }

      if (cacheDirty) {
        saveFaScoreCache(faScoreCache);
      }

      if (completed && typeof safetyScore === "number") {
        const refName = trCheck.relPath || enCheck.relPath || "";
        const dateMatch = refName.match(/_(\d{4}-\d{2}-\d{2})\.pdf$/i);
        const reportDate = dateMatch
          ? dateMatch[1]
          : getLocalTodayDateString();

        await upsertFaSafetyScoresToDb([
          {
            ticker,
            category,
            reportDate,
            score: safetyScore,
          },
        ]).catch((err) =>
          console.warn("Failed to upsert newly generated FA score to DB:", err)
        );
      }
    }

    const pending = completed
      ? null
      : pendingJobView(
          jobKeyFor({
            reportType,
            ticker,
            category,
            scoreOnly,
            timeframe: timeframe || "",
            taMode: taMode || "",
          }),
          startedAt
        );

    return NextResponse.json({
      ticker,
      reportType,
      category,
      status: completed
        ? "completed"
        : pending?.status === "failed"
        ? "failed"
        : "running",
      ...(pending?.status === "failed"
        ? { error: pending.error, errorEn: pending.errorEn }
        : {}),
      trReady,
      enReady,
      trFile: trCheck.relPath,
      enFile: enCheck.relPath,
      safetyScore,
    });
  } catch (error) {
    console.error("Error in GET /api/analysis-pdfs/generate:", error);
    return NextResponse.json(
      { error: "Üretim durumu kontrol edilirken hata oluştu." },
      { status: 500 }
    );
  }
}
