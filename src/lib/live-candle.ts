/**
 * US-238: Binance herkese açık kline yayınından canlı mum (saf hesaplar).
 * Yalnızca ekranda gösterilir; veritabanına yazılmaz.
 */
export interface LiveCandle {
  time: number;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
  isClosed: boolean;
}

const DAY = 86400;
const TWO_WEEKS = 14 * DAY;
/** UTC Pazartesi 1970-01-05; reconcile-live-candles.ts ile aynı hiza */
const MONDAY_EPOCH = 4 * DAY;

export function liveLegs(symbol: string): string[] {
  return symbol === "ETHBTC" ? ["ETHUSDT", "BTCUSDT"] : [symbol];
}

/** Aynı bağlantıda sürekli akan nabız yayını: sakin coin kopma sayılmaz */
export const HEARTBEAT_STREAM = "btcusdt@miniTicker";
export const LIVE_WS_URL = `wss://data-stream.binance.vision/stream?streams=${HEARTBEAT_STREAM}`;

/** 2W Binance'ta yok: 1W'den üretilir. `1M` büyük harfle kalır. */
export function liveInterval(timeframe: string): string {
  return timeframe === "2w" ? "1w" : timeframe;
}

export function liveStreams(symbol: string, timeframe: string): string[] {
  const interval = liveInterval(timeframe);
  return liveLegs(symbol).map((leg) => `${leg.toLowerCase()}@kline_${interval}`);
}

/** İlk değer için tek seferlik okuma; yanıt: [[açılış zamanı, o, h, l, c, v, ...]] */
export function liveSeedUrl(leg: string, timeframe: string): string {
  return `https://data-api.binance.vision/api/v3/klines?symbol=${encodeURIComponent(
    leg
  )}&interval=${liveInterval(timeframe)}&limit=1`;
}

function toCandle(values: unknown[], isClosed: boolean): LiveCandle | null {
  const [openMs, open, high, low, close, volume] = values.map(Number);
  const candle = { time: Math.floor(openMs / 1000), open, high, low, close, volume, isClosed };
  const prices = [candle.time, open, high, low, close];
  return prices.every((v) => Number.isFinite(v) && v > 0) ? candle : null;
}

export function parseSeedKline(rows: unknown): LiveCandle | null {
  const row = Array.isArray(rows) ? rows[rows.length - 1] : null;
  return Array.isArray(row) ? toCandle(row, false) : null;
}

/** `data` alanındaki kline olayı; başka mesajlarda null */
export function parseKlineEvent(
  data: unknown
): { symbol: string; interval: string; candle: LiveCandle } | null {
  const k = (data as { k?: Record<string, unknown> } | undefined)?.k;
  if (!k || typeof k.s !== "string" || typeof k.i !== "string") return null;
  const candle = toCandle([k.t, k.o, k.h, k.l, k.c, k.v], k.x === true);
  return candle ? { symbol: k.s, interval: k.i, candle } : null;
}

export function twoWeekStart(time: number): number {
  return Math.floor((time - MONDAY_EPOCH) / TWO_WEEKS) * TWO_WEEKS + MONDAY_EPOCH;
}

/**
 * Haftalık mumu 2W kovasına işler. `base` aynı kovanın bilinen mumudur (DB veya önceki yayın);
 * kovanın ikinci haftasında `base` yoksa açılış bilinemez, null döner.
 */
export function foldTwoWeek(base: LiveCandle | null, week: LiveCandle): LiveCandle | null {
  const start = twoWeekStart(week.time);
  const secondWeek = week.time !== start;
  const isClosed = secondWeek && week.isClosed;
  if (base?.time === start) {
    return {
      time: start,
      open: base.open,
      high: Math.max(base.high, week.high),
      low: Math.min(base.low, week.low),
      close: week.close,
      volume: secondWeek ? Math.max(base.volume, week.volume) : week.volume,
      isClosed,
    };
  }
  return secondWeek ? null : { ...week, isClosed };
}

/** /api/crypto-charts/candles içindeki ETHBTC türetmesiyle aynı */
export function deriveEthBtc(eth: LiveCandle, btc: LiveCandle): LiveCandle | null {
  if (eth.time !== btc.time || btc.open <= 0 || btc.high <= 0 || btc.low <= 0 || btc.close <= 0) {
    return null;
  }
  const open = +(eth.open / btc.open).toFixed(6);
  const close = +(eth.close / btc.close).toFixed(6);
  const rHigh = eth.high / btc.high;
  const rLow = eth.low / btc.low;
  return {
    time: eth.time,
    open,
    high: +Math.max(open, close, rHigh, rLow).toFixed(6),
    low: +Math.min(open, close, rHigh, rLow).toFixed(6),
    close,
    volume: eth.volume,
    isClosed: eth.isClosed && btc.isClosed,
  };
}

function nextOpenTime(time: number, timeframe: string): number {
  if (timeframe === "1M") {
    const d = new Date(time * 1000);
    return Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 1) / 1000;
  }
  const spans: Record<string, number> = {
    "12h": DAY / 2,
    "1d": DAY,
    "3d": 3 * DAY,
    "1w": 7 * DAY,
    "2w": TWO_WEEKS,
  };
  return time + spans[timeframe];
}

/**
 * Canlı mumu dizinin sonuna işler (diziyi değiştirir). Eksik mum varsa "gap" döner
 * ve hiçbir şey eklemez; diziden eski mum "stale" olarak atlanır.
 */
export function applyLiveCandle(
  rows: LiveCandle[],
  candle: LiveCandle,
  timeframe: string
): "updated" | "appended" | "gap" | "stale" {
  const last = rows[rows.length - 1];
  if (!last || candle.time < last.time) return "stale";
  if (candle.time === last.time) {
    rows[rows.length - 1] = candle;
    return "updated";
  }
  if (candle.time !== nextOpenTime(last.time, timeframe)) return "gap";
  rows.push(candle);
  return "appended";
}
