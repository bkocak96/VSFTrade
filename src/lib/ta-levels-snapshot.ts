/**
 * US-152: Ajanın kısa seviye JSON'unu doğrular ve TaAnalysisSnapshot'a yazar.
 * Birleştirme, startTime ve sembol mantığı `.agents` altındaki
 * render_ta_report.js kayıt adımından taşınmıştır (o dosya değiştirilemez);
 * davranışı orada değişirse burada da güncellenmelidir.
 */
import fs from "fs";
import path from "path";
import { prisma } from "@/lib/prisma";

/** Rapor metni içermeyen kayıt: hızlı rapor yenilemesi bunu kullanmaz. */
export const LEVELS_REPORT_MODE = "levels";

type Row = Record<string, unknown>;
export interface Candle {
  o: number;
  h: number;
  l: number;
  c: number;
  ts?: number;
  time?: number;
}

/** Altın ve gümüşün tüm adları tek TA kaydında buluşur. */
const METAL_ALIASES: Record<string, string> = {
  XAU: "GOLD",
  XAUT: "GOLD",
  XAUUSD: "GOLD",
  XAG: "SILVER",
  XAGUSD: "SILVER",
  GUMUS: "SILVER",
  "GÜMÜŞ": "SILVER",
  ONS_GUMUS: "SILVER",
};

export function normalizeSnapshotTicker(raw: string): string {
  let s = String(raw || "").trim().toUpperCase();
  if (!s) return "";
  if (s.includes(":")) s = s.split(":").pop() || s;
  s = s.replace(/\.IS$/i, "");
  s = s.replace(/[/-](USDT|USDC|FDUSD|BUSD|USD|EUR|TRY)$/i, "");
  for (const q of ["USDT", "USDC", "FDUSD", "BUSD"]) {
    if (s.endsWith(q) && s.length > q.length) {
      s = s.slice(0, -q.length);
      break;
    }
  }
  if (
    s.endsWith("USD") &&
    s.length > 3 &&
    !["EURUSD", "GBPUSD", "AUDUSD", "NZDUSD", "XAUUSD", "XAGUSD"].includes(s)
  ) {
    s = s.slice(0, -3);
  }
  s = s.trim();
  return METAL_ALIASES[s] ?? s;
}

