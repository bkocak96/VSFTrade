/**
 * US-218: Saf risk hesapları. Ağ, DB, tarih saati ve rastgele kaynak kullanmaz;
 * aynı girdi aynı sonucu verir. Bütün tutarlar USD, bütün oranlar 1 = %100.
 */
import { BOOTSTRAP, RISK_WINDOWS } from "./risk-config";

export interface DailySeries {
  dates: string[];
  closes: number[];
}

export interface RiskAsset {
  key: string;
  label: string;
  isCash: boolean;
  /** true = USD nakit / sabit coin: getirisi her gün 0, serisi gerekmez. */
  constant: boolean;
  /** USD cinsinden günlük kapanışlar; null = seri yok. */
  series: DailySeries | null;
}

export interface RiskPosition {
  key: string;
  valueUsd: number;
}

interface GridAsset {
  asset: RiskAsset;
  /** Izgaradaki her güne ait fiyat (eksik gün ileri taşınır); seri öncesi NaN. */
  prices: Float64Array;
  returns: Float64Array;
  /** Serinin ilk ve son tarihi; seri yoksa null. */
  first: string | null;
  last: string | null;
}

export interface Market {
  days: string[];
  assets: Map<string, GridAsset>;
  btc: GridAsset;
}

const DAY_MS = 86400000;

export function addDays(date: string, days: number): string {
  return new Date(Date.parse(`${date}T00:00:00Z`) + days * DAY_MS).toISOString().slice(0, 10);
}

function toGrid(asset: RiskAsset, days: string[]): GridAsset {
  const n = days.length;
  const prices = new Float64Array(n).fill(NaN);
  const returns = new Float64Array(n).fill(NaN);
  const series = asset.series;
  if (asset.constant) {
    prices.fill(1);
  } else if (series) {
    let j = 0;
    let last = NaN;
    for (let i = 0; i < n; i++) {
      while (j < series.dates.length && series.dates[j] <= days[i]) {
        if (series.closes[j] > 0) last = series.closes[j];
        j++;
      }
      prices[i] = last;
    }
  }
  for (let i = 1; i < n; i++) returns[i] = prices[i] / prices[i - 1] - 1;
  return {
    asset,
    prices,
    returns,
    first: asset.constant ? days[0] : series?.dates[0] ?? null,
    last: asset.constant ? days[n - 1] : series?.dates[series.dates.length - 1] ?? null,
  };
}

/** Takvim günü ızgarası BTC serisinin ilk ve son günü arasıdır. */
export function buildMarket(btc: DailySeries, assets: RiskAsset[]): Market {
  const days: string[] = [];
  const end = btc.dates[btc.dates.length - 1];
  for (let d = btc.dates[0]; d <= end; d = addDays(d, 1)) days.push(d);
  return {
    days,
    assets: new Map(assets.map((a) => [a.key, toGrid(a, days)])),
    btc: toGrid({ key: "BTC", label: "BTC", isCash: false, constant: false, series: btc }, days),
  };
}

export function hasData(market: Market, key: string): boolean {
  const g = market.assets.get(key);
  return !!g && g.first !== null;
}

/** Serisi olan pozisyonlar; ağırlıklar bunların toplamına göre. */
function covered(market: Market, positions: RiskPosition[]) {
  const list = positions.filter((p) => p.valueUsd > 0 && hasData(market, p.key));
  const total = list.reduce((s, p) => s + p.valueUsd, 0);
  return { total, list: list.map((p) => ({ g: market.assets.get(p.key)!, w: p.valueUsd / total })) };
}

/**
 * Sabit ağırlıklı (her gün dengelenen) portföy getirisi. O gün henüz verisi
 * olmayan varlığın ağırlığı verisi olanlara orantılı dağıtılır.
 */
export function portfolioReturns(market: Market, positions: RiskPosition[], from: number): number[] {
  const { list } = covered(market, positions);
  const out: number[] = [];
  for (let i = Math.max(1, from); i < market.days.length; i++) {
    let sum = 0;
    let weight = 0;
    for (const { g, w } of list) {
      const r = g.returns[i];
      if (!Number.isNaN(r)) {
        sum += w * r;
        weight += w;
      }
    }
    if (weight > 0) out.push(sum / weight);
  }
  return out;
}

