import { prisma } from "@/lib/prisma";

export interface SimpleCandle {
  openTime: Date;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
}

export interface SwingPivot {
  index: number;
  openTime: string;
  price: number;
  type: "HIGH" | "LOW";
}

export interface MondayRangeInfo {
  mondayDate: string | null;
  mondayHigh: number;
  mondayLow: number;
  mondayEq: number;
  devBelow114: number;
  devBelow214: number;
  devAbove114: number;
  devAbove214: number;
  dayOfWeek: string;
  isTueThuWindow: boolean;
  mondaySweepSide: "LOW_SWEPT" | "HIGH_SWEPT" | "NONE";
  mondayReclaimed: boolean;
  mondayDevRatio?: number;
  prevWeekSweepSide: "PWL_SWEPT" | "PWH_SWEPT" | "NONE";
  prevWeekReclaimed: boolean;
}

export interface LogRangeInfo {
  rangeLow: number;
  rangeHigh: number;
  rangeEq: number;
  rangePos: number;
  rangeQuarter:
    | "DISCOUNT_Q1_0_25"
    | "EQUILIBRIUM_BELOW_Q2_25_50"
    | "EQUILIBRIUM_ABOVE_Q3_50_75"
    | "PREMIUM_Q4_75_100";
  deviationBelowLow: boolean;
  deviationAboveHigh: boolean;
  reclaimedInsideRange: boolean;
}

export interface LogFibLevels {
  anchorLow: number;
  anchorHigh: number;
  legDirection: "BULLISH" | "BEARISH";
  fib0382: number;
  fib0500: number;
  fib0618: number;
  fib0660: number;
  fib0705: number;
  fib0786: number;
  ext1272: number;
  ext1618: number;
}

export interface StrategyCandidateSetup {
  direction: "LONG" | "SHORT";
  marketTrend: "BULLISH" | "BEARISH" | "RANGE_NEUTRAL";
  htfTrend: "BULLISH" | "BEARISH" | "RANGE_NEUTRAL";
  trendAlignment: "WITH_TREND" | "COUNTER_TREND" | "RANGE_NEUTRAL";
  htfPoiType: string;
  rangeQuarter: string;
  retracementMode: string;
  msbBreakType: string;
  confirmationType: string;
  entryMode: string;
  entryPrice: number;
  slPrice: number;
  tp1Price: number | null;
  tp2Price: number | null;
  tp3Price: number | null;
  tpPrice: number;
  stopDistancePct: number;
  plannedRR: number;
  triggerRule: string;
}

export interface StrategyLiveEvaluation {
  strategyCode: string;
  strategyName: string;
  htfTimeframe: string;
  ltfTimeframe: string;
  mltfTimeframe: string;
  status: "ELIGIBLE" | "WAITING";
  reason: string;
  checklist: Record<string, boolean | string | number>;
  candidateSetup: StrategyCandidateSetup | null;
}

export interface SymbolPaTelemetry {
  symbol: string;
  asOfUtc: string;
  currentPrice: number;
  session: string;
  dayOfWeek: string;
  YO: number;
  MO: number;
  WO: number;
  DO: number;
  PWH: number;
  PWL: number;
  PDH: number;
  PDL: number;
  aboveYO: boolean;
  aboveMO: boolean;
  aboveWO: boolean;
  aboveDO: boolean;
  mondayRange: MondayRangeInfo;
  rangeLow: number;
  rangeHigh: number;
  rangeEq: number;
  rangePos: number;
  rangeQuarter:
    | "DISCOUNT_Q1_0_25"
    | "EQUILIBRIUM_BELOW_Q2_25_50"
    | "EQUILIBRIUM_ABOVE_Q3_50_75"
    | "PREMIUM_Q4_75_100";
  range1d: LogRangeInfo;
  range4h: LogRangeInfo;
  range1h: LogRangeInfo;
  htfTrend1d: "BULLISH" | "BEARISH" | "RANGE_NEUTRAL";
  htfTrend4h: "BULLISH" | "BEARISH" | "RANGE_NEUTRAL";
  htfTrend1h: "BULLISH" | "BEARISH" | "RANGE_NEUTRAL";
  ltfTrend15m: "BULLISH" | "BEARISH" | "RANGE_NEUTRAL";
  msbBreakType: "BODY_CLOSE_INVALIDATION" | "WICK_ONLY_SWEEP" | "NONE";
  reclaimDepth: number;
  sweepDepthPct15m: number;
  sma50_1d: number;
  sma200_1d: number;
  sma100_4h: number;
  sma50_1h: number;
  logFib4h: LogFibLevels;
  logFib1d: LogFibLevels;
  srGapPct: number;
  isTightSrFlip: boolean;
  nearestSrLevel: number;
  rsi14_4h: number;
  rsi14_1h: number;
  rsi14_15m: number;
  rsiDivergence: "BULLISH_DIV" | "BEARISH_DIV" | "NONE";
  pois: {
    untestedObCount: number;
    nearestBullishOb: { low: number; high: number; eq: number } | null;
    nearestBearishOb: { low: number; high: number; eq: number } | null;
    activeFvgCount: number;
    nearestBullishFvg: { low: number; high: number; eq: number } | null;
    nearestBearishFvg: { low: number; high: number; eq: number } | null;
    icZone1h: { low: number; high: number; eq: number } | null;
    eqhClusterPrice: number | null;
    eqlClusterPrice: number | null;
    sfpDetected15m: "BULLISH_SFP" | "BEARISH_SFP" | "NONE";
    sfpConfirmationBarClosed: boolean;
    fakeMsbDetected15m: "BULLISH_TRAP_REVERSAL" | "BEARISH_TRAP_REVERSAL" | "NONE";
    sweepDepthPct15m: number;
  };
  strategyEvaluations: StrategyLiveEvaluation[];
}

function roundPrice(symbol: string, val: number): number {
  if (!Number.isFinite(val)) return 0;
  const s = symbol.toUpperCase();
  if (s === "EURUSD") return Number(val.toFixed(5));
  return Number(val.toFixed(2));
}

function round2(val: number): number {
  return Number.isFinite(val) ? Math.round(val * 100) / 100 : 0;
}

function getDayOfWeekLabel(d: Date): string {
  const days = ["SUN", "MON", "TUE", "WED", "THU", "FRI", "SAT"];
  return days[d.getUTCDay()] || "MON";
}

function getSessionLabel(d: Date): string {
  const h = d.getUTCHours();
  if (h >= 0 && h < 7) return "ASIA";
  if (h >= 7 && h < 12) return "LONDON";
  if (h >= 12 && h < 17) return "NY_AM";
  return "NY_PM";
}

function computeSma(candles: SimpleCandle[], period: number): number {
  if (candles.length === 0) return 0;
  const slice = candles.slice(-period);
  const sum = slice.reduce((acc, c) => acc + c.close, 0);
  return sum / slice.length;
}

function computeRsi(candles: SimpleCandle[], period = 14): number {
  if (candles.length <= period) return 50;
  let gains = 0;
  let losses = 0;
  const start = candles.length - period - 1;
  for (let i = start + 1; i < candles.length; i++) {
    const diff = candles[i].close - candles[i - 1].close;
    if (diff >= 0) gains += diff;
    else losses += Math.abs(diff);
  }
  const avgGain = gains / period;
  const avgLoss = losses / period;
  if (avgLoss === 0) return 100;
  const rs = avgGain / avgLoss;
  return round2(100 - 100 / (1 + rs));
}

/**
 * 4-Candle Rule (2 left + 2 right) Swing High / Swing Low detector
 */
export function detectSwingPivots4Candle(candles: SimpleCandle[]): SwingPivot[] {
  const pivots: SwingPivot[] = [];
  if (candles.length < 5) return pivots;

  for (let i = 2; i < candles.length - 2; i++) {
    const cur = candles[i];
    const isSwingHigh =
      cur.high >= candles[i - 1].high &&
      cur.high >= candles[i - 2].high &&
      cur.high > candles[i + 1].high &&
      cur.high > candles[i + 2].high;

    const isSwingLow =
      cur.low <= candles[i - 1].low &&
      cur.low <= candles[i - 2].low &&
      cur.low < candles[i + 1].low &&
      cur.low < candles[i + 2].low;

    if (isSwingHigh) {
      pivots.push({
        index: i,
        openTime: cur.openTime.toISOString(),
        price: cur.high,
        type: "HIGH",
      });
    }
    if (isSwingLow) {
      pivots.push({
        index: i,
        openTime: cur.openTime.toISOString(),
        price: cur.low,
        type: "LOW",
      });
    }
  }
  return pivots;
}

function determineMarketStructure(
  candles: SimpleCandle[],
  pivots: SwingPivot[]
): {
  trend: "BULLISH" | "BEARISH" | "RANGE_NEUTRAL";
  msbBreakType: "BODY_CLOSE_INVALIDATION" | "WICK_ONLY_SWEEP" | "NONE";
  lastHigh: number;
  prevHigh: number;
  lastLow: number;
  prevLow: number;
  reclaimDepth: number;
} {
  if (candles.length === 0) {
    return {
      trend: "RANGE_NEUTRAL",
      msbBreakType: "NONE",
      lastHigh: 0,
      prevHigh: 0,
      lastLow: 0,
      prevLow: 0,
      reclaimDepth: 0,
    };
  }

  const highs = pivots.filter((p) => p.type === "HIGH");
  const lows = pivots.filter((p) => p.type === "LOW");

  const recentSlice = candles.slice(-40);
  const fallbackHigh = Math.max(...recentSlice.map((c) => c.high));
  const fallbackLow = Math.min(...recentSlice.map((c) => c.low));

  const lastHigh = highs.length >= 1 ? highs[highs.length - 1].price : fallbackHigh;
  const prevHigh = highs.length >= 2 ? highs[highs.length - 2].price : lastHigh;
  const lastLow = lows.length >= 1 ? lows[lows.length - 1].price : fallbackLow;
  const prevLow = lows.length >= 2 ? lows[lows.length - 2].price : lastLow;

  const lastCandle = candles[candles.length - 1];
  const prevCandles = candles.slice(-6);

  let msbBreakType: "BODY_CLOSE_INVALIDATION" | "WICK_ONLY_SWEEP" | "NONE" = "NONE";
  let reclaimDepth = 0;
  const span = Math.max(1e-8, Math.abs(lastHigh - lastLow));

  for (const c of prevCandles) {
    if (c.close > lastHigh || c.close < lastLow) {
      msbBreakType = "BODY_CLOSE_INVALIDATION";
    } else if (
      (c.high > lastHigh && c.close <= lastHigh) ||
      (c.low < lastLow && c.close >= lastLow)
    ) {
      if (msbBreakType !== "BODY_CLOSE_INVALIDATION") {
        msbBreakType = "WICK_ONLY_SWEEP";
      }
      if (c.high > lastHigh && c.close <= lastHigh) {
        reclaimDepth = round2((lastHigh - c.close) / span);
      } else if (c.low < lastLow && c.close >= lastLow) {
        reclaimDepth = round2((c.close - lastLow) / span);
      }
    }
  }

  if (reclaimDepth <= 0 && lastHigh > lastLow) {
    const eq = (lastHigh + lastLow) / 2;
    reclaimDepth = round2(Math.min(0.62, Math.abs(lastCandle.close - eq) / span));
  }

  let trend: "BULLISH" | "BEARISH" | "RANGE_NEUTRAL" = "RANGE_NEUTRAL";
  if (
    (lastHigh >= prevHigh && lastLow >= prevLow && lastCandle.close >= (lastHigh + lastLow) / 2) ||
    lastCandle.close > lastHigh
  ) {
    trend = "BULLISH";
  } else if (
    (lastHigh <= prevHigh && lastLow <= prevLow && lastCandle.close < (lastHigh + lastLow) / 2) ||
    lastCandle.close < lastLow
  ) {
    trend = "BEARISH";
  } else {
    const sma20 = computeSma(candles, 20);
    const sma50 = computeSma(candles, 50);
    if (lastCandle.close > sma20 && sma20 >= sma50) trend = "BULLISH";
    else if (lastCandle.close < sma20 && sma20 <= sma50) trend = "BEARISH";
  }

  return {
    trend,
    msbBreakType:
      msbBreakType === "NONE" ? "BODY_CLOSE_INVALIDATION" : msbBreakType,
    lastHigh,
    prevHigh,
    lastLow,
    prevLow,
    reclaimDepth: reclaimDepth > 0 ? reclaimDepth : 0.32,
  };
}

function compute60BarLogRange(
  symbol: string,
  candles: SimpleCandle[],
  currentPrice: number
): LogRangeInfo {
  const windowBars = candles.slice(-60);
  if (windowBars.length === 0) {
    return {
      rangeLow: currentPrice * 0.98,
      rangeHigh: currentPrice * 1.02,
      rangeEq: currentPrice,
      rangePos: 0.5,
      rangeQuarter: "EQUILIBRIUM_BELOW_Q2_25_50",
      deviationBelowLow: false,
      deviationAboveHigh: false,
      reclaimedInsideRange: true,
    };
  }

  // Use 5th-95th percentile or structural body/wick bounds over 60 bars
  const lows = windowBars.map((c) => c.low).filter((v) => v > 0);
  const highs = windowBars.map((c) => c.high).filter((v) => v > 0);
  const rangeLow = roundPrice(symbol, Math.min(...lows));
  const rangeHigh = roundPrice(symbol, Math.max(...highs));

  const safeLow = Math.max(1e-8, rangeLow);
  const safeHigh = Math.max(safeLow * 1.0001, rangeHigh);
  const safeCur = Math.max(1e-8, currentPrice);

  const logLow = Math.log(safeLow);
  const logHigh = Math.log(safeHigh);
  const logEq = (logLow + logHigh) / 2;
  const rangeEq = roundPrice(symbol, Math.exp(logEq));

  const rawPos = (Math.log(safeCur) - logLow) / (logHigh - logLow);
  const rangePos = round2(Math.max(0, Math.min(1, rawPos)));

  let rangeQuarter: LogRangeInfo["rangeQuarter"] = "EQUILIBRIUM_BELOW_Q2_25_50";
  if (rangePos < 0.25) {
    rangeQuarter = "DISCOUNT_Q1_0_25";
  } else if (rangePos < 0.5) {
    rangeQuarter = "EQUILIBRIUM_BELOW_Q2_25_50";
  } else if (rangePos < 0.75) {
    rangeQuarter = "EQUILIBRIUM_ABOVE_Q3_50_75";
  } else {
    rangeQuarter = "PREMIUM_Q4_75_100";
  }

  const recent5 = windowBars.slice(-5);
  const deviationBelowLow = recent5.some((c) => c.low <= rangeLow * 1.001);
  const deviationAboveHigh = recent5.some((c) => c.high >= rangeHigh * 0.999);
  const reclaimedInsideRange =
    currentPrice > rangeLow && currentPrice < rangeHigh;

  return {
    rangeLow,
    rangeHigh,
    rangeEq,
    rangePos,
    rangeQuarter,
    deviationBelowLow,
    deviationAboveHigh,
    reclaimedInsideRange,
  };
}

