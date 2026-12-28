"use client";

import * as React from "react";
import { createPortal } from "react-dom";
import { useLanguage } from "@/lib/i18n";
import { Button } from "@/components/ui/button";
import {
  Activity,
  Plus,
  Trash2,
  Pencil,
  TrendingUp,
  TrendingDown,
  Minus,
  RefreshCw,
  X,
  Radio,
  Clock,
  CheckCircle2,
  Zap,
  Power,
  Database,
} from "lucide-react";

type StatusFilter = "ALL" | "PENDING" | "ACTIVE" | "CLOSED";
type TrendAlignmentFilter =
  | "ALL"
  | "WITH_TREND"
  | "COUNTER_TREND"
  | "RANGE_NEUTRAL";

interface LivetestEngineConfig {
  enabled: boolean;
  symbols: string[];
  intervalMinutes: number;
  lastSyncAt: string | null;
  lastProcessedCandleTime: Record<string, string>;
  lastTaBotDispatchAt: string | null;
  lastCatchUpStats: {
    syncedCandles: number;
    activatedTrades: number;
    closedTrades: number;
  } | null;
}

interface BacktestStrategyOption {
  id: string;
  name: string;
  strategyCode: string;
  htfTimeframe: string;
  ltfTimeframe: string;
  mltfTimeframe?: string | null;
}

interface LivetestTradeItem {
  id: string;
  tradeIndex: number;
  symbol: string;
  category: string;
  strategyId?: string | null;
  strategyCode: string;
  strategyName: string;
  status: string;
  outcome: string;
  direction: string;
  marketTrend: string;
  htfTrend?: string | null;
  trendAlignment: string;
  htfTimeframe: string;
  executionTf: string;
  mltfTimeframe?: string | null;
  signalTime: string;
  entryTime?: string | null;
  exitTime?: string | null;
  barsHeld: number;
  session: string;
  dayOfWeek: string;
  htfState?: string | null;
  htfPoiType?: string | null;
  rangeQuarter?: string | null;
  retracementMode?: string | null;
  msbBreakType?: string | null;
  confirmationType: string;
  entryMode: string;
  triggerRule: string;
  paSetupTags?: string[];
  entryPrice: number;
  slPrice: number;
  tpPrice: number;
  tp1Price?: number | null;
  tp2Price?: number | null;
  tp3Price?: number | null;
  exitPrice?: number | null;
  stopDistancePct?: number | null;
  exitReason: string;
  riskPerTradePct: number;
  plannedRR: number;
  realizedR: number;
  maeR?: number | null;
  mfeR?: number | null;
  pnlUsd: number;
  pnlPct: number;
  setupGrade: string;
  mistakeTag: string;
  note?: string | null;
  createdAt: string;
  updatedAt: string;
}

interface AlignmentBucketSummary {
  trades: number;
  closedTrades: number;
  wins: number;
  winRatePct: number;
  netR: number;
}

interface LivetestSummary {
  totalSetups: number;
  pendingCount: number;
  activeCount: number;
  closedCount: number;
  canceledCount: number;
  winCount: number;
  lossCount: number;
  beCount: number;
  winRatePct: number;
  totalNetR: number;
  profitFactor: number;
  expectancyR: number;
  avgPlannedRR: number;
  withTrend: AlignmentBucketSummary;
  counterTrend: AlignmentBucketSummary;
  rangeNeutral: AlignmentBucketSummary;
}

function computeLiveAlignment(
  marketTrend: string,
  direction: string
): "WITH_TREND" | "COUNTER_TREND" | "RANGE_NEUTRAL" {
  const m = (marketTrend || "BULLISH").toUpperCase();
  const d = (direction || "LONG").toUpperCase();
  if (m === "RANGE") return "RANGE_NEUTRAL";
  if (
    (m === "BULLISH" && d === "LONG") ||
    (m === "BEARISH" && d === "SHORT")
  ) {
    return "WITH_TREND";
  }
  return "COUNTER_TREND";
}

