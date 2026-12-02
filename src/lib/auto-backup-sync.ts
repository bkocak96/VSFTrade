import fs from "fs";
import path from "path";
import { prisma } from "@/lib/prisma";

const DEBOUNCE_MS = 800;

interface FaSafetyScoreExportRow {
  id: string;
  ticker: string;
  category: string;
  reportDate: string;
  score: number;
  createdAt: Date;
  updatedAt: Date;
}

const globalForBackupSync = globalThis as unknown as {
  __vsfTradeSyncTimer?: ReturnType<typeof setTimeout> | null;
  __vsfTradeSyncPaused?: boolean;
  __vsfTradeSyncInFlight?: boolean;
  __vsfTradeSyncQueued?: boolean;
};

/**
 * Temporarily pauses or resumes automatic debounced `database.json` sync
 * (used during bulk `restoreDatabaseFromObject` so intermediate table steps don't trigger partial writes).
 */
export function setDatabaseJsonSyncPaused(paused: boolean): void {
  globalForBackupSync.__vsfTradeSyncPaused = paused;
  if (paused && globalForBackupSync.__vsfTradeSyncTimer) {
    clearTimeout(globalForBackupSync.__vsfTradeSyncTimer);
    globalForBackupSync.__vsfTradeSyncTimer = null;
  }
}

/**
 * Reads all 7 database tables (`TechAnalysis`, `Fundamental`, `PaTopic` + `PaMaterial`,
 * `TradingViewScript`, `PortfolioHolding`, `FaSafetyScoreHistory`) and writes the complete
 * backup payload to `database.json` and `backups/latest-backup.json`.
 */
export async function syncDatabaseJsonNow() {
  if (globalForBackupSync.__vsfTradeSyncInFlight) {
    globalForBackupSync.__vsfTradeSyncQueued = true;
    return null;
  }

  globalForBackupSync.__vsfTradeSyncInFlight = true;
  try {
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
      prisma.portfolioTransaction
        .findMany({ orderBy: [{ date: "asc" }, { createdAt: "asc" }] })
        .catch(() => []),
      prisma.$queryRaw<FaSafetyScoreExportRow[]>`
        SELECT "id", "ticker", "category", "reportDate", "score", "createdAt", "updatedAt"
        FROM "FaSafetyScoreHistory"
        ORDER BY "reportDate" DESC, "updatedAt" DESC, "ticker" ASC
      `.catch(() => [] as FaSafetyScoreExportRow[]),
      prisma.backtestStrategy
        .findMany({ orderBy: { createdAt: "asc" } })
        .catch(() => []),
      prisma.backtestRun
        .findMany({ orderBy: { createdAt: "asc" } })
        .catch(() => []),
      prisma.backtestTrade
        .findMany({ orderBy: [{ createdAt: "asc" }, { tradeIndex: "asc" }] })
        .catch(() => []),
      prisma.livetestTrade
        .findMany({ orderBy: [{ signalTime: "asc" }, { tradeIndex: "asc" }] })
        .catch(() => []),
      prisma.marketDataSync
        .findMany({ orderBy: { createdAt: "asc" } })
        .catch(() => []),
      prisma.masterKingReport
        .findMany({ orderBy: { createdAt: "desc" } })
        .catch(() => []),
    ]);

    let agentRegistry: Record<string, any> = {};
    try {
      const regPath = path.join(process.cwd(), "data", "agent-registry.json");
      if (fs.existsSync(regPath)) {
        agentRegistry = JSON.parse(fs.readFileSync(regPath, "utf8"));
      }
    } catch {
      agentRegistry = {};
    }

    const backupPayload = {
      version: "4.0",
      exportedAt: new Date().toISOString(),
      agentRegistry,
      data: {
        techAnalyses,
        fundamentals,
        paTopics,
        tvScripts,
        portfolioHoldings,
        portfolioTransactions,
        faSafetyScores: Array.isArray(faSafetyScores) ? faSafetyScores : [],
        backtestStrategies,
        backtestRuns,
        backtestTrades,
        livetestTrades,
        marketDataSyncs,
        masterKingReports,
        agentRegistry,
      },
    };

    const serialized = JSON.stringify(backupPayload, null, 2);
    const rootDbPath = path.join(process.cwd(), "database.json");
    fs.writeFileSync(rootDbPath, serialized, "utf8");

    const backupsDir = path.join(process.cwd(), "backups");
    if (!fs.existsSync(backupsDir)) {
      fs.mkdirSync(backupsDir, { recursive: true });
    }
    const latestBackupPath = path.join(backupsDir, "latest-backup.json");
    fs.writeFileSync(latestBackupPath, serialized, "utf8");

    return backupPayload;
  } catch (err) {
    console.warn("syncDatabaseJsonNow warning:", err);
    return null;
  } finally {
    globalForBackupSync.__vsfTradeSyncInFlight = false;
    if (globalForBackupSync.__vsfTradeSyncQueued) {
      globalForBackupSync.__vsfTradeSyncQueued = false;
      scheduleDatabaseJsonSync();
    }
  }
}

/**
 * Schedules a non-blocking background sync of `database.json` and `backups/latest-backup.json`
 * debounced by 800ms. Zero latency impact on API responses and zero AI token usage.
 */
export function scheduleDatabaseJsonSync(): void {
  if (globalForBackupSync.__vsfTradeSyncPaused) return;

  if (globalForBackupSync.__vsfTradeSyncTimer) {
    clearTimeout(globalForBackupSync.__vsfTradeSyncTimer);
  }

  globalForBackupSync.__vsfTradeSyncTimer = setTimeout(() => {
    globalForBackupSync.__vsfTradeSyncTimer = null;
    if (!globalForBackupSync.__vsfTradeSyncPaused) {
      void syncDatabaseJsonNow();
    }
  }, DEBOUNCE_MS);
}