export function mean(values: ArrayLike<number>): number {
  let s = 0;
  for (let i = 0; i < values.length; i++) s += values[i];
  return values.length ? s / values.length : 0;
}

export function annualVolatility(returns: number[]): number {
  if (returns.length < 2) return 0;
  const m = mean(returns);
  const variance = returns.reduce((s, r) => s + (r - m) ** 2, 0) / (returns.length - 1);
  return Math.sqrt(variance * 365);
}

/** Tepeden dibe en büyük düşüş, pozitif oran. */
export function maxDrawdown(returns: ArrayLike<number>): number {
  let value = 1;
  let peak = 1;
  let worst = 0;
  for (let i = 0; i < returns.length; i++) {
    value *= 1 + returns[i];
    if (value > peak) peak = value;
    const dd = 1 - value / peak;
    if (dd > worst) worst = dd;
  }
  return worst;
}

/** Sondan geriye 7'şer günlük getiriler (kripto/hisse gün farkını yumuşatır). */
function weekly(g: GridAsset, windowDays: number): number[] {
  const out: number[] = [];
  const end = g.prices.length - 1;
  for (let i = end; i - 7 >= 0 && end - i + 7 <= windowDays; i -= 7) {
    out.push(g.prices[i] / g.prices[i - 7] - 1);
  }
  return out;
}

function paired(a: number[], b: number[], keep: (y: number) => boolean = () => true) {
  const x: number[] = [];
  const y: number[] = [];
  for (let i = 0; i < Math.min(a.length, b.length); i++) {
    if (Number.isNaN(a[i]) || Number.isNaN(b[i]) || !keep(b[i])) continue;
    x.push(a[i]);
    y.push(b[i]);
  }
  const mx = mean(x);
  const my = mean(y);
  let cov = 0;
  let vx = 0;
  let vy = 0;
  for (let i = 0; i < x.length; i++) {
    cov += (x[i] - mx) * (y[i] - my);
    vx += (x[i] - mx) ** 2;
    vy += (y[i] - my) ** 2;
  }
  return { n: x.length, cov, vx, vy };
}

export interface AssetBeta {
  /** Bütün haftalar (yukarı şokta kullanılır). */
  all: number | null;
  /** Yalnız BTC'nin düştüğü haftalar (düşüş şokunda ve göstergede). */
  down: number | null;
}

/** İlk fiyatı son 1 yılın içinde olan varlık. */
export function isShortHistory(market: Market, key: string): boolean {
  const g = market.assets.get(key);
  if (!g || g.first === null || g.asset.constant) return false;
  return g.first > addDays(market.days[market.days.length - 1], -RISK_WINDOWS.shortHistoryDays);
}

export function assetBeta(market: Market, key: string): AssetBeta {
  const g = market.assets.get(key);
  if (!g || g.first === null) return { all: null, down: null };
  // Nakit BTC'yi izlemez kabul edilir (EUR/TRY kur hareketi beta sayılmaz)
  if (g.asset.isCash) return { all: 0, down: 0 };
  // 1 yıldan kısa geçmişle beta tahmini yapılmaz
  if (isShortHistory(market, key)) return { all: null, down: null };
  const a = weekly(g, RISK_WINDOWS.betaDays);
  const b = weekly(market.btc, RISK_WINDOWS.betaDays);
  const all = paired(a, b);
  const down = paired(a, b, (y) => y < 0);
  return {
    all: all.n >= RISK_WINDOWS.minWeeks && all.vy > 0 ? all.cov / all.vy : null,
    down: down.n >= RISK_WINDOWS.minDownWeeks && down.vy > 0 ? down.cov / down.vy : null,
  };
}

