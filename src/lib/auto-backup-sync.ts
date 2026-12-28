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
  __vsftradeSyncTimer?: ReturnType<typeof setTimeout> | null;
  __vsftradeSyncPaused?: boolean;
  __vsftradeSyncInFlight?: boolean;
  __vsftradeSyncQueued?: boolean;
};

/**
 * Temporarily pauses or resumes automatic debounced `database.json` sync
 * (used during bulk `restoreDatabaseFromObject` so intermediate table steps don't trigger partial writes).
 */
export function setDatabaseJsonSyncPaused(paused: boolean): void {
  globalForBackupSync.__vsftradeSyncPaused = paused;
  if (paused && globalForBackupSync.__vsftradeSyncTimer) {
    clearTimeout(globalForBackupSync.__vsftradeSyncTimer);
    globalForBackupSync.__vsftradeSyncTimer = null;
  }
}

/** Dosyayı önce geçici ada yazar, sonra yeniden adlandırır (yarım dosya kalmaz). */
export function writeFileAtomic(filePath: string, content: string): void {
  const tmp = `${filePath}.${process.pid}.${Date.now()}.tmp`;
  try {
    fs.writeFileSync(tmp, content, "utf8");
    fs.renameSync(tmp, filePath);
  } finally {
    fs.rmSync(tmp, { force: true });
  }
}

/**
 * Bütün tabloların (MarketCandle hariç) yedek gövdesini kurar. Bir tablo bile
 * okunamazsa hata fırlatır; eksik tablo asla boş dizi olarak yazılmaz.
 */
export async function buildBackupPayload() {
  const [
    techAnalyses,
    fundamentals,
    paTopics,
    tvScripts,
    vsfEngineScripts,
    portfolioHoldings,
    portfolioTransactions,
    faSafetyScores,
    backtestStrategies,
    backtestRuns,
    backtestTrades,
    livetestTrades,
    marketDataSyncs,
    masterKingReports,
    chartRequests,
    onChainMetrics,
    taAnalysisSnapshots,
  ] = await Promise.all([
    prisma.techAnalysis.findMany({ orderBy: { date: "desc" } }),
    prisma.fundamental.findMany({ orderBy: { date: "desc" } }),
    prisma.paTopic.findMany({
      include: { materials: { orderBy: { createdAt: "asc" } } },
      orderBy: [{ order: "asc" }, { title: "asc" }],
    }),
    prisma.tradingViewScript.findMany({ orderBy: { createdAt: "asc" } }),
    prisma.vsfEngineScript
      .findMany({ orderBy: { createdAt: "asc" } }),
    prisma.portfolioHolding.findMany({ orderBy: { addedDate: "asc" } }),
    prisma.portfolioTransaction
      .findMany({ orderBy: [{ date: "asc" }, { createdAt: "asc" }] }),
    prisma.$queryRaw<FaSafetyScoreExportRow[]>`
      SELECT "id", "ticker", "category", "reportDate", "score", "createdAt", "updatedAt"
      FROM "FaSafetyScoreHistory"
      ORDER BY "reportDate" DESC, "updatedAt" DESC, "ticker" ASC
    `,
    prisma.backtestStrategy
      .findMany({ orderBy: { createdAt: "asc" } }),
    prisma.backtestRun
      .findMany({ orderBy: { createdAt: "asc" } }),
    prisma.backtestTrade
      .findMany({ orderBy: [{ createdAt: "asc" }, { tradeIndex: "asc" }] }),
    prisma.livetestTrade
      .findMany({ orderBy: [{ signalTime: "asc" }, { tradeIndex: "asc" }] }),
    prisma.marketDataSync
      .findMany({ orderBy: { createdAt: "asc" } }),
    prisma.masterKingReport
      .findMany({ orderBy: { createdAt: "desc" } }),
    prisma.chartRequest
      .findMany({ orderBy: { createdAt: "desc" } }),
    prisma.onChainMetric
      .findMany({ orderBy: [{ asset: "asc" }, { date: "asc" }] }),
    prisma.taAnalysisSnapshot
      .findMany({ orderBy: [{ reportDate: "desc" }, { updatedAt: "desc" }] }),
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
      vsfEngineScripts,
      portfolioHoldings,
      portfolioTransactions,
      faSafetyScores,
      backtestStrategies,
      backtestRuns,
      backtestTrades,
      livetestTrades,
      marketDataSyncs,
      masterKingReports,
      chartRequests,
      onChainMetrics,
      taAnalysisSnapshots,
      agentRegistry,
    },
  };

  return backupPayload;
}

/** Writes the complete backup payload to `database.json` and `backups/latest-backup.json`. */
export async function syncDatabaseJsonNow() {
  if (globalForBackupSync.__vsftradeSyncInFlight) {
    globalForBackupSync.__vsftradeSyncQueued = true;
    return null;
  }

  globalForBackupSync.__vsftradeSyncInFlight = true;
  try {
    const backupPayload = await buildBackupPayload();
    const serialized = JSON.stringify(backupPayload, null, 2);
    writeFileAtomic(path.join(process.cwd(), "database.json"), serialized);

    const backupsDir = path.join(process.cwd(), "backups");
    fs.mkdirSync(backupsDir, { recursive: true });
    writeFileAtomic(path.join(backupsDir, "latest-backup.json"), serialized);

    return backupPayload;
  } catch (err) {
    console.warn("syncDatabaseJsonNow warning:", err);
    return null;
  } finally {
    globalForBackupSync.__vsftradeSyncInFlight = false;
    if (globalForBackupSync.__vsftradeSyncQueued) {
      globalForBackupSync.__vsftradeSyncQueued = false;
      scheduleDatabaseJsonSync();
    }
  }
}

/**
 * Schedules a non-blocking background sync of `database.json` and `backups/latest-backup.json`
 * debounced by 800ms. Zero latency impact on API responses and zero AI token usage.
 */
export function scheduleDatabaseJsonSync(): void {
  if (globalForBackupSync.__vsftradeSyncPaused) return;

  if (globalForBackupSync.__vsftradeSyncTimer) {
    clearTimeout(globalForBackupSync.__vsftradeSyncTimer);
  }

  globalForBackupSync.__vsftradeSyncTimer = setTimeout(() => {
    globalForBackupSync.__vsftradeSyncTimer = null;
    if (!globalForBackupSync.__vsftradeSyncPaused) {
      void syncDatabaseJsonNow();
    }
  }, DEBOUNCE_MS);
}
