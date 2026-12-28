/**
 * TA raporu ve "Generate Macro Levels" (US-152) akışlarının ortak prompt,
 * canlı fiyat, analiz arşivi ve değişim kontrolü yardımcıları.
 */
import { execFile } from "child_process";
import path from "path";
import { promisify } from "util";
import { prisma } from "@/lib/prisma";
import {
  LEVELS_REPORT_MODE,
  normalizeSnapshotTicker,
} from "@/lib/ta-levels-snapshot";

const execFileAsync = promisify(execFile);

export const TA_HELPER_SCRIPT = path.join(
  process.cwd(),
  ".agents",
  "skills",
  "role-ta-bot",
  "scripts",
  "ta_data_helper.js"
);

/** ta_data_helper.js'in kayıtlı snapshot'a göre değişim sonucu. */
export async function readTaDelta(
  ticker: string,
  category: string,
  timeframe: string,
  env?: NodeJS.ProcessEnv
): Promise<{ deltaStatus: string; snapMode: string }> {
  const { stdout } = await execFileAsync(
    process.execPath,
    [TA_HELPER_SCRIPT, ticker, category, timeframe],
    {
      cwd: process.cwd(),
      env: env ?? process.env,
      timeout: 45000,
      windowsHide: true,
      maxBuffer: 10 * 1024 * 1024,
    }
  );
  const parsed = JSON.parse(String(stdout || "").trim()) as {
    taBotMemory?: { deltaStatus?: string; reportMode?: string };
  };
  const mem = parsed?.taBotMemory;
  return {
    deltaStatus: mem?.deltaStatus || "FULL_REANALYSIS_REQUIRED",
    snapMode: String(mem?.reportMode || "trading").toLowerCase(),
  };
}

export function getLocalTodayDateString(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export async function fetchJsonWithTimeout(
  url: string,
  options: RequestInit = {},
  timeoutMs = 2800
): Promise<any | null> {
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    const res = await fetch(url, {
      ...options,
      headers: {
        "User-Agent":
          "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36",
        Accept: "application/json",
        ...(options.headers || {}),
      },
      signal: controller.signal,
      cache: "no-store",
    });
    clearTimeout(timer);
    if (!res.ok) return null;
    return await res.json();
  } catch {
    return null;
  }
}

function formatPriceValue(val: number): string {
  if (!Number.isFinite(val)) return String(val);
  if (val >= 100) return val.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  if (val >= 1) return val.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 4 });
  return val.toLocaleString("en-US", { minimumFractionDigits: 4, maximumFractionDigits: 6 });
}