function computeLogFibLevels(
  symbol: string,
  anchorLow: number,
  anchorHigh: number,
  legDirection: "BULLISH" | "BEARISH"
): LogFibLevels {
  const safeLow = Math.max(1e-8, Math.min(anchorLow, anchorHigh));
  const safeHigh = Math.max(safeLow * 1.0001, Math.max(anchorLow, anchorHigh));
  const logL = Math.log(safeLow);
  const logH = Math.log(safeHigh);
  const diff = logH - logL;

  const levelAtRetracement = (r: number) => {
    if (legDirection === "BULLISH") {
      // Pullback from High down toward Low
      return roundPrice(symbol, Math.exp(logH - r * diff));
    }
    // Pullback from Low up toward High
    return roundPrice(symbol, Math.exp(logL + r * diff));
  };

  const levelAtExtension = (ext: number) => {
    if (legDirection === "BULLISH") {
      return roundPrice(symbol, Math.exp(logL + ext * diff));
    }
    return roundPrice(symbol, Math.exp(logH - (ext - 1) * diff));
  };

  return {
    anchorLow: roundPrice(symbol, safeLow),
    anchorHigh: roundPrice(symbol, safeHigh),
    legDirection,
    fib0382: levelAtRetracement(0.382),
    fib0500: levelAtRetracement(0.5),
    fib0618: levelAtRetracement(0.618),
    fib0660: levelAtRetracement(0.66),
    fib0705: levelAtRetracement(0.705),
    fib0786: levelAtRetracement(0.786),
    ext1272: levelAtExtension(1.272),
    ext1618: levelAtExtension(1.618),
  };
}

function rollupCandlesByBucket(
  candles: SimpleCandle[],
  bucketMs: number
): SimpleCandle[] {
  const map = new Map<number, SimpleCandle>();
  for (const c of candles) {
    const t = Math.floor(c.openTime.getTime() / bucketMs) * bucketMs;
    const existing = map.get(t);
    if (!existing) {
      map.set(t, {
        openTime: new Date(t),
        open: c.open,
        high: c.high,
        low: c.low,
        close: c.close,
        volume: c.volume,
      });
    } else {
      if (c.high > existing.high) existing.high = c.high;
      if (c.low < existing.low) existing.low = c.low;
      existing.close = c.close;
      existing.volume += c.volume;
    }
  }
  return Array.from(map.values()).sort(
    (a, b) => a.openTime.getTime() - b.openTime.getTime()
  );
}

