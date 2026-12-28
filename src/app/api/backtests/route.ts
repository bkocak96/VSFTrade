import { NextRequest, NextResponse } from "next/server";
import fs from "fs";
import path from "path";
import { prisma } from "@/lib/prisma";
import {
  CLAUDE_MODEL_SONNET,
  LONG_JOB_TIMEOUT_MS,
  buildClaudePrompt,
  listJobs,
  releaseJobs,
  reserveJobs,
  scratchDirFor,
  startJob,
} from "@/lib/claude-ta-runner";
import {
  conflictResponse,
  dryRunInfo,
  rejectUntrustedRequest,
  runnerInfo,
} from "@/lib/agent-request";

const PROJECT_ROOT = process.cwd();
const REGISTRY_PATH = path.join(PROJECT_ROOT, "data", "agent-registry.json");

export const INSTITUTIONAL_PA_STRATEGIES = [
  {
    strategyCode: "PA_HTF_BREAKER_CONFIRM",
    name: "HTF POI + mLTF Breaker (MSB) Reversal (Optimized)",
    type: "NATIVE_PA",
    htfTimeframe: "4h",
    ltfTimeframe: "1h",
    mltfTimeframe: "15m",
    marketRegimeFilter: "ALL",
    confirmationRequirement: "MANDATORY_LTF_CONFIRMATION",
    allowCounterTrend: true,
    riskPerTradePct: 1.0,
    counterTrendRiskMultiplier: 0.5,
    scalingRuleJson: null,
    partialTpRuleJson: {
      tp1_r: 1.25,
      tp1_pct: 50,
      move_sl_to_be_at_tp1: true,
      tp1_target: "MIN_FIRST_4H_FVG_OR_SR_FLIP_1_25R_AND_BE",
      tp2_r: 2.05,
      tp2_pct: 50,
      tp2_target: "MIN_4H_SWING_LIQUIDITY_2_05R",
      tp3_r: null,
      tp3_pct: 0,
    },
    tags: [
      "BREAKER_MSB",
      "LIQUIDITY_SWEEP",
      "LOG_OTE",
      "POI_REGIME_LOCK",
      "SYMMETRIC_CT_05X",
      "REALISTIC_V2",
    ],
    entryRules:
      "Bring your own entry rules.",
    exitRules:
      "Bring your own exit rules.",
  },
  {
    strategyCode: "PA_MITIGATION_3TIER_SCALED",
    name: "HTF POI + mLTF Mitigation 3-Kademeli Giriş (Optimized)",
    type: "NATIVE_PA",
    htfTimeframe: "4h",
    ltfTimeframe: "1h",
    mltfTimeframe: "15m",
    marketRegimeFilter: "ALL",
    confirmationRequirement: "MANDATORY_LTF_CONFIRMATION",
    allowCounterTrend: true,
    riskPerTradePct: 1.0,
    counterTrendRiskMultiplier: 0.5,
    scalingRuleJson: {
      tier1_break_pct: 25,
      tier2_ote_fvg_pct: 50,
      tier3_root_ic_pct: 25,
    },
    partialTpRuleJson: {
      tp1_r: 1.35,
      tp1_pct: 40,
      move_sl_to_be_at_tp1: true,
      tp1_target: "MIN_IMPULSE_HIGH_LOW_1_0_OR_1_35R_AND_BE",
      tp2_r: 2.5,
      tp2_pct: 30,
      move_sl_to_tp1_at_tp2: true,
      tp2_target: "LOG_FIB_1_272",
      tp3_r: 3.5,
      tp3_pct: 30,
      tp3_target: "LOG_FIB_1_618",
    },
    tags: [
      "MITIGATION",
      "FAILURE_SWING_TOP",
      "SCALED_3_TIER",
      "RANGE_Q3_FILTER",
      "REALISTIC_V2",
    ],
    entryRules:
      "Bring your own entry rules.",
    exitRules:
      "Bring your own exit rules.",
  },
  {
    strategyCode: "PA_SFP_CONFIRMATION_BAR",
    name: 'Yatay Piyasa SFP + "Onay Mumu" İstatistiksel Filtresi (Optimized)',
    type: "NATIVE_PA",
    htfTimeframe: "4h",
    ltfTimeframe: "1h",
    mltfTimeframe: "15m",
    marketRegimeFilter: "RANGE_OR_WITH_TREND_ONLY",
    confirmationRequirement: "MANDATORY_LTF_CONFIRMATION",
    allowCounterTrend: false,
    riskPerTradePct: 1.0,
    counterTrendRiskMultiplier: 0.0,
    scalingRuleJson: null,
    partialTpRuleJson: {
      tp1_r: 1.2,
      tp1_pct: 40,
      move_sl_to_be_at_tp1: true,
      tp1_target: "MIN_LOG_EQ_0_5_OR_1_20R_AND_BE",
      tp2_r: 2.3,
      tp2_pct: 60,
      tp2_target: "OPPOSITE_SWING_LIQUIDITY",
      tp3_r: null,
      tp3_pct: 0,
    },
    tags: [
      "SFP",
      "ONAY_MUMU",
      "LIQUIDITY_SWEEP",
      "RANGE_SIDEWAYS",
      "ATR_BAND_FILTER",
      "ANTI_CHASE",
      "REALISTIC_V2",
    ],
    entryRules:
      "Bring your own entry rules.",
    exitRules:
      "Bring your own exit rules.",
  },
  {
    strategyCode: "PA_FAST_TREND_0382_IC",
    name: "Güçlü Trend Devam: Log Fib 0.382 & Mid-Range IC (Optimized)",
    type: "NATIVE_PA",
    htfTimeframe: "1d",
    ltfTimeframe: "4h",
    mltfTimeframe: "1h",
    marketRegimeFilter: "TREND_ONLY",
    confirmationRequirement: "DIRECT_LIMIT_ALLOWED",
    allowCounterTrend: false,
    riskPerTradePct: 1.0,
    counterTrendRiskMultiplier: 0.0,
    scalingRuleJson: null,
    partialTpRuleJson: {
      tp1_r: 1.35,
      tp1_pct: 40,
      move_sl_to_be_at_tp1: true,
      tp1_target: "MIN_SWING_HIGH_LOW_1_0_OR_1_35R_AND_BE",
      tp2_r: 2.5,
      tp2_pct: 30,
      move_sl_to_tp1_at_tp2: true,
      tp2_target: "LOG_FIB_1_272",
      tp3_r: 3.5,
      tp3_pct: 30,
      tp3_target: "LOG_FIB_1_618",
    },
    tags: [
      "FAST_TREND",
      "FIB_0382",
      "INDECISION_CANDLE",
      "SR_FLIP_CONFLUENCE_LOCK",
      "MADDE_2_SHALLOW",
      "REALISTIC_V2",
    ],
    entryRules:
      "Bring your own entry rules.",
    exitRules:
      "Bring your own exit rules.",
  },
  {
    strategyCode: "PA_LOG_OTE_PYRAMID",
    name: "Logaritmik OTE (0.618–0.705) + Sweep OB Piramit Stratejisi (Optimized)",
    type: "NATIVE_PA",
    htfTimeframe: "1d",
    ltfTimeframe: "4h",
    mltfTimeframe: "15m",
    marketRegimeFilter: "TREND_ONLY",
    confirmationRequirement: "DIRECT_LIMIT_ALLOWED",
    allowCounterTrend: false,
    riskPerTradePct: 1.0,
    counterTrendRiskMultiplier: 0.0,
    scalingRuleJson: {
      pyramid_ote_pct: [10, 20, 30, 40],
      levels: [0.618, 0.66, 0.705, 0.786],
      signature_level: 0.705,
      max_poi_wait_hours: 72,
    },
    partialTpRuleJson: {
      tp1_r: 1.85,
      tp1_pct: 40,
      move_sl_to_be_at_tp1: true,
      tp1_target: "MIN_SWING_1_0_OR_1_85R",
      tp2_r: 2.8,
      tp2_pct: 35,
      move_sl_to_tp1_at_tp2: true,
      tp2_target: "LOG_FIB_1_272",
      tp3_r: 4.0,
      tp3_pct: 25,
      tp3_target: "LOG_FIB_1_618",
    },
    tags: [
      "LOG_OTE",
      "FIB_0705",
      "SWEEP_OB",
      "PYRAMID_ENTRY",
      "MADDE_3_DEEP_OTE",
      "MAX_18_BARS_4H_EXPIRY",
      "SYMMETRIC_185R_TP1",
    ],
    entryRules:
      "Bring your own entry rules.",
    exitRules:
      "Bring your own exit rules.",
  },
  {
    strategyCode: "PA_RANGE_DEVIATION_RECLAIM",
    name: "Range Deviation (Sapma) & Breakout Reclaim (Optimized)",
    type: "NATIVE_PA",
    htfTimeframe: "4h",
    ltfTimeframe: "1h",
    mltfTimeframe: "15m",
    marketRegimeFilter: "RANGE_OR_WITH_TREND_ONLY",
    confirmationRequirement: "MANDATORY_LTF_CONFIRMATION",
    allowCounterTrend: false,
    riskPerTradePct: 1.0,
    counterTrendRiskMultiplier: 0.0,
    scalingRuleJson: null,
    partialTpRuleJson: {
      tp1_r: 1.35,
      tp1_pct: 30,
      move_sl_to_be_at_tp1: true,
      tp1_target: "MIN_INNER_QUARTER_OR_1_35R",
      tp2_r: 2.4,
      tp2_pct: 35,
      move_sl_to_tp1_at_tp2: true,
      tp2_target: "MIN_LOG_EQ_0_5_OR_2_40R",
      tp3_r: 4.0,
      tp3_pct: 35,
      tp3_target: "OPPOSITE_RANGE_BOUNDARY",
    },
    tags: [
      "RANGE_DEVIATION",
      "RECLAIM",
      "LOG_EQ",
      "DISCOUNT_PREMIUM_QUARTERS",
      "NO_COUNTER_TREND_LEAK",
      "SYMMETRIC_3_TIER_EXIT",
    ],
    entryRules:
      "Bring your own entry rules.",
    exitRules:
      "Bring your own exit rules.",
  },
  {
    strategyCode: "PA_MONDAY_PREVWEEK_SWEEP",
    name: "Monday Range & Previous Week Range (PWH/PWL) Likidite Avı (Optimized)",
    type: "NATIVE_PA",
    htfTimeframe: "4h",
    ltfTimeframe: "1h",
    mltfTimeframe: "15m",
    marketRegimeFilter: "ALL",
    confirmationRequirement: "MANDATORY_LTF_CONFIRMATION",
    allowCounterTrend: true,
    riskPerTradePct: 1.0,
    counterTrendRiskMultiplier: 0.5,
    scalingRuleJson: null,
    partialTpRuleJson: {
      tp1_r: 1.1,
      tp1_pct: 40,
      move_sl_to_be_at_tp1: true,
      tp1_target: "MONDAY_INNER_QUARTER_025_075_AND_BE",
      tp2_r: 2.0,
      tp2_pct: 35,
      move_sl_to_tp1_at_tp2: true,
      tp2_target: "MONDAY_EQ_0_5",
      tp3_r: 2.8,
      tp3_pct: 25,
      tp3_target: "OPPOSITE_MONDAY_BOUNDARY_1_0",
    },
    tags: [
      "MONDAY_RANGE",
      "PREV_WEEK_RANGE",
      "PWH_PWL",
      "WEEKLY_OPEN",
      "MONDAY_RECLAIM_MANDATORY",
      "TUE_THU_WINDOW",
      "REALISTIC_V2",
    ],
    entryRules:
      "Bring your own entry rules.",
    exitRules:
      "Bring your own exit rules.",
  },
  {
    strategyCode: "PA_FAKE_MSB_TRAP_REVERSAL",
    name: "Market Structure Reversal (Sahte MSB Tuzağı / Bear-Bull Trap) (Optimized)",
    type: "NATIVE_PA",
    htfTimeframe: "4h",
    ltfTimeframe: "1h",
    mltfTimeframe: "15m",
    marketRegimeFilter: "TREND_ONLY",
    confirmationRequirement: "MANDATORY_LTF_CONFIRMATION",
    allowCounterTrend: false,
    riskPerTradePct: 1.0,
    counterTrendRiskMultiplier: 0.0,
    scalingRuleJson: null,
    partialTpRuleJson: {
      tp1_r: 1.25,
      tp1_pct: 40,
      move_sl_to_be_at_tp1: true,
      tp1_target: "MIN_OLD_SWING_HIGH_LOW_OR_1_25R_AND_BE",
      tp2_r: 2.25,
      tp2_pct: 30,
      move_sl_to_tp1_at_tp2: true,
      tp2_target: "LOG_FIB_1_272",
      tp3_r: 3.1,
      tp3_pct: 30,
      tp3_target: "LOG_FIB_1_618",
    },
    tags: [
      "FAKE_MSB",
      "BEAR_BULL_TRAP",
      "MARKET_STRUCTURE_REVERSAL",
      "SWEEP_DEPTH_CAP_085",
      "SYMMETRIC_125R_TP1",
      "REALISTIC_V2",
    ],
    entryRules:
      "Bring your own entry rules.",
    exitRules:
      "Bring your own exit rules.",
  },
  {
    strategyCode: "PA_EQH_SWEEP_SR_FLIP_IC",
    name: "Low-Resistance Liquidity (EQH/EQL) Mıknatıs & S/R Flip + IC Retest (Optimized)",
    type: "NATIVE_PA",
    htfTimeframe: "4h",
    ltfTimeframe: "1h",
    mltfTimeframe: "15m",
    marketRegimeFilter: "ALL",
    confirmationRequirement: "MANDATORY_LTF_CONFIRMATION",
    allowCounterTrend: true,
    riskPerTradePct: 1.0,
    counterTrendRiskMultiplier: 0.5,
    scalingRuleJson: null,
    partialTpRuleJson: {
      tp1_r: 1.35,
      tp1_pct: 50,
      move_sl_to_be_at_tp1: true,
      tp1_target: "MIN_INTERNAL_POOL_OR_1_35R_AND_BE",
      tp2_r: 2.4,
      tp2_pct: 50,
      tp2_target: "MIN_HTF_BOX_OR_2_40R",
      tp3_r: null,
      tp3_pct: 0,
    },
    tags: [
      "EQH_EQL",
      "SR_FLIP",
      "FAKE_RECLAIM",
      "INDECISION_CANDLE",
      "SHALLOW_IC_RETEST",
      "RANGE_ROOM_FILTER",
      "REALISTIC_V2",
    ],
    entryRules:
      "Bring your own entry rules.",
    exitRules:
      "Bring your own exit rules.",
  },
  {
    strategyCode: "PA_MACRO_SMA_INSTITUTIONAL",
    name: "Kurumsal Döngüsel Değerleme (50W/200W/300W SMA + YO/MO + 1D MSB) (Optimized)",
    type: "NATIVE_PA",
    htfTimeframe: "1w",
    ltfTimeframe: "1d",
    mltfTimeframe: "4h",
    marketRegimeFilter: "ALL",
    confirmationRequirement: "MANDATORY_LTF_CONFIRMATION",
    allowCounterTrend: true,
    riskPerTradePct: 1.0,
    counterTrendRiskMultiplier: 0.5,
    scalingRuleJson: {
      tier1_fib_0382_units: 1,
      tier2_ote_0618_0705_units: 2,
    },
    partialTpRuleJson: {
      tp1_r: 1.35,
      tp1_pct: 40,
      move_sl_to_be_at_tp1: true,
      tp1_target: "MIN_CYCLE_RANGE_EQ_0_5_OR_1_35R_AND_BE",
      tp2_r: 2.5,
      tp2_pct: 35,
      move_sl_to_tp1_at_tp2: true,
      tp2_target: "CYCLE_RANGE_HIGH_1_0",
      tp3_r: 3.5,
      tp3_pct: 25,
      tp3_target: "LOG_FIB_1_272_1_618",
    },
    tags: [
      "WEEKLY_SMA",
      "50W_200W_300W",
      "YEARLY_MONTHLY_OPEN",
      "DISCOUNT_LOCK",
      "REALISTIC_V2",
    ],
    entryRules:
      "Bring your own entry rules.",
    exitRules:
      "Bring your own exit rules.",
  },
].map((def) => {
  const baseName = def.name.replace(/\s*\(Optimized(?::[^)]*)?\)\s*$/i, "").trim();
  const tagsWithBtc = Array.from(
    new Set([...(def.tags || []), "OPT:BTCUSDT"])
  );
  const partialBase = (def.partialTpRuleJson || {}) as Record<string, any>;
  return {
    ...def,
    name: `${baseName} (Optimized: BTCUSDT)`,
    tags: tagsWithBtc,
    partialTpRuleJson: {
      ...partialBase,
      optimizedSymbols: ["BTCUSDT"],
      symbolOverrides: {
        BTCUSDT: {
          optimized: true,
          symbol: "BTCUSDT",
          marketRegimeFilter: def.marketRegimeFilter,
          confirmationRequirement: def.confirmationRequirement,
          allowCounterTrend: def.allowCounterTrend,
          counterTrendRiskMultiplier: def.counterTrendRiskMultiplier,
          riskPerTradePct: def.riskPerTradePct,
          entryRules: "Bring your own entry rules.",
          exitRules: "Bring your own exit rules.",
          scalingRuleJson: def.scalingRuleJson,
          ...partialBase,
        },
      },
    },
  };
});

