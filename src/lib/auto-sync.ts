/**
 * US-157: Sunucu tarafı 15 dakikalık veri turu. Açılışta (ve uyku sonrası) yetişme turu,
 * sonra seriler tura eşit yayılır. Tek zamanlayıcı globalThis bayrağıyla korunur.
 */
import { prisma } from "@/lib/prisma";
import { marketSessions, nextFetchAfter } from "@/lib/market-session";
import { syncOnChainAsset, type OnChainAsset } from "@/lib/onchain-sync";
import {
  buildSeriesList,
  hasNewPeriod,
  syncSeries,
} from "@/lib/portfolio-candle-sync";
import { resolveAsset, type SeriesSpec } from "@/lib/portfolio-symbols";
import {
  isCooling,
  isManualRunning,
  providerSnapshot,
  withSeriesLock,
  type Provider,
} from "@/lib/provider-guard";

const ROUND_MS = 15 * 60000;

type Item =
  | { kind: "series"; spec: SeriesSpec; startMs: number }
  | { kind: "onchain"; asset: OnChainAsset };

interface AutoState {
  started: boolean;
  enabled: boolean;
  catchingUp: boolean;
  roundStartedAt: number | null;
  roundFinishedAt: number | null;
  nextRoundAt: number | null;
  dataVersion: number;
  onchainVersion: number;
  seriesCount: number;
  failed: Map<string, string>;
  closed: Map<string, number>;
  fullDay: Map<string, string>;
  lastBeat: number;
  /** US-159: portföye yeni eklenen, sıranın önüne alınacak seriler. */
  priority: Set<string>;
}

const g = globalThis as unknown as { __vsfAutoSync?: AutoState };
const state: AutoState = (g.__vsfAutoSync ??= {
  started: false,
  enabled: false,
  catchingUp: false,
  roundStartedAt: null,
  roundFinishedAt: null,
  nextRoundAt: null,
  dataVersion: 0,
  onchainVersion: 0,
  seriesCount: 0,
  failed: new Map(),
  closed: new Map(),
  fullDay: new Map(),
  lastBeat: 0,
  priority: new Set(),
});
state.priority ??= new Set();

const PROVIDER_OF_SOURCE: Record<string, Provider> = {
  BINANCE_SPOT: "BINANCE",
  OKX_SPOT: "OKX",
  BYBIT_SPOT: "BYBIT",
  GATE_SPOT: "GATE",
  YAHOO: "YAHOO",
};

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Portföye yeni varlık eklenince geçmişi 15 dk beklemeden çekilir. */
export function requestPrioritySync(ticker: string, category: string): void {
  if (!state.enabled) return;
  const asset = resolveAsset(ticker, category);
  if (asset.kind === "series") state.priority.add(asset.series.symbol);
}

/** Kısa adımlarla bekler; adımlar arasında 15 dk'dan uzun boşluk = uyku (true döner). */
async function waitUntil(
  target: number,
  blocked: () => boolean = () => false,
  interrupt: () => boolean = () => false
): Promise<boolean> {
  for (;;) {
    const now = Date.now();
    const slept = now - state.lastBeat > ROUND_MS;
    state.lastBeat = now;
    if (slept) return true;
    if ((now >= target || interrupt()) && !blocked()) return false;
    await sleep(Math.min(5000, Math.max(500, target - now)));
  }
}

/** Geri yükleme veya elle yenileme sürerken otomatik tur bekler. */
function isBlocked(): boolean {
  return (
    isManualRunning() ||
    Boolean((globalThis as { __vsftradeSyncPaused?: boolean }).__vsftradeSyncPaused)
  );
}

async function buildItems(): Promise<Item[]> {
  const { specs, startMs } = await buildSeriesList();
  // US-161: Yahoo serileri art arda dizilmez, diğer sağlayıcılarla turun içine serpiştirilir
  const isYahoo = (spec: (typeof specs)[number]) => spec.candidates[0].source === "YAHOO";
  const groups = [specs.filter(isYahoo), specs.filter((s) => !isYahoo(s))];
  const spread = groups
    .flatMap((group) => group.map((spec, i) => ({ spec, at: (i + 0.5) / group.length })))
    .sort((a, b) => a.at - b.at);
  return [
    ...spread.map(({ spec }): Item => ({ kind: "series", spec, startMs })),
    { kind: "onchain", asset: "BTC" },
    { kind: "onchain", asset: "ETH" },
  ];
}

interface RoundStats {
  synced: number;
  full: number;
  closed: number;
  failed: number;
}

