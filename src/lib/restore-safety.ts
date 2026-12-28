import crypto from "crypto";
import fs from "fs";
import path from "path";
import { memberAccounts } from "@/lib/member-data";

/** US-153: Geri yükleme öncesi doğrulama, boş yedek engeli ve güvenlik kopyası. */

export class RestoreError extends Error {
  constructor(
    readonly status: number,
    readonly tr: string,
    readonly en: string
  ) {
    super(en);
  }
}

type Row = Record<string, any>;
export type RestoreData = Record<string, any>;

const TABLE_KEYS = [
  "techAnalyses",
  "fundamentals",
  "paTopics",
  "tvScripts",
  "vsfEngineScripts",
  "portfolioHoldings",
  "portfolioTransactions",
  "faSafetyScores",
  "backtestStrategies",
  "backtestRuns",
  "backtestTrades",
  "livetestTrades",
  "marketDataSyncs",
  "masterKingReports",
  "chartRequests",
  "onChainMetrics",
  "taAnalysisSnapshots",
] as const;

/** Bunların hepsi boşsa yedek "veri taşımıyor" sayılır. */
const CORE_KEYS = [
  "techAnalyses",
  "fundamentals",
  "paTopics",
  "tvScripts",
  "portfolioHoldings",
  "faSafetyScores",
] as const;

const isObject = (v: unknown): v is Row =>
  typeof v === "object" && v !== null && !Array.isArray(v);

const invalidFormat = (detail: string) =>
  new RestoreError(
    400,
    `Yedek dosyası geçersiz (${detail}). Hiçbir şey değiştirilmedi.`,
    `Invalid backup file (${detail}). Nothing was changed.`
  );

/** Bozuk JSON, ayrıştırıcı mesajı (içerik parçası taşır) gösterilmeden 400 olur. */
export function parseBackupJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    throw invalidFormat("JSON");
  }
}

/**
 * Hata için yalnızca tür, kod ve alan adı. Veritabanı mesajları kayıt içeriğini
 * (rapor metni, kişisel veri) taşıyabildiği için yanıta hiç konmaz.
 */
export function shortErrorReason(error: unknown): string {
  const e = (error ?? {}) as Row;
  const safe = (v: unknown) =>
    typeof v === "string" && /^[\w.]{1,60}$/.test(v) ? v : "";
  const argument = [
    ...String(e.message ?? "").matchAll(/[Aa]rgument `(\w{1,40})`/g),
  ].pop()?.[1];
  const target = Array.isArray(e.meta?.target)
    ? e.meta.target.map(safe).filter(Boolean).join(", ")
    : safe(e.meta?.target);
  const field = argument || target || safe(e.meta?.field_name ?? e.meta?.column);
  const kind = safe(e.code) || safe(e.name) || "Error";
  return field ? `${kind}, alan/field: ${field}` : kind;
}

/** Yapıyı doğrular ve tablo verisini döndürür; hiçbir şeye yazmaz. */
export function validateBackupPayload(payload: unknown): RestoreData {
  if (!isObject(payload)) throw invalidFormat("JSON");
  const data = payload.data ?? payload;
  if (!isObject(data)) throw invalidFormat("data");
  let tables = 0;
  for (const key of TABLE_KEYS) {
    const rows = data[key];
    if (rows === undefined || rows === null) continue;
    if (!Array.isArray(rows) || !rows.every(isObject)) throw invalidFormat(key);
    tables++;
  }
  if (tables === 0) throw invalidFormat("no tables");
  return data;
}

const count = (data: RestoreData, key: string): number =>
  Array.isArray(data[key]) ? data[key].length : 0;

/** Fresh ya da çekirdek tabloları boş yedek, dolu bir veritabanının üzerine yazılamaz. */
export function assertNotWipingData(
  payload: unknown,
  data: RestoreData,
  current: RestoreData
): void {
  const empty =
    (payload as Row)?.mode === "fresh" ||
    CORE_KEYS.every((k) => count(data, k) === 0);
  if (empty && TABLE_KEYS.some((k) => count(current, k) > 0)) {
    throw new RestoreError(
      409,
      "Bu yedek veri içermiyor (Fresh yedek ya da boş tablolar), yerel veritabanı ise dolu. Verilerin silinmemesi için geri yükleme reddedildi.",
      "This backup holds no data (Fresh backup or empty tables) while the local database is populated. Restore refused so your data is not wiped."
    );
  }
}

/**
 * Eski yedekte olmayan alt tablolar, üst tablo yenilenirken silinmesin (cascade)
 * ya da bağlantısı kopmasın diye mevcut satırlardan tamamlanır.
 */
export function keepDependentRows(
  data: RestoreData,
  current: RestoreData
): RestoreData {
  const out = { ...data };
  const has = (k: string) => Array.isArray(out[k]);
  const ids = (k: string) => new Set((out[k] as Row[]).map((r) => String(r.id)));

  if (has("portfolioHoldings") && !has("portfolioTransactions")) {
    const holdings = ids("portfolioHoldings");
    out.portfolioTransactions = (current.portfolioTransactions as Row[]).filter(
      (t) => holdings.has(t.holdingId)
    );
  }
  if (has("backtestStrategies")) {
    const strategies = ids("backtestStrategies");
    for (const key of ["backtestRuns", "livetestTrades"]) {
      if (has(key)) continue;
      out[key] = (current[key] as Row[]).map((r) => ({
        ...r,
        strategyId: strategies.has(r.strategyId) ? r.strategyId : null,
      }));
    }
  }
  if (has("backtestRuns") && !has("backtestTrades")) {
    const runs = ids("backtestRuns");
    out.backtestTrades = (current.backtestTrades as Row[]).filter((t) =>
      runs.has(t.runId)
    );
  }
  return out;
}

/** Kesik yüklenen ZIP sessizce kısmen açılmasın: merkez dizin sonu kaydı aranır. */
export function assertCompleteZip(zipPath: string): void {
  const size = fs.statSync(zipPath).size;
  const tail = Buffer.alloc(Math.min(size, 65557));
  const fd = fs.openSync(zipPath, "r");
  try {
    fs.readSync(fd, tail, 0, tail.length, size - tail.length);
  } finally {
    fs.closeSync(fd);
  }
  if (tail.lastIndexOf(Buffer.from([0x50, 0x4b, 0x05, 0x06])) === -1) {
    throw invalidFormat("ZIP");
  }
}

/**
 * Mevcut veritabanını, Analysis/ klasörünü ve üye verisini (US-174)
 * `backups/pre-restore-<zaman>/` altına alır. Alınamazsa hata fırlatır; geri yükleme başlamaz.
 */
export function createPreRestoreCopy(currentBackup: unknown): string {
  const stamp = new Date().toISOString().replace(/[:.]/g, "-");
  const relative = `backups/pre-restore-${stamp}-${crypto.randomBytes(2).toString("hex")}`;
  const dir = path.join(process.cwd(), relative);
  try {
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(
      path.join(dir, "database.json"),
      JSON.stringify(currentBackup, null, 2),
      "utf8"
    );
    const analysis = path.join(process.cwd(), "Analysis");
    if (fs.existsSync(analysis)) {
      fs.cpSync(analysis, path.join(dir, "Analysis"), {
        recursive: true,
        preserveTimestamps: true,
      });
    }
    memberAccounts().exportToDirectory(path.join(dir, "member-data"));
  } catch (error) {
    console.error("Pre-restore copy failed:", error);
    throw new RestoreError(
      500,
      "Güvenlik kopyası alınamadı; geri yükleme başlatılmadı.",
      "Could not create the safety copy; restore was not started."
    );
  }
  return relative;
}
