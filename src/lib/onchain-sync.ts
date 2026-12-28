/** US-157: BTC/ETH günlük on-chain senkronu (elle yenileme ve otomatik tur ortak kullanır). */
import { prisma } from "@/lib/prisma";
import { RateLimitedError, guardedRequest } from "@/lib/provider-guard";

export type OnChainAsset = "BTC" | "ETH";

const DEFAULT_START_DATE: Record<OnChainAsset, string> = {
  BTC: "2010-07-01",
  ETH: "2015-08-07",
};

async function fetchJsonWithRetry<T>(url: string, retries = 3): Promise<T> {
  let lastErr: unknown = null;
  for (let i = 0; i < retries; i++) {
    try {
      const res = await guardedRequest(url, { "User-Agent": "VSFTrade/1.0" }, 30000);
      if (res.status < 200 || res.status >= 300) {
        throw new Error(`HTTP ${res.status} ${res.text.slice(0, 180)}`);
      }
      return JSON.parse(res.text) as T;
    } catch (err) {
      if (err instanceof RateLimitedError) throw err;
      lastErr = err;
      if (i < retries - 1) {
        await new Promise((r) => setTimeout(r, 900 * (i + 1)));
      }
    }
  }
  throw lastErr instanceof Error ? lastErr : new Error(`Failed to fetch ${url}`);
}

interface CoinMetricsRow {
  dayStr: string;
  priceUsd: number | null;
  marketCapUsd: number | null;
  mvrv: number | null;
  realizedCapUsd: number | null;
  supply: number | null;
}

async function fetchCoinMetricsDaily(
  assetLower: string,
  startTimeStr: string
): Promise<CoinMetricsRow[]> {
  const rawRows: Array<Record<string, unknown>> = [];
  let url: string | null = `https://community-api.coinmetrics.io/v4/timeseries/asset-metrics?assets=${encodeURIComponent(
    assetLower
  )}&metrics=PriceUSD,CapMrktCurUSD,CapMVRVCur,SplyCur&frequency=1d&start_time=${encodeURIComponent(
    startTimeStr
  )}&page_size=10000`;

  while (url) {
    const payload: {
      data?: Array<Record<string, unknown>>;
      next_page_url?: string | null;
    } = await fetchJsonWithRetry(url);
    if (Array.isArray(payload.data)) {
      rawRows.push(...payload.data);
    }
    url = payload.next_page_url || null;
  }

  return rawRows.map((r) => {
    const dayStr = String(r.time || "").slice(0, 10);
    const priceUsd =
      r.PriceUSD != null && Number.isFinite(Number(r.PriceUSD))
        ? Number(r.PriceUSD)
        : null;
    const marketCapUsd =
      r.CapMrktCurUSD != null && Number.isFinite(Number(r.CapMrktCurUSD))
        ? Number(r.CapMrktCurUSD)
        : null;
    const mvrv =
      r.CapMVRVCur != null && Number.isFinite(Number(r.CapMVRVCur))
        ? Number(r.CapMVRVCur)
        : null;
    const supply =
      r.SplyCur != null && Number.isFinite(Number(r.SplyCur))
        ? Number(r.SplyCur)
        : null;
    const realizedCapUsd =
      marketCapUsd !== null && mvrv !== null && mvrv > 0
        ? marketCapUsd / mvrv
        : null;

    return {
      dayStr,
      priceUsd,
      marketCapUsd,
      mvrv,
      realizedCapUsd,
      supply,
    };
  });
}

async function fetchBlockchainBtcTransferVol(
  isDelta: boolean
): Promise<Map<string, number>> {
  const timespan = isDelta ? "30days" : "all";
  const url = `https://api.blockchain.info/charts/estimated-transaction-volume?timespan=${timespan}&format=json&sampled=false`;
  const payload = await fetchJsonWithRetry<{
    values?: Array<{ x?: number; y?: number }>;
  }>(url);

  const map = new Map<string, number>();
  if (Array.isArray(payload?.values)) {
    for (const v of payload.values) {
      if (
        v &&
        typeof v.x === "number" &&
        typeof v.y === "number" &&
        Number.isFinite(v.y)
      ) {
        const dayStr = new Date(v.x * 1000).toISOString().slice(0, 10);
        map.set(dayStr, v.y);
      }
    }
  }
  return map;
}

