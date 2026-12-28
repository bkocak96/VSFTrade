"use client";

import * as LightweightCharts from "lightweight-charts";
import type {
  IChartApi,
  ISeriesApi,
  UTCTimestamp,
} from "lightweight-charts";

import { themeSeries, toDarkColor, toDarkOptions } from "@/lib/vsf-chart-dark";

export interface VsfRunnerCandle {
  time: number;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
  isClosed: boolean;
}

export interface VsfRunnerOnChainRow {
  time: number;
  date: string;
  priceUsd: number | null;
  marketCapUsd: number | null;
  mvrv: number | null;
  realizedCapUsd: number | null;
  supply: number | null;
  transferVolNtv: number | null;
}

export interface VsfRunnerTaBotSnapshot {
  id: string;
  ticker: string;
  category: string;
  timeframe: string;
  reportMode: string;
  reportDate: string;
  spotPrice: number;
  bias?: string | null;
  invalidationPrice?: number | null;
  zones: Array<Record<string, unknown>>;
  levels: Array<Record<string, unknown>>;
}

export interface LegendEntry {
  label: string;
  color: string;
  scope?: "main" | "pane";
}

export interface MountedVsfScriptHandle {
  scriptId: string;
  legendEntries?: LegendEntry[];
  destroy: () => void;
}

export interface VsfScriptRunContext {
  chart: IChartApi;
  candleSeries: ISeriesApi<"Candlestick">;
  isDark?: boolean;
  chartCandles: VsfRunnerCandle[];
  timeframe: string;
  symbol?: string;
  getCandlesForTimeframe: (tf: string) => Promise<VsfRunnerCandle[]>;
  getOnChainMetrics?: (asset: string) => Promise<VsfRunnerOnChainRow[]>;
  getTaBotLevels?: (
    symbol: string,
    timeframe: string
  ) => Promise<VsfRunnerTaBotSnapshot | null>;
}

/**
 * Evaluates a server-transpiled CommonJS VSF Engine Script in the browser,
 * injecting the live `lightweight-charts` v5 module so any indicator/overlay
 * using LineSeries, AreaSeries, HistogramSeries, or ISeriesPrimitive executes natively.
 */
function evaluateCompiledModule(
  compiledCode: string
): Record<string, unknown> {
  const moduleObj: { exports: Record<string, unknown> } = { exports: {} };

  const customRequire = (specifier: string) => {
    if (specifier === "lightweight-charts") {
      return LightweightCharts;
    }
    throw new Error(
      `Unsupported import "${specifier}" in VSF Engine script. Supported: "lightweight-charts".`
    );
  };

  const fn = new Function(
    "exports",
    "require",
    "module",
    compiledCode
  );
  fn(moduleObj.exports, customRequire, moduleObj);
  return moduleObj.exports;
}

function getParamNames(fn: (...args: unknown[]) => unknown): string[] {
  const src = fn.toString();
  const match = src.match(/^[^(]*\(([^)]*)\)/);
  if (!match || !match[1]) return [];
  return match[1]
    .split(",")
    .map((p) => p.replace(/=.*$/, "").trim().toLowerCase());
}

/**
 * Global registry: series instance -> owning VSF script title.
 * Used by the branded screenshot exporter to label every indicator pane.
 */
const seriesScriptTitleRegistry = new WeakMap<object, string>();
const paneScriptTitleRegistry = new WeakMap<object, string>();

export function getSeriesScriptTitle(series: unknown): string | null {
  if (!series || typeof series !== "object") return null;
  return seriesScriptTitleRegistry.get(series as object) ?? null;
}

export function getPaneScriptTitle(pane: unknown): string | null {
  if (!pane || typeof pane !== "object") return null;
  return paneScriptTitleRegistry.get(pane as object) ?? null;
}

function cleanScriptTitle(label: string): string {
  return label.replace(/^VSF\s*[—–-]\s*/i, "").trim() || label;
}

