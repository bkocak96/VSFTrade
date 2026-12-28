import { NextRequest, NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import {
  setDatabaseJsonSyncPaused,
  syncDatabaseJsonNow,
  buildBackupPayload,
  writeFileAtomic,
} from "@/lib/auto-backup-sync";
import { rejectUntrustedRequest } from "@/lib/agent-request";
import {
  RestoreError,
  assertCompleteZip,
  assertNotWipingData,
  createPreRestoreCopy,
  keepDependentRows,
  parseBackupJson,
  shortErrorReason,
  validateBackupPayload,
} from "@/lib/restore-safety";
import { memberAccounts } from "@/lib/member-data";
import crypto from "crypto";
import fs from "fs";
import path from "path";
import os from "os";
import { execFileSync } from "child_process";
import { Readable } from "stream";

interface BackupDataPayload {
  techAnalyses?: Array<{
    id?: string;
    category?: string;
    ticker: string;
    date: string;
    status: string;
    note: string;
    attachments?: string[];
  }>;
  fundamentals?: Array<{
    id?: string;
    asset: string;
    date: string;
    note: string;
    attachments?: string[];
  }>;
  paTopics?: Array<{
    id?: string;
    title: string;
    order?: number;
    materials?: Array<{
      id?: string;
      title: string;
      type: string;
      content?: string | null;
      fileUrl?: string;
      attachments?: string[];
      isFavorite?: boolean;
      createdAt?: string;
    }>;
  }>;
  tvScripts?: Array<{
    id?: string;
    title: string;
    description?: string | null;
    code: string;
    fileUrl?: string;
    attachments?: string[];
    isFavorite?: boolean;
    createdAt?: string;
  }>;
  portfolioHoldings?: Array<{
    id?: string;
    ticker: string;
    category?: string;
    quantity: number;
    avgCostUsd?: number;
    addedDate?: string;
  }>;
  portfolioTransactions?: Array<{
    id?: string;
    holdingId: string;
    ticker: string;
    category?: string;
    type?: string;
    quantity: number;
    unitPriceUsd: number;
    date?: string;
    note?: string | null;
    createdAt?: string;
  }>;
  faSafetyScores?: Array<{
    id?: string;
    ticker: string;
    category?: string;
    reportDate: string;
    score: number;
    createdAt?: string | Date;
    updatedAt?: string | Date;
  }>;
  backtestStrategies?: Array<{
    id?: string;
    name: string;
    strategyCode?: string;
    type?: string;
    htfTimeframe?: string;
    ltfTimeframe?: string;
    mltfTimeframe?: string | null;
    marketRegimeFilter?: string;
    confirmationRequirement?: string;
    entryRules?: string;
    exitRules?: string;
    riskPerTradePct?: number;
    counterTrendRiskMultiplier?: number;
    allowCounterTrend?: boolean;
    scalingRuleJson?: unknown;
    partialTpRuleJson?: unknown;
    pineScriptId?: string | null;
    tags?: string[];
    createdAt?: string | Date;
    updatedAt?: string | Date;
    [key: string]: any;
  }>;
  backtestRuns?: Array<{
    id?: string;
    strategyId?: string | null;
    name: string;
    strategyCode?: string;
    symbol?: string;
    category?: string;
    executionTf?: string;
    htfBiasTf?: string | null;
    startDate?: string | Date;
    endDate?: string | Date;
    strategyParams?: unknown;
    initialCapital?: number;
    riskPerTradePct?: number;
    feePct?: number;
    slippagePct?: number;
    totalTrades?: number;
    winCount?: number;
    lossCount?: number;
    beCount?: number;
    winRatePct?: number;
    totalNetR?: number;
    finalCapital?: number;
    netProfitUsd?: number;
    netProfitPct?: number;
    profitFactor?: number;
    expectancyR?: number;
    avgPlannedRR?: number;
    avgWinR?: number;
    avgLossR?: number;
    maxDrawdownR?: number;
    maxDrawdownPct?: number;
    recoveryFactor?: number;
    maxConsecutiveWins?: number;
    maxConsecutiveLosses?: number;
    sharpeRatio?: number;
    sqnScore?: number;
    withTrendTrades?: number;
    withTrendWinRatePct?: number;
    withTrendNetR?: number;
    counterTrendTrades?: number;
    counterTrendWinRatePct?: number;
    counterTrendNetR?: number;
    rangeNeutralTrades?: number;
    rangeNeutralWinRatePct?: number;
    rangeNeutralNetR?: number;
    breakerWinRatePct?: number;
    mitigationWinRatePct?: number;
    sfpWinRatePct?: number;
    equityCurveJson?: unknown;
    notes?: string | null;
    attachments?: string[];
    createdAt?: string | Date;
    updatedAt?: string | Date;
    [key: string]: any;
  }>;
  backtestTrades?: Array<{
    id?: string;
    runId: string;
    tradeIndex?: number;
    direction?: string;
    marketTrend?: string;
    htfTrend?: string | null;
    trendAlignment?: string;
    signalTime?: string | Date | null;
    entryTime?: string | Date;
    exitTime?: string | Date | null;
    barsHeld?: number;
    session?: string;
    dayOfWeek?: string;
    htfState?: string | null;
    htfPoiType?: string | null;
    rangeQuarter?: string | null;
    retracementMode?: string | null;
    msbBreakType?: string | null;
    confirmationType?: string;
    entryMode?: string;
    scaledFillsJson?: unknown;
    triggerRule?: string;
    paSetupTags?: string[];
    entryPrice?: number;
    slPrice?: number;
    tpPrice?: number;
    tp1Price?: number | null;
    tp2Price?: number | null;
    tp3Price?: number | null;
    partialExitsJson?: unknown;
    exitPrice?: number;
    stopDistancePct?: number | null;
    exitReason?: string;
    outcome?: string;
    plannedRR?: number;
    realizedR?: number;
    maeR?: number | null;
    mfeR?: number | null;
    pnlUsd?: number;
    pnlPct?: number;
    balanceAfter?: number | null;
    setupGrade?: string;
    mistakeTag?: string;
    beforeChartUrl?: string | null;
    afterChartUrl?: string | null;
    note?: string | null;
    createdAt?: string | Date;
    [key: string]: any;
  }>;
  livetestTrades?: Array<Record<string, any>>;
  marketDataSyncs?: Array<Record<string, any>>;
  masterKingReports?: Array<Record<string, any>>;
  chartRequests?: Array<Record<string, any>>;
  onChainMetrics?: Array<Record<string, any>>;
  taAnalysisSnapshots?: Array<Record<string, any>>;
  vsfEngineScripts?: Array<Record<string, any>>;
  agentRegistry?: Record<string, any>;
}

const SYNCABLE_ROOT_FILES = [
  "AGENTS.md",
  "CLAUDE.md",
  "CRO_PLAYBOOK.md",
  "AGENT_SETUP_GUIDE.md",
  "PROJECT_SPEC.md",
  "README.md",
  "components.json",
  "next.config.ts",
  "tsconfig.json",
  "postcss.config.mjs",
  "eslint.config.mjs",
  "setup-on-new-pc.bat",
  "start-assistant.bat",
  "start-assistant.ps1",
  "pack-for-drive.bat",
  "setup-on-mac.command",
  "start-assistant.command",
  "start-site.command",
  "tsconfig.prod.json",
];

// Complete 1-to-1 Windows-1252 (CP1252) to byte (0x80-0x9F) reverse table
const CP1252_MAP: Record<number, number> = {
  0x20ac: 0x80,
  0x201a: 0x82,
  0x0192: 0x83,
  0x201e: 0x84,
  0x2026: 0x85,
  0x2020: 0x86,
  0x2021: 0x87,
  0x02c6: 0x88,
  0x2030: 0x89,
  0x0160: 0x8a,
  0x2039: 0x8b,
  0x0152: 0x8c,
  0x017d: 0x8e,
  0x2018: 0x91,
  0x2019: 0x92,
  0x201c: 0x93,
  0x201d: 0x94,
  0x2022: 0x95,
  0x2013: 0x96,
  0x2014: 0x97,
  0x02dc: 0x98,
  0x2122: 0x99,
  0x0161: 0x9a,
  0x203a: 0x9b,
  0x0153: 0x9c,
  0x017e: 0x9e,
  0x0178: 0x9f,
};

function decodeCp1252Mojibake(str: string): string {
  if (!str || typeof str !== "string") return str;
  let current = str;

  for (let pass = 0; pass < 3; pass++) {
    if (
      !/(?:Ã[\x80-\xBF\u20AC-\u2122]|Ä[\x80-\xBF\u20AC-\u2122]|Å[\x80-\xBF\u20AC-\u2122]|â[\x80-\xBF\u20AC-\u2122]|ð[\x80-\xBF\u20AC-\u2122]|Â[\x80-\xBF\u20AC-\u2122])/.test(
        current
      )
    ) {
      break;
    }

    const bytes: number[] = [];
    let validBytes = true;
    for (let i = 0; i < current.length; i++) {
      const code = current.charCodeAt(i);
      if (code <= 0xff) {
        bytes.push(code);
      } else if (CP1252_MAP[code] !== undefined) {
        bytes.push(CP1252_MAP[code]);
      } else {
        validBytes = false;
        break;
      }
    }

    if (validBytes) {
      const candidate = Buffer.from(bytes).toString("utf8");
      if (!candidate.includes("\uFFFD")) {
        current = candidate;
        continue;
      }
    }

    const next = current.replace(
      /[\x80-\xFF\u20AC\u201A\u0192\u201E\u2026\u2020\u2021\u02C6\u2030\u0160\u2039\u0152\u017D\u2018\u2019\u201C\u201D\u2022\u2013\u2014\u02DC\u2122\u0161\u203A\u0153\u017E\u0178]{2,}/g,
      (chunk) => {
        const b: number[] = [];
        for (let i = 0; i < chunk.length; i++) {
          const c = chunk.charCodeAt(i);
          b.push(c <= 0xff ? c : CP1252_MAP[c]);
        }
        const dec = Buffer.from(b).toString("utf8");
        return dec.includes("\uFFFD") ? chunk : dec;
      }
    );
    if (next === current) break;
    current = next;
  }

  return current;
}

/** ZIP'teki `member-data/` klasörü; yoksa (eski yedek) üye verisine dokunulmaz. */
interface MemberSource {
  data: unknown;
  dir: string;
}

async function restoreDatabaseFromObject(
  rawPayload: unknown,
  memberSource?: MemberSource,
  recoveryKey?: string
) {
  const incoming = validateBackupPayload(rawPayload);

  // US-174/US-179: üye verisi ve anahtarı, hiçbir şeye dokunulmadan önce doğrulanır
  const memberData = memberSource
    ? memberSource.data
    : (rawPayload as { memberData?: unknown }).memberData;
  if (memberData !== undefined) {
    try {
      memberAccounts().checkRestore(memberData, recoveryKey);
    } catch (error) {
      const known = error as { status?: unknown; message?: string };
      const [tr, en] = (typeof known.status === "number" && known.message?.split(" / ")) || [
        "Yedekteki üye verisi geçersiz",
        "Invalid member data in backup",
      ];
      throw new RestoreError(400, `${tr}. Hiçbir şey değiştirilmedi.`, `${en ?? tr}. Nothing was changed.`);
    }
  }

  let current: Awaited<ReturnType<typeof buildBackupPayload>>;
  try {
    current = await buildBackupPayload();
  } catch (error) {
    console.error("Restore pre-read failed:", error);
    throw new RestoreError(
      500,
      "Mevcut veritabanı okunamadı; geri yükleme başlatılmadı.",
      "The current database could not be read; restore was not started."
    );
  }
  assertNotWipingData(rawPayload, incoming, current.data);
  const safetyCopy = createPreRestoreCopy(current);
  const data = keepDependentRows(incoming, current.data) as BackupDataPayload;

  setDatabaseJsonSyncPaused(true);
  try {
    // Yedekte olmayan tabloya dokunulmaz
    const ops: Prisma.PrismaPromise<unknown>[] = [];
    if (Array.isArray(data.paTopics)) {
      ops.push(prisma.paMaterial.deleteMany(), prisma.paTopic.deleteMany());
    }
    if (Array.isArray(data.tvScripts)) ops.push(prisma.tradingViewScript.deleteMany());
    if (Array.isArray(data.techAnalyses)) ops.push(prisma.techAnalysis.deleteMany());
    if (Array.isArray(data.fundamentals)) ops.push(prisma.fundamental.deleteMany());

    if (Array.isArray(data.techAnalyses) && data.techAnalyses.length > 0) {
      ops.push(
        prisma.techAnalysis.createMany({
          data: data.techAnalyses.map((item) => ({
            ...(item.id ? { id: String(item.id) } : {}),
            category: item.category
              ? decodeCp1252Mojibake(String(item.category))
              : "ALTCOINS",
            ticker: decodeCp1252Mojibake(String(item.ticker)),
            date: new Date(item.date),
            status: decodeCp1252Mojibake(String(item.status)),
            note: decodeCp1252Mojibake(String(item.note)),
            attachments: Array.isArray(item.attachments)
              ? item.attachments.map(String)
              : [],
          })),
          skipDuplicates: true,
        })
      );
    }

    if (Array.isArray(data.fundamentals) && data.fundamentals.length > 0) {
      ops.push(
        prisma.fundamental.createMany({
          data: data.fundamentals.map((item) => ({
            ...(item.id ? { id: String(item.id) } : {}),
            asset: decodeCp1252Mojibake(String(item.asset)),
            date: new Date(item.date),
            note: decodeCp1252Mojibake(String(item.note)),
            attachments: Array.isArray(item.attachments)
              ? item.attachments.map(String)
              : [],
          })),
          skipDuplicates: true,
        })
      );
    }

    if (Array.isArray(data.paTopics) && data.paTopics.length > 0) {
      const paTopicRows: Array<{
        id: string;
        title: string;
        order: number;
      }> = [];
      const paMaterialRows: Array<{
        id?: string;
        topicId: string;
        title: string;
        type: string;
        content: string | null;
        fileUrl: string;
        attachments: string[];
        isFavorite: boolean;
        createdAt?: Date;
      }> = [];

      for (const topic of data.paTopics) {
        const topicId = topic.id ? String(topic.id) : crypto.randomUUID();
        paTopicRows.push({
          id: topicId,
          title: decodeCp1252Mojibake(String(topic.title)),
          order: typeof topic.order === "number" ? topic.order : 0,
        });

        const materials = Array.isArray(topic.materials) ? topic.materials : [];
        for (const mat of materials) {
          paMaterialRows.push({
            ...(mat.id ? { id: String(mat.id) } : {}),
            topicId,
            title: decodeCp1252Mojibake(String(mat.title)),
            type: decodeCp1252Mojibake(String(mat.type)),
            content: mat.content
              ? decodeCp1252Mojibake(String(mat.content))
              : null,
            fileUrl: mat.fileUrl ? String(mat.fileUrl) : "",
            attachments: Array.isArray(mat.attachments)
              ? mat.attachments.map(String)
              : [],
            isFavorite: Boolean(mat.isFavorite),
            ...(mat.createdAt ? { createdAt: new Date(mat.createdAt) } : {}),
          });
        }
      }

      if (paTopicRows.length > 0) {
        ops.push(
          prisma.paTopic.createMany({
            data: paTopicRows,
            skipDuplicates: true,
          })
        );
      }
      if (paMaterialRows.length > 0) {
        ops.push(
          prisma.paMaterial.createMany({
            data: paMaterialRows,
            skipDuplicates: true,
          })
        );
      }
    }

    if (Array.isArray(data.tvScripts) && data.tvScripts.length > 0) {
      ops.push(
        prisma.tradingViewScript.createMany({
          data: data.tvScripts.map((item) => ({
            ...(item.id ? { id: String(item.id) } : {}),
            title: decodeCp1252Mojibake(String(item.title)),
            description: item.description
              ? decodeCp1252Mojibake(String(item.description))
              : null,
            code: decodeCp1252Mojibake(String(item.code)),
            fileUrl: item.fileUrl ? String(item.fileUrl) : "",
            attachments: Array.isArray(item.attachments)
              ? item.attachments.map(String)
              : [],
            isFavorite: Boolean(item.isFavorite),
            ...(item.createdAt ? { createdAt: new Date(item.createdAt) } : {}),
          })),
          skipDuplicates: true,
        })
      );
    }

    // keepDependentRows eksik lot listesini tamamlar; ikisi birlikte yenilenir
    if (Array.isArray(data.portfolioHoldings)) {
      ops.push(prisma.portfolioTransaction.deleteMany());
      ops.push(prisma.portfolioHolding.deleteMany());
      if (data.portfolioHoldings.length > 0) {
        ops.push(
          prisma.portfolioHolding.createMany({
            data: data.portfolioHoldings.map((item) => ({
              ...(item.id ? { id: String(item.id) } : {}),
              ticker: decodeCp1252Mojibake(String(item.ticker))
                .toUpperCase()
                .trim(),
              category: item.category
                ? decodeCp1252Mojibake(String(item.category))
                : "CRYPTO",
              quantity: Number(item.quantity) || 0,
              avgCostUsd: Number(item.avgCostUsd) || 0,
              ...(item.addedDate ? { addedDate: new Date(item.addedDate) } : {}),
            })),
            skipDuplicates: true,
          })
        );
      }
      if (
        Array.isArray(data.portfolioTransactions) &&
        data.portfolioTransactions.length > 0
      ) {
        ops.push(
          prisma.portfolioTransaction.createMany({
            data: data.portfolioTransactions.map((tx) => ({
              ...(tx.id ? { id: String(tx.id) } : {}),
              holdingId: String(tx.holdingId),
              ticker: decodeCp1252Mojibake(String(tx.ticker))
                .toUpperCase()
                .trim(),
              category: tx.category
                ? decodeCp1252Mojibake(String(tx.category))
                : "CRYPTO",
              type: tx.type ? String(tx.type).toUpperCase() : "BUY",
              quantity: Number(tx.quantity) || 0,
              unitPriceUsd: Number(tx.unitPriceUsd) || 0,
              ...(tx.date ? { date: new Date(tx.date) } : {}),
              note: tx.note ? decodeCp1252Mojibake(String(tx.note)) : null,
              ...(tx.createdAt ? { createdAt: new Date(tx.createdAt) } : {}),
            })),
            skipDuplicates: true,
          })
        );
      }
    }

    if (Array.isArray(data.faSafetyScores)) {
      ops.push(prisma.$executeRaw`DELETE FROM "FaSafetyScoreHistory"`);
      if (data.faSafetyScores.length > 0) {
        const dedupedScores = new Map<
          string,
          { id: string; ticker: string; category: string; reportDate: string; score: number; createdAt: Date; updatedAt: Date }
        >();
        for (const item of data.faSafetyScores) {
          const ticker = decodeCp1252Mojibake(String(item.ticker || ""))
            .toUpperCase()
            .trim();
          const reportDate = String(item.reportDate || "").trim();
          const score = Math.round(Number(item.score) || 0);
          if (
            !ticker ||
            !/^\d{4}-\d{2}-\d{2}$/.test(reportDate) ||
            score < 0 ||
            score > 100
          ) {
            continue;
          }
          const category = item.category
            ? decodeCp1252Mojibake(String(item.category)).trim()
            : "Stocks";
          dedupedScores.set(`${ticker}__${reportDate}`, {
            id: item.id ? String(item.id) : crypto.randomUUID(),
            ticker,
            category,
            reportDate,
            score,
            // Eski yedekte tarih yoksa geri yükleme anı yazılır
            createdAt: item.createdAt ? new Date(item.createdAt) : new Date(),
            updatedAt: item.updatedAt ? new Date(item.updatedAt) : new Date(),
          });
        }
        for (const entry of dedupedScores.values()) {
          ops.push(
            prisma.$executeRaw`
              INSERT INTO "FaSafetyScoreHistory" ("id", "ticker", "category", "reportDate", "score", "createdAt", "updatedAt")
              VALUES (${entry.id}, ${entry.ticker}, ${entry.category}, ${entry.reportDate}, ${entry.score}, ${entry.createdAt}, ${entry.updatedAt})
              ON CONFLICT ("ticker", "reportDate")
              DO UPDATE SET
                "score" = EXCLUDED."score",
                "category" = EXCLUDED."category",
                "updatedAt" = EXCLUDED."updatedAt"
            `
          );
        }
      }
    }

    if (
      Array.isArray(data.backtestStrategies) ||
      Array.isArray(data.backtestRuns) ||
      Array.isArray(data.backtestTrades) ||
      Array.isArray(data.livetestTrades) ||
      Array.isArray(data.marketDataSyncs)
    ) {
      if (Array.isArray(data.livetestTrades)) ops.push(prisma.livetestTrade.deleteMany());
      if (Array.isArray(data.backtestTrades)) ops.push(prisma.backtestTrade.deleteMany());
      if (Array.isArray(data.backtestRuns)) ops.push(prisma.backtestRun.deleteMany());
      if (Array.isArray(data.backtestStrategies)) ops.push(prisma.backtestStrategy.deleteMany());
      if (Array.isArray(data.marketDataSyncs)) ops.push(prisma.marketDataSync.deleteMany());

      if (
        Array.isArray(data.backtestStrategies) &&
        data.backtestStrategies.length > 0
      ) {
        ops.push(
          prisma.backtestStrategy.createMany({
            data: data.backtestStrategies.map((s) => ({
              ...(s.id ? { id: String(s.id) } : {}),
              name: decodeCp1252Mojibake(String(s.name || "PA Strategy")),
              strategyCode: String(s.strategyCode || "PA_CUSTOM"),
              type: String(s.type || "NATIVE_PA"),
              htfTimeframe: String(s.htfTimeframe || "4h"),
              ltfTimeframe: String(s.ltfTimeframe || "15m"),
              mltfTimeframe:
                s.mltfTimeframe === null ? null : String(s.mltfTimeframe || "15m"),
              marketRegimeFilter: String(s.marketRegimeFilter || "ALL"),
              confirmationRequirement: String(
                s.confirmationRequirement || "MANDATORY_LTF_CONFIRMATION"
              ),
              entryRules: decodeCp1252Mojibake(String(s.entryRules || "")),
              exitRules: decodeCp1252Mojibake(String(s.exitRules || "")),
              riskPerTradePct: Number(s.riskPerTradePct ?? 1.0),
              counterTrendRiskMultiplier: Number(
                s.counterTrendRiskMultiplier ?? 0.5
              ),
              allowCounterTrend:
                s.allowCounterTrend !== undefined
                  ? Boolean(s.allowCounterTrend)
                  : true,
              scalingRuleJson:
                s.scalingRuleJson !== undefined && s.scalingRuleJson !== null
                  ? (s.scalingRuleJson as Prisma.InputJsonValue)
                  : Prisma.DbNull,
              partialTpRuleJson:
                s.partialTpRuleJson !== undefined &&
                s.partialTpRuleJson !== null
                  ? (s.partialTpRuleJson as Prisma.InputJsonValue)
                  : Prisma.DbNull,
              pineScriptId: s.pineScriptId ? String(s.pineScriptId) : null,
              tags: Array.isArray(s.tags) ? s.tags.map(String) : [],
              ...(s.createdAt ? { createdAt: new Date(s.createdAt) } : {}),
              ...(s.updatedAt ? { updatedAt: new Date(s.updatedAt) } : {}),
            })),
            skipDuplicates: true,
          })
        );
      }

      if (Array.isArray(data.backtestRuns) && data.backtestRuns.length > 0) {
        ops.push(
          prisma.backtestRun.createMany({
            data: data.backtestRuns.map((r) => ({
              ...(r.id ? { id: String(r.id) } : {}),
              strategyId: r.strategyId ? String(r.strategyId) : null,
              name: decodeCp1252Mojibake(String(r.name || "Backtest Run")),
              strategyCode: String(r.strategyCode || "PA_SWEEP_MSB_FVG"),
              symbol: String(r.symbol || "BTCUSDT").toUpperCase(),
              category: String(r.category || "CRYPTO"),
              executionTf: String(r.executionTf || "15m"),
              htfBiasTf: r.htfBiasTf === null ? null : String(r.htfBiasTf || "4h"),
              startDate: r.startDate ? new Date(r.startDate) : new Date(),
              endDate: r.endDate ? new Date(r.endDate) : new Date(),
              strategyParams:
                r.strategyParams !== undefined && r.strategyParams !== null
                  ? (r.strategyParams as Prisma.InputJsonValue)
                  : Prisma.DbNull,
              initialCapital: Number(r.initialCapital ?? 10000),
              riskPerTradePct: Number(r.riskPerTradePct ?? 1.0),
              feePct: Number(r.feePct ?? 0.04),
              slippagePct: Number(r.slippagePct ?? 0.02),
              totalTrades: Number(r.totalTrades ?? 0),
              winCount: Number(r.winCount ?? 0),
              lossCount: Number(r.lossCount ?? 0),
              beCount: Number(r.beCount ?? 0),
              winRatePct: Number(r.winRatePct ?? 0),
              totalNetR: Number(r.totalNetR ?? 0),
              finalCapital: Number(r.finalCapital ?? 10000),
              netProfitUsd: Number(r.netProfitUsd ?? 0),
              netProfitPct: Number(r.netProfitPct ?? 0),
              profitFactor: Number(r.profitFactor ?? 0),
              expectancyR: Number(r.expectancyR ?? 0),
              avgPlannedRR: Number(r.avgPlannedRR ?? 0),
              avgWinR: Number(r.avgWinR ?? 0),
              avgLossR: Number(r.avgLossR ?? 0),
              maxDrawdownR: Number(r.maxDrawdownR ?? 0),
              maxDrawdownPct: Number(r.maxDrawdownPct ?? 0),
              recoveryFactor: Number(r.recoveryFactor ?? 0),
              maxConsecutiveWins: Number(r.maxConsecutiveWins ?? 0),
              maxConsecutiveLosses: Number(r.maxConsecutiveLosses ?? 0),
              sharpeRatio: Number(r.sharpeRatio ?? 0),
              sqnScore: Number(r.sqnScore ?? 0),
              withTrendTrades: Number(r.withTrendTrades ?? 0),
              withTrendWinRatePct: Number(r.withTrendWinRatePct ?? 0),
              withTrendNetR: Number(r.withTrendNetR ?? 0),
              counterTrendTrades: Number(r.counterTrendTrades ?? 0),
              counterTrendWinRatePct: Number(r.counterTrendWinRatePct ?? 0),
              counterTrendNetR: Number(r.counterTrendNetR ?? 0),
              rangeNeutralTrades: Number(r.rangeNeutralTrades ?? 0),
              rangeNeutralWinRatePct: Number(r.rangeNeutralWinRatePct ?? 0),
              rangeNeutralNetR: Number(r.rangeNeutralNetR ?? 0),
              breakerWinRatePct: Number(r.breakerWinRatePct ?? 0),
              mitigationWinRatePct: Number(r.mitigationWinRatePct ?? 0),
              sfpWinRatePct: Number(r.sfpWinRatePct ?? 0),
              equityCurveJson:
                r.equityCurveJson !== undefined && r.equityCurveJson !== null
                  ? (r.equityCurveJson as Prisma.InputJsonValue)
                  : Prisma.DbNull,
              notes: r.notes ? decodeCp1252Mojibake(String(r.notes)) : null,
              attachments: Array.isArray(r.attachments)
                ? r.attachments.map(String)
                : [],
              ...(r.createdAt ? { createdAt: new Date(r.createdAt) } : {}),
              ...(r.updatedAt ? { updatedAt: new Date(r.updatedAt) } : {}),
            })),
            skipDuplicates: true,
          })
        );
      }

      if (Array.isArray(data.backtestTrades) && data.backtestTrades.length > 0) {
        ops.push(
          prisma.backtestTrade.createMany({
            data: data.backtestTrades.map((t, idx) => ({
              ...(t.id ? { id: String(t.id) } : {}),
              runId: String(t.runId),
              tradeIndex: Number(t.tradeIndex ?? idx + 1),
              direction: String(t.direction || "LONG"),
              marketTrend: String(t.marketTrend || "BULLISH"),
              htfTrend: t.htfTrend ? String(t.htfTrend) : null,
              trendAlignment: String(t.trendAlignment || "WITH_TREND"),
              signalTime: t.signalTime ? new Date(t.signalTime) : null,
              entryTime: t.entryTime ? new Date(t.entryTime) : new Date(),
              exitTime: t.exitTime ? new Date(t.exitTime) : null,
              barsHeld: Number(t.barsHeld ?? 0),
              session: String(t.session || "NY_AM"),
              dayOfWeek: String(t.dayOfWeek || "MON"),
              htfState: t.htfState ? String(t.htfState) : null,
              htfPoiType: t.htfPoiType ? String(t.htfPoiType) : null,
              rangeQuarter: t.rangeQuarter ? String(t.rangeQuarter) : null,
              retracementMode: t.retracementMode
                ? String(t.retracementMode)
                : null,
              msbBreakType: t.msbBreakType ? String(t.msbBreakType) : null,
              confirmationType: String(t.confirmationType || "NONE_BLIND"),
              entryMode: String(t.entryMode || "SINGLE_LIMIT"),
              scaledFillsJson:
                t.scaledFillsJson !== undefined && t.scaledFillsJson !== null
                  ? (t.scaledFillsJson as Prisma.InputJsonValue)
                  : Prisma.DbNull,
              triggerRule: String(t.triggerRule || ""),
              paSetupTags: Array.isArray(t.paSetupTags)
                ? t.paSetupTags.map(String)
                : [],
              entryPrice: Number(t.entryPrice ?? 100),
              slPrice: Number(t.slPrice ?? 95),
              tpPrice: Number(t.tpPrice ?? 110),
              tp1Price:
                t.tp1Price !== undefined && t.tp1Price !== null
                  ? Number(t.tp1Price)
                  : null,
              tp2Price:
                t.tp2Price !== undefined && t.tp2Price !== null
                  ? Number(t.tp2Price)
                  : null,
              tp3Price:
                t.tp3Price !== undefined && t.tp3Price !== null
                  ? Number(t.tp3Price)
                  : null,
              partialExitsJson:
                t.partialExitsJson !== undefined && t.partialExitsJson !== null
                  ? (t.partialExitsJson as Prisma.InputJsonValue)
                  : Prisma.DbNull,
              exitPrice: Number(t.exitPrice ?? 100),
              stopDistancePct:
                t.stopDistancePct !== undefined && t.stopDistancePct !== null
                  ? Number(t.stopDistancePct)
                  : null,
              exitReason: String(t.exitReason || "TP_HIT"),
              outcome: String(t.outcome || "WIN"),
              plannedRR: Number(t.plannedRR ?? 2.0),
              realizedR: Number(t.realizedR ?? 0),
              maeR: t.maeR !== undefined && t.maeR !== null ? Number(t.maeR) : null,
              mfeR: t.mfeR !== undefined && t.mfeR !== null ? Number(t.mfeR) : null,
              pnlUsd: Number(t.pnlUsd ?? 0),
              pnlPct: Number(t.pnlPct ?? 0),
              balanceAfter:
                t.balanceAfter !== undefined && t.balanceAfter !== null
                  ? Number(t.balanceAfter)
                  : null,
              setupGrade: String(t.setupGrade || "A"),
              mistakeTag: String(t.mistakeTag || "NONE"),
              beforeChartUrl: t.beforeChartUrl ? String(t.beforeChartUrl) : null,
              afterChartUrl: t.afterChartUrl ? String(t.afterChartUrl) : null,
              note: t.note ? decodeCp1252Mojibake(String(t.note)) : null,
              ...(t.createdAt ? { createdAt: new Date(t.createdAt) } : {}),
            })),
            skipDuplicates: true,
          })
        );
      }

      if (
        Array.isArray(data.livetestTrades) &&
        data.livetestTrades.length > 0
      ) {
        ops.push(
          prisma.livetestTrade.createMany({
            data: data.livetestTrades.map((t, idx) => ({
              ...(t.id ? { id: String(t.id) } : {}),
              tradeIndex: Number(t.tradeIndex ?? idx + 1),
              symbol: String(t.symbol || "BTCUSDT").toUpperCase(),
              category: String(t.category || "CRYPTO"),
              strategyId: t.strategyId ? String(t.strategyId) : null,
              strategyCode: String(
                t.strategyCode || "PA_HTF_BREAKER_CONFIRM"
              ),
              strategyName: decodeCp1252Mojibake(
                String(
                  t.strategyName || "HTF POI + mLTF Breaker (MSB) Reversal"
                )
              ),
              status: String(t.status || "PENDING"),
              outcome: String(t.outcome || "OPEN"),
              direction: String(t.direction || "LONG"),
              marketTrend: String(t.marketTrend || "BULLISH"),
              htfTrend: t.htfTrend ? String(t.htfTrend) : null,
              trendAlignment: String(t.trendAlignment || "WITH_TREND"),
              htfTimeframe: String(t.htfTimeframe || "4h"),
              executionTf: String(t.executionTf || "1h"),
              mltfTimeframe:
                t.mltfTimeframe === null ? null : String(t.mltfTimeframe || "15m"),
              signalTime: t.signalTime ? new Date(t.signalTime) : new Date(),
              entryTime: t.entryTime ? new Date(t.entryTime) : null,
              exitTime: t.exitTime ? new Date(t.exitTime) : null,
              barsHeld: Number(t.barsHeld ?? 0),
              session: String(t.session || "NY_AM"),
              dayOfWeek: String(t.dayOfWeek || "MON"),
              htfState: t.htfState ? String(t.htfState) : null,
              htfPoiType: t.htfPoiType ? String(t.htfPoiType) : null,
              rangeQuarter: t.rangeQuarter ? String(t.rangeQuarter) : null,
              retracementMode: t.retracementMode
                ? String(t.retracementMode)
                : null,
              msbBreakType: t.msbBreakType ? String(t.msbBreakType) : null,
              confirmationType: String(
                t.confirmationType || "BREAKER_MSB"
              ),
              entryMode: String(t.entryMode || "SINGLE_LIMIT"),
              scaledFillsJson:
                t.scaledFillsJson !== undefined && t.scaledFillsJson !== null
                  ? (t.scaledFillsJson as Prisma.InputJsonValue)
                  : Prisma.DbNull,
              triggerRule: String(t.triggerRule || ""),
              paSetupTags: Array.isArray(t.paSetupTags)
                ? t.paSetupTags.map(String)
                : [],
              entryPrice: Number(t.entryPrice ?? 0),
              slPrice: Number(t.slPrice ?? 0),
              tpPrice: Number(t.tpPrice ?? 0),
              tp1Price:
                t.tp1Price !== undefined && t.tp1Price !== null
                  ? Number(t.tp1Price)
                  : null,
              tp2Price:
                t.tp2Price !== undefined && t.tp2Price !== null
                  ? Number(t.tp2Price)
                  : null,
              tp3Price:
                t.tp3Price !== undefined && t.tp3Price !== null
                  ? Number(t.tp3Price)
                  : null,
              partialExitsJson:
                t.partialExitsJson !== undefined && t.partialExitsJson !== null
                  ? (t.partialExitsJson as Prisma.InputJsonValue)
                  : Prisma.DbNull,
              exitPrice:
                t.exitPrice !== undefined && t.exitPrice !== null
                  ? Number(t.exitPrice)
                  : null,
              stopDistancePct:
                t.stopDistancePct !== undefined && t.stopDistancePct !== null
                  ? Number(t.stopDistancePct)
                  : null,
              exitReason: String(t.exitReason || "OPEN"),
              riskPerTradePct: Number(t.riskPerTradePct ?? 1.0),
              plannedRR: Number(t.plannedRR ?? 2.5),
              realizedR: Number(t.realizedR ?? 0),
              maeR:
                t.maeR !== undefined && t.maeR !== null
                  ? Number(t.maeR)
                  : null,
              mfeR:
                t.mfeR !== undefined && t.mfeR !== null
                  ? Number(t.mfeR)
                  : null,
              pnlUsd: Number(t.pnlUsd ?? 0),
              pnlPct: Number(t.pnlPct ?? 0),
              setupGrade: String(t.setupGrade || "A+"),
              mistakeTag: String(t.mistakeTag || "NONE"),
              note: t.note ? decodeCp1252Mojibake(String(t.note)) : null,
              ...(t.createdAt ? { createdAt: new Date(t.createdAt) } : {}),
              ...(t.updatedAt ? { updatedAt: new Date(t.updatedAt) } : {}),
            })),
            skipDuplicates: true,
          })
        );
      }

      if (
        Array.isArray(data.marketDataSyncs) &&
        data.marketDataSyncs.length > 0
      ) {
        ops.push(
          prisma.marketDataSync.createMany({
            data: data.marketDataSyncs.map((m) => ({
              ...(m.id ? { id: String(m.id) } : {}),
              symbol: String(m.symbol || "BTCUSDT").toUpperCase(),
              source: String(m.source || "BINANCE_SPOT"),
              category: String(m.category || "CRYPTO"),
              timeframe: String(m.timeframe || "15m"),
              firstCandleTime: m.firstCandleTime
                ? new Date(m.firstCandleTime)
                : null,
              lastCandleTime: m.lastCandleTime
                ? new Date(m.lastCandleTime)
                : null,
              totalCandles: Number(m.totalCandles ?? 0),
              lastSyncedAt: m.lastSyncedAt ? new Date(m.lastSyncedAt) : null,
              baseAsset: m.baseAsset != null ? String(m.baseAsset) : null,
              status: String(m.status || "SYNCED"),
              errorMessage: m.errorMessage != null ? String(m.errorMessage) : null,
              ...(m.createdAt ? { createdAt: new Date(m.createdAt) } : {}),
              ...(m.updatedAt ? { updatedAt: new Date(m.updatedAt) } : {}),
            })),
            skipDuplicates: true,
          })
        );
      }
    }

    if (Array.isArray(data.masterKingReports)) {
      ops.push(prisma.masterKingReport.deleteMany());
      if (data.masterKingReports.length > 0) {
        ops.push(
          prisma.masterKingReport.createMany({
            data: data.masterKingReports.map((r) => ({
              ...(r.id ? { id: String(r.id) } : {}),
              jobId: r.jobId ? String(r.jobId) : null,
              title: decodeCp1252Mojibake(String(r.title || "Strategy Report")),
              language: String(r.language || "TR"),
              summary: decodeCp1252Mojibake(String(r.summary || "")),
              marketRegime: String(r.marketRegime || "NEUTRAL"),
              actionVerdict: String(r.actionVerdict || "HOLD"),
              highlightsJson:
                r.highlightsJson !== undefined && r.highlightsJson !== null
                  ? (r.highlightsJson as Prisma.InputJsonValue)
                  : Prisma.DbNull,
              contentMd: decodeCp1252Mojibake(String(r.contentMd || "")),
              portfolioSnapshotJson:
                r.portfolioSnapshotJson !== undefined &&
                r.portfolioSnapshotJson !== null
                  ? (r.portfolioSnapshotJson as Prisma.InputJsonValue)
                  : Prisma.DbNull,
              customNote: r.customNote
                ? decodeCp1252Mojibake(String(r.customNote))
                : null,
              modelUsed: String(r.modelUsed || "MODEL_PLACEHOLDER_M533"),
              ...(r.createdAt ? { createdAt: new Date(r.createdAt) } : {}),
              ...(r.updatedAt ? { updatedAt: new Date(r.updatedAt) } : {}),
            })),
            skipDuplicates: true,
          })
        );
      }
    }

    if (Array.isArray(data.chartRequests)) {
      ops.push(prisma.chartRequest.deleteMany());
      if (data.chartRequests.length > 0) {
        ops.push(
          prisma.chartRequest.createMany({
            data: data.chartRequests.map((c) => ({
              ...(c.id ? { id: String(c.id) } : {}),
              symbol: String(c.symbol || "BTCUSDT").toUpperCase(),
              chartType: String(c.chartType || "TECHNICAL"),
              timeframe: String(c.timeframe || "1D"),
              tradingViewLinks: Array.isArray(c.tradingViewLinks)
                ? c.tradingViewLinks.map(String)
                : [],
              note: c.note ? decodeCp1252Mojibake(String(c.note)) : "",
              status: String(c.status || "PENDING"),
              generatedCharts: Array.isArray(c.generatedCharts)
                ? c.generatedCharts.map(String)
                : [],
              chartSpecJson:
                c.chartSpecJson !== undefined && c.chartSpecJson !== null
                  ? (c.chartSpecJson as Prisma.InputJsonValue)
                  : Prisma.DbNull,
              analysisText: c.analysisText
                ? decodeCp1252Mojibake(String(c.analysisText))
                : null,
              promptDispatchedAt: c.promptDispatchedAt
                ? new Date(c.promptDispatchedAt)
                : null,
              ...(c.createdAt ? { createdAt: new Date(c.createdAt) } : {}),
              ...(c.updatedAt ? { updatedAt: new Date(c.updatedAt) } : {}),
            })),
            skipDuplicates: true,
          })
        );
      }
    }

    if (Array.isArray(data.onChainMetrics)) {
      ops.push(prisma.onChainMetric.deleteMany());
      if (data.onChainMetrics.length > 0) {
        const CHUNK = 2000;
        for (let i = 0; i < data.onChainMetrics.length; i += CHUNK) {
          const slice = data.onChainMetrics.slice(i, i + CHUNK);
          ops.push(
            prisma.onChainMetric.createMany({
              data: slice.map((m) => ({
                ...(m.id ? { id: String(m.id) } : {}),
                asset: String(m.asset || "BTC").toUpperCase(),
                date: new Date(m.date),
                priceUsd: m.priceUsd != null ? Number(m.priceUsd) : null,
                marketCapUsd:
                  m.marketCapUsd != null ? Number(m.marketCapUsd) : null,
                mvrv: m.mvrv != null ? Number(m.mvrv) : null,
                realizedCapUsd:
                  m.realizedCapUsd != null ? Number(m.realizedCapUsd) : null,
                supply: m.supply != null ? Number(m.supply) : null,
                transferVolNtv:
                  m.transferVolNtv != null ? Number(m.transferVolNtv) : null,
                source: String(m.source || "COINMETRICS_COMMUNITY"),
                ...(m.createdAt ? { createdAt: new Date(m.createdAt) } : {}),
                ...(m.updatedAt ? { updatedAt: new Date(m.updatedAt) } : {}),
              })),
              skipDuplicates: true,
            })
          );
        }
      }
    }

    if (Array.isArray(data.taAnalysisSnapshots)) {
      ops.push(prisma.taAnalysisSnapshot.deleteMany());
      if (data.taAnalysisSnapshots.length > 0) {
        ops.push(
          prisma.taAnalysisSnapshot.createMany({
            data: data.taAnalysisSnapshots.map((s) => ({
              ...(s.id ? { id: String(s.id) } : {}),
              ticker: String(s.ticker || "").toUpperCase(),
              category: String(s.category || "Crypto"),
              timeframe: String(s.timeframe || "1D").toUpperCase(),
              reportMode: String(s.reportMode || "trading"),
              reportDate: String(s.reportDate || new Date().toISOString().slice(0, 10)),
              spotPrice: Number(s.spotPrice) || 0,
              bias: s.bias != null ? String(s.bias) : null,
              invalidationPrice:
                s.invalidationPrice != null && Number.isFinite(Number(s.invalidationPrice))
                  ? Number(s.invalidationPrice)
                  : null,
              zonesJson:
                typeof s.zonesJson === "string"
                  ? s.zonesJson
                  : JSON.stringify(Array.isArray(s.zones) ? s.zones : []),
              levelsJson:
                typeof s.levelsJson === "string"
                  ? s.levelsJson
                  : JSON.stringify(Array.isArray(s.levels) ? s.levels : []),
              reportCfgJson:
                typeof s.reportCfgJson === "string"
                  ? s.reportCfgJson
                  : JSON.stringify(s.reportCfg || {}),
              ...(s.createdAt ? { createdAt: new Date(s.createdAt) } : {}),
              ...(s.updatedAt ? { updatedAt: new Date(s.updatedAt) } : {}),
            })),
            skipDuplicates: true,
          })
        );
      }
    }

    if (Array.isArray(data.vsfEngineScripts)) {
      ops.push(prisma.vsfEngineScript.deleteMany());
      if (data.vsfEngineScripts.length > 0) {
        ops.push(
          prisma.vsfEngineScript.createMany({
            data: data.vsfEngineScripts.map((s) => ({
              ...(s.id ? { id: String(s.id) } : {}),
              title: String(s.title || "Untitled VSF Script"),
              description: s.description != null ? String(s.description) : null,
              code: String(s.code || ""),
              language: String(s.language || "typescript"),
              scriptType: String(s.scriptType || "INDICATOR"),
              scriptTag: String(s.scriptTag || "TA_SCRIPT"),
              fileUrl: String(s.fileUrl || ""),
              attachments: Array.isArray(s.attachments)
                ? s.attachments.map(String).filter(Boolean)
                : [],
              isFavorite: Boolean(s.isFavorite),
              ...(s.createdAt ? { createdAt: new Date(s.createdAt) } : {}),
              ...(s.updatedAt ? { updatedAt: new Date(s.updatedAt) } : {}),
            })),
            skipDuplicates: true,
          })
        );
      }
    }

    // Execute all deletes and inserts atomically in a single PostgreSQL transaction
    await prisma.$transaction(ops);
  } catch (error) {
    console.error("Restore transaction failed:", error);
    const reason = shortErrorReason(error);
    throw new RestoreError(
      500,
      `Veritabanı geri yüklenemedi, hiçbir kayıt ve dosya değişmedi: ${reason}`,
      `Database restore failed, no record or file was changed: ${reason}`
    );
  } finally {
    setDatabaseJsonSyncPaused(false);
  }

  // Write the restored database state to root database.json and backups/latest-backup.json
  await syncDatabaseJsonNow();

  let restoredMembers = 0;
  if (memberData !== undefined) {
    try {
      restoredMembers = memberAccounts().importData(memberData, memberSource?.dir, recoveryKey).members;
    } catch (error) {
      console.error("Member restore failed:", shortErrorReason(error));
      throw new RestoreError(
        500,
        `Ana veriler geri yüklendi ama üye verisi yüklenemedi; üye verisinin kopyası ${safetyCopy}/member-data içinde.`,
        `Main data was restored but member data was not; a copy is in ${safetyCopy}/member-data.`
      );
    }
  }

  const restoredCounts = {
    members: restoredMembers,
    techAnalyses: data.techAnalyses?.length ?? 0,
    fundamentals: data.fundamentals?.length ?? 0,
    paTopics: data.paTopics?.length ?? 0,
    tvScripts: data.tvScripts?.length ?? 0,
    portfolioHoldings: data.portfolioHoldings?.length ?? 0,
    portfolioTransactions: data.portfolioTransactions?.length ?? 0,
    faSafetyScores: data.faSafetyScores?.length ?? 0,
    backtestStrategies: data.backtestStrategies?.length ?? 0,
    backtestRuns: data.backtestRuns?.length ?? 0,
    backtestTrades: data.backtestTrades?.length ?? 0,
    livetestTrades: data.livetestTrades?.length ?? 0,
    marketDataSyncs: data.marketDataSyncs?.length ?? 0,
    masterKingReports: data.masterKingReports?.length ?? 0,
    chartRequests: data.chartRequests?.length ?? 0,
    onChainMetrics: data.onChainMetrics?.length ?? 0,
    taAnalysisSnapshots: data.taAnalysisSnapshots?.length ?? 0,
    vsfEngineScripts: data.vsfEngineScripts?.length ?? 0,
  };
  return { restoredCounts, safetyCopy };
}

function ensureWritableRecursiveSync(targetPath: string) {
  if (process.platform === "win32" || !fs.existsSync(targetPath)) return;
  try {
    const stat = fs.lstatSync(targetPath);
    if (stat.isSymbolicLink()) return;
    if (stat.isDirectory()) {
      if ((stat.mode & 0o700) !== 0o700) {
        try {
          fs.chmodSync(targetPath, (stat.mode & 0o777) | 0o755);
        } catch {
          // Ignore chmod errors
        }
      }
      const entries = fs.readdirSync(targetPath);
      for (const name of entries) {
        ensureWritableRecursiveSync(path.join(targetPath, name));
      }
    } else {
      const isExec = nameEndsWithExec(targetPath);
      const requiredBits = isExec ? 0o700 : 0o600;
      if ((stat.mode & requiredBits) !== requiredBits) {
        try {
          fs.chmodSync(
            targetPath,
            (stat.mode & 0o777) | (isExec ? 0o755 : 0o644)
          );
        } catch {
          // Ignore chmod errors
        }
      }
    }
  } catch {
    // Ignore lstat/readdir errors
  }
}

function nameEndsWithExec(filePath: string): boolean {
  const lower = filePath.toLowerCase();
  return lower.endsWith(".command") || lower.endsWith(".sh");
}

function isNormalizedFileContentEqual(fileA: string, fileB: string): boolean {
  try {
    const bufA = fs.readFileSync(fileA);
    const bufB = fs.readFileSync(fileB);
    if (bufA.equals(bufB)) return true;
    const lower = fileA.toLowerCase();
    if (
      lower.endsWith(".ts") ||
      lower.endsWith(".tsx") ||
      lower.endsWith(".js") ||
      lower.endsWith(".mjs") ||
      lower.endsWith(".json") ||
      lower.endsWith(".md") ||
      lower.endsWith(".css") ||
      lower.endsWith(".prisma") ||
      lower.endsWith(".command") ||
      lower.endsWith(".sh") ||
      lower.endsWith(".bat") ||
      lower.endsWith(".ps1")
    ) {
      const normA = bufA.toString("utf8").replace(/\r\n/g, "\n");
      const normB = bufB.toString("utf8").replace(/\r\n/g, "\n");
      return normA === normB;
    }
    return false;
  } catch {
    return false;
  }
}

function copyDirectoryRecursiveSync(
  srcDir: string,
  destDir: string,
  excludeFileNames: string[] = [],
  options?: { onlyNewerOrChangedCode?: boolean }
) {
  if (!fs.existsSync(srcDir)) return;
  if (!fs.existsSync(destDir)) {
    fs.mkdirSync(destDir, { recursive: true });
  }
  if (process.platform !== "win32") {
    try {
      const dirStat = fs.statSync(destDir);
      if ((dirStat.mode & 0o700) !== 0o700) {
        fs.chmodSync(destDir, 0o755);
      }
    } catch {
      // Ignore chmod errors
    }
  }
  const excludeSet = new Set(excludeFileNames.map((n) => n.toLowerCase()));
  const entries = fs.readdirSync(srcDir, { withFileTypes: true });
  for (const entry of entries) {
    if (excludeSet.has(entry.name.toLowerCase())) continue;
    const srcPath = path.join(srcDir, entry.name);
    const destPath = path.join(destDir, entry.name);
    if (entry.isDirectory()) {
      copyDirectoryRecursiveSync(srcPath, destPath, excludeFileNames, options);
    } else {
      const srcStat = fs.statSync(srcPath);
      if (fs.existsSync(destPath)) {
        if (options?.onlyNewerOrChangedCode) {
          if (isNormalizedFileContentEqual(srcPath, destPath)) {
            continue;
          }
          try {
            const destStat = fs.statSync(destPath);
            if (destStat.mtimeMs > srcStat.mtimeMs + 1000) {
              continue;
            }
          } catch {
            // Proceed with copy if stat fails
          }
        }
        if (process.platform !== "win32") {
          try {
            const destStat = fs.statSync(destPath);
            if ((destStat.mode & 0o200) === 0) {
              fs.chmodSync(destPath, 0o644);
            }
          } catch {
            // Ignore chmod errors
          }
        }
      }
      fs.copyFileSync(srcPath, destPath);
      if (process.platform !== "win32") {
        try {
          const copiedStat = fs.statSync(destPath);
          const isExec = nameEndsWithExec(destPath);
          const reqBits = isExec ? 0o700 : 0o600;
          if ((copiedStat.mode & reqBits) !== reqBits) {
            fs.chmodSync(destPath, isExec ? 0o755 : 0o644);
          }
        } catch {
          // Ignore chmod errors
        }
      }
      try {
        fs.utimesSync(destPath, srcStat.atime, srcStat.mtime);
      } catch {
        // Ignore utimes errors on unsupported filesystems
      }
    }
  }
}

function removePdfFilesRecursiveSync(dirPath: string) {
  if (!fs.existsSync(dirPath)) return;
  if (process.platform !== "win32") {
    try {
      fs.chmodSync(dirPath, 0o755);
    } catch {
      // Ignore chmod errors
    }
  }
  const entries = fs.readdirSync(dirPath, { withFileTypes: true });
  for (const entry of entries) {
    const fullPath = path.join(dirPath, entry.name);
    if (entry.isDirectory()) {
      removePdfFilesRecursiveSync(fullPath);
    } else if (entry.name.toLowerCase().endsWith(".pdf")) {
      try {
        if (process.platform !== "win32") {
          try {
            fs.chmodSync(fullPath, 0o644);
          } catch {
            // Ignore chmod errors
          }
        }
        fs.unlinkSync(fullPath);
      } catch {
        // Ignore unlink errors
      }
    }
  }
}

function hasValidLocalAgentRegistry(registryPath: string): boolean {
  try {
    if (!fs.existsSync(registryPath)) return false;
    const parsed = JSON.parse(fs.readFileSync(registryPath, "utf8"));
    if (!parsed || typeof parsed !== "object") return false;

    const requiredKeys = [
      "po-sm",
      "qa-verifier",
      "spec-planner",
      "system-architect",
      "ta-bot",
      "ta-optimizer",
      "fa-bot",
      "cro",
      "pinescript",
      "educator",
      "trading-master-king",
    ];
    for (const k of requiredKeys) {
      if (typeof parsed[k] === "string" && parsed[k].trim().length > 10) {
        return true;
      }
    }

    if (parsed.agents && typeof parsed.agents === "object") {
      for (const agentObj of Object.values(parsed.agents) as Array<any>) {
        if (
          typeof agentObj?.conversationId === "string" &&
          agentObj.conversationId.trim().length > 10
        ) {
          return true;
        }
      }
    }
  } catch {
    // Ignore parse errors
  }
  return false;
}

function sanitizeFreshMarkdownContent(relPath: string, content: string): string {
  return content;
}

function copyCleanAgentsSkillsSync(
  srcDir: string,
  destDir: string,
  relPrefix = ".agents/skills"
) {
  if (!fs.existsSync(srcDir)) return;
  fs.mkdirSync(destDir, { recursive: true });
  const entries = fs.readdirSync(srcDir, { withFileTypes: true });
  for (const entry of entries) {
    const lower = entry.name.toLowerCase();
    if (lower.startsWith("monthly-") || lower.endsWith("_brain_atlas.md")) {
      continue;
    }
    const relPath = `${relPrefix}/${entry.name}`;
    const srcPath = path.join(srcDir, entry.name);
    const destPath = path.join(destDir, entry.name);
    if (entry.isDirectory()) {
      if (lower === "archive") continue;
      copyCleanAgentsSkillsSync(srcPath, destPath, relPath);
    } else {
      if (lower.endsWith(".pine")) continue;
      if (lower.endsWith(".md")) {
        const raw = fs.readFileSync(srcPath, "utf8");
        fs.writeFileSync(
          destPath,
          sanitizeFreshMarkdownContent(relPath, raw),
          "utf8"
        );
      } else {
        fs.copyFileSync(srcPath, destPath);
      }
    }
  }
}

function buildCleanAgentRegistryTemplate() {
  return {
    _comment:
      "VSFTrade Merkezi Ajan Adres Defteri (10 Uzman Ajan). Yeni bir bilgisayara taşındığında yalnızca buradaki ID değerlerini güncellemek yeterlidir.",
    projectId: "00000000-0000-0000-0000-000000000000",
    "po-sm": "",
    "qa-verifier": "",
    "spec-planner": "",
    "system-architect": "",
    "ta-bot": "",
    "ta-optimizer": "",
    "fa-bot": "",
    "cro": "",
    "pinescript": "",
    "educator": "",
    "trading-master-king": "",
    agents: {
      PO_SM: {
        role: "Product Owner, Scrum Master & Spec Planner Agent (PO/SM + BA)",
        skill: ".agents/skills/role-po-sm/SKILL.md",
        skillPath: ".agents/skills/role-po-sm/SKILL.md",
        conversationId: "",
        title: "Product Owner",
        description:
          "Ana orkestratör. Kullanıcı taleplerini analiz eder, user-stories/US-XXX.md yazar ve ilgili uzman ajanlara işaretçi (pointer) ile yönlendirir.",
      },
      QA_VERIFIER: {
        role: "QA / Verifier (Black-Box Doğrulama)",
        skill: ".agents/skills/role-spec-planner/SKILL.md",
        skillPath: ".agents/skills/role-spec-planner/SKILL.md",
        conversationId: "",
        title: "QA Verifier",
        description:
          "user-stories/US-XXX.md kabul kriterlerini kaynak kodu okumadan Kara Kutu (Black-Box) terminal komutlarıyla doğrular ve Devre Kesici uygular.",
      },
      SPEC_PLANNER: {
        role: "QA / Verifier (Black-Box Doğrulama)",
        skill: ".agents/skills/role-spec-planner/SKILL.md",
        skillPath: ".agents/skills/role-spec-planner/SKILL.md",
        conversationId: "",
        title: "QA Verifier",
        description:
          "user-stories/US-XXX.md kabul kriterlerini kaynak kodu okumadan Kara Kutu (Black-Box) terminal komutlarıyla doğrular ve Devre Kesici uygular.",
      },
      SYSTEM_ARCHITECT: {
        role: "System Architect (Main Developer)",
        skill: ".agents/skills/role-system-architect/SKILL.md",
        skillPath: ".agents/skills/role-system-architect/SKILL.md",
        conversationId: "",
        title: "System Architect",
        description:
          "Next.js, TypeScript, Prisma, PostgreSQL, API ve UI mimarisi ile kod geliştirmelerinden sorumludur.",
      },
      TA_BOT: {
        role: "Technical Analyst (TA Bot)",
        skill: ".agents/skills/role-ta-bot/SKILL.md",
        skillPath: ".agents/skills/role-ta-bot/SKILL.md",
        conversationId: "",
        title: "TA Bot",
        description:
          "%100 saf Price Action teknik analizi ve çift dilli (TR/EN) PDF rapor üretiminden sorumludur.",
      },
      TA_OPTIMIZER: {
        role: "TA & Backtest Strategy Optimizer (TA Optimizer)",
        skill: ".agents/skills/role-ta-optimizer/SKILL.md",
        skillPath: ".agents/skills/role-ta-optimizer/SKILL.md",
        conversationId: "",
        title: "TA Optimizer",
        description:
          "TA Bot ile aynı Price Action yetkinliğine sahiptir; backtest sonuçlarındaki hataları analiz eder ve TA Bot ile birlikte en optimum trade sistemini kurar.",
      },
      FA_BOT: {
        role: "Fundamental Analyst (FA Bot)",
        skill: ".agents/skills/role-fa-bot/SKILL.md",
        skillPath: ".agents/skills/role-fa-bot/SKILL.md",
        conversationId: "",
        title: "FA Bot",
        description:
          "%100 saf temel analiz, 0-100 Güven Skoru hesaplama ve çift dilli (TR/EN) PDF rapor üretiminden sorumludur.",
      },
      CRO: {
        role: "Chief Risk Officer (CRO)",
        skill: ".agents/skills/role-cro/SKILL.md",
        skillPath: ".agents/skills/role-cro/SKILL.md",
        conversationId: "",
        title: "Chief Risk Officer",
        description:
          "Portföy, açık/bekleyen işlemler, korelasyon, kasa yönetimi ve işlem psikolojisi risk denetiminden sorumludur.",
      },
      PINESCRIPT_DEV: {
        role: "TradingView Script Developer (PineScript Dev)",
        skill: ".agents/skills/role-pinescript/SKILL.md",
        skillPath: ".agents/skills/role-pinescript/SKILL.md",
        conversationId: "",
        title: "PineScript Dev",
        description:
          "TradingView PineScript v5/v6 indikatör, strateji geliştirme, backtest ve sinyal optimizasyonundan sorumludur.",
      },
      EDUCATOR: {
        role: "Trading & Price Action Educator (Educator)",
        skill: ".agents/skills/role-educator/SKILL.md",
        skillPath: ".agents/skills/role-educator/SKILL.md",
        conversationId: "",
        title: "Educator",
        description:
          "PA Class müfredatı (PaTopic / PaMaterial), adım adım eğitim görselleri/diyagramları, çift dilli (TR/EN) eğitim PDF'leri ve metodoloji rehberlerinden sorumludur.",
      },
      TRADING_MASTER_KING: {
        role: "All-in-One Chief Strategist, HTF/LTF Analyst & Portfolio Manager (Trading Master King)",
        skill: ".agents/skills/role-trading-master-king/SKILL.md",
        skillPath: ".agents/skills/role-trading-master-king/SKILL.md",
        conversationId: "",
        title: "Trading Master King",
        description:
          "Tüm VSFTrade ekosistemini (HTF/LTF Price Action, Kantitatif Backtest, Temel/On-Chain Analiz, 0-100 Güven Skoru ve Dinamik % Spot Tahsisi) tek beyinde birleştiren All-in-One Baş Stratejist ve Portföy Yöneticisi.",
      },
    },
  };
}

function readLocalAgentRegistry(): Record<string, any> {
  try {
    const regPath = path.join(process.cwd(), "data", "agent-registry.json");
    if (fs.existsSync(regPath)) {
      return JSON.parse(fs.readFileSync(regPath, "utf8"));
    }
  } catch {
    // Ignore parse error
  }
  return buildCleanAgentRegistryTemplate();
}

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const format = searchParams.get("format") || "json";
    const mode = searchParams.get("mode") === "fresh" ? "fresh" : "full";
    const isFresh = mode === "fresh";
    const agentRegistry = isFresh
      ? buildCleanAgentRegistryTemplate()
      : readLocalAgentRegistry();

    let backupPayload: {
      version: string;
      mode?: string;
      exportedAt: string;
      agentRegistry: Record<string, any>;
      data: Required<BackupDataPayload>;
    };

    if (isFresh) {
      backupPayload = {
        version: "4.0",
        mode: "fresh",
        exportedAt: new Date().toISOString(),
        agentRegistry,
        data: {
          techAnalyses: [],
          fundamentals: [],
          paTopics: [],
          tvScripts: [],
          portfolioHoldings: [],
          portfolioTransactions: [],
          faSafetyScores: [],
          backtestStrategies: [],
          backtestRuns: [],
          backtestTrades: [],
          livetestTrades: [],
          marketDataSyncs: [],
          masterKingReports: [],
          chartRequests: [],
          onChainMetrics: [],
          taAnalysisSnapshots: [],
          vsfEngineScripts: [],
          agentRegistry,
        },
      };
    } else {
      const built = await buildBackupPayload();
      backupPayload = {
        version: built.version,
        exportedAt: built.exportedAt,
        agentRegistry,
        data: {
          ...(built.data as unknown as Required<BackupDataPayload>),
          agentRegistry,
        },
      };

      // Only write live root database.json and backups/latest-backup.json on full backup
      try {
        const serialized = JSON.stringify(backupPayload, null, 2);
        writeFileAtomic(path.join(process.cwd(), "database.json"), serialized);
        const latestBackupPath = path.join(process.cwd(), "backups", "latest-backup.json");
        if (fs.existsSync(path.dirname(latestBackupPath))) {
          writeFileAtomic(latestBackupPath, serialized);
        }
      } catch {
        // Ignore local sync write error
      }
    }

    if (format !== "zip") {
      // Üye verisi database.json'a yazılmaz; yalnızca indirilen yedeğe eklenir (oturumlar hariç)
      return NextResponse.json(
        isFresh ? backupPayload : { ...backupPayload, memberData: memberAccounts().exportData() }
      );
    }

    // Create standalone project ZIP bundle (full or fresh/clean)
    const stamp = Date.now();
    const tempWorkDir = path.join(os.tmpdir(), `vsftrade_backup_${stamp}`);
    fs.mkdirSync(tempWorkDir, { recursive: true });

    const dbJsonPath = path.join(tempWorkDir, "database.json");
    fs.writeFileSync(dbJsonPath, JSON.stringify(backupPayload, null, 2), "utf8");

    const zipPath = path.join(
      os.tmpdir(),
      isFresh ? `VSFTrade_Fresh_Backup_${stamp}.zip` : `VSFTrade_Backup_${stamp}.zip`
    );
    const rootDir = process.cwd();

    const projectRootFiles = [
      "package.json",
      "package-lock.json",
      "next.config.ts",
      "tsconfig.json",
      "postcss.config.mjs",
      "eslint.config.mjs",
      "components.json",
      "setup-on-new-pc.bat",
      "start-assistant.bat",
      "start-assistant.ps1",
      "pack-for-drive.bat",
      "setup-on-mac.command",
      "start-assistant.command",
      "AGENTS.md",
      "CLAUDE.md",
      "CRO_PLAYBOOK.md",
      "AGENT_SETUP_GUIDE.md",
      "PROJECT_SPEC.md",
      "README.md",
    ];

    const tarArgs = [
      "-a",
      "-cf",
      zipPath,
      "--exclude=.env*",
      "--exclude=*.mkv",
      "--exclude=*.mp4",
      "--exclude=*.webm",
      "--exclude=*.mov",
      "--exclude=*-ls-config.json",
      "--exclude=settings.local.json",
      "--exclude=.claude/worktrees",
      // Canlı üye deposu (oturumlar dahil) girmez; yerine oturumsuz member-data/ eklenir
      "--exclude=data/members",
      "-C",
      tempWorkDir,
      "database.json",
    ];

    if (isFresh) {
      // 1. Clean public/ (only root static icons/SVGs + empty uploads skeleton)
      const stagePublic = path.join(tempWorkDir, "public");
      fs.mkdirSync(path.join(stagePublic, "uploads", "discord"), { recursive: true });
      fs.mkdirSync(path.join(stagePublic, "uploads", "pa"), { recursive: true });
      fs.mkdirSync(path.join(stagePublic, "uploads", "scripts"), { recursive: true });
      const livePublic = path.join(rootDir, "public");
      if (fs.existsSync(livePublic)) {
        for (const entry of fs.readdirSync(livePublic, { withFileTypes: true })) {
          if (entry.isFile()) {
            fs.copyFileSync(
              path.join(livePublic, entry.name),
              path.join(stagePublic, entry.name)
            );
          }
        }
        const liveFonts = path.join(livePublic, "fonts");
        if (fs.existsSync(liveFonts)) {
          copyDirectoryRecursiveSync(liveFonts, path.join(stagePublic, "fonts"));
        }
      }

      // 2. Clean Analysis/ directory skeleton (zero PDFs)
      const stageAnalysis = path.join(tempWorkDir, "Analysis");
      for (const rType of ["TA", "FA"]) {
        for (const cat of ["Crypto", "Stocks", "BIST", "Commodities"]) {
          for (const lang of ["Turkish", "English"]) {
            fs.mkdirSync(path.join(stageAnalysis, rType, cat, lang), {
              recursive: true,
            });
          }
        }
      }

      // 3. Clean data/ (empty agent-registry.json template + clean default ui-preferences.json)
      const stageData = path.join(tempWorkDir, "data");
      fs.mkdirSync(stageData, { recursive: true });
      fs.writeFileSync(
        path.join(stageData, "agent-registry.json"),
        JSON.stringify(buildCleanAgentRegistryTemplate(), null, 2),
        "utf8"
      );
      fs.writeFileSync(
        path.join(stageData, "ui-preferences.json"),
        JSON.stringify({ theme: "dark" }, null, 2) + "\n",
        "utf8"
      );

      // 4. Clean .agents/skills/ (all 10 agent SKILL.md, scripts, and methodology references; no personal .pine backups)
      const liveAgentsSkills = path.join(rootDir, ".agents", "skills");
      const stageAgentsSkills = path.join(tempWorkDir, ".agents", "skills");
      copyCleanAgentsSkillsSync(liveAgentsSkills, stageAgentsSkills);

      // 4b. Claude Code ajanları: sohbet adresleri (agent-chats/chat-roles) girmez
      const liveClaude = path.join(rootDir, ".claude");
      const stageClaude = path.join(tempWorkDir, ".claude");
      fs.mkdirSync(stageClaude, { recursive: true });
      for (const sub of ["agents", "hooks", "skills"]) {
        copyCleanAgentsSkillsSync(
          path.join(liveClaude, sub),
          path.join(stageClaude, sub),
          `.claude/${sub}`
        );
      }
      const claudeSettings = path.join(liveClaude, "settings.json");
      if (fs.existsSync(claudeSettings)) {
        fs.copyFileSync(claudeSettings, path.join(stageClaude, "settings.json"));
      }

      // 5. Clean empty user-stories/ directory
      const stageUserStories = path.join(tempWorkDir, "user-stories");
      fs.mkdirSync(stageUserStories, { recursive: true });

      tarArgs.push(
        "-C",
        tempWorkDir,
        "public",
        "Analysis",
        "data",
        ".agents",
        ".claude",
        "user-stories"
      );

      for (const dirName of ["scripts", "src", "prisma"]) {
        if (fs.existsSync(path.join(rootDir, dirName))) {
          tarArgs.push("-C", rootDir, dirName);
        }
      }

      for (const fileName of projectRootFiles) {
        const liveFilePath = path.join(rootDir, fileName);
        if (!fs.existsSync(liveFilePath)) continue;
        if (fileName.toLowerCase().endsWith(".md")) {
          const raw = fs.readFileSync(liveFilePath, "utf8");
          const stageFilePath = path.join(tempWorkDir, fileName);
          fs.writeFileSync(
            stageFilePath,
            sanitizeFreshMarkdownContent(fileName, raw),
            "utf8"
          );
          tarArgs.push("-C", tempWorkDir, fileName);
        } else {
          tarArgs.push("-C", rootDir, fileName);
        }
      }
    } else {
      // Ensure data/ui-preferences.json exists so full ZIP always includes UI theme preferences
      const uiPrefsPath = path.join(rootDir, "data", "ui-preferences.json");
      if (!fs.existsSync(uiPrefsPath)) {
        try {
          fs.mkdirSync(path.dirname(uiPrefsPath), { recursive: true });
          fs.writeFileSync(
            uiPrefsPath,
            JSON.stringify({ theme: "dark" }, null, 2) + "\n",
            "utf8"
          );
        } catch {
          // Ignore non-fatal ensure error
        }
      }

      memberAccounts().exportToDirectory(path.join(tempWorkDir, "member-data"));
      tarArgs.push("-C", tempWorkDir, "member-data");

      const projectDirs = [
        "public",
        "Analysis",
        "data",
        ".agents",
        ".claude",
        "scripts",
        "src",
        "prisma",
        "user-stories",
        "landing",
        "cloudflare",
        ["personal", "requests"].join("_"),
        ["personal", "request"].join("_"),
      ];
      for (const dirName of projectDirs) {
        if (fs.existsSync(path.join(rootDir, dirName))) {
          tarArgs.push("-C", rootDir, dirName);
        }
      }

      // US-196: yayın dosyaları yalnızca tam yedeğe girer (projectRootFiles Fresh'te de kullanılır)
      for (const fileName of [...projectRootFiles, "start-site.command", "tsconfig.prod.json"]) {
        if (fs.existsSync(path.join(rootDir, fileName))) {
          tarArgs.push("-C", rootDir, fileName);
        }
      }
    }

    const tarCmd = process.platform === "win32" ? "tar.exe" : "tar";
    execFileSync(tarCmd, tarArgs);

    // Clean up temporary staging folder immediately
    fs.rmSync(tempWorkDir, { recursive: true, force: true });

    const stat = fs.statSync(zipPath);
    const readStream = fs.createReadStream(zipPath);
    readStream.on("close", () => {
      fs.unlink(zipPath, () => {});
    });

    const webStream = Readable.toWeb(readStream) as ReadableStream;
    const downloadFileName = isFresh
      ? "VSFTrade_Fresh_Backup.zip"
      : "VSFTrade_Backup.zip";

    return new NextResponse(webStream, {
      status: 200,
      headers: {
        "Content-Type": "application/zip",
        "Content-Length": String(stat.size),
        "Content-Disposition": `attachment; filename="${downloadFileName}"`,
      },
    });
  } catch (error) {
    console.error("GET /api/backup error:", error);
    return NextResponse.json(
      { error: "Failed to export backup data" },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  const rejected = rejectUntrustedRequest(request, [
    "application/octet-stream",
    "application/json",
  ]);
  if (rejected) return rejected;

  let safetyCopyPath: string | undefined;
  // US-179: URL'de değil başlıkta gelir (sunucu logları URL yazar)
  const recoveryKey = request.headers.get("x-vsf-recovery-key") || undefined;
  try {
    const { searchParams } = new URL(request.url);
    const uploadId = searchParams.get("uploadId");

    // Chunked ZIP or JSON restore upload
    if (uploadId) {
      const chunkIndex = Number(searchParams.get("chunkIndex") || "0");
      const totalChunks = Number(searchParams.get("totalChunks") || "1");
      const fileName = (searchParams.get("fileName") || "backup.zip").toLowerCase();
      const safeId = uploadId.replace(/[^a-zA-Z0-9_-]/g, "");
      const ext = fileName.endsWith(".json") ? ".json" : ".zip";
      const tempFilePath = path.join(os.tmpdir(), `vsftrade_restore_${safeId}${ext}`);

      const arrayBuffer = await request.arrayBuffer();
      const buffer = Buffer.from(arrayBuffer);

      if (chunkIndex === 0) {
        fs.writeFileSync(tempFilePath, buffer);
      } else {
        fs.appendFileSync(tempFilePath, buffer);
      }

      if (chunkIndex < totalChunks - 1) {
        return NextResponse.json({
          status: "chunk_ok",
          chunkIndex,
        });
      }

      // Final chunk received -> Execute full restore!
      try {
        if (ext === ".json") {
          const jsonText = fs.readFileSync(tempFilePath, "utf8");
          const parsed = parseBackupJson(jsonText);
          const restored = await restoreDatabaseFromObject(parsed, undefined, recoveryKey);
          fs.unlinkSync(tempFilePath);
          return NextResponse.json({
            success: true,
            restoredCounts: restored.restoredCounts,
            safetyCopy: restored.safetyCopy,
          });
        }

        // Extract ZIP archive into temp extract dir
        const extractDir = path.join(os.tmpdir(), `vsftrade_extract_${safeId}`);
        ensureWritableRecursiveSync(extractDir);
        fs.rmSync(extractDir, { recursive: true, force: true });
        fs.mkdirSync(extractDir, { recursive: true });

        try {
          assertCompleteZip(tempFilePath);
          const tarCmd = process.platform === "win32" ? "tar.exe" : "tar";
          try {
            execFileSync(tarCmd, ["-xf", tempFilePath, "-C", extractDir]);
          } catch {
            throw new RestoreError(
              400,
              "Arşiv açılamadı (bozuk ZIP). Hiçbir şey değiştirilmedi.",
              "The archive could not be extracted (corrupt ZIP). Nothing was changed."
            );
          }
          ensureWritableRecursiveSync(extractDir);

          const personalReqDirName = ["personal", "requests"].join("_");
          const personalReqSingularName = ["personal", "request"].join("_");

          // Ensure existing project directories have owner write permission (fixes macOS 0555 read-only directories from Windows ZIPs)
          for (const targetDirName of [
            "public",
            "Analysis",
            "data",
            ".agents",
            "scripts",
            "user-stories",
            personalReqDirName,
            "prisma",
            "src",
            "landing",
            "cloudflare",
          ]) {
            ensureWritableRecursiveSync(path.join(process.cwd(), targetDirName));
          }

          // 0. database.json okunup doğrulanır ve geri yüklenir; bu adım
          // başarılı olmadan projedeki hiçbir dosyaya dokunulmaz
          const extractedDbJson = path.join(extractDir, "database.json");
          if (!fs.existsSync(extractedDbJson)) {
            throw new RestoreError(
              400,
              "Arşivde database.json yok. Hiçbir şey değiştirilmedi.",
              "database.json not found in the archive. Nothing was changed."
            );
          }
          const dbPayload = parseBackupJson(
            fs.readFileSync(extractedDbJson, "utf8")
          );
          const memberDir = path.join(extractDir, "member-data");
          const memberJson = path.join(memberDir, "members.json");
          const { restoredCounts, safetyCopy } = await restoreDatabaseFromObject(
            dbPayload,
            fs.existsSync(memberJson)
              ? { data: parseBackupJson(fs.readFileSync(memberJson, "utf8")), dir: memberDir }
              : undefined,
            recoveryKey
          );
          safetyCopyPath = safetyCopy;

          // 1. Copy extracted public/ (including static icons + public/uploads/, preserving existing local .mkv/.mp4 videos)
          const extractedPublic = path.join(extractDir, "public");
          const extractedLegacyUploads = path.join(extractDir, "uploads");
          const targetPublic = path.join(process.cwd(), "public");
          const targetUploads = path.join(targetPublic, "uploads");
          if (fs.existsSync(extractedPublic)) {
            copyDirectoryRecursiveSync(extractedPublic, targetPublic);
          } else if (fs.existsSync(extractedLegacyUploads)) {
            copyDirectoryRecursiveSync(extractedLegacyUploads, targetUploads);
          }

          // 1b. Clean deleted PDFs from target Analysis/ and copy extracted Analysis/ preserving mtime
          const extractedAnalysis = path.join(extractDir, "Analysis");
          const targetAnalysis = path.join(process.cwd(), "Analysis");
          if (fs.existsSync(extractedAnalysis)) {
            // Silinen PDF'lerin kopyası güvenlik klasöründe durur
            try {
              removePdfFilesRecursiveSync(targetAnalysis);
              copyDirectoryRecursiveSync(extractedAnalysis, targetAnalysis);
            } catch (error) {
              copyDirectoryRecursiveSync(
                path.join(process.cwd(), safetyCopy, "Analysis"),
                targetAnalysis
              );
              throw error;
            }
          }

          // 1c. Copy extracted data/ to data/
          // Preserve the running machine's live *-ls-config.json AND non-empty agent-registry.json
          const extractedData = path.join(extractDir, "data");
          const targetData = path.join(process.cwd(), "data");
          if (fs.existsSync(extractedData)) {
            const dataExcludes = fs
              .readdirSync(extractedData)
              .filter((name) => name.endsWith("-ls-config.json"));
            // Üye deposu dosya kopyasıyla ezilmez; yalnızca member-data/ üzerinden yüklenir
            dataExcludes.push("members");
            const localRegistryPath = path.join(targetData, "agent-registry.json");
            if (hasValidLocalAgentRegistry(localRegistryPath)) {
              dataExcludes.push("agent-registry.json");
            }
            copyDirectoryRecursiveSync(extractedData, targetData, dataExcludes);
          }

          // 1d. Copy extracted .agents/ (skills, references, scripts) and scripts/
          const extractedAgents = path.join(extractDir, ".agents");
          const targetAgents = path.join(process.cwd(), ".agents");
          if (fs.existsSync(extractedAgents)) {
            copyDirectoryRecursiveSync(extractedAgents, targetAgents, [], {
              onlyNewerOrChangedCode: true,
            });
          }

          const extractedScripts = path.join(extractDir, "scripts");
          const targetScripts = path.join(process.cwd(), "scripts");
          if (fs.existsSync(extractedScripts)) {
            copyDirectoryRecursiveSync(extractedScripts, targetScripts, [], {
              onlyNewerOrChangedCode: true,
            });
          }

          const extractedUserStories = path.join(extractDir, "user-stories");
          const targetUserStories = path.join(process.cwd(), "user-stories");
          if (fs.existsSync(extractedUserStories)) {
            copyDirectoryRecursiveSync(extractedUserStories, targetUserStories, [], {
              onlyNewerOrChangedCode: true,
            });
          }

          // US-196: tanıtım sitesi ve bakım sayfası; eski yedekte yoksa atlanır
          for (const siteDirName of ["landing", "cloudflare"]) {
            copyDirectoryRecursiveSync(
              path.join(extractDir, siteDirName),
              path.join(process.cwd(), siteDirName),
              [],
              { onlyNewerOrChangedCode: true }
            );
          }

          // 1d-2. Copy extracted personal archives directory if present
          const targetPersonalRequests = path.join(process.cwd(), personalReqDirName);
          const extractedPersonalRequests = path.join(extractDir, personalReqDirName);
          if (fs.existsSync(extractedPersonalRequests)) {
            copyDirectoryRecursiveSync(extractedPersonalRequests, targetPersonalRequests);
          }
          const extractedSingularPersonalRequest = path.join(extractDir, personalReqSingularName);
          if (fs.existsSync(extractedSingularPersonalRequest)) {
            copyDirectoryRecursiveSync(extractedSingularPersonalRequest, targetPersonalRequests);
          }

          // 1d-3. .claude/: bu makinenin sohbet adresleri ve yerel ayarı korunur
          const extractedClaude = path.join(extractDir, ".claude");
          const targetClaude = path.join(process.cwd(), ".claude");
          if (fs.existsSync(extractedClaude)) {
            const keepLocal = ["agent-chats.json", "chat-roles.json"].filter(
              (name) => fs.existsSync(path.join(targetClaude, name))
            );
            copyDirectoryRecursiveSync(
              extractedClaude,
              targetClaude,
              [...keepLocal, "settings.local.json", "worktrees"],
              { onlyNewerOrChangedCode: true }
            );
          }

          // 1e. Copy extracted prisma/ (and push schema changes if schema.prisma was updated)
          const extractedPrisma = path.join(extractDir, "prisma");
          const targetPrisma = path.join(process.cwd(), "prisma");
          if (fs.existsSync(extractedPrisma)) {
            const targetSchemaPath = path.join(targetPrisma, "schema.prisma");
            const extractedSchemaPath = path.join(extractedPrisma, "schema.prisma");
            const prevSchema = fs.existsSync(targetSchemaPath)
              ? fs.readFileSync(targetSchemaPath, "utf8").replace(/\r\n/g, "\n")
              : "";
            const nextSchema = fs.existsSync(extractedSchemaPath)
              ? fs.readFileSync(extractedSchemaPath, "utf8").replace(/\r\n/g, "\n")
              : "";
            copyDirectoryRecursiveSync(extractedPrisma, targetPrisma, [], {
              onlyNewerOrChangedCode: true,
            });
            if (nextSchema && nextSchema !== prevSchema) {
              try {
                const npxCmd = process.platform === "win32" ? "npx.cmd" : "npx";
                execFileSync(npxCmd, ["prisma", "db", "push", "--skip-generate"], {
                  cwd: process.cwd(),
                  timeout: 25000,
                });
              } catch {
                // Ignore schema push error during live restore
              }
            }
          }

          // 3a. Copy extracted src/ (only files that are missing locally or newer+changed in backup)
          // Defer copying src/app/api/backup/route.ts itself until the very end after temp cleanup
          const extractedSrc = path.join(extractDir, "src");
          const targetSrc = path.join(process.cwd(), "src");
          const extractedSelfRoute = path.join(
            extractedSrc,
            "app",
            "api",
            "backup",
            "route.ts"
          );
          const targetSelfRoute = path.join(
            targetSrc,
            "app",
            "api",
            "backup",
            "route.ts"
          );
          let deferredSelfRouteBuf: Buffer | null = null;
          let deferredSelfRouteMtime: { atime: Date; mtime: Date } | null = null;

          if (fs.existsSync(extractedSelfRoute)) {
            try {
              const srcStat = fs.statSync(extractedSelfRoute);
              let shouldCopySelf = !fs.existsSync(targetSelfRoute);
              if (
                !shouldCopySelf &&
                !isNormalizedFileContentEqual(extractedSelfRoute, targetSelfRoute)
              ) {
                const destStat = fs.statSync(targetSelfRoute);
                if (srcStat.mtimeMs >= destStat.mtimeMs - 1000) {
                  shouldCopySelf = true;
                }
              }
              if (shouldCopySelf) {
                deferredSelfRouteBuf = fs.readFileSync(extractedSelfRoute);
                deferredSelfRouteMtime = {
                  atime: srcStat.atime,
                  mtime: srcStat.mtime,
                };
              }
              // Remove from extractedSrc before recursive copy so it isn't overwritten mid-execution
              fs.unlinkSync(extractedSelfRoute);
            } catch {
              // Ignore self-route defer error
            }
          }

          if (fs.existsSync(extractedSrc)) {
            copyDirectoryRecursiveSync(extractedSrc, targetSrc, [], {
              onlyNewerOrChangedCode: true,
            });
          }

          // 3b. Copy extracted root project & rule files (skip live Next.js watcher config files if they already exist to prevent mid-request server restart)
          const liveWatcherConfigs = new Set([
            "next.config.ts",
            "tsconfig.json",
            "postcss.config.mjs",
            "eslint.config.mjs",
            "components.json",
          ]);
          for (const rootFile of SYNCABLE_ROOT_FILES) {
            const extractedRootFile = path.join(extractDir, rootFile);
            const targetRootFile = path.join(process.cwd(), rootFile);
            if (!fs.existsSync(extractedRootFile)) continue;
            if (fs.existsSync(targetRootFile)) {
              if (liveWatcherConfigs.has(rootFile)) continue;
              if (isNormalizedFileContentEqual(extractedRootFile, targetRootFile)) {
                continue;
              }
              try {
                const srcStat = fs.statSync(extractedRootFile);
                const destStat = fs.statSync(targetRootFile);
                if (destStat.mtimeMs > srcStat.mtimeMs + 1000) {
                  continue;
                }
                if (process.platform !== "win32" && (destStat.mode & 0o200) === 0) {
                  fs.chmodSync(targetRootFile, 0o644);
                }
              } catch {
                // Ignore stat/chmod errors
              }
            }
            fs.copyFileSync(extractedRootFile, targetRootFile);
            if (process.platform !== "win32") {
              try {
                const copiedStat = fs.statSync(targetRootFile);
                const isExec = nameEndsWithExec(rootFile);
                const reqBits = isExec ? 0o700 : 0o600;
                if ((copiedStat.mode & reqBits) !== reqBits) {
                  fs.chmodSync(targetRootFile, isExec ? 0o755 : 0o644);
                }
              } catch {
                // Ignore chmod errors
              }
            }
          }

          // 3c. On macOS only, re-apply VSF // custom icon (public/icon.png) to Desktop shortcut and .command launchers
          // Strictly guarded by process.platform === "darwin" so Windows restores are 100% untouched.
          if (process.platform === "darwin") {
            try {
              const macIconScript = path.join(process.cwd(), "scripts", "set-mac-icon.js");
              if (fs.existsSync(macIconScript)) {
                execFileSync(process.execPath, [macIconScript], {
                  cwd: process.cwd(),
                  stdio: "ignore",
                  timeout: 10000,
                });
              }
            } catch {
              // Ignore non-fatal macOS icon refresh error
            }
          }

          // Cleanup temp files BEFORE writing deferred self route
          ensureWritableRecursiveSync(extractDir);
          fs.rmSync(extractDir, { recursive: true, force: true });
          fs.unlinkSync(tempFilePath);

          if (deferredSelfRouteBuf) {
            try {
              fs.mkdirSync(path.dirname(targetSelfRoute), { recursive: true });
              fs.writeFileSync(targetSelfRoute, deferredSelfRouteBuf);
              if (deferredSelfRouteMtime) {
                fs.utimesSync(
                  targetSelfRoute,
                  deferredSelfRouteMtime.atime,
                  deferredSelfRouteMtime.mtime
                );
              }
            } catch {
              // Ignore deferred self-route write error
            }
          }

          return NextResponse.json({ success: true, restoredCounts, safetyCopy });
        } catch (innerErr) {
          ensureWritableRecursiveSync(extractDir);
          fs.rmSync(extractDir, { recursive: true, force: true });
          throw innerErr;
        }
      } catch (err) {
        fs.unlink(tempFilePath, () => {});
        throw err;
      }
    }

    // Legacy direct JSON body restore
    const body = parseBackupJson(await request.text());
    const restored = await restoreDatabaseFromObject(body, undefined, recoveryKey);

    return NextResponse.json({
      success: true,
      restoredCounts: restored.restoredCounts,
      safetyCopy: restored.safetyCopy,
    });
  } catch (error) {
    console.error("POST restore error:", error);
    const known = error instanceof RestoreError ? error : null;
    const reason = shortErrorReason(error);
    return NextResponse.json(
      {
        success: false,
        error: known?.tr ?? `Geri yükleme başarısız: ${reason}`,
        errorEn: known?.en ?? `Restore failed: ${reason}`,
        safetyCopy: safetyCopyPath,
      },
      { status: known?.status ?? 500 }
    );
  }
}