function formatDateTimeShort(val?: string | null): string {
  if (!val) return "—";
  const d = new Date(val);
  if (Number.isNaN(d.getTime())) return String(val).slice(0, 16);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(
    d.getHours()
  )}:${pad(d.getMinutes())}`;
}

function toDatetimeLocalValue(val?: string | null): string {
  if (!val) return "";
  const d = new Date(val);
  if (Number.isNaN(d.getTime())) return "";
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(
    d.getDate()
  )}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function computeNext15mCountdown(): string {
  const now = Date.now();
  const min15Ms = 15 * 60 * 1000;
  const nextBoundary = (Math.floor(now / min15Ms) + 1) * min15Ms;
  const diffSec = Math.max(0, Math.floor((nextBoundary - now) / 1000));
  const mm = String(Math.floor(diffSec / 60)).padStart(2, "0");
  const ss = String(diffSec % 60).padStart(2, "0");
  return `${mm}:${ss}`;
}

export function LivetestManagementTab() {
  const { isEn } = useLanguage();
  const [mounted, setMounted] = React.useState(false);
  const [initialLoading, setInitialLoading] = React.useState(true);
  const [refreshing, setRefreshing] = React.useState(false);
  const hasLoadedOnceRef = React.useRef(false);

  const [engineConfig, setEngineConfig] =
    React.useState<LivetestEngineConfig | null>(null);
  const [togglingEngine, setTogglingEngine] = React.useState(false);
  const [scanningNow, setScanningNow] = React.useState(false);
  const [nextCloseCountdown, setNextCloseCountdown] =
    React.useState<string>("15:00");
  const [scanBanner, setScanBanner] = React.useState<{
    syncedCandles: number;
    activatedTrades: number;
    closedTrades: number;
    error?: string;
  } | null>(null);
  const [scanRunning, setScanRunning] = React.useState(false);

  const [summary, setSummary] = React.useState<LivetestSummary | null>(null);
  const [trades, setTrades] = React.useState<LivetestTradeItem[]>([]);
  const [livePrices, setLivePrices] = React.useState<Record<string, number>>(
    {}
  );
  const [strategies, setStrategies] = React.useState<BacktestStrategyOption[]>(
    []
  );
  const [symbols, setSymbols] = React.useState<string[]>([
    "BTCUSDT",
    "EURUSD",
    "XAUUSD",
  ]);

  // Filters
  const [statusFilter, setStatusFilter] = React.useState<StatusFilter>("ALL");
  const [alignmentFilter, setAlignmentFilter] =
    React.useState<TrendAlignmentFilter>("ALL");
  const [symbolFilter, setSymbolFilter] = React.useState<string>("ALL");
  const [strategyFilter, setStrategyFilter] = React.useState<string>("ALL");

  // Modal State (Add / Edit Setup — Zero Image Upload)
  const [modalOpen, setModalOpen] = React.useState(false);
  const [editingId, setEditingId] = React.useState<string | null>(null);
  const [saving, setSaving] = React.useState(false);

  // Form Fields
  const [formSymbol, setFormSymbol] = React.useState("BTCUSDT");
  const [formCategory, setFormCategory] = React.useState("CRYPTO");
  const [formStrategyId, setFormStrategyId] = React.useState("");
  const [formStatus, setFormStatus] = React.useState("PENDING");
  const [formOutcome, setFormOutcome] = React.useState("OPEN");
  const [formDirection, setFormDirection] = React.useState("LONG");
  const [formMarketTrend, setFormMarketTrend] = React.useState("BULLISH");
  const [formHtfTimeframe, setFormHtfTimeframe] = React.useState("4h");
  const [formExecutionTf, setFormExecutionTf] = React.useState("1h");
  const [formMltfTimeframe, setFormMltfTimeframe] = React.useState("15m");
  const [formSignalTime, setFormSignalTime] = React.useState("");
  const [formEntryTime, setFormEntryTime] = React.useState("");
  const [formExitTime, setFormExitTime] = React.useState("");
  const [formSession, setFormSession] = React.useState("NY_AM");
  const [formDayOfWeek, setFormDayOfWeek] = React.useState("MON");
  const [formConfirmationType, setFormConfirmationType] =
    React.useState("BREAKER_MSB");
  const [formEntryMode, setFormEntryMode] = React.useState("SINGLE_LIMIT");
  const [formHtfPoiType, setFormHtfPoiType] =
    React.useState("UNTESTED_4H_OB");
  const [formMsbBreakType, setFormMsbBreakType] =
    React.useState("BODY_CLOSE");
  const [formRetracementMode, setFormRetracementMode] =
    React.useState("DEEP_OTE_0618_0705");
  const [formRangeQuarter, setFormRangeQuarter] =
    React.useState("DISCOUNT_0_25");
  const [formEntryPrice, setFormEntryPrice] = React.useState("92000");
  const [formSlPrice, setFormSlPrice] = React.useState("90500");
  const [formTpPrice, setFormTpPrice] = React.useState("96500");
  const [formTp1Price, setFormTp1Price] = React.useState("94000");
  const [formTp2Price, setFormTp2Price] = React.useState("96500");
  const [formTp3Price, setFormTp3Price] = React.useState("");
  const [formExitPrice, setFormExitPrice] = React.useState("");
  const [formExitReason, setFormExitReason] = React.useState("OPEN");
  const [formRiskPerTradePct, setFormRiskPerTradePct] = React.useState("1.0");
  const [formPlannedRR, setFormPlannedRR] = React.useState("3.0");
  const [formRealizedR, setFormRealizedR] = React.useState("0");
  const [formMaeR, setFormMaeR] = React.useState("-0.35");
  const [formMfeR, setFormMfeR] = React.useState("3.1");
  const [formSetupGrade, setFormSetupGrade] = React.useState("A+");
  const [formMistakeTag, setFormMistakeTag] = React.useState("NONE");
  const [formTriggerRule, setFormTriggerRule] = React.useState(
    "4H Untested OB + 15m Liquidity Sweep + Breaker MSB + Log OTE 0.705"
  );
  const [formNote, setFormNote] = React.useState("");

  React.useEffect(() => {
    setMounted(true);
    setNextCloseCountdown(computeNext15mCountdown());
    const timer = setInterval(() => {
      setNextCloseCountdown(computeNext15mCountdown());
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  const fetchData = React.useCallback(async (forceSync = false) => {
    try {
      if (!hasLoadedOnceRef.current) {
        setInitialLoading(true);
      } else {
        setRefreshing(true);
      }
      const url = forceSync ? "/api/livetests?sync=1" : "/api/livetests";
      let json: any = null;
      for (let attempt = 0; attempt < 4; attempt++) {
        try {
          const res = await fetch(url, {
            cache: "no-store",
            signal: AbortSignal.timeout(8000),
          });
          if (res.ok) {
            json = await res.json();
            if (json?.success) break;
          }
        } catch {
          // Retry on cold-start transient error
        }
        if (attempt < 3) {
          await new Promise((r) => setTimeout(r, 350 * (attempt + 1)));
        }
      }
      if (json?.success) {
        hasLoadedOnceRef.current = true;
        setScanRunning(json.scanJob?.status === "running");
        if (json.scanJob?.status === "failed") {
          setScanBanner({
            syncedCandles: 0,
            activatedTrades: 0,
            closedTrades: 0,
            error: (isEn ? json.scanJob.errorEn : json.scanJob.error) || "failed",
          });
        }
        if (json.engineConfig) {
          setEngineConfig(json.engineConfig);
        }
        setSummary(json.summary);
        setTrades(json.trades || []);
        if (json.livePrices) {
          setLivePrices(json.livePrices);
        }
        const stratList: BacktestStrategyOption[] = json.strategies || [];
        setStrategies(stratList);
        if (Array.isArray(json.symbols) && json.symbols.length > 0) {
          setSymbols(json.symbols);
        }
        if (stratList.length > 0) {
          setFormStrategyId((prev) => prev || stratList[0].id);
        }
      }
    } catch (err) {
      console.error("Failed to fetch livetest journal data:", err);
    } finally {
      setInitialLoading(false);
      setRefreshing(false);
    }
  }, [isEn]);

  React.useEffect(() => {
    void fetchData(false);
  }, [fetchData]);

  // Listen to background auto-scan completions from page.tsx and poll server-side scheduler updates
  React.useEffect(() => {
    const onAutoScanCompleted = () => {
      void fetchData(false);
    };
    window.addEventListener(
      "vsftrade-livetest-scan-completed",
      onAutoScanCompleted
    );
    return () =>
      window.removeEventListener(
        "vsftrade-livetest-scan-completed",
        onAutoScanCompleted
      );
  }, [fetchData]);

  React.useEffect(() => {
    if (!engineConfig?.enabled) return;
    const pollTimer = setInterval(() => {
      void fetchData(false);
    }, 20000);
    return () => clearInterval(pollTimer);
  }, [engineConfig?.enabled, fetchData]);

  // Süren tarama süreci bitene veya başarısız olana kadar durumu yenile
  React.useEffect(() => {
    if (!scanRunning) return;
    const timer = setInterval(() => void fetchData(false), 10000);
    return () => clearInterval(timer);
  }, [scanRunning, fetchData]);

  const handleToggleEngine = async () => {
    const nextEnabled = !engineConfig?.enabled;
    try {
      setTogglingEngine(true);
      const res = await fetch("/api/livetests", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "toggle_engine",
          enabled: nextEnabled,
          triggerScanOnEnable: true,
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (res.ok && json?.success) {
        if (json.engineConfig) {
          setEngineConfig(json.engineConfig);
          window.dispatchEvent(
            new CustomEvent("vsftrade-livetest-engine-changed", {
              detail: json.engineConfig,
            })
          );
        }
        if (json.summary) setSummary(json.summary);
        if (Array.isArray(json.trades)) setTrades(json.trades);
        if (json.livePrices) setLivePrices(json.livePrices);
        setScanRunning(Boolean(json.wokenUp));
        if (json.catchUpStats && json.targetAgentId) {
          setScanBanner({
            syncedCandles: json.catchUpStats.syncedCandles ?? 0,
            activatedTrades: json.catchUpStats.activatedTrades ?? 0,
            closedTrades: json.catchUpStats.closedTrades ?? 0,
          });
        }
      }
    } finally {
      setTogglingEngine(false);
    }
  };

  const handleSyncAndScanNow = async () => {
    try {
      setScanningNow(true);
      const res = await fetch("/api/livetests", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "sync_and_scan",
          reason: "MANUAL_USER_SCAN",
          dispatchToTaBot: true,
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (res.ok && json?.success) {
        if (json.engineConfig) setEngineConfig(json.engineConfig);
        if (json.summary) setSummary(json.summary);
        if (Array.isArray(json.trades)) setTrades(json.trades);
        if (json.livePrices) setLivePrices(json.livePrices);
        setScanRunning(Boolean(json.wokenUp));
        setScanBanner({
          syncedCandles: json.catchUpStats?.syncedCandles ?? 0,
          activatedTrades: json.catchUpStats?.activatedTrades ?? 0,
          closedTrades: json.catchUpStats?.closedTrades ?? 0,
        });
      } else {
        setScanBanner({
          syncedCandles: 0,
          activatedTrades: 0,
          closedTrades: 0,
          error: json?.error || `HTTP ${res.status}`,
        });
      }
    } finally {
      setScanningNow(false);
    }
  };

  const filteredTrades = React.useMemo(() => {
    return trades.filter((t) => {
      if (statusFilter !== "ALL" && t.status !== statusFilter) return false;
      if (alignmentFilter !== "ALL" && t.trendAlignment !== alignmentFilter) {
        return false;
      }
      if (symbolFilter !== "ALL" && t.symbol !== symbolFilter) return false;
      if (
        strategyFilter !== "ALL" &&
        t.strategyCode !== strategyFilter &&
        t.strategyId !== strategyFilter
      ) {
        return false;
      }
      return true;
    });
  }, [trades, statusFilter, alignmentFilter, symbolFilter, strategyFilter]);

  const openCreateModal = () => {
    setEditingId(null);
    setFormSymbol("BTCUSDT");
    setFormCategory("CRYPTO");
    const firstStrat = strategies[0];
    setFormStrategyId(firstStrat?.id || "");
    setFormStatus("PENDING");
    setFormOutcome("OPEN");
    setFormDirection("LONG");
    setFormMarketTrend("BULLISH");
    setFormHtfTimeframe(firstStrat?.htfTimeframe || "4h");
    setFormExecutionTf(firstStrat?.ltfTimeframe || "1h");
    setFormMltfTimeframe(firstStrat?.mltfTimeframe || "15m");
    const nowLocal = toDatetimeLocalValue(new Date().toISOString());
    setFormSignalTime(nowLocal);
    setFormEntryTime("");
    setFormExitTime("");
    setFormSession("NY_AM");
    setFormDayOfWeek("MON");
    setFormConfirmationType("BREAKER_MSB");
    setFormEntryMode("SINGLE_LIMIT");
    setFormHtfPoiType("UNTESTED_4H_OB");
    setFormMsbBreakType("BODY_CLOSE");
    setFormRetracementMode("DEEP_OTE_0618_0705");
    setFormRangeQuarter("DISCOUNT_0_25");
    setFormEntryPrice("92000");
    setFormSlPrice("90500");
    setFormTpPrice("96500");
    setFormTp1Price("94000");
    setFormTp2Price("96500");
    setFormTp3Price("");
    setFormExitPrice("");
    setFormExitReason("OPEN");
    setFormRiskPerTradePct("1.0");
    setFormPlannedRR("3.0");
    setFormRealizedR("0");
    setFormMaeR("");
    setFormMfeR("");
    setFormSetupGrade("A+");
    setFormMistakeTag("NONE");
    setFormTriggerRule(
      "4H Untested OB + 15m Liquidity Sweep + Breaker MSB + Log OTE 0.705"
    );
    setFormNote("");
    setModalOpen(true);
  };

  const openEditModal = (t: LivetestTradeItem) => {
    setEditingId(t.id);
    setFormSymbol(t.symbol);
    setFormCategory(t.category || "CRYPTO");
    setFormStrategyId(t.strategyId || "");
    setFormStatus(t.status || "PENDING");
    setFormOutcome(t.outcome || "OPEN");
    setFormDirection(t.direction || "LONG");
    setFormMarketTrend(t.marketTrend || "BULLISH");
    setFormHtfTimeframe(t.htfTimeframe || "4h");
    setFormExecutionTf(t.executionTf || "1h");
    setFormMltfTimeframe(t.mltfTimeframe || "15m");
    setFormSignalTime(toDatetimeLocalValue(t.signalTime));
    setFormEntryTime(toDatetimeLocalValue(t.entryTime));
    setFormExitTime(toDatetimeLocalValue(t.exitTime));
    setFormSession(t.session || "NY_AM");
    setFormDayOfWeek(t.dayOfWeek || "MON");
    setFormConfirmationType(t.confirmationType || "BREAKER_MSB");
    setFormEntryMode(t.entryMode || "SINGLE_LIMIT");
    setFormHtfPoiType(t.htfPoiType || "UNTESTED_4H_OB");
    setFormMsbBreakType(t.msbBreakType || "BODY_CLOSE");
    setFormRetracementMode(t.retracementMode || "DEEP_OTE_0618_0705");
    setFormRangeQuarter(t.rangeQuarter || "DISCOUNT_0_25");
    setFormEntryPrice(String(t.entryPrice ?? ""));
    setFormSlPrice(String(t.slPrice ?? ""));
    setFormTpPrice(String(t.tpPrice ?? ""));
    setFormTp1Price(t.tp1Price != null ? String(t.tp1Price) : "");
    setFormTp2Price(t.tp2Price != null ? String(t.tp2Price) : "");
    setFormTp3Price(t.tp3Price != null ? String(t.tp3Price) : "");
    setFormExitPrice(t.exitPrice != null ? String(t.exitPrice) : "");
    setFormExitReason(t.exitReason || "OPEN");
    setFormRiskPerTradePct(String(t.riskPerTradePct ?? 1.0));
    setFormPlannedRR(String(t.plannedRR ?? 2.5));
    setFormRealizedR(String(t.realizedR ?? 0));
    setFormMaeR(t.maeR != null ? String(t.maeR) : "");
    setFormMfeR(t.mfeR != null ? String(t.mfeR) : "");
    setFormSetupGrade(t.setupGrade || "A+");
    setFormMistakeTag(t.mistakeTag || "NONE");
    setFormTriggerRule(t.triggerRule || "");
    setFormNote(t.note || "");
    setModalOpen(true);
  };

  const handleStrategySelect = (id: string) => {
    setFormStrategyId(id);
    const found = strategies.find((s) => s.id === id);
    if (found) {
      setFormHtfTimeframe(found.htfTimeframe);
      setFormExecutionTf(found.ltfTimeframe);
      setFormMltfTimeframe(found.mltfTimeframe || "15m");
    }
  };

  const handleSaveSetup = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      setSaving(true);
      const selectedStrat = strategies.find((s) => s.id === formStrategyId);
      const payload = {
        ...(editingId ? { id: editingId } : {}),
        symbol: formSymbol,
        category: formCategory,
        strategyId: formStrategyId || null,
        strategyCode: selectedStrat?.strategyCode || "PA_HTF_BREAKER_CONFIRM",
        strategyName:
          selectedStrat?.name || "HTF POI + mLTF Breaker (MSB) Reversal",
        status: formStatus,
        outcome: formOutcome,
        direction: formDirection,
        marketTrend: formMarketTrend,
        htfTimeframe: formHtfTimeframe,
        executionTf: formExecutionTf,
        mltfTimeframe: formMltfTimeframe,
        signalTime: formSignalTime
          ? new Date(formSignalTime).toISOString()
          : new Date().toISOString(),
        entryTime: formEntryTime
          ? new Date(formEntryTime).toISOString()
          : null,
        exitTime: formExitTime ? new Date(formExitTime).toISOString() : null,
        session: formSession,
        dayOfWeek: formDayOfWeek,
        confirmationType: formConfirmationType,
        entryMode: formEntryMode,
        htfPoiType: formHtfPoiType,
        msbBreakType: formMsbBreakType,
        retracementMode: formRetracementMode,
        rangeQuarter: formRangeQuarter,
        entryPrice: Number(formEntryPrice),
        slPrice: Number(formSlPrice),
        tpPrice: Number(formTpPrice),
        tp1Price: formTp1Price ? Number(formTp1Price) : null,
        tp2Price: formTp2Price ? Number(formTp2Price) : null,
        tp3Price: formTp3Price ? Number(formTp3Price) : null,
        exitPrice: formExitPrice ? Number(formExitPrice) : null,
        exitReason: formExitReason,
        riskPerTradePct: Number(formRiskPerTradePct),
        plannedRR: Number(formPlannedRR),
        realizedR: Number(formRealizedR),
        maeR: formMaeR !== "" ? Number(formMaeR) : null,
        mfeR: formMfeR !== "" ? Number(formMfeR) : null,
        setupGrade: formSetupGrade,
        mistakeTag: formMistakeTag,
        triggerRule: formTriggerRule,
        note: formNote || null,
      };

      const res = await fetch("/api/livetests", {
        method: editingId ? "PUT" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      if (res.ok) {
        setModalOpen(false);
        await fetchData();
      }
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteSetup = async (id: string) => {
    const res = await fetch(`/api/livetests?id=${encodeURIComponent(id)}`, {
      method: "DELETE",
    });
    if (res.ok) {
      await fetchData();
    }
  };

  const renderStatusBadge = (status: string) => {
    const s = (status || "PENDING").toUpperCase();
    if (s === "ACTIVE") {
      return (
        <span className="inline-flex items-center gap-1 rounded-full border border-emerald-500/50 bg-emerald-500/15 px-2.5 py-0.5 font-mono text-[11px] font-bold text-emerald-300">
          <Radio className="size-3 animate-pulse text-emerald-400" />
          <span>{isEn ? "ACTIVE" : "AKTİF"}</span>
        </span>
      );
    }
    if (s === "CLOSED") {
      return (
        <span className="inline-flex items-center gap-1 rounded-full border border-emerald-500/40 bg-emerald-500/15 px-2.5 py-0.5 font-mono text-[11px] font-bold text-emerald-300">
          <CheckCircle2 className="size-3 text-emerald-400" />
          <span>{isEn ? "CLOSED" : "KAPANDI"}</span>
        </span>
      );
    }
    if (s === "CANCELED") {
      return (
        <span className="inline-flex items-center gap-1 rounded-full border border-slate-700 bg-slate-800/80 px-2.5 py-0.5 font-mono text-[11px] font-bold text-slate-400">
          <span>{isEn ? "CANCELED" : "İPTAL"}</span>
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1 rounded-full border border-amber-500/40 bg-amber-500/15 px-2.5 py-0.5 font-mono text-[11px] font-bold text-amber-300">
        <Clock className="size-3 text-amber-400" />
        <span>{isEn ? "PENDING" : "BEKLEYEN"}</span>
      </span>
    );
  };

  const renderAlignmentBadge = (alignment: string) => {
    if (alignment === "WITH_TREND") {
      return (
        <span className="inline-flex items-center gap-1 rounded-full border border-emerald-500/40 bg-emerald-500/15 px-2.5 py-0.5 font-mono text-[11px] font-bold text-emerald-300">
          <TrendingUp className="size-3" />
          {isEn ? "WITH TREND" : "TREND YÖNÜ"}
        </span>
      );
    }
    if (alignment === "COUNTER_TREND") {
      return (
        <span className="inline-flex items-center gap-1 rounded-full border border-rose-500/40 bg-rose-500/15 px-2.5 py-0.5 font-mono text-[11px] font-bold text-rose-300">
          <TrendingDown className="size-3" />
          {isEn ? "COUNTER-TREND" : "TREND TERSİ"}
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1 rounded-full border border-amber-500/40 bg-amber-500/15 px-2.5 py-0.5 font-mono text-[11px] font-bold text-amber-300">
        <Minus className="size-3" />
        {isEn ? "RANGE / NEUTRAL" : "YATAY / NÖTR"}
      </span>
    );
  };

  const liveFormAlignment = computeLiveAlignment(
    formMarketTrend,
    formDirection
  );
  const isEngineOn = Boolean(engineConfig?.enabled);

  return (
    <div className="space-y-6">
      {/* Top Header & Actions */}
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-[#1E293B] bg-[#070A12]/95 p-5 shadow-xl">
        <div>
          <div className="flex items-center gap-2.5">
            <Radio className="size-5 text-emerald-400" />
            <h2 className="font-mono text-lg sm:text-xl font-extrabold tracking-wide text-white">
              {isEn
                ? "LIVETEST MANAGEMENT // TA BOT TRADING JOURNAL"
                : "LİVETEST YÖNETİMİ // TA BOT İŞLEM GÜNLÜĞÜ"}
            </h2>
            <span className="rounded-full border border-emerald-500/40 bg-emerald-500/10 px-2.5 py-0.5 font-mono text-[11px] font-bold text-emerald-300">
              {isEn
                ? "PURE STRUCTURED PA DATA • NO IMAGES"
                : "SAF YAPISAL PA VERİSİ • GÖRSELSİZ"}
            </span>
          </div>
          <p className="mt-1 text-xs sm:text-sm text-slate-400">
            {isEn
              ? "Dedicated Livetest Trading Journal for TA Bot setups using the exact same institutional Price Action columns as BacktestTrade (HTF/LTF/mLTF, Trend Alignment, Confirmation, Entry/Exit Timestamps, TP1–TP3, MAE/MFE & Realized R)."
              : "TA Bot'un backtestte kullandığı kurumsal Price Action sütunlarının (HTF/LTF/mLTF, Trend Uyumu, Confirmation, Giriş/Çıkış Tarihleri, TP1–TP3, MAE/MFE ve Realized R) birebir aynısıyla yapılandırılmış güncel/canlı işlem günlüğü."}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={() => void fetchData(true)}
            disabled={initialLoading || refreshing}
            className="h-9 rounded-xl border-[#1E293B] bg-[#0B101D] text-xs text-slate-200 hover:border-emerald-500/50 cursor-pointer"
          >
            <RefreshCw
              className={`size-3.5 mr-1.5 ${
                initialLoading || refreshing ? "animate-spin" : ""
              }`}
            />
            {isEn ? "Refresh" : "Yenile"}
          </Button>

          <Button
            size="sm"
            onClick={openCreateModal}
            className="h-9 rounded-xl border border-slate-700 bg-slate-900 hover:bg-slate-800 text-xs font-semibold text-slate-200 cursor-pointer"
          >
            <Plus className="size-3.5 mr-1.5" />
            {isEn ? "New Livetest Setup" : "Yeni Livetest Setup Ekle"}
          </Button>
        </div>
      </div>

      {/* LIVETEST AUTO-PILOT & DB SYNC CONTROL BAR */}
      <div
        className={`rounded-2xl border p-4 shadow-xl transition-all ${
          isEngineOn
            ? "border-emerald-500/50 bg-gradient-to-r from-[#071914] via-[#08131d] to-[#071914]"
            : "border-[#1E293B] bg-[#080C15]"
        }`}
      >
        <div className="flex flex-wrap items-center justify-between gap-4">
          {/* Left: ON/OFF Toggle & Status */}
          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={handleToggleEngine}
              disabled={togglingEngine}
              className={`inline-flex items-center gap-2.5 rounded-xl px-4 py-2.5 font-mono text-xs sm:text-sm font-extrabold transition-all cursor-pointer border ${
                isEngineOn
                  ? "border-emerald-400/70 bg-emerald-500/20 text-emerald-300 shadow-[0_0_22px_rgba(16,185,129,0.28)]"
                  : "border-slate-700 bg-slate-900/90 text-slate-300 hover:border-slate-500 hover:text-white"
              }`}
            >
              <Power
                className={`size-4 ${
                  isEngineOn
                    ? "text-emerald-400 animate-pulse"
                    : "text-slate-400"
                }`}
              />
              <span>
                {isEngineOn
                  ? isEn
                    ? "LIVE ENGINE: ON (15m Auto-Scan)"
                    : "LIVETEST ENGINE: AÇIK (15dk Oto-Tarama)"
                  : isEn
                  ? "LIVE ENGINE: OFF"
                  : "LIVETEST ENGINE: KAPALI"}
              </span>
            </button>

            <div className="flex flex-wrap items-center gap-2 font-mono text-xs">
              <span className="inline-flex items-center gap-1.5 rounded-lg border border-[#1E293B] bg-[#04060B]/90 px-2.5 py-1.5 text-emerald-300">
                <Clock className="size-3.5 text-emerald-400" />
                <span>
                  {isEn ? "Next 15m Close:" : "Sonraki 15dk Kapanış:"}{" "}
                  <strong className="text-white">{nextCloseCountdown}</strong>
                </span>
              </span>

              <span className="inline-flex items-center gap-1.5 rounded-lg border border-[#1E293B] bg-[#04060B]/90 px-2.5 py-1.5 text-slate-300">
                <Database className="size-3.5 text-emerald-400" />
                <span>
                  {isEn ? "Shared DB:" : "Ortak DB:"}{" "}
                  {(
                    engineConfig?.symbols || ["BTCUSDT", "EURUSD", "XAUUSD"]
                  ).join(" • ")}
                </span>
              </span>

              {engineConfig?.lastSyncAt && (
                <span className="rounded-lg border border-slate-800 bg-[#04060B]/80 px-2.5 py-1.5 text-[11px] text-slate-400">
                  {isEn ? "Last Sync:" : "Son Senkron:"}{" "}
                  <span className="text-slate-200">
                    {formatDateTimeShort(engineConfig.lastSyncAt)}
                  </span>
                </span>
              )}
            </div>
          </div>

          {/* Right: Manual Sync & Scan with TA Bot Button */}
          <div className="flex items-center gap-2">
            <Button
              size="sm"
              onClick={handleSyncAndScanNow}
              disabled={scanningNow}
              className="h-10 rounded-xl bg-emerald-600 hover:bg-emerald-500 px-4 text-xs font-bold text-white shadow-[0_0_18px_rgba(16,185,129,0.28)] cursor-pointer"
            >
              <Zap
                className={`size-4 mr-1.5 ${
                  scanningNow ? "animate-spin" : ""
                }`}
              />
              {scanningNow
                ? isEn
                  ? "Syncing 15m DB & Waking TA Bot..."
                  : "15dk DB Senkronize Ediliyor & TA Bot Uyandırılıyor..."
                : isEn
                ? "⚡ Sync DB & Scan with TA Bot"
                : "⚡ Şimdi Senkronize Et & TA Bot ile Tara"}
            </Button>
          </div>
        </div>

        {/* Catch-Up & TA Bot Dispatch Status Banner */}
        {scanBanner && (
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-emerald-500/40 bg-emerald-500/10 px-3.5 py-2 text-xs text-emerald-200">
            <div className="flex items-center gap-2">
              <CheckCircle2 className="size-4 shrink-0 text-emerald-400" />
              <span>
                {scanBanner.error
                  ? scanBanner.error
                  : isEn
                  ? `Shared MarketCandle DB synced (+${scanBanner.syncedCandles} new 15m bars) • Chronological Replay: ${scanBanner.activatedTrades} activated, ${scanBanner.closedTrades} closed • [WEB APP] LIVETEST_SCAN dispatched to TA Bot`
                  : `Ortak MarketCandle DB güncellendi (+${scanBanner.syncedCandles} yeni 15dk mum) • Kronolojik Catch-Up: ${scanBanner.activatedTrades} aktifleşti, ${scanBanner.closedTrades} kapandı • [WEB APP] LIVETEST_SCAN görevi TA Bot'a iletildi`}
              </span>
            </div>
            <button
              type="button"
              onClick={() => setScanBanner(null)}
              className="text-emerald-300 hover:text-white cursor-pointer"
            >
              <X className="size-3.5" />
            </button>
          </div>
        )}
      </div>

      {/* Top KPI Cards & 3-Column Trend Alignment Breakdown */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {/* KPI 1: Total / Active / Pending / Closed */}
        <div className="rounded-2xl border border-[#1E293B] bg-[#080C16]/95 p-4 shadow-lg">
          <div className="flex items-center justify-between mb-2">
            <span className="font-mono text-xs font-bold uppercase tracking-wider text-slate-300">
              {isEn
                ? "LIVETEST SETUPS & LIFECYCLE"
                : "LİVETEST SETUPLARI & DURUM DAĞILIMI"}
            </span>
            <Activity className="size-4 text-emerald-400" />
          </div>
          <div className="grid grid-cols-4 gap-2 pt-1 font-mono">
            <div>
              <div className="text-[11px] text-slate-400">
                {isEn ? "Total" : "Toplam"}
              </div>
              <div className="text-lg font-extrabold text-white">
                {summary?.totalSetups ?? 0}
              </div>
            </div>
            <div>
              <div className="text-[11px] text-amber-300">
                {isEn ? "Pending" : "Bekleyen"}
              </div>
              <div className="text-lg font-extrabold text-amber-300">
                {summary?.pendingCount ?? 0}
              </div>
            </div>
            <div>
              <div className="text-[11px] text-emerald-300">
                {isEn ? "Active" : "Aktif"}
              </div>
              <div className="text-lg font-extrabold text-emerald-300">
                {summary?.activeCount ?? 0}
              </div>
            </div>
            <div>
              <div className="text-[11px] text-emerald-300">
                {isEn ? "Closed" : "Kapanan"}
              </div>
              <div className="text-lg font-extrabold text-emerald-300">
                {summary?.closedCount ?? 0}
              </div>
            </div>
          </div>
        </div>

        {/* KPI 2: Win Rate & Total Net R */}
        <div className="rounded-2xl border border-emerald-500/35 bg-gradient-to-br from-[#081915] to-[#070B12] p-4 shadow-lg">
          <div className="flex items-center justify-between mb-2">
            <span className="font-mono text-xs font-bold uppercase tracking-wider text-emerald-300">
              {isEn
                ? "CLOSED PERFORMANCE (WIN RATE & NET R)"
                : "KAPANAN İŞLEM PERFORMANSI (WR & NET R)"}
            </span>
            <TrendingUp className="size-4 text-emerald-400" />
          </div>
          <div className="grid grid-cols-3 gap-2 pt-1 font-mono">
            <div>
              <div className="text-[11px] text-slate-400">W / L / BE</div>
              <div className="text-sm font-extrabold text-white">
                {summary?.winCount ?? 0}W / {summary?.lossCount ?? 0}L /{" "}
                {summary?.beCount ?? 0}BE
              </div>
            </div>
            <div>
              <div className="text-[11px] text-slate-400">Win Rate</div>
              <div className="text-lg font-extrabold text-emerald-400">
                {summary?.winRatePct ?? 0}%
              </div>
            </div>
            <div>
              <div className="text-[11px] text-slate-400">Net R</div>
              <div
                className={`text-lg font-extrabold ${
                  (summary?.totalNetR ?? 0) >= 0
                    ? "text-emerald-400"
                    : "text-rose-400"
                }`}
              >
                {(summary?.totalNetR ?? 0) >= 0 ? "+" : ""}
                {summary?.totalNetR ?? 0}R
              </div>
            </div>
          </div>
        </div>

        {/* KPI 3: Profit Factor, Expectancy & Avg Planned RR */}
        <div className="rounded-2xl border border-emerald-500/35 bg-gradient-to-br from-[#081520] to-[#070B12] p-4 shadow-lg">
          <div className="flex items-center justify-between mb-2">
            <span className="font-mono text-xs font-bold uppercase tracking-wider text-emerald-300">
              {isEn
                ? "EXPECTANCY & RISK METRICS"
                : "BEKLENTİ (E[R]) & RİSK METRİKLERİ"}
            </span>
          </div>
          <div className="grid grid-cols-3 gap-2 pt-1 font-mono">
            <div>
              <div className="text-[11px] text-slate-400">Profit Factor</div>
              <div className="text-lg font-extrabold text-white">
                {summary?.profitFactor ?? 0}
              </div>
            </div>
            <div>
              <div className="text-[11px] text-slate-400">Expectancy</div>
              <div
                className={`text-lg font-extrabold ${
                  (summary?.expectancyR ?? 0) >= 0
                    ? "text-emerald-300"
                    : "text-rose-400"
                }`}
              >
                {(summary?.expectancyR ?? 0) >= 0 ? "+" : ""}
                {summary?.expectancyR ?? 0}R
              </div>
            </div>
            <div>
              <div className="text-[11px] text-slate-400">Avg Plan RR</div>
              <div className="text-lg font-extrabold text-amber-300">
                {summary?.avgPlannedRR ?? 0}R
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* 3-Card Trend Alignment Summary Row */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="rounded-2xl border border-emerald-500/30 bg-[#071211]/90 p-3.5 font-mono text-xs flex items-center justify-between">
          <div>
            <div className="font-bold text-emerald-300">
              {isEn
                ? "🟢 WITH-TREND SETUPS"
                : "🟢 TREND YÖNÜ (WITH-TREND)"}
            </div>
            <div className="text-[11px] text-slate-400 mt-0.5">
              {summary?.withTrend.trades ?? 0}{" "}
              {isEn ? "setups" : "setup"} ({summary?.withTrend.closedTrades ?? 0}{" "}
              {isEn ? "closed" : "kapandı"})
            </div>
          </div>
          <div className="text-right">
            <div className="font-bold text-white">
              WR: {summary?.withTrend.winRatePct ?? 0}%
            </div>
            <div
              className={`font-extrabold ${
                (summary?.withTrend.netR ?? 0) >= 0
                  ? "text-emerald-400"
                  : "text-rose-400"
              }`}
            >
              {(summary?.withTrend.netR ?? 0) >= 0 ? "+" : ""}
              {summary?.withTrend.netR ?? 0}R
            </div>
          </div>
        </div>

        <div className="rounded-2xl border border-rose-500/30 bg-[#140910]/90 p-3.5 font-mono text-xs flex items-center justify-between">
          <div>
            <div className="font-bold text-rose-300">
              {isEn
                ? "🔴 COUNTER-TREND SETUPS"
                : "🔴 TREND TERSİ (COUNTER-TREND)"}
            </div>
            <div className="text-[11px] text-slate-400 mt-0.5">
              {summary?.counterTrend.trades ?? 0}{" "}
              {isEn ? "setups" : "setup"} (
              {summary?.counterTrend.closedTrades ?? 0}{" "}
              {isEn ? "closed" : "kapandı"})
            </div>
          </div>
          <div className="text-right">
            <div className="font-bold text-white">
              WR: {summary?.counterTrend.winRatePct ?? 0}%
            </div>
            <div
              className={`font-extrabold ${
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

        <div className="rounded-2xl border border-amber-500/30 bg-[#141108]/90 p-3.5 font-mono text-xs flex items-center justify-between">
          <div>
            <div className="font-bold text-amber-300">
              {isEn
                ? "🟡 RANGE / NEUTRAL SETUPS"
                : "🟡 YATAY / RANGE SETUPLARI"}
            </div>
            <div className="text-[11px] text-slate-400 mt-0.5">
              {summary?.rangeNeutral.trades ?? 0}{" "}
              {isEn ? "setups" : "setup"} (
              {summary?.rangeNeutral.closedTrades ?? 0}{" "}
              {isEn ? "closed" : "kapandı"})
            </div>
          </div>
          <div className="text-right">
            <div className="font-bold text-white">
              WR: {summary?.rangeNeutral.winRatePct ?? 0}%
            </div>
            <div
              className={`font-extrabold ${
                (summary?.rangeNeutral.netR ?? 0) >= 0
                  ? "text-amber-300"
                  : "text-rose-400"
              }`}
            >
              {(summary?.rangeNeutral.netR ?? 0) >= 0 ? "+" : ""}
              {summary?.rangeNeutral.netR ?? 0}R
            </div>
          </div>
        </div>
      </div>

      {/* Filters Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#1E293B] bg-[#0B101D] p-3">
        {/* Status Filter Pills */}
        <div className="flex flex-wrap items-center gap-1.5">
          {(
            [
              { key: "ALL", labelEn: "All Setups", labelTr: "Tümü" },
              { key: "PENDING", labelEn: "⏳ Pending", labelTr: "⏳ Bekleyen" },
              { key: "ACTIVE", labelEn: "🟢 Active", labelTr: "🟢 Aktif" },
              { key: "CLOSED", labelEn: "☑️ Closed", labelTr: "☑️ Kapanan" },
            ] as const
          ).map((item) => (
            <button
              key={item.key}
              type="button"
              onClick={() => setStatusFilter(item.key)}
              className={`rounded-lg px-3 py-1.5 font-mono text-xs font-semibold transition-all cursor-pointer border ${
                statusFilter === item.key
                  ? "border-emerald-500/50 bg-emerald-500/15 text-emerald-300"
                  : "border-transparent bg-[#04060B] text-slate-400 hover:text-white"
              }`}
            >
              {isEn ? item.labelEn : item.labelTr}
            </button>
          ))}
        </div>

        {/* Symbol, Strategy & Alignment Filters */}
        <div className="flex flex-wrap items-center gap-2">
          <select
            value={symbolFilter}
            onChange={(e) => setSymbolFilter(e.target.value)}
            className="rounded-lg border border-[#1E293B] bg-[#04060B] px-3 py-1.5 font-mono text-xs text-slate-200"
          >
            <option value="ALL">
              {isEn ? "All Symbols" : "Tüm Pariteler"}
            </option>
            {symbols.map((sym) => (
              <option key={sym} value={sym}>
                {sym}
              </option>
            ))}
          </select>

          <select
            value={strategyFilter}
            onChange={(e) => setStrategyFilter(e.target.value)}
            className="rounded-lg border border-[#1E293B] bg-[#04060B] px-3 py-1.5 font-mono text-xs text-slate-200 max-w-[230px]"
          >
            <option value="ALL">
              {isEn ? "All PA Strategies" : "Tüm PA Stratejileri"}
            </option>
            {strategies.map((s) => (
              <option key={s.id} value={s.strategyCode}>
                [{s.strategyCode}] {s.name}
              </option>
            ))}
          </select>

          <select
            value={alignmentFilter}
            onChange={(e) =>
              setAlignmentFilter(e.target.value as TrendAlignmentFilter)
            }
            className="rounded-lg border border-[#1E293B] bg-[#04060B] px-3 py-1.5 font-mono text-xs text-slate-200"
          >
            <option value="ALL">
              {isEn ? "All Trend Alignments" : "Tüm Trend Uyumları"}
            </option>
            <option value="WITH_TREND">
              {isEn ? "🟢 With-Trend" : "🟢 Trend Yönü"}
            </option>
            <option value="COUNTER_TREND">
              {isEn ? "🔴 Counter-Trend" : "🔴 Trend Tersi"}
            </option>
            <option value="RANGE_NEUTRAL">
              {isEn ? "🟡 Range / Neutral" : "🟡 Yatay / Range"}
            </option>
          </select>
        </div>
      </div>

      {/* Main TA Bot Trading Journal Table (Zero Image Attachments) */}
      <div className="rounded-2xl border border-[#1E293B] bg-[#070A12]/95 overflow-hidden shadow-xl">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-[#1E293B] bg-[#0B101D] font-mono text-[11px] uppercase text-slate-400">
                <th className="py-3 px-3">#</th>
                <th className="py-3 px-3">
                  {isEn ? "Symbol / Cat" : "Parite / Kat"}
                </th>
                <th className="py-3 px-3">
                  {isEn ? "Strategy & TFs" : "Strateji & TF"}
                </th>
                <th className="py-3 px-3">{isEn ? "Status" : "Durum"}</th>
                <th className="py-3 px-3">
                  {isEn
                    ? "Entry & Exit Time (Session)"
                    : "Giriş & Çıkış Tarihi (Seans)"}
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
                <th className="py-3 px-3">
                  {isEn
                    ? "Entry / SL / TP (TP1-TP3) / Exit"
                    : "Giriş / SL / TP (TP1-TP3) / Çıkış"}
                </th>
                <th className="py-3 px-3">
                  {isEn ? "Outcome / R (MAE/MFE)" : "Sonuç / R (MAE/MFE)"}
                </th>
                <th className="py-3 px-3">
                  {isEn ? "Trigger / Grade" : "Kurulum / Kalite"}
                </th>
                <th className="py-3 px-3 text-right">
                  {isEn ? "Actions" : "İşlemler"}
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#1E293B]/60">
              {filteredTrades.length === 0 ? (
                <tr>
                  <td colSpan={13} className="py-12 text-center text-slate-400">
                    {isEn
                      ? "No livetest trade setups recorded yet. Turn ON Live Engine or click 'Sync DB & Scan with TA Bot' to start scanning."
                      : "Henüz kayıtlı livetest işlemi bulunmuyor. Otomatik tarama için Live Engine'i AÇIK konuma getirin veya 'Şimdi Senkronize Et & TA Bot ile Tara' butonunu kullanın."}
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
                    <td className="py-3 px-3 font-mono">
                      <div className="font-bold text-emerald-300">
                        {t.symbol}
                      </div>
                      <div className="text-[10px] text-slate-400">
                        {t.category}
                      </div>
                      {livePrices[t.symbol] != null && (
                        <div className="text-[10px] font-semibold text-emerald-300 mt-0.5">
                          {isEn ? "Live:" : "Güncel:"} {livePrices[t.symbol]}
                        </div>
                      )}
                    </td>
                    <td className="py-3 px-3">
                      <div className="font-mono text-[11px] font-bold text-emerald-300">
                        {t.strategyCode}
                      </div>
                      <div className="text-[11px] text-slate-300 max-w-[175px] truncate">
                        {t.strategyName}
                      </div>
                      <div className="font-mono text-[10px] text-slate-400">
                        HTF {t.htfTimeframe} / LTF {t.executionTf} / mLTF{" "}
                        {t.mltfTimeframe || "15m"}
                      </div>
                    </td>
                    <td className="py-3 px-3">{renderStatusBadge(t.status)}</td>
                    <td className="py-3 px-3 font-mono text-[11px] text-slate-300">
                      <div>
                        <span className="text-slate-500">
                          {isEn ? "In:" : "Giriş:"}
                        </span>{" "}
                        {formatDateTimeShort(t.entryTime || t.signalTime)}
                      </div>
                      <div>
                        <span className="text-slate-500">
                          {isEn ? "Out:" : "Çıkış:"}
                        </span>{" "}
                        {formatDateTimeShort(t.exitTime)}
                      </div>
                      <div className="text-[10px] text-slate-400">
                        {t.session} • {t.dayOfWeek}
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
                        {t.confirmationType || "BREAKER_MSB"}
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
                      {t.exitPrice != null && (
                        <div className="text-[10px] text-amber-300">
                          Exit:{t.exitPrice} ({t.exitReason})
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
                            t.realizedR > 0
                              ? "text-emerald-400"
                              : t.realizedR < 0
                              ? "text-rose-400"
                              : "text-slate-300"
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
                        Grade: {t.setupGrade} | Risk: {t.riskPerTradePct}% |
                        Mistake: {t.mistakeTag || "NONE"}
                      </div>
                    </td>
                    <td className="py-3 px-3 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => openEditModal(t)}
                          className="inline-flex items-center justify-center rounded-lg border border-emerald-500/35 bg-emerald-500/10 p-1.5 text-emerald-300 hover:bg-emerald-500/20 cursor-pointer"
                          title={isEn ? "Edit Setup" : "Kaydı Düzenle"}
                        >
                          <Pencil className="size-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteSetup(t.id)}
                          className="inline-flex items-center justify-center rounded-lg border border-rose-500/30 bg-rose-500/10 p-1.5 text-rose-300 hover:bg-rose-500/20 cursor-pointer"
                          title={isEn ? "Delete Setup" : "Kaydı Sil"}
                        >
                          <Trash2 className="size-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Add / Edit Livetest Setup Modal (Zero Image Attachments) */}
      {mounted &&
        modalOpen &&
        createPortal(
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
            <div
              role="dialog"
              aria-modal="true"
              className="flex flex-col w-[95vw] max-w-[1150px] h-[86vh] rounded-[2px] border border-[#1E293B] bg-[#070A12] text-slate-100 shadow-2xl overflow-hidden"
            >
              <div className="flex items-center justify-between border-b border-[#1E293B] bg-[#0B101D] px-6 py-4">
                <div>
                  <h3 className="font-mono text-base font-bold text-emerald-300">
                    {editingId
                      ? isEn
                        ? "Update Livetest Setup (TA Bot Trading Journal)"
                        : "Livetest İşlem Kaydını Güncelle (TA Bot Günlüğü)"
                      : isEn
                      ? "Log New Livetest Setup (TA Bot Trading Journal — No Images)"
                      : "Yeni Livetest Setup Kaydı Ekle (TA Bot Günlüğü — Görselsiz)"}
                  </h3>
                  <p className="text-xs text-slate-400 mt-0.5">
                    {isEn
                      ? "Structured Price Action record matching BacktestTrade columns."
                      : "BacktestTrade sütunlarıyla birebir uyumlu yapılandırılmış Price Action işlem kaydı."}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="inline-flex size-8 items-center justify-center rounded-lg border border-slate-700 bg-slate-900 text-slate-300 hover:text-white cursor-pointer"
                >
                  <X className="size-4" />
                </button>
              </div>

              <form
                onSubmit={handleSaveSetup}
                className="flex-1 overflow-y-auto p-6 space-y-4"
              >
                {/* Live Alignment Preview Bar */}
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#1E293B] bg-[#0B101D] p-3.5">
                  <div className="text-xs text-slate-300">
                    {isEn
                      ? "Automatic Trend Alignment (Market Trend + Trade Direction):"
                      : "Otomatik Trend Uyumu (Piyasa Trendi + İşlem Yönü):"}
                  </div>
                  {renderAlignmentBadge(liveFormAlignment)}
                </div>

                <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
                  {/* Symbol */}
                  <div>
                    <label className="block font-mono text-xs text-slate-400 mb-1">
                      {isEn ? "Symbol / Pair" : "Parite / Sembol"}
                    </label>
                    <select
                      value={formSymbol}
                      onChange={(e) => setFormSymbol(e.target.value)}
                      className="w-full rounded-xl border border-[#1E293B] bg-[#0B101D] px-3 py-2 font-mono text-xs text-white"
                    >
                      {symbols.map((sym) => (
                        <option key={sym} value={sym}>
                          {sym}
                        </option>
                      ))}
                    </select>
                  </div>

                  {/* Status */}
                  <div>
                    <label className="block font-mono text-xs text-emerald-300 mb-1">
                      {isEn ? "Lifecycle Status" : "İşlem Durumu"}
                    </label>
                    <select
                      value={formStatus}
                      onChange={(e) => setFormStatus(e.target.value)}
                      className="w-full rounded-xl border border-emerald-500/40 bg-[#0B101D] px-3 py-2 font-mono text-xs text-white"
                    >
                      <option value="PENDING">PENDING (Bekleyen Setup)</option>
                      <option value="ACTIVE">ACTIVE (Açık İşlem)</option>
                      <option value="CLOSED">CLOSED (Kapandı)</option>
                      <option value="CANCELED">CANCELED (İptal)</option>
                    </select>
                  </div>

                  {/* Market Trend */}
                  <div>
                    <label className="block font-mono text-xs text-slate-400 mb-1">
                      {isEn ? "Market Trend" : "Piyasa Trendi"}
                    </label>
                    <select
                      value={formMarketTrend}
                      onChange={(e) => setFormMarketTrend(e.target.value)}
                      className="w-full rounded-xl border border-[#1E293B] bg-[#0B101D] px-3 py-2 font-mono text-xs text-white"
                    >
                      <option value="BULLISH">BULLISH (Yükseliş Trendi)</option>
                      <option value="BEARISH">BEARISH (Düşüş Trendi)</option>
                      <option value="RANGE">RANGE (Yatay Piyasa)</option>
                    </select>
                  </div>

                  {/* Direction */}
                  <div>
                    <label className="block font-mono text-xs text-slate-400 mb-1">
                      {isEn ? "Trade Direction" : "İşlem Yönü"}
                    </label>
                    <select
                      value={formDirection}
                      onChange={(e) => setFormDirection(e.target.value)}
                      className="w-full rounded-xl border border-[#1E293B] bg-[#0B101D] px-3 py-2 font-mono text-xs text-white"
                    >
                      <option value="LONG">LONG</option>
                      <option value="SHORT">SHORT</option>
                    </select>
                  </div>

                  {/* Strategy */}
                  <div className="md:col-span-2">
                    <label className="block font-mono text-xs text-emerald-300 mb-1">
                      {isEn ? "Institutional PA Strategy" : "Kurumsal PA Stratejisi"}
                    </label>
                    <select
                      value={formStrategyId}
                      onChange={(e) => handleStrategySelect(e.target.value)}
                      className="w-full rounded-xl border border-emerald-500/40 bg-[#0B101D] px-3 py-2 font-mono text-xs text-white"
                    >
                      {strategies.map((s) => (
                        <option key={s.id} value={s.id}>
                          [{s.strategyCode}] {s.name}
                        </option>
                      ))}
                    </select>
                  </div>

                  {/* Timeframes */}
                  <div>
                    <label className="block font-mono text-xs text-slate-400 mb-1">
                      HTF / LTF / mLTF
                    </label>
                    <div className="grid grid-cols-3 gap-1.5">
                      <select
                        value={formHtfTimeframe}
                        onChange={(e) => setFormHtfTimeframe(e.target.value)}
                        className="rounded-lg border border-[#1E293B] bg-[#0B101D] px-2 py-2 font-mono text-xs text-white"
                      >
                        <option value="1w">1w</option>
                        <option value="1d">1d</option>
                        <option value="4h">4h</option>
                      </select>
                      <select
                        value={formExecutionTf}
                        onChange={(e) => setFormExecutionTf(e.target.value)}
                        className="rounded-lg border border-[#1E293B] bg-[#0B101D] px-2 py-2 font-mono text-xs text-white"
                      >
                        <option value="4h">4h</option>
                        <option value="1h">1h</option>
                        <option value="15m">15m</option>
                      </select>
                      <select
                        value={formMltfTimeframe}
                        onChange={(e) => setFormMltfTimeframe(e.target.value)}
                        className="rounded-lg border border-[#1E293B] bg-[#0B101D] px-2 py-2 font-mono text-xs text-white"
                      >
                        <option value="1h">1h</option>
                        <option value="15m">15m</option>
                      </select>
                    </div>
                  </div>

                  {/* Session & Day */}
                  <div>
                    <label className="block font-mono text-xs text-slate-400 mb-1">
                      {isEn ? "Session & Day" : "Seans & Gün"}
                    </label>
                    <div className="grid grid-cols-2 gap-1.5">
                      <select
                        value={formSession}
                        onChange={(e) => setFormSession(e.target.value)}
                        className="rounded-lg border border-[#1E293B] bg-[#0B101D] px-2 py-2 font-mono text-xs text-white"
                      >
                        <option value="NY_AM">NY_AM</option>
                        <option value="NY_PM">NY_PM</option>
                        <option value="LONDON">LONDON</option>
                        <option value="ASIA">ASIA</option>
                      </select>
                      <select
                        value={formDayOfWeek}
                        onChange={(e) => setFormDayOfWeek(e.target.value)}
                        className="rounded-lg border border-[#1E293B] bg-[#0B101D] px-2 py-2 font-mono text-xs text-white"
                      >
                        <option value="MON">MON</option>
                        <option value="TUE">TUE</option>
                        <option value="WED">WED</option>
                        <option value="THU">THU</option>
                        <option value="FRI">FRI</option>
                        <option value="SAT">SAT</option>
                        <option value="SUN">SUN</option>
                      </select>
                    </div>
                  </div>

                  {/* Timestamps: Signal, Entry, Exit */}
                  <div>
                    <label className="block font-mono text-xs text-slate-400 mb-1">
                      {isEn ? "Setup Signal Time" : "Setup Oluşturma Tarihi"}
                    </label>
                    <input
                      type="datetime-local"
                      value={formSignalTime}
                      onChange={(e) => setFormSignalTime(e.target.value)}
                      className="w-full rounded-xl border border-[#1E293B] bg-[#0B101D] px-3 py-2 font-mono text-xs text-white"
                    />
                  </div>

                  <div>
                    <label className="block font-mono text-xs text-emerald-300 mb-1">
                      {isEn ? "Entry Time (Optional)" : "İşleme Giriş Tarihi"}
                    </label>
                    <input
                      type="datetime-local"
                      value={formEntryTime}
                      onChange={(e) => setFormEntryTime(e.target.value)}
                      className="w-full rounded-xl border border-[#1E293B] bg-[#0B101D] px-3 py-2 font-mono text-xs text-white"
                    />
                  </div>

                  <div>
                    <label className="block font-mono text-xs text-emerald-300 mb-1">
                      {isEn ? "Exit Time (Optional)" : "İşlemden Çıkış Tarihi"}
                    </label>
                    <input
                      type="datetime-local"
                      value={formExitTime}
                      onChange={(e) => setFormExitTime(e.target.value)}
                      className="w-full rounded-xl border border-[#1E293B] bg-[#0B101D] px-3 py-2 font-mono text-xs text-white"
                    />
                  </div>

                  <div>
                    <label className="block font-mono text-xs text-blue-300 mb-1">
                      {isEn ? "Confirmation Type" : "Onay (Confirmation) Tipi"}
                    </label>
                    <select
                      value={formConfirmationType}
                      onChange={(e) => setFormConfirmationType(e.target.value)}
                      className="w-full rounded-xl border border-blue-500/40 bg-[#0B101D] px-3 py-2 font-mono text-xs text-white"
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
                    <label className="block font-mono text-xs text-slate-400 mb-1">
                      {isEn ? "Entry Mode" : "Giriş Modu"}
                    </label>
                    <select
                      value={formEntryMode}
                      onChange={(e) => setFormEntryMode(e.target.value)}
                      className="w-full rounded-xl border border-[#1E293B] bg-[#0B101D] px-3 py-2 font-mono text-xs text-white"
                    >
                      <option value="SINGLE_LIMIT">SINGLE_LIMIT</option>
                      <option value="SCALED_3_TIER">
                        SCALED_3_TIER (25/50/25%)
                      </option>
                      <option value="PYRAMID_OTE">
                        PYRAMID_OTE (10/20/30/40%)
                      </option>
                      <option value="MARKET_BREAKOUT">MARKET_BREAKOUT</option>
                    </select>
                  </div>

                  <div>
                    <label className="block font-mono text-xs text-slate-400 mb-1">
                      HTF POI Tipi
                    </label>
                    <select
                      value={formHtfPoiType}
                      onChange={(e) => setFormHtfPoiType(e.target.value)}
                      className="w-full rounded-xl border border-[#1E293B] bg-[#0B101D] px-3 py-2 font-mono text-xs text-white"
                    >
                      <option value="UNTESTED_4H_OB">UNTESTED_4H_OB</option>
                      <option value="SR_FLIP_BOX">SR_FLIP_BOX</option>
                      <option value="PWH_PWL">PWH_PWL</option>
                      <option value="MONDAY_RANGE_DEV">MONDAY_RANGE_DEV</option>
                      <option value="WEEKLY_SMA_200">WEEKLY_SMA_200</option>
                    </select>
                  </div>

                  <div>
                    <label className="block font-mono text-xs text-slate-400 mb-1">
                      MSB Break & Retracement
                    </label>
                    <div className="grid grid-cols-2 gap-1.5">
                      <select
                        value={formMsbBreakType}
                        onChange={(e) => setFormMsbBreakType(e.target.value)}
                        className="rounded-lg border border-[#1E293B] bg-[#0B101D] px-2 py-2 font-mono text-xs text-white"
                      >
                        <option value="BODY_CLOSE">BODY_CLOSE</option>
                        <option value="WICK_SWEEP">WICK_SWEEP</option>
                      </select>
                      <select
                        value={formRetracementMode}
                        onChange={(e) => setFormRetracementMode(e.target.value)}
                        className="rounded-lg border border-[#1E293B] bg-[#0B101D] px-2 py-2 font-mono text-xs text-white"
                      >
                        <option value="DEEP_OTE_0618_0705">OTE 0.618-0.705</option>
                        <option value="SHALLOW_0382_IC">0.382 + IC</option>
                        <option value="BREAKER_RETEST">BREAKER_RETEST</option>
                      </select>
                    </div>
                  </div>

                  {/* Prices: Entry, SL, TP, Exit */}
                  <div>
                    <label className="block font-mono text-xs text-slate-400 mb-1">
                      Entry Price
                    </label>
                    <input
                      type="number"
                      step="any"
                      value={formEntryPrice}
                      onChange={(e) => setFormEntryPrice(e.target.value)}
                      required
                      className="w-full rounded-xl border border-[#1E293B] bg-[#0B101D] px-3 py-2 font-mono text-xs text-white"
                    />
                  </div>

                  <div>
                    <label className="block font-mono text-xs text-slate-400 mb-1">
                      SL Price
                    </label>
                    <input
                      type="number"
                      step="any"
                      value={formSlPrice}
                      onChange={(e) => setFormSlPrice(e.target.value)}
                      required
                      className="w-full rounded-xl border border-[#1E293B] bg-[#0B101D] px-3 py-2 font-mono text-xs text-white"
                    />
                  </div>

                  <div>
                    <label className="block font-mono text-xs text-slate-400 mb-1">
                      Main TP Price
                    </label>
                    <input
                      type="number"
                      step="any"
                      value={formTpPrice}
                      onChange={(e) => setFormTpPrice(e.target.value)}
                      required
                      className="w-full rounded-xl border border-[#1E293B] bg-[#0B101D] px-3 py-2 font-mono text-xs text-white"
                    />
                  </div>

                  <div>
                    <label className="block font-mono text-xs text-amber-300 mb-1">
                      Exit Price (When Closed)
                    </label>
                    <input
                      type="number"
                      step="any"
                      value={formExitPrice}
                      onChange={(e) => setFormExitPrice(e.target.value)}
                      placeholder="—"
                      className="w-full rounded-xl border border-[#1E293B] bg-[#0B101D] px-3 py-2 font-mono text-xs text-white"
                    />
                  </div>

                  {/* TP1, TP2, TP3, Outcome */}
                  <div>
                    <label className="block font-mono text-xs text-emerald-300 mb-1">
                      TP1 Price (Partial + BE)
                    </label>
                    <input
                      type="number"
                      step="any"
                      value={formTp1Price}
                      onChange={(e) => setFormTp1Price(e.target.value)}
                      className="w-full rounded-xl border border-[#1E293B] bg-[#0B101D] px-3 py-2 font-mono text-xs text-white"
                    />
                  </div>

                  <div>
                    <label className="block font-mono text-xs text-emerald-300 mb-1">
                      TP2 Price
                    </label>
                    <input
                      type="number"
                      step="any"
                      value={formTp2Price}
                      onChange={(e) => setFormTp2Price(e.target.value)}
                      className="w-full rounded-xl border border-[#1E293B] bg-[#0B101D] px-3 py-2 font-mono text-xs text-white"
                    />
                  </div>

                  <div>
                    <label className="block font-mono text-xs text-emerald-300 mb-1">
                      TP3 Price (Runner)
                    </label>
                    <input
                      type="number"
                      step="any"
                      value={formTp3Price}
                      onChange={(e) => setFormTp3Price(e.target.value)}
                      className="w-full rounded-xl border border-[#1E293B] bg-[#0B101D] px-3 py-2 font-mono text-xs text-white"
                    />
                  </div>

                  <div>
                    <label className="block font-mono text-xs text-emerald-300 mb-1">
                      {isEn ? "Outcome" : "İşlem Sonucu"}
                    </label>
                    <select
                      value={formOutcome}
                      onChange={(e) => setFormOutcome(e.target.value)}
                      className="w-full rounded-xl border border-[#1E293B] bg-[#0B101D] px-3 py-2 font-mono text-xs text-white"
                    >
                      <option value="OPEN">OPEN (Açık / Beklemede)</option>
                      <option value="WIN">WIN (Kazanç)</option>
                      <option value="LOSS">LOSS (Stop / Kayıp)</option>
                      <option value="BE">BE (Başabaş)</option>
                      <option value="CANCELED">CANCELED (İptal)</option>
                    </select>
                  </div>

                  {/* Planned RR, Realized R, MAE/MFE, Grade */}
                  <div>
                    <label className="block font-mono text-xs text-slate-400 mb-1">
                      Planned RR / Realized R
                    </label>
                    <div className="grid grid-cols-2 gap-1.5">
                      <input
                        type="number"
                        step="0.1"
                        value={formPlannedRR}
                        onChange={(e) => setFormPlannedRR(e.target.value)}
                        placeholder="Plan RR"
                        className="rounded-lg border border-[#1E293B] bg-[#0B101D] px-2.5 py-2 font-mono text-xs text-white"
                      />
                      <input
                        type="number"
                        step="0.1"
                        value={formRealizedR}
                        onChange={(e) => setFormRealizedR(e.target.value)}
                        placeholder="Realized R"
                        className="rounded-lg border border-[#1E293B] bg-[#0B101D] px-2.5 py-2 font-mono text-xs text-white"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block font-mono text-xs text-slate-400 mb-1">
                      MAE (R) / MFE (R)
                    </label>
                    <div className="grid grid-cols-2 gap-1.5">
                      <input
                        type="number"
                        step="0.05"
                        value={formMaeR}
                        onChange={(e) => setFormMaeR(e.target.value)}
                        placeholder="MAE R"
                        className="rounded-lg border border-[#1E293B] bg-[#0B101D] px-2.5 py-2 font-mono text-xs text-white"
                      />
                      <input
                        type="number"
                        step="0.05"
                        value={formMfeR}
                        onChange={(e) => setFormMfeR(e.target.value)}
                        placeholder="MFE R"
                        className="rounded-lg border border-[#1E293B] bg-[#0B101D] px-2.5 py-2 font-mono text-xs text-white"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block font-mono text-xs text-slate-400 mb-1">
                      Grade & Risk %
                    </label>
                    <div className="grid grid-cols-2 gap-1.5">
                      <select
                        value={formSetupGrade}
                        onChange={(e) => setFormSetupGrade(e.target.value)}
                        className="rounded-lg border border-[#1E293B] bg-[#0B101D] px-2 py-2 font-mono text-xs text-white"
                      >
                        <option value="A+">A+</option>
                        <option value="A">A</option>
                        <option value="B">B</option>
                        <option value="C">C</option>
                      </select>
                      <input
                        type="number"
                        step="0.25"
                        value={formRiskPerTradePct}
                        onChange={(e) => setFormRiskPerTradePct(e.target.value)}
                        className="rounded-lg border border-[#1E293B] bg-[#0B101D] px-2 py-2 font-mono text-xs text-white"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block font-mono text-xs text-slate-400 mb-1">
                      Exit Reason & Mistake Tag
                    </label>
                    <div className="grid grid-cols-2 gap-1.5">
                      <select
                        value={formExitReason}
                        onChange={(e) => setFormExitReason(e.target.value)}
                        className="rounded-lg border border-[#1E293B] bg-[#0B101D] px-2 py-2 font-mono text-xs text-white"
                      >
                        <option value="OPEN">OPEN</option>
                        <option value="TP_HIT">TP_HIT</option>
                        <option value="TP1_BE">TP1_BE</option>
                        <option value="SL_HIT">SL_HIT</option>
                        <option value="MANUAL_EXIT">MANUAL_EXIT</option>
                      </select>
                      <select
                        value={formMistakeTag}
                        onChange={(e) => setFormMistakeTag(e.target.value)}
                        className="rounded-lg border border-[#1E293B] bg-[#0B101D] px-2 py-2 font-mono text-xs text-white"
                      >
                        <option value="NONE">NONE</option>
                        <option value="EARLY_ENTRY">EARLY_ENTRY</option>
                        <option value="COUNTER_TREND_BIAS">
                          COUNTER_TREND_BIAS
                        </option>
                        <option value="TIGHT_STOP">TIGHT_STOP</option>
                      </select>
                    </div>
                  </div>

                  <div className="md:col-span-4">
                    <label className="block font-mono text-xs text-slate-400 mb-1">
                      {isEn
                        ? "PA Trigger Rule & Confluence Summary"
                        : "PA Tetikleyici Kural & Kesişim Özeti"}
                    </label>
                    <input
                      type="text"
                      value={formTriggerRule}
                      onChange={(e) => setFormTriggerRule(e.target.value)}
                      className="w-full rounded-xl border border-[#1E293B] bg-[#0B101D] px-3 py-2 text-xs text-white"
                    />
                  </div>

                  <div className="md:col-span-4">
                    <label className="block font-mono text-xs text-slate-400 mb-1">
                      {isEn
                        ? "Execution & Management Notes (Text Only)"
                        : "İşlem & Yönetim Notu (Yalnızca Metin)"}
                    </label>
                    <textarea
                      rows={2}
                      value={formNote}
                      onChange={(e) => setFormNote(e.target.value)}
                      placeholder={
                        isEn
                          ? "Optional TA Bot execution notes..."
                          : "Opsiyonel TA Bot işlem ve takip notu..."
                      }
                      className="w-full rounded-xl border border-[#1E293B] bg-[#0B101D] px-3 py-2 text-xs text-white"
                    />
                  </div>
                </div>

                <div className="flex justify-end gap-2 pt-2">
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => setModalOpen(false)}
                    className="rounded-xl border-slate-700 bg-slate-900 text-slate-200 cursor-pointer"
                  >
                    {isEn ? "Cancel" : "İptal"}
                  </Button>
                  <Button
                    type="submit"
                    disabled={saving}
                    className="rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-semibold cursor-pointer"
                  >
                    {editingId
                      ? isEn
                        ? "Save Changes"
                        : "Değişiklikleri Kaydet"
                      : isEn
                      ? "Save Livetest Setup"
                      : "Livetest Setup Kaydet"}
                  </Button>
                </div>
              </form>
            </div>
          </div>,
          document.body
        )}
    </div>
  );
}