/**
 * Wraps the lightweight-charts v5 IChartApi so that:
 * 1. Any indicator/overlay series added to the main price scale (pane 0, right scale)
 *    never stretches vertical auto-scaling ("Scale price chart only").
 * 2. Named main-pane overlay series (e.g. Terminal, CVDD Ext, Shifted, Realized, CVDD)
 *    and dedicated lower panes (via `chart.addPane()`) are collected into `legendEntries`
 *    so the UI can render them cleanly above the chart (instead of overlapping inside the canvas).
 */
function createPriceOnlyAutoscaleChartProxy(
  chart: IChartApi,
  scriptTitle: string,
  isDark = false
): { proxiedChart: IChartApi; getLegendEntries: () => LegendEntry[] } {
  const legendEntries: LegendEntry[] = [];
  const seenLabels = new Set<string>();

  const pushEntry = (label: string, color: string, scope: "main" | "pane") => {
    const clean = label.trim();
    if (!clean || seenLabels.has(clean)) return;
    seenLabels.add(clean);
    legendEntries.push({ label: clean, color, scope });
  };

  const proxiedChart = new Proxy(chart, {
    get(target, prop) {
      if (prop === "addSeries") {
        return (
          definition: unknown,
          options?: Record<string, unknown>,
          paneIndex?: number
        ) => {
          const opts: Record<string, unknown> = isDark
            ? toDarkOptions({ ...(options || {}) })
            : { ...(options || {}) };
          const priceScaleId = opts.priceScaleId;
          const isMainPriceScale =
            priceScaleId === undefined || priceScaleId === "right";
          const isSubPane = typeof paneIndex === "number" && paneIndex > 0;
          if (isMainPriceScale && !isSubPane) {
            opts.autoscaleInfoProvider = () => null;
            // US-170: indikatör etiketleri mum serisinin ondalığını kullanır
            opts.priceFormat ??= target.panes()[0]?.getSeries()[0]?.options().priceFormat;
          }
          const created = (
            target.addSeries as (
              def: unknown,
              o?: Record<string, unknown>,
              p?: number
            ) => unknown
          )(definition, opts, paneIndex);

          if (created && typeof created === "object") {
            seriesScriptTitleRegistry.set(created as object, scriptTitle);
          }

          if (!isSubPane && isMainPriceScale) {
            const seriesTitle =
              typeof opts.title === "string" ? opts.title.trim() : "";
            const seriesColor =
              typeof opts.color === "string"
                ? opts.color
                : typeof opts.topLineColor === "string"
                ? opts.topLineColor
                : isDark
                ? toDarkColor("#0C0F16")
                : "#0C0F16";
            if (seriesTitle) {
              pushEntry(seriesTitle, seriesColor, "main");
            }
          }

          if (isSubPane) {
            pushEntry(cleanScriptTitle(scriptTitle), "#1ECB85", "pane");
          }
          return created;
        };
      }
      if (prop === "addPane") {
        return (...args: unknown[]) => {
          const pane = (
            target.addPane as unknown as (
              ...a: unknown[]
            ) => Record<string, unknown>
          )(...args);
          if (!pane || typeof pane.addSeries !== "function") return pane;
          paneScriptTitleRegistry.set(pane as object, scriptTitle);
          const origAddSeries = (pane.addSeries as (...a: unknown[]) => unknown).bind(
            pane
          );
          let titleRecorded = false;
          // Wrap addSeries directly on the pane instance so `chart.panes().indexOf(pane)` stays exact on destroy()
          pane.addSeries = (...sArgs: unknown[]) => {
            const series = origAddSeries(
              ...(isDark ? [sArgs[0], toDarkOptions(sArgs[1]), ...sArgs.slice(2)] : sArgs)
            );
            if (series && typeof series === "object") {
              seriesScriptTitleRegistry.set(series as object, scriptTitle);
            }
            if (!titleRecorded) {
              titleRecorded = true;
              pushEntry(cleanScriptTitle(scriptTitle), "#1ECB85", "pane");
              try {
                (
                  pane.priceScale as (id: string) => {
                    applyOptions: (o: Record<string, unknown>) => void;
                  }
                )("right").applyOptions({
                  scaleMargins: { top: 0.2, bottom: 0.08 },
                });
              } catch {
                // non-fatal
              }
            }
            return series;
          };
          return pane;
        };
      }
      const value = Reflect.get(target, prop, target);
      return typeof value === "function" ? value.bind(target) : value;
    },
  });

  return {
    proxiedChart,
    getLegendEntries: () => [...legendEntries],
  };
}