export async function syncOnChainAsset(asset: OnChainAsset) {
  const stats = await prisma.onChainMetric.aggregate({
    where: { asset },
    _count: { _all: true },
    _max: { date: true },
  });

  const existingCount = stats._count._all || 0;
  const existingMax = stats._max.date || null;
  const isDelta = Boolean(existingCount > 0 && existingMax);

  let startDateStr = DEFAULT_START_DATE[asset] || "2015-01-01";
  if (isDelta && existingMax) {
    // 7-day overlap window to catch late daily CoinMetrics revisions
    const overlapDate = new Date(existingMax.getTime() - 7 * 86400 * 1000);
    startDateStr = overlapDate.toISOString().slice(0, 10);
  }

  const warnings: string[] = [];

  const [cmRows, tvMap] = await Promise.all([
    fetchCoinMetricsDaily(asset.toLowerCase(), startDateStr),
    asset === "BTC"
      ? fetchBlockchainBtcTransferVol(isDelta).catch((err) => {
          warnings.push(
            `Blockchain.com transfer volume warning: ${
              err instanceof Error ? err.message : String(err)
            }`
          );
          return new Map<string, number>();
        })
      : Promise.resolve(new Map<string, number>()),
  ]);

  const mergedMap = new Map<
    string,
    {
      asset: string;
      date: Date;
      priceUsd: number | null;
      marketCapUsd: number | null;
      mvrv: number | null;
      realizedCapUsd: number | null;
      supply: number | null;
      transferVolNtv: number | null;
      source: string;
    }
  >();

  for (const r of cmRows) {
    if (!r.dayStr) continue;
    mergedMap.set(r.dayStr, {
      asset,
      date: new Date(`${r.dayStr}T00:00:00.000Z`),
      priceUsd: r.priceUsd,
      marketCapUsd: r.marketCapUsd,
      mvrv: r.mvrv,
      realizedCapUsd: r.realizedCapUsd,
      supply: r.supply,
      transferVolNtv: tvMap.has(r.dayStr) ? tvMap.get(r.dayStr)! : null,
      source: "COINMETRICS_COMMUNITY",
    });
  }

  if (asset === "BTC" && tvMap.size > 0) {
    const startMs = Date.parse(`${startDateStr}T00:00:00Z`);
    for (const [dayStr, tv] of tvMap.entries()) {
      const ms = Date.parse(`${dayStr}T00:00:00Z`);
      if (!Number.isFinite(ms) || ms < startMs) continue;
      const existingRow = mergedMap.get(dayStr);
      if (existingRow) {
        existingRow.transferVolNtv = tv;
      } else {
        mergedMap.set(dayStr, {
          asset,
          date: new Date(`${dayStr}T00:00:00.000Z`),
          priceUsd: null,
          marketCapUsd: null,
          mvrv: null,
          realizedCapUsd: null,
          supply: null,
          transferVolNtv: tv,
          source: "BLOCKCHAIN_COM",
        });
      }
    }
  }

  const rowsToSave = Array.from(mergedMap.values()).sort(
    (a, b) => a.date.getTime() - b.date.getTime()
  );

  let upsertedDays = 0;

  if (!isDelta) {
    const CHUNK = 2000;
    for (let i = 0; i < rowsToSave.length; i += CHUNK) {
      const res = await prisma.onChainMetric.createMany({
        data: rowsToSave.slice(i, i + CHUNK),
        skipDuplicates: true,
      });
      upsertedDays += res.count;
    }
  } else {
    // Yalnızca yeni veya değişen satır yazılır (her yazım database.json yedeğini tetikler)
    const stored = await prisma.onChainMetric.findMany({
      where: { asset, date: { gte: new Date(`${startDateStr}T00:00:00.000Z`) } },
    });
    const byDate = new Map(stored.map((r) => [r.date.getTime(), r]));
    const fields = [
      "priceUsd",
      "marketCapUsd",
      "mvrv",
      "realizedCapUsd",
      "supply",
      "transferVolNtv",
    ] as const;
    for (const row of rowsToSave) {
      const old = byDate.get(row.date.getTime());
      const update: Partial<Record<(typeof fields)[number], number>> = {};
      for (const f of fields) {
        const next = row[f];
        if (next === null) continue;
        const prev = old?.[f] ?? null;
        if (prev === null || Math.abs(prev - next) > Math.abs(next) * 1e-9) update[f] = next;
      }
      if (old && Object.keys(update).length === 0) continue;
      await prisma.onChainMetric.upsert({
        where: { asset_date: { asset: row.asset, date: row.date } },
        update,
        create: row,
      });
      upsertedDays++;
    }
  }

  const finalStats = await prisma.onChainMetric.aggregate({
    where: { asset },
    _count: { _all: true },
    _max: { date: true },
  });

  const totalRows = finalStats._count._all || 0;
  const latestDate = finalStats._max.date
    ? finalStats._max.date.toISOString().slice(0, 10)
    : null;

  return {
    asset,
    mode: isDelta ? ("DELTA" as const) : ("FULL" as const),
    upsertedDays,
    totalRows,
    latestDate,
    warnings,
  };
}