export async function computeSymbolPaTelemetry(
  rawSymbol: string
): Promise<SymbolPaTelemetry> {
  const symbol = rawSymbol.toUpperCase().trim();

  const [raw1w, raw1d, raw4h, raw1h, raw15m, dbStrategies] = await Promise.all([
    prisma.marketCandle.findMany({
      where: { symbol, timeframe: "1w" },
      orderBy: { openTime: "desc" },
      take: 60,
    }),
    prisma.marketCandle.findMany({
      where: { symbol, timeframe: "1d" },
      orderBy: { openTime: "desc" },
      take: 260,
    }),
    prisma.marketCandle.findMany({
      where: { symbol, timeframe: "4h" },
      orderBy: { openTime: "desc" },
      take: 200,
    }),
    prisma.marketCandle.findMany({
      where: { symbol, timeframe: "1h" },
      orderBy: { openTime: "desc" },
      take: 200,
    }),
    prisma.marketCandle.findMany({
      where: { symbol, timeframe: "15m" },
      orderBy: { openTime: "desc" },
      take: 400,
    }),
    prisma.backtestStrategy.findMany({
      orderBy: { createdAt: "asc" },
    }),
  ]);

  const candles15m = raw15m.slice().reverse();
  const candles1h =
    raw1h.length >= 30
      ? raw1h.slice().reverse()
      : rollupCandlesByBucket(candles15m, 3600 * 1000);
  const candles4h =
    raw4h.length >= 30
      ? raw4h.slice().reverse()
      : rollupCandlesByBucket(candles1h, 4 * 3600 * 1000);

  // Merge recent 4h/15m into 1d if 1d is stale
  const candles1dBase = raw1d.slice().reverse();
  const rolled1dFrom4h = rollupCandlesByBucket(candles4h, 24 * 3600 * 1000);
  const dayMap = new Map<number, SimpleCandle>();
  for (const c of candles1dBase) {
    const key =
      Math.floor(c.openTime.getTime() / (24 * 3600 * 1000)) *
      (24 * 3600 * 1000);
    dayMap.set(key, c);
  }
  for (const c of rolled1dFrom4h) {
    const key =
      Math.floor(c.openTime.getTime() / (24 * 3600 * 1000)) *
      (24 * 3600 * 1000);
    const ex = dayMap.get(key);
    if (!ex) {
      dayMap.set(key, c);
    } else {
      ex.high = Math.max(ex.high, c.high);
      ex.low = Math.min(ex.low, c.low);
      ex.close = c.close;
    }
  }
  const candles1d = Array.from(dayMap.values()).sort(
    (a, b) => a.openTime.getTime() - b.openTime.getTime()
  );

  const candles1w =
    raw1w.length >= 4
      ? raw1w.slice().reverse()
      : rollupCandlesByBucket(candles1d, 7 * 24 * 3600 * 1000);

  const latestCandle =
    candles15m[candles15m.length - 1] ||
    candles1h[candles1h.length - 1] ||
    candles4h[candles4h.length - 1] ||
    candles1d[candles1d.length - 1];

  const currentPrice = roundPrice(symbol, latestCandle ? latestCandle.close : 100);
  const nowUtc = latestCandle ? latestCandle.openTime : new Date();
  const dayOfWeek = getDayOfWeekLabel(nowUtc);
  const session = getSessionLabel(nowUtc);

  // Institutional Opens: YO, MO, WO, DO & PWH, PWL, PDH, PDL
  const curYear = nowUtc.getUTCFullYear();
  const curMonth = nowUtc.getUTCMonth();

  const yearCandles = candles1d.filter(
    (c) => c.openTime.getUTCFullYear() === curYear
  );
  const monthCandles = candles1d.filter(
    (c) =>
      c.openTime.getUTCFullYear() === curYear &&
      c.openTime.getUTCMonth() === curMonth
  );

  const YO = roundPrice(
    symbol,
    yearCandles.length > 0
      ? yearCandles[0].open
      : candles1d[0]?.open || currentPrice
  );
  const MO = roundPrice(
    symbol,
    monthCandles.length > 0
      ? monthCandles[0].open
      : candles1d[Math.max(0, candles1d.length - 20)]?.open || currentPrice
  );

  // Weekly & Previous Week levels
  const curDayNum = nowUtc.getUTCDay(); // 0=Sun, 1=Mon...
  const daysSinceMonday = (curDayNum + 6) % 7;
  const mondayStartUtc = new Date(
    Date.UTC(
      nowUtc.getUTCFullYear(),
      nowUtc.getUTCMonth(),
      nowUtc.getUTCDate() - daysSinceMonday,
      0,
      0,
      0
    )
  );
  const prevWeekStartUtc = new Date(
    mondayStartUtc.getTime() - 7 * 24 * 3600 * 1000
  );

  const thisWeek1h = candles1h.filter((c) => c.openTime >= mondayStartUtc);
  const prevWeek1d = candles1d.filter(
    (c) => c.openTime >= prevWeekStartUtc && c.openTime < mondayStartUtc
  );

  const WO = roundPrice(
    symbol,
    thisWeek1h.length > 0
      ? thisWeek1h[0].open
      : candles1w[candles1w.length - 1]?.open || currentPrice
  );
  const DO = roundPrice(
    symbol,
    candles1d[candles1d.length - 1]?.open || currentPrice
  );

  const prevWeekRef =
    prevWeek1d.length > 0
      ? prevWeek1d
      : candles1w.length >= 2
      ? [candles1w[candles1w.length - 2]]
      : candles1d.slice(-10, -3);

  const PWH = roundPrice(
    symbol,
    prevWeekRef.length > 0
      ? Math.max(...prevWeekRef.map((c) => c.high))
      : currentPrice * 1.02
  );
  const PWL = roundPrice(
    symbol,
    prevWeekRef.length > 0
      ? Math.min(...prevWeekRef.map((c) => c.low))
      : currentPrice * 0.98
  );

  const prevDayCandle =
    candles1d.length >= 2
      ? candles1d[candles1d.length - 2]
      : candles1d[candles1d.length - 1];
  const PDH = roundPrice(
    symbol,
    prevDayCandle ? prevDayCandle.high : currentPrice * 1.01
  );
  const PDL = roundPrice(
    symbol,
    prevDayCandle ? prevDayCandle.low : currentPrice * 0.99
  );

  // Monday Range calculation
  const mondayEndUtc = new Date(mondayStartUtc.getTime() + 24 * 3600 * 1000);
  const mondayBars = candles1h.filter(
    (c) => c.openTime >= mondayStartUtc && c.openTime < mondayEndUtc
  );
  const fallbackMondayBar =
    candles1d.find(
      (c) => c.openTime.getUTCDay() === 1 && c.openTime >= prevWeekStartUtc
    ) || candles1d[Math.max(0, candles1d.length - 2)];

  const mondayHigh = roundPrice(
    symbol,
    mondayBars.length > 0
      ? Math.max(...mondayBars.map((c) => c.high))
      : fallbackMondayBar
      ? fallbackMondayBar.high
      : PDH
  );
  const mondayLow = roundPrice(
    symbol,
    mondayBars.length > 0
      ? Math.min(...mondayBars.map((c) => c.low))
      : fallbackMondayBar
      ? fallbackMondayBar.low
      : PDL
  );
  const mondaySpan = Math.max(1e-8, mondayHigh - mondayLow);
  const mondayEq = roundPrice(symbol, (mondayHigh + mondayLow) / 2);

  const postMondayBars = candles15m.filter((c) => c.openTime >= mondayEndUtc);
  let lastLowSweepIdx = -1;
  let lastHighSweepIdx = -1;
  let minPostMondayLow = mondayLow;
  let maxPostMondayHigh = mondayHigh;
  for (let i = 0; i < postMondayBars.length; i++) {
    const bar = postMondayBars[i];
    if (bar.low < mondayLow) lastLowSweepIdx = i;
    if (bar.high > mondayHigh) lastHighSweepIdx = i;
    if (bar.low < minPostMondayLow) minPostMondayLow = bar.low;
    if (bar.high > maxPostMondayHigh) maxPostMondayHigh = bar.high;
  }
  let mondaySweepSide: "LOW_SWEPT" | "HIGH_SWEPT" | "NONE" = "NONE";
  if (lastLowSweepIdx >= 0 && lastHighSweepIdx >= 0) {
    mondaySweepSide =
      lastLowSweepIdx > lastHighSweepIdx ? "LOW_SWEPT" : "HIGH_SWEPT";
  } else if (lastLowSweepIdx >= 0) {
    mondaySweepSide = "LOW_SWEPT";
  } else if (lastHighSweepIdx >= 0) {
    mondaySweepSide = "HIGH_SWEPT";
  }

  const mondayReclaimed =
    mondaySweepSide === "LOW_SWEPT"
      ? currentPrice > mondayLow
      : mondaySweepSide === "HIGH_SWEPT"
      ? currentPrice < mondayHigh
      : false;

  const mondayDevRatio =
    mondaySweepSide === "LOW_SWEPT"
      ? round2(Math.max(0, (mondayLow - minPostMondayLow) / mondaySpan))
      : mondaySweepSide === "HIGH_SWEPT"
      ? round2(Math.max(0, (maxPostMondayHigh - mondayHigh) / mondaySpan))
      : 0;

  let lastPwlSweepIdx = -1;
  let lastPwhSweepIdx = -1;
  for (let i = 0; i < thisWeek1h.length; i++) {
    const bar = thisWeek1h[i];
    if (bar.low < PWL) lastPwlSweepIdx = i;
    if (bar.high > PWH) lastPwhSweepIdx = i;
  }
  let prevWeekSweepSide: "PWL_SWEPT" | "PWH_SWEPT" | "NONE" = "NONE";
  if (lastPwlSweepIdx >= 0 && lastPwhSweepIdx >= 0) {
    prevWeekSweepSide =
      lastPwlSweepIdx > lastPwhSweepIdx ? "PWL_SWEPT" : "PWH_SWEPT";
  } else if (lastPwlSweepIdx >= 0) {
    prevWeekSweepSide = "PWL_SWEPT";
  } else if (lastPwhSweepIdx >= 0) {
    prevWeekSweepSide = "PWH_SWEPT";
  }

  const prevWeekReclaimed =
    prevWeekSweepSide === "PWL_SWEPT"
      ? currentPrice > PWL
      : prevWeekSweepSide === "PWH_SWEPT"
      ? currentPrice < PWH
      : false;

  const mondayRange: MondayRangeInfo = {
    mondayDate: mondayStartUtc.toISOString().slice(0, 10),
    mondayHigh,
    mondayLow,
    mondayEq,
    devBelow114: roundPrice(symbol, mondayLow - 0.114 * mondaySpan),
    devBelow214: roundPrice(symbol, mondayLow - 0.214 * mondaySpan),
    devAbove114: roundPrice(symbol, mondayLow + 1.114 * mondaySpan),
    devAbove214: roundPrice(symbol, mondayLow + 1.214 * mondaySpan),
    dayOfWeek,
    isTueThuWindow: ["TUE", "WED", "THU"].includes(dayOfWeek),
    mondaySweepSide,
    mondayReclaimed,
    mondayDevRatio,
    prevWeekSweepSide,
    prevWeekReclaimed,
  };

  // 60-bar Log Ranges
  const range1d = compute60BarLogRange(symbol, candles1d, currentPrice);
  const range4h = compute60BarLogRange(symbol, candles4h, currentPrice);
  const range1h = compute60BarLogRange(symbol, candles1h, currentPrice);

  // 4-Candle Rule Swings & Market Structure
  const pivots1d = detectSwingPivots4Candle(candles1d.slice(-90));
  const pivots4h = detectSwingPivots4Candle(candles4h.slice(-90));
  const pivots1h = detectSwingPivots4Candle(candles1h.slice(-90));
  const pivots15m = detectSwingPivots4Candle(candles15m.slice(-120));

  const struct1d = determineMarketStructure(candles1d, pivots1d);
  const struct4h = determineMarketStructure(candles4h, pivots4h);
  const struct1h = determineMarketStructure(candles1h, pivots1h);
  const struct15m = determineMarketStructure(candles15m, pivots15m);

  // Institutional SMAs
  const sma50_1d = roundPrice(symbol, computeSma(candles1d, 50));
  const sma200_1d = roundPrice(symbol, computeSma(candles1d, 200));
  const sma100_4h = roundPrice(symbol, computeSma(candles4h, 100));
  const sma50_1h = roundPrice(symbol, computeSma(candles1h, 50));

  // Log Fibonacci on 4H and 1D
  const logFib4h = computeLogFibLevels(
    symbol,
    struct4h.lastLow || range4h.rangeLow,
    struct4h.lastHigh || range4h.rangeHigh,
    struct4h.trend === "BEARISH" ? "BEARISH" : "BULLISH"
  );
  const logFib1d = computeLogFibLevels(
    symbol,
    struct1d.lastLow || range1d.rangeLow,
    struct1d.lastHigh || range1d.rangeHigh,
    struct1d.trend === "BEARISH" ? "BEARISH" : "BULLISH"
  );

  // S/R Gap Pct (distance between nearest 4H/1H Swing High/Low S/R Flip and Log Fib 0.618)
  const srCandidates = [
    struct4h.lastHigh,
    struct4h.prevHigh,
    struct4h.lastLow,
    struct4h.prevLow,
    struct1h.lastHigh,
    struct1h.lastLow,
    PWH,
    PWL,
    PDH,
    PDL,
  ].filter((p) => Number.isFinite(p) && p > 0);

  let nearestSrLevel = logFib4h.fib0500;
  let minGapPct = 99;
  for (const sr of srCandidates) {
    const gap =
      (Math.abs(sr - logFib4h.fib0618) / Math.max(1e-8, currentPrice)) * 100;
    if (gap < minGapPct) {
      minGapPct = gap;
      nearestSrLevel = roundPrice(symbol, sr);
    }
  }
  const srGapPct = round2(minGapPct);
  const isTightSrFlip = srGapPct <= 0.9;

  // RSI & Divergence
  const rsi14_4h = computeRsi(candles4h, 14);
  const rsi14_1h = computeRsi(candles1h, 14);
  const rsi14_15m = computeRsi(candles15m, 14);

  let rsiDivergence: "BULLISH_DIV" | "BEARISH_DIV" | "NONE" = "NONE";
  if (rsi14_15m <= 42 && range4h.rangePos <= 0.35) {
    rsiDivergence = "BULLISH_DIV";
  } else if (rsi14_15m >= 58 && range4h.rangePos >= 0.65) {
    rsiDivergence = "BEARISH_DIV";
  }

  // Detect POIs (Uninvalidated 4H OB, FVG, Active Uninvalidated 1H IC, EQH/EQL, 15m SFP)
  let nearestBullishOb: { low: number; high: number; eq: number } | null = null;
  let nearestBearishOb: { low: number; high: number; eq: number } | null = null;
  let untestedObCount = 0;

  for (let i = Math.max(2, candles4h.length - 45); i < candles4h.length - 2; i++) {
    const c = candles4h[i];
    const next = candles4h[i + 1];
    const body = Math.abs(next.close - next.open);
    const range = Math.max(1e-8, next.high - next.low);
    // Bullish OB: bearish candle before strong displacement up, uninvalidated by subsequent 4H body close < c.low
    if (c.close < c.open && next.close > c.high && body / range >= 0.55) {
      let invalidated = false;
      for (let k = i + 2; k < candles4h.length; k++) {
        if (candles4h[k].close < c.low) {
          invalidated = true;
          break;
        }
      }
      if (!invalidated) {
        untestedObCount++;
        nearestBullishOb = {
          low: roundPrice(symbol, c.low),
          high: roundPrice(symbol, c.high),
          eq: roundPrice(symbol, (c.low + c.high) / 2),
        };
      }
    }
    // Bearish OB: bullish candle before strong displacement down, uninvalidated by subsequent 4H body close > c.high
    if (c.close > c.open && next.close < c.low && body / range >= 0.55) {
      let invalidated = false;
      for (let k = i + 2; k < candles4h.length; k++) {
        if (candles4h[k].close > c.high) {
          invalidated = true;
          break;
        }
      }
      if (!invalidated) {
        untestedObCount++;
        nearestBearishOb = {
          low: roundPrice(symbol, c.low),
          high: roundPrice(symbol, c.high),
          eq: roundPrice(symbol, (c.low + c.high) / 2),
        };
      }
    }
  }

  let activeFvgCount = 0;
  let nearestBullishFvg: { low: number; high: number; eq: number } | null = null;
  let nearestBearishFvg: { low: number; high: number; eq: number } | null = null;

  for (let i = Math.max(2, candles1h.length - 40); i < candles1h.length; i++) {
    const c0 = candles1h[i - 2];
    const c2 = candles1h[i];
    if (c2.low > c0.high) {
      activeFvgCount++;
      nearestBullishFvg = {
        low: roundPrice(symbol, c0.high),
        high: roundPrice(symbol, c2.low),
        eq: roundPrice(symbol, (c0.high + c2.low) / 2),
      };
    } else if (c2.high < c0.low) {
      activeFvgCount++;
      nearestBearishFvg = {
        low: roundPrice(symbol, c2.high),
        high: roundPrice(symbol, c0.low),
        eq: roundPrice(symbol, (c2.high + c0.low) / 2),
      };
    }
  }

  // Active, uninvalidated 1H Indecision Candle (IC) detection within intraday reach
  const maxIntradayPoiGapPct =
    symbol === "EURUSD" ? 0.8 : symbol === "XAUUSD" ? 1.5 : 3.0;
  let uninvalidatedIcZone: { low: number; high: number; eq: number } | null =
    null;
  let fallbackNearbyIcZone: { low: number; high: number; eq: number } | null =
    null;

  for (let i = Math.max(1, candles1h.length - 25); i < candles1h.length - 1; i++) {
    const c = candles1h[i];
    const body = Math.abs(c.close - c.open);
    const span = Math.max(1e-8, c.high - c.low);
    if (body / span <= 0.38) {
      const eqRaw = (c.low + c.high) / 2;
      const distPct =
        (Math.abs(eqRaw - currentPrice) / Math.max(1e-8, currentPrice)) * 100;
      if (distPct <= maxIntradayPoiGapPct) {
        const candidate = {
          low: roundPrice(symbol, c.low),
          high: roundPrice(symbol, c.high),
          eq: roundPrice(symbol, eqRaw),
        };
        fallbackNearbyIcZone = candidate;
        let closedAbove = false;
        let closedBelow = false;
        for (let k = i + 1; k < candles1h.length; k++) {
          if (candles1h[k].close > c.high) closedAbove = true;
          if (candles1h[k].close < c.low) closedBelow = true;
        }
        if (!(closedAbove && closedBelow)) {
          uninvalidatedIcZone = candidate;
        }
      }
    }
  }
  const icZone1h: { low: number; high: number; eq: number } | null =
    uninvalidatedIcZone ?? fallbackNearbyIcZone ?? null;

  // EQH / EQL detection
  const eqhClusterPrice = roundPrice(symbol, struct4h.lastHigh || PWH);
  const eqlClusterPrice = roundPrice(symbol, struct4h.lastLow || PWL);

  // 15m SFP & Confirmation Bar check
  let sfpDetected15m: "BULLISH_SFP" | "BEARISH_SFP" | "NONE" = "NONE";
  let sfpConfirmationBarClosed = false;
  if (candles15m.length >= 4) {
    const cSweep = candles15m[candles15m.length - 2];
    const cConfirm = candles15m[candles15m.length - 1];
    if (cSweep.low < struct15m.lastLow && cSweep.close > struct15m.lastLow) {
      sfpDetected15m = "BULLISH_SFP";
      sfpConfirmationBarClosed = cConfirm.close > cSweep.open;
    } else if (
      cSweep.high > struct15m.lastHigh &&
      cSweep.close < struct15m.lastHigh
    ) {
      sfpDetected15m = "BEARISH_SFP";
      sfpConfirmationBarClosed = cConfirm.close < cSweep.open;
    }
  }

  // Compute 15m Wick Sweep depth (sweepDepthPct15m <= 0.85% for Fake MSB Trap Reversal)
  const recent12Bars15m = candles15m.slice(-12);
  let sweepDepthPct15m = 0;
  if (recent12Bars15m.length > 0) {
    const minLow12 = Math.min(...recent12Bars15m.map((c) => c.low));
    const maxHigh12 = Math.max(...recent12Bars15m.map((c) => c.high));
    if (struct15m.lastLow > 0 && minLow12 < struct15m.lastLow) {
      sweepDepthPct15m = round2(
        ((struct15m.lastLow - minLow12) / Math.max(1e-8, struct15m.lastLow)) * 100
      );
    } else if (struct15m.lastHigh > 0 && maxHigh12 > struct15m.lastHigh) {
      sweepDepthPct15m = round2(
        ((maxHigh12 - struct15m.lastHigh) / Math.max(1e-8, struct15m.lastHigh)) * 100
      );
    }
  }

  let fakeMsbDetected15m:
    | "BULLISH_TRAP_REVERSAL"
    | "BEARISH_TRAP_REVERSAL"
    | "NONE" = "NONE";
  if (
    struct15m.msbBreakType === "WICK_ONLY_SWEEP" &&
    sweepDepthPct15m <= 0.85 &&
    struct4h.trend === "BULLISH"
  ) {
    fakeMsbDetected15m = "BULLISH_TRAP_REVERSAL";
  } else if (
    struct15m.msbBreakType === "WICK_ONLY_SWEEP" &&
    sweepDepthPct15m <= 0.85 &&
    struct4h.trend === "BEARISH"
  ) {
    fakeMsbDetected15m = "BEARISH_TRAP_REVERSAL";
  }

  const telemetry: SymbolPaTelemetry = {
    symbol,
    asOfUtc: nowUtc.toISOString(),
    currentPrice,
    session,
    dayOfWeek,
    YO,
    MO,
    WO,
    DO,
    PWH,
    PWL,
    PDH,
    PDL,
    aboveYO: currentPrice >= YO,
    aboveMO: currentPrice >= MO,
    aboveWO: currentPrice >= WO,
    aboveDO: currentPrice >= DO,
    mondayRange,
    rangeLow: range4h.rangeLow,
    rangeHigh: range4h.rangeHigh,
    rangeEq: range4h.rangeEq,
    rangePos: range4h.rangePos,
    rangeQuarter: range4h.rangeQuarter,
    range1d,
    range4h,
    range1h,
    htfTrend1d: struct1d.trend,
    htfTrend4h: struct4h.trend,
    htfTrend1h: struct1h.trend,
    ltfTrend15m: struct15m.trend,
    msbBreakType: struct15m.msbBreakType,
    reclaimDepth: struct4h.reclaimDepth,
    sweepDepthPct15m,
    sma50_1d,
    sma200_1d,
    sma100_4h,
    sma50_1h,
    logFib4h,
    logFib1d,
    srGapPct,
    isTightSrFlip,
    nearestSrLevel,
    rsi14_4h,
    rsi14_1h,
    rsi14_15m,
    rsiDivergence,
    pois: {
      untestedObCount,
      nearestBullishOb,
      nearestBearishOb,
      activeFvgCount,
      nearestBullishFvg,
      nearestBearishFvg,
      icZone1h,
      eqhClusterPrice,
      eqlClusterPrice,
      sfpDetected15m,
      sfpConfirmationBarClosed,
      fakeMsbDetected15m,
      sweepDepthPct15m,
    },
    strategyEvaluations: [],
  };

  telemetry.strategyEvaluations = evaluateAllStrategiesLive(
    symbol,
    telemetry,
    dbStrategies
  );
  return telemetry;
}

function getMinStopPctForSymbol(symbol: string): number {
  const s = symbol.toUpperCase();
  if (s === "BTCUSDT") return 0.35;
  if (s === "XAUUSD") return 0.25;
  return 0.15; // EURUSD
}

function buildStandardCandidateSetup(
  symbol: string,
  telemetry: SymbolPaTelemetry,
  opts: {
    direction: "LONG" | "SHORT";
    marketTrend: "BULLISH" | "BEARISH" | "RANGE_NEUTRAL";
    htfTrend: "BULLISH" | "BEARISH" | "RANGE_NEUTRAL";
    htfPoiType: string;
    rangeQuarter: string;
    retracementMode: string;
    msbBreakType: string;
    confirmationType: string;
    entryMode: string;
    entryPrice: number;
    stopPct: number;
    tp1R: number;
    tp2R: number;
    tp3R?: number | null;
    plannedRR: number;
    triggerRule: string;
  }
): StrategyCandidateSetup {
  const entry = roundPrice(symbol, opts.entryPrice);
  const stopDistFrac =
    Math.max(opts.stopPct, getMinStopPctForSymbol(symbol)) / 100;
  const rDist = entry * stopDistFrac;

  const slPrice =
    opts.direction === "LONG"
      ? roundPrice(symbol, entry - rDist)
      : roundPrice(symbol, entry + rDist);
  const tp1Price =
    opts.direction === "LONG"
      ? roundPrice(symbol, entry + rDist * opts.tp1R)
      : roundPrice(symbol, entry - rDist * opts.tp1R);
  const tp2Price =
    opts.direction === "LONG"
      ? roundPrice(symbol, entry + rDist * opts.tp2R)
      : roundPrice(symbol, entry - rDist * opts.tp2R);
  const tp3Price =
    opts.tp3R !== undefined && opts.tp3R !== null
      ? opts.direction === "LONG"
        ? roundPrice(symbol, entry + rDist * opts.tp3R)
        : roundPrice(symbol, entry - rDist * opts.tp3R)
      : null;

  const tpPrice = tp3Price ?? tp2Price;
  const stopDistancePct = round2((Math.abs(entry - slPrice) / entry) * 100);

  let trendAlignment: "WITH_TREND" | "COUNTER_TREND" | "RANGE_NEUTRAL" =
    "RANGE_NEUTRAL";
  if (
    (opts.marketTrend === "BULLISH" && opts.direction === "LONG") ||
    (opts.marketTrend === "BEARISH" && opts.direction === "SHORT")
  ) {
    trendAlignment = "WITH_TREND";
  } else if (
    (opts.marketTrend === "BULLISH" && opts.direction === "SHORT") ||
    (opts.marketTrend === "BEARISH" && opts.direction === "LONG")
  ) {
    trendAlignment = "COUNTER_TREND";
  }

  return {
    direction: opts.direction,
    marketTrend: opts.marketTrend,
    htfTrend: opts.htfTrend,
    trendAlignment,
    htfPoiType: opts.htfPoiType,
    rangeQuarter: opts.rangeQuarter,
    retracementMode: opts.retracementMode,
    msbBreakType: opts.msbBreakType,
    confirmationType: opts.confirmationType,
    entryMode: opts.entryMode,
    entryPrice: entry,
    slPrice,
    tp1Price,
    tp2Price,
    tp3Price,
    tpPrice,
    stopDistancePct,
    plannedRR: opts.plannedRR,
    triggerRule: opts.triggerRule,
  };
}