export function correlation(market: Market, a: string, b: string): number | null {
  const x = market.assets.get(a);
  const y = market.assets.get(b);
  if (!x || !y || x.first === null || y.first === null) return null;
  const p = paired(weekly(x, RISK_WINDOWS.correlationDays), weekly(y, RISK_WINDOWS.correlationDays));
  if (p.n < RISK_WINDOWS.minWeeks || p.vx === 0 || p.vy === 0) return null;
  return p.cov / Math.sqrt(p.vx * p.vy);
}

export interface MirrorResult {
  totalUsd: number;
  /** Serisi olan kısmın toplam değere oranı. */
  coverage: number;
  largest: { key: string; share: number } | null;
  top3: { keys: string[]; share: number };
  cashShare: number;
  volatility: number | null;
  volatilityRange: [string, string] | null;
  drawdown: number | null;
  drawdownRange: [string, string] | null;
  beta: number | null;
  /** Betası hesaplanabilen kısmın oranı (serisi olanlar içinde). */
  betaCoverage: number;
  correlation: number | null;
  correlationKeys: string[];
  correlationMatrix: (number | null)[][];
  shortShare: number;
  shortKeys: string[];
  missingKeys: string[];
}

function rangeFrom(market: Market, positions: RiskPosition[], windowDays: number) {
  const end = market.days.length - 1;
  const earliest = covered(market, positions).list.reduce(
    (min, { g }) => (g.first! < min ? g.first! : min),
    market.days[end]
  );
  let from = Math.max(1, end - windowDays + 1);
  while (from < end && market.days[from] <= earliest) from++;
  return from;
}

export function computeMirror(market: Market, positions: RiskPosition[]): MirrorResult {
  const held = positions.filter((p) => p.valueUsd > 0);
  const total = held.reduce((s, p) => s + p.valueUsd, 0);
  const share = (v: number) => (total > 0 ? v / total : 0);
  const isCash = (key: string) => !!market.assets.get(key)?.asset.isCash;
  const risky = held.filter((p) => !isCash(p.key)).sort((a, b) => b.valueUsd - a.valueUsd);
  const cov = covered(market, positions);
  const has = cov.total > 0;

  const volFrom = rangeFrom(market, positions, RISK_WINDOWS.volatilityDays);
  const ddFrom = rangeFrom(market, positions, RISK_WINDOWS.drawdownDays);
  const last = market.days[market.days.length - 1];

  let beta = 0;
  let betaWeight = 0;
  for (const { g, w } of cov.list) {
    const b = assetBeta(market, g.asset.key).down;
    if (b !== null) {
      beta += w * b;
      betaWeight += w;
    }
  }

  let corrSum = 0;
  let corrWeight = 0;
  for (let i = 0; i < risky.length; i++) {
    for (let j = i + 1; j < risky.length; j++) {
      const c = correlation(market, risky[i].key, risky[j].key);
      if (c === null) continue;
      const w = risky[i].valueUsd * risky[j].valueUsd;
      corrSum += c * w;
      corrWeight += w;
    }
  }
  const correlationKeys = risky
    .filter((p) => hasData(market, p.key))
    .slice(0, RISK_WINDOWS.correlationAssets)
    .map((p) => p.key);

  const short = risky.filter((p) => isShortHistory(market, p.key));
  const top = risky.slice(0, 3);

  return {
    totalUsd: total,
    coverage: share(cov.total),
    largest: risky.length ? { key: risky[0].key, share: share(risky[0].valueUsd) } : null,
    top3: { keys: top.map((p) => p.key), share: share(top.reduce((s, p) => s + p.valueUsd, 0)) },
    cashShare: share(held.filter((p) => isCash(p.key)).reduce((s, p) => s + p.valueUsd, 0)),
    volatility: has ? annualVolatility(portfolioReturns(market, positions, volFrom)) : null,
    volatilityRange: has ? [market.days[volFrom], last] : null,
    drawdown: has ? maxDrawdown(portfolioReturns(market, positions, ddFrom)) : null,
    drawdownRange: has ? [market.days[ddFrom], last] : null,
    beta: betaWeight > 0 ? beta / betaWeight : null,
    betaCoverage: betaWeight,
    correlation: corrWeight > 0 ? corrSum / corrWeight : null,
    correlationKeys,
    correlationMatrix: correlationKeys.map((a) =>
      correlationKeys.map((b) => (a === b ? 1 : correlation(market, a, b)))
    ),
    shortShare: share(short.reduce((s, p) => s + p.valueUsd, 0)),
    shortKeys: short.map((p) => p.key),
    missingKeys: held.filter((p) => !hasData(market, p.key)).map((p) => p.key),
  };
}

