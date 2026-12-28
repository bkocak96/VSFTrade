import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getAllFaSafetyScoresFromDb } from "@/lib/fa-score-history";

const ROW_LIMIT = 500;

function parseList(json: string): unknown[] {
  try {
    const value = JSON.parse(json);
    return Array.isArray(value) ? value : [];
  } catch {
    return [];
  }
}

export async function GET() {
  try {
    const [
      techAnalysis,
      fundamental,
      portfolioHolding,
      portfolioTransaction,
      faSafetyScoreHistory,
      paTopic,
      paMaterial,
      tradingViewScript,
      backtestStrategy,
      backtestRun,
      backtestTrade,
      livetestTrade,
      marketDataSync,
      marketCandle,
      masterKingReport,
      taSnapshotRows,
      vsfEngineScript,
      chartRequest,
      onChainMetric,
      marketCandleTotal,
      onChainMetricTotal,
    ] = await Promise.all([
      prisma.techAnalysis.findMany({
        orderBy: { date: "desc" },
      }),
      prisma.fundamental.findMany({
        orderBy: { date: "desc" },
      }),
      prisma.portfolioHolding.findMany({
        orderBy: { addedDate: "desc" },
      }),
      prisma.portfolioTransaction.findMany({
        orderBy: [{ date: "desc" }, { createdAt: "desc" }],
      }),
      getAllFaSafetyScoresFromDb(),
      prisma.paTopic.findMany({
        include: {
          _count: {
            select: { materials: true },
          },
        },
        orderBy: [{ order: "asc" }, { title: "asc" }],
      }),
      prisma.paMaterial.findMany({
        include: {
          topic: {
            select: { title: true },
          },
        },
        orderBy: { createdAt: "desc" },
      }),
      prisma.tradingViewScript.findMany({
        orderBy: { createdAt: "desc" },
      }),
      prisma.backtestStrategy.findMany({
        orderBy: { createdAt: "desc" },
      }),
      prisma.backtestRun.findMany({
        orderBy: { createdAt: "desc" },
      }),
      prisma.backtestTrade.findMany({
        orderBy: [{ createdAt: "desc" }, { tradeIndex: "asc" }],
      }),
      prisma.livetestTrade.findMany({
        orderBy: [{ signalTime: "desc" }, { tradeIndex: "desc" }],
      }),
      prisma.marketDataSync.findMany({
        orderBy: { updatedAt: "desc" },
      }),
      prisma.marketCandle.findMany({
        orderBy: { openTime: "desc" },
        take: ROW_LIMIT,
      }),
      prisma.masterKingReport.findMany({
        orderBy: { createdAt: "desc" },
      }),
      prisma.taAnalysisSnapshot.findMany({
        orderBy: [{ reportDate: "desc" }, { updatedAt: "desc" }],
      }),
      prisma.vsfEngineScript.findMany({
        orderBy: { createdAt: "desc" },
      }),
      prisma.chartRequest.findMany({
        orderBy: { createdAt: "desc" },
      }),
      prisma.onChainMetric.findMany({
        orderBy: [{ date: "desc" }, { asset: "asc" }],
        take: ROW_LIMIT,
      }),
      prisma.marketCandle.count(),
      prisma.onChainMetric.count(),
    ]);

    // Bölgeler ve seviyeler detayda okunabilsin diye JSON metni açılır
    const taAnalysisSnapshot = taSnapshotRows.map(
      ({ zonesJson, levelsJson, ...row }) => {
        const zones = parseList(zonesJson);
        const levels = parseList(levelsJson);
        return {
          ...row,
          zoneCount: zones.length,
          levelCount: levels.length,
          zones,
          levels,
        };
      }
    );

    const counts = {
      techAnalysis: techAnalysis.length,
      fundamental: fundamental.length,
      portfolioHolding: portfolioHolding.length,
      portfolioTransaction: portfolioTransaction.length,
      faSafetyScoreHistory: faSafetyScoreHistory.length,
      paTopic: paTopic.length,
      paMaterial: paMaterial.length,
      tradingViewScript: tradingViewScript.length,
      backtestStrategy: backtestStrategy.length,
      backtestRun: backtestRun.length,
      backtestTrade: backtestTrade.length,
      livetestTrade: livetestTrade.length,
      marketDataSync: marketDataSync.length,
      marketCandle: marketCandleTotal,
      masterKingReport: masterKingReport.length,
      taAnalysisSnapshot: taAnalysisSnapshot.length,
      vsfEngineScript: vsfEngineScript.length,
      chartRequest: chartRequest.length,
      onChainMetric: onChainMetricTotal,
      totalRecords:
        techAnalysis.length +
        fundamental.length +
        portfolioHolding.length +
        portfolioTransaction.length +
        faSafetyScoreHistory.length +
        paTopic.length +
        paMaterial.length +
        tradingViewScript.length +
        backtestStrategy.length +
        backtestRun.length +
        backtestTrade.length +
        livetestTrade.length +
        marketDataSync.length +
        marketCandleTotal +
        masterKingReport.length +
        taAnalysisSnapshot.length +
        vsfEngineScript.length +
        chartRequest.length +
        onChainMetricTotal,
    };

    return NextResponse.json({
      counts,
      tables: {
        techAnalysis,
        fundamental,
        portfolioHolding,
        portfolioTransaction,
        faSafetyScoreHistory,
        paTopic,
        paMaterial,
        tradingViewScript,
        backtestStrategy,
        backtestRun,
        backtestTrade,
        livetestTrade,
        marketDataSync,
        marketCandle,
        masterKingReport,
        taAnalysisSnapshot,
        vsfEngineScript,
        chartRequest,
        onChainMetric,
      },
      rowLimit: ROW_LIMIT,
    });
  } catch (error) {
    console.error("GET /api/admin/database error:", error);
    return NextResponse.json(
      { error: "Failed to load database tables" },
      { status: 500 }
    );
  }
}
