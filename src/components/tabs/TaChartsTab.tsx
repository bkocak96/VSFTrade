"use client";

import * as React from "react";
import { autoSyncLabel, useAutoSync } from "@/lib/use-auto-sync";
import {
  createChart,
  CandlestickSeries,
  ColorType,
  CrosshairMode,
  LineStyle,
  PriceScaleMode,
  type IChartApi,
  type ISeriesApi,
  type UTCTimestamp,
  type CandlestickData,
} from "lightweight-charts";
import {
  VSF_CHART_TIMEFRAMES,
  priceDecimals,
  VSF_CHART_TOKENS,
  type VsfChartTimeframe,
} from "@/lib/vsf-chart-tokens";
import {
  getPaneScriptTitle,
  getSeriesScriptTitle,
  mountCompiledVsfScript,
  type LegendEntry,
  type MountedVsfScriptHandle,
  type VsfRunnerTaBotSnapshot,
} from "@/lib/vsf-script-runner";
import { exportVsfBrandedChartScreenshot } from "@/lib/vsf-chart-screenshot";
import { localFavorites, type FavoritesStore } from "@/lib/chart-favorites";
import { localScriptSelection, type ScriptSelectionStore } from "@/lib/chart-script-selection";
import { ScriptHelp } from "@/components/ScriptHelp";
import { PhoneScripts, type PhoneScriptRow } from "@/components/PhoneScripts";
import { usePhoneLayout } from "@/lib/use-phone-layout";
import { applyLiveCandle, type LiveCandle } from "@/lib/live-candle";
import { useLiveCandle } from "@/lib/use-live-candle";
import { isChronosSymbol } from "@/lib/chronos-symbols";
import { SCRIPT_GUIDES, byScriptOrder } from "@/lib/script-guide";
import { useLanguage } from "@/lib/i18n";
import { useTheme } from "@/lib/theme";
import { getVsfChartPalette } from "@/lib/vsf-chart-dark";
import {
  Search,
  RefreshCw,
  X,
  RotateCcw,
  Loader2,
  Database,
  Check,
  AlertCircle,
  Cpu,
  Camera,
  Activity,
  Maximize,
  Minimize,
  Star,
} from "lucide-react";

interface VsfScriptListItem {
  id: string;
  title: string;
  language: string;
  scriptType: string;
  scriptTag?: string;
  isFavorite?: boolean;
  updatedAt?: string;
}

type ChartCategory = "CRYPTO" | "STOCKS" | "BIST" | "COMMODITIES" | "FX";

const CHART_CATEGORIES: Array<{ id: ChartCategory; en: string; tr: string }> = [
  { id: "CRYPTO", en: "Crypto", tr: "Kripto" },
  { id: "STOCKS", en: "US Stocks", tr: "ABD Hisse" },
  { id: "BIST", en: "BIST", tr: "BIST" },
  { id: "COMMODITIES", en: "Commodities", tr: "Emtia" },
  { id: "FX", en: "FX", tr: "Döviz" },
];

const NO_FAVORITES_SSR: string[] = [];

/**
 * US-258: On-Chain satırında duran script. Yalnız Owner'a görünen on-chain scripti etiketini
 * (OWNER_SCRIPT, kapı kuralı ona bağlı) korur; satırı başlığındaki "On-Chain" belirler.
 */
function isOnchainRowScript(s: VsfScriptListItem) {
  const tag = String(s.scriptTag || "").toUpperCase();
  return tag.startsWith("ONCHAIN") || (tag === "OWNER_SCRIPT" && /on-?chain/i.test(s.title));
}

/** US-197: hiç seçim yapılmamışsa açık gelenler: TA Agent Levels ve On-Chain Macro Accumulation. */
function defaultScriptIds(list: VsfScriptListItem[], visitor = false): string[] {
  // US-224: ziyaretçide kayıtlı seçim yoksa yalnızca HTF Key Zones
  if (visitor) return list.filter((s) => /htf key zones/i.test(s.title)).map((s) => s.id).slice(0, 1);
  const taAgentLevels = list.find(
    (s) =>
      String(s.scriptTag || "TA_SCRIPT").toUpperCase() === "TA_SCRIPT" &&
      /ta\s*(agent|bot)\s*levels/i.test(s.title)
  );
  const macroAccumulation = list.find(
    (s) =>
      String(s.scriptTag || "").toUpperCase().startsWith("ONCHAIN") &&
      /macro\s*accumulation/i.test(s.title)
  );
  return [taAgentLevels?.id, macroAccumulation?.id].filter((id): id is string => Boolean(id));
}

/** Kapıdaki sınırla aynı. */
const MAX_SAVED_SCRIPTS = 50;

/** Sekme ve ürün seçimi sayfa açık kaldığı sürece hatırlanır. */
const lastSelection: { symbol: string; category: ChartCategory } = {
  symbol: "",
  category: "CRYPTO",
};

interface CryptoSymbolInfo {
  symbol: string;
  baseAsset: string;
  quoteAsset: string;
  source: string;
  sourceLabel: string;
  category: ChartCategory;
  availableTimeframes: string[];
  totalCandles: number;
  lastCandleTime: string | null;
  lastSyncedAt: string | null;
}

interface CandleItem {
  time: number;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
  isClosed: boolean;
}

interface CandlesApiResponse {
  symbol: string;
  baseAsset: string;
  timeframe: string;
  totalCandles: number;
  firstCandleTime: string | null;
  lastCandleTime: string | null;
  candles: CandleItem[];
}

interface LegendData {
  time: number;
  open: number;
  high: number;
  low: number;
  close: number;
  changePct: number;
  isUp: boolean;
}

const DEFAULT_RIGHT_GAP_RATIO = 0.2;

/** US-238: canlı yayından bilinen son mumlar (kapanan + oluşan) */
type LiveTail = { key: string; candles: LiveCandle[] } | null;

/** DB mumlarının kopyasına canlı değerleri işler; yenileme canlı mumu geri döndürmez. */
function withLive(rows: CandleItem[], key: string, tail: LiveTail): CandleItem[] {
  const next = rows.slice();
  if (tail?.key === key) {
    const timeframe = key.slice(key.indexOf(":") + 1);
    for (const candle of tail.candles) applyLiveCandle(next, candle, timeframe);
  }
  return next;
}

function formatPrice(val: number): string {
  if (!Number.isFinite(val)) return "—";
  if (val >= 1000) {
    return val.toLocaleString("en-US", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    });
  }
  if (val >= 1) {
    return val.toLocaleString("en-US", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 4,
    });
  }
  return val.toLocaleString("en-US", {
    minimumFractionDigits: 4,
    maximumFractionDigits: Math.max(6, priceDecimals(val)),
  });
}

function formatSyncTimestamp(iso: string | null, isEn: boolean): string {
  if (!iso) return isEn ? "Not synced" : "Senkron yok";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  const monthsEn = [
    "Jan",
    "Feb",
    "Mar",
    "Apr",
    "May",
    "Jun",
    "Jul",
    "Aug",
    "Sep",
    "Oct",
    "Nov",
    "Dec",
  ];
  const monthsTr = [
    "Oca",
    "Şub",
    "Mar",
    "Nis",
    "May",
    "Haz",
    "Tem",
    "Ağu",
    "Eyl",
    "Eki",
    "Kas",
    "Ara",
  ];
  const day = String(d.getDate()).padStart(2, "0");
  const month = (isEn ? monthsEn : monthsTr)[d.getMonth()];
  const hh = String(d.getHours()).padStart(2, "0");
  const mm = String(d.getMinutes()).padStart(2, "0");
  return `${day} ${month} ${hh}:${mm}`;
}

function formatLegendDate(unixSec: number): string {
  const d = new Date(unixSec * 1000);
  const yyyy = d.getUTCFullYear();
  const mm = String(d.getUTCMonth() + 1).padStart(2, "0");
  const dd = String(d.getUTCDate()).padStart(2, "0");
  const hh = String(d.getUTCHours()).padStart(2, "0");
  const min = String(d.getUTCMinutes()).padStart(2, "0");
  return `${yyyy}-${mm}-${dd} ${hh}:${min} UTC`;
}

function buildLegendFromCandle(c: CandleItem | null): LegendData | null {
  if (!c) return null;
  const changePct = c.open > 0 ? ((c.close - c.open) / c.open) * 100 : 0;
  return {
    time: c.time,
    open: c.open,
    high: c.high,
    low: c.low,
    close: c.close,
    changePct,
    isUp: c.close >= c.open,
  };
}

export interface TaChartsTabProps {
  /** US-173: admin dışı rollerde kapalı */
  showScreenshotButton?: boolean;
  /** US-173: yıldızların saklandığı yer (varsayılan: bu tarayıcıdaki admin listesi) */
  favoritesStore?: FavoritesStore;
  /** Optional whitelist of symbols (e.g. ["BTCUSDT", "ETHUSDT"] for BTC/ETH Onchain view) */
  allowedSymbols?: readonly string[];
  /** Filter scripts shown beneath the chart by tag ("TA_SCRIPT" | "ONCHAIN_SCRIPT") */
  scriptTagFilter?: "TA_SCRIPT" | "ONCHAIN_SCRIPT";
  /** US-197: script seçiminin saklandığı yer */
  scriptSelectionStore?: ScriptSelectionStore;
  /** US-174: admin dışı rollerde tek "VSF Scripts" satırı (on-chain dahil) */
  singleScriptRow?: boolean;
  /** US-184: üye sayfalarında script başına "?" yardımı ve kilitli Pro satırları */
  scriptGuide?: boolean;
  /** US-224: ziyaretçi — varsayılan HTF Key Zones, izinsiz Basic scriptleri kilitli görünür */
  visitor?: boolean;
  /** US-238: açık kripto grafiğinde Binance canlı yayını (ana uygulama ve üye/ziyaretçi Charts) */
  liveCandles?: boolean;
  /** Show the script overlay bar beneath the chart (default: true) */
  showVsfScripts?: boolean;
  /** Show the manual Refresh and script-list reload buttons (default: true) */
  showRefreshButton?: boolean;
}

