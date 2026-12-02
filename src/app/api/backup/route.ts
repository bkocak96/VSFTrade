import { NextRequest, NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { getAllFaSafetyScoresFromDb } from "@/lib/fa-score-history";
import {
  setDatabaseJsonSyncPaused,
  syncDatabaseJsonNow,
} from "@/lib/auto-backup-sync";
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
  agentRegistry?: Record<string, any>;
}

const AGENT_RULE_FILES = ["AGENTS.md", "CRO_PLAYBOOK.md", "AGENT_SETUP_GUIDE.md"];

const SYNCABLE_ROOT_FILES = [
  "AGENTS.md",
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

async function restoreDatabaseFromObject(rawPayload: unknown) {
  const body = rawPayload as Record<string, unknown>;
  const data = ((body?.data as BackupDataPayload) ?? (body as BackupDataPayload)) || {};

  if (
    !data ||
    (!Array.isArray(data.techAnalyses) &&
      !Array.isArray(data.fundamentals) &&
      !Array.isArray(data.paTopics) &&
      !Array.isArray(data.tvScripts) &&
      !Array.isArray(data.portfolioHoldings) &&
      !Array.isArray(data.portfolioTransactions) &&
      !Array.isArray(data.faSafetyScores) &&
      !Array.isArray(data.backtestStrategies) &&
      !Array.isArray(data.backtestRuns) &&
      !Array.isArray(data.backtestTrades) &&
      !Array.isArray(data.livetestTrades) &&
      !Array.isArray(data.marketDataSyncs) &&
      !Array.isArray(data.masterKingReports))
  ) {
    throw new Error("Invalid backup file format");
  }

  setDatabaseJsonSyncPaused(true);
  try {
    const ops: Prisma.PrismaPromise<unknown>[] = [
      prisma.paMaterial.deleteMany(),
      prisma.paTopic.deleteMany(),
      prisma.tradingViewScript.deleteMany(),
      prisma.techAnalysis.deleteMany(),
      prisma.fundamental.deleteMany(),
    ];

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
          { id: string; ticker: string; category: string; reportDate: string; score: number }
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
          });
        }
        for (const entry of dedupedScores.values()) {
          ops.push(
            prisma.$executeRaw`
              INSERT INTO "FaSafetyScoreHistory" ("id", "ticker", "category", "reportDate", "score", "createdAt", "updatedAt")
              VALUES (${entry.id}, ${entry.ticker}, ${entry.category}, ${entry.reportDate}, ${entry.score}, NOW(), NOW())
              ON CONFLICT ("ticker", "reportDate")
              DO UPDATE SET
                "score" = EXCLUDED."score",
                "category" = EXCLUDED."category",
                "updatedAt" = NOW()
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
      ops.push(prisma.livetestTrade.deleteMany());
      ops.push(prisma.backtestTrade.deleteMany());
      ops.push(prisma.backtestRun.deleteMany());
      ops.push(prisma.backtestStrategy.deleteMany());
      ops.push(prisma.marketDataSync.deleteMany());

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
                s.mltfTimeframe !== undefined && s.mltfTimeframe !== null
                  ? String(s.mltfTimeframe)
                  : "15m",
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
              htfBiasTf: r.htfBiasTf ? String(r.htfBiasTf) : "4h",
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
              mltfTimeframe: t.mltfTimeframe ? String(t.mltfTimeframe) : "15m",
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

    // Execute all deletes and inserts atomically in a single PostgreSQL transaction
    await prisma.$transaction(ops);
  } finally {
    setDatabaseJsonSyncPaused(false);
  }

  // Write the restored database state to root database.json and backups/latest-backup.json
  await syncDatabaseJsonNow();

  return {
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
  };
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
  const norm = relPath.replace(/\\/g, "/");
  let out = content;

  if (norm.endsWith("CRO_PLAYBOOK.md")) {
    out = out
      .replace(
        /\(örn\.\s*`EURC`\s*ağırlığı kaynaklı\s*`EUR\/USD`\s*parite riski\)/g,
        "(örn. stabilcoin / döviz dağılımı kaynaklı kur riski)"
      )
      .replace(/`EURC`,\s*`USDC`,\s*`USDT`/g, "`USDC`, `USDT`")
      .replace(/\(Altın\/Gümüş ETC\/ETF:\s*`PPFB`,\s*`PPFD`\s*vb\.\)/g, "(Altın/Gümüş: `GOLD`, `SILVER` vb.)")
      .replace(
        /\(örn\.\s*`ARB`\s*—\s*Güven Skoru\s*`76\/100`,\s*Portföy Ağırlığı\s*`~%16\+`\)/g,
        "(örn. `<TICKER>` — Güven Skoru `76/100`, Portföy Ağırlığı `>%10`)"
      )
      .replace(
        /\*\*BIST \(Portföyün ~%7-8'i\):\*\*/g,
        "**BIST (Borsa İstanbul Hisseleri):**"
      )
      .replace(
        /\(`PPFB`\s*Fiziki Altın Güven Skoru:\s*`96\/100`,\s*`PPFD`\s*Fiziki Gümüş Güven Skoru:\s*`91\/100`\)/g,
        "(`GOLD` Fiziki Altın ve `SILVER` Fiziki Gümüş Güven Skorları baz alınır)"
      )
      .replace(
        /\(`ARB`,\s*`ETH`,\s*`ZRO`,\s*`SUI`,\s*`EURC`,\s*`LIT`,\s*`MON`,\s*`STRK`,\s*`BTC`,\s*`CEG`,\s*`ANET`,\s*`PPFD`,\s*`PPFB`,\s*`BUCIM`,\s*`ISCTR`,\s*`FROTO`\s*vb\.\)/g,
        "(`BTC`, `ETH`, `<TICKER>` vb.)"
      )
      .replace(
        /\(`ARB`\s*—\s*Güven:\s*`76\/100`,\s*`ETH`\s*—\s*Güven:\s*`91\/100`,\s*`ZRO`\s*—\s*Güven:\s*`78\/100`,\s*`SUI`\s*—\s*Güven:\s*`81\/100`\)/g,
        "(`<TICKER>` — Güven: `XX/100`)"
      )
      .replace(/nakit\s*\(`EURC`\s*\/\s*`USDC`\)/g, "nakit (`USDC` / `USDT`)")
      .replace(
        /Gerçek portföyde yüksek ağırlıkla taşındığı halde\s*\(`ARB`,\s*`SUI`,\s*`EIGEN`,\s*`TAO`,\s*`ENA`,\s*`WLD`\s*vb\.\)\s*`Active`\s*teknik analizi bulunmayan varlıklar ile\s*`TechAnalysis`'te\s*`Active`\s*göründüğü halde\s*`PortfolioHolding`'de yer almayan\s*\(`HKTM`,\s*`RXRX`,\s*`AVAX`\)\s*veya\s*`LIT`\s*gibi notunda\s*\*"tamamen sattım"\*\s*yazdığı halde hem\s*`Active`\s*kalan hem de portföyde bakiyesi görünen kayıtların tespiti\./g,
        "Gerçek portföyde taşındığı halde `Active` teknik analizi bulunmayan varlıklar ile `TechAnalysis`'te `Active` göründüğü halde `PortfolioHolding`'de yer almayan veya notunda *\"tamamen sattım\"* yazdığı halde açık kalan kayıtların tespiti."
      )
      .replace(
        /\(örn\.\s*30 farklı kripto paritesine dağılma \/ over-diversification,\s*`<65`\s*spekülatif altcoin kuyruğu,\s*`ARB`\s*gibi\s*`76\/100`\s*orta güvenli varlıkta aşırı yüksek tekil ağırlık,\s*BTC ağırlığının\s*`%0`\s*olması,\s*gece takibi\/koşullu stop eksikliği\)/g,
        "(örn. aşırı çeşitlendirme / over-diversification, `<65` spekülatif varlık ağırlığı, orta güvenli varlıkta `>%10` tekil yoğunlaşma, lokomotif varlık ağırlığının düşüklüğü, koşullu stop eksikliği)"
      )
      .replace(/`CASH`\s*\(`EURC`\/`USDC`\)/g, "`CASH` (`USDC`/`USDT`)")
      .replace(
        /\(örn\.\s*`\*\*ARB\*\*\s*\(Güven:\s*76\/100\)`,\s*`\*\*ETH\*\*\s*\(Güven:\s*91\/100\)`,\s*`\*\*PPFB\*\*\s*\(Güven:\s*96\/100\)`\)/g,
        "(örn. `**<TICKER>** (Güven: XX/100)`)"
      )
      .replace(
        /- \*\*Kural Ek-5[^\r\n]*/g,
        "- **Kural Ek-5 (İki Kovalı Nakit Tahsisi & Düzenli Tasarruf Akışı Disiplini):** Mevcut stratejik nakit rezervi (Kova A: HTF pusu emirleri + Nükleer Rezerv) ve düzenli aylık tasarruf akışı (Kova B) birbirinden ayrı yönetilir. Kademe-2 (`65–84`) ve Kademe-3 (`<65`) varlıklara yeni nakit girişi yapılmaz; taze nakit yalnızca Kademe-1 Omurga varlıklara (`85–100`) ve Stratejik Nakit Zırhına yönlendirilerek doğal seyreltme (`natural dilution`) sağlanır. Kademe-2 varlıklarda `2x` görüldüğünde ana para çekme (`Free Ride`) zorunludur."
      )
      .replace(/\bPPFB\b/g, "GOLD")
      .replace(/\bPPFD\b/g, "SILVER");
  }

  if (norm.endsWith("role-trading-master-king/SKILL.md")) {
    out = out
      .replace(
        /ve references\/[^\r\n]*dosyasını okur\./g,
        "ve varsa yerel strateji hafıza referanslarını okur."
      )
      .replace(
        /1\.\s*Sohbet geçmişin sıfırlanmışsa[^\r\n]*/g,
        "1. Sohbet geçmişin sıfırlanmışsa ilk iş olarak varsa yerel strateji hafıza referanslarını oku."
      )
      .replace(
        /2\.\s*Aylık servet\/nakit tahsisi[^\r\n]*/g,
        "2. Aylık servet/nakit tahsisi (Kova A / Kova B pusu planı) sorularında varsa yerel sermaye tahsis planı referanslarını oku."
      );
  }

  if (norm.endsWith("tradersf_master_playbook.md")) {
    out = out.replace(
      /> Bu doküman;.*tamamı incelenerek oluşturulmuştur\./g,
      "> Bu doküman; kurumsal Price Action eğitim modülleri, çoklu zaman dilimi (HTF/LTF) piyasa yapısı kuralları, On-Chain döngü metrikleri ve özel TradingView Pine Script stratejilerinin senteziyle oluşturulmuş ana metodoloji rehberidir."
    );
  }

  if (norm.endsWith("role-fa-bot/SKILL.md")) {
    out = out
      .replace(/\|\s*`PPFB`\s*\|\s*→\s*`GOLD`\s*\|[^\r\n]*\r?\n/g, "| `XAU` | → `GOLD` | Fiziki Altın (COMEX `GC=F`) |\n")
      .replace(/\|\s*`PPFD`\s*\|\s*→\s*`SILVER`\s*\|[^\r\n]*\r?\n/g, "| `XAG` | → `SILVER` | Fiziki Gümüş (COMEX `SI=F`) |\n");
  }

  if (norm.endsWith("role-cro/SKILL.md")) {
    out = out
      .replace(/`PPFB`\s*→\s*`GOLD`,\s*`PPFD`\s*→\s*`SILVER`/g, "`XAU` → `GOLD`, `XAG` → `SILVER`")
      .replace(/\*\*ARB\*\*\s*\(Güven:\s*XX\/100,\s*%Y\)/g, "**`<TICKER>`** (Güven: XX/100, %Y)");
  }

  out = out.replace(/`personal_re\w+\/`/g, "`exports/`");

  return out;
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
    projectId: "268cba48-7da2-486f-b32b-6da35e067638",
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
          agentRegistry,
        },
      };
    } else {
      const [
        techAnalyses,
        fundamentals,
        paTopics,
        tvScripts,
        portfolioHoldings,
        portfolioTransactions,
        faSafetyScores,
        backtestStrategies,
        backtestRuns,
        backtestTrades,
        livetestTrades,
        marketDataSyncs,
        masterKingReports,
      ] = await Promise.all([
        prisma.techAnalysis.findMany({ orderBy: { date: "desc" } }),
        prisma.fundamental.findMany({ orderBy: { date: "desc" } }),
        prisma.paTopic.findMany({
          include: { materials: { orderBy: { createdAt: "asc" } } },
          orderBy: [{ order: "asc" }, { title: "asc" }],
        }),
        prisma.tradingViewScript.findMany({ orderBy: { createdAt: "asc" } }),
        prisma.portfolioHolding.findMany({ orderBy: { addedDate: "asc" } }),
        prisma.portfolioTransaction.findMany({
          orderBy: [{ date: "asc" }, { createdAt: "asc" }],
        }),
        getAllFaSafetyScoresFromDb(),
        prisma.backtestStrategy.findMany({ orderBy: { createdAt: "asc" } }),
        prisma.backtestRun.findMany({ orderBy: { createdAt: "asc" } }),
        prisma.backtestTrade.findMany({
          orderBy: [{ createdAt: "asc" }, { tradeIndex: "asc" }],
        }),
        prisma.livetestTrade.findMany({
          orderBy: [{ signalTime: "asc" }, { tradeIndex: "asc" }],
        }),
        prisma.marketDataSync.findMany({ orderBy: { createdAt: "asc" } }),
        prisma.masterKingReport.findMany({ orderBy: { createdAt: "desc" } }),
      ]);

      backupPayload = {
        version: "4.0",
        exportedAt: new Date().toISOString(),
        agentRegistry,
        data: {
          techAnalyses: techAnalyses.map((r) => ({
            ...r,
            date: r.date.toISOString(),
          })),
          fundamentals: fundamentals.map((r) => ({
            ...r,
            date: r.date.toISOString(),
          })),
          paTopics: paTopics.map((t) => ({
            ...t,
            materials: t.materials.map((m) => ({
              ...m,
              createdAt: m.createdAt.toISOString(),
            })),
          })),
          tvScripts: tvScripts.map((s) => ({
            ...s,
            createdAt: s.createdAt.toISOString(),
          })),
          portfolioHoldings: portfolioHoldings.map((p) => ({
            ...p,
            addedDate: p.addedDate.toISOString(),
          })),
          portfolioTransactions: portfolioTransactions.map((tx) => ({
            ...tx,
            date: tx.date.toISOString(),
            createdAt: tx.createdAt.toISOString(),
          })),
          faSafetyScores,
          backtestStrategies,
          backtestRuns,
          backtestTrades,
          livetestTrades,
          marketDataSyncs,
          masterKingReports: masterKingReports.map((r) => ({
            ...r,
            createdAt: r.createdAt.toISOString(),
            updatedAt: r.updatedAt.toISOString(),
          })),
          agentRegistry,
        },
      };

      // Only write live root database.json and backups/latest-backup.json on full backup
      try {
        const rootDbPath = path.join(process.cwd(), "database.json");
        fs.writeFileSync(rootDbPath, JSON.stringify(backupPayload, null, 2), "utf8");
        const latestBackupPath = path.join(process.cwd(), "backups", "latest-backup.json");
        if (fs.existsSync(path.dirname(latestBackupPath))) {
          fs.writeFileSync(latestBackupPath, JSON.stringify(backupPayload, null, 2), "utf8");
        }
      } catch {
        // Ignore local sync write error
      }
    }

    if (format !== "zip") {
      return NextResponse.json(backupPayload);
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
      "--exclude=antigravity-ls-config.json",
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

      const projectDirs = [
        "public",
        "Analysis",
        "data",
        ".agents",
        "scripts",
        "src",
        "prisma",
        "user-stories",
        ["personal", "requests"].join("_"),
        ["personal", "request"].join("_"),
      ];
      for (const dirName of projectDirs) {
        if (fs.existsSync(path.join(rootDir, dirName))) {
          tarArgs.push("-C", rootDir, dirName);
        }
      }

      for (const fileName of projectRootFiles) {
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
          const parsed = JSON.parse(jsonText);
          const restoredCounts = await restoreDatabaseFromObject(parsed);
          fs.unlinkSync(tempFilePath);
          return NextResponse.json({ success: true, restoredCounts });
        }

        // Extract ZIP archive into temp extract dir
        const extractDir = path.join(os.tmpdir(), `vsftrade_extract_${safeId}`);
        ensureWritableRecursiveSync(extractDir);
        fs.rmSync(extractDir, { recursive: true, force: true });
        fs.mkdirSync(extractDir, { recursive: true });

        try {
          const tarCmd = process.platform === "win32" ? "tar.exe" : "tar";
          execFileSync(tarCmd, ["-xf", tempFilePath, "-C", extractDir]);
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
          ]) {
            ensureWritableRecursiveSync(path.join(process.cwd(), targetDirName));
          }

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
            removePdfFilesRecursiveSync(targetAnalysis);
            copyDirectoryRecursiveSync(extractedAnalysis, targetAnalysis);
          }

          // 1c. Copy extracted data/ to data/
          // Preserve the running machine's live antigravity-ls-config.json AND non-empty agent-registry.json
          const extractedData = path.join(extractDir, "data");
          const targetData = path.join(process.cwd(), "data");
          if (fs.existsSync(extractedData)) {
            const dataExcludes = ["antigravity-ls-config.json"];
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

          // 2. Restore database.json (and sync root database.json + backups/latest-backup.json) before code sync
          const extractedDbJson = path.join(extractDir, "database.json");
          if (!fs.existsSync(extractedDbJson)) {
            throw new Error("database.json not found inside backup archive");
          }
          const dbPayload = JSON.parse(fs.readFileSync(extractedDbJson, "utf8"));
          const restoredCounts = await restoreDatabaseFromObject(dbPayload);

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

          return NextResponse.json({ success: true, restoredCounts });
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
    const body = await request.json();
    const restoredCounts = await restoreDatabaseFromObject(body);

    return NextResponse.json({
      success: true,
      restoredCounts,
    });
  } catch (error) {
    console.error("POST /api/backup error:", error);
    return NextResponse.json(
      { error: "Failed to restore backup data" },
      { status: 500 }
    );
  }
}