export async function fetchLiveMarketSnapshot(
  ticker: string,
  category: string
): Promise<string | null> {
  const cleanTicker = ticker.toUpperCase().trim();

  if (category === "Crypto") {
    // 1. Hyperliquid Perp/Spot Live Mark Price
    const hlData = await fetchJsonWithTimeout(
      "https://api.hyperliquid.xyz/info",
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ type: "metaAndAssetCtxs" }),
      },
      2500
    );
    if (Array.isArray(hlData) && hlData.length >= 2) {
      const universe = hlData[0]?.universe;
      const assetCtxs = hlData[1];
      if (Array.isArray(universe) && Array.isArray(assetCtxs)) {
        const idx = universe.findIndex(
          (u: any) => String(u?.name || "").toUpperCase() === cleanTicker
        );
        if (idx !== -1 && assetCtxs[idx]?.markPx) {
          const markPx = Number(assetCtxs[idx].markPx);
          const prevDayPx = Number(assetCtxs[idx].prevDayPx || 0);
          const changePct =
            prevDayPx > 0
              ? ` | 24s Değişim: ${(((markPx - prevDayPx) / prevDayPx) * 100).toFixed(2)}%`
              : "";
          return `Anlık Canlı Kripto Fiyatı (${cleanTicker}): $${formatPriceValue(markPx)} USD${changePct} (Kaynak: Hyperliquid L1 Canlı Borsa Verisi)`;
        }
      }
    }

    // 2. Binance Spot API fallback
    const binanceData = await fetchJsonWithTimeout(
      `https://api.binance.com/api/v3/ticker/24hr?symbol=${encodeURIComponent(cleanTicker)}USDT`,
      {},
      2500
    );
    if (binanceData?.lastPrice && Number(binanceData.lastPrice) > 0) {
      const lastPx = Number(binanceData.lastPrice);
      const lowPx = Number(binanceData.lowPrice || 0);
      const highPx = Number(binanceData.highPrice || 0);
      const rangeStr =
        lowPx > 0 && highPx > 0
          ? ` | 24s Aralık: $${formatPriceValue(lowPx)} – $${formatPriceValue(highPx)}`
          : "";
      return `Anlık Canlı Kripto Fiyatı (${cleanTicker}USDT): $${formatPriceValue(lastPx)} USD${rangeStr} (Kaynak: Binance Spot Canlı Verisi)`;
    }

    // 3. Yahoo Finance Crypto fallback (${cleanTicker}-USD)
    const yfCrypto = await fetchJsonWithTimeout(
      `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(cleanTicker)}-USD?interval=1d&range=5d`,
      {},
      2500
    );
    const yfMeta = yfCrypto?.chart?.result?.[0]?.meta;
    if (yfMeta?.regularMarketPrice) {
      const px = Number(yfMeta.regularMarketPrice);
      const low52 = yfMeta.fiftyTwoWeekLow ? ` | 52H Dip/Zirve: $${formatPriceValue(Number(yfMeta.fiftyTwoWeekLow))} – $${formatPriceValue(Number(yfMeta.fiftyTwoWeekHigh))}` : "";
      return `Anlık Canlı Kripto Fiyatı (${cleanTicker}-USD): $${formatPriceValue(px)} USD${low52} (Kaynak: Yahoo Finance Canlı Verisi)`;
    }

    return null;
  }

  if (category === "BIST") {
    const cleanBist = cleanTicker.replace(/\.IS$/i, "");
    const yfBist = await fetchJsonWithTimeout(
      `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(cleanBist)}.IS?interval=1d&range=5d`,
      {},
      2800
    );
    const meta = yfBist?.chart?.result?.[0]?.meta;
    if (meta?.regularMarketPrice) {
      const px = Number(meta.regularMarketPrice);
      const low52 = Number(meta.fiftyTwoWeekLow || 0);
      const high52 = Number(meta.fiftyTwoWeekHigh || 0);
      const range52 =
        low52 > 0 && high52 > 0
          ? ` | 52 Haftalık Aralık (Bölünme/Bedelsiz Sonrası Düzeltilmiş): ₺${formatPriceValue(low52)} – ₺${formatPriceValue(high52)}`
          : "";
      return `Anlık Canlı BIST Hisse Fiyatı (${cleanBist}.IS — Bölünme/Bedelsiz Sonrası Düzeltilmiş Gerçek Fiyat): ₺${formatPriceValue(px)} TRY${range52} (Kaynak: Borsa İstanbul / Yahoo Finance Canlı Verisi)`;
    }
    return null;
  }

  if (category === "Commodities") {
    const commodityMap: Record<string, string> = {
      GOLD: "GC=F",
      XAU: "GC=F",
      XAUUSD: "GC=F",
      SILVER: "SI=F",
      XAG: "SI=F",
      XAGUSD: "SI=F",
      COPPER: "HG=F",
      HG: "HG=F",
      OIL: "CL=F",
      WTI: "CL=F",
      CRUDE: "CL=F",
      BRENT: "BZ=F",
      PLATINUM: "PL=F",
      XPT: "PL=F",
      PALLADIUM: "PA=F",
      XPD: "PA=F",
      NATGAS: "NG=F",
      NG: "NG=F",
    };
    const yahooSym = commodityMap[cleanTicker] || `${cleanTicker}=F`;
    const yfComm = await fetchJsonWithTimeout(
      `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(yahooSym)}?interval=1d&range=5d`,
      {},
      2800
    );
    const meta = yfComm?.chart?.result?.[0]?.meta;
    if (meta?.regularMarketPrice) {
      const px = Number(meta.regularMarketPrice);
      const low52 = Number(meta.fiftyTwoWeekLow || 0);
      const high52 = Number(meta.fiftyTwoWeekHigh || 0);
      const range52 =
        low52 > 0 && high52 > 0
          ? ` | 52 Haftalık Aralık: $${formatPriceValue(low52)} – $${formatPriceValue(high52)}`
          : "";
      return `Anlık Canlı Emtia Fiyatı (${cleanTicker} / ${yahooSym}): $${formatPriceValue(px)} USD${range52} (Kaynak: COMEX/NYMEX / Yahoo Finance Canlı Verisi)`;
    }
    return null;
  }

  // Default: Stocks (US / Global Equities)
  const yfStock = await fetchJsonWithTimeout(
    `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(cleanTicker)}?interval=1d&range=5d`,
    {},
    2800
  );
  const meta = yfStock?.chart?.result?.[0]?.meta;
  if (meta?.regularMarketPrice) {
    const px = Number(meta.regularMarketPrice);
    const currency = meta.currency || "USD";
    const low52 = Number(meta.fiftyTwoWeekLow || 0);
    const high52 = Number(meta.fiftyTwoWeekHigh || 0);
    const range52 =
      low52 > 0 && high52 > 0
        ? ` | 52 Haftalık Aralık: $${formatPriceValue(low52)} – $${formatPriceValue(high52)}`
        : "";
    return `Anlık Canlı Hisse Fiyatı (${cleanTicker}): $${formatPriceValue(px)} ${currency}${range52} (Kaynak: NASDAQ/NYSE / Yahoo Finance Canlı Verisi)`;
  }

  return null;
}