export function TaChartsTab({
  allowedSymbols,
  scriptTagFilter = "TA_SCRIPT",
  showVsfScripts = true,
  showRefreshButton = true,
  showScreenshotButton = true,
  favoritesStore = localFavorites,
  scriptSelectionStore = localScriptSelection,
  singleScriptRow = false,
  scriptGuide = false,
  visitor = false,
  liveCandles = false,
}: TaChartsTabProps = {}) {
  const { isEn } = useLanguage();
  const { isLight } = useTheme();
  const isDark = !isLight;
  const phone = usePhoneLayout();
  const palette = getVsfChartPalette(isDark);

  const [symbols, setSymbols] = React.useState<CryptoSymbolInfo[]>([]);
  const [symbolsLoading, setSymbolsLoading] = React.useState<boolean>(true);
  const [selectedSymbol, setSelectedSymbol] = React.useState<string>(
    () => lastSelection.symbol
  );
  const [timeframe, setTimeframe] = React.useState<VsfChartTimeframe>("1d");

  const [isLogScale, setIsLogScale] = React.useState<boolean>(true);
  const isLogScaleRef = React.useRef<boolean>(true);

  const [candles, setCandles] = React.useState<CandleItem[]>([]);
  const [candlesLoading, setCandlesLoading] = React.useState<boolean>(false);
  const shownSeriesRef = React.useRef("");
  const keepViewRef = React.useRef(false);
  const [errorMessage, setErrorMessage] = React.useState<string | null>(null);

  const [isRefreshing, setIsRefreshing] = React.useState<boolean>(false);
  const [isCapturing, setIsCapturing] = React.useState<boolean>(false);
  const [refreshStatus, setRefreshStatus] = React.useState<string | null>(null);
  const [onChainRefreshVersion, setOnChainRefreshVersion] =
    React.useState<number>(0);
  const [onChainLastSyncedAt, setOnChainLastSyncedAt] = React.useState<
    string | null
  >(null);

  // Dar ekranda panel aç/kapa; geniş ekranda her zaman görünür
  const [tickerPanelOpen, setTickerPanelOpen] = React.useState<boolean>(false);
  const [tickerCategory, setTickerCategory] = React.useState<ChartCategory>(
    () => lastSelection.category
  );
  const [tickerSearch, setTickerSearch] = React.useState<string>("");

  const [legend, setLegend] = React.useState<LegendData | null>(null);

  // VSF Engine Scripts overlay state
  const [vsfScripts, setVsfScripts] = React.useState<VsfScriptListItem[]>([]);
  const [vsfScriptsLoading, setVsfScriptsLoading] =
    React.useState<boolean>(true);
  // US-197: undefined = kayıt henüz okunmadı, null = hiç seçim yapılmamış
  const [savedScriptIds, setSavedScriptIds] = React.useState<string[] | null | undefined>(undefined);
  const [mountingScriptIds, setMountingScriptIds] = React.useState<Set<string>>(
    () => new Set()
  );
  const [scriptErrors, setScriptErrors] = React.useState<
    Record<string, string>
  >({});
  const [activeLegendGroups, setActiveLegendGroups] = React.useState<
    Array<{ scriptId: string; entries: LegendEntry[] }>
  >([]);
  const [lowerPaneHeaders, setLowerPaneHeaders] = React.useState<
    Array<{ paneIndex: number; top: number; title: string }>
  >([]);

  const chartContainerRef = React.useRef<HTMLDivElement | null>(null);
  // US-165: "native" = Fullscreen API, "overlay" = desteklenmezse sabit katman
  const cardRef = React.useRef<HTMLDivElement | null>(null);
  const [fullscreen, setFullscreen] = React.useState<"native" | "overlay" | null>(null);
  const chartApiRef = React.useRef<IChartApi | null>(null);
  const candleSeriesRef = React.useRef<ISeriesApi<"Candlestick"> | null>(null);
  const mountedHandlesRef = React.useRef<Map<string, MountedVsfScriptHandle>>(
    new Map()
  );
  const compiledCacheRef = React.useRef<
    Map<string, { updatedAt: string; compiledCode: string }>
  >(new Map());
  const auxCandlesCacheRef = React.useRef<Map<string, CandleItem[]>>(new Map());
  const onChainCacheRef = React.useRef<
    Map<
      string,
      Array<{
        time: number;
        date: string;
        priceUsd: number | null;
        marketCapUsd: number | null;
        mvrv: number | null;
        realizedCapUsd: number | null;
        supply: number | null;
        transferVolNtv: number | null;
      }>
    >
  >(new Map());
  const latestCandleRef = React.useRef<CandleItem | null>(null);
  const candlesCountRef = React.useRef<number>(0);
  const candleByTimeRef = React.useRef<Map<number, CandleItem>>(new Map());
  // US-238: `candles` hangi seriye ait, grafikte ne çizili, DB'den en son ne okundu
  const candlesKeyRef = React.useRef("");
  const drawnKeyRef = React.useRef("");
  const shownRowsRef = React.useRef<CandleItem[]>([]);
  const dbSignatureRef = React.useRef("");
  const dbCountRef = React.useRef(0);
  const liveTailRef = React.useRef<LiveTail>(null);
  const closedMarkRef = React.useRef("");
  const gapMarkRef = React.useRef("");
  const hoveredTimeRef = React.useRef<number | null>(null);

  const activeSymbolInfo = React.useMemo(
    () => symbols.find((s) => s.symbol === selectedSymbol) || null,
    [symbols, selectedSymbol]
  );

  const visibleCategories = CHART_CATEGORIES.filter((c) =>
    symbols.some((s) => s.category === c.id)
  );
  const activeCategory = visibleCategories.some((c) => c.id === tickerCategory)
    ? tickerCategory
    : visibleCategories[0]?.id;

  const favorites = React.useSyncExternalStore(
    favoritesStore.subscribe,
    favoritesStore.get,
    () => NO_FAVORITES_SSR
  );

  // Arama tüm kategorilerde yapılır; favoriler üstte, gruplar kendi sırasını korur
  const filteredSymbols = React.useMemo(() => {
    const q = tickerSearch.trim().toUpperCase();
    const matches = symbols.filter((s) =>
      q
        ? s.symbol.includes(q) || s.baseAsset.includes(q)
        : s.category === activeCategory
    );
    return [
      ...matches.filter((s) => favorites.includes(s.symbol)),
      ...matches.filter((s) => !favorites.includes(s.symbol)),
    ];
  }, [symbols, tickerSearch, activeCategory, favorites]);

  React.useEffect(() => {
    if (selectedSymbol) lastSelection.symbol = selectedSymbol;
    lastSelection.category = tickerCategory;
  }, [selectedSymbol, tickerCategory]);

  // Kripto pariteleri tam adıyla (BTCUSDT), diğerleri kısa adıyla (ISCTR) gösterilir
  const displayName =
    activeSymbolInfo && activeSymbolInfo.category !== "CRYPTO"
      ? activeSymbolInfo.baseAsset
      : selectedSymbol;
  const sourceLabel =
    selectedSymbol === "ETHBTC"
      ? `BINANCE SPOT (ETH/BTC ${isEn ? "calculated" : "hesaplanan"})`
      : activeSymbolInfo?.sourceLabel || "—";

  // Smart TradingView-style viewport reset: autoScale vertical axis + native timeScale reset (matches double-clicking time axis)
  const applySmartViewport = React.useCallback((totalBars: number) => {
    const chart = chartApiRef.current;
    if (!chart || totalBars <= 0) return;

    chart.priceScale("right").applyOptions({ autoScale: true });
    chart.timeScale().resetTimeScale();
  }, []);

  // Fetch available symbols from local PostgreSQL (zero external API calls)
  const loadSymbols = React.useCallback(async (quiet = false) => {
    try {
      if (!quiet) setSymbolsLoading(true);
      const res = await fetch("/api/crypto-charts/symbols", {
        cache: "no-store",
      });
      if (!res.ok) {
        throw new Error(`HTTP ${res.status}`);
      }
      const data = (await res.json()) as { symbols?: CryptoSymbolInfo[] };
      const rawList = Array.isArray(data.symbols) ? data.symbols : [];
      const allowedSet =
        allowedSymbols && allowedSymbols.length > 0
          ? new Set(allowedSymbols.map((s) => s.toUpperCase()))
          : null;
      const list = allowedSet
        ? rawList.filter((item) => allowedSet.has(item.symbol.toUpperCase()))
        : rawList;
      setSymbols(list);

      setSelectedSymbol((prev) => {
        if (prev && list.some((item) => item.symbol === prev)) return prev;
        return list.length > 0 ? list[0].symbol : "";
      });
    } catch (err) {
      if (quiet) return false;
      setErrorMessage(
        err instanceof Error
          ? err.message
          : isEn
          ? "Failed to load symbols"
          : "Pariteler yüklenemedi"
      );
    } finally {
      setSymbolsLoading(false);
    }
  }, [isEn, allowedSymbols]);

  React.useEffect(() => {
    void loadSymbols();
  }, [loadSymbols]);

  // Load all saved VSF Engine Scripts (both TA and Onchain) from PostgreSQL
  const loadVsfScripts = React.useCallback(async () => {
    try {
      setVsfScriptsLoading(true);
      const res = await fetch("/api/vsf-scripts", { cache: "no-store" });
      if (!res.ok) return;
      const list = (await res.json()) as VsfScriptListItem[];
      if (Array.isArray(list)) setVsfScripts(list);
    } catch {
      // non-fatal
    } finally {
      setVsfScriptsLoading(false);
    }
  }, []);

  React.useEffect(() => {
    let cancelled = false;
    void scriptSelectionStore.load().then((saved) => {
      if (!cancelled) setSavedScriptIds(saved);
    });
    return () => {
      cancelled = true;
    };
  }, [scriptSelectionStore]);

  React.useEffect(() => {
    if (!showVsfScripts) {
      setVsfScriptsLoading(false);
      return;
    }
    void loadVsfScripts();
  }, [loadVsfScripts, showVsfScripts]);

  // US-172: listede on-chain scripti yoksa (yetki yok) satır gösterilmez ve veri istenmez
  const hasOnchainScripts = vsfScripts.some(isOnchainRowScript);

  // Fetch On-Chain last sync timestamp when viewing BTC or ETH
  React.useEffect(() => {
    const sym = selectedSymbol.toUpperCase();
    const isBtcOrEth = sym.startsWith("BTC") || sym.startsWith("ETH");
    if (!isBtcOrEth || !hasOnchainScripts) {
      setOnChainLastSyncedAt(null);
      return;
    }
    let cancelled = false;
    const asset = sym.startsWith("ETH") ? "ETH" : "BTC";
    void (async () => {
      try {
        const res = await fetch(
          `/api/onchain-metrics?asset=${encodeURIComponent(asset)}&metaOnly=1`,
          { cache: "no-store" }
        );
        if (!res.ok || cancelled) return;
        const json = (await res.json()) as { lastSyncedAt?: string | null };
        if (!cancelled) {
          setOnChainLastSyncedAt(json.lastSyncedAt || null);
        }
      } catch {
        // non-fatal
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [selectedSymbol, onChainRefreshVersion, hasOnchainScripts]);

  const visibleTaScripts = React.useMemo(() => {
    return vsfScripts
      // US-252/255: OWNER_SCRIPT ve PRO_SCRIPT yalnız izni olana gelir (kapı göndermez)
      .filter((s) => ["TA_SCRIPT", "PRO_SCRIPT", "OWNER_SCRIPT"].includes(String(s.scriptTag || "TA_SCRIPT").toUpperCase()))
      // US-258: on-chain olan Owner scripti TA satırında değil, On-Chain satırındadır
      .filter((s) => !isOnchainRowScript(s))
      // US-200: Chronos yalnızca kalibre paritelerde; seçimi kayıtta kalır
      .filter((s) => !/chronos/i.test(s.title) || isChronosSymbol(selectedSymbol))
      .sort(byScriptOrder);
  }, [vsfScripts, selectedSymbol]);

  const isOnchainSupportedSymbol = React.useMemo(() => {
    const sym = selectedSymbol.toUpperCase();
    return sym === "BTCUSDT" || sym === "ETHUSDT";
  }, [selectedSymbol]);

  const visibleOnchainScripts = React.useMemo(() => {
    const sym = selectedSymbol.toUpperCase();
    if (sym !== "BTCUSDT" && sym !== "ETHUSDT") return [];
    const isEth = sym === "ETHUSDT";
    const isBtc = sym === "BTCUSDT";
    return vsfScripts
      .filter((s) => {
        const tag = String(s.scriptTag || "").toUpperCase();
        if (tag === "ONCHAIN_SCRIPT") return true;
        if (tag === "OWNER_SCRIPT") return isOnchainRowScript(s);
        if (isBtc) return tag === "ONCHAIN_BTC";
        if (isEth) return tag === "ONCHAIN_ETH";
        return false;
      })
      .sort(byScriptOrder);
  }, [vsfScripts, selectedSymbol]);

  const visibleVsfScripts = React.useMemo(
    () => [...visibleTaScripts, ...visibleOnchainScripts],
    [visibleTaScripts, visibleOnchainScripts]
  );

  // İlk satırın içeriği; tek satır düzeninde on-chain scriptleri de buradadır
  const firstRowScripts = React.useMemo(
    () => (singleScriptRow ? [...visibleVsfScripts].sort(byScriptOrder) : visibleTaScripts),
    [singleScriptRow, visibleVsfScripts, visibleTaScripts]
  );

  // Kayıt okunana kadar hiçbir şey seçili sayılmaz; böylece varsayılanlar bir an görünüp kaybolmaz
  const scriptsPending = vsfScriptsLoading || savedScriptIds === undefined;
  const selectedScriptIds = React.useMemo(
    () => (savedScriptIds === undefined ? [] : savedScriptIds ?? defaultScriptIds(vsfScripts, visitor)),
    [savedScriptIds, vsfScripts, visitor]
  );

  // Bu paritede geçerli olmayan script (ör. ETHBTC'de on-chain) çizilmez ama seçimde kalır
  const activeScriptIds = React.useMemo(() => {
    const allowedIds = new Set(visibleVsfScripts.map((s) => s.id));
    return selectedScriptIds.filter((id) => allowedIds.has(id));
  }, [selectedScriptIds, visibleVsfScripts]);

  // Yalnızca kullanıcı eylemi kaydedilir
  const updateScriptSelection = (change: (prev: string[]) => string[]) => {
    if (savedScriptIds === undefined) return;
    const next = change(selectedScriptIds).slice(-MAX_SAVED_SCRIPTS);
    setSavedScriptIds(next);
    scriptSelectionStore.save(next);
  };

  const toggleVsfScript = (scriptId: string) => {
    updateScriptSelection((prev) =>
      prev.includes(scriptId)
        ? prev.filter((id) => id !== scriptId)
        : [...prev, scriptId]
    );
  };

  const clearAllVsfScripts = () => {
    updateScriptSelection(() => []);
  };

  const activeTaScriptCount = React.useMemo(
    () =>
      activeScriptIds.filter((id) =>
        firstRowScripts.some((s) => s.id === id)
      ).length,
    [activeScriptIds, firstRowScripts]
  );

  const allTaScriptsActive =
    firstRowScripts.length > 0 &&
    activeTaScriptCount === firstRowScripts.length;

  const toggleAllTaScripts = () => {
    if (firstRowScripts.length === 0) return;
    const taIds = new Set(firstRowScripts.map((s) => s.id));
    if (allTaScriptsActive) {
      updateScriptSelection((prev) => prev.filter((id) => !taIds.has(id)));
    } else {
      updateScriptSelection((prev) => [
        ...prev.filter((id) => !taIds.has(id)),
        ...firstRowScripts.map((s) => s.id),
      ]);
    }
  };

  const activeOnchainScriptCount = React.useMemo(
    () =>
      activeScriptIds.filter((id) =>
        visibleOnchainScripts.some((s) => s.id === id)
      ).length,
    [activeScriptIds, visibleOnchainScripts]
  );

  const allOnchainScriptsActive =
    visibleOnchainScripts.length > 0 &&
    activeOnchainScriptCount === visibleOnchainScripts.length;

  const toggleAllOnchainScripts = () => {
    if (visibleOnchainScripts.length === 0) return;
    const ocIds = new Set(visibleOnchainScripts.map((s) => s.id));
    if (allOnchainScriptsActive) {
      updateScriptSelection((prev) => prev.filter((id) => !ocIds.has(id)));
    } else {
      updateScriptSelection((prev) => [
        ...prev.filter((id) => !ocIds.has(id)),
        ...visibleOnchainScripts.map((s) => s.id),
      ]);
    }
  };

  // Ensure selected timeframe exists on the chosen symbol (fallback to 1d, 1w or first available)
  React.useEffect(() => {
    if (!activeSymbolInfo) return;
    if (
      activeSymbolInfo.availableTimeframes.length > 0 &&
      !activeSymbolInfo.availableTimeframes.includes(timeframe)
    ) {
      const fallback = activeSymbolInfo.availableTimeframes.includes("1d")
        ? "1d"
        : activeSymbolInfo.availableTimeframes.includes("1w")
        ? "1w"
        : (activeSymbolInfo.availableTimeframes[0] as VsfChartTimeframe);
      setTimeframe(fallback);
    }
  }, [activeSymbolInfo, timeframe]);

  // Fetch candles from local PostgreSQL (zero external API calls)
  const loadCandles = React.useCallback(
    async (sym: string, tf: VsfChartTimeframe, quiet = false) => {
      if (!sym) return;
      try {
        if (!quiet) {
          setCandlesLoading(true);
          setErrorMessage(null);
        }
        const res = await fetch(
          `/api/crypto-charts/candles?symbol=${encodeURIComponent(
            sym
          )}&timeframe=${encodeURIComponent(tf)}`,
          { cache: "no-store" }
        );
        if (!res.ok) {
          const errJson = (await res.json().catch(() => ({}))) as {
            error?: string;
          };
          throw new Error(errJson.error || `HTTP ${res.status}`);
        }
        const data = (await res.json()) as CandlesApiResponse;
        // Bu arada ürün/TF değiştiyse geç gelen yanıt yeni grafiğin üstüne yazılmaz
        if (shownSeriesRef.current !== `${sym}:${tf}`) return;
        const dbRows = Array.isArray(data.candles) ? data.candles : [];
        const signature = `${dbRows.length}:${JSON.stringify(dbRows[dbRows.length - 1])}`;
        if (quiet) {
          // Veri aynıysa dokunma
          if (signature === dbSignatureRef.current) return;
          keepViewRef.current = true;
        }
        dbSignatureRef.current = signature;
        dbCountRef.current = dbRows.length;
        candlesKeyRef.current = `${sym}:${tf}`;
        const rows = withLive(dbRows, `${sym}:${tf}`, liveTailRef.current);
        setCandles(rows);
        candlesCountRef.current = rows.length;

        const lookup = new Map<number, CandleItem>();
        for (const row of rows) {
          lookup.set(row.time, row);
        }
        candleByTimeRef.current = lookup;

        const latest = rows.length > 0 ? rows[rows.length - 1] : null;
        latestCandleRef.current = latest;
        setLegend(buildLegendFromCandle(latest));
      } catch (err) {
        if (quiet) return false;
        if (shownSeriesRef.current !== `${sym}:${tf}`) return;
        setErrorMessage(
          err instanceof Error
            ? err.message
            : isEn
            ? "Failed to load candles"
            : "Mum verileri yüklenemedi"
        );
        setCandles([]);
        candlesCountRef.current = 0;
        candlesKeyRef.current = "";
        dbSignatureRef.current = "";
      } finally {
        if (!quiet && shownSeriesRef.current === `${sym}:${tf}`) setCandlesLoading(false);
      }
    },
    [isEn]
  );

  React.useEffect(() => {
    shownSeriesRef.current = `${selectedSymbol}:${timeframe}`;
    if (selectedSymbol) {
      void loadCandles(selectedSymbol, timeframe);
    }
  }, [selectedSymbol, timeframe, loadCandles]);

  // US-238: canlı eklenen mum varsa DB aynı olsa da grafik DB'den yeniden çizilir
  const reloadFromDb = async () => {
    if (shownRowsRef.current.length > dbCountRef.current) dbSignatureRef.current = "";
    await loadCandles(selectedSymbol, timeframe, true);
  };

  // Canlı mum yalnızca son mumu günceller/ekler; scriptler mum kapanınca bir kez yenilenir
  const handleLiveCandle = (key: string, candle: LiveCandle): boolean | null => {
    const series = candleSeriesRef.current;
    if (!series || drawnKeyRef.current !== key) return false;
    const rows = shownRowsRef.current;
    const previous = rows[rows.length - 1];
    const result = applyLiveCandle(rows, candle, timeframe);
    if (result === "gap") {
      if (gapMarkRef.current !== `${key}:${candle.time}`) {
        gapMarkRef.current = `${key}:${candle.time}`;
        void reloadFromDb();
      }
      return false;
    }
    if (result === "stale") return null;

    const tail = liveTailRef.current?.key === key ? liveTailRef.current.candles : [];
    liveTailRef.current = {
      key,
      candles: [...tail.filter((c) => c.time !== candle.time), candle].slice(-2),
    };
    series.update({
      time: candle.time as UTCTimestamp,
      open: candle.open,
      high: candle.high,
      low: candle.low,
      close: candle.close,
    });
    candleByTimeRef.current.set(candle.time, candle);
    latestCandleRef.current = candle;
    candlesCountRef.current = rows.length;
    if (hoveredTimeRef.current === null || hoveredTimeRef.current === candle.time) {
      setLegend(buildLegendFromCandle(candle));
    }

    const closedTime = candle.isClosed
      ? candle.time
      : result === "appended"
      ? previous.time
      : null;
    if (closedTime !== null && closedMarkRef.current !== `${key}:${closedTime}`) {
      closedMarkRef.current = `${key}:${closedTime}`;
      keepViewRef.current = true;
      setCandles(rows.slice());
    }
    return true;
  };

  const liveEligible = Boolean(
    liveCandles &&
      activeSymbolInfo?.category === "CRYPTO" &&
      (activeSymbolInfo.source === "BINANCE_SPOT" || selectedSymbol === "ETHBTC")
  );
  const liveFeed = useLiveCandle({
    enabled: liveEligible,
    ready: Boolean(activeSymbolInfo?.availableTimeframes.includes(timeframe)),
    symbol: selectedSymbol,
    timeframe,
    onCandle: handleLiveCandle,
    onDisconnect: () => {
      liveTailRef.current = null;
    },
    onResume: reloadFromDb,
  });

  // Canlı destekleyen üründe "son senkron" yalnızca bağlantı yokken; ürün henüz bilinmiyorsa beklenir
  const showSyncInfo =
    !liveCandles || (activeSymbolInfo !== null && (!liveEligible || liveFeed.late));

  // US-157: otomatik tur yeni veri yazdıysa DB'den sessizce yeniden oku
  const autoSync = useAutoSync(({ onchain }) => {
    auxCandlesCacheRef.current.clear();
    if (onchain) {
      onChainCacheRef.current.clear();
      setOnChainRefreshVersion((v) => v + 1);
    }
    void loadSymbols(true);
    void loadCandles(selectedSymbol, timeframe, true);
    liveFeed.refreshBase();
  });
  const autoLabel = autoSyncLabel(autoSync, isEn);

  const syncLowerPaneHeaders = React.useCallback(() => {
    const chart = chartApiRef.current;
    const container = chartContainerRef.current;
    if (!chart || !container) {
      setLowerPaneHeaders([]);
      return;
    }
    try {
      const panes = chart.panes();
      if (panes.length <= 1) {
        setLowerPaneHeaders([]);
        return;
      }
      const containerRect = container.getBoundingClientRect();
      const next: Array<{ paneIndex: number; top: number; title: string }> = [];
      let fallbackTop = 0;
      for (let idx = 0; idx < panes.length; idx++) {
        const pane = panes[idx];
        const h = pane.getHeight();
        if (idx >= 1) {
          const el = pane.getHTMLElement?.();
          const top = el
            ? Math.max(
                0,
                Math.round(el.getBoundingClientRect().top - containerRect.top)
              )
            : fallbackTop;
          let title = "";
          const paneTitle = getPaneScriptTitle(pane);
          if (paneTitle) {
            title = paneTitle.replace(/^VSF\s*[—–-]\s*/i, "").trim() || paneTitle;
          }
          if (!title) {
            for (const s of pane.getSeries()) {
              const t = getSeriesScriptTitle(s);
              if (t) {
                title = t.replace(/^VSF\s*[—–-]\s*/i, "").trim() || t;
                break;
              }
            }
          }
          if (title) {
            next.push({ paneIndex: idx, top, title });
          }
        }
        fallbackTop += h + 1;
      }
      setLowerPaneHeaders(next);
    } catch {
      setLowerPaneHeaders([]);
    }
  }, []);

  // Initialize lightweight-charts v5 canvas once container mounts (Native VSF Vector B&W)
  React.useEffect(() => {
    const container = chartContainerRef.current;
    if (!container) return;

    // Resolve Next.js next/font/google CSS variable so Canvas 2D renders actual JetBrains Mono
    let canvasFontFamily: string = VSF_CHART_TOKENS.typography.fontMono;
    try {
      const resolvedMono = getComputedStyle(document.documentElement)
        .getPropertyValue("--font-jetbrains-mono")
        .trim();
      if (resolvedMono) {
        canvasFontFamily = `${resolvedMono}, ${VSF_CHART_TOKENS.typography.fontMono}`;
      }
    } catch {
      // fallback to default token stack
    }

    const chart = createChart(container, {
      width: container.clientWidth || 800,
      height: container.clientHeight || 560,
      layout: {
        background: {
          type: ColorType.Solid,
          color: VSF_CHART_TOKENS.canvas.background,
        },
        textColor: VSF_CHART_TOKENS.typography.axisText,
        fontFamily: canvasFontFamily,
        fontSize: VSF_CHART_TOKENS.typography.axisFontSize,
        attributionLogo: false,
      },
      localization: {
        locale: "en-US",
      },
      grid: {
        vertLines: {
          visible: false,
        },
        horzLines: {
          visible: false,
        },
      },
      crosshair: {
        mode: CrosshairMode.Normal,
        vertLine: {
          color: VSF_CHART_TOKENS.crosshair.lineColor,
          width: 1,
          style: LineStyle.Dashed,
          labelBackgroundColor: VSF_CHART_TOKENS.crosshair.labelBackgroundColor,
        },
        horzLine: {
          color: VSF_CHART_TOKENS.crosshair.lineColor,
          width: 1,
          style: LineStyle.Dashed,
          labelBackgroundColor: VSF_CHART_TOKENS.crosshair.labelBackgroundColor,
        },
      },
      rightPriceScale: {
        borderColor: VSF_CHART_TOKENS.canvas.axisBorder,
        mode: PriceScaleMode.Logarithmic,
        autoScale: true,
        scaleMargins: VSF_CHART_TOKENS.priceScale.scaleMargins,
      },
      timeScale: {
        borderColor: VSF_CHART_TOKENS.canvas.axisBorder,
        timeVisible: true,
        secondsVisible: false,
        rightOffsetPixels: Math.round(
          (container.clientWidth || 800) * DEFAULT_RIGHT_GAP_RATIO
        ),
        barSpacing: 7,
      },
      handleScroll: true,
      handleScale: true,
    });

    const candleSeries = chart.addSeries(CandlestickSeries, {
      upColor: VSF_CHART_TOKENS.candles.upColor,
      downColor: VSF_CHART_TOKENS.candles.downColor,
      borderVisible: VSF_CHART_TOKENS.candles.borderVisible,
      borderUpColor: VSF_CHART_TOKENS.candles.borderUpColor,
      borderDownColor: VSF_CHART_TOKENS.candles.borderDownColor,
      wickVisible: VSF_CHART_TOKENS.candles.wickVisible,
      wickUpColor: VSF_CHART_TOKENS.candles.wickUpColor,
      wickDownColor: VSF_CHART_TOKENS.candles.wickDownColor,
      priceLineVisible: VSF_CHART_TOKENS.priceLine.visible,
      priceLineColor: VSF_CHART_TOKENS.priceLine.color,
      priceLineWidth: VSF_CHART_TOKENS.priceLine.width,
      priceLineStyle: LineStyle.Dotted,
      lastValueVisible: VSF_CHART_TOKENS.priceLine.lastValueVisible,
    });

    chart.subscribeCrosshairMove((param) => {
      hoveredTimeRef.current = typeof param?.time === "number" ? param.time : null;
      if (!param || !param.time || typeof param.time !== "number") {
        setLegend(buildLegendFromCandle(latestCandleRef.current));
        return;
      }
      const matched = candleByTimeRef.current.get(param.time);
      if (matched) {
        setLegend(buildLegendFromCandle(matched));
      } else {
        setLegend(buildLegendFromCandle(latestCandleRef.current));
      }
    });

    chartApiRef.current = chart;
    candleSeriesRef.current = candleSeries;

    let observedWidth = 0;
    const resizeObserver = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const { width, height } = entry.contentRect;
        if (width > 0 && height > 0) {
          // US-210: sağ boşluk yalnızca genişlik değişince yenilenir. Yalnız yükseklik
          // değiştiğinde (ör. araç çubuğunda durum rozeti) yenilemek görünümü son muma atıyordu.
          const widthChanged = width !== observedWidth;
          observedWidth = width;
          chart.applyOptions({
            width: Math.floor(width),
            height: Math.floor(height),
            ...(widthChanged && {
              timeScale: {
                rightOffsetPixels: Math.round(width * DEFAULT_RIGHT_GAP_RATIO),
              },
            }),
          });
          requestAnimationFrame(() => syncLowerPaneHeaders());
        }
      }
    });
    resizeObserver.observe(container);

    const onPointerUp = () => {
      requestAnimationFrame(() => syncLowerPaneHeaders());
    };
    container.addEventListener("pointerup", onPointerUp);

    return () => {
      container.removeEventListener("pointerup", onPointerUp);
      for (const handle of mountedHandlesRef.current.values()) {
        handle.destroy();
      }
      mountedHandlesRef.current.clear();
      resizeObserver.disconnect();
      chart.remove();
      chartApiRef.current = null;
      candleSeriesRef.current = null;
    };
  }, [syncLowerPaneHeaders]);

  // US-166: tema değişince grafik yeniden kurulmadan renklenir
  const applyChartTheme = React.useCallback((dark: boolean) => {
    const p = getVsfChartPalette(dark);
    chartApiRef.current?.applyOptions({
      layout: {
        background: { type: ColorType.Solid, color: p.background },
        textColor: p.axisText,
        panes: { separatorColor: dark ? p.axisBorder : "#E0E3EB" },
      },
      crosshair: {
        vertLine: { labelBackgroundColor: p.crosshairLabel },
        horzLine: { labelBackgroundColor: p.crosshairLabel },
      },
      rightPriceScale: { borderColor: p.axisBorder },
      timeScale: { borderColor: p.axisBorder },
    });
    candleSeriesRef.current?.applyOptions({
      upColor: p.upColor,
      downColor: p.downColor,
      borderUpColor: p.ink,
      borderDownColor: p.ink,
      wickUpColor: p.ink,
      wickDownColor: p.ink,
      priceLineColor: p.ink,
    });
  }, []);

  React.useEffect(() => {
    applyChartTheme(isDark);
  }, [isDark, applyChartTheme]);

  // Sync candle data to chart series and apply readable default viewport
  React.useEffect(() => {
    const candleSeries = candleSeriesRef.current;
    if (!candleSeries) return;

    const rows = withLive(candles, candlesKeyRef.current, liveTailRef.current);
    shownRowsRef.current = rows;
    drawnKeyRef.current = candlesKeyRef.current;
    const latest = rows.length > 0 ? rows[rows.length - 1] : null;
    latestCandleRef.current = latest;
    candlesCountRef.current = rows.length;
    candleByTimeRef.current = new Map(rows.map((c) => [c.time, c]));
    if (latest && hoveredTimeRef.current === null) setLegend(buildLegendFromCandle(latest));

    const candleData: CandlestickData<UTCTimestamp>[] = rows.map((c) => ({
      time: c.time as UTCTimestamp,
      open: c.open,
      high: c.high,
      low: c.low,
      close: c.close,
    }));

    const timeScale = chartApiRef.current?.timeScale();
    const view = keepViewRef.current ? timeScale?.getVisibleLogicalRange() : null;
    const previousLength = candleSeries.data().length;
    keepViewRef.current = false;
    const decimals = priceDecimals(latest?.close ?? 0);
    candleSeries.applyOptions({
      priceFormat: { type: "price", precision: decimals, minMove: 1 / 10 ** decimals },
    });
    candleSeries.setData(candleData);
    if (!view || !timeScale) {
      applySmartViewport(rows.length);
      return;
    }
    // Sağ uçtaysa yeni mumla birlikte kay, değilse görünümü aynen koru
    const shift = view.to >= previousLength - 1 ? candleData.length - previousLength : 0;
    timeScale.setVisibleLogicalRange({ from: view.from + shift, to: view.to + shift });
  }, [candles, applySmartViewport]);

  // US-238: DB mumları çizilince son canlı değer hemen işlenir (sakin coinde yeni mesaj beklenmez)
  const redeliverLive = liveFeed.redeliver;
  React.useEffect(() => {
    redeliverLive();
  }, [candles, redeliverLive]);

  // Mount / unmount active VSF Engine Scripts whenever candles, symbol, TF, or toggles change
  React.useEffect(() => {
    const chart = chartApiRef.current;
    const candleSeries = candleSeriesRef.current;
    if (!chart || !candleSeries) return;

    let cancelled = false;

    // Cleanly detach any previously mounted script handles first
    for (const handle of mountedHandlesRef.current.values()) {
      handle.destroy();
    }
    mountedHandlesRef.current.clear();

    if (candles.length === 0 || activeScriptIds.length === 0) {
      setMountingScriptIds(new Set());
      setActiveLegendGroups([]);
      setLowerPaneHeaders([]);
      return;
    }

    const activeMetaList = activeScriptIds
      .map((id) => vsfScripts.find((s) => s.id === id))
      .filter((s): s is VsfScriptListItem => Boolean(s));

    if (activeMetaList.length === 0) {
      setActiveLegendGroups([]);
      setLowerPaneHeaders([]);
      return;
    }

    const getCandlesForTimeframe = async (tf: string): Promise<CandleItem[]> => {
      const cacheKey = `${selectedSymbol}:${tf}:${activeSymbolInfo?.lastSyncedAt || "v0"}`;
      const cached = auxCandlesCacheRef.current.get(cacheKey);
      if (cached) return cached;

      const res = await fetch(
        `/api/crypto-charts/candles?symbol=${encodeURIComponent(
          selectedSymbol
        )}&timeframe=${encodeURIComponent(tf)}`,
        { cache: "no-store" }
      );
      if (!res.ok) {
        throw new Error(`Failed to fetch ${tf} candles for ${selectedSymbol}`);
      }
      const data = (await res.json()) as CandlesApiResponse;
      const rows = Array.isArray(data.candles) ? data.candles : [];
      auxCandlesCacheRef.current.set(cacheKey, rows);
      return rows;
    };

    const getOnChainMetrics = async (asset: string) => {
      const key = asset.toUpperCase().trim();
      const cached = onChainCacheRef.current.get(key);
      if (cached) return cached;

      const res = await fetch(
        `/api/onchain-metrics?asset=${encodeURIComponent(key)}`,
        { cache: "no-store" }
      );
      if (!res.ok) {
        throw new Error(`Failed to fetch on-chain metrics for ${key}`);
      }
      const data = (await res.json()) as {
        rows?: Array<{
          time: number;
          date: string;
          priceUsd: number | null;
          marketCapUsd: number | null;
          mvrv: number | null;
          realizedCapUsd: number | null;
          supply: number | null;
          transferVolNtv: number | null;
        }>;
      };
      const rows = Array.isArray(data.rows) ? data.rows : [];
      onChainCacheRef.current.set(key, rows);
      return rows;
    };

    const getTaBotLevels = async (
      sym: string,
      tf: string
    ): Promise<VsfRunnerTaBotSnapshot | null> => {
      if (!sym || !tf) return null;
      const res = await fetch(
        `/api/ta-levels?symbol=${encodeURIComponent(sym)}&timeframe=${encodeURIComponent(tf)}`,
        { cache: "no-store" }
      );
      if (!res.ok) return null;
      const data = (await res.json().catch(() => ({}))) as {
        snapshot?: VsfRunnerTaBotSnapshot | null;
      };
      return data.snapshot ?? null;
    };

    const runAll = async () => {
      setMountingScriptIds(new Set(activeMetaList.map((s) => s.id)));
      const nextErrors: Record<string, string> = {};
      const nextLegends: Array<{ scriptId: string; entries: LegendEntry[] }> =
        [];

      for (const scriptMeta of activeMetaList) {
        if (cancelled) break;
        try {
          const cached = compiledCacheRef.current.get(scriptMeta.id);
          const expectedVersion = scriptMeta.updatedAt || "";
          let compiledCode =
            cached && cached.updatedAt === expectedVersion
              ? cached.compiledCode
              : "";

          if (!compiledCode) {
            const compRes = await fetch(
              `/api/vsf-scripts/${encodeURIComponent(scriptMeta.id)}/compile`,
              { cache: "no-store" }
            );
            const compJson = (await compRes.json().catch(() => ({}))) as {
              compiledCode?: string;
              updatedAt?: string;
              error?: string;
            };
            if (!compRes.ok || !compJson.compiledCode) {
              throw new Error(compJson.error || "Compile failed");
            }
            compiledCode = compJson.compiledCode;
            compiledCacheRef.current.set(scriptMeta.id, {
              updatedAt: compJson.updatedAt || expectedVersion,
              compiledCode,
            });
          }

          if (cancelled) break;

          const handle = await mountCompiledVsfScript(
            scriptMeta.id,
            scriptMeta.title,
            compiledCode,
            {
              chart,
              candleSeries,
              isDark,
              chartCandles: candles,
              timeframe,
              symbol: selectedSymbol,
              getCandlesForTimeframe,
              getOnChainMetrics,
              getTaBotLevels,
            }
          );

          if (cancelled) {
            handle.destroy();
            break;
          }

          mountedHandlesRef.current.set(scriptMeta.id, handle);
          const mainEntries = (handle.legendEntries || []).filter(
            (e) => e.scope !== "pane"
          );
          if (mainEntries.length > 0) {
            nextLegends.push({
              scriptId: scriptMeta.id,
              entries: mainEntries,
            });
          }
          syncScaleModeAcrossAllPanes(chart, isLogScaleRef.current);
        } catch (err) {
          nextErrors[scriptMeta.id] =
            err instanceof Error ? err.message : "Script execution error";
        } finally {
          if (!cancelled) {
            setMountingScriptIds((prev) => {
              const next = new Set(prev);
              next.delete(scriptMeta.id);
              return next;
            });
          }
        }
      }

      if (!cancelled) {
        setScriptErrors(nextErrors);
        setActiveLegendGroups(nextLegends);
        requestAnimationFrame(() => syncLowerPaneHeaders());
      }
    };

    void runAll();

    return () => {
      cancelled = true;
      for (const handle of mountedHandlesRef.current.values()) {
        handle.destroy();
      }
      mountedHandlesRef.current.clear();
    };
  }, [
    candles,
    selectedSymbol,
    timeframe,
    activeScriptIds,
    vsfScripts,
    activeSymbolInfo?.lastSyncedAt,
    onChainRefreshVersion,
    isDark,
  ]);

  // Sync Logarithmic / Linear scale mode across main chart AND all lower indicator panes
  const syncScaleModeAcrossAllPanes = React.useCallback(
    (chart: IChartApi | null, logEnabled: boolean) => {
      if (!chart) return;
      const mode = logEnabled
        ? PriceScaleMode.Logarithmic
        : PriceScaleMode.Normal;
      try {
        chart.priceScale("right").applyOptions({ mode });
      } catch {
        // non-fatal
      }
      try {
        for (const pane of chart.panes()) {
          try {
            pane.priceScale("right").applyOptions({ mode });
          } catch {
            // non-fatal if pane has no right price scale
          }
        }
      } catch {
        // non-fatal
      }
    },
    []
  );

  // Apply Logarithmic / Linear scale mode
  React.useEffect(() => {
    isLogScaleRef.current = isLogScale;
    syncScaleModeAcrossAllPanes(chartApiRef.current, isLogScale);
  }, [isLogScale, syncScaleModeAcrossAllPanes]);

  React.useEffect(() => {
    const onChange = () =>
      setFullscreen(
        cardRef.current && document.fullscreenElement === cardRef.current
          ? "native"
          : null
      );
    document.addEventListener("fullscreenchange", onChange);
    return () => document.removeEventListener("fullscreenchange", onChange);
  }, []);

  // Sabit katmanda Esc'i tarayıcı işlemez; <main> yığın bağlamı da yan menünün
  // altında kaldığı için geçici olarak yükseltilir
  React.useEffect(() => {
    if (fullscreen !== "overlay") return;
    const main = cardRef.current?.closest("main");
    if (main) main.style.zIndex = "40";
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setFullscreen(null);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      if (main) main.style.zIndex = "";
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [fullscreen]);

  const handleToggleFullscreen = async () => {
    if (fullscreen === "overlay") {
      setFullscreen(null);
      return;
    }
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else if (cardRef.current) await cardRef.current.requestFullscreen();
    } catch {
      // Desteklenmiyor veya reddedildi
      if (!document.fullscreenElement) setFullscreen("overlay");
    }
  };

  const fullscreenLabel = fullscreen
    ? isEn
      ? "Exit full screen"
      : "Tam Ekrandan Çık"
    : isEn
    ? "Full screen"
    : "Tam Ekran";

  const handleResetView = () => {
    applySmartViewport(candlesCountRef.current);
  };

  const handleTakeScreenshot = async () => {
    const chart = chartApiRef.current;
    if (!chart || !selectedSymbol || isCapturing) return;
    try {
      setIsCapturing(true);
      setErrorMessage(null);
      const activeTitles = visibleVsfScripts
        .filter((s) => activeScriptIds.includes(s.id))
        .map((s) => s.title);
      const mainPaneLegends = activeLegendGroups.flatMap((g) =>
        g.entries.map((e) => ({ label: e.label, color: e.color }))
      );
      const hasActiveTa = activeScriptIds.some((id) =>
        visibleTaScripts.some((s) => s.id === id)
      );
      const hasActiveOnchain = activeScriptIds.some((id) =>
        visibleOnchainScripts.some((s) => s.id === id)
      );
      const { copiedToClipboard } = await exportVsfBrandedChartScreenshot({
        chart,
        isDark,
        symbol: selectedSymbol,
        baseLabel:
          activeSymbolInfo && activeSymbolInfo.category !== "CRYPTO"
            ? activeSymbolInfo.baseAsset
            : undefined,
        quoteLabel:
          activeSymbolInfo && activeSymbolInfo.category !== "CRYPTO"
            ? activeSymbolInfo.quoteAsset
            : undefined,
        timeframe,
        isLogScale,
        spotPrice: latestCandleRef.current?.close ?? null,
        mode: hasActiveOnchain && !hasActiveTa ? "ONCHAIN" : "TA",
        activeScriptTitles: activeTitles,
        mainPaneLegends,
      });
      setRefreshStatus(
        copiedToClipboard
          ? isEn
            ? "Screenshot saved & copied"
            : "Screenshot indirildi & kopyalandı"
          : isEn
          ? "Screenshot saved (PNG)"
          : "Screenshot indirildi (PNG)"
      );
      setTimeout(() => setRefreshStatus(null), 4000);
    } catch (err) {
      setErrorMessage(
        err instanceof Error
          ? err.message
          : isEn
          ? "Failed to capture screenshot"
          : "Ekran görüntüsü alınamadı"
      );
    } finally {
      setIsCapturing(false);
    }
  };

  // US-159: yalnızca DB'den yeniden okur; dış kaynaktan çekmek otomatik turun işidir
  const handleRefresh = async () => {
    if (!selectedSymbol || isRefreshing) return;
    setIsRefreshing(true);
    setErrorMessage(null);
    try {
      const results = await Promise.all([
        loadSymbols(true),
        loadCandles(selectedSymbol, timeframe, true),
        // Açık on-chain scriptlerinin verisi; okunamazsa eski veri kalır
        ...Array.from(onChainCacheRef.current.keys()).map(async (asset) => {
          const res = await fetch(
            `/api/onchain-metrics?asset=${encodeURIComponent(asset)}`,
            { cache: "no-store" }
          );
          if (!res.ok) return false;
          const data = await res.json();
          if (!Array.isArray(data.rows)) return false;
          onChainCacheRef.current.set(asset, data.rows);
          return true;
        }),
      ]);
      if (results.includes(false)) throw new Error("partial");
      auxCandlesCacheRef.current.clear();
      setOnChainRefreshVersion((v) => v + 1);
    } catch {
      setErrorMessage(isEn ? "Refresh failed." : "Yenileme başarısız.");
    } finally {
      setIsRefreshing(false);
    }
  };

  // US-212: telefonda script satırları yerine şerit + alt panel
  const phoneRow = (script: VsfScriptListItem): PhoneScriptRow => {
    const guide = SCRIPT_GUIDES.find((g) => g.match.test(script.title));
    return {
      id: script.id,
      name: script.title.replace(/^VSF\s*[—–-]\s*/i, ""),
      guide,
      help: scriptGuide && Boolean(guide),
      active: activeScriptIds.includes(script.id),
      mounting: mountingScriptIds.has(script.id),
      error: scriptErrors[script.id],
    };
  };
  const lockedGuides = scriptGuide
    ? SCRIPT_GUIDES.filter(
        (g) =>
          (g.pro || visitor) &&
          (g.slug !== "chronos" || isChronosSymbol(selectedSymbol)) &&
          !vsfScripts.some((s) => g.match.test(s.title))
        // US-224: önce Basic, sonra Pro kilitlileri; kendi içinde menü sırası
      ).sort((a, b) => Number(Boolean(a.pro)) - Number(Boolean(b.pro)))
    : [];

  // Empty state when no crypto pairs have been synced to PostgreSQL yet
  if (!symbolsLoading && symbols.length === 0) {
    return (
      <section className={`${isDark ? "vsf-chart-dark " : ""}flex min-h-[460px] flex-col items-center justify-center rounded-2xl border border-[#E2E8F0] bg-white px-6 py-16 text-center text-[#0C0F16] shadow-sm`}>
        <div className="mb-4 inline-flex size-14 items-center justify-center rounded-2xl border border-emerald-500/30 bg-emerald-50 text-[#10B981]">
          <Database className="size-7" />
        </div>
        <h2 className="text-lg font-bold tracking-tight text-[#0C0F16]">
          {isEn
            ? "No Synced Crypto Candle Data Yet"
            : "Henüz Senkronize Kripto Mum Verisi Yok"}
        </h2>
        <p className="mt-2 max-w-md text-sm text-slate-600">
          {isEn
            ? "Populate the local PostgreSQL candle pool with the pilot sync command to unlock the Native VSF Vector chart terminal."
            : "Native VSF Vector grafik terminalini başlatmak için yerel PostgreSQL mum havuzunu pilot senkron komutuyla doldurun."}
        </p>
        <code className="mt-4 rounded-lg border border-slate-200 bg-slate-50 px-4 py-2 font-mono text-xs text-[#0C0F16]">
          node scripts/sync-crypto-pool.js --mode pilot
        </code>
      </section>
    );
  }

  return (
    <div
      ref={cardRef}
      data-vsf="chart-card"
      data-overlay={fullscreen === "overlay" ? "" : undefined}
      className={`${isDark ? "vsf-chart-dark " : ""}flex min-h-0 flex-1 flex-col overflow-hidden border-[#E2E8F0] bg-white text-[#0C0F16] ${
        fullscreen === "overlay"
          ? "fixed inset-0 z-50"
          : fullscreen === "native"
          ? ""
          : "rounded-2xl border shadow-xl"
      }`}
    >
      {/* Top Control Bar — Institutional VSF Vector Toolbar */}
      <div data-vsf="chart-toolbar" className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2 sm:px-4">
        {/* Left: Searchable Ticker Selector + 6 Timeframes */}
        <div className="flex flex-wrap items-center gap-2">
          <div
            data-vsf="chart-name"
            className={`inline-flex items-center gap-2 px-1 py-1.5 text-sm font-bold text-[#0C0F16]${
              liveEligible ? " max-[1099px]:py-px" : ""
            }`}
          >
            <span className="inline-block size-2 rounded-full bg-[#1ECB85]" />
            {/* US-238: dar masaüstünde gösterge adın altına iner; üst çubuk taşmaz, düğmeler kaymaz */}
            <span
              className={
                liveEligible
                  ? "inline-flex items-center gap-2 max-[1099px]:flex-col max-[1099px]:items-start max-[1099px]:gap-0"
                  : undefined
              }
            >
              <span
                data-testid="chart-symbol-name"
                className={`font-mono tracking-tight${liveEligible ? " max-[1099px]:leading-4" : ""}`}
              >
                {displayName || (isEn ? "Loading..." : "Yükleniyor...")}
              </span>
              {liveEligible && (
                <span
                  data-testid={liveFeed.live ? "chart-live-status" : undefined}
                  title={
                    isEn
                      ? "Live price. Scripts refresh every 15 minutes and when a candle closes; signals can change until the candle closes."
                      : "Fiyat canlı. Scriptler 15 dakikada bir ve mum kapanınca yenilenir; mum kapanmadan sinyaller değişebilir."
                  }
                  className={`font-mono text-[11px] font-normal text-slate-500 max-[1099px]:text-[10px] max-[1099px]:leading-3${
                    liveFeed.live ? "" : " invisible"
                  }`}
                >
                  {isEn ? "Live" : "Canlı"}
                </span>
              )}
            </span>
          </div>
          <button
            type="button"
            onClick={() => setTickerPanelOpen((o) => !o)}
            aria-expanded={tickerPanelOpen}
            data-vsf="symbol-button"
            className="inline-flex items-center gap-1 rounded-lg border border-[#CBD5E1] bg-white px-2.5 py-1 font-mono text-xs font-bold text-slate-700 hover:border-[#0C0F16] cursor-pointer lg:hidden"
          >
            <Search className="size-3.5" />
            <span data-vsf="symbol-button-label">{isEn ? "Symbols" : "Ürünler"}</span>
            {/* US-176: yalnızca dar ekranda görünür (member-mobile.css) */}
            <span data-vsf="symbol-button-name" className="hidden">
              {displayName}
              {/* US-239: telefonda sembol adının altında; genişlik ve yükseklik bağlanırken değişmez */}
              {liveEligible && (
                <span
                  data-testid={liveFeed.live ? "chart-live-status-phone" : undefined}
                  className={`block text-[9px] font-normal leading-3 text-slate-500${
                    liveFeed.live ? "" : " invisible"
                  }`}
                >
                  {isEn ? "Live" : "Canlı"}
                </span>
              )}
            </span>
          </button>

          <div className="hidden h-5 w-px bg-[#CBD5E1] sm:block" />

          {/* 6 Native Binance Timeframes */}
          <div
            role="group"
            aria-label={isEn ? "Timeframe Selector" : "Zaman Dilimi Seçici"}
            className="inline-flex items-center gap-0.5 rounded-lg border border-[#CBD5E1] bg-white p-0.5"
          >
            {VSF_CHART_TIMEFRAMES.map((tf) => {
              const available =
                !activeSymbolInfo ||
                activeSymbolInfo.availableTimeframes.includes(tf.id);
              const isActive = timeframe === tf.id;
              return (
                <button
                  key={tf.id}
                  type="button"
                  disabled={!available}
                  onClick={() => setTimeframe(tf.id)}
                  className={`rounded-md px-2.5 py-1 font-mono text-xs font-bold transition-all ${
                    isActive
                      ? "cursor-pointer bg-[#0C0F16] text-[#1ECB85] shadow-xs"
                      : available
                      ? "cursor-pointer text-slate-600 hover:bg-slate-100 hover:text-[#0C0F16]"
                      : "cursor-not-allowed text-[#CBD5E1]"
                  }`}
                >
                  {tf.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Right: Last Sync, Manual Delta Refresh, Smart Reset & Screenshot */}
        <div className="flex flex-wrap items-center gap-1.5">
          {/* Last Sync Indicator — US-238: canlıyken ve bağlanırken gösterilmez */}
          {showSyncInfo && (
            <div
              className="hidden items-center gap-1.5 rounded-lg border border-[#E2E8F0] bg-white px-2.5 py-1 font-mono text-[11px] text-slate-500 xl:inline-flex"
              title={
                isEn
                  ? `Last sync from ${sourceLabel}`
                  : `${sourceLabel} son senkron zamanı`
              }
            >
              <span>{isEn ? "Last sync:" : "Son senkron:"}</span>
              <span className="font-semibold text-[#0C0F16]">
                {formatSyncTimestamp(
                  activeSymbolInfo?.lastSyncedAt || onChainLastSyncedAt || null,
                  isEn
                )}
              </span>
              {autoLabel && <span data-testid="chart-auto-status">· {autoLabel}</span>}
            </div>
          )}

          {/* Refresh feedback badge */}
          {refreshStatus && (
            <span className="inline-flex items-center gap-1 rounded-lg border border-emerald-500/30 bg-emerald-50 px-2 py-1 font-mono text-[11px] font-semibold text-emerald-700">
              <Check className="size-3" />
              {refreshStatus}
            </span>
          )}

          {showRefreshButton && (
            <>
              <button
                type="button"
                onClick={handleRefresh}
                disabled={isRefreshing || !selectedSymbol}
                title={
                  isEn
                    ? "Reloads the latest data from the database. Data updates automatically every 15 min."
                    : "DB'deki son veriyi yeniden yükler. Veriler 15 dakikada bir otomatik güncellenir."
                }
                className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-600/30 bg-emerald-50 px-2.5 py-1.5 font-mono text-xs font-bold text-emerald-700 transition-colors hover:bg-emerald-100 disabled:opacity-50 cursor-pointer"
              >
                <RefreshCw
                  className={`size-3.5 ${isRefreshing ? "animate-spin" : ""}`}
                />
                <span>Refresh</span>
              </button>

              <div className="hidden h-5 w-px bg-[#CBD5E1] sm:block" />
            </>
          )}

          {/* Smart Reset View (autoScale + readable recent window) */}
          <button
            type="button"
            onClick={handleResetView}
            title={
              isEn
                ? "Reset Chart View (Auto-scale & latest candles)"
                : "Grafik Görünümünü Sıfırla (Otomatik ölçek ve güncel mumlar)"
            }
            className="inline-flex items-center gap-1 rounded-lg border border-[#CBD5E1] bg-white px-2.5 py-1.5 font-mono text-xs font-bold text-slate-700 transition-colors hover:bg-slate-100 hover:text-[#0C0F16] cursor-pointer"
          >
            <RotateCcw className="size-3.5" />
            <span className="hidden sm:inline">
              {isEn ? "Reset" : "Sıfırla"}
            </span>
          </button>

          {/* Branded VSF Trade PNG Screenshot Button */}
          {showScreenshotButton && (
          <button
            type="button"
            data-vsf="screenshot-button"
            onClick={handleTakeScreenshot}
            disabled={isCapturing || !selectedSymbol || candles.length === 0}
            aria-label={isEn ? "Screenshot" : "Ekran Görüntüsü"}
            title={
              isEn
                ? "Export VSF Trade branded PNG screenshot (downloads & copies to clipboard)"
                : "VSF Trade kurumsal PNG ekran görüntüsü al (indirir & panoya kopyalar)"
            }
            className="inline-flex items-center justify-center rounded-lg border border-[#CBD5E1] bg-white p-1.5 text-slate-700 transition-colors hover:bg-slate-100 hover:text-[#0C0F16] disabled:opacity-50 cursor-pointer"
          >
            {isCapturing ? (
              <Loader2 className="size-4 animate-spin text-[#10B981]" />
            ) : (
              <Camera className="size-4" />
            )}
          </button>
          )}

          <button
            type="button"
            onClick={handleToggleFullscreen}
            aria-label={fullscreenLabel}
            title={fullscreenLabel}
            className="inline-flex items-center justify-center rounded-lg border border-[#CBD5E1] bg-white p-1.5 text-slate-700 transition-colors hover:bg-slate-100 hover:text-[#0C0F16] cursor-pointer"
          >
            {fullscreen ? (
              <Minimize className="size-4" />
            ) : (
              <Maximize className="size-4" />
            )}
          </button>
        </div>
      </div>

      {/* Error Banner */}
      {errorMessage && (
        <div className="flex items-center justify-between gap-2 border-b border-rose-200 bg-rose-50 px-4 py-2 text-xs font-medium text-rose-700">
          <div className="flex items-center gap-2">
            <AlertCircle className="size-4 shrink-0" />
            <span>{errorMessage}</span>
          </div>
          <button
            type="button"
            onClick={() => setErrorMessage(null)}
            className="text-rose-500 hover:text-rose-800 cursor-pointer"
          >
            <X className="size-3.5" />
          </button>
        </div>
      )}

      {/* Active Indicator Legend Bar (Above the chart, never overlapping candles/panes) */}
      {activeLegendGroups.length > 0 && (
        <div data-vsf="indicator-legend" className="flex shrink-0 flex-wrap items-center gap-x-4 gap-y-1 border-b border-[#E2E8F0] bg-[#F8FAFC]/80 px-3 py-1 font-mono text-[11px] sm:px-4">
          {activeLegendGroups.map((group) => (
            <div
              key={group.scriptId}
              className="inline-flex flex-wrap items-center gap-2.5 rounded-md border border-[#E2E8F0] bg-white px-2.5 py-0.5 shadow-2xs"
            >
              {group.entries.map((entry) => (
                <span
                  key={`${group.scriptId}:${entry.label}`}
                  className="inline-flex items-center gap-1.5 font-semibold text-[#0C0F16]"
                >
                  <span
                    className="inline-block size-2 shrink-0 rounded-full"
                    style={{ backgroundColor: entry.color }}
                  />
                  <span>{entry.label}</span>
                </span>
              ))}
            </div>
          ))}
        </div>
      )}

      {/* Chart Canvas Area — Native VSF Vector White (#FFFFFF) */}
      <div data-vsf="chart-body" className="relative flex min-h-[260px] w-full flex-1">
      <div data-vsf="chart-canvas" className="relative min-h-[260px] min-w-0 flex-1 bg-white">
        {/* Dynamic Top-Left OHLC Legend (Pure Price Action — no volume) */}
        {legend && (
          <div data-vsf="ohlc" className="pointer-events-none absolute left-3 top-2.5 z-10 flex max-w-[calc(100%-6rem)] flex-wrap items-center gap-x-3 gap-y-1 rounded-lg border border-[#E2E8F0]/90 bg-white/90 px-3 py-1.5 font-mono text-[11px] tabular-nums shadow-xs backdrop-blur-xs">
            <span data-vsf="ohlc-name" className="font-bold text-[#0C0F16]">
              {displayName}{" "}
              <span className="rounded bg-[#0C0F16] px-1.5 py-0.5 text-[10px] text-[#1ECB85]">
                {timeframe === "1M" ? "1M" : timeframe.toUpperCase()}
              </span>
            </span>
            <span data-vsf="ohlc-date" className="text-slate-400">
              {formatLegendDate(legend.time)}
            </span>
            <span className="text-slate-500">
              O{" "}
              <strong className="font-semibold text-[#0C0F16]">
                {formatPrice(legend.open)}
              </strong>
            </span>
            <span className="text-slate-500">
              H{" "}
              <strong className="font-semibold text-[#0C0F16]">
                {formatPrice(legend.high)}
              </strong>
            </span>
            <span className="text-slate-500">
              L{" "}
              <strong className="font-semibold text-[#0C0F16]">
                {formatPrice(legend.low)}
              </strong>
            </span>
            <span className="text-[#64748B]">
              C{" "}
              <strong className="font-bold text-[#0C0F16]">
                {formatPrice(legend.close)}
              </strong>
            </span>
            <span
              className="font-bold"
              style={{
                color: legend.isUp
                  ? VSF_CHART_TOKENS.semantic.bullish
                  : VSF_CHART_TOKENS.semantic.bearish,
              }}
            >
              {legend.changePct >= 0 ? "+" : ""}
              {legend.changePct.toFixed(2)}%
            </span>
          </div>
        )}

        {/* Right Price Scale Quote Unit Badge */}
        <div data-vsf="quote-badge" className="pointer-events-none absolute right-2 top-2 z-10 select-none rounded bg-white/85 px-1.5 py-0.5 font-mono text-[10px] font-semibold tracking-wider text-[#64748B]">
          {activeSymbolInfo?.quoteAsset || ""}
        </div>

        {/* Centered Diagonal Single-Line "VSF TRADE" Watermark (-26deg, 3.6% opacity) */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 z-[5] flex items-center justify-center overflow-hidden select-none"
        >
          <span
            className="font-sans whitespace-nowrap font-extrabold tracking-[0.12em] uppercase"
            style={{
              color: palette.ink,
              opacity: palette.watermarkOpacity,
              transform: `rotate(${VSF_CHART_TOKENS.watermark.rotateDeg}deg)`,
              fontSize: "clamp(48px, 6.5vw, 108px)",
              lineHeight: 1,
            }}
          >
            {VSF_CHART_TOKENS.watermark.text}
          </span>
        </div>

        {/* Loading Overlay */}
        {(symbolsLoading || candlesLoading) && (
          <div className="absolute inset-0 z-20 flex items-center justify-center bg-white/75 backdrop-blur-[1px]">
            <div className="inline-flex items-center gap-2 rounded-xl border border-[#E2E8F0] bg-white px-4 py-2.5 font-mono text-xs font-semibold text-[#0C0F16] shadow-md">
              <Loader2 className="size-4 animate-spin text-[#1ECB85]" />
              <span>
                {isEn
                  ? `Loading ${selectedSymbol || "chart"} (${timeframe})...`
                  : `${selectedSymbol || "Grafik"} (${timeframe}) yükleniyor...`}
              </span>
            </div>
          </div>
        )}

        {/* lightweight-charts Mount Node */}
        <div ref={chartContainerRef} data-vsf="chart-mount" className="h-full w-full" />

        {/* Lower-Pane Indicator Headers (Positioned directly at the top edge of each lower pane) */}
        {lowerPaneHeaders.map((p) => (
          <div
            key={`pane-hdr-${p.paneIndex}`}
            data-vsf="pane-header"
            style={{ top: p.top }}
            className="pointer-events-none absolute left-0 z-10 inline-flex items-center gap-1.5 rounded-br-md border-b border-r border-[#E2E8F0] bg-[#F8FAFC]/95 px-2.5 py-0.5 font-mono text-[11px] font-bold text-[#0C0F16] shadow-2xs"
          >
            <span className="inline-block size-2 shrink-0 rounded-full bg-[#1ECB85]" />
            <span>{p.title}</span>
          </div>
        ))}

        {/* TradingView-style Bottom-Right Logarithmic Scale Toggle */}
        <button
          type="button"
          onClick={() => setIsLogScale((v) => !v)}
          aria-pressed={isLogScale}
          aria-label={isEn ? "Logarithmic Scale" : "Logaritmik Ölçek"}
          title={isEn ? "Logarithmic Scale" : "Logaritmik Ölçek"}
          className={`absolute bottom-1.5 right-1.5 z-20 rounded-md border px-2 py-0.5 font-mono text-[11px] font-bold lowercase tracking-tight shadow-xs transition-colors cursor-pointer ${
            isLogScale
              ? "border-[#0C0F16] bg-[#0C0F16] text-[#1ECB85]"
              : "border-[#CBD5E1] bg-white/95 text-slate-500 hover:border-[#0C0F16] hover:text-[#0C0F16]"
          }`}
        >
          log
        </button>
      </div>

      {/* Ticker panel: sağda sabit (≥1024px), dar ekranda aç/kapa katman */}
      <div
        data-testid="chart-ticker-panel"
        className={`${
          tickerPanelOpen ? "flex" : "hidden"
        } absolute inset-y-0 right-0 z-30 w-52 shrink-0 flex-col border-l border-[#E2E8F0] bg-white shadow-2xl lg:static lg:flex lg:shadow-none`}
      >
        <div
          role="group"
          data-vsf="ticker-categories"
          className="flex shrink-0 flex-wrap gap-0.5 border-b border-[#E2E8F0] bg-[#F8FAFC] p-1"
        >
          {visibleCategories.map((c) => (
            <button
              key={c.id}
              type="button"
              aria-pressed={activeCategory === c.id}
              onClick={() => {
                setTickerCategory(c.id);
                setTickerSearch("");
              }}
              className={`rounded-md px-2 py-1 font-mono text-[11px] font-bold transition-colors cursor-pointer ${
                activeCategory === c.id
                  ? "bg-[#0C0F16] text-[#1ECB85]"
                  : "text-slate-600 hover:bg-slate-100 hover:text-[#0C0F16]"
              }`}
            >
              {isEn ? c.en : c.tr}
            </button>
          ))}
          {/* US-176: tam ekran panel dar ekranda açma düğmesini örter */}
          <button
            type="button"
            data-vsf="ticker-close"
            aria-label={isEn ? "Close" : "Kapat"}
            onClick={() => setTickerPanelOpen(false)}
            className="hidden items-center justify-center rounded-md text-slate-600 cursor-pointer"
          >
            <X className="size-4" />
          </button>
        </div>
        <div className="flex shrink-0 items-center gap-2 border-b border-[#E2E8F0] px-2.5 py-1.5">
          <Search className="size-3.5 shrink-0 text-slate-400" />
          <input
            type="text"
            value={tickerSearch}
            onChange={(e) => setTickerSearch(e.target.value)}
            aria-label={isEn ? "Search symbols" : "Ürün ara"}
            placeholder={isEn ? "Search..." : "Ara..."}
            style={{
              backgroundColor: isDark ? "#141925" : "#ffffff",
              color: isDark ? "#E4E9F1" : "#0C0F16",
            }}
            className={`w-full min-w-0 !border-0 !shadow-none text-xs font-medium placeholder:!text-slate-400 focus:outline-none ${
              isDark ? "" : "!bg-white !text-[#0C0F16]"
            }`}
          />
        </div>
        <div className="relative min-h-0 flex-1">
          {/* Liste kendi içinde kayar; grafiğin yüksekliğini büyütmez */}
          <div className="absolute inset-0 overflow-y-auto py-1">
            {filteredSymbols.length === 0 ? (
              <div className="px-3 py-4 text-center text-xs text-slate-500">
                {isEn ? "No matching symbol" : "Eşleşen ürün yok"}
              </div>
            ) : (
              filteredSymbols.map((item) => {
                const isSelected = item.symbol === selectedSymbol;
                const isFavorite = favorites.includes(item.symbol);
                const favoriteLabel = isFavorite
                  ? isEn
                    ? "Remove from favorites"
                    : "Favorilerden çıkar"
                  : isEn
                  ? "Add to favorites"
                  : "Favorilere ekle";
                return (
                  <div
                    key={item.symbol}
                    data-vsf="ticker-row"
                    className={`flex w-full items-center transition-colors ${
                      isSelected ? "bg-emerald-50" : "hover:bg-slate-50"
                    }`}
                  >
                    <button
                      type="button"
                      aria-pressed={isFavorite}
                      aria-label={favoriteLabel}
                      title={favoriteLabel}
                      onClick={() => favoritesStore.toggle(item.symbol)}
                      className="shrink-0 py-1.5 pl-3 pr-1 cursor-pointer"
                    >
                      <Star
                        className={`size-3.5 ${
                          isFavorite
                            ? "fill-amber-400 text-amber-500"
                            : "text-slate-400 opacity-60 hover:opacity-100"
                        }`}
                      />
                    </button>
                    <button
                      type="button"
                      aria-current={isSelected}
                      onClick={() => {
                        setSelectedSymbol(item.symbol);
                        setTickerCategory(item.category);
                        setTickerPanelOpen(false);
                      }}
                      className="flex min-w-0 flex-1 items-center justify-between py-1.5 pl-1 pr-3 text-left font-mono text-xs font-bold text-[#0C0F16] cursor-pointer"
                    >
                      <span>{item.baseAsset}</span>
                      {isSelected && <Check className="size-3.5 text-[#10B981]" />}
                    </button>
                  </div>
                );
              })
            )}
          </div>
        </div>
      </div>
      </div>

      {/* VSF Engine Scripts Overlay Toggle Bar (TA Scripts + Onchain Scripts beneath the chart) */}
      {showVsfScripts && phone && (
        <PhoneScripts
          isEn={isEn}
          pending={scriptsPending}
          technical={visibleTaScripts.map(phoneRow)}
          onchain={isOnchainSupportedSymbol && hasOnchainScripts ? visibleOnchainScripts.map(phoneRow) : []}
          locked={lockedGuides}
          onToggle={toggleVsfScript}
          onClear={clearAllVsfScripts}
          onReload={
            showRefreshButton
              ? () => {
                  compiledCacheRef.current.clear();
                  void loadVsfScripts();
                }
              : undefined
          }
          reloading={vsfScriptsLoading}
        />
      )}

      {showVsfScripts && !phone && (
      <div data-vsf="script-bar" className="flex shrink-0 flex-col divide-y divide-[#E2E8F0] border-t border-[#E2E8F0] bg-[#F8FAFC]">
        {/* Row 1: TA Scripts */}
        <div data-vsf="script-row" className="flex flex-col gap-1.5 px-3 py-2 sm:px-4">
          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={toggleAllTaScripts}
              disabled={firstRowScripts.length === 0}
              title={
                firstRowScripts.length === 0
                  ? undefined
                  : allTaScriptsActive
                  ? isEn
                    ? `Click to disable all ${singleScriptRow ? "VSF" : "TA"} scripts`
                    : `Tüm ${singleScriptRow ? "VSF" : "TA"} scriptlerini kapatmak için tıklayın`
                  : isEn
                  ? `Click to enable all ${singleScriptRow ? "VSF" : "TA"} scripts`
                  : `Tüm ${singleScriptRow ? "VSF" : "TA"} scriptlerini açmak için tıklayın`
              }
              className="inline-flex items-center gap-1.5 rounded-md px-1.5 py-0.5 font-mono text-[11px] font-bold uppercase tracking-wider text-[#0C0F16] transition-colors hover:bg-[#E2E8F0]/70 disabled:cursor-default disabled:hover:bg-transparent cursor-pointer"
            >
              <Cpu className="size-3.5 text-[#1ECB85]" />
              <span lang={singleScriptRow ? "en" : undefined}>{singleScriptRow ? "VSF Scripts" : isEn ? "TA Scripts" : "TA Scriptleri"}</span>
              {firstRowScripts.length > 0 && (
                <span
                  className={`rounded px-1.5 py-0.5 text-[10px] font-semibold transition-colors ${
                    allTaScriptsActive
                      ? "bg-[#0C0F16] text-[#1ECB85]"
                      : "bg-[#E2E8F0] text-slate-600"
                  }`}
                >
                  {activeTaScriptCount}/{firstRowScripts.length}
                </span>
              )}
            </button>

            <div className="flex items-center gap-1.5">
              {activeScriptIds.length > 0 && (
                <button
                  type="button"
                  onClick={clearAllVsfScripts}
                  className="rounded-md border border-[#CBD5E1] bg-white px-2 py-1 font-mono text-[10px] font-semibold text-slate-600 transition-colors hover:border-rose-300 hover:text-rose-600 cursor-pointer"
                >
                  {isEn ? "Clear All" : "Tümünü Kapat"}
                </button>
              )}
              {showRefreshButton && (
                <button
                  type="button"
                  onClick={() => {
                    compiledCacheRef.current.clear();
                    void loadVsfScripts();
                  }}
                  title={
                    isEn
                      ? "Reload VSF Scripts list"
                      : "VSF Scripts listesini yenile"
                  }
                  className="inline-flex items-center justify-center rounded-md border border-[#CBD5E1] bg-white p-1 text-slate-500 transition-colors hover:border-[#0C0F16] hover:text-[#0C0F16] cursor-pointer"
                >
                  <RefreshCw
                    className={`size-3 ${vsfScriptsLoading ? "animate-spin" : ""}`}
                  />
                </button>
              )}
            </div>
          </div>

          {scriptsPending ? (
            <span className="inline-flex items-center gap-1.5 font-mono text-[11px] text-slate-500">
              <Loader2 className="size-3 animate-spin text-[#1ECB85]" />
              {isEn ? "Loading scripts..." : "Scriptler yükleniyor..."}
            </span>
          ) : firstRowScripts.length === 0 ? (
            <span className="font-mono text-[11px] text-slate-400">
              {isEn
                ? "No TA scripts yet — add one in Library → VSF Scripts"
                : "Henüz TA scripti yok — Kütüphane → VSF Scripts'ten ekleyin"}
            </span>
          ) : (
            <div data-vsf="script-list" className="flex flex-wrap items-center gap-1.5">
              {firstRowScripts.map((script) => {
                const isActive = activeScriptIds.includes(script.id);
                const isMounting = mountingScriptIds.has(script.id);
                const errMsg = scriptErrors[script.id];
                const guide = scriptGuide ? SCRIPT_GUIDES.find((g) => g.match.test(script.title)) : undefined;
                return (
                  <span key={script.id} className="inline-flex items-center">
                  <button
                    type="button"
                    onClick={() => toggleVsfScript(script.id)}
                    aria-pressed={isActive}
                    title={
                      errMsg
                        ? `Error: ${errMsg}`
                        : isActive
                        ? isEn
                          ? `Hide ${script.title}`
                          : `${script.title} gizle`
                        : isEn
                        ? `Show ${script.title} on chart`
                        : `${script.title} grafikte göster`
                    }
                    className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 font-mono text-[11px] font-semibold transition-all cursor-pointer ${
                      errMsg
                        ? "border-rose-400 bg-rose-50 text-rose-700"
                        : isActive
                        ? "border-[#0C0F16] bg-[#0C0F16] text-white shadow-xs"
                        : "border-[#CBD5E1] bg-white text-slate-700 hover:border-[#0C0F16] hover:text-[#0C0F16]"
                    }`}
                  >
                    {isMounting ? (
                      <Loader2 className="size-3 animate-spin text-[#1ECB85]" />
                    ) : (
                      <span
                        className={`inline-block size-2 rounded-full ${
                          errMsg
                            ? "bg-rose-500"
                            : isActive
                            ? "bg-[#1ECB85]"
                            : "bg-slate-300"
                        }`}
                      />
                    )}
                    <span className="max-w-[260px] truncate">{script.title}</span>
                  </button>
                  {guide && <ScriptHelp guide={guide} isEn={isEn} compact />}
                  </span>
                );
              })}
              {/* US-184/224: yetkide olmayan scriptler; kod ve veri gelmez, yalnızca rehber */}
              {lockedGuides.map((g) => (
                <ScriptHelp key={g.slug} guide={g} isEn={isEn} locked />
              ))}
            </div>
          )}
        </div>

        {/* Row 2: Onchain Scripts (only shown for BTCUSDT & ETHUSDT) */}
        {!singleScriptRow && isOnchainSupportedSymbol && hasOnchainScripts && (
        <div data-vsf="script-row" className="flex flex-col gap-1.5 px-3 py-2 sm:px-4">
          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={toggleAllOnchainScripts}
              disabled={visibleOnchainScripts.length === 0}
              title={
                visibleOnchainScripts.length === 0
                  ? undefined
                  : allOnchainScriptsActive
                  ? isEn
                    ? "Click to disable all Onchain scripts"
                    : "Tüm Onchain scriptlerini kapatmak için tıklayın"
                  : isEn
                  ? "Click to enable all Onchain scripts"
                  : "Tüm Onchain scriptlerini açmak için tıklayın"
              }
              className="inline-flex items-center gap-1.5 rounded-md px-1.5 py-0.5 font-mono text-[11px] font-bold uppercase tracking-wider text-[#0C0F16] transition-colors hover:bg-[#E2E8F0]/70 disabled:cursor-default disabled:hover:bg-transparent cursor-pointer"
            >
              <Activity className="size-3.5 text-[#2563EB]" />
              <span>{isEn ? "Onchain Scripts" : "Onchain Scriptleri"}</span>
              {visibleOnchainScripts.length > 0 && (
                <span
                  className={`rounded px-1.5 py-0.5 text-[10px] font-semibold transition-colors ${
                    allOnchainScriptsActive
                      ? "bg-[#0C0F16] text-[#1ECB85]"
                      : "bg-[#E2E8F0] text-slate-600"
                  }`}
                >
                  {activeOnchainScriptCount}/{visibleOnchainScripts.length}
                </span>
              )}
            </button>
          </div>

          {scriptsPending ? (
            <span className="inline-flex items-center gap-1.5 font-mono text-[11px] text-slate-500">
              <Loader2 className="size-3 animate-spin text-[#2563EB]" />
              {isEn ? "Loading scripts..." : "Scriptler yükleniyor..."}
            </span>
          ) : visibleOnchainScripts.length === 0 ? (
            <span className="font-mono text-[11px] text-slate-400">
              {isEn
                ? `Onchain indicators are available for BTC & ETH pairs`
                : `Onchain indikatörleri BTC ve ETH paritelerinde aktiftir`}
            </span>
          ) : (
            <div data-vsf="script-list" className="flex flex-wrap items-center gap-1.5">
                {visibleOnchainScripts.map((script) => {
                  const isActive = activeScriptIds.includes(script.id);
                  const isMounting = mountingScriptIds.has(script.id);
                  const errMsg = scriptErrors[script.id];
                  return (
                    <button
                      key={script.id}
                      type="button"
                      onClick={() => toggleVsfScript(script.id)}
                      aria-pressed={isActive}
                      title={
                        errMsg
                          ? `Error: ${errMsg}`
                          : isActive
                          ? isEn
                            ? `Hide ${script.title}`
                            : `${script.title} gizle`
                          : isEn
                          ? `Show ${script.title} on chart`
                          : `${script.title} grafikte göster`
                      }
                      className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 font-mono text-[11px] font-semibold transition-all cursor-pointer ${
                        errMsg
                          ? "border-rose-400 bg-rose-50 text-rose-700"
                          : isActive
                          ? "border-[#0C0F16] bg-[#0C0F16] text-white shadow-xs"
                          : "border-[#CBD5E1] bg-white text-slate-700 hover:border-[#0C0F16] hover:text-[#0C0F16]"
                      }`}
                    >
                      {isMounting ? (
                        <Loader2 className="size-3 animate-spin text-[#1ECB85]" />
                      ) : (
                        <span
                          className={`inline-block size-2 rounded-full ${
                            errMsg
                              ? "bg-rose-500"
                              : isActive
                              ? "bg-[#1ECB85]"
                              : "bg-slate-300"
                          }`}
                        />
                      )}
                      <span className="max-w-[260px] truncate">{script.title}</span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </div>
      )}

      {/* Subtle Footer Bar */}
      <div data-vsf="chart-footer" className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-t border-[#E2E8F0] bg-[#F8FAFC] px-4 py-1 font-mono text-[11px] text-slate-500">
        <div className="flex items-center gap-3">
          <span>
            <strong className="text-[#0C0F16]">VSF Charts</strong>{" "}
            · {isEn ? "Local PostgreSQL Pool" : "Yerel PostgreSQL Havuzu"}
          </span>
          <span className="hidden sm:inline">·</span>
          <span className="hidden sm:inline">
            {candles.length.toLocaleString()} {isEn ? "candles" : "mum"}
          </span>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <span>{isLogScale ? "LOG" : "LIN"}</span>
          <span>·</span>
          <span data-testid="chart-source-label">{sourceLabel}</span>
          {/* US-197: xl altında üstteki gösterge gizli; son senkron burada görünür */}
          {showSyncInfo && (
            <span data-testid="chart-last-sync-footer" className="xl:hidden">
              · {isEn ? "Last sync:" : "Son senkron:"}{" "}
              {formatSyncTimestamp(activeSymbolInfo?.lastSyncedAt || onChainLastSyncedAt || null, isEn)}
            </span>
          )}
          <span>·</span>
          <a
            href="https://www.tradingview.com/"
            target="_blank"
            rel="noopener noreferrer"
            data-testid="chart-attribution"
            className="underline"
          >
            Charts powered by TradingView Lightweight Charts™ · Copyright (c) 2025 TradingView, Inc.
          </a>
        </div>
      </div>
    </div>
  );
}
