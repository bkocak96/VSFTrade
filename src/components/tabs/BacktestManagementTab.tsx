"use client";

import * as React from "react";
import { createPortal } from "react-dom";
import { useLanguage } from "@/lib/i18n";
import { Button } from "@/components/ui/button";
import {
  Activity,
  Plus,
  Trash2,
  Eye,
  TrendingUp,
  TrendingDown,
  Minus,
  Layers,
  Database,
  RefreshCw,
  X,
  CheckCircle2,
  Filter,
  FlaskConical,
  Zap,
  Sparkles,
} from "lucide-react";

type SubView = "runs" | "trades" | "strategies" | "market-data";
type TrendAlignmentFilter = "ALL" | "WITH_TREND" | "COUNTER_TREND" | "RANGE_NEUTRAL";

interface BacktestStrategyItem {
  id: string;
  name: string;
  strategyCode?: string;
  type: string;
  htfTimeframe: string;
  ltfTimeframe: string;
  mltfTimeframe?: string | null;
  marketRegimeFilter?: string;
  confirmationRequirement?: string;
  entryRules: string;
  exitRules: string;
  riskPerTradePct: number;
  counterTrendRiskMultiplier?: number;
  allowCounterTrend: boolean;
  scalingRuleJson?: Record<string, any> | null;
  partialTpRuleJson?: Record<string, any> | null;
  pineScriptId?: string | null;
  tags: string[];
  createdAt: string;
}

interface BacktestTradeItem {
  id: string;
  runId: string;
  tradeIndex: number;
  direction: string;
  marketTrend: string;
  htfTrend?: string | null;
  trendAlignment: string;
  entryTime: string;
  exitTime?: string | null;
  barsHeld?: number;
  session: string;
  dayOfWeek: string;
  htfState?: string | null;
  htfPoiType?: string | null;
  rangeQuarter?: string | null;
  retracementMode?: string | null;
  msbBreakType?: string | null;
  confirmationType?: string;
  entryMode?: string;
  triggerRule: string;
  paSetupTags?: string[];
  entryPrice: number;
  slPrice: number;
  tpPrice: number;
  tp1Price?: number | null;
  tp2Price?: number | null;
  tp3Price?: number | null;
  exitPrice: number;
  stopDistancePct?: number | null;
  exitReason: string;
  outcome: string;
  plannedRR: number;
  realizedR: number;
  maeR?: number | null;
  mfeR?: number | null;
  pnlUsd: number;
  setupGrade: string;
  mistakeTag: string;
  note?: string | null;
  run?: {
    id: string;
    name: string;
    symbol: string;
    executionTf: string;
    strategyCode: string;
  };
}

interface BacktestRunItem {
  id: string;
  strategyId?: string | null;
  name: string;
  strategyCode: string;
  symbol: string;
  category: string;
  executionTf: string;
  htfBiasTf?: string | null;
  startDate: string;
  endDate: string;
  initialCapital: number;
  riskPerTradePct: number;
  feePct: number;
  slippagePct?: number;
  totalTrades: number;
  winCount: number;
  lossCount: number;
  beCount: number;
  winRatePct: number;
  totalNetR: number;
  finalCapital: number;
  netProfitUsd: number;
  netProfitPct: number;
  profitFactor: number;
  expectancyR: number;
  avgPlannedRR?: number;
  maxDrawdownR: number;
  maxDrawdownPct: number;
  recoveryFactor?: number;
  withTrendTrades: number;
  withTrendWinRatePct: number;
  withTrendNetR: number;
  counterTrendTrades: number;
  counterTrendWinRatePct: number;
  counterTrendNetR: number;
  rangeNeutralTrades: number;
  rangeNeutralWinRatePct: number;
  rangeNeutralNetR: number;
  breakerWinRatePct?: number;
  mitigationWinRatePct?: number;
  sfpWinRatePct?: number;
  notes?: string | null;
  createdAt: string;
  trades?: BacktestTradeItem[];
}

interface MarketDataSyncItem {
  id: string;
  symbol: string;
  source: string;
  category: string;
  timeframe: string;
  firstCandleTime?: string | null;
  lastCandleTime?: string | null;
  totalCandles: number;
  lastSyncedAt?: string | null;
}

interface BacktestSummary {
  totalRuns: number;
  totalStrategies: number;
  totalTrades: number;
  totalMarketSyncs: number;
  totalMarketCandles: number;
  withTrend: { trades: number; wins: number; winRatePct: number; netR: number };
  counterTrend: { trades: number; wins: number; winRatePct: number; netR: number };
  rangeNeutral: { trades: number; wins: number; winRatePct: number; netR: number };
}

interface QueuedBacktestRunItem {
  queueId: string;
  strategyId: string;
  strategyCode: string;
  strategyName: string;
  symbol: string;
  periodPreset: string;
  htfBiasTf: string;
  executionTf: string;
  mltfTimeframe: string;
  initialCapital: number;
  riskPerTradePct: number;
  counterTrendMode: string;
}

function computeLiveAlignment(
  marketTrend: string,
  direction: string
): "WITH_TREND" | "COUNTER_TREND" | "RANGE_NEUTRAL" {
  const m = marketTrend.toUpperCase();
  const d = direction.toUpperCase();
  if (m === "RANGE") return "RANGE_NEUTRAL";
  if ((m === "BULLISH" && d === "LONG") || (m === "BEARISH" && d === "SHORT")) {
    return "WITH_TREND";
  }
  return "COUNTER_TREND";
}

function formatDateShort(val?: string | null): string {
  if (!val) return "—";
  return String(val).slice(0, 10);
}

const SUPPORTED_BACKTEST_PAIRS = ["BTCUSDT", "EURUSD", "XAUUSD"] as const;

function getOptimizedSymbolsForStrategy(s: BacktestStrategyItem): string[] {
  const partialRoot = (s?.partialTpRuleJson || {}) as Record<string, any>;
  const overridesMap =
    partialRoot.symbolOverrides &&
    typeof partialRoot.symbolOverrides === "object"
      ? (partialRoot.symbolOverrides as Record<string, any>)
      : null;
  const fromOverrides = overridesMap
    ? Object.keys(overridesMap).filter(
        (k) => overridesMap[k] && overridesMap[k].optimized !== false
      )
    : [];
  const fromTags = Array.isArray(s?.tags)
    ? s.tags
        .filter((t) => typeof t === "string" && t.startsWith("OPT:"))
        .map((t) => t.slice(4).toUpperCase().trim())
    : [];
  return Array.from(new Set([...fromOverrides, ...fromTags]));
}

function getStrategySymbolProfile(
  s: BacktestStrategyItem,
  symbolRaw: string,
  isEn: boolean
) {
  const sym = String(symbolRaw || "BTCUSDT")
    .toUpperCase()
    .trim();
  const partialRoot = (s?.partialTpRuleJson || {}) as Record<string, any>;
  const overridesMap =
    partialRoot.symbolOverrides &&
    typeof partialRoot.symbolOverrides === "object"
      ? (partialRoot.symbolOverrides as Record<string, any>)
      : null;
  const optimizedSymbols = getOptimizedSymbolsForStrategy(s);
  const isOptimized = optimizedSymbols.includes(sym);
  const symOverride =
    overridesMap &&
    overridesMap[sym] &&
    typeof overridesMap[sym] === "object" &&
    overridesMap[sym].optimized !== false
      ? (overridesMap[sym] as Record<string, any>)
      : null;

  if (symOverride || (isOptimized && sym === "BTCUSDT")) {
    return {
      symbol: sym,
      isOptimized: true,
      optimizedSymbols,
      marketRegimeFilter: String(
        symOverride?.marketRegimeFilter || s.marketRegimeFilter || "ALL"
      ),
      confirmationRequirement: String(
        symOverride?.confirmationRequirement ||
          s.confirmationRequirement ||
          "MANDATORY_LTF_CONFIRMATION"
      ),
      allowCounterTrend:
        symOverride?.allowCounterTrend !== undefined
          ? Boolean(symOverride.allowCounterTrend)
          : Boolean(s.allowCounterTrend ?? true),
      counterTrendRiskMultiplier: Number(
        symOverride?.counterTrendRiskMultiplier ??
          s.counterTrendRiskMultiplier ??
          0.5
      ),
      entryRules: String(symOverride?.entryRules || s.entryRules || "—"),
      exitRules: String(symOverride?.exitRules || s.exitRules || "—"),
    };
  }

  if (optimizedSymbols.length > 0) {
    const code = String(s.strategyCode || "");
    const baseRegime =
      code === "PA_RANGE_DEVIATION_RECLAIM"
        ? "RANGE_SIDEWAYS_ONLY"
        : code === "PA_MACRO_SMA_INSTITUTIONAL"
        ? "TREND_ONLY"
        : "ALL";
    const baseAllowCt = ![
      "PA_FAST_TREND_0382_IC",
      "PA_LOG_OTE_PYRAMID",
      "PA_MACRO_SMA_INSTITUTIONAL",
    ].includes(code);
    return {
      symbol: sym,
      isOptimized: false,
      optimizedSymbols,
      marketRegimeFilter: baseRegime,
      confirmationRequirement: String(
        s.confirmationRequirement || "MANDATORY_LTF_CONFIRMATION"
      ),
      allowCounterTrend: baseAllowCt,
      counterTrendRiskMultiplier: 0.5,
      entryRules: String(s.entryRules || "—"),
      exitRules: isEn
        ? `SL: Beyond structural sweep wick (0.5x symmetric Counter-Trend risk).\nTP1 (50% Close + SL -> Breakeven): 1.50R (Base/Unoptimized Profile for ${sym} — isolated from ${optimizedSymbols.join(", ")} optimizations).\nTP2 (50% Close): 2.50R Structural Target.`
        : `SL: Yapısal likidite süpürme fitilinin dışı (Counter-Trend 0.5x simetrik risk).\nTP1 (%50 Kapat + SL -> Breakeven): 1.50R (Ham/Base Profil — ${sym} için henüz pariteye özel optimizasyon yapılmadı; ${optimizedSymbols.join(", ")} optimizasyonlarından izoledir).\nTP2 (%50 Kapat): 2.50R Yapısal Hedef.`,
    };
  }

  return {
    symbol: sym,
    isOptimized: false,
    optimizedSymbols,
    marketRegimeFilter: String(s.marketRegimeFilter || "ALL"),
    confirmationRequirement: String(
      s.confirmationRequirement || "MANDATORY_LTF_CONFIRMATION"
    ),
    allowCounterTrend: Boolean(s.allowCounterTrend ?? true),
    counterTrendRiskMultiplier: Number(s.counterTrendRiskMultiplier ?? 0.5),
    entryRules: String(s.entryRules || "—"),
    exitRules: String(s.exitRules || "—"),
  };
}