export function resolveStrategyProfileForSymbol(
  strategy: any,
  symbolRaw?: string | null
) {
  const sym = String(symbolRaw || "BTCUSDT")
    .toUpperCase()
    .trim();
  if (!strategy) {
    return {
      symbol: sym,
      isOptimizedForSymbol: false,
      optimizedSymbols: [] as string[],
      marketRegimeFilter: "ALL",
      confirmationRequirement: "MANDATORY_LTF_CONFIRMATION",
      allowCounterTrend: true,
      counterTrendRiskMultiplier: 0.5,
      riskPerTradePct: 1.0,
      scalingRuleJson: null,
      partialTpRuleJson: null,
      entryRules: "Bring your own entry rules.",
      exitRules: "Bring your own exit rules.",
    };
  }

  const partialRoot = (strategy.partialTpRuleJson || {}) as Record<string, any>;
  const overridesMap =
    partialRoot.symbolOverrides &&
    typeof partialRoot.symbolOverrides === "object"
      ? (partialRoot.symbolOverrides as Record<string, any>)
      : null;
  const hasAnySymbolOverrides = Boolean(
    overridesMap && Object.keys(overridesMap).length > 0
  );
  const symOverride =
    overridesMap &&
    overridesMap[sym] &&
    typeof overridesMap[sym] === "object" &&
    overridesMap[sym].optimized !== false
      ? (overridesMap[sym] as Record<string, any>)
      : null;

  const optimizedSymbols = overridesMap
    ? Object.keys(overridesMap).filter(
        (k) => overridesMap[k] && overridesMap[k].optimized !== false
      )
    : [];

  if (symOverride) {
    return {
      symbol: sym,
      isOptimizedForSymbol: true,
      optimizedSymbols,
      marketRegimeFilter: String(
        symOverride.marketRegimeFilter || strategy.marketRegimeFilter || "ALL"
      ),
      confirmationRequirement: String(
        symOverride.confirmationRequirement ||
          strategy.confirmationRequirement ||
          "MANDATORY_LTF_CONFIRMATION"
      ),
      allowCounterTrend:
        symOverride.allowCounterTrend !== undefined
          ? Boolean(symOverride.allowCounterTrend)
          : Boolean(strategy.allowCounterTrend ?? true),
      counterTrendRiskMultiplier: Number(
        symOverride.counterTrendRiskMultiplier ??
          strategy.counterTrendRiskMultiplier ??
          0.5
      ),
      riskPerTradePct: Number(
        symOverride.riskPerTradePct ?? strategy.riskPerTradePct ?? 1.0
      ),
      scalingRuleJson:
        symOverride.scalingRuleJson !== undefined
          ? symOverride.scalingRuleJson
          : strategy.scalingRuleJson ?? null,
      partialTpRuleJson: symOverride,
      entryRules: "Bring your own entry rules.",
      exitRules: "Bring your own exit rules.",
    };
  }

  if (hasAnySymbolOverrides) {
    // Unoptimized pair (e.g. EURUSD or XAUUSD when only BTCUSDT is optimized) -> use clean Base profile
    const code = String(strategy.strategyCode || "");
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
      isOptimizedForSymbol: false,
      optimizedSymbols,
      marketRegimeFilter: baseRegime,
      confirmationRequirement: String(
        strategy.confirmationRequirement || "MANDATORY_LTF_CONFIRMATION"
      ),
      allowCounterTrend: baseAllowCt,
      counterTrendRiskMultiplier: 0.5,
      riskPerTradePct: Number(strategy.riskPerTradePct ?? 1.0),
      scalingRuleJson: strategy.scalingRuleJson ?? null,
      partialTpRuleJson: {
        optimized: false,
        symbol: sym,
        tp1_r: 1.5,
        tp1_pct: 50,
        move_sl_to_be_at_tp1: true,
        tp2_r: 2.5,
        tp2_pct: 50,
        move_sl_to_tp1_at_tp2: true,
        tp3_r: null,
        tp3_pct: 0,
      },
      entryRules: "Bring your own entry rules.",
      exitRules: "Bring your own exit rules.",
    };
  }

  return {
    symbol: sym,
    isOptimizedForSymbol: false,
    optimizedSymbols,
    marketRegimeFilter: String(strategy.marketRegimeFilter || "ALL"),
    confirmationRequirement: String(
      strategy.confirmationRequirement || "MANDATORY_LTF_CONFIRMATION"
    ),
    allowCounterTrend: Boolean(strategy.allowCounterTrend ?? true),
    counterTrendRiskMultiplier: Number(
      strategy.counterTrendRiskMultiplier ?? 0.5
    ),
    riskPerTradePct: Number(strategy.riskPerTradePct ?? 1.0),
    scalingRuleJson: strategy.scalingRuleJson ?? null,
    partialTpRuleJson: strategy.partialTpRuleJson ?? null,
    entryRules: "Bring your own entry rules.",
    exitRules: "Bring your own exit rules.",
  };
}

export function formatRunStrategyTitle(
  rawStrategyName: string,
  symbol: string,
  isOptimizedForSymbol: boolean
): string {
  const cleanBase = String(
    rawStrategyName || "HTF POI + mLTF Breaker (MSB) Reversal"
  )
    .replace(/\s*\((?:Optimized(?::[^)]*)?|Base[^)]*|Ham[^)]*)\)\s*$/i, "")
    .trim();
  const sym = String(symbol || "BTCUSDT").toUpperCase().trim();
  return isOptimizedForSymbol
    ? `${cleanBase} (Optimized: ${sym})`
    : `${cleanBase} (Base / Ham)`;
}

const LEGACY_GENERIC_NAMES = new Set([
  "Institutional Liquidity Sweep + MSB + FVG",
  "HTF S/R Flip + Breaker Confirmation",
  "Range High/Low Deviation & EQ Reversion",
  "Logarithmic OTE (0.618-0.705) Trend Continuation",
  "PA Sweep + MSB + FVG Strategy",
]);