/**
 * Mounts a compiled VSF Engine Script onto the active lightweight-charts v5 instance
 * and returns a clean `destroy()` handle.
 *
 * Supported export conventions:
 * 1. Any exported `attach*` function (e.g. `attachStocksLongTermMAs`, `attachVsfScript`, `attach`)
 *    - Automatically detects if the 3rd param expects `dailyCandles` or `weeklyCandles`
 *      and fetches the authoritative HTF series from PostgreSQL if needed.
 * 2. Fallback: exported `computeIndicator(candles, params)` returning `Array<{ time, value }>`
 *    - Automatically mounts a LineSeries using `defaultParams.color` / `lineWidth`.
 */
export async function mountCompiledVsfScript(
  scriptId: string,
  title: string,
  compiledCode: string,
  ctx: VsfScriptRunContext
): Promise<MountedVsfScriptHandle> {
  const exportsObj = evaluateCompiledModule(compiledCode);
  const { proxiedChart, getLegendEntries } =
    createPriceOnlyAutoscaleChartProxy(ctx.chart, title, ctx.isDark);
  const candleSeries = ctx.isDark ? themeSeries(ctx.candleSeries) : ctx.candleSeries;

  // Convention 1: Look for `attachVsfScript`, `attach`, or any `attach*` function
  const attachKey =
    typeof exportsObj.attachVsfScript === "function"
      ? "attachVsfScript"
      : typeof exportsObj.attach === "function"
      ? "attach"
      : Object.keys(exportsObj).find(
          (k) => k.startsWith("attach") && typeof exportsObj[k] === "function"
        );

  if (attachKey) {
    const attachFn = exportsObj[attachKey] as (
      ...args: unknown[]
    ) => { destroy?: () => void } | void;

    const paramNames = getParamNames(attachFn);
    const hasOnChainParam = paramNames.some(
      (p, idx) => idx >= 2 && p.includes("onchain")
    );
    const hasTaBotParam = paramNames.some(
      (p, idx) =>
        idx >= 2 &&
        (p.includes("tabot") || p.includes("talevel") || p.includes("levels"))
    );
    const hasExtendedParams =
      hasOnChainParam ||
      hasTaBotParam ||
      paramNames.some(
        (p, idx) =>
          idx >= 2 &&
          (p.includes("threeday") ||
            p.includes("3d") ||
            p.includes("symbol") ||
            p.includes("timeframe"))
      );

    let handle: { destroy?: () => void } | void;

    if (hasExtendedParams) {
      let onChainRows: VsfRunnerOnChainRow[] = [];
      if (hasOnChainParam) {
        const inferAsset = (): string => {
          const probe = `${attachKey} ${title}`.toUpperCase();
          if (probe.includes("ETH")) return "ETH";
          if (probe.includes("BTC")) return "BTC";
          const sym = (ctx.symbol || "BTCUSDT").toUpperCase();
          return sym.replace(/USDT$|USD$|USDC$|BUSD$/i, "") || "BTC";
        };

        const targetAsset = inferAsset();
        onChainRows = ctx.getOnChainMetrics
          ? await ctx.getOnChainMetrics(targetAsset)
          : [];
      }

      let taBotSnapshot: VsfRunnerTaBotSnapshot | null = null;
      if (hasTaBotParam && ctx.getTaBotLevels && ctx.symbol) {
        taBotSnapshot = await ctx.getTaBotLevels(ctx.symbol, ctx.timeframe);
      }

      const extraArgs: unknown[] = [];
      for (let i = 2; i < paramNames.length; i++) {
        const p = paramNames[i] || "";
        if (p.includes("onchain")) {
          extraArgs.push(onChainRows);
        } else if (
          p.includes("tabot") ||
          p.includes("talevel") ||
          p.includes("levels")
        ) {
          extraArgs.push(taBotSnapshot);
        } else if (p.includes("param") || p.includes("opt") || p.includes("cfg")) {
          extraArgs.push({});
        } else if (p.includes("symbol")) {
          extraArgs.push(ctx.symbol || "BTCUSDT");
        } else if (p.includes("timeframe")) {
          extraArgs.push(ctx.timeframe);
        } else if (p.includes("threeday") || p.includes("3d")) {
          extraArgs.push(
            ctx.timeframe === "3d"
              ? ctx.chartCandles
              : await ctx.getCandlesForTimeframe("3d")
          );
        } else if (p.includes("weekly")) {
          extraArgs.push(
            ctx.timeframe === "1w"
              ? ctx.chartCandles
              : await ctx.getCandlesForTimeframe("1w")
          );
        } else if (p.includes("daily")) {
          extraArgs.push(
            ctx.timeframe === "1d"
              ? ctx.chartCandles
              : await ctx.getCandlesForTimeframe("1d")
          );
        } else {
          extraArgs.push(ctx.chartCandles);
        }
      }

      handle = attachFn(proxiedChart, candleSeries, ...extraArgs);
    } else {
      const thirdParam = paramNames[2] || "";

      let primaryCandles = ctx.chartCandles;
      let secondaryCandles: VsfRunnerCandle[] | undefined = undefined;

      if (thirdParam.includes("daily")) {
        primaryCandles =
          ctx.timeframe === "1d"
            ? ctx.chartCandles
            : await ctx.getCandlesForTimeframe("1d");
        secondaryCandles = ctx.timeframe === "1d" ? undefined : ctx.chartCandles;
      } else if (thirdParam.includes("weekly")) {
        primaryCandles =
          ctx.timeframe === "1w"
            ? ctx.chartCandles
            : await ctx.getCandlesForTimeframe("1w");
        secondaryCandles = ctx.timeframe === "1w" ? undefined : ctx.chartCandles;
      }

      handle = attachFn(
        proxiedChart,
        candleSeries,
        primaryCandles,
        {},
        secondaryCandles
      );
    }

    return {
      scriptId,
      legendEntries: getLegendEntries(),
      destroy: () => {
        try {
          handle?.destroy?.();
        } catch (err) {
          console.warn(`VSF script destroy warning (${title}):`, err);
        }
      },
    };
  }

  // Convention 2: Fallback `computeIndicator(candles, params)` -> auto LineSeries
  const computeFn =
    typeof exportsObj.computeIndicator === "function"
      ? (exportsObj.computeIndicator as (
          candles: VsfRunnerCandle[],
          params?: Record<string, unknown>
        ) => Array<{ time: number; value: number }>)
      : null;

  if (computeFn) {
    const defaultParams =
      (exportsObj.defaultParams as Record<string, unknown> | undefined) || {};
    const points = computeFn(ctx.chartCandles, defaultParams);
    const color =
      typeof defaultParams.color === "string"
        ? defaultParams.color
        : "#2563EB";
    const lwRaw = Number(defaultParams.lineWidth || 2);
    const lineWidth = Math.min(4, Math.max(1, Math.round(lwRaw))) as
      | 1
      | 2
      | 3
      | 4;

    const lineSeries = proxiedChart.addSeries(LightweightCharts.LineSeries, {
      color,
      lineWidth,
      priceLineVisible: false,
      lastValueVisible: true,
      title,
      autoscaleInfoProvider: () => null,
    });

    if (Array.isArray(points)) {
      lineSeries.setData(
        points.map((p) => ({
          time: p.time as UTCTimestamp,
          value: p.value,
        }))
      );
    }

    return {
      scriptId,
      legendEntries: [{ label: cleanScriptTitle(title), color }],
      destroy: () => {
        try {
          ctx.chart.removeSeries(lineSeries);
        } catch (err) {
          console.warn(`VSF script fallback destroy warning (${title}):`, err);
        }
      },
    };
  }

  throw new Error(
    `Script "${title}" must export an attach*(chart, candleSeries, ...) or computeIndicator(candles, params) function.`
  );
}