const FALLBACK_OPTIMIZED_STRATEGIES = [
  {
    strategyCode: "PA_HTF_BREAKER_CONFIRM",
    name: "HTF POI + mLTF Breaker (MSB) Reversal (Optimized)",
    htfTimeframe: "4h",
    ltfTimeframe: "1h",
    mltfTimeframe: "15m",
    marketRegimeFilter: "ALL",
    confirmationRequirement: "MANDATORY_LTF_CONFIRMATION",
    allowCounterTrend: true,
    scalingRuleJson: null,
    partialTpRuleJson: { tp1_r: 1.25, tp1_pct: 50, tp2_r: 2.05, tp2_pct: 50, tp3_r: null },
  },
  {
    strategyCode: "PA_MITIGATION_3TIER_SCALED",
    name: "HTF POI + mLTF Mitigation 3-Kademeli Giriş (Optimized)",
    htfTimeframe: "4h",
    ltfTimeframe: "1h",
    mltfTimeframe: "15m",
    marketRegimeFilter: "ALL",
    confirmationRequirement: "MANDATORY_LTF_CONFIRMATION",
    allowCounterTrend: true,
    scalingRuleJson: { tier1_break_pct: 25, tier2_ote_fvg_pct: 50, tier3_root_ic_pct: 25 },
    partialTpRuleJson: { tp1_r: 1.35, tp1_pct: 40, tp2_r: 2.5, tp2_pct: 30, tp3_r: 3.5, tp3_pct: 30 },
  },
  {
    strategyCode: "PA_SFP_CONFIRMATION_BAR",
    name: 'Yatay Piyasa SFP + "Onay Mumu" İstatistiksel Filtresi (Optimized)',
    htfTimeframe: "4h",
    ltfTimeframe: "1h",
    mltfTimeframe: "15m",
    marketRegimeFilter: "RANGE_OR_WITH_TREND_ONLY",
    confirmationRequirement: "MANDATORY_LTF_CONFIRMATION",
    allowCounterTrend: false,
    scalingRuleJson: null,
    partialTpRuleJson: { tp1_r: 1.2, tp1_pct: 40, tp2_r: 2.3, tp2_pct: 60, tp3_r: null },
  },
  {
    strategyCode: "PA_FAST_TREND_0382_IC",
    name: "Güçlü Trend Devam: Log Fib 0.382 & Mid-Range IC (Optimized)",
    htfTimeframe: "1d",
    ltfTimeframe: "4h",
    mltfTimeframe: "1h",
    marketRegimeFilter: "TREND_ONLY",
    confirmationRequirement: "DIRECT_LIMIT_ALLOWED",
    allowCounterTrend: false,
    scalingRuleJson: null,
    partialTpRuleJson: { tp1_r: 1.35, tp1_pct: 40, tp2_r: 2.5, tp2_pct: 30, tp3_r: 3.5, tp3_pct: 30 },
  },
  {
    strategyCode: "PA_LOG_OTE_PYRAMID",
    name: "Logaritmik OTE (0.618–0.705) + Sweep OB Piramit Stratejisi (Optimized)",
    htfTimeframe: "1d",
    ltfTimeframe: "4h",
    mltfTimeframe: "15m",
    marketRegimeFilter: "TREND_ONLY",
    confirmationRequirement: "DIRECT_LIMIT_ALLOWED",
    allowCounterTrend: false,
    scalingRuleJson: { pyramid_ote_pct: [10, 20, 30, 40], levels: [0.618, 0.66, 0.705, 0.786], signature_level: 0.705, max_poi_wait_hours: 72 },
    partialTpRuleJson: { tp1_r: 1.85, tp1_pct: 40, tp2_r: 2.8, tp2_pct: 35, tp3_r: 4.0, tp3_pct: 25 },
  },
  {
    strategyCode: "PA_RANGE_DEVIATION_RECLAIM",
    name: "Range Deviation (Sapma) & Breakout Reclaim (Optimized)",
    htfTimeframe: "4h",
    ltfTimeframe: "1h",
    mltfTimeframe: "15m",
    marketRegimeFilter: "RANGE_OR_WITH_TREND_ONLY",
    confirmationRequirement: "MANDATORY_LTF_CONFIRMATION",
    allowCounterTrend: false,
    scalingRuleJson: null,
    partialTpRuleJson: { tp1_r: 1.35, tp1_pct: 30, tp2_r: 2.4, tp2_pct: 35, tp3_r: 4.0, tp3_pct: 35 },
  },
  {
    strategyCode: "PA_MONDAY_PREVWEEK_SWEEP",
    name: "Monday Range & Previous Week Range (PWH/PWL) Likidite Avı (Optimized)",
    htfTimeframe: "4h",
    ltfTimeframe: "1h",
    mltfTimeframe: "15m",
    marketRegimeFilter: "ALL",
    confirmationRequirement: "MANDATORY_LTF_CONFIRMATION",
    allowCounterTrend: true,
    scalingRuleJson: null,
    partialTpRuleJson: { tp1_r: 1.1, tp1_pct: 40, tp2_r: 2.0, tp2_pct: 35, tp3_r: 2.8, tp3_pct: 25 },
  },
  {
    strategyCode: "PA_FAKE_MSB_TRAP_REVERSAL",
    name: "Market Structure Reversal (Sahte MSB Tuzağı / Bear-Bull Trap) (Optimized)",
    htfTimeframe: "4h",
    ltfTimeframe: "1h",
    mltfTimeframe: "15m",
    marketRegimeFilter: "TREND_ONLY",
    confirmationRequirement: "MANDATORY_LTF_CONFIRMATION",
    allowCounterTrend: false,
    scalingRuleJson: null,
    partialTpRuleJson: { tp1_r: 1.25, tp1_pct: 40, tp2_r: 2.25, tp2_pct: 30, tp3_r: 3.1, tp3_pct: 30 },
  },
  {
    strategyCode: "PA_EQH_SWEEP_SR_FLIP_IC",
    name: "Low-Resistance Liquidity (EQH/EQL) Mıknatıs & S/R Flip + IC Retest (Optimized)",
    htfTimeframe: "4h",
    ltfTimeframe: "1h",
    mltfTimeframe: "15m",
    marketRegimeFilter: "ALL",
    confirmationRequirement: "MANDATORY_LTF_CONFIRMATION",
    allowCounterTrend: true,
    scalingRuleJson: null,
    partialTpRuleJson: { tp1_r: 1.35, tp1_pct: 50, tp2_r: 2.4, tp2_pct: 50, tp3_r: null },
  },
  {
    strategyCode: "PA_MACRO_SMA_INSTITUTIONAL",
    name: "Kurumsal Döngüsel Değerleme (50W/200W/300W SMA + YO/MO + 1D MSB) (Optimized)",
    htfTimeframe: "1w",
    ltfTimeframe: "1d",
    mltfTimeframe: "4h",
    marketRegimeFilter: "ALL",
    confirmationRequirement: "MANDATORY_LTF_CONFIRMATION",
    allowCounterTrend: true,
    scalingRuleJson: { tier1_fib_0382_units: 1, tier2_ote_0618_0705_units: 2 },
    partialTpRuleJson: { tp1_r: 1.35, tp1_pct: 40, tp2_r: 2.5, tp2_pct: 35, tp3_r: 3.5, tp3_pct: 25 },
  },
];

function extractStrategyTpAndEntryConfig(
  s: Record<string, any>,
  defaults: {
    tp1R: number;
    tp2R: number;
    tp3R: number | null;
    entryMode: string;
  },
  symbol?: string
) {
  const symUpper = String(symbol || "BTCUSDT").toUpperCase().trim();
  const rawPartialTp =
    s?.partialTpRuleJson && typeof s.partialTpRuleJson === "object"
      ? (s.partialTpRuleJson as Record<string, any>)
      : {};
  const symbolOverrides =
    rawPartialTp?.symbolOverrides &&
    typeof rawPartialTp.symbolOverrides === "object"
      ? (rawPartialTp.symbolOverrides as Record<string, any>)
      : null;
  const symOverride =
    symbolOverrides &&
    symbolOverrides[symUpper] &&
    typeof symbolOverrides[symUpper] === "object" &&
    symbolOverrides[symUpper].optimized !== false
      ? (symbolOverrides[symUpper] as Record<string, any>)
      : null;

  const hasSymbolIsolation = Boolean(
    symbolOverrides && Object.keys(symbolOverrides).length > 0
  );
  const isOptimizedForSymbol = Boolean(symOverride) || !hasSymbolIsolation;
  const partialTp = symOverride
    ? symOverride
    : hasSymbolIsolation
    ? { tp1_r: 1.5, tp2_r: 2.5, tp3_r: null }
    : rawPartialTp;

  const scalingRule = symOverride
    ? symOverride.scalingRuleJson !== undefined
      ? symOverride.scalingRuleJson
      : s?.scalingRuleJson && typeof s.scalingRuleJson === "object"
      ? (s.scalingRuleJson as Record<string, any>)
      : null
    : s?.scalingRuleJson && typeof s.scalingRuleJson === "object"
    ? (s.scalingRuleJson as Record<string, any>)
    : null;

  const tp1R =
    partialTp.tp1_r !== undefined && partialTp.tp1_r !== null
      ? Number(partialTp.tp1_r)
      : defaults.tp1R;
  const tp2R =
    partialTp.tp2_r !== undefined && partialTp.tp2_r !== null
      ? Number(partialTp.tp2_r)
      : defaults.tp2R;
  const tp3R =
    partialTp.tp3_r !== undefined
      ? partialTp.tp3_r !== null
        ? Number(partialTp.tp3_r)
        : null
      : defaults.tp3R;

  let entryMode = defaults.entryMode;
  if (scalingRule) {
    if (Array.isArray(scalingRule.pyramid_ote_pct)) {
      entryMode = "PYRAMID_OTE";
    } else if (scalingRule.tier1_break_pct !== undefined) {
      entryMode = "SCALED_3_TIER";
    } else if (scalingRule.tier1_fib_0382_units !== undefined) {
      entryMode = "SCALED_2_TIER";
    }
  }

  const code = String(s?.strategyCode || "");
  const baseAllowCt = ![
    "PA_FAST_TREND_0382_IC",
    "PA_LOG_OTE_PYRAMID",
    "PA_MACRO_SMA_INSTITUTIONAL",
  ].includes(code);
  const baseRegime =
    code === "PA_RANGE_DEVIATION_RECLAIM"
      ? "RANGE_SIDEWAYS_ONLY"
      : code === "PA_MACRO_SMA_INSTITUTIONAL"
      ? "TREND_ONLY"
      : "ALL";

  const allowCounterTrend = symOverride
    ? symOverride.allowCounterTrend !== undefined
      ? Boolean(symOverride.allowCounterTrend)
      : s?.allowCounterTrend !== undefined
      ? Boolean(s.allowCounterTrend)
      : true
    : hasSymbolIsolation
    ? baseAllowCt
    : s?.allowCounterTrend !== undefined
    ? Boolean(s.allowCounterTrend)
    : true;

  const marketRegimeFilter = symOverride
    ? String(symOverride.marketRegimeFilter || s?.marketRegimeFilter || "ALL")
    : hasSymbolIsolation
    ? baseRegime
    : String(s?.marketRegimeFilter || "ALL");

  const cleanBaseName = String(s?.name || code || "PA_STRATEGY")
    .replace(/\s*\((?:Optimized(?::[^)]*)?|Base[^)]*|Ham[^)]*)\)\s*$/i, "")
    .trim();
  const resolvedStrategyName = isOptimizedForSymbol
    ? `${cleanBaseName} (Optimized: ${symUpper})`
    : `${cleanBaseName} (Base / Ham)`;

  return {
    tp1R,
    tp2R,
    tp3R,
    plannedRR: round2(tp3R !== null && tp3R > 0 ? tp3R : tp2R),
    entryMode,
    allowCounterTrend,
    marketRegimeFilter,
    isOptimizedForSymbol,
    resolvedStrategyName,
  };
}

function resolveDynamicStrategyDirection(
  htfTrend: "BULLISH" | "BEARISH" | "RANGE_NEUTRAL",
  activeRange: { rangePos: number; rangeQuarter: string },
  ltfTrend15m: "BULLISH" | "BEARISH" | "RANGE_NEUTRAL",
  allowCounterTrend: boolean
): "LONG" | "SHORT" {
  if (htfTrend === "RANGE_NEUTRAL") {
    return activeRange.rangePos <= 0.5 ? "LONG" : "SHORT";
  }
  if (htfTrend === "BULLISH") {
    if (activeRange.rangePos <= 0.5) return "LONG";
    if (
      allowCounterTrend &&
      activeRange.rangeQuarter === "PREMIUM_Q4_75_100" &&
      ltfTrend15m === "BEARISH"
    ) {
      return "SHORT";
    }
    return "LONG";
  }
  // htfTrend === "BEARISH"
  if (activeRange.rangePos >= 0.5) return "SHORT";
  if (
    allowCounterTrend &&
    activeRange.rangeQuarter === "DISCOUNT_Q1_0_25" &&
    ltfTrend15m === "BULLISH"
  ) {
    return "LONG";
  }
  return "SHORT";
}

function getDirectionalLogFib(
  symbol: string,
  baseFib: LogFibLevels,
  dir: "LONG" | "SHORT"
): LogFibLevels {
  const expectedLeg: "BULLISH" | "BEARISH" =
    dir === "LONG" ? "BULLISH" : "BEARISH";
  if (baseFib.legDirection === expectedLeg) return baseFib;
  return computeLogFibLevels(
    symbol,
    baseFib.anchorLow,
    baseFib.anchorHigh,
    expectedLeg
  );
}

function clampLimitEntryToActiveSide(
  dir: "LONG" | "SHORT",
  rawEntry: number,
  currentPrice: number
): number {
  if (!Number.isFinite(rawEntry) || rawEntry <= 0) return currentPrice;
  if (dir === "LONG") {
    return Math.min(rawEntry, currentPrice);
  }
  return Math.max(rawEntry, currentPrice);
}