async function runItem(item: Item, catchUp: boolean, stats: RoundStats): Promise<void> {
  if (item.kind === "onchain") {
    const key = `onchain:${item.asset}`;
    if (isCooling("COINMETRICS")) return;
    try {
      const result = await withSeriesLock(key, () => syncOnChainAsset(item.asset));
      state.failed.delete(key);
      stats.synced++;
      if (result.upsertedDays > 0) state.onchainVersion = state.dataVersion = Date.now();
    } catch (err) {
      state.failed.set(key, err instanceof Error ? err.message.slice(0, 200) : String(err));
      stats.failed++;
    }
    return;
  }

  const { spec, startMs } = item;
  const symbol = spec.symbol;
  const records = await prisma.marketDataSync.findMany({
    where: { symbol, timeframe: "1d" },
    select: { source: true, baseAsset: true },
  });
  const candidate =
    spec.candidates.find((c) => records.some((r) => r.source === c.source)) ?? spec.candidates[0];
  // Sağlayıcı beklemedeyse ısrar edilmez
  if (isCooling(PROVIDER_OF_SOURCE[candidate.source])) return;

  if (candidate.source === "YAHOO" && (state.closed.get(symbol) ?? 0) > Date.now()) {
    // Kapalı piyasa: istek yok, seri güncel sayılır
    await prisma.marketDataSync.updateMany({
      where: { symbol, timeframe: "1d", source: "YAHOO", status: "SYNCED" },
      data: { lastSyncedAt: new Date() },
    });
    stats.closed++;
    state.dataVersion = Date.now();
    return;
  }

  const today = new Date().toISOString().slice(0, 10);
  const full =
    catchUp || state.fullDay.get(symbol) !== today || (await hasNewPeriod(symbol, candidate.source));
  const result = await syncSeries(spec, startMs, full ? "full" : "tick");
  if (!result.ok) {
    state.failed.set(symbol, result.error ?? "error");
    stats.failed++;
    return;
  }
  state.failed.delete(symbol);
  if (full) {
    state.fullDay.set(symbol, today);
    stats.full++;
  }
  stats.synced++;
  state.dataVersion = Date.now();

  if (result.source === "YAHOO") {
    const providerSymbol =
      records.find((r) => r.source === "YAHOO")?.baseAsset ?? candidate.providerSymbol;
    const session = marketSessions.get(providerSymbol);
    const next = session ? nextFetchAfter(Date.now(), session) : 0;
    if (next) state.closed.set(symbol, next);
    else state.closed.delete(symbol);
  }
}

async function runPriority(stats: RoundStats): Promise<void> {
  const symbols = Array.from(state.priority);
  state.priority.clear();
  const items = await buildItems();
  for (const item of items) {
    if (item.kind !== "series" || !symbols.includes(item.spec.symbol)) continue;
    state.closed.delete(item.spec.symbol);
    await runItem(item, true, stats);
    state.lastBeat = Date.now();
  }
}

/** `target` anına kadar bekler; arada öncelikli seri istenirse hemen çeker. */
async function waitServingPriority(target: number, stats: RoundStats): Promise<boolean> {
  for (;;) {
    if (await waitUntil(target, isBlocked, () => state.priority.size > 0)) return true;
    if (state.priority.size === 0) return false;
    try {
      await runPriority(stats);
    } catch {
      stats.failed++;
    }
    if (Date.now() >= target) return false;
  }
}

async function loop(): Promise<void> {
  let catchUp = true;
  state.lastBeat = Date.now();
  for (;;) {
    let items: Item[];
    try {
      await waitUntil(Date.now(), isBlocked);
      items = await buildItems();
    } catch {
      // DB henüz hazır değil: sessizce yeniden dene
      await sleep(10000);
      continue;
    }
    state.seriesCount = items.length;
    state.catchingUp = catchUp;
    const roundStart = Date.now();
    state.roundStartedAt = roundStart;
    state.nextRoundAt = catchUp ? null : roundStart + ROUND_MS;
    const slot = ROUND_MS / Math.max(1, items.length);
    const stats: RoundStats = { synced: 0, full: 0, closed: 0, failed: 0 };
    let woke = false;

    for (let i = 0; i < items.length; i++) {
      const at = catchUp ? Date.now() + 300 + Math.random() * 500 : roundStart + i * slot;
      if (await waitServingPriority(at, stats)) {
        woke = true;
        break;
      }
      try {
        await runItem(items[i], catchUp, stats);
      } catch {
        stats.failed++;
      }
      state.lastBeat = Date.now();
    }

    if (!woke) {
      state.roundFinishedAt = Date.now();
      console.log(
        `[auto-sync] ${catchUp ? "catch-up" : "round"}: ${stats.synced} synced (${stats.full} full), ${stats.closed} closed, ${stats.failed} failed, ${Math.round((Date.now() - roundStart) / 1000)}s`
      );
      if (catchUp) state.nextRoundAt = Date.now();
      else woke = await waitServingPriority(roundStart + ROUND_MS, stats);
    }
    catchUp = woke;
  }
}

export function startAutoSync(): void {
  if (state.started) return;
  state.started = true;
  state.enabled = !/^(0|false|off)$/i.test(process.env.AUTO_SYNC_ENABLED ?? "");
  if (!state.enabled) return;
  state.catchingUp = true;
  // Sunucu açılışını bekletmez
  setTimeout(() => void loop(), 3000);
}

export function autoSyncStatus() {
  const iso = (ms: number | null) => (ms ? new Date(ms).toISOString() : null);
  const now = Date.now();
  return {
    enabled: state.enabled,
    intervalMinutes: ROUND_MS / 60000,
    catchingUp: state.catchingUp,
    seriesCount: state.seriesCount,
    roundStartedAt: iso(state.roundStartedAt),
    roundFinishedAt: iso(state.roundFinishedAt),
    nextRoundAt: iso(state.nextRoundAt),
    dataVersion: state.dataVersion,
    onchainVersion: state.onchainVersion,
    providers: providerSnapshot(),
    closedMarkets: Array.from(state.closed.entries())
      .filter(([, until]) => until > now)
      .map(([symbol, until]) => ({ symbol, until: iso(until) })),
    failedSeries: Array.from(state.failed.entries()).map(([symbol, error]) => ({ symbol, error })),
  };
}