export function BacktestManagementTab() {
  const { isEn } = useLanguage();
  const [mounted, setMounted] = React.useState(false);
  const [activeSubView, setActiveSubView] = React.useState<SubView>("runs");
  const [loading, setLoading] = React.useState(true);
  const [dispatchingRunId, setDispatchingRunId] = React.useState<string | null>(
    null
  );
  const [dispatchingOptimizerId, setDispatchingOptimizerId] = React.useState<
    string | null
  >(null);
  const [dispatchBanner, setDispatchBanner] = React.useState<{
    runName: string;
    agentLabel?: string;
    error?: string;
  } | null>(null);
  // Takip edilen ajan işleri (bt|runId, opt|strategyId|symbol)
  const [watchedJobs, setWatchedJobs] = React.useState<string[]>([]);

  const [summary, setSummary] = React.useState<BacktestSummary | null>(null);
  const [runs, setRuns] = React.useState<BacktestRunItem[]>([]);
  const [trades, setTrades] = React.useState<BacktestTradeItem[]>([]);
  const [strategies, setStrategies] = React.useState<BacktestStrategyItem[]>([]);
  const [marketDataSyncs, setMarketDataSyncs] = React.useState<MarketDataSyncItem[]>([]);

  const [selectedRunFilter, setSelectedRunFilter] = React.useState<string>("ALL");
  const [trendFilter, setTrendFilter] = React.useState<TrendAlignmentFilter>("ALL");

  // Modal states
  const [newRunModalOpen, setNewRunModalOpen] = React.useState(false);
  const [newTradeModalOpen, setNewTradeModalOpen] = React.useState(false);
  const [newStrategyModalOpen, setNewStrategyModalOpen] = React.useState(false);
  const [inspectedRun, setInspectedRun] = React.useState<BacktestRunItem | null>(null);

  // New Run Form (100% Dropdown <select> state — zero free-form text inputs)
  const [runStrategyId, setRunStrategyId] = React.useState<string>("");
  const [runSymbol, setRunSymbol] = React.useState<string>("BTCUSDT");
  const [runExecTf, setRunExecTf] = React.useState<string>("1h");
  const [runHtfTf, setRunHtfTf] = React.useState<string>("4h");
  const [runMltfTf, setRunMltfTf] = React.useState<string>("15m");
  const [runPeriodPreset, setRunPeriodPreset] = React.useState<string>("LAST_1Y");
  const [runInitialCap, setRunInitialCap] = React.useState<string>("10000");
  const [runRiskPct, setRunRiskPct] = React.useState<string>("1.0");
  const [runCounterTrendMode, setRunCounterTrendMode] =
    React.useState<string>("BOTH");
  const [queuedRuns, setQueuedRuns] = React.useState<QueuedBacktestRunItem[]>([]);
  const [submittingNewRun, setSubmittingNewRun] = React.useState<boolean>(false);

  // New Trade Form (including advanced PA / Confirmation / Scaled / TP1-TP3 / MAE-MFE fields)
  const [tradeRunId, setTradeRunId] = React.useState("");
  const [tradeDirection, setTradeDirection] = React.useState<"LONG" | "SHORT">("LONG");
  const [tradeMarketTrend, setTradeMarketTrend] = React.useState<
    "BULLISH" | "BEARISH" | "RANGE"
  >("BULLISH");
  const [tradeConfirmationType, setTradeConfirmationType] =
    React.useState("BREAKER_MSB");
  const [tradeEntryMode, setTradeEntryMode] = React.useState("SINGLE_LIMIT");
  const [tradeHtfPoiType, setTradeHtfPoiType] = React.useState("HTF_OB");
  const [tradeMsbBreakType, setTradeMsbBreakType] = React.useState("BODY_CLOSE");
  const [tradeRetracementMode, setTradeRetracementMode] =
    React.useState("MADDE_3_DEEP_OTE");
  const [tradeRangeQuarter, setTradeRangeQuarter] = React.useState(
    "EXTREME_DISCOUNT_0_25"
  );
  const [tradeEntryPrice, setTradeEntryPrice] = React.useState("65000");
  const [tradeSlPrice, setTradeSlPrice] = React.useState("64350");
  const [tradeTpPrice, setTradeTpPrice] = React.useState("66950");
  const [tradeTp1Price, setTradeTp1Price] = React.useState("66300");
  const [tradeTp2Price, setTradeTp2Price] = React.useState("66950");
  const [tradeTp3Price, setTradeTp3Price] = React.useState("");
  const [tradeExitPrice, setTradeExitPrice] = React.useState("66950");
  const [tradePlannedRR, setTradePlannedRR] = React.useState("3.0");
  const [tradeRealizedR, setTradeRealizedR] = React.useState("3.0");
  const [tradeMaeR, setTradeMaeR] = React.useState("-0.35");
  const [tradeMfeR, setTradeMfeR] = React.useState("3.2");
  const [tradeSession, setTradeSession] = React.useState("NY_AM");
  const [tradeTriggerRule, setTradeTriggerRule] = React.useState(
    "HTF OB + 15m Breaker MSB + Log OTE 0.705"
  );
  const [tradeSetupGrade, setTradeSetupGrade] = React.useState("A+");
  const [tradeMistakeTag, setTradeMistakeTag] = React.useState("NONE");
  const [tradeNote, setTradeNote] = React.useState("");

  // New Strategy Form
  const [stratName, setStratName] = React.useState(
    "HTF POI + mLTF Breaker (MSB) Reversal"
  );
  const [stratCode, setStratCode] = React.useState("PA_CUSTOM_BREAKER");
  const [stratType, setStratType] = React.useState("NATIVE_PA");
  const [stratHtf, setStratHtf] = React.useState("4h");
  const [stratLtf, setStratLtf] = React.useState("1h");
  const [stratMltf, setStratMltf] = React.useState("15m");
  const [stratRegimeFilter, setStratRegimeFilter] = React.useState("ALL");
  const [stratConfirmationReq, setStratConfirmationReq] = React.useState(
    "MANDATORY_LTF_CONFIRMATION"
  );
  const [stratRiskPct, setStratRiskPct] = React.useState("1.0");
  const [stratCtRiskMult, setStratCtRiskMult] = React.useState("0.5");
  const [stratAllowCounter, setStratAllowCounter] = React.useState(true);
  const [stratEntryRules, setStratEntryRules] = React.useState(
    "1. HTF 4H POI touch\n2. 15m mLTF Liquidity Sweep + Breaker MSB\n3. Limit entry at Breaker + Log OTE (0.618-0.705)"
  );
  const [stratExitRules, setStratExitRules] = React.useState(
    "SL: Beyond sweep extreme | TP1 (50% + BE): First 4H FVG | TP2 (50%): Opposing 4H Swing"
  );

  React.useEffect(() => {
    setMounted(true);
  }, []);

  const applyStrategyDefaults = React.useCallback(
    (strat: BacktestStrategyItem | undefined) => {
      if (!strat) return;
      setRunStrategyId(strat.id);
      setRunExecTf(strat.ltfTimeframe || "1h");
      setRunHtfTf(strat.htfTimeframe || "4h");
      setRunMltfTf(strat.mltfTimeframe || "15m");
      setRunRiskPct("1.0");
      setRunCounterTrendMode(
        strat.marketRegimeFilter === "RANGE_SIDEWAYS_ONLY"
          ? "RANGE_NEUTRAL_ONLY"
          : strat.allowCounterTrend === false
          ? "WITH_TREND_ONLY"
          : strat.marketRegimeFilter === "COUNTER_TREND_ONLY"
          ? "COUNTER_TREND_ONLY"
          : "BOTH"
      );
    },
    []
  );

  const loadBacktestData = React.useCallback(async () => {
    setLoading(true);
    for (let attempt = 1; attempt <= 4; attempt++) {
      try {
        const res = await fetch("/api/backtests", { cache: "no-store" });
        if (res.ok) {
          const data = await res.json();
          setSummary(data.summary || null);
          const loadedRuns: BacktestRunItem[] = Array.isArray(data.runs)
            ? data.runs
            : [];
          const loadedStrategies: BacktestStrategyItem[] = Array.isArray(
            data.strategies
          )
            ? data.strategies
            : [];
          setRuns(loadedRuns);
          const running = [
            ...Object.entries(data.agentJobs || {}).map(([k, v]) => [`bt|${k}`, v]),
            ...Object.entries(data.optimizerJobs || {}).map(([k, v]) => [`opt|${k}`, v]),
          ]
            .filter(([, v]) => (v as { status?: string }).status === "running")
            .map(([k]) => k as string);
          if (running.length > 0) {
            setWatchedJobs((prev) => Array.from(new Set([...prev, ...running])));
          }
          setTrades(Array.isArray(data.trades) ? data.trades : []);
          setStrategies(loadedStrategies);
          setMarketDataSyncs(
            Array.isArray(data.marketDataSyncs) ? data.marketDataSyncs : []
          );
          if (loadedRuns.length > 0 && !tradeRunId) {
            setTradeRunId(loadedRuns[0].id);
          }
          if (loadedStrategies.length > 0 && !runStrategyId) {
            applyStrategyDefaults(loadedStrategies[0]);
          }
          setLoading(false);
          return;
        }
      } catch {
        // Retry while DB warms up
      }
      if (attempt < 4) {
        await new Promise((r) => setTimeout(r, 800));
      }
    }
    setLoading(false);
  }, [tradeRunId, runStrategyId, applyStrategyDefaults]);

  React.useEffect(() => {
    loadBacktestData();
  }, [loadBacktestData]);

  const availableSymbols = React.useMemo(() => {
    const set = new Set<string>(["BTCUSDT", "EURUSD", "XAUUSD"]);
    for (const m of marketDataSyncs) {
      if (m.symbol) set.add(m.symbol.toUpperCase());
    }
    return Array.from(set);
  }, [marketDataSyncs]);

  const selectedStrategyObj = React.useMemo(() => {
    return (
      strategies.find((s) => s.id === runStrategyId) || strategies[0] || null
    );
  }, [strategies, runStrategyId]);

  const handleStrategySelectChange = (newStratId: string) => {
    const found = strategies.find((s) => s.id === newStratId);
    if (found) {
      applyStrategyDefaults(found);
    } else {
      setRunStrategyId(newStratId);
    }
  };

  const handleAddCurrentToQueue = () => {
    const strat = selectedStrategyObj;
    const rawName = strat?.name || "HTF POI + mLTF Breaker (MSB) Reversal";
    const cleanBase = rawName
      .replace(/\s*\((?:Optimized(?::[^)]*)?|Base[^)]*|Ham[^)]*)\)\s*$/i, "")
      .trim();
    const isOptForSym = strat
      ? getOptimizedSymbolsForStrategy(strat).includes(
          runSymbol.toUpperCase().trim()
        )
      : false;
    const formattedStratName = isOptForSym
      ? `${cleanBase} (Optimized: ${runSymbol.toUpperCase().trim()})`
      : `${cleanBase} (Base / Ham)`;
    const item: QueuedBacktestRunItem = {
      queueId: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      strategyId: strat?.id || runStrategyId || "",
      strategyCode: strat?.strategyCode || "PA_CUSTOM",
      strategyName: formattedStratName,
      symbol: runSymbol,
      periodPreset: runPeriodPreset,
      htfBiasTf: runHtfTf,
      executionTf: runExecTf,
      mltfTimeframe: runMltfTf,
      initialCapital: Number(runInitialCap) || 10000,
      riskPerTradePct: Number(runRiskPct) || 1.0,
      counterTrendMode: runCounterTrendMode,
    };
    setQueuedRuns((prev) => [...prev, item]);
  };

  const handleRemoveFromQueue = (queueId: string) => {
    setQueuedRuns((prev) => prev.filter((item) => item.queueId !== queueId));
  };

  const handleClearQueue = () => {
    setQueuedRuns([]);
  };

  React.useEffect(() => {
    if (watchedJobs.length === 0) return;
    const timer = setInterval(async () => {
      try {
        const res = await fetch("/api/backtests", { cache: "no-store" });
        if (!res.ok) return;
        const data = await res.json();
        const jobs: Record<
          string,
          { status: string; error?: string; errorEn?: string }
        > = {};
        for (const [k, v] of Object.entries(data.agentJobs || {})) {
          jobs[`bt|${k}`] = v as (typeof jobs)[string];
        }
        for (const [k, v] of Object.entries(data.optimizerJobs || {})) {
          jobs[`opt|${k}`] = v as (typeof jobs)[string];
        }
        // Kayıtta olmayan iş (sunucu yeniden başlamış) takipten düşer
        const still = watchedJobs.filter((k) => jobs[k]?.status === "running");
        if (still.length === watchedJobs.length) return;
        const failed = watchedJobs
          .map((k) => jobs[k])
          .find((j) => j?.status === "failed");
        if (failed) {
          setDispatchBanner({
            runName: "",
            error: (isEn ? failed.errorEn : failed.error) || "failed",
          });
        }
        setWatchedJobs(still);
        setRuns(Array.isArray(data.runs) ? data.runs : []);
        setTrades(Array.isArray(data.trades) ? data.trades : []);
        setStrategies(Array.isArray(data.strategies) ? data.strategies : []);
      } catch {
        // Sonraki turda tekrar dene
      }
    }, 10000);
    return () => clearInterval(timer);
  }, [watchedJobs, isEn]);

  const watchJobs = (keys: unknown) => {
    if (Array.isArray(keys) && keys.length > 0) {
      setWatchedJobs((prev) => Array.from(new Set([...prev, ...keys.map(String)])));
    }
  };

  const showDispatchError = async (res: Response) => {
    const data = await res.json().catch(() => ({}));
    setDispatchBanner({ runName: "", error: data?.error || `HTTP ${res.status}` });
  };

  const handleCreateRunAndDispatch = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      setSubmittingNewRun(true);
      if (queuedRuns.length > 0) {
        const res = await fetch("/api/backtests", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            type: "batch_run",
            runs: queuedRuns,
            dispatchToTaBot: true,
          }),
        });
        if (res.ok) {
          const created = await res.json();
          const firstCreatedId = created?.runs?.[0]?.id;
          if (firstCreatedId) setTradeRunId(firstCreatedId);
          const batchCount = Number(created?.count || queuedRuns.length);
          setQueuedRuns([]);
          setNewRunModalOpen(false);
          setDispatchBanner({
            runName: isEn
              ? `${batchCount} Backtest Runs (Batch)`
              : `${batchCount} Adet Backtest Oturumu (Toplu)`,
            agentLabel: "TA Bot (Claude Code)",
          });
          watchJobs(created?.jobKeys);
          await loadBacktestData();
        } else {
          await showDispatchError(res);
        }
        return;
      }

      const res = await fetch("/api/backtests", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          type: "run",
          strategyId: selectedStrategyObj?.id || runStrategyId || null,
          symbol: runSymbol,
          executionTf: runExecTf,
          htfBiasTf: runHtfTf,
          mltfTimeframe: runMltfTf,
          periodPreset: runPeriodPreset,
          initialCapital: Number(runInitialCap) || 10000,
          riskPerTradePct: Number(runRiskPct) || 1.0,
          counterTrendMode: runCounterTrendMode,
          dispatchToTaBot: true,
        }),
      });
      if (res.ok) {
        const created = await res.json();
        if (created?.id) setTradeRunId(created.id);
        setNewRunModalOpen(false);
        setDispatchBanner({
          runName: created?.name || `${runSymbol} Backtest Run`,
        });
        watchJobs(created?.jobKeys);
        await loadBacktestData();
      } else {
        await showDispatchError(res);
      }
    } finally {
      setSubmittingNewRun(false);
    }
  };

  const handleDispatchExistingRun = async (run: BacktestRunItem) => {
    try {
      setDispatchingRunId(run.id);
      const res = await fetch("/api/backtests", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          type: "dispatch_run",
          runId: run.id,
          dispatchToTaBot: true,
        }),
      });
      if (res.ok) {
        const data = await res.json();
        setDispatchBanner({
          runName: data?.run?.name || data?.name || run.name,
          agentLabel: "TA Bot",
        });
        watchJobs(data?.jobKeys);
        await loadBacktestData();
      } else {
        await showDispatchError(res);
      }
    } finally {
      setDispatchingRunId(null);
    }
  };

  const handleDispatchOptimizer = async (params: {
    runId?: string;
    strategyId?: string;
    label: string;
  }) => {
    const busyKey = params.runId || params.strategyId || "optimizer";
    try {
      setDispatchingOptimizerId(busyKey);
      const res = await fetch("/api/backtests", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          type: "dispatch_optimizer",
          runId: params.runId || null,
          strategyId: params.strategyId || null,
        }),
      });
      if (res.ok) {
        const data = await res.json();
        setDispatchBanner({
          runName: params.label,
          agentLabel: "TA Optimizer (ta-optimizer)",
        });
        watchJobs(data?.jobKeys);
      } else {
        await showDispatchError(res);
      }
    } finally {
      setDispatchingOptimizerId(null);
    }
  };

  const handleCreateTrade = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!tradeRunId) return;
    const res = await fetch("/api/backtests", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        type: "trade",
        runId: tradeRunId,
        direction: tradeDirection,
        marketTrend: tradeMarketTrend,
        confirmationType: tradeConfirmationType,
        entryMode: tradeEntryMode,
        htfPoiType: tradeHtfPoiType || null,
        msbBreakType: tradeMsbBreakType || null,
        retracementMode: tradeRetracementMode || null,
        rangeQuarter: tradeRangeQuarter || null,
        entryPrice: Number(tradeEntryPrice) || 100,
        slPrice: Number(tradeSlPrice) || 95,
        tpPrice: Number(tradeTpPrice) || 110,
        tp1Price: tradeTp1Price !== "" ? Number(tradeTp1Price) : null,
        tp2Price: tradeTp2Price !== "" ? Number(tradeTp2Price) : null,
        tp3Price: tradeTp3Price !== "" ? Number(tradeTp3Price) : null,
        exitPrice: Number(tradeExitPrice) || 110,
        plannedRR: Number(tradePlannedRR) || 2.0,
        realizedR: Number(tradeRealizedR) || 0,
        maeR: tradeMaeR !== "" ? Number(tradeMaeR) : null,
        mfeR: tradeMfeR !== "" ? Number(tradeMfeR) : null,
        session: tradeSession,
        triggerRule: tradeTriggerRule,
        setupGrade: tradeSetupGrade,
        mistakeTag: tradeMistakeTag,
        note: tradeNote.trim() || null,
      }),
    });
    if (res.ok) {
      setNewTradeModalOpen(false);
      await loadBacktestData();
    }
  };

  const handleCreateStrategy = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch("/api/backtests", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        type: "strategy",
        name: stratName.trim(),
        strategyCode: stratCode.trim() || "PA_CUSTOM",
        strategyType: stratType,
        htfTimeframe: stratHtf,
        ltfTimeframe: stratLtf,
        mltfTimeframe: stratMltf,
        marketRegimeFilter: stratRegimeFilter,
        confirmationRequirement: stratConfirmationReq,
        riskPerTradePct: Number(stratRiskPct) || 1.0,
        counterTrendRiskMultiplier: Number(stratCtRiskMult) || 0.5,
        allowCounterTrend: stratAllowCounter,
        entryRules: stratEntryRules,
        exitRules: stratExitRules,
      }),
    });
    if (res.ok) {
      const created = await res.json();
      setNewStrategyModalOpen(false);
      await loadBacktestData();
      if (created?.id) {
        setRunStrategyId(created.id);
      }
    }
  };

  const handleDeleteRecord = async (
    id: string,
    type: "run" | "trade" | "strategy" | "marketDataSync"
  ) => {
    const res = await fetch(
      `/api/backtests?id=${encodeURIComponent(id)}&type=${type}`,
      {
        method: "DELETE",
      }
    );
    if (res.ok) {
      if (inspectedRun?.id === id) setInspectedRun(null);
      await loadBacktestData();
    }
  };

  const filteredTrades = React.useMemo(() => {
    return trades.filter((t) => {
      if (selectedRunFilter !== "ALL" && t.runId !== selectedRunFilter) {
        return false;
      }
      if (trendFilter !== "ALL" && t.trendAlignment !== trendFilter) {
        return false;
      }
      return true;
    });
  }, [trades, selectedRunFilter, trendFilter]);

  const livePreviewAlignment = computeLiveAlignment(
    tradeMarketTrend,
    tradeDirection
  );

  const renderAlignmentBadge = (
    alignment: string,
    marketTrend?: string,
    direction?: string
  ) => {
    if (alignment === "WITH_TREND") {
      return (
        <span className="inline-flex items-center gap-1 rounded-full border border-emerald-500/40 bg-emerald-500/15 px-2.5 py-0.5 font-mono text-[11px] font-bold text-emerald-300">
          <TrendingUp className="size-3" />
          <span>{isEn ? "WITH TREND" : "TREND YÖNÜ"}</span>
          {marketTrend && direction ? (
            <span className="text-[10px] text-emerald-200/80">
              ({marketTrend} + {direction})
            </span>
          ) : null}
        </span>
      );
    }
    if (alignment === "COUNTER_TREND") {
      return (
        <span className="inline-flex items-center gap-1 rounded-full border border-rose-500/40 bg-rose-500/15 px-2.5 py-0.5 font-mono text-[11px] font-bold text-rose-300">
          <TrendingDown className="size-3" />
          <span>{isEn ? "COUNTER-TREND" : "TREND TERSİ"}</span>
          {marketTrend && direction ? (
            <span className="text-[10px] text-rose-200/80">
              ({marketTrend} + {direction})
            </span>
          ) : null}
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1 rounded-full border border-amber-500/40 bg-amber-500/15 px-2.5 py-0.5 font-mono text-[11px] font-bold text-amber-300">
        <Minus className="size-3" />
        <span>{isEn ? "RANGE / NEUTRAL" : "YATAY / RANGE"}</span>
      </span>
    );
  };

  return (
    <div className="space-y-6">
      {/* Top Header & Action Bar */}
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-[#1E293B] bg-[#070A12]/95 p-5 shadow-xl">
        <div>
          <div className="flex items-center gap-2.5">
            <FlaskConical className="size-5 text-emerald-400" />
            <h2 className="font-mono text-lg sm:text-xl font-bold text-white">
              {isEn
                ? "VSF Trade v3 — Institutional PA Backtest & Strategy Lab"
                : "VSF Trade v3 — Kurumsal PA Backtest & Strateji Laboratuvarı"}
            </h2>
            <span className="rounded-full border border-emerald-500/40 bg-emerald-500/10 px-2.5 py-0.5 font-mono text-[11px] font-semibold text-emerald-300">
              {isEn ? "10 INSTITUTIONAL PA STRATEGIES" : "10 KURUMSAL PA STRATEJİSİ"}
            </span>
          </div>
          <p className="mt-1 text-xs sm:text-sm text-slate-400">
            {isEn
              ? "Select from 10 institutional Price Action strategies, verify HTF/LTF/mLTF confirmations, and dispatch automated backtest runs to TA Bot."
              : "10 kurumsal Price Action stratejisinden seçin, HTF/LTF/mLTF onay kurallarını inceleyin ve otomatik backtest görevini TA Bot'a gönderin."}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={loadBacktestData}
            className="h-9 rounded-xl border-[#1E293B] bg-[#0B101D] text-xs text-slate-200 hover:border-emerald-500/50 cursor-pointer"
          >
            <RefreshCw
              className={`size-3.5 mr-1.5 ${loading ? "animate-spin" : ""}`}
            />
            {isEn ? "Refresh" : "Yenile"}
          </Button>
          <Button
            size="sm"
            onClick={() => {
              if (!runStrategyId && strategies[0]) {
                applyStrategyDefaults(strategies[0]);
              }
              setRunRiskPct("1.0");
              setNewRunModalOpen(true);
            }}
            className="h-9 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-xs font-semibold text-white cursor-pointer"
          >
            <Zap className="size-3.5 mr-1.5" />
            {isEn ? "New Backtest Run" : "Yeni Backtest Oturumu"}
          </Button>
          <Button
            size="sm"
            onClick={() => {
              if (!tradeRunId && runs[0]) setTradeRunId(runs[0].id);
              setNewTradeModalOpen(true);
            }}
            disabled={runs.length === 0}
            className="h-9 rounded-xl border border-emerald-500/50 bg-emerald-500/15 hover:bg-emerald-500/25 text-xs font-semibold text-emerald-200 cursor-pointer disabled:opacity-40"
          >
            <Plus className="size-3.5 mr-1.5" />
            {isEn ? "Add Trade Record" : "İşlem Kaydı Ekle"}
          </Button>
          <Button
            size="sm"
            onClick={() => setNewStrategyModalOpen(true)}
            className="h-9 rounded-xl border border-blue-500/50 bg-blue-500/15 hover:bg-blue-500/25 text-xs font-semibold text-blue-200 cursor-pointer"
          >
            <Plus className="size-3.5 mr-1.5" />
            {isEn ? "New Strategy" : "Yeni Strateji"}
          </Button>
        </div>
      </div>

      {/* TA Bot / TA Optimizer Dispatch Status Banner */}
      {dispatchBanner && (
        <div className="flex items-center justify-between gap-3 rounded-xl border border-emerald-500/40 bg-emerald-500/15 px-4 py-3 text-xs text-emerald-200">
          <div className="flex items-center gap-2.5">
            <Sparkles className="size-4 shrink-0 text-emerald-400" />
            <span>
              {dispatchBanner.error ? (
                dispatchBanner.error
              ) : isEn ? (
                <>
                  Prompt for <strong>{dispatchBanner.runName}</strong>{" "}
                  has been dispatched to{" "}
                  <strong>{dispatchBanner.agentLabel || "TA Bot"}</strong>.
                </>
              ) : (
                <>
                  <strong>{dispatchBanner.runName}</strong> için görev promptu{" "}
                  <strong>{dispatchBanner.agentLabel || "TA Bot"}</strong> ajanına
                  başarıyla gönderildi!
                </>
              )}
            </span>
          </div>
          <button
            type="button"
            onClick={() => setDispatchBanner(null)}
            className="text-emerald-300 hover:text-white cursor-pointer"
          >
            <X className="size-4" />
          </button>
        </div>
      )}

      {/* Top Trend Alignment Comparison Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="rounded-2xl border border-emerald-500/35 bg-gradient-to-br from-emerald-950/35 via-[#070A12] to-[#070A12] p-4 shadow-lg">
          <div className="flex items-center justify-between">
            <span className="font-mono text-xs font-bold uppercase tracking-wider text-emerald-300">
              🟢 {isEn ? "WITH TREND (TREND ALIGNED)" : "TREND YÖNÜ (WITH TREND)"}
            </span>
            <span className="font-mono text-[11px] text-slate-400">
              Bull+Long / Bear+Short
            </span>
          </div>
          <div className="mt-3 grid grid-cols-3 gap-2 border-t border-emerald-500/20 pt-3">
            <div>
              <div className="text-[11px] text-slate-400">
                {isEn ? "Trades" : "İşlem Sayısı"}
              </div>
              <div className="font-mono text-lg font-bold text-white">
                {summary?.withTrend.trades ?? 0}
              </div>
            </div>
            <div>
              <div className="text-[11px] text-slate-400">Win Rate</div>
              <div className="font-mono text-lg font-bold text-emerald-300">
                {summary?.withTrend.winRatePct ?? 0}%
              </div>
            </div>
            <div>
              <div className="text-[11px] text-slate-400">Net R</div>
              <div className="font-mono text-lg font-bold text-emerald-400">
                {(summary?.withTrend.netR ?? 0) >= 0 ? "+" : ""}
                {summary?.withTrend.netR ?? 0}R
              </div>
            </div>
          </div>
        </div>

        <div className="rounded-2xl border border-rose-500/35 bg-gradient-to-br from-rose-950/35 via-[#070A12] to-[#070A12] p-4 shadow-lg">
          <div className="flex items-center justify-between">
            <span className="font-mono text-xs font-bold uppercase tracking-wider text-rose-300">
              🔴{" "}
              {isEn ? "COUNTER-TREND (REVERSAL)" : "TREND TERSİ (COUNTER-TREND)"}
            </span>
            <span className="font-mono text-[11px] text-slate-400">
              Bull+Short / Bear+Long (0.5R Risk)
            </span>
          </div>
          <div className="mt-3 grid grid-cols-3 gap-2 border-t border-rose-500/20 pt-3">
            <div>
              <div className="text-[11px] text-slate-400">
                {isEn ? "Trades" : "İşlem Sayısı"}
              </div>
              <div className="font-mono text-lg font-bold text-white">
                {summary?.counterTrend.trades ?? 0}
              </div>
            </div>
            <div>
              <div className="text-[11px] text-slate-400">Win Rate</div>
              <div className="font-mono text-lg font-bold text-rose-300">
                {summary?.counterTrend.winRatePct ?? 0}%
              </div>
            </div>
            <div>
              <div className="text-[11px] text-slate-400">Net R</div>
              <div
                className={`font-mono text-lg font-bold ${
                  (summary?.counterTrend.netR ?? 0) >= 0
                    ? "text-emerald-400"
                    : "text-rose-400"
                }`}
              >
                {(summary?.counterTrend.netR ?? 0) >= 0 ? "+" : ""}
                {summary?.counterTrend.netR ?? 0}R
              </div>
            </div>
          </div>
        </div>

        <div className="rounded-2xl border border-amber-500/35 bg-gradient-to-br from-amber-950/30 via-[#070A12] to-[#070A12] p-4 shadow-lg">
          <div className="flex items-center justify-between">
            <span className="font-mono text-xs font-bold uppercase tracking-wider text-amber-300">
              🟡 {isEn ? "RANGE / NEUTRAL MARKET" : "YATAY / RANGE PİYASA"}
            </span>
            <span className="font-mono text-[11px] text-slate-400">
              SFP / Deviation Reclaim
            </span>
          </div>
          <div className="mt-3 grid grid-cols-3 gap-2 border-t border-amber-500/20 pt-3">
            <div>
              <div className="text-[11px] text-slate-400">
                {isEn ? "Trades" : "İşlem Sayısı"}
              </div>
              <div className="font-mono text-lg font-bold text-white">
                {summary?.rangeNeutral.trades ?? 0}
              </div>
            </div>
            <div>
              <div className="text-[11px] text-slate-400">Win Rate</div>
              <div className="font-mono text-lg font-bold text-amber-300">
                {summary?.rangeNeutral.winRatePct ?? 0}%
              </div>
            </div>
            <div>
              <div className="text-[11px] text-slate-400">Net R</div>
              <div className="font-mono text-lg font-bold text-amber-300">
                {(summary?.rangeNeutral.netR ?? 0) >= 0 ? "+" : ""}
                {summary?.rangeNeutral.netR ?? 0}R
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* 4 Sub-Tab Navigation */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#1E293B] pb-3">
        <div className="inline-flex flex-wrap items-center gap-1.5 rounded-xl border border-[#1E293B] bg-[#070A12] p-1">
          <button
            type="button"
            onClick={() => setActiveSubView("runs")}
            className={`inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-xs font-semibold transition-all cursor-pointer ${
              activeSubView === "runs"
                ? "bg-emerald-500/15 text-emerald-300 border border-emerald-500/40"
                : "text-slate-400 hover:text-white"
            }`}
          >
            <Activity className="size-3.5" />
            <span>
              {isEn ? "Backtest Runs" : "Backtest Oturumları"} ({runs.length})
            </span>
          </button>

          <button
            type="button"
            onClick={() => setActiveSubView("trades")}
            className={`inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-xs font-semibold transition-all cursor-pointer ${
              activeSubView === "trades"
                ? "bg-emerald-500/15 text-emerald-300 border border-emerald-500/40"
                : "text-slate-400 hover:text-white"
            }`}
          >
            <Filter className="size-3.5" />
            <span>
              {isEn ? "Backtest Trades" : "İşlem Kayıtları"} ({trades.length})
            </span>
          </button>

          <button
            type="button"
            onClick={() => setActiveSubView("strategies")}
            className={`inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-xs font-semibold transition-all cursor-pointer ${
              activeSubView === "strategies"
                ? "bg-blue-500/15 text-blue-300 border border-blue-500/40"
                : "text-slate-400 hover:text-white"
            }`}
          >
            <Layers className="size-3.5" />
            <span>
              {isEn ? "Strategies" : "Strateji Şablonları"} ({strategies.length})
            </span>
          </button>

          <button
            type="button"
            onClick={() => setActiveSubView("market-data")}
            className={`inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-xs font-semibold transition-all cursor-pointer ${
              activeSubView === "market-data"
                ? "bg-amber-500/15 text-amber-300 border border-amber-500/40"
                : "text-slate-400 hover:text-white"
            }`}
          >
            <Database className="size-3.5" />
            <span>
              {isEn ? "Market Data Inventory" : "Piyasa Veri Envanteri"} (
              {marketDataSyncs.length})
            </span>
          </button>
        </div>
      </div>

      {/* SUB-VIEW 1: BACKTEST RUNS TABLE */}
      {activeSubView === "runs" && (
        <div className="rounded-2xl border border-[#1E293B] bg-[#070A12]/95 overflow-hidden shadow-xl">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-[#1E293B] bg-[#0B101D] font-mono text-[11px] uppercase text-slate-400">
                  <th className="py-3 px-4">{isEn ? "Run Name" : "Oturum Adı"}</th>
                  <th className="py-3 px-3">{isEn ? "Symbol / TF" : "Parite / TF"}</th>
                  <th className="py-3 px-3">{isEn ? "Trades" : "İşlem"}</th>
                  <th className="py-3 px-3">Win Rate</th>
                  <th className="py-3 px-3">Net R / RF</th>
                  <th className="py-3 px-3">Avg RR / PF</th>
                  <th className="py-3 px-3 text-blue-300">
                    {isEn
                      ? "Confirm WR (Brk / Mit / SFP)"
                      : "Onay WR (Brk / Mit / SFP)"}
                  </th>
                  <th className="py-3 px-3 text-emerald-300">
                    🟢 {isEn ? "With-Trend (WR / R)" : "Trend Yönü (WR / R)"}
                  </th>
                  <th className="py-3 px-3 text-rose-300">
                    🔴 {isEn ? "Counter-Trend (WR / R)" : "Trend Tersi (WR / R)"}
                  </th>
                  <th className="py-3 px-3 text-amber-300">
                    🟡 {isEn ? "Range / Neutral (WR / R)" : "Yatay / Range (WR / R)"}
                  </th>
                  <th className="py-3 px-4 text-right">
                    {isEn ? "Actions" : "İşlemler"}
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#1E293B]/60">
                {runs.length === 0 ? (
                  <tr>
                    <td colSpan={11} className="py-10 text-center text-slate-400">
                      {isEn
                        ? "No backtest runs created yet. Click 'New Backtest Run' to select a strategy and dispatch to TA Bot."
                        : "Henüz backtest oturumu oluşturulmadı. Strateji seçip TA Bot ile başlatmak için 'Yeni Backtest Oturumu' butonuna tıklayın."}
                    </td>
                  </tr>
                ) : (
                  runs.map((r) => {
                    const matchedStrat = strategies.find(
                      (s) =>
                        s.id === r.strategyId ||
                        s.strategyCode === r.strategyCode
                    );
                    const isOptForRunSym = matchedStrat
                      ? getOptimizedSymbolsForStrategy(matchedStrat).includes(
                          r.symbol.toUpperCase().trim()
                        )
                      : r.symbol.toUpperCase().trim() === "BTCUSDT";
                    return (
                    <tr
                      key={r.id}
                      className="hover:bg-slate-800/35 transition-colors"
                    >
                      <td className="py-3 px-4">
                        <div className="font-semibold text-white">{r.name}</div>
                        <div className="mt-1 flex flex-wrap items-center gap-1.5 font-mono text-[11px]">
                          <span className="text-emerald-300">{r.strategyCode}</span>
                          <span
                            className={`rounded px-1.5 py-0.5 text-[10px] font-bold ${
                              isOptForRunSym
                                ? "border border-emerald-500/40 bg-emerald-500/15 text-emerald-300"
                                : "border border-slate-700 bg-slate-900 text-slate-300"
                            }`}
                          >
                            {isOptForRunSym
                              ? `🧬 Optimized: ${r.symbol}`
                              : isEn
                              ? `⚙️ Base Rules (${r.symbol})`
                              : `⚙️ Base / Ham Kural (${r.symbol})`}
                          </span>
                        </div>
                      </td>
                      <td className="py-3 px-3 font-mono">
                        <span className="font-bold text-emerald-300">{r.symbol}</span>{" "}
                        <span className="text-slate-400">
                          ({r.executionTf} / HTF {r.htfBiasTf || "4h"})
                        </span>
                      </td>
                      <td className="py-3 px-3 font-mono font-semibold text-white">
                        {r.totalTrades}
                      </td>
                      <td className="py-3 px-3 font-mono font-semibold text-emerald-300">
                        {r.winRatePct}%
                      </td>
                      <td className="py-3 px-3 font-mono">
                        <div
                          className={`font-bold ${
                            r.totalNetR >= 0 ? "text-emerald-400" : "text-rose-400"
                          }`}
                        >
                          {r.totalNetR >= 0 ? "+" : ""}
                          {r.totalNetR}R
                        </div>
                        <div className="text-[10px] text-slate-400">
                          RF: {r.recoveryFactor ?? 0}
                        </div>
                      </td>
                      <td className="py-3 px-3 font-mono text-slate-200">
                        <div>{r.avgPlannedRR ?? 0}R</div>
                        <div className="text-[10px] text-slate-400">
                          PF: {r.profitFactor}
                        </div>
                      </td>
                      <td className="py-3 px-3 font-mono text-[11px] text-blue-200">
                        B:{r.breakerWinRatePct ?? 0}% | M:
                        {r.mitigationWinRatePct ?? 0}% | S:{r.sfpWinRatePct ?? 0}%
                      </td>
                      <td className="py-3 px-3 font-mono">
                        <span className="text-emerald-300 font-semibold">
                          {r.withTrendTrades}T
                        </span>{" "}
                        | {r.withTrendWinRatePct}% |{" "}
                        <span className="font-bold text-emerald-400">
                          {r.withTrendNetR >= 0 ? "+" : ""}
                          {r.withTrendNetR}R
                        </span>
                      </td>
                      <td className="py-3 px-3 font-mono">
                        <span className="text-rose-300 font-semibold">
                          {r.counterTrendTrades}T
                        </span>{" "}
                        | {r.counterTrendWinRatePct}% |{" "}
                        <span
                          className={`font-bold ${
                            r.counterTrendNetR >= 0
                              ? "text-emerald-400"
                              : "text-rose-400"
                          }`}
                        >
                          {r.counterTrendNetR >= 0 ? "+" : ""}
                          {r.counterTrendNetR}R
                        </span>
                      </td>
                      <td className="py-3 px-3 font-mono">
                        <span className="text-amber-300 font-semibold">
                          {r.rangeNeutralTrades ?? 0}T
                        </span>{" "}
                        | {r.rangeNeutralWinRatePct ?? 0}% |{" "}
                        <span
                          className={`font-bold ${
                            (r.rangeNeutralNetR ?? 0) >= 0
                              ? "text-amber-400"
                              : "text-rose-400"
                          }`}
                        >
                          {(r.rangeNeutralNetR ?? 0) >= 0 ? "+" : ""}
                          {r.rangeNeutralNetR ?? 0}R
                        </span>
                      </td>
                      <td className="py-3 px-4 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => handleDispatchExistingRun(r)}
                            disabled={dispatchingRunId === r.id}
                            className="inline-flex items-center gap-1 rounded-lg border border-emerald-500/40 bg-emerald-500/15 px-2.5 py-1 text-xs font-semibold text-emerald-300 hover:bg-emerald-500/25 cursor-pointer disabled:opacity-50"
                            title={
                              isEn
                                ? "Send Backtest Prompt to TA Bot"
                                : "Backtest Promptunu TA Bot'a Gönder"
                            }
                          >
                            <Zap className="size-3.5" />
                            <span>
                              {isEn ? "Run Backtest" : "Backtest Çalıştır"}
                            </span>
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              handleDispatchOptimizer({
                                runId: r.id,
                                strategyId: r.strategyId || undefined,
                                label: r.name,
                              })
                            }
                            disabled={dispatchingOptimizerId === r.id}
                            className="inline-flex items-center gap-1 rounded-lg border border-blue-500/40 bg-blue-500/15 px-2.5 py-1 text-xs font-semibold text-blue-200 hover:bg-blue-500/25 cursor-pointer disabled:opacity-50"
                            title={
                              isEn
                                ? "Send Loss Forensics & Co-Optimization Prompt to TA Optimizer"
                                : "Hata Analizi ve Ortak Optimizasyon Görevini TA Optimizer Ajanına Gönder"
                            }
                          >
                            <span>
                              {isEn
                                ? "🧬 Optimize (TA Optimizer)"
                                : "🧬 Optimize Et (TA Optimizer)"}
                            </span>
                          </button>
                          <button
                            type="button"
                            onClick={() => setInspectedRun(r)}
                            className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1 text-xs text-emerald-300 hover:border-emerald-500/50 cursor-pointer"
                          >
                            <Eye className="size-3.5" />
                            <span>{isEn ? "Details" : "Detay"}</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteRecord(r.id, "run")}
                            className="inline-flex items-center justify-center rounded-lg border border-rose-500/30 bg-rose-500/10 p-1.5 text-rose-300 hover:bg-rose-500/20 cursor-pointer"
                            title={isEn ? "Delete Run" : "Oturumu Sil"}
                          >
                            <Trash2 className="size-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* SUB-VIEW 2: BACKTEST TRADES TABLE */}
      {activeSubView === "trades" && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#1E293B] bg-[#0B101D] p-3">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-mono text-xs text-slate-400">
                {isEn ? "Filter by Run:" : "Oturum Filtresi:"}
              </span>
              <select
                value={selectedRunFilter}
                onChange={(e) => setSelectedRunFilter(e.target.value)}
                className="rounded-lg border border-[#1E293B] bg-[#04060B] px-3 py-1.5 text-xs text-slate-200"
              >
                <option value="ALL">{isEn ? "All Runs" : "Tüm Oturumlar"}</option>
                {runs.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.name} ({r.symbol})
                  </option>
                ))}
              </select>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              {(
                [
                  { key: "ALL", labelEn: "All Trades", labelTr: "Tümü" },
                  {
                    key: "WITH_TREND",
                    labelEn: "🟢 With Trend",
                    labelTr: "🟢 Trend Yönü",
                  },
                  {
                    key: "COUNTER_TREND",
                    labelEn: "🔴 Counter-Trend",
                    labelTr: "🔴 Trend Tersi",
                  },
                  {
                    key: "RANGE_NEUTRAL",
                    labelEn: "🟡 Range Neutral",
                    labelTr: "🟡 Yatay / Range",
                  },
                ] as const
              ).map((item) => (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => setTrendFilter(item.key)}
                  className={`rounded-lg px-3 py-1.5 font-mono text-xs font-semibold transition-all cursor-pointer border ${
                    trendFilter === item.key
                      ? "border-emerald-500/50 bg-emerald-500/15 text-emerald-300"
                      : "border-transparent bg-[#04060B] text-slate-400 hover:text-white"
                  }`}
                >
                  {isEn ? item.labelEn : item.labelTr}
                </button>
              ))}
            </div>
          </div>

          <div className="rounded-2xl border border-[#1E293B] bg-[#070A12]/95 overflow-hidden shadow-xl">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-[#1E293B] bg-[#0B101D] font-mono text-[11px] uppercase text-slate-400">
                    <th className="py-3 px-3">#</th>
                    <th className="py-3 px-3">
                      {isEn ? "Run / Symbol" : "Oturum / Parite"}
                    </th>
                    <th className="py-3 px-3">
                      {isEn ? "Trend & Dir" : "Trend & Yön"}
                    </th>
                    <th className="py-3 px-3">
                      {isEn ? "Alignment" : "Trend Uyumu"}
                    </th>
                    <th className="py-3 px-3 text-blue-300">
                      {isEn
                        ? "Confirmation & Entry Mode"
                        : "Onay Tipi & Giriş Modu"}
                    </th>
                    <th className="py-3 px-3 text-emerald-300">
                      {isEn ? "POI / MSB / Retr." : "POI / MSB / Düzeltme"}
                    </th>
                    <th className="py-3 px-3">Entry / SL / TP (TP1-TP3)</th>
                    <th className="py-3 px-3">
                      {isEn ? "Outcome / R (MAE/MFE)" : "Sonuç / R (MAE/MFE)"}
                    </th>
                    <th className="py-3 px-3">
                      {isEn ? "Trigger / Grade" : "Kurulum / Kalite"}
                    </th>
                    <th className="py-3 px-3 text-right">
                      {isEn ? "Delete" : "Sil"}
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#1E293B]/60">
                  {filteredTrades.length === 0 ? (
                    <tr>
                      <td colSpan={10} className="py-10 text-center text-slate-400">
                        {isEn
                          ? "No trade records match the selected filters."
                          : "Seçili filtrelerle eşleşen işlem kaydı bulunamadı."}
                      </td>
                    </tr>
                  ) : (
                    filteredTrades.map((t) => (
                      <tr
                        key={t.id}
                        className="hover:bg-slate-800/35 transition-colors"
                      >
                        <td className="py-3 px-3 font-mono text-slate-400">
                          #{t.tradeIndex}
                        </td>
                        <td className="py-3 px-3">
                          <div className="font-mono font-bold text-emerald-300">
                            {t.run?.symbol || "BTCUSDT"}
                          </div>
                          <div className="text-[11px] text-slate-400 max-w-[160px] truncate">
                            {t.run?.name || "—"}
                          </div>
                        </td>
                        <td className="py-3 px-3 font-mono">
                          <div className="text-[11px] text-slate-300">
                            {t.marketTrend}
                          </div>
                          <span
                            className={`inline-block mt-0.5 rounded-md px-2 py-0.5 text-[10px] font-bold ${
                              t.direction === "LONG"
                                ? "bg-emerald-500/15 text-emerald-300 border border-emerald-500/30"
                                : "bg-rose-500/15 text-rose-300 border border-rose-500/30"
                            }`}
                          >
                            {t.direction}
                          </span>
                        </td>
                        <td className="py-3 px-3">
                          {renderAlignmentBadge(t.trendAlignment)}
                        </td>
                        <td className="py-3 px-3 font-mono text-[11px]">
                          <div className="font-semibold text-blue-300">
                            {t.confirmationType || "NONE_BLIND"}
                          </div>
                          <div className="text-[10px] text-slate-400">
                            {t.entryMode || "SINGLE_LIMIT"}
                          </div>
                        </td>
                        <td className="py-3 px-3 font-mono text-[11px] text-slate-300">
                          <div>
                            {t.htfPoiType || "—"} | {t.msbBreakType || "—"}
                          </div>
                          <div className="text-[10px] text-slate-400">
                            {t.retracementMode || t.rangeQuarter || "—"}
                          </div>
                        </td>
                        <td className="py-3 px-3 font-mono text-[11px] text-slate-300">
                          <div>
                            E:{t.entryPrice} | SL:{t.slPrice} | TP:{t.tpPrice}
                          </div>
                          {(t.tp1Price || t.tp2Price || t.tp3Price) && (
                            <div className="text-[10px] text-emerald-300">
                              TP1:{t.tp1Price ?? "—"} | TP2:{t.tp2Price ?? "—"} |
                              TP3:{t.tp3Price ?? "—"}
                            </div>
                          )}
                        </td>
                        <td className="py-3 px-3 font-mono">
                          <div className="flex items-center gap-1.5">
                            <span
                              className={`font-bold ${
                                t.outcome === "WIN"
                                  ? "text-emerald-400"
                                  : t.outcome === "LOSS"
                                  ? "text-rose-400"
                                  : "text-amber-300"
                              }`}
                            >
                              {t.outcome}
                            </span>
                            <span
                              className={`font-bold ${
                                t.realizedR >= 0
                                  ? "text-emerald-400"
                                  : "text-rose-400"
                              }`}
                            >
                              ({t.realizedR >= 0 ? "+" : ""}
                              {t.realizedR}R)
                            </span>
                          </div>
                          <div className="text-[10px] text-slate-400">
                            Plan:{t.plannedRR}R | MAE:{t.maeR ?? "—"}R | MFE:
                            {t.mfeR ?? "—"}R
                          </div>
                        </td>
                        <td className="py-3 px-3 text-slate-300 max-w-xs">
                          <div className="truncate">
                            {t.triggerRule || t.note || "—"}
                          </div>
                          <div className="font-mono text-[10px] text-slate-400">
                            Grade: {t.setupGrade} | Mistake:{" "}
                            {t.mistakeTag || "NONE"}
                          </div>
                        </td>
                        <td className="py-3 px-3 text-right">
                          <button
                            type="button"
                            onClick={() => handleDeleteRecord(t.id, "trade")}
                            className="inline-flex items-center justify-center rounded-lg border border-rose-500/30 bg-rose-500/10 p-1.5 text-rose-300 hover:bg-rose-500/20 cursor-pointer"
                          >
                            <Trash2 className="size-3.5" />
                          </button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* SUB-VIEW 3: STRATEGIES TABLE (10 INSTITUTIONAL PA STRATEGIES) */}
      {activeSubView === "strategies" && (
        <div className="rounded-2xl border border-[#1E293B] bg-[#070A12]/95 overflow-hidden shadow-xl">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-[#1E293B] bg-[#0B101D] font-mono text-[11px] uppercase text-slate-400">
                  <th className="py-3 px-4">
                    {isEn
                      ? "Strategy Code & Name"
                      : "Strateji Kodu & Adı"}
                  </th>
                  <th className="py-3 px-3">HTF / LTF / mLTF</th>
                  <th className="py-3 px-3">
                    {isEn ? "Market Regime" : "Piyasa Rejimi"}
                  </th>
                  <th className="py-3 px-3">
                    {isEn ? "Confirmation Rule" : "Onay Zorunluluğu"}
                  </th>
                  <th className="py-3 px-3">
                    {isEn ? "Risk / CT Mult." : "Risk / CT Çarpanı"}
                  </th>
                  <th className="py-3 px-3">
                    {isEn ? "Entry Rules" : "Giriş Kuralları"}
                  </th>
                  <th className="py-3 px-4 text-right">
                    {isEn ? "Actions" : "İşlemler"}
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#1E293B]/60">
                {strategies.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-10 text-center text-slate-400">
                      {isEn
                        ? "No strategy templates saved yet. Click 'New Strategy' to create one."
                        : "Henüz strateji şablonu eklenmedi. Eklemek için 'Yeni Strateji' butonuna tıklayın."}
                    </td>
                  </tr>
                ) : (
                  strategies.map((s) => {
                    const optSyms = getOptimizedSymbolsForStrategy(s);
                    return (
                      <tr key={s.id} className="hover:bg-slate-800/35">
                        <td className="py-3 px-4">
                          <div className="font-mono text-[11px] font-bold text-emerald-300">
                            {s.strategyCode || "PA_CUSTOM"}
                          </div>
                          <div className="font-semibold text-emerald-300">
                            {s.name}
                          </div>
                          <div className="mt-1.5 flex flex-wrap items-center gap-1">
                            {SUPPORTED_BACKTEST_PAIRS.map((pair) => {
                              const isOpt = optSyms.includes(pair);
                              return (
                                <span
                                  key={pair}
                                  className={`inline-flex items-center gap-1 rounded px-1.5 py-0.5 font-mono text-[10px] font-bold ${
                                    isOpt
                                      ? "border border-emerald-500/40 bg-emerald-500/15 text-emerald-300"
                                      : "border border-slate-700 bg-slate-900/80 text-slate-400"
                                  }`}
                                  title={
                                    isOpt
                                      ? isEn
                                        ? `${pair}: Symbol-isolated optimization active (symbolOverrides.${pair})`
                                        : `${pair}: Pariteye özel izole optimizasyon aktif (symbolOverrides.${pair})`
                                      : isEn
                                      ? `${pair}: Unoptimized clean Base profile`
                                      : `${pair}: Henüz optimize edilmedi (Ham/Base profil)`
                                  }
                                >
                                  {pair}:{" "}
                                  {isOpt
                                    ? "🧬 Opt"
                                    : isEn
                                    ? "⚙️ Base"
                                    : "⚙️ Ham"}
                                </span>
                              );
                            })}
                          </div>
                        </td>
                        <td className="py-3 px-3 font-mono text-slate-200">
                          {s.htfTimeframe} / {s.ltfTimeframe} /{" "}
                          <span className="text-emerald-300">
                            {s.mltfTimeframe || "15m"}
                          </span>
                        </td>
                        <td className="py-3 px-3 font-mono text-amber-300">
                          {s.marketRegimeFilter || "ALL"}
                        </td>
                        <td className="py-3 px-3 font-mono text-blue-300">
                          {s.confirmationRequirement ||
                            "MANDATORY_LTF_CONFIRMATION"}
                        </td>
                        <td className="py-3 px-3 font-mono text-white">
                          <div>{s.riskPerTradePct}%</div>
                          <div className="text-[10px] text-slate-400">
                            CT: {s.counterTrendRiskMultiplier ?? 0.5}x (
                            {s.allowCounterTrend
                              ? isEn
                                ? "Allowed"
                                : "İzinli"
                              : isEn
                              ? "Blocked"
                              : "Kapalı"}
                            )
                          </div>
                        </td>
                        <td className="py-3 px-3 text-slate-300 max-w-md truncate">
                          {s.entryRules || "—"}
                        </td>
                        <td className="py-3 px-4 text-right">
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() =>
                                handleDispatchOptimizer({
                                  strategyId: s.id,
                                  label: `${s.strategyCode || "PA"} — ${s.name}`,
                                })
                              }
                              disabled={dispatchingOptimizerId === s.id}
                              className="inline-flex items-center gap-1 rounded-lg border border-blue-500/40 bg-blue-500/15 px-2.5 py-1 text-xs font-semibold text-blue-200 hover:bg-blue-500/25 cursor-pointer disabled:opacity-50"
                              title={
                                isEn
                                  ? "Dispatch Strategy Co-Optimization (TA Optimizer + TA Bot)"
                                  : "Strateji Ortak Optimizasyonunu Başlat (TA Optimizer + TA Bot)"
                              }
                            >
                              <span>
                                {isEn
                                  ? "🧬 Co-Optimize (TA Optimizer + TA Bot)"
                                  : "🧬 Ortak Optimize Et (TA Optimizer + TA Bot)"}
                              </span>
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                handleDeleteRecord(s.id, "strategy")
                              }
                              className="inline-flex items-center justify-center rounded-lg border border-rose-500/30 bg-rose-500/10 p-1.5 text-rose-300 hover:bg-rose-500/20 cursor-pointer"
                            >
                              <Trash2 className="size-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* SUB-VIEW 4: MARKET DATA INVENTORY TABLE */}
      {activeSubView === "market-data" && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-emerald-500/40 bg-emerald-500/10 p-4 text-xs text-emerald-200">
            <div className="flex items-center gap-2.5">
              <CheckCircle2 className="size-4 shrink-0 text-emerald-400" />
              <span>
                {isEn
                  ? "Permanently Stored in Local DB: BTCUSDT, EURUSD, XAUUSD full historical OHLCV candles (1w, 1d, 4h, 1h, 15m from 2017-08 to present) are synced and persisted in PostgreSQL."
                  : "Kalıcı Olarak Kaydedildi: BTCUSDT, EURUSD, XAUUSD tüm geçmiş OHLCV mum verileri (2017-08'den günümüze 1w, 1d, 4h, 1h, 15m) yerel PostgreSQL veritabanında kalıcı olarak hazırdır."}
              </span>
            </div>
            <span className="rounded-full border border-emerald-500/50 bg-emerald-500/20 px-3 py-1 font-mono text-xs font-bold text-emerald-300">
              {isEn ? "Total Stored Candles: " : "Toplam Kayıtlı Mum: "}
              {(summary?.totalMarketCandles ?? 0).toLocaleString()}
            </span>
          </div>

          <div className="rounded-2xl border border-[#1E293B] bg-[#070A12]/95 overflow-hidden shadow-xl">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-[#1E293B] bg-[#0B101D] font-mono text-[11px] uppercase text-slate-400">
                    <th className="py-3 px-4">{isEn ? "Symbol" : "Parite"}</th>
                    <th className="py-3 px-3">
                      {isEn ? "Timeframe" : "Zaman Dilimi"}
                    </th>
                    <th className="py-3 px-3">{isEn ? "Status" : "Durum"}</th>
                    <th className="py-3 px-3">{isEn ? "Source" : "Kaynak"}</th>
                    <th className="py-3 px-3">
                      {isEn ? "First Candle" : "İlk Mum Tarihi"}
                    </th>
                    <th className="py-3 px-3">
                      {isEn ? "Last Candle" : "Son Mum Tarihi"}
                    </th>
                    <th className="py-3 px-3">
                      {isEn ? "Total Candles" : "Toplam Mum"}
                    </th>
                    <th className="py-3 px-4">
                      {isEn ? "Last Synced" : "Son Senkron"}
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#1E293B]/60">
                  {marketDataSyncs.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="py-10 text-center text-slate-400">
                        {isEn
                          ? "No market candle datasets synced yet."
                          : "Henüz senkronize edilmiş mum veri seti bulunmuyor."}
                      </td>
                    </tr>
                  ) : (
                    marketDataSyncs.map((m) => (
                      <tr key={m.id} className="hover:bg-slate-800/35">
                        <td className="py-3 px-4 font-mono font-bold text-emerald-300">
                          {m.symbol}
                        </td>
                        <td className="py-3 px-3 font-mono font-bold text-emerald-300">
                          {m.timeframe}
                        </td>
                        <td className="py-3 px-3">
                          <span className="inline-flex items-center gap-1 rounded-full border border-emerald-500/40 bg-emerald-500/15 px-2.5 py-0.5 font-mono text-[10px] font-bold text-emerald-300">
                            <CheckCircle2 className="size-3" />
                            <span>
                              {isEn
                                ? "Permanently Stored in Local DB"
                                : "Kalıcı Olarak Kaydedildi"}
                            </span>
                          </span>
                        </td>
                        <td className="py-3 px-3 font-mono text-slate-300">
                          {m.source}
                        </td>
                        <td className="py-3 px-3 font-mono text-slate-200">
                          {formatDateShort(m.firstCandleTime)}
                        </td>
                        <td className="py-3 px-3 font-mono text-slate-200">
                          {formatDateShort(m.lastCandleTime)}
                        </td>
                        <td className="py-3 px-3 font-mono font-bold text-emerald-300">
                          {m.totalCandles.toLocaleString()}
                        </td>
                        <td className="py-3 px-4 font-mono text-slate-400">
                          {formatDateShort(m.lastSyncedAt)}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* MODAL 1: NEW BACKTEST RUN (100% DROPDOWN <select> — ZERO FREE-FORM TEXT INPUTS) */}
      {mounted &&
        newRunModalOpen &&
        createPortal(
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
            <div
              role="dialog"
              aria-modal="true"
              className="flex flex-col w-[95vw] max-w-[1100px] h-[84vh] rounded-[2px] border border-[#1E293B] bg-[#070A12] text-slate-100 shadow-2xl overflow-hidden"
            >
              <div className="flex items-center justify-between border-b border-[#1E293B] bg-[#0B101D] px-6 py-4">
                <div>
                  <h3 className="font-mono text-base font-bold text-emerald-300">
                    {isEn
                      ? "New Backtest Run (10 Institutional PA Strategies & TA Bot Auto-Trigger)"
                      : "Yeni Backtest Oturumu (10 Kurumsal PA Stratejisi & TA Bot Otomatik Tetikleme)"}
                  </h3>
                  <p className="text-xs text-slate-400 mt-0.5">
                    {isEn
                      ? "All parameters are selected from database dropdowns. Clicking 'Run Backtest' dispatches the full backtest prompt to TA Bot."
                      : "Tüm parametreler veritabanı dropdown menülerinden seçilir. 'Backtesti Başlat' dediğinizde genel prompt otomatik olarak TA Bot'a iletilir."}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setNewRunModalOpen(false)}
                  className="inline-flex size-8 items-center justify-center rounded-lg border border-slate-700 bg-slate-900 text-slate-300 hover:text-white cursor-pointer"
                >
                  <X className="size-4" />
                </button>
              </div>
              <form
                onSubmit={handleCreateRunAndDispatch}
                className="flex-1 overflow-y-auto p-6 space-y-5"
              >
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  {/* 1. Strategy Dropdown (from BacktestStrategy DB) */}
                  <div className="md:col-span-3">
                    <label className="block font-mono text-xs text-emerald-300 mb-1.5">
                      1.{" "}
                      {isEn
                        ? "Institutional PA Strategy (From BacktestStrategy Database Table)"
                        : "Kurumsal PA Stratejisi (BacktestStrategy Veritabanı Tablosundan)"}
                    </label>
                    <select
                      value={selectedStrategyObj?.id || runStrategyId}
                      onChange={(e) => handleStrategySelectChange(e.target.value)}
                      className="w-full rounded-xl border border-emerald-500/40 bg-[#0B101D] px-3.5 py-2.5 text-sm font-semibold text-white"
                    >
                      {strategies.map((s) => (
                        <option key={s.id} value={s.id}>
                          [{s.strategyCode || "PA_CUSTOM"}] {s.name} (HTF{" "}
                          {s.htfTimeframe} / LTF {s.ltfTimeframe} / mLTF{" "}
                          {s.mltfTimeframe || "15m"})
                        </option>
                      ))}
                    </select>
                  </div>

                  {/* 2. Symbol Dropdown */}
                  <div>
                    <label className="block font-mono text-xs text-slate-400 mb-1.5">
                      2.{" "}
                      {isEn
                        ? "Symbol / Pair (From DB Inventory)"
                        : "Parite / Sembol (Veri Envanterinden)"}
                    </label>
                    <select
                      value={runSymbol}
                      onChange={(e) => setRunSymbol(e.target.value)}
                      className="w-full rounded-xl border border-[#1E293B] bg-[#0B101D] px-3.5 py-2.5 font-mono text-sm text-white"
                    >
                      {availableSymbols.map((sym) => (
                        <option key={sym} value={sym}>
                          {sym} (1w, 1d, 4h, 1h, 15m)
                        </option>
                      ))}
                    </select>
                  </div>

                  {/* 3. Backtest Period Preset Dropdown */}
                  <div>
                    <label className="block font-mono text-xs text-slate-400 mb-1.5">
                      3. {isEn ? "Backtest Period" : "Backtest Test Dönemi"}
                    </label>
                    <select
                      value={runPeriodPreset}
                      onChange={(e) => setRunPeriodPreset(e.target.value)}
                      className="w-full rounded-xl border border-[#1E293B] bg-[#0B101D] px-3.5 py-2.5 font-mono text-sm text-white"
                    >
                      <option value="LAST_6M">
                        {isEn ? "Last 6 Months (LAST_6M)" : "Son 6 Ay (LAST_6M)"}
                      </option>
                      <option value="LAST_1Y">
                        {isEn ? "Last 1 Year (LAST_1Y)" : "Son 1 Yıl (LAST_1Y)"}
                      </option>
                      <option value="2017_2018">
                        {isEn ? "2017 – 2018 (2017_2018)" : "2017 – 2018 (2017_2018)"}
                      </option>
                      <option value="2018_2019">
                        {isEn ? "2018 – 2019 (2018_2019)" : "2018 – 2019 (2018_2019)"}
                      </option>
                      <option value="2019_2020">
                        {isEn ? "2019 – 2020 (2019_2020)" : "2019 – 2020 (2019_2020)"}
                      </option>
                      <option value="2020_2021">
                        {isEn ? "2020 – 2021 (2020_2021)" : "2020 – 2021 (2020_2021)"}
                      </option>
                      <option value="2021_2022">
                        {isEn ? "2021 – 2022 (2021_2022)" : "2021 – 2022 (2021_2022)"}
                      </option>
                      <option value="2022_2023">
                        {isEn ? "2022 – 2023 (2022_2023)" : "2022 – 2023 (2022_2023)"}
                      </option>
                      <option value="2023_2024">
                        {isEn ? "2023 – 2024 (2023_2024)" : "2023 – 2024 (2023_2024)"}
                      </option>
                      <option value="2024_2025">
                        {isEn ? "2024 – 2025 (2024_2025)" : "2024 – 2025 (2024_2025)"}
                      </option>
                      <option value="2025_2026">
                        {isEn ? "2025 – 2026 (2025_2026)" : "2025 – 2026 (2025_2026)"}
                      </option>
                      <option value="2026_PRESENT">
                        {isEn
                          ? "2026 – Present (2026_PRESENT)"
                          : "2026 – Günümüz (2026_PRESENT)"}
                      </option>
                      <option value="ALL_HISTORY">
                        {isEn
                          ? "Full History 2017–Present (ALL_HISTORY)"
                          : "Tüm Geçmiş 2017–Günümüz (ALL_HISTORY)"}
                      </option>
                    </select>
                  </div>

                  {/* 4. HTF Bias Timeframe Dropdown */}
                  <div>
                    <label className="block font-mono text-xs text-slate-400 mb-1.5">
                      4.{" "}
                      {isEn
                        ? "HTF Bias Timeframe (HTF)"
                        : "HTF Trend Zaman Dilimi (HTF)"}
                    </label>
                    <select
                      value={runHtfTf}
                      onChange={(e) => setRunHtfTf(e.target.value)}
                      className="w-full rounded-xl border border-[#1E293B] bg-[#0B101D] px-3.5 py-2.5 font-mono text-sm text-white"
                    >
                      <option value="1w">1w (Weekly)</option>
                      <option value="1d">1d (Daily)</option>
                      <option value="4h">4h</option>
                      <option value="1h">1h</option>
                    </select>
                  </div>

                  {/* 5. Execution Timeframe Dropdown */}
                  <div>
                    <label className="block font-mono text-xs text-slate-400 mb-1.5">
                      5.{" "}
                      {isEn
                        ? "Structure / Execution Timeframe (LTF)"
                        : "Yapı / İşlem Zaman Dilimi (LTF)"}
                    </label>
                    <select
                      value={runExecTf}
                      onChange={(e) => setRunExecTf(e.target.value)}
                      className="w-full rounded-xl border border-[#1E293B] bg-[#0B101D] px-3.5 py-2.5 font-mono text-sm text-white"
                    >
                      <option value="15m">15m</option>
                      <option value="1h">1h</option>
                      <option value="4h">4h</option>
                      <option value="1d">1d</option>
                      <option value="1w">1w</option>
                    </select>
                  </div>

                  {/* 6. Micro Confirmation Timeframe (mLTF) Dropdown */}
                  <div>
                    <label className="block font-mono text-xs text-slate-400 mb-1.5">
                      6.{" "}
                      {isEn
                        ? "Micro Trigger Timeframe (mLTF)"
                        : "Mikro Tetik Zaman Dilimi (mLTF)"}
                    </label>
                    <select
                      value={runMltfTf}
                      onChange={(e) => setRunMltfTf(e.target.value)}
                      className="w-full rounded-xl border border-[#1E293B] bg-[#0B101D] px-3.5 py-2.5 font-mono text-sm text-white"
                    >
                      <option value="15m">15m</option>
                      <option value="1h">1h</option>
                      <option value="4h">4h</option>
                    </select>
                  </div>

                  {/* 7. Initial Capital Dropdown */}
                  <div>
                    <label className="block font-mono text-xs text-slate-400 mb-1.5">
                      7.{" "}
                      {isEn
                        ? "Initial Capital ($)"
                        : "Başlangıç Sermayesi ($)"}
                    </label>
                    <select
                      value={runInitialCap}
                      onChange={(e) => setRunInitialCap(e.target.value)}
                      className="w-full rounded-xl border border-[#1E293B] bg-[#0B101D] px-3.5 py-2.5 font-mono text-sm text-white"
                    >
                      <option value="1000">$1,000</option>
                      <option value="5000">$5,000</option>
                      <option value="10000">$10,000</option>
                      <option value="25000">$25,000</option>
                      <option value="50000">$50,000</option>
                      <option value="100000">$100,000</option>
                    </select>
                  </div>

                  {/* 8. Risk Per Trade (%) Dropdown */}
                  <div>
                    <label className="block font-mono text-xs text-slate-400 mb-1.5">
                      8.{" "}
                      {isEn
                        ? "Risk Per Trade (%)"
                        : "İşlem Başı Risk (%)"}
                    </label>
                    <select
                      value={runRiskPct}
                      onChange={(e) => setRunRiskPct(e.target.value)}
                      className="w-full rounded-xl border border-[#1E293B] bg-[#0B101D] px-3.5 py-2.5 font-mono text-sm text-white"
                    >
                      <option value="0.25">0.25%</option>
                      <option value="0.5">0.5%</option>
                      <option value="1.0">1.0%</option>
                      <option value="1.5">1.5%</option>
                      <option value="2.0">2.0%</option>
                      <option value="3.0">3.0%</option>
                    </select>
                  </div>

                  {/* 9. Trend Alignment Filter Dropdown */}
                  <div>
                    <label className="block font-mono text-xs text-slate-400 mb-1.5">
                      9.{" "}
                      {isEn
                        ? "Trend Alignment Mode"
                        : "Trend Uyumu Modu"}
                    </label>
                    <select
                      value={runCounterTrendMode}
                      onChange={(e) => setRunCounterTrendMode(e.target.value)}
                      className="w-full rounded-xl border border-[#1E293B] bg-[#0B101D] px-3.5 py-2.5 font-mono text-sm text-white"
                    >
                      <option value="BOTH">
                        {isEn
                          ? "BOTH (With-Trend + Counter-Trend + Range/Neutral)"
                          : "BOTH (Trend Yönü + Trend Tersi + Yatay/Range)"}
                      </option>
                      <option value="WITH_TREND_ONLY">
                        {isEn
                          ? "WITH_TREND_ONLY (Strict HTF Bias Alignment)"
                          : "WITH_TREND_ONLY (Sadece HTF Trend Yönü)"}
                      </option>
                      <option value="COUNTER_TREND_ONLY">
                        {isEn
                          ? "COUNTER_TREND_ONLY (HTF Reversal / Pullback Only)"
                          : "COUNTER_TREND_ONLY (Sadece Trend Tersi / Reversal)"}
                      </option>
                      <option value="RANGE_NEUTRAL_ONLY">
                        {isEn
                          ? "RANGE_NEUTRAL_ONLY (Consolidation / Equilibrium Range Only)"
                          : "RANGE_NEUTRAL_ONLY (Sadece Yatay / Range Piyasa)"}
                      </option>
                    </select>
                  </div>
                </div>

                {/* Batch Queue Section: Add Multiple Backtests & Run in Parallel via TA Bot Subagents */}
                <div className="rounded-xl border border-emerald-500/35 bg-[#0B101D]/95 p-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <div className="font-mono text-xs font-bold text-emerald-300">
                        {isEn
                          ? `Parallel Backtest Queue (${queuedRuns.length})`
                          : `Paralel Çalıştırılacak Backtest Kuyruğu (${queuedRuns.length})`}
                      </div>
                      <div className="text-[11px] text-slate-400">
                        {isEn
                          ? "Add multiple period/strategy combinations to the queue; TA Bot runs each backtest in its own Claude Code process (up to 5 at a time)."
                          : "Farklı dönem veya strateji kombinasyonlarını listeye ekleyin; TA Bot her bir backtest için ayrı bir Claude Code süreci çalıştırır (aynı anda en fazla 5)."}
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      {queuedRuns.length > 0 && (
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={handleClearQueue}
                          className="h-8 rounded-lg border-rose-500/40 bg-rose-500/10 text-xs text-rose-200 hover:bg-rose-500/20 cursor-pointer"
                        >
                          <Trash2 className="size-3.5 mr-1" />
                          {isEn ? "Clear Queue" : "Listeyi Temizle"}
                        </Button>
                      )}
                      <Button
                        type="button"
                        size="sm"
                        onClick={handleAddCurrentToQueue}
                        className="h-8 rounded-lg border border-emerald-500/50 bg-emerald-500/20 hover:bg-emerald-500/30 text-xs font-semibold text-emerald-200 cursor-pointer"
                      >
                        <Plus className="size-3.5 mr-1" />
                        {isEn ? "+ Add to Batch Queue" : "+ Listeye Ekle"}
                      </Button>
                    </div>
                  </div>

                  {queuedRuns.length > 0 ? (
                    <div className="max-h-44 overflow-y-auto space-y-1.5 pr-1">
                      {queuedRuns.map((item, idx) => (
                        <div
                          key={item.queueId}
                          className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#1E293B] bg-[#050811] px-3 py-2 font-mono text-xs"
                        >
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="rounded bg-emerald-500/20 px-1.5 py-0.5 text-[11px] font-bold text-emerald-300">
                              #{idx + 1}
                            </span>
                            <span className="font-bold text-emerald-300">
                              [{item.strategyCode}]
                            </span>
                            <span className="text-slate-200">
                              {item.strategyName}
                            </span>
                            <span className="rounded border border-slate-700 bg-slate-900 px-1.5 py-0.5 text-[11px] text-white">
                              {item.symbol}
                            </span>
                            <span className="rounded border border-amber-500/40 bg-amber-500/15 px-1.5 py-0.5 text-[11px] font-bold text-amber-300">
                              {item.periodPreset}
                            </span>
                            <span className="text-[11px] text-slate-400">
                              HTF {item.htfBiasTf} / LTF {item.executionTf} / mLTF{" "}
                              {item.mltfTimeframe}
                            </span>
                            <span className="text-[11px] text-slate-300">
                              ${item.initialCapital.toLocaleString()} •{" "}
                              {item.riskPerTradePct}% • {item.counterTrendMode}
                            </span>
                          </div>
                          <button
                            type="button"
                            onClick={() => handleRemoveFromQueue(item.queueId)}
                            className="inline-flex size-6 items-center justify-center rounded border border-rose-500/30 bg-rose-500/10 text-rose-300 hover:bg-rose-500/25 cursor-pointer"
                            title={isEn ? "Remove from queue" : "Kuyruktan çıkar"}
                          >
                            <Trash2 className="size-3.5" />
                          </button>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <div className="rounded-lg border border-dashed border-slate-800 bg-[#050811]/70 px-3 py-2 text-[11px] text-slate-400">
                      {isEn
                        ? "Queue is empty. Click '+ Add to Batch Queue' above to queue multiple backtest runs, or click 'Run Backtest' directly for a single run."
                        : "Kuyrukta henüz oturum yok. Çoklu paralel çalıştırma için yukarıdaki '+ Listeye Ekle' butonuna basın veya tekil çalıştırma için doğrudan başlatın."}
                    </div>
                  )}
                </div>

                {/* Read-Only Selected Strategy Rules & Institutional Metadata Preview */}
                {selectedStrategyObj &&
                  (() => {
                    const symProfile = getStrategySymbolProfile(
                      selectedStrategyObj,
                      runSymbol,
                      isEn
                    );
                    return (
                      <div className="rounded-xl border border-[#1E293B] bg-[#0B101D]/90 p-4 space-y-3">
                        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#1E293B] pb-2">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="rounded-md border border-emerald-500/40 bg-emerald-500/15 px-2 py-0.5 font-mono text-xs font-bold text-emerald-300">
                              {selectedStrategyObj.strategyCode || "PA_CUSTOM"}
                            </span>
                            <span className="font-mono text-xs font-bold text-white">
                              {selectedStrategyObj.name}
                            </span>
                            <span
                              className={`rounded-md px-2 py-0.5 font-mono text-[11px] font-bold ${
                                symProfile.isOptimized
                                  ? "border border-emerald-500/40 bg-emerald-500/15 text-emerald-300"
                                  : "border border-slate-700 bg-slate-900 text-slate-300"
                              }`}
                            >
                              {symProfile.symbol}:{" "}
                              {symProfile.isOptimized
                                ? isEn
                                  ? "🧬 Optimized Profile"
                                  : "🧬 Optimize Profil"
                                : isEn
                                ? "⚙️ Base (Unoptimized) Profile"
                                : "⚙️ Ham (Base) Profil"}
                            </span>
                          </div>
                          <div className="flex flex-wrap items-center gap-2 font-mono text-[11px]">
                            <span className="rounded border border-slate-700 bg-slate-900 px-2 py-0.5 text-slate-300">
                              HTF {selectedStrategyObj.htfTimeframe} / LTF{" "}
                              {selectedStrategyObj.ltfTimeframe} / mLTF{" "}
                              {selectedStrategyObj.mltfTimeframe || "15m"}
                            </span>
                            <span className="rounded border border-amber-500/40 bg-amber-500/10 px-2 py-0.5 text-amber-300">
                              {symProfile.marketRegimeFilter}
                            </span>
                            <span className="rounded border border-blue-500/40 bg-blue-500/10 px-2 py-0.5 text-blue-300">
                              {symProfile.confirmationRequirement}
                            </span>
                            <span className="rounded border border-rose-500/40 bg-rose-500/10 px-2 py-0.5 text-rose-300">
                              CT Risk: {symProfile.counterTrendRiskMultiplier}x (
                              {symProfile.allowCounterTrend
                                ? isEn
                                  ? "Allowed"
                                  : "İzinli"
                                : isEn
                                ? "Blocked"
                                : "Kapalı"}
                              )
                            </span>
                          </div>
                        </div>
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                          <div className="rounded-lg border border-slate-800 bg-[#04060B] p-3">
                            <div className="font-mono text-[10px] font-bold uppercase text-emerald-400 mb-1">
                              {isEn
                                ? `Entry Rules (${symProfile.symbol})`
                                : `Giriş Kuralları (${symProfile.symbol})`}
                            </div>
                            <div className="whitespace-pre-wrap text-slate-300">
                              {symProfile.entryRules}
                            </div>
                          </div>
                          <div className="rounded-lg border border-slate-800 bg-[#04060B] p-3">
                            <div className="font-mono text-[10px] font-bold uppercase text-amber-400 mb-1">
                              {isEn
                                ? `Exit & Risk Rules (${symProfile.symbol})`
                                : `Çıkış & Risk Kuralları (${symProfile.symbol})`}
                            </div>
                            <div className="whitespace-pre-wrap text-slate-300">
                              {symProfile.exitRules}
                            </div>
                          </div>
                        </div>
                      </div>
                    );
                  })()}

                <div className="flex flex-wrap items-center justify-end gap-2 pt-2">
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => setNewRunModalOpen(false)}
                    className="rounded-xl border-slate-700 bg-slate-900 text-slate-200 cursor-pointer"
                  >
                    {isEn ? "Cancel" : "İptal"}
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    onClick={handleAddCurrentToQueue}
                    className="rounded-xl border-emerald-500/50 bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-200 font-semibold cursor-pointer"
                  >
                    <Plus className="size-4 mr-1.5" />
                    {isEn ? "+ Add to Batch Queue" : "+ Listeye Ekle"}
                  </Button>
                  <Button
                    type="submit"
                    disabled={submittingNewRun}
                    className="rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-semibold cursor-pointer"
                  >
                    <Zap className="size-4 mr-1.5" />
                    {queuedRuns.length > 0
                      ? isEn
                        ? `⚡ Run ${queuedRuns.length} Backtests in Parallel (TA Bot Subagents)`
                        : `⚡ ${queuedRuns.length} Backtesti Paralel Başlat (TA Bot Subagent)`
                      : isEn
                      ? "⚡ Run Backtest with TA Bot"
                      : "⚡ Backtesti Başlat (TA Bot)"}
                  </Button>
                </div>
              </form>
            </div>
          </div>,
          document.body
        )}

      {/* MODAL 2: ADD TRADE RECORD (WITH PA / CONFIRMATION / SCALING / TP1-TP3 COLUMNS) */}
      {mounted &&
        newTradeModalOpen &&
        createPortal(
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
            <div
              role="dialog"
              aria-modal="true"
              className="flex flex-col w-[95vw] max-w-[1150px] h-[86vh] rounded-[2px] border border-[#1E293B] bg-[#070A12] text-slate-100 shadow-2xl overflow-hidden"
            >
              <div className="flex items-center justify-between border-b border-[#1E293B] bg-[#0B101D] px-6 py-4">
                <h3 className="font-mono text-base font-bold text-[#1ECB85]">
                  {isEn
                    ? "Add Institutional PA Backtest Trade Record"
                    : "Kurumsal PA Backtest İşlem Kaydı Ekle"}
                </h3>
                <button
                  type="button"
                  onClick={() => setNewTradeModalOpen(false)}
                  className="inline-flex size-8 items-center justify-center rounded-lg border border-slate-700 bg-slate-900 text-slate-300 hover:text-white cursor-pointer"
                >
                  <X className="size-4" />
                </button>
              </div>
              <form
                onSubmit={handleCreateTrade}
                className="flex-1 overflow-y-auto p-6 space-y-4"
              >
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#1E293B] bg-[#0B101D] p-4">
                  <div className="text-xs text-slate-300">
                    {isEn
                      ? "Automatic Trend Alignment Preview (Market Trend + Trade Direction):"
                      : "Otomatik Trend Uyumu Önizlemesi (Market Trendi + İşlem Yönü):"}
                  </div>
                  <div>
                    {renderAlignmentBadge(
                      livePreviewAlignment,
                      tradeMarketTrend,
                      tradeDirection
                    )}
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  <div>
                    <label className="block font-mono text-xs text-slate-400 mb-1">
                      {isEn ? "Backtest Run" : "Backtest Oturumu"}
                    </label>
                    <select
                      value={tradeRunId}
                      onChange={(e) => setTradeRunId(e.target.value)}
                      required
                      className="w-full rounded-xl border border-[#1E293B] bg-[#0B101D] px-3 py-2.5 text-sm text-white"
                    >
                      {runs.map((r) => (
                        <option key={r.id} value={r.id}>
                          {r.name} ({r.symbol})
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block font-mono text-xs text-slate-400 mb-1">
                      {isEn
                        ? "Market Trend (HTF/Structure)"
                        : "Market Trendi (HTF/Yapı)"}
                    </label>
                    <select
                      value={tradeMarketTrend}
                      onChange={(e) =>
                        setTradeMarketTrend(
                          e.target.value as "BULLISH" | "BEARISH" | "RANGE"
                        )
                      }
                      className="w-full rounded-xl border border-[#1E293B] bg-[#0B101D] px-3 py-2.5 font-mono text-sm text-white"
                    >
                      <option value="BULLISH">BULLISH (Market Bull)</option>
                      <option value="BEARISH">BEARISH (Market Bear)</option>
                      <option value="RANGE">RANGE (Neutral / Yatay)</option>
                    </select>
                  </div>
                  <div>
                    <label className="block font-mono text-xs text-slate-400 mb-1">
                      {isEn ? "Trade Direction" : "İşlem Yönü"}
                    </label>
                    <select
                      value={tradeDirection}
                      onChange={(e) =>
                        setTradeDirection(e.target.value as "LONG" | "SHORT")
                      }
                      className="w-full rounded-xl border border-[#1E293B] bg-[#0B101D] px-3 py-2.5 font-mono text-sm text-white"
                    >
                      <option value="LONG">LONG</option>
                      <option value="SHORT">SHORT</option>
                    </select>
                  </div>
                </div>

                {/* Institutional PA Confirmation & Context Fields */}
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  <div>
                    <label className="block font-mono text-xs text-blue-300 mb-1">
                      {isEn
                        ? "Confirmation Type (confirmationType)"
                        : "Onay Tipi (confirmationType)"}
                    </label>
                    <select
                      value={tradeConfirmationType}
                      onChange={(e) => setTradeConfirmationType(e.target.value)}
                      className="w-full rounded-xl border border-blue-500/40 bg-[#0B101D] px-3 py-2.5 font-mono text-sm text-white"
                    >
                      <option value="BREAKER_MSB">BREAKER_MSB</option>
                      <option value="MITIGATION">MITIGATION</option>
                      <option value="FAILURE_SWING_TOP">FAILURE_SWING_TOP</option>
                      <option value="SFP_ONAY_MUMU">SFP_ONAY_MUMU</option>
                      <option value="RANGE_DEV_RECLAIM">RANGE_DEV_RECLAIM</option>
                      <option value="SR_FLIP_IC">SR_FLIP_IC</option>
                      <option value="NONE_BLIND">NONE_BLIND</option>
                    </select>
                  </div>
                  <div>
                    <label className="block font-mono text-xs text-blue-300 mb-1">
                      {isEn ? "Entry Mode (entryMode)" : "Giriş Modu (entryMode)"}
                    </label>
                    <select
                      value={tradeEntryMode}
                      onChange={(e) => setTradeEntryMode(e.target.value)}
                      className="w-full rounded-xl border border-blue-500/40 bg-[#0B101D] px-3 py-2.5 font-mono text-sm text-white"
                    >
                      <option value="SINGLE_LIMIT">SINGLE_LIMIT</option>
                      <option value="SCALED_3_TIER">SCALED_3_TIER (%25/%50/%25)</option>
                      <option value="PYRAMID_OTE">PYRAMID_OTE (%10/%20/%30/%40)</option>
                      <option value="MARKET_BREAKOUT">MARKET_BREAKOUT</option>
                    </select>
                  </div>
                  <div>
                    <label className="block font-mono text-xs text-emerald-300 mb-1">
                      {isEn ? "HTF POI Type (htfPoiType)" : "HTF POI Tipi (htfPoiType)"}
                    </label>
                    <select
                      value={tradeHtfPoiType}
                      onChange={(e) => setTradeHtfPoiType(e.target.value)}
                      className="w-full rounded-xl border border-emerald-500/40 bg-[#0B101D] px-3 py-2.5 font-mono text-sm text-white"
                    >
                      <option value="HTF_OB">HTF_OB</option>
                      <option value="HTF_IC">HTF_IC</option>
                      <option value="HTF_SR_FLIP">HTF_SR_FLIP</option>
                      <option value="HTF_FVG">HTF_FVG</option>
                      <option value="CME_GAP">CME_GAP</option>
                      <option value="INSTITUTIONAL_OPEN">INSTITUTIONAL_OPEN</option>
                      <option value="WEEKLY_SMA">WEEKLY_SMA</option>
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  <div>
                    <label className="block font-mono text-xs text-slate-400 mb-1">
                      {isEn ? "MSB Break Type" : "MSB Kırılım Tipi"}
                    </label>
                    <select
                      value={tradeMsbBreakType}
                      onChange={(e) => setTradeMsbBreakType(e.target.value)}
                      className="w-full rounded-xl border border-[#1E293B] bg-[#0B101D] px-3 py-2.5 font-mono text-sm text-white"
                    >
                      <option value="BODY_CLOSE">BODY_CLOSE (Gövde Kapanışı)</option>
                      <option value="WICK_SWEEP">WICK_SWEEP (Fitil Süpürmesi)</option>
                    </select>
                  </div>
                  <div>
                    <label className="block font-mono text-xs text-slate-400 mb-1">
                      {isEn ? "Retracement Mode" : "Geri Çekilme Modu"}
                    </label>
                    <select
                      value={tradeRetracementMode}
                      onChange={(e) => setTradeRetracementMode(e.target.value)}
                      className="w-full rounded-xl border border-[#1E293B] bg-[#0B101D] px-3 py-2.5 font-mono text-sm text-white"
                    >
                      <option value="MADDE_1_PARABOLIC">MADDE_1_PARABOLIC</option>
                      <option value="MADDE_2_SHALLOW_0382">MADDE_2_SHALLOW_0382</option>
                      <option value="MADDE_3_DEEP_OTE">MADDE_3_DEEP_OTE</option>
                      <option value="LIQUIDITY_SWEEP">LIQUIDITY_SWEEP</option>
                    </select>
                  </div>
                  <div>
                    <label className="block font-mono text-xs text-slate-400 mb-1">
                      {isEn ? "Range Quarter" : "Range Çeyreği"}
                    </label>
                    <select
                      value={tradeRangeQuarter}
                      onChange={(e) => setTradeRangeQuarter(e.target.value)}
                      className="w-full rounded-xl border border-[#1E293B] bg-[#0B101D] px-3 py-2.5 font-mono text-sm text-white"
                    >
                      <option value="EXTREME_DISCOUNT_0_25">
                        EXTREME_DISCOUNT_0_25
                      </option>
                      <option value="DISCOUNT_25_50">DISCOUNT_25_50</option>
                      <option value="PREMIUM_50_75">PREMIUM_50_75</option>
                      <option value="EXTREME_PREMIUM_75_100">
                        EXTREME_PREMIUM_75_100
                      </option>
                      <option value="DEVIATION_OUTSIDE">DEVIATION_OUTSIDE</option>
                    </select>
                  </div>
                </div>

                {/* Prices & Partial TPs */}
                <div className="grid grid-cols-2 md:grid-cols-7 gap-3">
                  <div>
                    <label className="block font-mono text-xs text-slate-400 mb-1">
                      Entry Price
                    </label>
                    <input
                      type="number"
                      step="any"
                      value={tradeEntryPrice}
                      onChange={(e) => setTradeEntryPrice(e.target.value)}
                      className="w-full rounded-xl border border-[#1E293B] bg-[#0B101D] px-3 py-2 font-mono text-sm text-white"
                    />
                  </div>
                  <div>
                    <label className="block font-mono text-xs text-slate-400 mb-1">
                      SL Price
                    </label>
                    <input
                      type="number"
                      step="any"
                      value={tradeSlPrice}
                      onChange={(e) => setTradeSlPrice(e.target.value)}
                      className="w-full rounded-xl border border-[#1E293B] bg-[#0B101D] px-3 py-2 font-mono text-sm text-white"
                    />
                  </div>
                  <div>
                    <label className="block font-mono text-xs text-slate-400 mb-1">
                      Main TP
                    </label>
                    <input
                      type="number"
                      step="any"
                      value={tradeTpPrice}
                      onChange={(e) => setTradeTpPrice(e.target.value)}
                      className="w-full rounded-xl border border-[#1E293B] bg-[#0B101D] px-3 py-2 font-mono text-sm text-white"
                    />
                  </div>
                  <div>
                    <label className="block font-mono text-xs text-emerald-300 mb-1">
                      TP1 Price
                    </label>
                    <input
                      type="number"
                      step="any"
                      value={tradeTp1Price}
                      onChange={(e) => setTradeTp1Price(e.target.value)}
                      className="w-full rounded-xl border border-[#1E293B] bg-[#0B101D] px-3 py-2 font-mono text-sm text-white"
                    />
                  </div>
                  <div>
                    <label className="block font-mono text-xs text-emerald-300 mb-1">
                      TP2 Price
                    </label>
                    <input
                      type="number"
                      step="any"
                      value={tradeTp2Price}
                      onChange={(e) => setTradeTp2Price(e.target.value)}
                      className="w-full rounded-xl border border-[#1E293B] bg-[#0B101D] px-3 py-2 font-mono text-sm text-white"
                    />
                  </div>
                  <div>
                    <label className="block font-mono text-xs text-emerald-300 mb-1">
                      TP3 Price
                    </label>
                    <input
                      type="number"
                      step="any"
                      value={tradeTp3Price}
                      onChange={(e) => setTradeTp3Price(e.target.value)}
                      className="w-full rounded-xl border border-[#1E293B] bg-[#0B101D] px-3 py-2 font-mono text-sm text-white"
                    />
                  </div>
                  <div>
                    <label className="block font-mono text-xs text-slate-400 mb-1">
                      Exit Price
                    </label>
                    <input
                      type="number"
                      step="any"
                      value={tradeExitPrice}
                      onChange={(e) => setTradeExitPrice(e.target.value)}
                      className="w-full rounded-xl border border-[#1E293B] bg-[#0B101D] px-3 py-2 font-mono text-sm text-white"
                    />
                  </div>
                </div>

                {/* R Metrics: Planned RR, Realized R, MAE R, MFE R */}
                <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                  <div>
                    <label className="block font-mono text-xs text-slate-400 mb-1">
                      Planned RR
                    </label>
                    <input
                      type="number"
                      step="any"
                      value={tradePlannedRR}
                      onChange={(e) => setTradePlannedRR(e.target.value)}
                      className="w-full rounded-xl border border-[#1E293B] bg-[#0B101D] px-3 py-2 font-mono text-sm text-white"
                    />
                  </div>
                  <div>
                    <label className="block font-mono text-xs text-emerald-300 mb-1">
                      Realized R
                    </label>
                    <input
                      type="number"
                      step="any"
                      value={tradeRealizedR}
                      onChange={(e) => setTradeRealizedR(e.target.value)}
                      required
                      className="w-full rounded-xl border border-emerald-500/40 bg-[#0B101D] px-3 py-2 font-mono text-sm font-bold text-emerald-300"
                    />
                  </div>
                  <div>
                    <label className="block font-mono text-xs text-rose-300 mb-1">
                      MAE R (Adverse Excursion)
                    </label>
                    <input
                      type="number"
                      step="any"
                      value={tradeMaeR}
                      onChange={(e) => setTradeMaeR(e.target.value)}
                      className="w-full rounded-xl border border-[#1E293B] bg-[#0B101D] px-3 py-2 font-mono text-sm text-white"
                    />
                  </div>
                  <div>
                    <label className="block font-mono text-xs text-emerald-300 mb-1">
                      MFE R (Favorable Excursion)
                    </label>
                    <input
                      type="number"
                      step="any"
                      value={tradeMfeR}
                      onChange={(e) => setTradeMfeR(e.target.value)}
                      className="w-full rounded-xl border border-[#1E293B] bg-[#0B101D] px-3 py-2 font-mono text-sm text-white"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
                  <div>
                    <label className="block font-mono text-xs text-slate-400 mb-1">
                      {isEn ? "Session" : "Seans"}
                    </label>
                    <select
                      value={tradeSession}
                      onChange={(e) => setTradeSession(e.target.value)}
                      className="w-full rounded-xl border border-[#1E293B] bg-[#0B101D] px-3 py-2.5 font-mono text-sm text-white"
                    >
                      <option value="ASIA">ASIA</option>
                      <option value="LONDON">LONDON</option>
                      <option value="NY_AM">NY_AM</option>
                      <option value="NY_PM">NY_PM</option>
                    </select>
                  </div>
                  <div>
                    <label className="block font-mono text-xs text-slate-400 mb-1">
                      {isEn ? "Setup Grade" : "Kurulum Kalitesi"}
                    </label>
                    <select
                      value={tradeSetupGrade}
                      onChange={(e) => setTradeSetupGrade(e.target.value)}
                      className="w-full rounded-xl border border-[#1E293B] bg-[#0B101D] px-3 py-2.5 font-mono text-sm text-white"
                    >
                      <option value="A+">A+</option>
                      <option value="A">A</option>
                      <option value="B">B</option>
                      <option value="C">C</option>
                    </select>
                  </div>
                  <div>
                    <label className="block font-mono text-xs text-slate-400 mb-1">
                      {isEn ? "Mistake Tag" : "Hata Etiketi"}
                    </label>
                    <select
                      value={tradeMistakeTag}
                      onChange={(e) => setTradeMistakeTag(e.target.value)}
                      className="w-full rounded-xl border border-[#1E293B] bg-[#0B101D] px-3 py-2.5 font-mono text-sm text-white"
                    >
                      <option value="NONE">NONE</option>
                      <option value="BLIND_LIMIT_NO_CONFIRM">
                        BLIND_LIMIT_NO_CONFIRM
                      </option>
                      <option value="EARLY_EXIT">EARLY_EXIT</option>
                      <option value="CHASING_IMPULSE">CHASING_IMPULSE</option>
                    </select>
                  </div>
                  <div>
                    <label className="block font-mono text-xs text-slate-400 mb-1">
                      {isEn ? "PA Trigger Rule" : "PA Tetikleyici Kural"}
                    </label>
                    <input
                      type="text"
                      value={tradeTriggerRule}
                      onChange={(e) => setTradeTriggerRule(e.target.value)}
                      className="w-full rounded-xl border border-[#1E293B] bg-[#0B101D] px-3.5 py-2.5 text-sm text-white"
                    />
                  </div>
                </div>

                <div>
                  <label className="block font-mono text-xs text-slate-400 mb-1">
                    {isEn ? "Trade Note" : "İşlem Notu"}
                  </label>
                  <textarea
                    rows={2}
                    value={tradeNote}
                    onChange={(e) => setTradeNote(e.target.value)}
                    className="w-full rounded-xl border border-[#1E293B] bg-[#0B101D] p-3 text-sm text-white"
                  />
                </div>

                <div className="flex justify-end gap-2 pt-2">
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => setNewTradeModalOpen(false)}
                    className="rounded-xl border-slate-700 bg-slate-900 text-slate-200 cursor-pointer"
                  >
                    {isEn ? "Cancel" : "İptal"}
                  </Button>
                  <Button
                    type="submit"
                    className="rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white cursor-pointer"
                  >
                    {isEn
                      ? "Save Trade & Recalculate Run"
                      : "İşlemi Kaydet & Oturumu Hesapla"}
                  </Button>
                </div>
              </form>
            </div>
          </div>,
          document.body
        )}

      {/* MODAL 3: NEW STRATEGY TEMPLATE */}
      {mounted &&
        newStrategyModalOpen &&
        createPortal(
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
            <div
              role="dialog"
              aria-modal="true"
              className="flex flex-col w-[95vw] max-w-[1100px] h-[84vh] rounded-[2px] border border-[#1E293B] bg-[#070A12] text-slate-100 shadow-2xl overflow-hidden"
            >
              <div className="flex items-center justify-between border-b border-[#1E293B] bg-[#0B101D] px-6 py-4">
                <h3 className="font-mono text-base font-bold text-[#1ECB85]">
                  {isEn
                    ? "Create Institutional Backtest Strategy Template"
                    : "Yeni Kurumsal Backtest Strateji Şablonu Oluştur"}
                </h3>
                <button
                  type="button"
                  onClick={() => setNewStrategyModalOpen(false)}
                  className="inline-flex size-8 items-center justify-center rounded-lg border border-slate-700 bg-slate-900 text-slate-300 hover:text-white cursor-pointer"
                >
                  <X className="size-4" />
                </button>
              </div>
              <form
                onSubmit={handleCreateStrategy}
                className="flex-1 overflow-y-auto p-6 space-y-4"
              >
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  <div>
                    <label className="block font-mono text-xs text-slate-400 mb-1">
                      {isEn ? "Strategy Name" : "Strateji Adı"}
                    </label>
                    <input
                      type="text"
                      value={stratName}
                      onChange={(e) => setStratName(e.target.value)}
                      required
                      className="w-full rounded-xl border border-[#1E293B] bg-[#0B101D] px-3.5 py-2.5 text-sm text-white"
                    />
                  </div>
                  <div>
                    <label className="block font-mono text-xs text-slate-400 mb-1">
                      {isEn ? "Strategy Code" : "Strateji Kodu"}
                    </label>
                    <input
                      type="text"
                      value={stratCode}
                      onChange={(e) => setStratCode(e.target.value)}
                      required
                      className="w-full rounded-xl border border-[#1E293B] bg-[#0B101D] px-3.5 py-2.5 font-mono text-sm text-emerald-300"
                    />
                  </div>
                  <div>
                    <label className="block font-mono text-xs text-slate-400 mb-1">
                      {isEn ? "Market Regime Filter" : "Piyasa Rejim Filtresi"}
                    </label>
                    <select
                      value={stratRegimeFilter}
                      onChange={(e) => setStratRegimeFilter(e.target.value)}
                      className="w-full rounded-xl border border-[#1E293B] bg-[#0B101D] px-3 py-2.5 font-mono text-sm text-white"
                    >
                      <option value="ALL">ALL</option>
                      <option value="TREND_ONLY">TREND_ONLY</option>
                      <option value="COUNTER_TREND_ONLY">
                        COUNTER_TREND_ONLY
                      </option>
                      <option value="RANGE_SIDEWAYS_ONLY">
                        RANGE_SIDEWAYS_ONLY
                      </option>
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-2 md:grid-cols-6 gap-3">
                  <div>
                    <label className="block font-mono text-xs text-slate-400 mb-1">
                      HTF
                    </label>
                    <select
                      value={stratHtf}
                      onChange={(e) => setStratHtf(e.target.value)}
                      className="w-full rounded-xl border border-[#1E293B] bg-[#0B101D] px-3 py-2.5 font-mono text-sm text-white"
                    >
                      <option value="1w">1w</option>
                      <option value="1d">1d</option>
                      <option value="4h">4h</option>
                    </select>
                  </div>
                  <div>
                    <label className="block font-mono text-xs text-slate-400 mb-1">
                      LTF
                    </label>
                    <select
                      value={stratLtf}
                      onChange={(e) => setStratLtf(e.target.value)}
                      className="w-full rounded-xl border border-[#1E293B] bg-[#0B101D] px-3 py-2.5 font-mono text-sm text-white"
                    >
                      <option value="1d">1d</option>
                      <option value="4h">4h</option>
                      <option value="1h">1h</option>
                      <option value="15m">15m</option>
                    </select>
                  </div>
                  <div>
                    <label className="block font-mono text-xs text-slate-400 mb-1">
                      mLTF
                    </label>
                    <select
                      value={stratMltf}
                      onChange={(e) => setStratMltf(e.target.value)}
                      className="w-full rounded-xl border border-[#1E293B] bg-[#0B101D] px-3 py-2.5 font-mono text-sm text-white"
                    >
                      <option value="4h">4h</option>
                      <option value="1h">1h</option>
                      <option value="15m">15m</option>
                    </select>
                  </div>
                  <div>
                    <label className="block font-mono text-xs text-slate-400 mb-1">
                      Confirmation
                    </label>
                    <select
                      value={stratConfirmationReq}
                      onChange={(e) => setStratConfirmationReq(e.target.value)}
                      className="w-full rounded-xl border border-[#1E293B] bg-[#0B101D] px-3 py-2.5 font-mono text-xs text-white"
                    >
                      <option value="MANDATORY_LTF_CONFIRMATION">
                        MANDATORY_LTF_CONFIRMATION
                      </option>
                      <option value="DIRECT_LIMIT_ALLOWED">
                        DIRECT_LIMIT_ALLOWED
                      </option>
                    </select>
                  </div>
                  <div>
                    <label className="block font-mono text-xs text-slate-400 mb-1">
                      Risk %
                    </label>
                    <select
                      value={stratRiskPct}
                      onChange={(e) => setStratRiskPct(e.target.value)}
                      className="w-full rounded-xl border border-[#1E293B] bg-[#0B101D] px-3 py-2.5 font-mono text-sm text-white"
                    >
                      <option value="0.5">0.5%</option>
                      <option value="1.0">1.0%</option>
                      <option value="2.0">2.0%</option>
                    </select>
                  </div>
                  <div>
                    <label className="block font-mono text-xs text-slate-400 mb-1">
                      CT Risk Mult.
                    </label>
                    <select
                      value={stratCtRiskMult}
                      onChange={(e) => setStratCtRiskMult(e.target.value)}
                      className="w-full rounded-xl border border-[#1E293B] bg-[#0B101D] px-3 py-2.5 font-mono text-sm text-white"
                    >
                      <option value="0.5">0.5x</option>
                      <option value="0.75">0.75x</option>
                      <option value="1.0">1.0x</option>
                    </select>
                  </div>
                </div>

                <div>
                  <label className="block font-mono text-xs text-slate-400 mb-1">
                    {isEn ? "Entry Rules" : "Giriş Kuralları"}
                  </label>
                  <textarea
                    rows={4}
                    value={stratEntryRules}
                    onChange={(e) => setStratEntryRules(e.target.value)}
                    className="w-full rounded-xl border border-[#1E293B] bg-[#0B101D] p-3.5 text-sm text-white"
                  />
                </div>

                <div>
                  <label className="block font-mono text-xs text-slate-400 mb-1">
                    {isEn ? "Exit & Risk Rules" : "Çıkış & Risk Kuralları"}
                  </label>
                  <textarea
                    rows={3}
                    value={stratExitRules}
                    onChange={(e) => setStratExitRules(e.target.value)}
                    className="w-full rounded-xl border border-[#1E293B] bg-[#0B101D] p-3.5 text-sm text-white"
                  />
                </div>

                <div className="flex justify-end gap-2 pt-2">
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => setNewStrategyModalOpen(false)}
                    className="rounded-xl border-slate-700 bg-slate-900 text-slate-200 cursor-pointer"
                  >
                    {isEn ? "Cancel" : "İptal"}
                  </Button>
                  <Button
                    type="submit"
                    className="rounded-xl bg-blue-600 hover:bg-blue-500 text-white cursor-pointer"
                  >
                    {isEn ? "Save Strategy" : "Stratejiyi Kaydet"}
                  </Button>
                </div>
              </form>
            </div>
          </div>,
          document.body
        )}

      {/* MODAL 4: INSPECT RUN DETAILS */}
      {mounted &&
        inspectedRun &&
        createPortal(
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
            <div
              role="dialog"
              aria-modal="true"
              className="flex flex-col w-[95vw] max-w-[1150px] h-[84vh] rounded-[2px] border border-[#1E293B] bg-[#070A12] text-slate-100 shadow-2xl overflow-hidden"
            >
              <div className="flex items-center justify-between border-b border-[#1E293B] bg-[#0B101D] px-6 py-4">
                <div>
                  <h3 className="font-mono text-base font-bold text-white">
                    {inspectedRun.name} —{" "}
                    <span className="text-emerald-300">{inspectedRun.symbol}</span>
                  </h3>
                  <div className="font-mono text-xs text-slate-400">
                    {inspectedRun.strategyCode} | TF: {inspectedRun.executionTf} |
                    HTF: {inspectedRun.htfBiasTf || "4h"}
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      handleDispatchOptimizer({
                        runId: inspectedRun.id,
                        strategyId: inspectedRun.strategyId || undefined,
                        label: inspectedRun.name,
                      })
                    }
                    disabled={dispatchingOptimizerId === inspectedRun.id}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-blue-500/40 bg-blue-500/15 px-3 py-1.5 text-xs font-semibold text-blue-200 hover:bg-blue-500/25 cursor-pointer disabled:opacity-50"
                  >
                    <span>
                      {isEn
                        ? "🧬 Optimize (TA Optimizer)"
                        : "🧬 Optimize Et (TA Optimizer)"}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setInspectedRun(null)}
                    className="inline-flex size-8 items-center justify-center rounded-lg border border-slate-700 bg-slate-900 text-slate-300 hover:text-white cursor-pointer"
                  >
                    <X className="size-4" />
                  </button>
                </div>
              </div>
              <div className="flex-1 overflow-y-auto p-6 space-y-5">
                <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
                  <div className="rounded-xl border border-[#1E293B] bg-[#0B101D] p-3.5">
                    <div className="text-xs text-slate-400">
                      Total Net R / Recovery Factor
                    </div>
                    <div className="font-mono text-lg font-bold text-emerald-400">
                      {inspectedRun.totalNetR >= 0 ? "+" : ""}
                      {inspectedRun.totalNetR}R (RF:{" "}
                      {inspectedRun.recoveryFactor ?? 0})
                    </div>
                  </div>
                  <div className="rounded-xl border border-[#1E293B] bg-[#0B101D] p-3.5">
                    <div className="text-xs text-slate-400">
                      Win Rate / Avg Planned RR
                    </div>
                    <div className="font-mono text-lg font-bold text-emerald-300">
                      {inspectedRun.winRatePct}% /{" "}
                      {inspectedRun.avgPlannedRR ?? 0}R
                    </div>
                  </div>
                  <div className="rounded-xl border border-emerald-500/30 bg-emerald-950/20 p-3.5">
                    <div className="text-xs text-emerald-300">
                      🟢 {isEn ? "With-Trend Breakdown" : "Trend Yönü Kırılımı"}
                    </div>
                    <div className="font-mono text-sm font-bold text-white mt-1">
                      {inspectedRun.withTrendTrades}T | WR{" "}
                      {inspectedRun.withTrendWinRatePct}% |{" "}
                      {inspectedRun.withTrendNetR >= 0 ? "+" : ""}
                      {inspectedRun.withTrendNetR}R
                    </div>
                  </div>
                  <div className="rounded-xl border border-rose-500/30 bg-rose-950/20 p-3.5">
                    <div className="text-xs text-rose-300">
                      🔴{" "}
                      {isEn ? "Counter-Trend Breakdown" : "Trend Tersi Kırılımı"}
                    </div>
                    <div className="font-mono text-sm font-bold text-white mt-1">
                      {inspectedRun.counterTrendTrades}T | WR{" "}
                      {inspectedRun.counterTrendWinRatePct}% |{" "}
                      {inspectedRun.counterTrendNetR >= 0 ? "+" : ""}
                      {inspectedRun.counterTrendNetR}R
                    </div>
                  </div>
                  <div className="rounded-xl border border-amber-500/30 bg-amber-950/20 p-3.5">
                    <div className="text-xs text-amber-300">
                      🟡{" "}
                      {isEn ? "Range / Neutral Breakdown" : "Yatay / Range Kırılımı"}
                    </div>
                    <div className="font-mono text-sm font-bold text-white mt-1">
                      {inspectedRun.rangeNeutralTrades ?? 0}T | WR{" "}
                      {inspectedRun.rangeNeutralWinRatePct ?? 0}% |{" "}
                      {(inspectedRun.rangeNeutralNetR ?? 0) >= 0 ? "+" : ""}
                      {inspectedRun.rangeNeutralNetR ?? 0}R
                    </div>
                  </div>
                </div>

                {/* Confirmation Win Rates Breakdown */}
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                  <div className="rounded-xl border border-blue-500/30 bg-blue-950/15 p-3.5">
                    <div className="text-xs text-blue-300">
                      Breaker MSB Confirmation Win Rate
                    </div>
                    <div className="font-mono text-base font-bold text-white mt-1">
                      {inspectedRun.breakerWinRatePct ?? 0}%
                    </div>
                  </div>
                  <div className="rounded-xl border border-blue-500/30 bg-blue-950/15 p-3.5">
                    <div className="text-xs text-blue-300">
                      Mitigation / Failure Swing Win Rate
                    </div>
                    <div className="font-mono text-base font-bold text-white mt-1">
                      {inspectedRun.mitigationWinRatePct ?? 0}%
                    </div>
                  </div>
                  <div className="rounded-xl border border-blue-500/30 bg-blue-950/15 p-3.5">
                    <div className="text-xs text-blue-300">
                      SFP + Confirmation Bar Win Rate
                    </div>
                    <div className="font-mono text-base font-bold text-white mt-1">
                      {inspectedRun.sfpWinRatePct ?? 0}%
                    </div>
                  </div>
                </div>

                {inspectedRun.notes && (
                  <div className="rounded-xl border border-[#1E293B] bg-[#0B101D] p-4 text-xs text-slate-300">
                    {inspectedRun.notes}
                  </div>
                )}
              </div>
            </div>
          </div>,
          document.body
        )}
    </div>
  );
}