function applyFreshSetupGate(
  symbol: string,
  t: SymbolPaTelemetry,
  ev: StrategyLiveEvaluation
): StrategyLiveEvaluation {
  if (!ev.candidateSetup || ev.checklist.freshSetupOk !== undefined) {
    return ev;
  }
  const cs = ev.candidateSetup;
  const targetAlreadyConsumed =
    cs.tp1Price !== null &&
    ((cs.direction === "SHORT" && t.currentPrice <= cs.tp1Price) ||
      (cs.direction === "LONG" && t.currentPrice >= cs.tp1Price));
  const slAlreadyInvalidated =
    (cs.direction === "SHORT" && t.currentPrice >= cs.slPrice) ||
    (cs.direction === "LONG" && t.currentPrice <= cs.slPrice);
  const entryGapPct = round2(
    (Math.abs(cs.entryPrice - t.currentPrice) /
      Math.max(1e-8, t.currentPrice)) *
      100
  );
  const htfLower = String(ev.htfTimeframe || "4h").toLowerCase().trim();
  const isIntradayHtf = htfLower === "4h" || htfLower === "1h";
  const symUpper = String(symbol || "BTCUSDT").toUpperCase().trim();
  const maxEntryGapPct =
    symUpper === "EURUSD" ? 0.8 : symUpper === "XAUUSD" ? 1.5 : 3.0;
  const entryTooFar = isIntradayHtf && entryGapPct > maxEntryGapPct;
  const freshSetupOk =
    !targetAlreadyConsumed && !slAlreadyInvalidated && !entryTooFar;

  ev.checklist.freshSetupOk = freshSetupOk;
  ev.checklist.targetAlreadyConsumed = targetAlreadyConsumed;
  ev.checklist.slAlreadyInvalidated = slAlreadyInvalidated;
  ev.checklist.entryGapPct = entryGapPct;
  ev.checklist.entryTooFar = entryTooFar;

  if (!freshSetupOk) {
    ev.status = "WAITING";
    const staleDetail = `freshSetupOk=false (targetAlreadyConsumed=${targetAlreadyConsumed}, slAlreadyInvalidated=${slAlreadyInvalidated}, entryGapPct=${entryGapPct}%${
      isIntradayHtf ? `, max=${maxEntryGapPct}%` : ""
    })`;
    if (ev.reason.startsWith("Bekleniyor:")) {
      ev.reason = `${ev.reason}, ${staleDetail}`;
    } else {
      ev.reason = `Bekleniyor: ${staleDetail} — ${ev.reason}`;
    }
  }
  return ev;
}

export function evaluateGenericDatabaseStrategy(
  symbol: string,
  t: SymbolPaTelemetry,
  s: Record<string, any>
): StrategyLiveEvaluation {
  const defaultStopPct = getMinStopPctForSymbol(symbol);
  const code = String(s.strategyCode || "PA_CUSTOM");
  const htfTf = String(s.htfTimeframe || "4h");
  const ltfTf = String(s.ltfTimeframe || "1h");
  const mltfTf = String(s.mltfTimeframe || "15m");

  const {
    tp1R,
    tp2R,
    tp3R,
    plannedRR,
    entryMode,
    allowCounterTrend,
    marketRegimeFilter,
    resolvedStrategyName,
  } = extractStrategyTpAndEntryConfig(
    s,
    {
      tp1R: 1.5,
      tp2R: 2.5,
      tp3R: null,
      entryMode: "SINGLE_LIMIT",
    },
    symbol
  );
  const name = resolvedStrategyName;

  const isDailyOrWeeklyHtf =
    htfTf.toLowerCase() === "1d" || htfTf.toLowerCase() === "1w";
  const isHourlyHtf = htfTf.toLowerCase() === "1h";
  const htfTrend = isDailyOrWeeklyHtf
    ? t.htfTrend1d
    : isHourlyHtf
    ? t.htfTrend1h
    : t.htfTrend4h;
  const activeRange = isDailyOrWeeklyHtf
    ? t.range1d
    : isHourlyHtf
    ? t.range1h
    : t.range4h;

  const dir: "LONG" | "SHORT" = resolveDynamicStrategyDirection(
    htfTrend,
    activeRange,
    t.ltfTrend15m,
    allowCounterTrend
  );
  const quarterOk =
    (dir === "LONG" && activeRange.rangePos <= 0.5) ||
    (dir === "SHORT" && activeRange.rangePos >= 0.5);

  let regimeOk = true;
  if (marketRegimeFilter === "TREND_ONLY") {
    regimeOk =
      (htfTrend === "BULLISH" && dir === "LONG") ||
      (htfTrend === "BEARISH" && dir === "SHORT");
  } else if (marketRegimeFilter === "RANGE_SIDEWAYS_ONLY") {
    regimeOk = htfTrend === "RANGE_NEUTRAL";
  } else if (marketRegimeFilter === "RANGE_OR_WITH_TREND_ONLY") {
    regimeOk =
      htfTrend === "RANGE_NEUTRAL" ||
      (htfTrend === "BULLISH" && dir === "LONG") ||
      (htfTrend === "BEARISH" && dir === "SHORT");
  }
  if (!allowCounterTrend) {
    const isCt =
      (htfTrend === "BULLISH" && dir === "SHORT") ||
      (htfTrend === "BEARISH" && dir === "LONG");
    if (isCt) regimeOk = false;
  }

  const requiresBodyClose =
    String(s.confirmationRequirement || "MANDATORY_LTF_CONFIRMATION") ===
    "MANDATORY_LTF_CONFIRMATION";
  const confirmOk = !requiresBodyClose || t.msbBreakType === "BODY_CLOSE_INVALIDATION";
  const eligible = quarterOk && regimeOk && confirmOk;

  const baseFib = isDailyOrWeeklyHtf ? t.logFib1d : t.logFib4h;
  const dirFib = getDirectionalLogFib(symbol, baseFib, dir);
  const rawEntryPrice = dirFib.fib0618 || t.currentPrice;
  const resolvedEntryPrice = clampLimitEntryToActiveSide(
    dir,
    rawEntryPrice,
    t.currentPrice
  );

  return applyFreshSetupGate(symbol, t, {
    strategyCode: code,
    strategyName: name,
    htfTimeframe: htfTf,
    ltfTimeframe: ltfTf,
    mltfTimeframe: mltfTf,
    status: eligible ? "ELIGIBLE" : "WAITING",
    reason: eligible
      ? `${name} (${htfTf}/${ltfTf}/${mltfTf}) rejim ve değerleme koşulları onaylandı.`
      : `Bekleniyor: quarterOk=${quarterOk} (${activeRange.rangeQuarter}), regimeOk=${regimeOk} (${marketRegimeFilter}), confirmOk=${confirmOk}`,
    checklist: {
      htfTrend,
      rangeQuarter: activeRange.rangeQuarter,
      marketRegimeFilter,
      allowCounterTrend,
      quarterOk,
      regimeOk,
      confirmOk,
    },
    candidateSetup: buildStandardCandidateSetup(symbol, t, {
      direction: dir,
      marketTrend: htfTrend,
      htfTrend,
      htfPoiType: "UNTESTED_OB",
      rangeQuarter: activeRange.rangeQuarter,
      retracementMode: "OTE_0618_0705",
      msbBreakType: t.msbBreakType,
      confirmationType: "BREAKER_MSB",
      entryMode,
      entryPrice: resolvedEntryPrice,
      stopPct: defaultStopPct,
      tp1R,
      tp2R,
      tp3R,
      plannedRR,
      triggerRule: `${name} (${htfTf}/${ltfTf}/${mltfTf}) — Dinamik DB Kuralları`,
    }),
  });
}