/* ---------------- Şok senaryoları ---------------- */

/** İki tarih arasındaki değişim; dönemin tamamı seride yoksa null. */
export function historicalChange(market: Market, key: string, start: string, end: string): number | null {
  const g = key === "BTC" ? market.btc : market.assets.get(key);
  if (!g) return null;
  if (g.asset.constant) return 0;
  if (!g.first || !g.last || g.first > start || g.last < addDays(end, -7)) return null;
  const i = market.days.indexOf(start);
  const j = market.days.indexOf(end);
  if (i < 0 || j < 0) return null;
  return g.prices[j] / g.prices[i] - 1;
}

/** BTC şokunun varlığa yansıması (tahmin); beta yoksa null. */
export function betaChange(market: Market, key: string, btcChange: number): number | null {
  const g = market.assets.get(key);
  if (!g) return null;
  if (g.asset.constant || g.asset.isCash) return 0;
  const beta = assetBeta(market, key);
  const value = btcChange < 0 ? beta.down : beta.all;
  return value === null ? null : Math.max(-1, value * btcChange);
}

export interface ShockRow {
  key: string;
  valueUsd: number;
  change: number | null;
  /** Sonucu hesaplanan kısmın değerine göre katkı. */
  contribution: number | null;
}

export interface ShockResult {
  rows: ShockRow[];
  /** Sonucu hesaplanabilen kısmın önceki ve sonraki değeri. */
  beforeUsd: number;
  afterUsd: number;
  change: number | null;
  /** Eski değere dönmek için gereken yükseliş; değer sıfırlanırsa null. */
  recovery: number | null;
  coverage: number;
}

export function computeShock(
  positions: RiskPosition[],
  changeOf: (key: string) => number | null
): ShockResult {
  const held = positions.filter((p) => p.valueUsd > 0);
  const total = held.reduce((s, p) => s + p.valueUsd, 0);
  const changes = held.map((p) => ({ ...p, change: changeOf(p.key) }));
  const before = changes.reduce((s, p) => s + (p.change === null ? 0 : p.valueUsd), 0);
  const after = changes.reduce((s, p) => s + (p.change === null ? 0 : p.valueUsd * (1 + p.change)), 0);
  return {
    rows: changes
      .map((p) => ({
        ...p,
        contribution: p.change === null || before <= 0 ? null : (p.valueUsd * p.change) / before,
      }))
      .sort((a, b) => b.valueUsd - a.valueUsd),
    beforeUsd: before,
    afterUsd: after,
    change: before > 0 ? after / before - 1 : null,
    recovery: before > 0 && after > 0 ? Math.max(0, before / after - 1) : null,
    coverage: total > 0 ? before / total : 0,
  };
}

/* ---------------- Gelecek aralığı ---------------- */

export interface CommonHistory {
  returns: number[];
  range: [string, string] | null;
  /** Ortak geçmişi en çok kısaltan varlık. */
  limitingKey: string | null;
}

/** Hesaba giren bütün varlıkların birlikte verisi olduğu dönem (en çok son `maxHistoryDays`). */
export function commonHistory(market: Market, positions: RiskPosition[]): CommonHistory {
  const { list } = covered(market, positions);
  if (!list.length) return { returns: [], range: null, limitingKey: null };
  let first = market.days[0];
  let limitingKey: string | null = null;
  for (const { g } of list) {
    if (!g.asset.constant && g.first! > first) {
      first = g.first!;
      limitingKey = g.asset.key;
    }
  }
  let from = Math.max(1, market.days.length - BOOTSTRAP.maxHistoryDays);
  while (from < market.days.length && market.days[from] <= first) from++;
  const last = market.days[market.days.length - 1];
  return {
    returns: portfolioReturns(market, positions, from),
    range: from < market.days.length ? [market.days[from], last] : null,
    limitingKey,
  };
}