export async function ensureDefaultStrategiesSeeded() {
  const existing = await prisma.backtestStrategy.findMany({
    orderBy: { createdAt: "asc" },
  });

  const institutionalCodes = new Set(
    INSTITUTIONAL_PA_STRATEGIES.map((s) => s.strategyCode)
  );

  // Only remove legacy generic PO setup names; NEVER delete custom or 11th+ strategies!
  const toDeleteIds = existing
    .filter((s) => LEGACY_GENERIC_NAMES.has(s.name))
    .map((s) => s.id);

  if (toDeleteIds.length > 0) {
    await prisma.backtestStrategy.deleteMany({
      where: { id: { in: toDeleteIds } },
    });
  }

  const remaining = await prisma.backtestStrategy.findMany({
    orderBy: { createdAt: "asc" },
  });
  const byCode = new Map<string, (typeof remaining)[number]>();
  for (const r of remaining) {
    if (!byCode.has(r.strategyCode)) {
      byCode.set(r.strategyCode, r);
    } else if (institutionalCodes.has(r.strategyCode)) {
      // Remove duplicate institutional strategyCode if any
      await prisma.backtestStrategy.delete({ where: { id: r.id } });
    }
  }

  for (const def of INSTITUTIONAL_PA_STRATEGIES) {
    const found = byCode.get(def.strategyCode);
    const dataPayload = {
      strategyCode: def.strategyCode,
      name: def.name,
      type: def.type,
      htfTimeframe: def.htfTimeframe,
      ltfTimeframe: def.ltfTimeframe,
      mltfTimeframe: def.mltfTimeframe,
      marketRegimeFilter: def.marketRegimeFilter,
      confirmationRequirement: def.confirmationRequirement,
      entryRules: "Bring your own entry rules.",
      exitRules: "Bring your own exit rules.",
      riskPerTradePct: def.riskPerTradePct,
      counterTrendRiskMultiplier: def.counterTrendRiskMultiplier,
      allowCounterTrend: def.allowCounterTrend,
      scalingRuleJson: def.scalingRuleJson ?? undefined,
      partialTpRuleJson: def.partialTpRuleJson ?? undefined,
      tags: def.tags,
    };

    if (!found) {
      await prisma.backtestStrategy.create({
        data: dataPayload,
      });
    } else {
      const existingPartial = (found.partialTpRuleJson || {}) as Record<
        string,
        any
      >;
      const existingOverrides =
        existingPartial.symbolOverrides &&
        typeof existingPartial.symbolOverrides === "object"
          ? (existingPartial.symbolOverrides as Record<string, any>)
          : null;
      if (
        !existingOverrides ||
        !existingOverrides.BTCUSDT ||
        !found.tags.includes("OPT:BTCUSDT")
      ) {
        const mergedOverrides = {
          ...(def.partialTpRuleJson as any).symbolOverrides,
          ...(existingOverrides || {}),
        };
        const optSyms = Object.keys(mergedOverrides).filter(
          (k) => mergedOverrides[k]?.optimized !== false
        );
        const baseName = found.name
          .replace(/\s*\(Optimized(?::[^)]*)?\)\s*$/i, "")
          .trim();
        const mergedTags = Array.from(
          new Set([
            ...(found.tags || []),
            ...def.tags,
            ...optSyms.map((s) => `OPT:${s}`),
          ])
        );
        await prisma.backtestStrategy.update({
          where: { id: found.id },
          data: {
            ...dataPayload,
            name: `${baseName} (Optimized: ${optSyms.join(", ")})`,
            tags: mergedTags,
            partialTpRuleJson: {
              ...def.partialTpRuleJson,
              ...existingPartial,
              optimizedSymbols: optSyms,
              symbolOverrides: mergedOverrides,
            },
          },
        });
      }
    }
  }
}

function resolvePeriodDates(
  periodPreset?: string | null,
  rawStart?: string | null,
  rawEnd?: string | null
): { preset: string; startDate: Date; endDate: Date } {
  const preset = String(periodPreset || "LAST_1Y")
    .toUpperCase()
    .trim();
  const now = new Date();
  if (rawStart && rawEnd) {
    return {
      preset,
      startDate: new Date(rawStart),
      endDate: new Date(rawEnd),
    };
  }

  const yearRangeMatch = preset.match(/^(\d{4})_(\d{4})$/);
  if (yearRangeMatch) {
    const [, startYear, endYear] = yearRangeMatch;
    return {
      preset,
      startDate: new Date(`${startYear}-01-01T00:00:00.000Z`),
      endDate: new Date(`${endYear}-01-01T00:00:00.000Z`),
    };
  }

  const yearPresentMatch = preset.match(/^(\d{4})_PRESENT$/);
  if (yearPresentMatch) {
    const [, startYear] = yearPresentMatch;
    return {
      preset,
      startDate: new Date(`${startYear}-01-01T00:00:00.000Z`),
      endDate: now,
    };
  }

  switch (preset) {
    case "LAST_6M":
      return {
        preset,
        startDate: new Date(now.getTime() - 180 * 86400000),
        endDate: now,
      };
    case "LAST_2Y":
      return {
        preset,
        startDate: new Date(now.getTime() - 730 * 86400000),
        endDate: now,
      };
    case "ALL_HISTORY":
      return {
        preset,
        startDate: new Date("2017-08-17T04:00:00.000Z"),
        endDate: now,
      };
    case "LAST_1Y":
    default:
      return {
        preset: "LAST_1Y",
        startDate: new Date(now.getTime() - 365 * 86400000),
        endDate: now,
      };
  }
}

function buildTaBacktestPrompt(params: {
  runId: string;
  runName: string;
  symbol: string;
  executionTf: string;
  htfBiasTf: string;
  mltfTimeframe?: string | null;
  periodPreset: string;
  startDate: Date;
  endDate: Date;
  initialCapital: number;
  riskPerTradePct: number;
  counterTrendMode: string;
  strategyName: string;
  strategyCode: string;
  marketRegimeFilter?: string;
  confirmationRequirement?: string;
  counterTrendRiskMultiplier?: number;
  scalingRuleJson?: any;
  partialTpRuleJson?: any;
  entryRules: string;
  exitRules: string;
  allowCounterTrend: boolean;
}): string {
  // Bring your own methodology: write your instructions for this agent here.
  return [
    "Follow the rules in .agents/skills/role-ta-bot/SKILL.md.",
    "Task input:",
    JSON.stringify(Array.from(arguments)),
  ].join("\n");
}

const TA_BOT_TARGET = "claude-code:ta-bot";
const OPTIMIZER_TARGET = "claude-code:ta-optimizer";
const backtestJobKey = (runId: string) => `bt|${runId}`;
const optimizerJobKey = (strategyId: string, symbol: string) =>
  `opt|${strategyId}|${symbol}`;

/** Ayrılmış bir BacktestRun işi için TA Bot sürecini başlatır. */
async function startBacktestJob(
  runId: string,
  prompt: string,
  startedAt: number
): Promise<void> {
  const before = await prisma.backtestTrade.count({ where: { runId } });
  const runUpdatedAt = async () =>
    (
      await prisma.backtestRun.findUnique({
        where: { id: runId },
        select: { updatedAt: true },
      })
    )?.updatedAt.getTime() ?? 0;
  const updatedBefore = await runUpdatedAt();
  const scratchDir = scratchDirFor(runId, startedAt);
  startJob({
    key: backtestJobKey(runId),
    startedAt,
    agent: "ta-bot",
    model: CLAUDE_MODEL_SONNET,
    prompt: buildClaudePrompt(prompt, scratchDir),
    scratchDir,
    workerId: runId,
    timeoutMs: LONG_JOB_TIMEOUT_MS,
    verify: async ({ exitCode, isError }) =>
      exitCode === 0 &&
      !isError &&
      // İşlem üretmeyen geçerli backtest: run kaydının güncellenmesi yeterli
      ((await prisma.backtestTrade.count({ where: { runId } })) > before ||
        (await runUpdatedAt()) > updatedBefore),
  });
}

function buildTaOptimizerPrompt(params: {
  run?: any | null;
  strategy: any;
  trades: any[];
  targetSymbol?: string;
}): string {
  // Bring your own methodology: write your instructions for this agent here.
  return [
    "Follow the rules in .agents/skills/role-ta-optimizer/SKILL.md.",
    "Task input:",
    JSON.stringify(Array.from(arguments)),
  ].join("\n");
}

function round2(val: number): number {
  if (!Number.isFinite(val)) return 0;
  return Math.round(val * 100) / 100;
}

function inferCategoryFromSymbol(
  symbolRaw?: string | null,
  explicitCategory?: string | null
): string {
  if (explicitCategory && String(explicitCategory).trim()) {
    return String(explicitCategory).toUpperCase().trim();
  }
  const sym = String(symbolRaw || "BTCUSDT")
    .toUpperCase()
    .trim();
  if (sym === "EURUSD" || sym === "GBPUSD" || sym === "USDJPY" || sym === "DXY") {
    return "FOREX";
  }
  if (sym === "XAUUSD" || sym === "XAGUSD" || sym === "WTI" || sym === "BRENT") {
    return "COMMODITIES";
  }
  return "CRYPTO";
}

export function computeTrendAlignment(
  marketTrendRaw?: string | null,
  directionRaw?: string | null
): "WITH_TREND" | "COUNTER_TREND" | "RANGE_NEUTRAL" {
  const marketTrend = String(marketTrendRaw || "BULLISH")
    .toUpperCase()
    .trim();
  const direction = String(directionRaw || "LONG")
    .toUpperCase()
    .trim();

  if (
    marketTrend === "RANGE" ||
    marketTrend === "NEUTRAL" ||
    marketTrend === "RANGE_NEUTRAL"
  ) {
    return "RANGE_NEUTRAL";
  }
  if (
    (marketTrend === "BULLISH" && direction === "LONG") ||
    (marketTrend === "BEARISH" && direction === "SHORT")
  ) {
    return "WITH_TREND";
  }
  if (
    (marketTrend === "BULLISH" && direction === "SHORT") ||
    (marketTrend === "BEARISH" && direction === "LONG")
  ) {
    return "COUNTER_TREND";
  }
  return "RANGE_NEUTRAL";
}