const ALLOWED_TA_TIMEFRAMES = new Set(["1W", "3D", "1D", "12H", "4H", "1H", "15M"]);

export function normalizeTaReportTimeframe(raw: unknown, fallback = "1W"): string {
  const s = String(raw || "").trim().toUpperCase().replace(/[^A-Z0-9]/g, "");
  return ALLOWED_TA_TIMEFRAMES.has(s) ? s : fallback;
}

/**
 * US-151: "0'dan" = kullanıcının kişisel analiz arşivine ve görsellerine bakma.
 * Sayı ekleri (10'dan, $40'dan, 50.0'dan) modu açmaz.
 */
export function isFromScratchNote(note: string): boolean {
  const text = note.normalize("NFC").toLocaleLowerCase("tr");
  return (
    /(?<!\d)(?<!\d[.,])0['’‘`´′]?dan/.test(text) ||
    /sıfırdan|bağımsız\s+analiz|from\s+scratch/.test(text)
  );
}

// US-152: rapor ve "Generate Macro Levels" prompt'larının ortak parçaları
function livePriceBlockOf(liveMarketSnapshot: string | null): string {
  return "";
}

const helperDataText = (_fromScratch: boolean) => "";

const referenceBullet = (_fromScratch: boolean) => "";

const HYBRID_LEVELS_RULE =
  "";

const ZONE_LIMIT_RULE =
  "";

const INVESTING_FOCUS_RULE = "";

const helperCommand = (_ticker: string, _category: string, _tf: string) => "";

/**
 * Yalnızca seviye üretir: analiz verisi ve kuralları raporla aynıdır, rapor
 * metni / grafik / PDF yoktur. Ajan tek bir JSON dosyası yazar.
 */
export function buildTaLevelsPrompt(params: {
  ticker: string;
  category: string;
  timeframe: string;
  customNote: string;
  liveMarketSnapshot: string | null;
  taArchiveBlock: string;
  outputFile: string;
}): string {
  // Bring your own methodology: write your instructions for this agent here.
  return [
    "Follow the rules in .agents/skills/role-ta-bot/SKILL.md.",
    "Task input:",
    JSON.stringify(Array.from(arguments)),
  ].join("\n");
}

/**
 * Son kayıt yalnızca seviye kaydıysa (rapor metni yok) normal rapor prompt'una
 * eklenir; aksi hâlde boş döner.
 */
export async function levelsMemoryBlock(
  ticker: string,
  timeframe: string
): Promise<string> {
  return "";
}

export function buildTaPrompt(
  ticker: string,
  category: string,
  todayDate: string,
  customNote: string,
  liveMarketSnapshot: string | null,
  taArchiveBlock = "",
  taMode: "trading" | "investing" = "trading",
  timeframe = "1W"
): string {
  // Bring your own methodology: write your instructions for this agent here.
  return [
    "Follow the rules in .agents/skills/role-ta-bot/SKILL.md.",
    "Task input:",
    JSON.stringify(Array.from(arguments)),
  ].join("\n");
}

export async function fetchTaArchiveBlockForTicker(rawTicker: string): Promise<string> {
  return "";
}