export interface FutureParams {
  start: number;
  monthly: number;
  years: number;
  /** Yıllık masraf, 0.01 = %1 */
  fee: number;
  /** true = geçmişin ortalama günlük log getirisi sıfırlanır. */
  cautious: boolean;
  trials?: number;
  blockDays?: number;
  seed?: number;
}

export interface FutureResult {
  /** Ay sonu noktaları; 0. eleman başlangıç. */
  p10: number[];
  p50: number[];
  p90: number[];
  invested: number[];
  /** Yatırılan toplamın altında biten deneme oranı. */
  belowInvested: number;
  /** Yol boyunca en büyük düşüşün ortancası (para girişleri hariç). */
  medianDrawdown: number;
}

function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function percentile(sorted: ArrayLike<number>, q: number): number {
  const pos = (sorted.length - 1) * q;
  const lo = Math.floor(pos);
  const hi = Math.ceil(pos);
  return sorted[lo] + (sorted[hi] - sorted[lo]) * (pos - lo);
}

/**
 * Dairesel blok bootstrap. Portföy getirisi günlük örneklendiği için varlıklar
 * birlikte taşınır. `step` ile parça parça çalışır (arayüz donmaz).
 */
export function createBootstrap(history: number[], params: FutureParams) {
  const trials = params.trials ?? BOOTSTRAP.trials;
  const block = params.blockDays ?? BOOTSTRAP.blockDays;
  const random = mulberry32(params.seed ?? BOOTSTRAP.seed);
  const n = history.length;
  const gross = Float64Array.from(history, (r) => Math.max(1e-9, 1 + r));
  const drift = params.cautious ? mean(gross.map(Math.log)) : 0;
  const scale = Math.exp(-drift);
  const feeFactor = Math.pow(1 - params.fee, 1 / 365);
  const factors = gross.map((g) => g * scale * feeFactor);
  const months = params.years * 12;
  const monthEnd = Array.from({ length: months }, (_, m) => Math.floor(((m + 1) * 365) / 12));
  const paths = Array.from({ length: months + 1 }, () => new Float64Array(trials));
  const drawdowns = new Float64Array(trials);
  const totalInvested = params.start + params.monthly * months;
  let done = 0;
  let below = 0;

  function run(trial: number) {
    let value = params.start;
    let unit = 1;
    let peak = 1;
    let worst = 0;
    let month = 0;
    let cursor = 0;
    paths[0][trial] = value;
    for (let day = 0; month < months; day++) {
      if (day % block === 0) cursor = Math.floor(random() * n);
      const f = factors[cursor];
      cursor = cursor + 1 === n ? 0 : cursor + 1;
      value *= f;
      unit *= f;
      if (unit > peak) peak = unit;
      else if (1 - unit / peak > worst) worst = 1 - unit / peak;
      if (day + 1 === monthEnd[month]) {
        value += params.monthly;
        paths[++month][trial] = value;
      }
    }
    drawdowns[trial] = worst;
    if (value < totalInvested - 1e-9) below++;
  }

  return {
    step(count: number): boolean {
      const end = Math.min(trials, done + count);
      while (done < end) run(done++);
      return done >= trials;
    },
    result(): FutureResult {
      const sorted = paths.map((p) => Float64Array.from(p).sort());
      return {
        p10: sorted.map((p) => percentile(p, 0.1)),
        p50: sorted.map((p) => percentile(p, 0.5)),
        p90: sorted.map((p) => percentile(p, 0.9)),
        invested: paths.map((_, m) => params.start + params.monthly * m),
        belowInvested: below / trials,
        medianDrawdown: percentile(Float64Array.from(drawdowns).sort(), 0.5),
      };
    },
  };
}