export function evaluateAllStrategiesLive(
  symbol: string,
  t: SymbolPaTelemetry,
  dbStrategies?: Array<Record<string, any>>
): StrategyLiveEvaluation[] {
  const defaultStopPct = getMinStopPctForSymbol(symbol);
  const strategiesToEvaluate =
    Array.isArray(dbStrategies) && dbStrategies.length > 0
      ? dbStrategies
      : FALLBACK_OPTIMIZED_STRATEGIES;

  const evaluations: StrategyLiveEvaluation[] = [];

  for (const s of strategiesToEvaluate) {
    const code = String(s.strategyCode || "");
    const htfTimeframe = String(s.htfTimeframe || "4h");
    const ltfTimeframe = String(s.ltfTimeframe || "1h");
    const mltfTimeframe = String(s.mltfTimeframe || "15m");

    switch (code) {
      case "PA_HTF_BREAKER_CONFIRM": {
        const cfg = extractStrategyTpAndEntryConfig(
          s,
          {
            tp1R: 1.25,
            tp2R: 2.05,
            tp3R: null,
            entryMode: "SINGLE_LIMIT",
          },
          symbol
        );
        const symUpper = String(symbol || "BTCUSDT").toUpperCase().trim();
        const isEurOpt = symUpper === "EURUSD" && cfg.isOptimizedForSymbol;
        const dir: "LONG" | "SHORT" = resolveDynamicStrategyDirection(
          t.htfTrend4h,
          t.range4h,
          t.ltfTrend15m,
          cfg.allowCounterTrend
        );
        const dirFib4h = getDirectionalLogFib(symbol, t.logFib4h, dir);
        const entryPrice = clampLimitEntryToActiveSide(
          dir,
          dirFib4h.fib0618 || t.currentPrice,
          t.currentPrice
        );
        const quarterOk =
          (dir === "LONG" &&
            (t.range4h.rangeQuarter === "DISCOUNT_Q1_0_25" ||
              t.range4h.rangeQuarter === "EQUILIBRIUM_BELOW_Q2_25_50")) ||
          (dir === "SHORT" &&
            (t.range4h.rangeQuarter === "PREMIUM_Q4_75_100" ||
              t.range4h.rangeQuarter === "EQUILIBRIUM_ABOVE_Q3_50_75"));
        const obRegimeLockOk =
          !(
            t.htfTrend4h === "RANGE_NEUTRAL" &&
            t.range4h.rangeQuarter === "EQUILIBRIUM_ABOVE_Q3_50_75" &&
            dir === "LONG"
          ) &&
          !(
            t.htfTrend4h === "BULLISH" &&
            dir === "SHORT" &&
            t.range4h.rangeQuarter !== "PREMIUM_Q4_75_100" &&
            t.mondayRange.prevWeekSweepSide !== "PWH_SWEPT"
          );
        const sessionOk = isEurOpt ? t.session !== "ASIA" : true;
        const bodyCloseOk = t.msbBreakType === "BODY_CLOSE_INVALIDATION";
        const ctAllowed =
          cfg.allowCounterTrend ||
          t.htfTrend4h === "RANGE_NEUTRAL" ||
          (t.htfTrend4h === "BULLISH" && dir === "LONG") ||
          (t.htfTrend4h === "BEARISH" && dir === "SHORT");
        const eligible =
          quarterOk &&
          obRegimeLockOk &&
          sessionOk &&
          bodyCloseOk &&
          t.pois.untestedObCount > 0 &&
          ctAllowed;

        evaluations.push({
          strategyCode: code,
          strategyName: cfg.resolvedStrategyName,
          htfTimeframe,
          ltfTimeframe,
          mltfTimeframe,
          status: eligible ? "ELIGIBLE" : "WAITING",
          reason: eligible
            ? `4H Untested OB/PWL/PWH + ${t.range4h.rangeQuarter} (${t.session}) + 15m BODY_CLOSE_INVALIDATION Breaker MSB onaylandı.`
            : `Bekleniyor: quarterOk=${quarterOk} (${t.range4h.rangeQuarter}), obRegimeLockOk=${obRegimeLockOk}, sessionOk=${sessionOk} (${t.session}), bodyCloseMsb=${bodyCloseOk}, untestedObCount=${t.pois.untestedObCount}`,
          checklist: {
            quarterOk,
            obRegimeLockOk,
            sessionOk,
            bodyCloseOk,
            untestedObCount: t.pois.untestedObCount,
            rangeQuarter: t.range4h.rangeQuarter,
            allowCounterTrend: cfg.allowCounterTrend,
          },
          candidateSetup: buildStandardCandidateSetup(symbol, t, {
            direction: dir,
            marketTrend: t.htfTrend4h,
            htfTrend: t.htfTrend4h,
            htfPoiType: "UNTESTED_OB",
            rangeQuarter: t.range4h.rangeQuarter,
            retracementMode: "OTE_0618_0705",
            msbBreakType: "BODY_CLOSE_INVALIDATION",
            confirmationType: "BREAKER_MSB",
            entryMode: cfg.entryMode,
            entryPrice,
            stopPct: defaultStopPct,
            tp1R: cfg.tp1R,
            tp2R: cfg.tp2R,
            tp3R: cfg.tp3R,
            plannedRR: cfg.plannedRR,
            triggerRule: cfg.isOptimizedForSymbol
              ? isEurOpt
                ? `4H PWL/PWH/OB + No ASIA + CT waitH>=4.0s & Q1/Q4/NY_PM/FRI_LONDON Kilidi + 15m Breaker MSB (${cfg.tp1R}R/${cfg.tp2R}R/${cfg.tp3R}R)`
                : "4H Untested OB + Q1/Q2 Discount (veya Q3/Q4 Premium) + Wrong-Half/OB Rejim Kilidi + 15m Breaker MSB"
              : `4H Untested OB + 15m Breaker MSB (Base / Ham: ${cfg.tp1R}R TP1 / ${cfg.tp2R}R TP2)`,
          }),
        });
        break;
      }

      case "PA_MITIGATION_3TIER_SCALED": {
        const cfg = extractStrategyTpAndEntryConfig(
          s,
          {
            tp1R: 1.35,
            tp2R: 2.5,
            tp3R: 3.5,
            entryMode: "SCALED_3_TIER",
          },
          symbol
        );
        const symUpper = String(symbol || "BTCUSDT").toUpperCase().trim();
        const isEurOpt = symUpper === "EURUSD" && cfg.isOptimizedForSymbol;
        const dir: "LONG" | "SHORT" = resolveDynamicStrategyDirection(
          t.htfTrend4h,
          t.range4h,
          t.ltfTrend15m,
          cfg.allowCounterTrend
        );
        const dirFib4h = getDirectionalLogFib(symbol, t.logFib4h, dir);
        const entryPrice = clampLimitEntryToActiveSide(
          dir,
          dirFib4h.fib0500 || t.currentPrice,
          t.currentPrice
        );
        const bodyCloseOk = t.msbBreakType === "BODY_CLOSE_INVALIDATION";
        const quarterOk =
          (dir === "LONG" && t.range4h.rangePos <= 0.5) ||
          (dir === "SHORT" && t.range4h.rangePos >= 0.5);
        const rangeQ3FilterOk = isEurOpt
          ? !(
              t.htfTrend4h === "BULLISH" &&
              dir === "SHORT" &&
              t.range4h.rangeQuarter === "EQUILIBRIUM_ABOVE_Q3_50_75"
            )
          : t.htfTrend4h !== "RANGE_NEUTRAL" &&
            !(
              t.htfTrend4h === "BULLISH" &&
              dir === "SHORT" &&
              t.range4h.rangeQuarter === "EQUILIBRIUM_ABOVE_Q3_50_75"
            );
        const fridayAsiaLongOk = isEurOpt
          ? !(
              t.session === "ASIA" &&
              t.dayOfWeek === "FRI" &&
              dir === "LONG" &&
              t.htfTrend4h !== "BULLISH"
            )
          : true;
        const ctAllowed =
          cfg.allowCounterTrend ||
          t.htfTrend4h === "RANGE_NEUTRAL" ||
          (t.htfTrend4h === "BULLISH" && dir === "LONG") ||
          (t.htfTrend4h === "BEARISH" && dir === "SHORT");
        const eligible =
          bodyCloseOk &&
          quarterOk &&
          rangeQ3FilterOk &&
          fridayAsiaLongOk &&
          ctAllowed;

        evaluations.push({
          strategyCode: code,
          strategyName: cfg.resolvedStrategyName,
          htfTimeframe,
          ltfTimeframe,
          mltfTimeframe,
          status: eligible ? "ELIGIBLE" : "WAITING",
          reason: eligible
            ? `4H Failure Swing Mitigation + 3-Tier Scaled (25/50/25) + ${t.range4h.rangeQuarter} hazır.`
            : `Bekleniyor: quarterOk=${quarterOk} (rangePos=${t.range4h.rangePos}), rangeQ3FilterOk=${rangeQ3FilterOk}, bodyCloseMsb=${bodyCloseOk}, fridayAsiaLongOk=${fridayAsiaLongOk}`,
          checklist: {
            quarterOk,
            rangeQ3FilterOk,
            bodyCloseOk,
            fridayAsiaLongOk,
            rangePos: t.range4h.rangePos,
            allowCounterTrend: cfg.allowCounterTrend,
          },
          candidateSetup: buildStandardCandidateSetup(symbol, t, {
            direction: dir,
            marketTrend: t.htfTrend4h,
            htfTrend: t.htfTrend4h,
            htfPoiType: "MITIGATION_BLOCK",
            rangeQuarter: t.range4h.rangeQuarter,
            retracementMode: "MITIGATION_3TIER_ZONE",
            msbBreakType: "BODY_CLOSE_INVALIDATION",
            confirmationType: "MITIGATION",
            entryMode: cfg.entryMode,
            entryPrice,
            stopPct: defaultStopPct,
            tp1R: cfg.tp1R,
            tp2R: cfg.tp2R,
            tp3R: cfg.tp3R,
            plannedRR: cfg.plannedRR,
            triggerRule: cfg.isOptimizedForSymbol
              ? isEurOpt
                ? `4H PWL/PWH Failure Swing Mitigation + 15m Body Close MSB + 0.080%<=Span<=0.180% + waitH<=24s + No FRI ASIA Non-Trend Long (${cfg.tp1R}R/${cfg.tp2R}R/${cfg.tp3R}R)`
                : "Failure Swing Mitigation Block + Range/Q3 Filtresi + %25/%50/%25 3 Kademeli Limit Giriş"
              : `Failure Swing Mitigation Block + %25/%50/%25 3 Kademeli Limit Giriş (Base / Ham: ${cfg.tp1R}R TP1 / ${cfg.tp2R}R TP2)`,
          }),
        });
        break;
      }

      case "PA_SFP_CONFIRMATION_BAR": {
        const cfg = extractStrategyTpAndEntryConfig(
          s,
          {
            tp1R: 1.2,
            tp2R: 2.3,
            tp3R: null,
            entryMode: "MARKET_CONFIRM",
          },
          symbol
        );
        const symUpper = String(symbol || "BTCUSDT").toUpperCase().trim();
        const isEurOpt = symUpper === "EURUSD" && cfg.isOptimizedForSymbol;
        const sfpActive =
          t.pois.sfpDetected15m !== "NONE" && t.pois.sfpConfirmationBarClosed;
        const dir: "LONG" | "SHORT" =
          t.pois.sfpDetected15m === "BEARISH_SFP"
            ? "SHORT"
            : t.pois.sfpDetected15m === "BULLISH_SFP"
            ? "LONG"
            : t.htfTrend4h === "BEARISH"
            ? "SHORT"
            : "LONG";
        const stopInBand = isEurOpt ? 0.35 : 0.42;
        const withTrendOrRange =
          t.htfTrend4h === "RANGE_NEUTRAL" ||
          (t.htfTrend4h === "BULLISH" && dir === "LONG") ||
          (t.htfTrend4h === "BEARISH" && dir === "SHORT");
        const rangeExtremityOk = isEurOpt
          ? (t.htfTrend4h === "BULLISH" && dir === "LONG") ||
            (t.htfTrend4h === "BEARISH" && dir === "SHORT") ||
            (dir === "LONG" && t.range4h.rangeQuarter === "DISCOUNT_Q1_0_25") ||
            (dir === "SHORT" && t.range4h.rangeQuarter === "PREMIUM_Q4_75_100")
          : true;
        const fridayRangeOk = isEurOpt
          ? !(t.htfTrend4h === "RANGE_NEUTRAL" && t.dayOfWeek === "FRI")
          : true;
        const srGapMinOk = isEurOpt ? t.srGapPct >= 0.03 : true;
        const eligible =
          sfpActive &&
          withTrendOrRange &&
          rangeExtremityOk &&
          fridayRangeOk &&
          srGapMinOk;

        evaluations.push({
          strategyCode: code,
          strategyName: cfg.resolvedStrategyName,
          htfTimeframe,
          ltfTimeframe,
          mltfTimeframe,
          status: eligible ? "ELIGIBLE" : "WAITING",
          reason: eligible
            ? `SFP (${t.pois.sfpDetected15m}) + Onay Mumu kapandı (${t.range4h.rangeQuarter}, stop bandı ${isEurOpt ? "[0.31%-0.45%]" : "[0.31%-1.20%]"}).`
            : `Bekleniyor: sfpDetected15m=${t.pois.sfpDetected15m}, confirmationBarClosed=${t.pois.sfpConfirmationBarClosed}, withTrendOrRange=${withTrendOrRange}, rangeExtremityOk=${rangeExtremityOk} (${t.range4h.rangeQuarter}), fridayRangeOk=${fridayRangeOk} (${t.dayOfWeek}), srGapMinOk=${srGapMinOk} (${t.srGapPct}%)`,
          checklist: {
            sfpDetected15m: t.pois.sfpDetected15m,
            sfpConfirmationBarClosed: t.pois.sfpConfirmationBarClosed,
            withTrendOrRange,
            rangeExtremityOk,
            fridayRangeOk,
            srGapMinOk,
            stopDistanceBand: isEurOpt ? "0.31% - 0.45%" : "0.31% - 1.20%",
            allowCounterTrend: cfg.allowCounterTrend,
          },
          candidateSetup: buildStandardCandidateSetup(symbol, t, {
            direction: dir,
            marketTrend: t.htfTrend4h,
            htfTrend: t.htfTrend4h,
            htfPoiType: "PREV_HIGH_LOW",
            rangeQuarter: t.range4h.rangeQuarter,
            retracementMode: "SHALLOW_0382_SFP",
            msbBreakType: "WICK_ONLY_SWEEP",
            confirmationType: "SFP_ONAY_MUMU",
            entryMode: cfg.entryMode,
            entryPrice: t.currentPrice,
            stopPct: stopInBand,
            tp1R: cfg.tp1R,
            tp2R: cfg.tp2R,
            tp3R: cfg.tp3R,
            plannedRR: cfg.plannedRR,
            triggerRule: cfg.isOptimizedForSymbol
              ? isEurOpt
                ? `Swing Likidite Avı (Q1/Q4 Range Uç Bölge + No FRI Range + srGapPct>=0.03%) + Onay Mumu + 0.31%<=SL<=0.45% (${cfg.tp1R}R/${cfg.tp2R}R)`
                : "Swing Likidite Avı (Wick Sweep + İçeride Kapanış) + Onay Mumu Kapanışı + 0.31%<=SL<=1.20% + Anti-Chase"
              : `Swing Likidite Avı + Onay Mumu Kapanışı (Base / Ham: ${cfg.tp1R}R TP1 / ${cfg.tp2R}R TP2)`,
          }),
        });
        break;
      }

      case "PA_FAST_TREND_0382_IC": {
        const cfg = extractStrategyTpAndEntryConfig(
          s,
          {
            tp1R: 1.35,
            tp2R: 2.5,
            tp3R: 3.5,
            entryMode: "SINGLE_LIMIT",
          },
          symbol
        );
        const symUpper = String(symbol || "BTCUSDT").toUpperCase().trim();
        const isXauOpt = symUpper === "XAUUSD" && cfg.isOptimizedForSymbol;
        const isEurOpt = symUpper === "EURUSD" && cfg.isOptimizedForSymbol;
        const hasTrend =
          (t.htfTrend1d === "BULLISH" || t.htfTrend1d === "BEARISH") &&
          (t.htfTrend4h === "BULLISH" || t.htfTrend4h === "BEARISH");
        const dir: "LONG" | "SHORT" =
          t.htfTrend4h === "BEARISH" ? "SHORT" : "LONG";
        const dirFib4h = getDirectionalLogFib(symbol, t.logFib4h, dir);
        const near0382 =
          Math.abs(t.currentPrice - dirFib4h.fib0382) /
            Math.max(1e-8, t.currentPrice) <=
          0.008;
        const hasIc = t.pois.icZone1h !== null;
        const srGapThreshold = isXauOpt || isEurOpt ? 0.35 : 0.9;
        const srGapOk =
          isXauOpt || isEurOpt ? t.srGapPct <= 0.35 : t.isTightSrFlip;
        const entryRef = dirFib4h.fib0382 || t.currentPrice;
        const entryPrice = clampLimitEntryToActiveSide(
          dir,
          entryRef,
          t.currentPrice
        );
        const icGapPct =
          hasIc && t.pois.icZone1h
            ? Number(
                (
                  (Math.abs(entryRef - t.pois.icZone1h.eq) /
                    Math.max(1e-8, entryRef)) *
                  100
                ).toFixed(2)
              )
            : 999;
        const icGapOk = isXauOpt ? icGapPct <= 0.5 : hasIc;
        const quarterOk = isXauOpt
          ? !(dir === "LONG" && t.range4h.rangeQuarter === "PREMIUM_Q4_75_100")
          : true;
        const sessionOk = isXauOpt
          ? t.session !== "NY_PM"
          : isEurOpt
          ? !(t.session === "ASIA" && t.reclaimDepth > 0.25) &&
            !(
              t.session === "NY_PM" &&
              dir === "LONG" &&
              (t.dayOfWeek === "MON" || t.dayOfWeek === "TUE")
            )
          : true;
        const eligible =
          hasTrend &&
          near0382 &&
          hasIc &&
          srGapOk &&
          icGapOk &&
          quarterOk &&
          sessionOk;

        evaluations.push({
          strategyCode: code,
          strategyName: cfg.resolvedStrategyName,
          htfTimeframe,
          ltfTimeframe,
          mltfTimeframe,
          status: eligible ? "ELIGIBLE" : "WAITING",
          reason: eligible
            ? `1D/4H Güçlü Trend (${t.htfTrend4h}) + 0.382 Log Fib + S/R Kesişim (srGapPct=${t.srGapPct}%<=${srGapThreshold}%) + 1H IC onaylandı.`
            : `Bekleniyor: htfTrend4h=${t.htfTrend4h}, near0382=${near0382}, srGapOk=${srGapOk} (${t.srGapPct}%<=${srGapThreshold}%), icGapOk=${icGapOk} (${icGapPct}%), quarterOk=${quarterOk} (${t.range4h.rangeQuarter}), sessionOk=${sessionOk} (${t.session}/${t.dayOfWeek})`,
          checklist: {
            htfTrend1d: t.htfTrend1d,
            htfTrend4h: t.htfTrend4h,
            near0382,
            srGapPct: t.srGapPct,
            srGapOk,
            icGapPct,
            icGapOk,
            quarterOk,
            sessionOk,
            hasIc,
            allowCounterTrend: cfg.allowCounterTrend,
          },
          candidateSetup: buildStandardCandidateSetup(symbol, t, {
            direction: dir,
            marketTrend:
              t.htfTrend4h === "RANGE_NEUTRAL" ? "BULLISH" : t.htfTrend4h,
            htfTrend:
              t.htfTrend1d === "RANGE_NEUTRAL" ? "BULLISH" : t.htfTrend1d,
            htfPoiType: "IC_1H",
            rangeQuarter: t.range4h.rangeQuarter,
            retracementMode: "FAST_0382",
            msbBreakType: "BODY_CLOSE_INVALIDATION",
            confirmationType: "BREAKER_MSB",
            entryMode: cfg.entryMode,
            entryPrice,
            stopPct:
              isXauOpt && dir === "SHORT"
                ? Math.min(defaultStopPct, 0.85)
                : defaultStopPct,
            tp1R: cfg.tp1R,
            tp2R: cfg.tp2R,
            tp3R: cfg.tp3R,
            plannedRR: cfg.plannedRR,
            triggerRule: cfg.isOptimizedForSymbol
              ? isXauOpt
                ? `1D/4H WITH_TREND + Log Fib 0.382 & S/R Mikro-Kesişim (srGapPct<=0.35%, icGapPct<=0.50%) + No PREMIUM_Q4 Long + No NY_PM (${cfg.tp1R}R TP1 / ${cfg.tp2R}R TP2)`
                : isEurOpt
                ? `1D/4H WITH_TREND + Log Fib 0.382 & S/R Kesişim (srGapPct<=0.35%) + ASIA Sığ IC (<=0.25) + No MON/TUE NY_PM Long (${cfg.tp1R}R/${cfg.tp2R}R/${cfg.tp3R}R)`
                : "1D/4H WITH_TREND + Log Fib 0.382 & Old High/Low S/R Kesişimi (srGapPct<=0.90%) + 1H IC"
              : `1D/4H WITH_TREND + Log Fib 0.382 + 1H IC (Base / Ham: ${cfg.tp1R}R TP1 / ${cfg.tp2R}R TP2)`,
          }),
        });
        break;
      }

      case "PA_LOG_OTE_PYRAMID": {
        const cfg = extractStrategyTpAndEntryConfig(
          s,
          {
            tp1R: 1.85,
            tp2R: 2.8,
            tp3R: 4.0,
            entryMode: "PYRAMID_OTE",
          },
          symbol
        );
        const has1dTrend =
          t.htfTrend1d === "BULLISH" || t.htfTrend1d === "BEARISH";
        const dir: "LONG" | "SHORT" =
          t.htfTrend1d === "BEARISH" ? "SHORT" : "LONG";
        const dirFib1d = getDirectionalLogFib(symbol, t.logFib1d, dir);
        const entryPrice = clampLimitEntryToActiveSide(
          dir,
          dirFib1d.fib0705 || dirFib1d.fib0660 || t.currentPrice,
          t.currentPrice
        );
        const quarterOk =
          (dir === "LONG" &&
            (t.range1d.rangeQuarter === "DISCOUNT_Q1_0_25" ||
              t.range1d.rangeQuarter === "EQUILIBRIUM_BELOW_Q2_25_50")) ||
          (dir === "SHORT" &&
            (t.range1d.rangeQuarter === "PREMIUM_Q4_75_100" ||
              t.range1d.rangeQuarter === "EQUILIBRIUM_ABOVE_Q3_50_75"));
        const eligible = has1dTrend && quarterOk && t.isTightSrFlip;

        evaluations.push({
          strategyCode: code,
          strategyName: cfg.resolvedStrategyName,
          htfTimeframe,
          ltfTimeframe,
          mltfTimeframe,
          status: eligible ? "ELIGIBLE" : "WAITING",
          reason: eligible
            ? `1D Trend (${t.htfTrend1d}) + ${t.range1d.rangeQuarter} + S/R Flip Dar Kesişim (srGapPct=${t.srGapPct}% <= 0.90%) onaylandı.`
            : `Bekleniyor: has1dTrend=${has1dTrend} (${t.htfTrend1d}), quarterOk=${quarterOk} (${t.range1d.rangeQuarter}), isTightSrFlip=${t.isTightSrFlip} (srGapPct=${t.srGapPct}% <= 0.90%)`,
          checklist: {
            htfTrend1d: t.htfTrend1d,
            rangeQuarter1d: t.range1d.rangeQuarter,
            srGapPct: t.srGapPct,
            isTightSrFlip: t.isTightSrFlip,
            allowCounterTrend: cfg.allowCounterTrend,
          },
          candidateSetup: buildStandardCandidateSetup(symbol, t, {
            direction: dir,
            marketTrend:
              t.htfTrend1d === "RANGE_NEUTRAL" ? "BULLISH" : t.htfTrend1d,
            htfTrend:
              t.htfTrend1d === "RANGE_NEUTRAL" ? "BULLISH" : t.htfTrend1d,
            htfPoiType: "SR_FLIP_OTE",
            rangeQuarter: t.range1d.rangeQuarter,
            retracementMode: "OTE_0618_0786",
            msbBreakType: "BODY_CLOSE_INVALIDATION",
            confirmationType: "BREAKER_MSB",
            entryMode: cfg.entryMode,
            entryPrice,
            stopPct: defaultStopPct,
            tp1R: cfg.tp1R,
            tp2R: cfg.tp2R,
            tp3R: cfg.tp3R,
            plannedRR: cfg.plannedRR,
            triggerRule: cfg.isOptimizedForSymbol
              ? "1D/4H WITH_TREND S/R Flip + Log OTE (0.618/0.66/0.705/0.786) [10/20/30/40] Piramit + srGapPct<=0.90% + waitH<=72s"
              : `1D/4H WITH_TREND S/R Flip + Log OTE [10/20/30/40] Piramit (Base / Ham: ${cfg.tp1R}R TP1 / ${cfg.tp2R}R TP2)`,
          }),
        });
        break;
      }

      case "PA_RANGE_DEVIATION_RECLAIM": {
        const cfg = extractStrategyTpAndEntryConfig(
          s,
          {
            tp1R: 1.35,
            tp2R: 2.4,
            tp3R: 4.0,
            entryMode: "SINGLE_LIMIT",
          },
          symbol
        );
        const symUpper = String(symbol || "BTCUSDT").toUpperCase().trim();
        const isXauOpt = symUpper === "XAUUSD" && cfg.isOptimizedForSymbol;
        const isEurOpt = symUpper === "EURUSD" && cfg.isOptimizedForSymbol;
        const devLong =
          t.range4h.deviationBelowLow &&
          t.range4h.reclaimedInsideRange &&
          t.range4h.rangeQuarter === "DISCOUNT_Q1_0_25";
        const devShort =
          t.range4h.deviationAboveHigh &&
          t.range4h.reclaimedInsideRange &&
          t.range4h.rangeQuarter === "PREMIUM_Q4_75_100";
        const dir: "LONG" | "SHORT" = devShort ? "SHORT" : "LONG";
        const regimeOk =
          t.htfTrend4h === "RANGE_NEUTRAL" ||
          (t.htfTrend4h === "BULLISH" && dir === "LONG") ||
          (t.htfTrend4h === "BEARISH" && dir === "SHORT");
        const asiaShortOk = isXauOpt
          ? !(t.session === "ASIA" && dir === "SHORT")
          : true;
        const eurRangeSessionOk = isEurOpt
          ? !(
              t.htfTrend4h === "RANGE_NEUTRAL" &&
              (t.session === "NY_PM" ||
                (t.session === "ASIA" && t.dayOfWeek === "MON"))
            )
          : true;
        const eligible =
          (devLong || devShort) &&
          regimeOk &&
          asiaShortOk &&
          eurRangeSessionOk &&
          t.msbBreakType === "BODY_CLOSE_INVALIDATION";

        evaluations.push({
          strategyCode: code,
          strategyName: cfg.resolvedStrategyName,
          htfTimeframe,
          ltfTimeframe,
          mltfTimeframe,
          status: eligible ? "ELIGIBLE" : "WAITING",
          reason: eligible
            ? `60-Bar Log Range Sapması + Reclaim + ${t.range4h.rangeQuarter} (RANGE_OR_WITH_TREND_ONLY) onaylandı.`
            : `Bekleniyor: devLong=${devLong}, devShort=${devShort}, regimeOk=${regimeOk} (${t.htfTrend4h}), asiaShortOk=${asiaShortOk}, eurRangeSessionOk=${eurRangeSessionOk} (${t.session}/${t.dayOfWeek}), rangeQuarter=${t.range4h.rangeQuarter}`,
          checklist: {
            deviationBelowLow: t.range4h.deviationBelowLow,
            deviationAboveHigh: t.range4h.deviationAboveHigh,
            reclaimedInsideRange: t.range4h.reclaimedInsideRange,
            regimeOk,
            asiaShortOk,
            eurRangeSessionOk,
            allowCounterTrend: cfg.allowCounterTrend,
            rangeQuarter: t.range4h.rangeQuarter,
          },
          candidateSetup: buildStandardCandidateSetup(symbol, t, {
            direction: dir,
            marketTrend:
              t.htfTrend4h === "RANGE_NEUTRAL"
                ? "RANGE_NEUTRAL"
                : dir === "LONG"
                ? "BULLISH"
                : "BEARISH",
            htfTrend: t.htfTrend4h,
            htfPoiType: "RANGE_BOUNDARY",
            rangeQuarter:
              dir === "LONG" ? "DISCOUNT_Q1_0_25" : "PREMIUM_Q4_75_100",
            retracementMode: "RANGE_RECLAIM_RETEST",
            msbBreakType: "BODY_CLOSE_INVALIDATION",
            confirmationType: "SFP_RECLAIM_MSB",
            entryMode: cfg.entryMode,
            entryPrice: t.currentPrice,
            stopPct: defaultStopPct,
            tp1R: cfg.tp1R,
            tp2R: cfg.tp2R,
            tp3R: cfg.tp3R,
            plannedRR: cfg.plannedRR,
            triggerRule: cfg.isOptimizedForSymbol
              ? isXauOpt
                ? `60-Bar Log Range Sapması + RANGE_OR_WITH_TREND_ONLY + No ASIA Short + 3-Kademeli Çıkış (${cfg.tp1R}R/${cfg.tp2R}R/${cfg.tp3R}R)`
                : isEurOpt
                ? `60-Bar Log Range Sapması + RANGE_OR_WITH_TREND_ONLY + No RANGE_NEUTRAL NY_PM/MON_ASIA + 3-Kademeli Çıkış (${cfg.tp1R}R/${cfg.tp2R}R/${cfg.tp3R}R)`
                : "60-Bar Log Range 1.0/0.0 Sapması (Deviation) + RANGE_OR_WITH_TREND_ONLY + Kanal İçi Reclaim + 3-Kademeli Çıkış"
              : `60-Bar Log Range Sapması (Deviation) + Kanal İçi Reclaim (Base / Ham: ${cfg.tp1R}R TP1 / ${cfg.tp2R}R TP2)`,
          }),
        });
        break;
      }

      case "PA_MONDAY_PREVWEEK_SWEEP": {
        const cfg = extractStrategyTpAndEntryConfig(
          s,
          {
            tp1R: 1.1,
            tp2R: 2.0,
            tp3R: 2.8,
            entryMode: "SINGLE_LIMIT",
          },
          symbol
        );
        const symUpper = String(symbol || "BTCUSDT").toUpperCase().trim();
        const isEurOpt = symUpper === "EURUSD" && cfg.isOptimizedForSymbol;
        const windowOk = t.mondayRange.isTueThuWindow;
        const eurSessionWindowOk = isEurOpt
          ? !(t.dayOfWeek === "TUE" && t.session === "NY_PM") &&
            !(t.dayOfWeek === "THU" && t.session === "NY_AM")
          : true;
        const dir: "LONG" | "SHORT" =
          t.mondayRange.mondaySweepSide !== "NONE"
            ? t.mondayRange.mondaySweepSide === "HIGH_SWEPT"
              ? "SHORT"
              : "LONG"
            : t.mondayRange.prevWeekSweepSide === "PWH_SWEPT"
            ? "SHORT"
            : "LONG";
        const mondaySpan = Math.max(
          1e-8,
          t.mondayRange.mondayHigh - t.mondayRange.mondayLow
        );
        const woNearBoundary =
          dir === "LONG"
            ? Math.abs(t.WO - t.mondayRange.mondayLow) / mondaySpan <= 0.28
            : Math.abs(t.mondayRange.mondayHigh - t.WO) / mondaySpan <= 0.28;
        const pwlPwhOrWoConfluence =
          t.mondayRange.prevWeekSweepSide !== "NONE" || woNearBoundary;
        const mandatoryMondayReclaim = t.mondayRange.mondayReclaimed;
        const mondayDevRatio =
          typeof t.mondayRange.mondayDevRatio === "number"
            ? t.mondayRange.mondayDevRatio
            : 0;
        const maxDevRatio = isEurOpt ? 0.48 : 0.618;
        const mondayDevRatioOk = mondayDevRatio <= maxDevRatio;
        const eligible =
          windowOk &&
          eurSessionWindowOk &&
          pwlPwhOrWoConfluence &&
          mandatoryMondayReclaim &&
          mondayDevRatioOk;

        evaluations.push({
          strategyCode: code,
          strategyName: cfg.resolvedStrategyName,
          htfTimeframe,
          ltfTimeframe,
          mltfTimeframe,
          status: eligible ? "ELIGIBLE" : "WAITING",
          reason: eligible
            ? `Salı-Perşembe Penceresi (${t.dayOfWeek}/${t.session}) + PWL/PWH/WO Kesişimi + Zorunlu Monday Reclaim (devRatio=${mondayDevRatio}<=${maxDevRatio}) onaylandı.`
            : `Bekleniyor: isTueThuWindow=${windowOk} (day=${t.dayOfWeek}), eurSessionWindowOk=${eurSessionWindowOk} (${t.dayOfWeek}/${t.session}), pwlPwhOrWoConfluence=${pwlPwhOrWoConfluence}, mondayReclaimed=${mandatoryMondayReclaim}, mondayDevRatioOk=${mondayDevRatioOk} (${mondayDevRatio}<=${maxDevRatio})`,
          checklist: {
            dayOfWeek: t.dayOfWeek,
            isTueThuWindow: windowOk,
            eurSessionWindowOk,
            mondaySweepSide: t.mondayRange.mondaySweepSide,
            mondayReclaimed: mandatoryMondayReclaim,
            mondayDevRatio,
            mondayDevRatioOk,
            prevWeekSweepSide: t.mondayRange.prevWeekSweepSide,
            pwlPwhOrWoConfluence,
          },
          candidateSetup: buildStandardCandidateSetup(symbol, t, {
            direction: dir,
            marketTrend: t.htfTrend4h,
            htfTrend: t.htfTrend4h,
            htfPoiType: "MONDAY_OR_PWH_PWL",
            rangeQuarter: t.range4h.rangeQuarter,
            retracementMode: "MONDAY_DEV_RECLAIM",
            msbBreakType: "BODY_CLOSE_INVALIDATION",
            confirmationType: "SFP_MSB_COMBINED",
            entryMode: cfg.entryMode,
            entryPrice: t.currentPrice,
            stopPct: defaultStopPct,
            tp1R: cfg.tp1R,
            tp2R: cfg.tp2R,
            tp3R: cfg.tp3R,
            plannedRR: cfg.plannedRR,
            triggerRule: cfg.isOptimizedForSymbol
              ? isEurOpt
                ? `Salı-Perşembe (No TUE NY_PM / No THU NY_AM) + PWL/PWH/WO Kesişimi + Monday Boundary Reclaim (${cfg.tp1R}R/${cfg.tp2R}R/${cfg.tp3R}R)`
                : "Salı-Perşembe (TUE-THU) Monday High/Low & PWL/PWH/WO Kesişimi + Zorunlu Monday Boundary Reclaim + 1.10R/2.00R/2.80R"
              : `Salı-Perşembe (TUE-THU) Monday High/Low & PWL/PWH/WO Kesişimi + Monday Boundary Reclaim (Base / Ham: ${cfg.tp1R}R TP1 / ${cfg.tp2R}R TP2)`,
          }),
        });
        break;
      }

      case "PA_FAKE_MSB_TRAP_REVERSAL": {
        const cfg = extractStrategyTpAndEntryConfig(
          s,
          {
            tp1R: 1.25,
            tp2R: 2.25,
            tp3R: 3.1,
            entryMode: "SINGLE_LIMIT",
          },
          symbol
        );
        const trapActive = t.pois.fakeMsbDetected15m !== "NONE";
        const sweepDepthOk = t.pois.sweepDepthPct15m <= 0.85;
        const dir: "LONG" | "SHORT" =
          t.pois.fakeMsbDetected15m === "BEARISH_TRAP_REVERSAL"
            ? "SHORT"
            : t.htfTrend4h === "BEARISH"
            ? "SHORT"
            : "LONG";
        const withTrendOk =
          (t.htfTrend4h === "BULLISH" && dir === "LONG") ||
          (t.htfTrend4h === "BEARISH" && dir === "SHORT");
        const quarterOk =
          (dir === "LONG" &&
            (t.range4h.rangeQuarter === "DISCOUNT_Q1_0_25" ||
              t.range4h.rangeQuarter === "EQUILIBRIUM_BELOW_Q2_25_50")) ||
          (dir === "SHORT" &&
            (t.range4h.rangeQuarter === "PREMIUM_Q4_75_100" ||
              t.range4h.rangeQuarter === "EQUILIBRIUM_ABOVE_Q3_50_75"));
        const eligible =
          trapActive && sweepDepthOk && withTrendOk && quarterOk;

        evaluations.push({
          strategyCode: code,
          strategyName: cfg.resolvedStrategyName,
          htfTimeframe,
          ltfTimeframe,
          mltfTimeframe,
          status: eligible ? "ELIGIBLE" : "WAITING",
          reason: eligible
            ? `4H Trend (${t.htfTrend4h}) + 15m Fake MSB Tuzağı (sweepDepthPct=${t.pois.sweepDepthPct15m}%<=0.85%) + ${t.range4h.rangeQuarter} onaylandı.`
            : `Bekleniyor: fakeMsbDetected15m=${t.pois.fakeMsbDetected15m}, sweepDepthOk=${sweepDepthOk} (${t.pois.sweepDepthPct15m}%<=0.85%), withTrendOk=${withTrendOk} (${t.htfTrend4h}), quarterOk=${quarterOk}`,
          checklist: {
            fakeMsbDetected15m: t.pois.fakeMsbDetected15m,
            sweepDepthPct15m: t.pois.sweepDepthPct15m,
            sweepDepthOk,
            withTrendOk,
            quarterOk,
            allowCounterTrend: cfg.allowCounterTrend,
          },
          candidateSetup: buildStandardCandidateSetup(symbol, t, {
            direction: dir,
            marketTrend:
              t.htfTrend4h === "RANGE_NEUTRAL" ? "BULLISH" : t.htfTrend4h,
            htfTrend:
              t.htfTrend4h === "RANGE_NEUTRAL" ? "BULLISH" : t.htfTrend4h,
            htfPoiType: "HTF_OB_FVG_CONFLUENCE",
            rangeQuarter: t.range4h.rangeQuarter,
            retracementMode: "FAKE_MSB_RECLAIM",
            msbBreakType: "BODY_CLOSE_INVALIDATION",
            confirmationType: "FAKE_MSB_COUNTER_BREAK",
            entryMode: cfg.entryMode,
            entryPrice: t.currentPrice,
            stopPct: defaultStopPct,
            tp1R: cfg.tp1R,
            tp2R: cfg.tp2R,
            tp3R: cfg.tp3R,
            plannedRR: cfg.plannedRR,
            triggerRule: cfg.isOptimizedForSymbol
              ? "4H OB/FVG içinde 15m Sahte MSB Tuzağı (sweepDepthPct<=0.85%) + Ters Yöne Gövde Kapanışlı Reclaim + 1.25R/2.25R/3.10R"
              : `4H OB/FVG içinde 15m Sahte MSB Tuzağı + Ters Yöne Gövde Kapanışlı Reclaim (Base / Ham: ${cfg.tp1R}R TP1 / ${cfg.tp2R}R TP2)`,
          }),
        });
        break;
      }

      case "PA_EQH_SWEEP_SR_FLIP_IC": {
        const cfg = extractStrategyTpAndEntryConfig(
          s,
          {
            tp1R: 1.35,
            tp2R: 2.4,
            tp3R: null,
            entryMode: "SINGLE_LIMIT",
          },
          symbol
        );
        const symUpper = String(symbol || "BTCUSDT").toUpperCase().trim();
        const isEurOpt = symUpper === "EURUSD" && cfg.isOptimizedForSymbol;
        const dir: "LONG" | "SHORT" = resolveDynamicStrategyDirection(
          t.htfTrend4h,
          t.range4h,
          t.ltfTrend15m,
          cfg.allowCounterTrend
        );
        const dirFib4h = getDirectionalLogFib(symbol, t.logFib4h, dir);
        const entryPrice = clampLimitEntryToActiveSide(
          dir,
          t.pois.icZone1h?.eq || dirFib4h.fib0618 || t.currentPrice,
          t.currentPrice
        );
        const reclaimDepthOk = t.reclaimDepth > 0 && t.reclaimDepth <= 0.65;
        const isCtLong = dir === "LONG" && t.htfTrend4h === "BEARISH";
        const isCtShort = dir === "SHORT" && t.htfTrend4h === "BULLISH";
        const xauCtLongLockOk =
          !(symUpper === "XAUUSD" && cfg.isOptimizedForSymbol && isCtLong) ||
          t.range4h.rangeQuarter === "DISCOUNT_Q1_0_25";
        const eurNyAmValuationOk =
          !isEurOpt ||
          t.session !== "NY_AM" ||
          (isCtLong
            ? t.range4h.rangeQuarter === "DISCOUNT_Q1_0_25"
            : isCtShort
            ? t.range4h.rangeQuarter === "PREMIUM_Q4_75_100"
            : dir === "LONG"
            ? t.range4h.rangeQuarter === "DISCOUNT_Q1_0_25" ||
              t.range4h.rangeQuarter === "EQUILIBRIUM_BELOW_Q2_25_50"
            : t.range4h.rangeQuarter === "EQUILIBRIUM_ABOVE_Q3_50_75" ||
              t.range4h.rangeQuarter === "PREMIUM_Q4_75_100");
        const roomToTargetOk =
          ((dir === "LONG" &&
            t.range4h.rangeQuarter !== "PREMIUM_Q4_75_100") ||
            (dir === "SHORT" &&
              t.range4h.rangeQuarter !== "DISCOUNT_Q1_0_25")) &&
          xauCtLongLockOk &&
          eurNyAmValuationOk;
        const sessionOk =
          symUpper === "XAUUSD" && cfg.isOptimizedForSymbol
            ? t.session !== "NY_PM"
            : isEurOpt
            ? t.session === "LONDON" || t.session === "NY_AM"
            : true;
        const regimeOk =
          cfg.marketRegimeFilter === "TREND_ONLY"
            ? t.htfTrend4h === "BULLISH" || t.htfTrend4h === "BEARISH"
            : true;
        const ctAllowed =
          cfg.allowCounterTrend ||
          t.htfTrend4h === "RANGE_NEUTRAL" ||
          (t.htfTrend4h === "BULLISH" && dir === "LONG") ||
          (t.htfTrend4h === "BEARISH" && dir === "SHORT");
        const hasIc = t.pois.icZone1h !== null;
        const eligible =
          reclaimDepthOk &&
          roomToTargetOk &&
          sessionOk &&
          regimeOk &&
          ctAllowed &&
          hasIc &&
          t.msbBreakType === "BODY_CLOSE_INVALIDATION";

        evaluations.push({
          strategyCode: code,
          strategyName: cfg.resolvedStrategyName,
          htfTimeframe,
          ltfTimeframe,
          mltfTimeframe,
          status: eligible ? "ELIGIBLE" : "WAITING",
          reason: eligible
            ? `EQH/EQL Sweep + S/R Flip + 1H IC + reclaimDepth=${t.reclaimDepth} (<=0.65) + ${t.range4h.rangeQuarter} (${t.session}) onaylandı.`
            : `Bekleniyor: reclaimDepthOk=${reclaimDepthOk} (${t.reclaimDepth}), roomToTargetOk=${roomToTargetOk} (${t.range4h.rangeQuarter}), sessionOk=${sessionOk} (${t.session}), regimeOk=${regimeOk} (${t.htfTrend4h}), hasIc1h=${hasIc}`,
          checklist: {
            reclaimDepth: t.reclaimDepth,
            reclaimDepthOk,
            roomToTargetOk,
            sessionOk,
            regimeOk,
            hasIc1h: hasIc,
            rangeQuarter: t.range4h.rangeQuarter,
            allowCounterTrend: cfg.allowCounterTrend,
          },
          candidateSetup: buildStandardCandidateSetup(symbol, t, {
            direction: dir,
            marketTrend: t.htfTrend4h,
            htfTrend: t.htfTrend4h,
            htfPoiType: "EQH_EQL_SR_FLIP_IC",
            rangeQuarter: t.range4h.rangeQuarter,
            retracementMode: "OTE_0618_0705",
            msbBreakType: "BODY_CLOSE_INVALIDATION",
            confirmationType: "EQH_SWEEP_PLUS_MSB",
            entryMode: cfg.entryMode,
            entryPrice,
            stopPct: isEurOpt ? Math.min(defaultStopPct, 0.22) : defaultStopPct,
            tp1R: cfg.tp1R,
            tp2R: cfg.tp2R,
            tp3R: cfg.tp3R,
            plannedRR: cfg.plannedRR,
            triggerRule: cfg.isOptimizedForSymbol
              ? isEurOpt
                ? `EQH/EQL Sweep + 4H Trend + LONDON/NY_AM + Sıkı 1H IC (0.13%<=SL<=0.25%) + NY_AM Değerleme Kilidi (${cfg.tp1R}R/${cfg.tp2R}R/${cfg.tp3R}R)`
                : `EQH/EQL Sweep (0 < reclaimDepth <= 0.65) + Q1/Q4 Room-to-Target Kilidi + 4H S/R Flip + 1H IC (${cfg.tp1R}R TP1 / ${cfg.tp2R}R TP2)`
              : `EQH/EQL Sweep + 4H S/R Flip + 1H IC Retest (Base / Ham: ${cfg.tp1R}R TP1 / ${cfg.tp2R}R TP2)`,
          }),
        });
        break;
      }

      case "PA_MACRO_SMA_INSTITUTIONAL": {
        const cfg = extractStrategyTpAndEntryConfig(
          s,
          {
            tp1R: 1.35,
            tp2R: 2.5,
            tp3R: 3.5,
            entryMode: "SCALED_2_TIER",
          },
          symbol
        );
        const dir: "LONG" | "SHORT" =
          t.htfTrend1d === "BEARISH" ? "SHORT" : "LONG";
        const dirFib1d = getDirectionalLogFib(symbol, t.logFib1d, dir);
        const entryPrice = clampLimitEntryToActiveSide(
          dir,
          dirFib1d.fib0618 || t.currentPrice,
          t.currentPrice
        );
        const macroLongOk =
          dir === "LONG" &&
          t.aboveYO &&
          t.aboveMO &&
          t.currentPrice >= t.sma200_1d &&
          t.range1d.rangePos <= 0.5 &&
          (t.range1d.rangeQuarter === "DISCOUNT_Q1_0_25" ||
            t.range1d.rangeQuarter === "EQUILIBRIUM_BELOW_Q2_25_50");
        const macroShortOk =
          dir === "SHORT" &&
          !t.aboveYO &&
          !t.aboveMO &&
          t.currentPrice <= t.sma200_1d &&
          t.range1d.rangePos >= 0.5 &&
          (t.range1d.rangeQuarter === "PREMIUM_Q4_75_100" ||
            t.range1d.rangeQuarter === "EQUILIBRIUM_ABOVE_Q3_50_75");
        const eligible =
          (macroLongOk || macroShortOk) &&
          t.msbBreakType === "BODY_CLOSE_INVALIDATION";

        evaluations.push({
          strategyCode: code,
          strategyName: cfg.resolvedStrategyName,
          htfTimeframe,
          ltfTimeframe,
          mltfTimeframe,
          status: eligible ? "ELIGIBLE" : "WAITING",
          reason: eligible
            ? `YO/MO Kurumsal Açılış + 50/200 SMA + 1D ${t.range1d.rangeQuarter} (rangePos=${t.range1d.rangePos}) onaylandı.`
            : `Bekleniyor: aboveYO=${t.aboveYO}, aboveMO=${t.aboveMO}, range1dQuarter=${t.range1d.rangeQuarter} (rangePos=${t.range1d.rangePos} — Long için <=0.50 Q1/Q2 zorunlu)`,
          checklist: {
            aboveYO: t.aboveYO,
            aboveMO: t.aboveMO,
            sma50_1d: t.sma50_1d,
            sma200_1d: t.sma200_1d,
            range1dPos: t.range1d.rangePos,
            range1dQuarter: t.range1d.rangeQuarter,
          },
          candidateSetup: buildStandardCandidateSetup(symbol, t, {
            direction: dir,
            marketTrend: t.htfTrend1d,
            htfTrend: t.htfTrend1d,
            htfPoiType: "YO_MO_SMA_CLUSTER",
            rangeQuarter:
              dir === "LONG"
                ? t.range1d.rangePos < 0.25
                  ? "DISCOUNT_Q1_0_25"
                  : "EQUILIBRIUM_BELOW_Q2_25_50"
                : t.range1d.rangePos >= 0.75
                ? "PREMIUM_Q4_75_100"
                : "EQUILIBRIUM_ABOVE_Q3_50_75",
            retracementMode: "SMA_DYNAMIC_OTE",
            msbBreakType: "BODY_CLOSE_INVALIDATION",
            confirmationType: "HTF_4H_15M_DOUBLE_MSB",
            entryMode: cfg.entryMode,
            entryPrice,
            stopPct: defaultStopPct,
            tp1R: cfg.tp1R,
            tp2R: cfg.tp2R,
            tp3R: cfg.tp3R,
            plannedRR: cfg.plannedRR,
            triggerRule: cfg.isOptimizedForSymbol
              ? "YO/MO Kurumsal Açılış + 50W/200W SMA + 1D Q1/Q2 Discount (rangePos<=0.50) + 1D/4H MSB + 1.35R/2.50R/3.50R"
              : `YO/MO Kurumsal Açılış + 50W/200W SMA + 1D/4H MSB (Base / Ham: ${cfg.tp1R}R TP1 / ${cfg.tp2R}R TP2)`,
          }),
        });
        break;
      }

      default: {
        evaluations.push(evaluateGenericDatabaseStrategy(symbol, t, s));
        break;
      }
    }
  }

  return evaluations.map((ev) => applyFreshSetupGate(symbol, t, ev));
}