/** ta_data_helper.js'in verilen TMPDIR'a yazdığı mumlar (motorla aynı sıra). */
export function loadHelperCandles(dir: string, ticker: string, tf: string): Candle[] {
  const name = ticker.toUpperCase().replace(/\.IS$/i, "");
  for (const slot of [tf, "1W", "1D"]) {
    const file = path.join(dir, `vsftrade_ta_${name}_${slot}.json`);
    if (!fs.existsSync(file)) continue;
    try {
      const parsed = JSON.parse(fs.readFileSync(file, "utf8"));
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }
  return [];
}

export function enrichZonesWithStartTime(
  zones: Row[],
  candles: Candle[],
  barsToShow?: number
): Row[] {
  if (zones.length === 0) return [];
  const requestedBars = Number(barsToShow) || 150;
  const effBars = Math.min(candles.length, Math.max(130, requestedBars));
  const slice = candles.length > 0 ? candles.slice(-effBars) : [];
  const N = slice.length;
  const toSeconds = (v: number) => (v > 1e12 ? Math.floor(v / 1000) : Math.floor(v));

  return zones.map((z) => {
    const out: Row = { ...z };
    const rawStart = Number(z.startTime);
    if (Number.isFinite(rawStart) && rawStart > 0) {
      out.startTime = toSeconds(rawStart);
      return out;
    }
    if (N === 0) return out;
    let idx = -1;
    const offset = Number(z.startBarOffset);
    if (Number.isFinite(offset)) {
      idx = Math.max(0, Math.min(N - 1, Math.round(N - 1 - Math.abs(offset))));
    } else {
      const zHigh = Math.max(Number(z.top), Number(z.bottom));
      const zLow = Math.min(Number(z.top), Number(z.bottom));
      if (Number.isFinite(zHigh) && Number.isFinite(zLow)) {
        const tol = Math.max((zHigh - zLow) * 0.15, (zHigh + zLow) * 0.004);
        const scanEnd = Math.max(0, N - 5);
        for (let i = 0; i < scanEnd; i++) {
          const c = slice[i];
          const bodyTop = Math.max(c.o, c.c);
          const bodyBot = Math.min(c.o, c.c);
          const bodyHeight = Math.max(1e-9, bodyTop - bodyBot);
          const zoneSpan = Math.max(1e-9, zHigh - zLow);
          const slicedThrough =
            bodyBot < zLow - zoneSpan * 0.5 &&
            bodyTop > zHigh + zoneSpan * 0.5 &&
            bodyHeight > zoneSpan * 2.5;
          if (!slicedThrough && c.h >= zLow - tol && c.l <= zHigh + tol) {
            idx = i;
            break;
          }
        }
      }
      if (idx < 0) idx = 0;
    }
    const rawTs = Number(slice[idx]?.ts ?? slice[idx]?.time ?? 0);
    if (Number.isFinite(rawTs) && rawTs > 0) out.startTime = toSeconds(rawTs);
    return out;
  });
}

function parsePriceBandNumbers(rawBand: string) {
  const matches = rawBand.replace(/,/g, "").match(/\d+(?:\.\d+)?/g);
  if (!matches) return null;
  const nums = matches.map(Number).filter((n) => Number.isFinite(n) && n > 0);
  if (nums.length === 0) return null;
  if (nums.length === 1) return { bottom: nums[0], top: nums[0] };
  return { bottom: Math.min(nums[0], nums[1]), top: Math.max(nums[0], nums[1]) };
}

export function mergeSpotTableZonesIntoSnapshot(
  chartZones: Row[],
  chartLevels: Row[],
  cfg: Row
): { zones: Row[]; levels: Row[] } {
  const merged: Array<Row & { top: number; bottom: number }> = [];
  for (const z of chartZones) {
    if (!z) continue;
    const zTop = Math.max(Number(z.top), Number(z.bottom));
    const zBot = Math.min(Number(z.top), Number(z.bottom));
    if (!Number.isFinite(zTop) || !Number.isFinite(zBot)) continue;
    merged.push({ ...z, top: zTop, bottom: zBot });
  }
  const mergedLevels = chartLevels.filter(
    (lv) => lv && Number.isFinite(Number(lv.price))
  );

  const fallback = (Array.isArray(cfg.spotZones) ? cfg.spotZones : []) as Row[];
  const rowsOf = (key: string, side: string) =>
    Array.isArray(cfg[key])
      ? (cfg[key] as Row[])
      : fallback.filter((z) => String(z?.side || "").toLowerCase() === side);

  const appendRows = (rows: Row[], side: "demand" | "supply") => {
    const color = side === "demand" ? "green" : "red";
    for (const row of rows) {
      if (!row) continue;
      const bandStr = String(
        row.priceBand || row.priceEn || row.priceTr || row.band || row.range || ""
      );
      const extMatch = /\(\s*(?:Ext\.?|Ekstrem|Extreme)\s*:\s*([^)]+)\)/i.exec(bandStr);
      if (extMatch) {
        const extNum = Number(String(extMatch[1]).replace(/[^0-9.]/g, ""));
        if (Number.isFinite(extNum) && extNum > 0) {
          const has = mergedLevels.some(
            (lv) => Math.abs(Number(lv.price) - extNum) / extNum < 0.005
          );
          if (!has) {
            mergedLevels.push({
              price: extNum,
              color,
              dashed: true,
              labelEn: `Ext: ${extMatch[1].trim()}`,
              labelTr: `Ext: ${extMatch[1].trim()}`,
            });
          }
        }
      }

      const mainBandStr = bandStr.replace(/\([^)]*\)/g, "").trim();
      const parsed = parsePriceBandNumbers(mainBandStr || bandStr);
      if (!parsed) continue;
      const rBot = parsed.bottom;
      const rTop = parsed.top === parsed.bottom ? parsed.top * 1.01 : parsed.top;

      const overlapping = merged.find((ex) => {
        const inter = Math.min(rTop, ex.top) - Math.max(rBot, ex.bottom);
        const minSpan = Math.max(1e-9, Math.min(rTop - rBot, ex.top - ex.bottom));
        if (inter / minSpan > 0.45) return true;
        const mid = (rTop + rBot) / 2;
        return mid >= ex.bottom && mid <= ex.top;
      });
      if (overlapping) {
        if (rTop > overlapping.top || rBot < overlapping.bottom) {
          overlapping.top = Math.max(overlapping.top, rTop);
          overlapping.bottom = Math.min(overlapping.bottom, rBot);
          const en = String(row.tierEn || row.nameEn || "").trim();
          const tr = String(row.tierTr || row.nameTr || "").trim();
          if (en) overlapping.labelEn = `${en} (${mainBandStr})`;
          if (tr) overlapping.labelTr = `${tr} (${mainBandStr})`;
        }
        continue;
      }

      const labelEn = String(
        row.tierEn || row.nameEn || (side === "demand" ? "Macro Demand" : "Macro Supply")
      ).trim();
      const labelTr = String(
        row.tierTr || row.nameTr || (side === "demand" ? "Makro Talep" : "Makro Arz")
      ).trim();
      merged.push({
        top: rTop,
        bottom: rBot,
        color,
        type: side,
        labelEn: `${labelEn} (${mainBandStr || bandStr})`,
        labelTr: `${labelTr} (${mainBandStr || bandStr})`,
      });
    }
  };

  appendRows(rowsOf("spotDemandZones", "demand"), "demand");
  appendRows(rowsOf("spotSupplyZones", "supply"), "supply");
  return { zones: merged, levels: mergedLevels };
}