async function recalculateBacktestRun(runId: string) {
  const run = await prisma.backtestRun.findUnique({
    where: { id: runId },
    include: {
      trades: {
        orderBy: [
          { tradeIndex: "asc" },
          { entryTime: "asc" },
          { createdAt: "asc" },
        ],
      },
      strategy: true,
    },
  });

  if (!run) return null;

  const trades = run.trades || [];

  for (const t of trades) {
    const expected = computeTrendAlignment(t.marketTrend, t.direction);
    if (t.trendAlignment !== expected) {
      await prisma.backtestTrade.update({
        where: { id: t.id },
        data: { trendAlignment: expected },
      });
      t.trendAlignment = expected;
    }
  }

  const totalTrades = trades.length;
  let winCount = 0;
  let lossCount = 0;
  let beCount = 0;
  let totalNetR = 0;
  let grossWinR = 0;
  let grossLossR = 0;
  let totalPlannedRR = 0;

  let cumR = 0;
  let peakR = 0;
  let maxDrawdownR = 0;

  const initialCapital = Number(run.initialCapital || 10000);
  const riskPct = Number(run.riskPerTradePct || 1.0);
  let currentCapital = initialCapital;
  let peakCapital = initialCapital;
  let maxDrawdownPct = 0;

  let curWinStreak = 0;
  let curLossStreak = 0;
  let maxConsecutiveWins = 0;
  let maxConsecutiveLosses = 0;

  const rValues: number[] = [];
  const equityCurve: Array<{
    tradeIndex: number;
    cumR: number;
    capital: number;
    trendAlignment: string;
  }> = [];

  const isTradeWin = (t: (typeof trades)[number]) =>
    Number(t.realizedR || 0) > 0 ||
    String(t.outcome || "")
      .toUpperCase()
      .trim() === "WIN";

  for (let i = 0; i < trades.length; i++) {
    const t = trades[i];
    const r = Number(t.realizedR || 0);
    rValues.push(r);
    totalNetR += r;
    totalPlannedRR += Number(t.plannedRR ?? 2.0);

    if (r > 0 || String(t.outcome || "").toUpperCase() === "WIN") {
      winCount++;
      grossWinR += Math.max(0, r);
      curWinStreak++;
      curLossStreak = 0;
      if (curWinStreak > maxConsecutiveWins) maxConsecutiveWins = curWinStreak;
    } else if (r < 0 || String(t.outcome || "").toUpperCase() === "LOSS") {
      lossCount++;
      grossLossR += Math.abs(r);
      curLossStreak++;
      curWinStreak = 0;
      if (curLossStreak > maxConsecutiveLosses)
        maxConsecutiveLosses = curLossStreak;
    } else {
      beCount++;
      curWinStreak = 0;
      curLossStreak = 0;
    }

    cumR += r;
    if (cumR > peakR) peakR = cumR;
    const ddR = peakR - cumR;
    if (ddR > maxDrawdownR) maxDrawdownR = ddR;

    const tradePnlUsd =
      t.pnlUsd && Number(t.pnlUsd) !== 0
        ? Number(t.pnlUsd)
        : initialCapital * (riskPct / 100) * r;
    currentCapital += tradePnlUsd;
    if (currentCapital > peakCapital) peakCapital = currentCapital;
    if (peakCapital > 0) {
      const ddPct = ((peakCapital - currentCapital) / peakCapital) * 100;
      if (ddPct > maxDrawdownPct) maxDrawdownPct = ddPct;
    }

    equityCurve.push({
      tradeIndex: t.tradeIndex || i + 1,
      cumR: round2(cumR),
      capital: round2(currentCapital),
      trendAlignment: t.trendAlignment,
    });
  }

  const winRatePct =
    totalTrades > 0 ? round2((winCount / totalTrades) * 100) : 0;
  const profitFactor =
    grossLossR > 0
      ? round2(grossWinR / grossLossR)
      : grossWinR > 0
      ? round2(grossWinR)
      : 0;
  const expectancyR = totalTrades > 0 ? round2(totalNetR / totalTrades) : 0;
  const avgPlannedRR =
    totalTrades > 0 ? round2(totalPlannedRR / totalTrades) : 0;
  const avgWinR = winCount > 0 ? round2(grossWinR / winCount) : 0;
  const avgLossR = lossCount > 0 ? round2(-grossLossR / lossCount) : 0;
  const finalCapital = round2(currentCapital);
  const netProfitUsd = round2(finalCapital - initialCapital);
  const netProfitPct =
    initialCapital > 0 ? round2((netProfitUsd / initialCapital) * 100) : 0;
  const recoveryFactor =
    maxDrawdownR > 0
      ? round2(totalNetR / Math.abs(maxDrawdownR))
      : totalNetR > 0
      ? round2(totalNetR)
      : 0;

  let sharpeRatio = 0;
  let sqnScore = 0;
  if (rValues.length > 1) {
    const meanR = totalNetR / rValues.length;
    const variance =
      rValues.reduce((acc, val) => acc + Math.pow(val - meanR, 2), 0) /
      (rValues.length - 1);
    const stdDev = Math.sqrt(variance);
    if (stdDev > 0) {
      sharpeRatio = round2(meanR / stdDev);
      sqnScore = round2(Math.sqrt(rValues.length) * (meanR / stdDev));
    }
  }

  const withTrendList = trades.filter((t) => t.trendAlignment === "WITH_TREND");
  const withTrendTrades = withTrendList.length;
  const withTrendWins = withTrendList.filter(isTradeWin).length;
  const withTrendWinRatePct =
    withTrendTrades > 0 ? round2((withTrendWins / withTrendTrades) * 100) : 0;
  const withTrendNetR = round2(
    withTrendList.reduce((acc, t) => acc + Number(t.realizedR || 0), 0)
  );

  const counterTrendList = trades.filter(
    (t) => t.trendAlignment === "COUNTER_TREND"
  );
  const counterTrendTrades = counterTrendList.length;
  const counterTrendWins = counterTrendList.filter(isTradeWin).length;
  const counterTrendWinRatePct =
    counterTrendTrades > 0
      ? round2((counterTrendWins / counterTrendTrades) * 100)
      : 0;
  const counterTrendNetR = round2(
    counterTrendList.reduce((acc, t) => acc + Number(t.realizedR || 0), 0)
  );

  const rangeNeutralList = trades.filter(
    (t) => t.trendAlignment === "RANGE_NEUTRAL"
  );
  const rangeNeutralTrades = rangeNeutralList.length;
  const rangeNeutralWins = rangeNeutralList.filter(isTradeWin).length;
  const rangeNeutralWinRatePct =
    rangeNeutralTrades > 0
      ? round2((rangeNeutralWins / rangeNeutralTrades) * 100)
      : 0;
  const rangeNeutralNetR = round2(
    rangeNeutralList.reduce((acc, t) => acc + Number(t.realizedR || 0), 0)
  );

  // Confirmation Win Rates (Breaker MSB, Mitigation, SFP)
  const breakerList = trades.filter(
    (t) => String(t.confirmationType || "").toUpperCase().trim() === "BREAKER_MSB"
  );
  const breakerWinRatePct =
    breakerList.length > 0
      ? round2((breakerList.filter(isTradeWin).length / breakerList.length) * 100)
      : 0;

  const mitigationList = trades.filter((t) =>
    ["MITIGATION", "FAILURE_SWING_TOP"].includes(
      String(t.confirmationType || "").toUpperCase().trim()
    )
  );
  const mitigationWinRatePct =
    mitigationList.length > 0
      ? round2(
          (mitigationList.filter(isTradeWin).length / mitigationList.length) * 100
        )
      : 0;

  const sfpList = trades.filter((t) =>
    ["SFP_ONAY_MUMU", "SFP"].includes(
      String(t.confirmationType || "").toUpperCase().trim()
    )
  );
  const sfpWinRatePct =
    sfpList.length > 0
      ? round2((sfpList.filter(isTradeWin).length / sfpList.length) * 100)
      : 0;

  const updatedRun = await prisma.backtestRun.update({
    where: { id: runId },
    data: {
      totalTrades,
      winCount,
      lossCount,
      beCount,
      winRatePct,
      totalNetR: round2(totalNetR),
      finalCapital,
      netProfitUsd,
      netProfitPct,
      profitFactor,
      expectancyR,
      avgPlannedRR,
      avgWinR,
      avgLossR,
      maxDrawdownR: round2(maxDrawdownR),
      maxDrawdownPct: round2(maxDrawdownPct),
      recoveryFactor,
      maxConsecutiveWins,
      maxConsecutiveLosses,
      sharpeRatio,
      sqnScore,
      withTrendTrades,
      withTrendWinRatePct,
      withTrendNetR,
      counterTrendTrades,
      counterTrendWinRatePct,
      counterTrendNetR,
      rangeNeutralTrades,
      rangeNeutralWinRatePct,
      rangeNeutralNetR,
      breakerWinRatePct,
      mitigationWinRatePct,
      sfpWinRatePct,
      equityCurveJson: equityCurve,
    },
    include: {
      trades: {
        orderBy: [
          { tradeIndex: "asc" },
          { entryTime: "asc" },
          { createdAt: "asc" },
        ],
      },
      strategy: true,
    },
  });

  return updatedRun;
}

function parseOptionalNumber(val: unknown): number | null {
  if (val === undefined || val === null || val === "") return null;
  const n = Number(val);
  return Number.isFinite(n) ? n : null;
}

function buildTradeCreatePayload(
  raw: Record<string, any>,
  indexFallback: number,
  initialCapital = 10000,
  riskPerTradePct = 1.0
) {
  const direction = String(raw.direction || "LONG")
    .toUpperCase()
    .trim();
  const marketTrend = String(raw.marketTrend || "BULLISH")
    .toUpperCase()
    .trim();
  const trendAlignment = computeTrendAlignment(marketTrend, direction);
  const realizedR = Number(raw.realizedR ?? 0);
  const outcome = raw.outcome
    ? String(raw.outcome).toUpperCase().trim()
    : realizedR > 0
    ? "WIN"
    : realizedR < 0
    ? "LOSS"
    : "BE";
  const exitReason = raw.exitReason
    ? String(raw.exitReason).toUpperCase().trim()
    : realizedR > 0
    ? "TP_HIT"
    : realizedR < 0
    ? "SL_HIT"
    : "MANUAL";

  const entryPrice = Number(raw.entryPrice ?? 100);
  const slPrice = Number(
    raw.slPrice ?? (direction === "LONG" ? entryPrice * 0.996 : entryPrice * 1.004)
  );
  const tpPrice = Number(
    raw.tpPrice ?? (direction === "LONG" ? entryPrice * 1.01 : entryPrice * 0.99)
  );
  const exitPrice = Number(
    raw.exitPrice ?? (realizedR >= 0 ? tpPrice : slPrice)
  );
  const computedStructuralStopPct =
    entryPrice > 0
      ? round2((Math.abs(entryPrice - slPrice) / entryPrice) * 100)
      : 0.35;
  const rawStopPct =
    raw.stopDistancePct !== undefined &&
    raw.stopDistancePct !== null &&
    raw.stopDistancePct !== ""
      ? Number(raw.stopDistancePct)
      : null;
  const stopDistancePct =
    rawStopPct !== null &&
    rawStopPct > 0 &&
    !(rawStopPct === 2 && computedStructuralStopPct !== 2)
      ? rawStopPct
      : computedStructuralStopPct > 0
      ? computedStructuralStopPct
      : 0.35;

  const pnlUsd =
    raw.pnlUsd !== undefined
      ? Number(raw.pnlUsd)
      : round2(initialCapital * (riskPerTradePct / 100) * realizedR);
  const pnlPct =
    raw.pnlPct !== undefined
      ? Number(raw.pnlPct)
      : round2(riskPerTradePct * realizedR);

  const defaultRangeQuarter =
    direction === "LONG"
      ? "DISCOUNT_Q1_0_25"
      : "PREMIUM_Q4_75_100";
  const confirmationType = String(raw.confirmationType || "BREAKER_MSB")
    .toUpperCase()
    .trim();

  return {
    tradeIndex: Number(raw.tradeIndex ?? indexFallback),
    direction,
    marketTrend,
    htfTrend: raw.htfTrend
      ? String(raw.htfTrend).toUpperCase().trim()
      : marketTrend,
    trendAlignment,
    signalTime: raw.signalTime ? new Date(raw.signalTime) : null,
    entryTime: raw.entryTime ? new Date(raw.entryTime) : new Date(),
    exitTime: raw.exitTime ? new Date(raw.exitTime) : new Date(),
    barsHeld: Number(raw.barsHeld ?? 0),
    session: String(raw.session || "NY_AM"),
    dayOfWeek: String(raw.dayOfWeek || "MON"),
    htfState:
      raw.htfState && String(raw.htfState).trim()
        ? String(raw.htfState).trim()
        : `${marketTrend}_STRUCTURE`,
    htfPoiType:
      raw.htfPoiType && String(raw.htfPoiType).trim()
        ? String(raw.htfPoiType).trim()
        : "SR_FLIP_POI",
    rangeQuarter:
      raw.rangeQuarter && String(raw.rangeQuarter).trim()
        ? String(raw.rangeQuarter).trim()
        : defaultRangeQuarter,
    retracementMode:
      raw.retracementMode && String(raw.retracementMode).trim()
        ? String(raw.retracementMode).trim()
        : "OTE_0618_0705",
    msbBreakType:
      raw.msbBreakType && String(raw.msbBreakType).trim()
        ? String(raw.msbBreakType).trim()
        : "BODY_CLOSE_INVALIDATION",
    confirmationType,
    entryMode: String(raw.entryMode || "SINGLE_LIMIT")
      .toUpperCase()
      .trim(),
    scaledFillsJson: raw.scaledFillsJson ?? undefined,
    triggerRule:
      raw.triggerRule && String(raw.triggerRule).trim()
        ? String(raw.triggerRule).trim()
        : `${direction} ${confirmationType} + HTF POI Confluence`,
    paSetupTags: Array.isArray(raw.paSetupTags)
      ? raw.paSetupTags.map(String)
      : [],
    entryPrice,
    slPrice,
    tpPrice,
    tp1Price: parseOptionalNumber(raw.tp1Price),
    tp2Price: parseOptionalNumber(raw.tp2Price),
    tp3Price: parseOptionalNumber(raw.tp3Price),
    partialExitsJson: raw.partialExitsJson ?? undefined,
    exitPrice,
    stopDistancePct,
    exitReason,
    outcome,
    plannedRR: Number(raw.plannedRR ?? 2.0),
    realizedR,
    maeR: parseOptionalNumber(raw.maeR),
    mfeR: parseOptionalNumber(raw.mfeR),
    pnlUsd,
    pnlPct,
    balanceAfter: parseOptionalNumber(raw.balanceAfter),
    setupGrade: String(raw.setupGrade || "A"),
    mistakeTag: String(raw.mistakeTag || "NONE"),
    beforeChartUrl: raw.beforeChartUrl ? String(raw.beforeChartUrl) : null,
    afterChartUrl: raw.afterChartUrl ? String(raw.afterChartUrl) : null,
    note:
      raw.note && String(raw.note).trim()
        ? String(raw.note).trim()
        : `${direction} (${trendAlignment}) | SL=${stopDistancePct}% | Outcome=${outcome} (${realizedR}R)`,
  };
}