const MAX_ROWS = 12;
const COLORS = ["red", "green", "blue", "black"];

const positive = (v: unknown) =>
  typeof v === "number" && Number.isFinite(v) && v > 0;
const text = (v: unknown, max = 80) => String(v ?? "").trim().slice(0, max);
const rows = (v: unknown): Row[] =>
  Array.isArray(v)
    ? (v.filter((x) => x && typeof x === "object") as Row[]).slice(0, MAX_ROWS)
    : [];
const color = (v: unknown) => (COLORS.includes(String(v)) ? String(v) : "blue");

/** Ajan JSON'unu bilinen alanlara indirger. Geçersizse null. */
export function parseLevelsJson(raw: string): Row | null {
  let data: Row;
  try {
    data = JSON.parse(raw);
  } catch {
    return null;
  }
  if (!data || typeof data !== "object") return null;

  const zones = rows(data.zones)
    .filter((z) => positive(z.top) && positive(z.bottom))
    .map((z) => ({
      top: z.top,
      bottom: z.bottom,
      color: color(z.color),
      ...(Number.isFinite(Number(z.startBarOffset))
        ? { startBarOffset: Number(z.startBarOffset) }
        : {}),
      labelTr: text(z.labelTr),
      labelEn: text(z.labelEn),
    }));
  const levels = rows(data.levels)
    .filter((l) => positive(l.price))
    .map((l) => ({
      price: l.price,
      color: color(l.color),
      labelTr: text(l.labelTr),
      labelEn: text(l.labelEn),
    }));
  const tiers = (v: unknown) =>
    rows(v)
      .filter((r) => parsePriceBandNumbers(String(r.priceBand || "")))
      .map((r) => ({
        tierTr: text(r.tierTr),
        tierEn: text(r.tierEn),
        priceBand: text(r.priceBand),
      }));
  const spotDemandZones = tiers(data.spotDemandZones);
  const spotSupplyZones = tiers(data.spotSupplyZones);
  if (zones.length + levels.length + spotDemandZones.length + spotSupplyZones.length === 0) {
    return null;
  }

  return {
    bias: text(data.bias) || null,
    invalidationPrice: positive(data.invalidationPrice) ? data.invalidationPrice : null,
    spotPrice: positive(data.spotPrice) ? data.spotPrice : null,
    chartConfig: { zones, levels },
    spotDemandZones,
    spotSupplyZones,
  };
}

/** Raporun kayıt adımıyla aynı alanları üretip reportMode "levels" ile yazar. */
export async function saveLevelsSnapshot(input: {
  cfg: Row;
  candles: Candle[];
  ticker: string;
  category: string;
  timeframe: string;
  reportDate: string;
}): Promise<void> {
  const { cfg, candles, category, timeframe, reportDate } = input;
  const ticker = normalizeSnapshotTicker(input.ticker);
  const chart = cfg.chartConfig as { zones: Row[]; levels: Row[] };
  const { zones, levels } = mergeSpotTableZonesIntoSnapshot(chart.zones, chart.levels, cfg);
  const enriched = enrichZonesWithStartTime(zones, candles);

  let invalidationPrice = (cfg.invalidationPrice as number | null) ?? null;
  if (invalidationPrice === null) {
    const level = levels.find((l) =>
      /invalidation|geçersiz/i.test(`${l.labelEn || ""} ${l.labelTr || ""}`)
    );
    if (level) invalidationPrice = Number(level.price);
  }
  const spotPrice =
    (cfg.spotPrice as number | null) ?? (Number(candles[candles.length - 1]?.c) || 0);

  const data = {
    category,
    spotPrice,
    bias: (cfg.bias as string | null) ?? null,
    invalidationPrice,
    zonesJson: JSON.stringify(enriched),
    levelsJson: JSON.stringify(levels),
    reportCfgJson: JSON.stringify({
      ...cfg,
      ticker,
      category,
      timeframe,
      reportMode: LEVELS_REPORT_MODE,
      chartConfig: { zones: enriched, levels },
    }),
  };
  const key = { ticker, timeframe, reportMode: LEVELS_REPORT_MODE, reportDate };
  await prisma.taAnalysisSnapshot.upsert({
    where: { ticker_timeframe_reportMode_reportDate: key },
    update: data,
    create: { ...key, ...data },
  });
}