export async function GET(request: NextRequest) {
  try {
    await ensureDefaultStrategiesSeeded();

    const { searchParams } = new URL(request.url);
    const runId = searchParams.get("runId");
    const trendFilter = searchParams.get("trendAlignment");

    const [strategies, runs, trades, rawMarketDataSyncs, marketCandlesCount] =
      await Promise.all([
        prisma.backtestStrategy.findMany({
          orderBy: { createdAt: "asc" },
          include: {
            _count: { select: { runs: true } },
          },
        }),
        prisma.backtestRun.findMany({
          ...(runId ? { where: { id: runId } } : {}),
          orderBy: { createdAt: "desc" },
          include: {
            strategy: true,
            trades: {
              orderBy: [{ tradeIndex: "asc" }, { entryTime: "asc" }],
            },
          },
        }),
        prisma.backtestTrade.findMany({
          where: {
            ...(runId ? { runId } : {}),
            ...(trendFilter && trendFilter !== "ALL"
              ? { trendAlignment: trendFilter }
              : {}),
          },
          orderBy: [{ createdAt: "desc" }, { tradeIndex: "asc" }],
          include: {
            run: {
              select: {
                id: true,
                name: true,
                symbol: true,
                executionTf: true,
                strategyCode: true,
              },
            },
          },
        }),
        // US-155: portföy senkronunun hisse/BIST/döviz kayıtları backtest envanterine girmez
        prisma.marketDataSync.findMany({
          where: { NOT: { category: { startsWith: "PORTFOLIO" } } },
        }),
        prisma.marketCandle.count(),
      ]);

    const symOrder: Record<string, number> = {
      BTCUSDT: 1,
      EURUSD: 2,
      XAUUSD: 3,
    };
    const tfOrder: Record<string, number> = {
      "1w": 1,
      "1d": 2,
      "4h": 3,
      "1h": 4,
      "15m": 5,
      "5m": 6,
    };
    const marketDataSyncs = [...rawMarketDataSyncs].sort((a, b) => {
      if (a.symbol !== b.symbol) {
        const sa = symOrder[a.symbol] ?? 99;
        const sb = symOrder[b.symbol] ?? 99;
        if (sa !== sb) return sa - sb;
        return a.symbol.localeCompare(b.symbol);
      }
      const oa = tfOrder[a.timeframe] ?? 99;
      const ob = tfOrder[b.timeframe] ?? 99;
      return oa - ob;
    });

    const allTrades = await prisma.backtestTrade.findMany();
    const withTrendAll = allTrades.filter(
      (t) => t.trendAlignment === "WITH_TREND"
    );
    const counterTrendAll = allTrades.filter(
      (t) => t.trendAlignment === "COUNTER_TREND"
    );
    const rangeNeutralAll = allTrades.filter(
      (t) => t.trendAlignment === "RANGE_NEUTRAL"
    );

    const calcGroupSummary = (list: typeof allTrades) => {
      const count = list.length;
      const wins = list.filter(
        (t) =>
          Number(t.realizedR || 0) > 0 ||
          String(t.outcome || "").toUpperCase() === "WIN"
      ).length;
      const winRatePct = count > 0 ? round2((wins / count) * 100) : 0;
      const netR = round2(
        list.reduce((acc, t) => acc + Number(t.realizedR || 0), 0)
      );
      return { trades: count, wins, winRatePct, netR };
    };

    const summary = {
      totalRuns: runs.length,
      totalStrategies: strategies.length,
      totalTrades: allTrades.length,
      totalMarketSyncs: marketDataSyncs.length,
      totalMarketCandles: marketCandlesCount,
      withTrend: calcGroupSummary(withTrendAll),
      counterTrend: calcGroupSummary(counterTrendAll),
      rangeNeutral: calcGroupSummary(rangeNeutralAll),
    };

    return NextResponse.json({
      success: true,
      summary,
      runs,
      trades,
      strategies,
      marketDataSyncs,
      agentJobs: listJobs("bt|"),
      optimizerJobs: listJobs("opt|"),
      ...(runId && runs[0] ? { run: runs[0] } : {}),
    });
  } catch (error: any) {
    console.error("GET /api/backtests error:", error);
    return NextResponse.json(
      {
        success: false,
        error: error?.message || "Failed to load backtest data",
      },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  // Ayrılan ama süreci henüz istenmeyen işler; hata olursa serbest bırakılır
  let reservedKeys: string[] = [];
  const startedAt = Date.now();
  try {
    const rejected = rejectUntrustedRequest(request);
    if (rejected) return rejected;

    const body = await request.json();
    const rawType = String(body.type || body.entity || "")
      .toLowerCase()
      .trim();
    const dryRun = Boolean(
      request.nextUrl.searchParams.get("dryRun") === "true" || body.dryRun
    );
    if (!dryRun) await ensureDefaultStrategiesSeeded();
    const dispatchToTaBot = Boolean(
      body.dispatchToTaBot ??
        body[" dispatchToTaBot"] ??
        (rawType === "dispatch_run" || rawType === "batch_run")
    );

    // 0. Batch BacktestRun creation + parallel subagent prompt dispatch to TA Bot (`batch_run`)
    if (
      rawType === "batch_run" ||
      (Array.isArray(body.runs) && body.runs.length > 0)
    ) {
      const inputRuns: Array<Record<string, any>> = Array.isArray(body.runs)
        ? body.runs
        : [];
      if (inputRuns.length === 0) {
        return NextResponse.json(
          {
            success: false,
            error: "runs array must contain at least one backtest configuration",
          },
          { status: 400 }
        );
      }

      const allStrategies = await prisma.backtestStrategy.findMany({
        orderBy: { createdAt: "asc" },
      });
      const defaultStrat = allStrategies[0] || null;

      const createdRuns = [];
      const promptItems = [];

      for (let i = 0; i < inputRuns.length; i++) {
        const item = inputRuns[i] || {};
        const stratId = item.strategyId || body.strategyId;
        const selectedStrategy =
          (stratId
            ? allStrategies.find((s) => s.id === String(stratId))
            : null) || defaultStrat;

        const symbol = String(item.symbol || body.symbol || "BTCUSDT")
          .toUpperCase()
          .trim();
        const resolvedSymProfile = resolveStrategyProfileForSymbol(
          selectedStrategy,
          symbol
        );
        const executionTf = String(
          item.executionTf || selectedStrategy?.ltfTimeframe || "1h"
        );
        const htfBiasTf = String(
          item.htfBiasTf || selectedStrategy?.htfTimeframe || "4h"
        );
        const mltfTimeframe = String(
          item.mltfTimeframe || selectedStrategy?.mltfTimeframe || "15m"
        );
        const initialCapital = Number(
          item.initialCapital ?? body.initialCapital ?? 10000
        );
        const riskPerTradePct = Number(
          item.riskPerTradePct ??
            resolvedSymProfile.riskPerTradePct ??
            body.riskPerTradePct ??
            1.0
        );
        const counterTrendMode = String(
          item.counterTrendMode ||
            (resolvedSymProfile.marketRegimeFilter === "RANGE_SIDEWAYS_ONLY"
              ? "RANGE_NEUTRAL_ONLY"
              : resolvedSymProfile.allowCounterTrend === false
              ? "WITH_TREND_ONLY"
              : "BOTH")
        );
        const {
          preset: periodPreset,
          startDate,
          endDate,
        } = resolvePeriodDates(
          item.periodPreset ?? body.periodPreset,
          item.startDate,
          item.endDate
        );

        const rawStrategyName =
          selectedStrategy?.name ||
          String(
            item.strategyName || "HTF POI + mLTF Breaker (MSB) Reversal"
          );
        const strategyName = formatRunStrategyTitle(
          rawStrategyName,
          symbol,
          resolvedSymProfile.isOptimizedForSymbol
        );
        const strategyCode = String(
          item.strategyCode ||
            selectedStrategy?.strategyCode ||
            rawStrategyName
              .toUpperCase()
              .replace(/[^A-Z0-9]+/g, "_")
              .replace(/^_|_$/g, "")
              .slice(0, 36) ||
            "PA_HTF_BREAKER_CONFIRM"
        );
        const autoRunName = String(
          item.name ||
            `${strategyName} — ${symbol} (${executionTf}/${htfBiasTf} • ${periodPreset})`
        );

        const runData = {
            strategyId: selectedStrategy?.id || null,
            name: autoRunName,
            strategyCode,
            symbol,
            category: inferCategoryFromSymbol(
              symbol,
              item.category || body.category
            ),
            executionTf,
            htfBiasTf,
            startDate,
            endDate,
            strategyParams: {
              ...(item.strategyParams || {}),
              periodPreset,
              counterTrendMode,
              mltfTimeframe,
              isOptimizedForSymbol: resolvedSymProfile.isOptimizedForSymbol,
            },
            initialCapital,
            riskPerTradePct,
            feePct: Number(item.feePct ?? 0.04),
            slippagePct: Number(item.slippagePct ?? 0.02),
            finalCapital: initialCapital,
            notes: item.notes ? String(item.notes) : null,
            attachments: Array.isArray(item.attachments)
              ? item.attachments.map(String)
              : [],
        };
        const createdRun = dryRun
          ? { id: `DRY_RUN_${i + 1}`, ...runData }
          : await prisma.backtestRun.create({ data: runData });

        createdRuns.push(createdRun);
        promptItems.push({
          runId: createdRun.id,
          runName: createdRun.name,
          symbol: createdRun.symbol,
          executionTf: createdRun.executionTf,
          htfBiasTf: createdRun.htfBiasTf || "4h",
          mltfTimeframe,
          periodPreset,
          startDate: createdRun.startDate,
          endDate: createdRun.endDate,
          initialCapital: createdRun.initialCapital,
          riskPerTradePct: createdRun.riskPerTradePct,
          counterTrendMode,
          strategyName,
          strategyCode: createdRun.strategyCode,
          marketRegimeFilter: resolvedSymProfile.marketRegimeFilter,
          confirmationRequirement: resolvedSymProfile.confirmationRequirement,
          counterTrendRiskMultiplier:
            resolvedSymProfile.counterTrendRiskMultiplier,
          scalingRuleJson: resolvedSymProfile.scalingRuleJson,
          partialTpRuleJson: resolvedSymProfile.partialTpRuleJson,
          entryRules: "Bring your own entry rules.",
          exitRules: "Bring your own exit rules.",
          allowCounterTrend: resolvedSymProfile.allowCounterTrend,
        });
      }

      const prompts = promptItems.map((item) => buildTaBacktestPrompt(item));
      const start = dispatchToTaBot && !dryRun;
      if (start) {
        for (let i = 0; i < createdRuns.length; i++) {
          const key = backtestJobKey(createdRuns[i].id);
          reserveJobs([key], startedAt);
          reservedKeys.push(key);
          await startBacktestJob(createdRuns[i].id, prompts[i], startedAt);
        }
      }

      return NextResponse.json({
        success: true,
        batch: true,
        count: createdRuns.length,
        runs: createdRuns,
        runIds: createdRuns.map((r) => r.id),
        jobKeys: reservedKeys,
        dispatchedToAgent: "ta-bot",
        targetAgentId: TA_BOT_TARGET,
        wokenUp: start,
        ...runnerInfo("ta-bot", CLAUDE_MODEL_SONNET),
        ...(dryRun ? dryRunInfo("ta-bot", CLAUDE_MODEL_SONNET) : {}),
        dryRun,
        prompts,
      });
    }

    // 1. Dispatch an existing BacktestRun to TA Bot
    if (rawType === "dispatch_run" && body.runId) {
      const existingRun = await prisma.backtestRun.findUnique({
        where: { id: String(body.runId) },
        include: { strategy: true, trades: true },
      });
      if (!existingRun) {
        return NextResponse.json(
          { success: false, error: `BacktestRun not found: ${body.runId}` },
          { status: 404 }
        );
      }

      const strat =
        existingRun.strategy ||
        (await prisma.backtestStrategy.findFirst({
          orderBy: { createdAt: "asc" },
        }));

      const resolvedSymProfile = resolveStrategyProfileForSymbol(
        strat,
        existingRun.symbol
      );
      const paramsObj = (existingRun.strategyParams as Record<string, any>) || {};
      const periodPreset = String(paramsObj.periodPreset || "LAST_1Y");
      const formattedStrategyTitle = formatRunStrategyTitle(
        strat?.name || existingRun.strategyCode,
        existingRun.symbol,
        resolvedSymProfile.isOptimizedForSymbol
      );
      const syncedRunName = `${formattedStrategyTitle} — ${existingRun.symbol} (${existingRun.executionTf}/${existingRun.htfBiasTf || "4h"} • ${periodPreset})`;
      if (!dryRun) {
        const key = backtestJobKey(existingRun.id);
        if (reserveJobs([key], startedAt)) {
          return conflictResponse(
            "Bu backtest oturumu zaten çalışıyor.",
            "This backtest run is already being processed."
          );
        }
        reservedKeys.push(key);
      }
      const renamed = {
        where: { id: existingRun.id },
        data: {
          name: syncedRunName,
          strategyParams: {
            ...paramsObj,
            isOptimizedForSymbol: resolvedSymProfile.isOptimizedForSymbol,
          },
        },
        include: { strategy: true, trades: true },
      } as const;
      const refreshedRun = dryRun
        ? { ...existingRun, name: syncedRunName }
        : await prisma.backtestRun.update(renamed);

      const prompt = buildTaBacktestPrompt({
        runId: refreshedRun.id,
        runName: refreshedRun.name,
        symbol: refreshedRun.symbol,
        executionTf: refreshedRun.executionTf,
        htfBiasTf: refreshedRun.htfBiasTf || "4h",
        mltfTimeframe: strat?.mltfTimeframe || "15m",
        periodPreset,
        startDate: refreshedRun.startDate,
        endDate: refreshedRun.endDate,
        initialCapital: refreshedRun.initialCapital,
        riskPerTradePct: refreshedRun.riskPerTradePct,
        counterTrendMode: String(paramsObj.counterTrendMode || "BOTH"),
        strategyName: formattedStrategyTitle,
        strategyCode: strat?.strategyCode || refreshedRun.strategyCode,
        marketRegimeFilter: resolvedSymProfile.marketRegimeFilter,
        confirmationRequirement: resolvedSymProfile.confirmationRequirement,
        counterTrendRiskMultiplier:
          resolvedSymProfile.counterTrendRiskMultiplier,
        scalingRuleJson: resolvedSymProfile.scalingRuleJson,
        partialTpRuleJson: resolvedSymProfile.partialTpRuleJson,
        entryRules: "Bring your own entry rules.",
        exitRules: "Bring your own exit rules.",
        allowCounterTrend: resolvedSymProfile.allowCounterTrend,
      });

      if (!dryRun) {
        await startBacktestJob(refreshedRun.id, prompt, startedAt);
      }

      return NextResponse.json({
        success: true,
        ...refreshedRun,
        run: refreshedRun,
        jobKeys: reservedKeys,
        dispatchedToAgent: "ta-bot",
        targetAgentId: TA_BOT_TARGET,
        wokenUp: !dryRun,
        ...runnerInfo("ta-bot", CLAUDE_MODEL_SONNET),
        ...(dryRun ? dryRunInfo("ta-bot", CLAUDE_MODEL_SONNET) : {}),
        dryRun,
        prompt,
      });
    }

    // 1b. Dispatch BacktestRun and/or BacktestStrategy to TA Optimizer (`dispatch_optimizer`)
    if (rawType === "dispatch_optimizer") {
      const existingRun = body.runId
        ? await prisma.backtestRun.findUnique({
            where: { id: String(body.runId) },
            include: { strategy: true, trades: true },
          })
        : null;

      const strat =
        existingRun?.strategy ||
        (body.strategyId
          ? await prisma.backtestStrategy.findUnique({
              where: { id: String(body.strategyId) },
            })
          : null) ||
        (await prisma.backtestStrategy.findFirst({
          orderBy: { createdAt: "asc" },
        }));

      if (!existingRun && !strat) {
        return NextResponse.json(
          {
            success: false,
            error: "Neither BacktestRun nor BacktestStrategy found for optimizer dispatch",
          },
          { status: 404 }
        );
      }

      const tradesList = existingRun?.trades || [];
      const targetSymbol = String(
        body.symbol || existingRun?.symbol || "BTCUSDT"
      )
        .toUpperCase()
        .trim();
      const prompt = buildTaOptimizerPrompt({
        run: existingRun,
        strategy: strat,
        trades: tradesList,
        targetSymbol,
      });

      if (!dryRun) {
        const key = optimizerJobKey(strat?.id || "none", targetSymbol);
        if (reserveJobs([key], startedAt)) {
          return conflictResponse(
            `${targetSymbol} için bu stratejinin optimizasyonu zaten çalışıyor.`,
            `An optimization for this strategy on ${targetSymbol} is already running.`
          );
        }
        reservedKeys.push(key);
        const scratchDir = scratchDirFor(`opt-${targetSymbol}`, startedAt);
        startJob({
          key,
          startedAt,
          agent: "ta-optimizer",
          model: CLAUDE_MODEL_SONNET,
          prompt: buildClaudePrompt(prompt, scratchDir),
          scratchDir,
          workerId: `opt-${targetSymbol}`,
          timeoutMs: LONG_JOB_TIMEOUT_MS,
          verify: ({ exitCode, isError }) => exitCode === 0 && !isError,
        });
      }

      return NextResponse.json({
        success: true,
        run: existingRun,
        strategy: strat,
        jobKeys: reservedKeys,
        dispatchedToAgent: "ta-optimizer",
        targetAgentId: OPTIMIZER_TARGET,
        wokenUp: !dryRun,
        ...runnerInfo("ta-optimizer", CLAUDE_MODEL_SONNET),
        ...(dryRun ? dryRunInfo("ta-optimizer", CLAUDE_MODEL_SONNET) : {}),
        dryRun,
        prompt,
      });
    }

    // dryRun: aşağıdaki kayıt türleri hiçbir şey yazmaz
    const createsRunOnly =
      !rawType || rawType === "run" || rawType === "backtestrun";
    if (dryRun && !createsRunOnly) {
      return NextResponse.json({ success: true, dryRun: true });
    }

    // 2. Strategy creation
    if (
      rawType === "strategy" ||
      rawType === "backteststrategy" ||
      (!rawType &&
        (body.entryRules !== undefined ||
          body.exitRules !== undefined ||
          body.ltfTimeframe !== undefined) &&
        !body.symbol &&
        !body.runId)
    ) {
      const strategyName = String(body.name || "Custom PA Strategy");
      const strategyCode = String(
        body.strategyCode ||
          strategyName
            .toUpperCase()
            .replace(/[^A-Z0-9]+/g, "_")
            .replace(/^_|_$/g, "")
            .slice(0, 36) ||
          "PA_CUSTOM"
      );
      const strategy = await prisma.backtestStrategy.create({
        data: {
          name: strategyName,
          strategyCode,
          type: String(body.strategyType || body.typeName || "NATIVE_PA"),
          htfTimeframe: String(body.htfTimeframe || "4h"),
          ltfTimeframe: String(body.ltfTimeframe || "1h"),
          mltfTimeframe: String(body.mltfTimeframe || "15m"),
          marketRegimeFilter: String(body.marketRegimeFilter || "ALL"),
          confirmationRequirement: String(
            body.confirmationRequirement || "MANDATORY_LTF_CONFIRMATION"
          ),
          entryRules: "Bring your own entry rules.",
          exitRules: "Bring your own exit rules.",
          riskPerTradePct: Number(body.riskPerTradePct ?? 1.0),
          counterTrendRiskMultiplier: Number(
            body.counterTrendRiskMultiplier ?? 0.5
          ),
          allowCounterTrend:
            body.allowCounterTrend !== undefined
              ? Boolean(body.allowCounterTrend)
              : true,
          scalingRuleJson: body.scalingRuleJson ?? undefined,
          partialTpRuleJson: body.partialTpRuleJson ?? undefined,
          pineScriptId: body.pineScriptId ? String(body.pineScriptId) : null,
          tags: Array.isArray(body.tags) ? body.tags.map(String) : [],
        },
      });
      return NextResponse.json({
        success: true,
        ...strategy,
        strategy,
      });
    }

    // 3. MarketDataSync inventory creation/upsert
    if (
      rawType === "marketdatasync" ||
      rawType === "market_data_sync" ||
      rawType === "sync"
    ) {
      const symbol = String(body.symbol || "BTCUSDT")
        .toUpperCase()
        .trim();
      const timeframe = String(body.timeframe || "15m").trim();
      const source = String(body.source || "BINANCE_SPOT")
        .toUpperCase()
        .trim();
      const syncRecord = await prisma.marketDataSync.upsert({
        where: {
          symbol_timeframe_source: { symbol, timeframe, source },
        },
        update: {
          category: String(body.category || "CRYPTO"),
          totalCandles: Number(body.totalCandles ?? 0),
          firstCandleTime: body.firstCandleTime
            ? new Date(body.firstCandleTime)
            : null,
          lastCandleTime: body.lastCandleTime
            ? new Date(body.lastCandleTime)
            : null,
          lastSyncedAt: body.lastSyncedAt ? new Date(body.lastSyncedAt) : null,
        },
        create: {
          symbol,
          source,
          category: String(body.category || "CRYPTO"),
          timeframe,
          totalCandles: Number(body.totalCandles ?? 0),
          firstCandleTime: body.firstCandleTime
            ? new Date(body.firstCandleTime)
            : null,
          lastCandleTime: body.lastCandleTime
            ? new Date(body.lastCandleTime)
            : null,
          lastSyncedAt: body.lastSyncedAt ? new Date(body.lastSyncedAt) : null,
        },
      });
      return NextResponse.json({
        success: true,
        ...syncRecord,
        marketDataSync: syncRecord,
      });
    }

    // 4. Trade creation on an existing BacktestRun (when runId is provided)
    if (
      rawType === "trade" ||
      rawType === "backtesttrade" ||
      (Boolean(body.runId) && !body.name && rawType !== "run")
    ) {
      const runId = String(body.runId);
      const parentRun = await prisma.backtestRun.findUnique({
        where: { id: runId },
        include: { _count: { select: { trades: true } } },
      });
      if (!parentRun) {
        return NextResponse.json(
          { success: false, error: `BacktestRun not found: ${runId}` },
          { status: 404 }
        );
      }

      if (Array.isArray(body.trades) && body.trades.length > 0) {
        const startIdx = (parentRun._count?.trades ?? 0) + 1;
        const createdTrades = [];
        for (let i = 0; i < body.trades.length; i++) {
          const payload = buildTradeCreatePayload(
            body.trades[i],
            startIdx + i,
            parentRun.initialCapital,
            parentRun.riskPerTradePct
          );
          const t = await prisma.backtestTrade.create({
            data: {
              runId,
              ...payload,
            },
          });
          createdTrades.push(t);
        }
        const updatedRun = await recalculateBacktestRun(runId);
        return NextResponse.json({
          success: true,
          ...(updatedRun || {}),
          run: updatedRun,
          trades: updatedRun?.trades || createdTrades,
          createdTrades,
        });
      }

      const nextIndex = (parentRun._count?.trades ?? 0) + 1;
      const tradeData = buildTradeCreatePayload(
        body,
        nextIndex,
        parentRun.initialCapital,
        parentRun.riskPerTradePct
      );
      const createdTrade = await prisma.backtestTrade.create({
        data: {
          runId,
          ...tradeData,
        },
      });

      const updatedRun = await recalculateBacktestRun(runId);

      return NextResponse.json({
        success: true,
        ...createdTrade,
        trade: createdTrade,
        run: updatedRun,
        trades: updatedRun?.trades || [createdTrade],
      });
    }

    // 5. Default: BacktestRun creation (supports strategyId from DB + TA Bot prompt dispatch)
    const selectedStrategy = body.strategyId
      ? await prisma.backtestStrategy.findUnique({
          where: { id: String(body.strategyId) },
        })
      : await prisma.backtestStrategy.findFirst({
          orderBy: { createdAt: "asc" },
        });

    const symbol = String(body.symbol || "BTCUSDT")
      .toUpperCase()
      .trim();
    const resolvedSymProfile = resolveStrategyProfileForSymbol(
      selectedStrategy,
      symbol
    );
    const executionTf = String(
      body.executionTf || selectedStrategy?.ltfTimeframe || "1h"
    );
    const htfBiasTf = String(
      body.htfBiasTf || selectedStrategy?.htfTimeframe || "4h"
    );
    const mltfTimeframe = String(
      body.mltfTimeframe || selectedStrategy?.mltfTimeframe || "15m"
    );
    const initialCapital = Number(body.initialCapital ?? 10000);
    const riskPerTradePct = Number(
      body.riskPerTradePct ?? resolvedSymProfile.riskPerTradePct ?? 1.0
    );
    const counterTrendMode = String(
      body.counterTrendMode ||
        (resolvedSymProfile.marketRegimeFilter === "RANGE_SIDEWAYS_ONLY"
          ? "RANGE_NEUTRAL_ONLY"
          : resolvedSymProfile.allowCounterTrend === false
          ? "WITH_TREND_ONLY"
          : "BOTH")
    );
    const { preset: periodPreset, startDate, endDate } = resolvePeriodDates(
      body.periodPreset,
      body.startDate,
      body.endDate
    );

    const rawStrategyName =
      selectedStrategy?.name ||
      String(body.strategyName || "HTF POI + mLTF Breaker (MSB) Reversal");
    const strategyName = formatRunStrategyTitle(
      rawStrategyName,
      symbol,
      resolvedSymProfile.isOptimizedForSymbol
    );
    const strategyCode = String(
      body.strategyCode ||
        selectedStrategy?.strategyCode ||
        rawStrategyName
          .toUpperCase()
          .replace(/[^A-Z0-9]+/g, "_")
          .replace(/^_|_$/g, "")
          .slice(0, 36) ||
        "PA_HTF_BREAKER_CONFIRM"
    );
    const autoRunName = String(
      body.name ||
        `${strategyName} — ${symbol} (${executionTf}/${htfBiasTf} • ${periodPreset})`
    );

    const runData = {
        strategyId: selectedStrategy?.id || null,
        name: autoRunName,
        strategyCode,
        symbol,
        category: inferCategoryFromSymbol(symbol, body.category),
        executionTf,
        htfBiasTf,
        startDate,
        endDate,
        strategyParams: {
          ...(body.strategyParams || {}),
          periodPreset,
          counterTrendMode,
          mltfTimeframe,
          isOptimizedForSymbol: resolvedSymProfile.isOptimizedForSymbol,
        },
        initialCapital,
        riskPerTradePct,
        feePct: Number(body.feePct ?? 0.04),
        slippagePct: Number(body.slippagePct ?? 0.02),
        finalCapital: initialCapital,
        notes: body.notes ? String(body.notes) : null,
        attachments: Array.isArray(body.attachments)
          ? body.attachments.map(String)
          : [],
    };
    const createdRun = dryRun
      ? { id: "DRY_RUN", ...runData }
      : await prisma.backtestRun.create({ data: runData });

    if (!dryRun && Array.isArray(body.trades) && body.trades.length > 0) {
      for (let i = 0; i < body.trades.length; i++) {
        const tradePayload = buildTradeCreatePayload(
          body.trades[i],
          i + 1,
          initialCapital,
          riskPerTradePct
        );
        await prisma.backtestTrade.create({
          data: {
            runId: createdRun.id,
            ...tradePayload,
          },
        });
      }
    }

    const updatedRun = dryRun
      ? null
      : await recalculateBacktestRun(createdRun.id);
    const finalRun = updatedRun || createdRun;

    const prompt = buildTaBacktestPrompt({
      runId: finalRun.id,
      runName: finalRun.name,
      symbol: finalRun.symbol,
      executionTf: finalRun.executionTf,
      htfBiasTf: finalRun.htfBiasTf || "4h",
      mltfTimeframe,
      periodPreset,
      startDate: finalRun.startDate,
      endDate: finalRun.endDate,
      initialCapital: finalRun.initialCapital,
      riskPerTradePct: finalRun.riskPerTradePct,
      counterTrendMode,
      strategyName,
      strategyCode: finalRun.strategyCode,
      marketRegimeFilter: resolvedSymProfile.marketRegimeFilter,
      confirmationRequirement: resolvedSymProfile.confirmationRequirement,
      counterTrendRiskMultiplier:
        resolvedSymProfile.counterTrendRiskMultiplier,
      scalingRuleJson: resolvedSymProfile.scalingRuleJson,
      partialTpRuleJson: resolvedSymProfile.partialTpRuleJson,
      entryRules: "Bring your own entry rules.",
      exitRules: "Bring your own exit rules.",
      allowCounterTrend: resolvedSymProfile.allowCounterTrend,
    });

    const start = dispatchToTaBot && !dryRun;
    if (start) {
      const key = backtestJobKey(finalRun.id);
      reserveJobs([key], startedAt);
      reservedKeys.push(key);
      await startBacktestJob(finalRun.id, prompt, startedAt);
    }

    return NextResponse.json({
      success: true,
      ...finalRun,
      run: finalRun,
      trades: updatedRun?.trades || [],
      jobKeys: reservedKeys,
      dispatchedToAgent: "ta-bot",
      targetAgentId: TA_BOT_TARGET,
      wokenUp: start,
      ...runnerInfo("ta-bot", CLAUDE_MODEL_SONNET),
      ...(dryRun ? dryRunInfo("ta-bot", CLAUDE_MODEL_SONNET) : {}),
      dryRun,
      prompt,
    });
  } catch (error: any) {
    releaseJobs(reservedKeys, startedAt);
    console.error("POST /api/backtests error:", error);
    return NextResponse.json(
      {
        success: false,
        error: error?.message || "Failed to create backtest record",
      },
      { status: 500 }
    );
  }
}

export async function PUT(request: NextRequest) {
  try {
    const body = await request.json();
    const rawType = String(body.type || body.entity || "")
      .toLowerCase()
      .trim();
    const id = String(
      body.id || body.tradeId || body.runId || body.strategyId || ""
    );

    if (!id && !body.strategyCode) {
      return NextResponse.json(
        { success: false, error: "Record id or strategyCode is required" },
        { status: 400 }
      );
    }

    // 0. Strategy update (supports Per-Symbol Isolated Optimization via symbolOverrides)
    const existingStrategy =
      rawType === "strategy" ||
      rawType === "backteststrategy" ||
      (!rawType && body.strategyId)
        ? id
          ? await prisma.backtestStrategy.findUnique({ where: { id } })
          : body.strategyCode
          ? await prisma.backtestStrategy.findFirst({
              where: { strategyCode: String(body.strategyCode) },
            })
          : null
        : null;

    if (existingStrategy) {
      const targetSymbol = body.symbol
        ? String(body.symbol).toUpperCase().trim()
        : null;
      const existingPartial = (existingStrategy.partialTpRuleJson ||
        {}) as Record<string, any>;
      const existingOverrides =
        existingPartial.symbolOverrides &&
        typeof existingPartial.symbolOverrides === "object"
          ? { ...(existingPartial.symbolOverrides as Record<string, any>) }
          : {};

      let nextPartialTpRuleJson: Record<string, any> = {
        ...existingPartial,
        ...(body.partialTpRuleJson && typeof body.partialTpRuleJson === "object"
          ? body.partialTpRuleJson
          : {}),
      };

      let nextTags = Array.isArray(body.tags)
        ? body.tags.map(String)
        : [...(existingStrategy.tags || [])];
      let nextName =
        body.name !== undefined ? String(body.name) : existingStrategy.name;

      if (targetSymbol) {
        const prevSymCfg =
          existingOverrides[targetSymbol] &&
          typeof existingOverrides[targetSymbol] === "object"
            ? existingOverrides[targetSymbol]
            : {};
        const incomingSymCfg =
          body.symbolOverride && typeof body.symbolOverride === "object"
            ? body.symbolOverride
            : body.partialTpRuleJson &&
              typeof body.partialTpRuleJson === "object"
            ? body.partialTpRuleJson
            : {};

        existingOverrides[targetSymbol] = {
          ...prevSymCfg,
          ...incomingSymCfg,
          optimized: true,
          symbol: targetSymbol,
          optimizedAt: new Date().toISOString(),
          marketRegimeFilter: String(
            body.marketRegimeFilter ??
              incomingSymCfg.marketRegimeFilter ??
              prevSymCfg.marketRegimeFilter ??
              existingStrategy.marketRegimeFilter
          ),
          confirmationRequirement: String(
            body.confirmationRequirement ??
              incomingSymCfg.confirmationRequirement ??
              prevSymCfg.confirmationRequirement ??
              existingStrategy.confirmationRequirement
          ),
          allowCounterTrend:
            body.allowCounterTrend !== undefined
              ? Boolean(body.allowCounterTrend)
              : incomingSymCfg.allowCounterTrend !== undefined
              ? Boolean(incomingSymCfg.allowCounterTrend)
              : prevSymCfg.allowCounterTrend !== undefined
              ? Boolean(prevSymCfg.allowCounterTrend)
              : existingStrategy.allowCounterTrend,
          counterTrendRiskMultiplier: Number(
            body.counterTrendRiskMultiplier ??
              incomingSymCfg.counterTrendRiskMultiplier ??
              prevSymCfg.counterTrendRiskMultiplier ??
              existingStrategy.counterTrendRiskMultiplier
          ),
          riskPerTradePct: Number(
            body.riskPerTradePct ??
              incomingSymCfg.riskPerTradePct ??
              prevSymCfg.riskPerTradePct ??
              existingStrategy.riskPerTradePct
          ),
          entryRules: "Bring your own entry rules.",
          exitRules: "Bring your own exit rules.",
          scalingRuleJson:
            body.scalingRuleJson !== undefined
              ? body.scalingRuleJson
              : incomingSymCfg.scalingRuleJson !== undefined
              ? incomingSymCfg.scalingRuleJson
              : prevSymCfg.scalingRuleJson !== undefined
              ? prevSymCfg.scalingRuleJson
              : existingStrategy.scalingRuleJson,
        };

        const optSyms = Object.keys(existingOverrides).filter(
          (k) => existingOverrides[k]?.optimized !== false
        );
        nextPartialTpRuleJson = {
          ...existingPartial,
          optimizedSymbols: optSyms,
          symbolOverrides: existingOverrides,
        };
        nextTags = Array.from(
          new Set([...nextTags, ...optSyms.map((s) => `OPT:${s}`)])
        );
        if (body.name === undefined) {
          const baseName = existingStrategy.name
            .replace(/\s*\(Optimized(?::[^)]*)?\)\s*$/i, "")
            .trim();
          nextName = `${baseName} (Optimized: ${optSyms.join(", ")})`;
        }
      }

      const updateTopLevel = !targetSymbol || targetSymbol === "BTCUSDT";
      const updatedStrategy = await prisma.backtestStrategy.update({
        where: { id: existingStrategy.id },
        data: {
          name: nextName,
          ...(body.htfTimeframe !== undefined
            ? { htfTimeframe: String(body.htfTimeframe) }
            : {}),
          ...(body.ltfTimeframe !== undefined
            ? { ltfTimeframe: String(body.ltfTimeframe) }
            : {}),
          ...(body.mltfTimeframe !== undefined
            ? { mltfTimeframe: String(body.mltfTimeframe) }
            : {}),
          ...(updateTopLevel && body.marketRegimeFilter !== undefined
            ? { marketRegimeFilter: String(body.marketRegimeFilter) }
            : {}),
          ...(updateTopLevel && body.confirmationRequirement !== undefined
            ? {
                confirmationRequirement: String(body.confirmationRequirement),
              }
            : {}),
          ...(updateTopLevel && body.entryRules !== undefined
            ? { entryRules: "Bring your own entry rules." }
            : {}),
          ...(updateTopLevel && body.exitRules !== undefined
            ? { exitRules: "Bring your own exit rules." }
            : {}),
          ...(updateTopLevel && body.riskPerTradePct !== undefined
            ? { riskPerTradePct: Number(body.riskPerTradePct) }
            : {}),
          ...(updateTopLevel && body.counterTrendRiskMultiplier !== undefined
            ? {
                counterTrendRiskMultiplier: Number(
                  body.counterTrendRiskMultiplier
                ),
              }
            : {}),
          ...(updateTopLevel && body.allowCounterTrend !== undefined
            ? { allowCounterTrend: Boolean(body.allowCounterTrend) }
            : {}),
          ...(updateTopLevel && body.scalingRuleJson !== undefined
            ? { scalingRuleJson: body.scalingRuleJson }
            : {}),
          partialTpRuleJson: nextPartialTpRuleJson,
          tags: nextTags,
        },
      });

      return NextResponse.json({
        success: true,
        ...updatedStrategy,
        strategy: updatedStrategy,
      });
    }

    const existingTrade =
      rawType === "run"
        ? null
        : await prisma.backtestTrade.findUnique({ where: { id } });

    if (existingTrade) {
      const direction = String(body.direction ?? existingTrade.direction)
        .toUpperCase()
        .trim();
      const marketTrend = String(body.marketTrend ?? existingTrade.marketTrend)
        .toUpperCase()
        .trim();
      const trendAlignment = computeTrendAlignment(marketTrend, direction);
      const realizedR =
        body.realizedR !== undefined
          ? Number(body.realizedR)
          : existingTrade.realizedR;

      const updatedTrade = await prisma.backtestTrade.update({
        where: { id },
        data: {
          direction,
          marketTrend,
          htfTrend:
            body.htfTrend !== undefined
              ? body.htfTrend
              : existingTrade.htfTrend,
          trendAlignment,
          realizedR,
          outcome:
            body.outcome ??
            (realizedR > 0 ? "WIN" : realizedR < 0 ? "LOSS" : "BE"),
          exitReason: body.exitReason ?? existingTrade.exitReason,
          confirmationType:
            body.confirmationType !== undefined
              ? String(body.confirmationType).toUpperCase().trim()
              : existingTrade.confirmationType,
          entryMode:
            body.entryMode !== undefined
              ? String(body.entryMode).toUpperCase().trim()
              : existingTrade.entryMode,
          htfPoiType:
            body.htfPoiType !== undefined
              ? body.htfPoiType
              : existingTrade.htfPoiType,
          rangeQuarter:
            body.rangeQuarter !== undefined
              ? body.rangeQuarter
              : existingTrade.rangeQuarter,
          retracementMode:
            body.retracementMode !== undefined
              ? body.retracementMode
              : existingTrade.retracementMode,
          msbBreakType:
            body.msbBreakType !== undefined
              ? body.msbBreakType
              : existingTrade.msbBreakType,
          entryPrice:
            body.entryPrice !== undefined
              ? Number(body.entryPrice)
              : existingTrade.entryPrice,
          slPrice:
            body.slPrice !== undefined
              ? Number(body.slPrice)
              : existingTrade.slPrice,
          tpPrice:
            body.tpPrice !== undefined
              ? Number(body.tpPrice)
              : existingTrade.tpPrice,
          tp1Price:
            body.tp1Price !== undefined
              ? parseOptionalNumber(body.tp1Price)
              : existingTrade.tp1Price,
          tp2Price:
            body.tp2Price !== undefined
              ? parseOptionalNumber(body.tp2Price)
              : existingTrade.tp2Price,
          tp3Price:
            body.tp3Price !== undefined
              ? parseOptionalNumber(body.tp3Price)
              : existingTrade.tp3Price,
          exitPrice:
            body.exitPrice !== undefined
              ? Number(body.exitPrice)
              : existingTrade.exitPrice,
          plannedRR:
            body.plannedRR !== undefined
              ? Number(body.plannedRR)
              : existingTrade.plannedRR,
          maeR:
            body.maeR !== undefined
              ? parseOptionalNumber(body.maeR)
              : existingTrade.maeR,
          mfeR:
            body.mfeR !== undefined
              ? parseOptionalNumber(body.mfeR)
              : existingTrade.mfeR,
          setupGrade: body.setupGrade ?? existingTrade.setupGrade,
          mistakeTag: body.mistakeTag ?? existingTrade.mistakeTag,
          triggerRule: body.triggerRule ?? existingTrade.triggerRule,
          note: body.note !== undefined ? body.note : existingTrade.note,
        },
      });

      const updatedRun = await recalculateBacktestRun(existingTrade.runId);
      return NextResponse.json({
        success: true,
        ...updatedTrade,
        trade: updatedTrade,
        run: updatedRun,
      });
    }

    await prisma.backtestRun.update({
      where: { id },
      data: {
        ...(body.name !== undefined ? { name: String(body.name) } : {}),
        ...(body.symbol !== undefined
          ? { symbol: String(body.symbol).toUpperCase().trim() }
          : {}),
        ...(body.strategyCode !== undefined
          ? { strategyCode: String(body.strategyCode) }
          : {}),
        ...(body.executionTf !== undefined
          ? { executionTf: String(body.executionTf) }
          : {}),
        ...(body.htfBiasTf !== undefined
          ? { htfBiasTf: String(body.htfBiasTf) }
          : {}),
        ...(body.initialCapital !== undefined
          ? { initialCapital: Number(body.initialCapital) }
          : {}),
        ...(body.riskPerTradePct !== undefined
          ? { riskPerTradePct: Number(body.riskPerTradePct) }
          : {}),
        ...(body.notes !== undefined ? { notes: body.notes } : {}),
      },
    });

    const recalculated = await recalculateBacktestRun(id);
    return NextResponse.json({
      success: true,
      ...(recalculated || {}),
      run: recalculated,
    });
  } catch (error: any) {
    console.error("PUT /api/backtests error:", error);
    return NextResponse.json(
      {
        success: false,
        error: error?.message || "Failed to update backtest record",
      },
      { status: 500 }
    );
  }
}

export async function DELETE(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const body = await request.json().catch(() => ({}));

    const id =
      searchParams.get("id") ||
      searchParams.get("runId") ||
      searchParams.get("tradeId") ||
      searchParams.get("strategyId") ||
      body.id ||
      body.runId ||
      body.tradeId ||
      body.strategyId;

    const rawType = String(
      searchParams.get("type") || body.type || body.entity || ""
    )
      .toLowerCase()
      .trim();

    if (!id) {
      return NextResponse.json(
        { success: false, error: "id is required for DELETE /api/backtests" },
        { status: 400 }
      );
    }

    if (rawType === "trade" || rawType === "backtesttrade") {
      const existingTrade = await prisma.backtestTrade.findUnique({
        where: { id: String(id) },
      });
      if (!existingTrade) {
        return NextResponse.json(
          { success: false, error: "Trade not found" },
          { status: 404 }
        );
      }
      await prisma.backtestTrade.delete({ where: { id: String(id) } });
      const updatedRun = await recalculateBacktestRun(existingTrade.runId);
      return NextResponse.json({
        success: true,
        deletedType: "trade",
        deletedId: id,
        run: updatedRun,
      });
    }

    if (rawType === "strategy" || rawType === "backteststrategy") {
      await prisma.backtestStrategy.delete({ where: { id: String(id) } });
      return NextResponse.json({
        success: true,
        deletedType: "strategy",
        deletedId: id,
      });
    }

    if (rawType === "marketdatasync" || rawType === "sync") {
      await prisma.marketDataSync.delete({ where: { id: String(id) } });
      return NextResponse.json({
        success: true,
        deletedType: "marketDataSync",
        deletedId: id,
      });
    }

    if (rawType === "run" || rawType === "backtestrun") {
      await prisma.backtestRun.delete({ where: { id: String(id) } });
      return NextResponse.json({
        success: true,
        deletedType: "run",
        deletedId: id,
      });
    }

    const tradeMatch = await prisma.backtestTrade.findUnique({
      where: { id: String(id) },
    });
    if (tradeMatch) {
      await prisma.backtestTrade.delete({ where: { id: String(id) } });
      const updatedRun = await recalculateBacktestRun(tradeMatch.runId);
      return NextResponse.json({
        success: true,
        deletedType: "trade",
        deletedId: id,
        run: updatedRun,
      });
    }

    const runMatch = await prisma.backtestRun.findUnique({
      where: { id: String(id) },
    });
    if (runMatch) {
      await prisma.backtestRun.delete({ where: { id: String(id) } });
      return NextResponse.json({
        success: true,
        deletedType: "run",
        deletedId: id,
      });
    }

    const stratMatch = await prisma.backtestStrategy.findUnique({
      where: { id: String(id) },
    });
    if (stratMatch) {
      await prisma.backtestStrategy.delete({ where: { id: String(id) } });
      return NextResponse.json({
        success: true,
        deletedType: "strategy",
        deletedId: id,
      });
    }

    const syncMatch = await prisma.marketDataSync.findUnique({
      where: { id: String(id) },
    });
    if (syncMatch) {
      await prisma.marketDataSync.delete({ where: { id: String(id) } });
      return NextResponse.json({
        success: true,
        deletedType: "marketDataSync",
        deletedId: id,
      });
    }

    return NextResponse.json(
      { success: false, error: `No backtest record found with id: ${id}` },
      { status: 404 }
    );
  } catch (error: any) {
    console.error("DELETE /api/backtests error:", error);
    return NextResponse.json(
      {
        success: false,
        error: error?.message || "Failed to delete backtest record",
      },
      { status: 500 }
    );
  }
}
