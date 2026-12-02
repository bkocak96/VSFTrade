"use client";

import * as React from "react";
import { TechnicalAnalysisTab } from "@/components/tabs/TechnicalAnalysisTab";
import { FundamentalTab } from "@/components/tabs/FundamentalTab";
import { PriceActionClassTab } from "@/components/tabs/PriceActionClassTab";
import { TradingViewScriptsTab } from "@/components/tabs/TradingViewScriptsTab";
import { AnalysisPdfsTab } from "@/components/tabs/AnalysisPdfsTab";
import { RiskManagementTab } from "@/components/tabs/RiskManagementTab";
import { PortfolioManagementTab } from "@/components/tabs/PortfolioManagementTab";
import { TradingMasterKingTab } from "@/components/tabs/TradingMasterKingTab";
import { BacktestManagementTab } from "@/components/tabs/BacktestManagementTab";
import { LivetestManagementTab } from "@/components/tabs/LivetestManagementTab";
import { BackupControls } from "@/components/BackupControls";
import { LanguageProvider, useLanguage } from "@/lib/i18n";
import { ThemeProvider, useTheme } from "@/lib/theme";
import {
  CandlestickChart,
  GraduationCap,
  TerminalSquare,
  Sparkles,
  FileText,
  ShieldAlert,
  Wallet,
  Crown,
  FlaskConical,
  Radio,
  Globe,
  House,
  PanelLeftClose,
  PanelLeftOpen,
  Moon,
  Sun,
} from "lucide-react";

type DashboardTab = "technical" | "fundamental" | "ta-reports" | "fa-reports";
type PortfolioSubTab = "overview" | "master-king";
type ActiveView =
  | DashboardTab
  | "risk-management"
  | "portfolio-management"
  | "backtest-management"
  | "livetest-management"
  | "pa-class"
  | "tv-scripts";

function HomePageContent() {
  const [activeView, setActiveView] = React.useState<ActiveView>("technical");
  const [lastDashboardTab, setLastDashboardTab] =
    React.useState<DashboardTab>("technical");
  const [portfolioSubTab, setPortfolioSubTab] =
    React.useState<PortfolioSubTab>("overview");
  const [isSidebarCollapsed, setIsSidebarCollapsed] =
    React.useState<boolean>(false);
  const [livetestEngineEnabled, setLivetestEngineEnabled] =
    React.useState<boolean>(false);
  const livetestEngineEnabledRef = React.useRef<boolean>(false);
  const lastTriggered15mSlotRef = React.useRef<number>(0);

  React.useEffect(() => {
    livetestEngineEnabledRef.current = livetestEngineEnabled;
  }, [livetestEngineEnabled]);
  const {
    language: selectedLanguage,
    setLanguage: setSelectedLanguage,
    isEn,
  } = useLanguage();
  const { theme, setTheme } = useTheme();

  React.useEffect(() => {
    try {
      if (localStorage.getItem("vsftrade_sidebar_collapsed") === "1") {
        setIsSidebarCollapsed(true);
      }
    } catch {
      // Ignore localStorage access errors
    }
  }, []);

  // Global Livetest Engine: Startup Catch-Up & 15m Candle Close Scheduler
  React.useEffect(() => {
    let cancelled = false;
    const min15Ms = 15 * 60 * 1000;

    const triggerBackgroundSyncAndScan = async (
      reason: "STARTUP_CATCHUP" | "15M_CANDLE_CLOSE"
    ) => {
      try {
        const res = await fetch("/api/livetests", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            action: "sync_and_scan",
            reason,
            dispatchToTaBot: true,
          }),
        });
        if (res.ok) {
          window.dispatchEvent(
            new CustomEvent("vsftrade-livetest-scan-completed")
          );
        }
      } catch {
        // Ignore background sync error
      }
    };

    const initEngineState = async () => {
      try {
        const res = await fetch("/api/livetests", { cache: "no-store" });
        if (!res.ok || cancelled) return;
        const json = await res.json();
        const cfg = json?.engineConfig;
        if (!cfg) return;
        const isEnabled = Boolean(cfg.enabled);
        setLivetestEngineEnabled(isEnabled);

        if (isEnabled) {
          const nowMs = Date.now();
          const nowSlot = Math.floor(nowMs / min15Ms);
          const lastDispatchMs = cfg.lastTaBotDispatchAt
            ? new Date(cfg.lastTaBotDispatchAt).getTime()
            : 0;
          const lastDispatchSlot =
            lastDispatchMs > 0 ? Math.floor(lastDispatchMs / min15Ms) : 0;
          if (lastDispatchSlot >= nowSlot) {
            lastTriggered15mSlotRef.current = lastDispatchSlot;
          } else if (nowMs - nowSlot * min15Ms >= 5000) {
            lastTriggered15mSlotRef.current = nowSlot;
            void triggerBackgroundSyncAndScan("STARTUP_CATCHUP");
          }
        }
      } catch {
        // Ignore initial check error
      }
    };

    void initEngineState();

    const onEngineChanged = (e: Event) => {
      const custom = e as CustomEvent;
      if (custom.detail && typeof custom.detail.enabled === "boolean") {
        setLivetestEngineEnabled(custom.detail.enabled);
        if (custom.detail.lastTaBotDispatchAt) {
          const dispatchMs = new Date(
            custom.detail.lastTaBotDispatchAt
          ).getTime();
          if (dispatchMs > 0) {
            lastTriggered15mSlotRef.current = Math.floor(dispatchMs / min15Ms);
          }
        }
      }
    };
    window.addEventListener(
      "vsftrade-livetest-engine-changed",
      onEngineChanged
    );

    const interval = setInterval(() => {
      if (!livetestEngineEnabledRef.current) return;
      const nowMs = Date.now();
      const currentSlot = Math.floor(nowMs / min15Ms);
      const slotElapsedSec = Math.floor((nowMs - currentSlot * min15Ms) / 1000);

      if (
        slotElapsedSec >= 5 &&
        currentSlot > lastTriggered15mSlotRef.current
      ) {
        lastTriggered15mSlotRef.current = currentSlot;
        void triggerBackgroundSyncAndScan("15M_CANDLE_CLOSE");
      }
    }, 1000);

    return () => {
      cancelled = true;
      window.removeEventListener(
        "vsftrade-livetest-engine-changed",
        onEngineChanged
      );
      clearInterval(interval);
    };
  }, []);

  const toggleSidebar = React.useCallback(() => {
    setIsSidebarCollapsed((prev) => {
      const next = !prev;
      try {
        localStorage.setItem("vsftrade_sidebar_collapsed", next ? "1" : "0");
      } catch {
        // Ignore localStorage write errors
      }
      return next;
    });
  }, []);

  const isDashboardView =
    activeView === "technical" ||
    activeView === "fundamental" ||
    activeView === "ta-reports" ||
    activeView === "fa-reports";

  const handleSelectDashboardTab = (tab: DashboardTab) => {
    setLastDashboardTab(tab);
    setActiveView(tab);
  };

  return (
    <div className="min-h-screen bg-[#04060B] text-slate-100 selection:bg-emerald-500/30 selection:text-emerald-200 relative overflow-x-hidden flex">
      {/* Orbital Telemetry Deep Space Grid & Star Reticle Texture */}
      <div
        className="pointer-events-none fixed inset-0 opacity-65"
        style={{
          backgroundImage:
            "radial-gradient(circle at center, rgba(34,211,238,0.06) 1px, transparent 1px), linear-gradient(to right, rgba(30,41,59,0.28) 1px, transparent 1px), linear-gradient(to bottom, rgba(30,41,59,0.28) 1px, transparent 1px)",
          backgroundSize: "36px 36px",
        }}
      />

      {/* Ambient Top Quasar Emerald & Cyan Orbital Glow */}
      <div className="pointer-events-none fixed inset-x-0 top-0 h-80 bg-[radial-gradient(ellipse_65%_50%_at_55%_-10%,rgba(16,185,129,0.11),rgba(34,211,238,0.06)_45%,transparent)]" />

      {/* Left Fixed Collapsible Sidebar Navigation */}
      <aside
        className={`fixed inset-y-0 left-0 z-30 flex flex-col justify-between border-r border-[#1E293B]/90 bg-[#060911]/95 py-5 h-screen overflow-y-auto overflow-x-hidden backdrop-blur-md transition-all duration-200 ${
          isSidebarCollapsed ? "w-[68px] px-2.5" : "w-64 px-4"
        }`}
      >
        <div>
          {/* Top Row: Home Button + Sidebar Collapse/Expand Toggle */}
          <div
            className={`mb-6 flex items-center ${
              isSidebarCollapsed
                ? "flex-col gap-2"
                : "justify-between gap-2"
            }`}
          >
            <button
              type="button"
              onClick={() => handleSelectDashboardTab("technical")}
              className={`group flex items-center rounded-xl text-sm font-semibold text-slate-200 transition-colors hover:bg-[#0c111d] hover:text-emerald-300 cursor-pointer ${
                isSidebarCollapsed
                  ? "w-full justify-center px-0 py-2.5"
                  : "flex-1 gap-3 px-3.5 py-2.5"
              }`}
              title={isEn ? "Home" : "Ana Sayfa"}
            >
              <House className="size-4 shrink-0 text-emerald-400" />
              {!isSidebarCollapsed && (
                <span>{isEn ? "Home" : "Ana Sayfa"}</span>
              )}
            </button>

            <button
              type="button"
              onClick={toggleSidebar}
              aria-label={
                isSidebarCollapsed
                  ? isEn
                    ? "Expand Sidebar"
                    : "Menüyü Genişlet"
                  : isEn
                  ? "Collapse Sidebar"
                  : "Menüyü Daralt"
              }
              title={
                isSidebarCollapsed
                  ? isEn
                    ? "Expand Sidebar"
                    : "Menüyü Genişlet"
                  : isEn
                  ? "Collapse Sidebar (Icon Mode)"
                  : "Menüyü Daralt (İkon Modu)"
              }
              className={`inline-flex items-center justify-center rounded-xl border border-slate-800/80 bg-[#0b101b] text-slate-400 transition-all hover:border-emerald-500/40 hover:bg-emerald-500/10 hover:text-emerald-300 cursor-pointer shrink-0 ${
                isSidebarCollapsed ? "w-full py-2" : "size-9"
              }`}
            >
              {isSidebarCollapsed ? (
                <PanelLeftOpen className="size-4" />
              ) : (
                <PanelLeftClose className="size-4" />
              )}
            </button>
          </div>

          {/* Primary Navigation: WORKSPACE */}
          <div>
            {!isSidebarCollapsed && (
              <div className="px-3.5 mb-2 text-[11px] font-semibold uppercase tracking-widest text-slate-500">
                {isEn ? "WORKSPACE" : "ÇALIŞMA ALANI"}
              </div>
            )}
            <nav className="space-y-1.5">
              <button
                type="button"
                onClick={() => handleSelectDashboardTab(lastDashboardTab)}
                title={isEn ? "Trades & Analysis" : "İşlemler & Analizler"}
                className={`flex w-full items-center whitespace-nowrap rounded-xl text-sm font-medium transition-all cursor-pointer border ${
                  isSidebarCollapsed
                    ? "justify-center px-0 py-2.5"
                    : "gap-3 px-3.5 py-2.5"
                } ${
                  isDashboardView
                    ? "border-emerald-500/50 bg-emerald-500/12 text-emerald-300 shadow-[0_0_15px_rgba(16,185,129,0.14)]"
                    : "border-transparent text-slate-300 hover:bg-[#0c111d] hover:text-white"
                }`}
              >
                <CandlestickChart
                  className={`size-4 shrink-0 ${
                    isDashboardView ? "text-emerald-400" : "text-slate-400"
                  }`}
                />
                {!isSidebarCollapsed && (
                  <span>
                    {isEn ? "Trades & Analysis" : "İşlemler & Analizler"}
                  </span>
                )}
              </button>

              <button
                type="button"
                onClick={() => setActiveView("risk-management")}
                title={isEn ? "Risk Management" : "Risk Yönetimi"}
                className={`flex w-full items-center whitespace-nowrap rounded-xl text-sm font-medium transition-all cursor-pointer border ${
                  isSidebarCollapsed
                    ? "justify-center px-0 py-2.5"
                    : "gap-3 px-3.5 py-2.5"
                } ${
                  activeView === "risk-management"
                    ? "border-emerald-500/50 bg-emerald-500/12 text-emerald-300 shadow-[0_0_15px_rgba(16,185,129,0.14)]"
                    : "border-transparent text-slate-300 hover:bg-[#0c111d] hover:text-white"
                }`}
              >
                <ShieldAlert
                  className={`size-4 shrink-0 ${
                    activeView === "risk-management"
                      ? "text-emerald-400"
                      : "text-slate-400"
                  }`}
                />
                {!isSidebarCollapsed && (
                  <span>{isEn ? "Risk Management" : "Risk Yönetimi"}</span>
                )}
              </button>

              <button
                type="button"
                onClick={() => setActiveView("portfolio-management")}
                title={isEn ? "Portfolio Management" : "Portföy Yönetimi"}
                className={`flex w-full items-center whitespace-nowrap rounded-xl text-sm font-medium transition-all cursor-pointer border ${
                  isSidebarCollapsed
                    ? "justify-center px-0 py-2.5"
                    : "gap-3 px-3.5 py-2.5"
                } ${
                  activeView === "portfolio-management"
                    ? "border-emerald-500/50 bg-emerald-500/12 text-emerald-300 shadow-[0_0_15px_rgba(16,185,129,0.14)]"
                    : "border-transparent text-slate-300 hover:bg-[#0c111d] hover:text-white"
                }`}
              >
                <Wallet
                  className={`size-4 shrink-0 ${
                    activeView === "portfolio-management"
                      ? "text-emerald-400"
                      : "text-slate-400"
                  }`}
                />
                {!isSidebarCollapsed && (
                  <span>
                    {isEn ? "Portfolio Management" : "Portföy Yönetimi"}
                  </span>
                )}
              </button>
            </nav>
          </div>

          {/* Quantitative Trading Navigation: QUANTITATIVE TRADING */}
          <div className={isSidebarCollapsed ? "mt-4" : "mt-7"}>
            {isSidebarCollapsed ? (
              <div className="my-3 border-t border-slate-800/80" />
            ) : (
              <div className="px-3.5 mb-2 text-[11px] font-semibold uppercase tracking-widest text-slate-500">
                {isEn ? "QUANTITATIVE TRADING" : "KANTİTATİF TRADİNG"}
              </div>
            )}
            <nav className="space-y-1.5">
              <button
                type="button"
                onClick={() => setActiveView("backtest-management")}
                title={isEn ? "Backtest Management" : "Backtest Yönetimi"}
                className={`flex w-full items-center whitespace-nowrap rounded-xl text-sm font-medium transition-all cursor-pointer border ${
                  isSidebarCollapsed
                    ? "justify-center px-0 py-2.5"
                    : "gap-3 px-3.5 py-2.5"
                } ${
                  activeView === "backtest-management"
                    ? "border-emerald-500/50 bg-emerald-500/12 text-emerald-300 shadow-[0_0_15px_rgba(16,185,129,0.14)]"
                    : "border-transparent text-slate-300 hover:bg-[#0c111d] hover:text-white"
                }`}
              >
                <FlaskConical
                  className={`size-4 shrink-0 ${
                    activeView === "backtest-management"
                      ? "text-emerald-400"
                      : "text-slate-400"
                  }`}
                />
                {!isSidebarCollapsed && (
                  <span>
                    {isEn ? "Backtest Management" : "Backtest Yönetimi"}
                  </span>
                )}
              </button>

              <button
                type="button"
                onClick={() => setActiveView("livetest-management")}
                title={isEn ? "Livetest Management" : "Livetest Yönetimi"}
                className={`flex w-full items-center whitespace-nowrap rounded-xl text-sm font-medium transition-all cursor-pointer border ${
                  isSidebarCollapsed
                    ? "justify-center px-0 py-2.5"
                    : "gap-3 px-3.5 py-2.5"
                } ${
                  activeView === "livetest-management"
                    ? "border-emerald-500/50 bg-emerald-500/12 text-emerald-300 shadow-[0_0_15px_rgba(16,185,129,0.14)]"
                    : "border-transparent text-slate-300 hover:bg-[#0c111d] hover:text-white"
                }`}
              >
                <Radio
                  className={`size-4 shrink-0 ${
                    activeView === "livetest-management" ||
                    livetestEngineEnabled
                      ? "text-emerald-400"
                      : "text-slate-400"
                  }`}
                />
                {!isSidebarCollapsed && (
                  <span className="flex-1 text-left">
                    {isEn ? "Livetest Management" : "Livetest Yönetimi"}
                  </span>
                )}
                {!isSidebarCollapsed && livetestEngineEnabled && (
                  <span className="rounded-full border border-emerald-500/50 bg-emerald-500/20 px-1.5 py-0.5 font-mono text-[9px] font-bold text-emerald-300">
                    ON
                  </span>
                )}
              </button>
            </nav>
          </div>

          {/* Secondary Navigation: LIBRARY */}
          <div className={isSidebarCollapsed ? "mt-4" : "mt-7"}>
            {isSidebarCollapsed ? (
              <div className="my-3 border-t border-slate-800/80" />
            ) : (
              <div className="px-3.5 mb-2 text-[11px] font-semibold uppercase tracking-widest text-slate-500">
                {isEn ? "LIBRARY" : "KÜTÜPHANE"}
              </div>
            )}
            <nav className="space-y-1">
              <button
                type="button"
                onClick={() => setActiveView("pa-class")}
                title={isEn ? "Price Action Class" : "Price Action Eğitimi"}
                className={`flex w-full items-center whitespace-nowrap rounded-xl text-sm font-medium transition-all cursor-pointer border ${
                  isSidebarCollapsed
                    ? "justify-center px-0 py-2.5"
                    : "gap-3 px-3.5 py-2.5"
                } ${
                  activeView === "pa-class"
                    ? "border-emerald-500/50 bg-emerald-500/12 text-emerald-300 shadow-[0_0_15px_rgba(16,185,129,0.14)]"
                    : "border-transparent text-slate-300 hover:bg-[#0c111d] hover:text-white"
                }`}
              >
                <GraduationCap
                  className={`size-4 shrink-0 ${
                    activeView === "pa-class"
                      ? "text-emerald-400"
                      : "text-slate-400"
                  }`}
                />
                {!isSidebarCollapsed && (
                  <span>
                    {isEn ? "Price Action Class" : "Price Action Eğitimi"}
                  </span>
                )}
              </button>

              <button
                type="button"
                onClick={() => setActiveView("tv-scripts")}
                title={
                  isEn ? "TradingView Scripts" : "TradingView İndikatörleri"
                }
                className={`flex w-full items-center whitespace-nowrap rounded-xl text-sm font-medium transition-all cursor-pointer border ${
                  isSidebarCollapsed
                    ? "justify-center px-0 py-2.5"
                    : "gap-3 px-3.5 py-2.5"
                } ${
                  activeView === "tv-scripts"
                    ? "border-emerald-500/50 bg-emerald-500/12 text-emerald-300 shadow-[0_0_15px_rgba(16,185,129,0.14)]"
                    : "border-transparent text-slate-300 hover:bg-[#0c111d] hover:text-white"
                }`}
              >
                <TerminalSquare
                  className={`size-4 shrink-0 ${
                    activeView === "tv-scripts"
                      ? "text-emerald-400"
                      : "text-slate-400"
                  }`}
                />
                {!isSidebarCollapsed && (
                  <span>
                    {isEn ? "TradingView Scripts" : "TradingView İndikatörleri"}
                  </span>
                )}
              </button>
            </nav>
          </div>
        </div>

        {/* Sidebar Footer: Backup & Restore */}
        <div className="mt-auto pt-4">
          <BackupControls collapsed={isSidebarCollapsed} />
        </div>
      </aside>

      {/* Main Content Area */}
      <main
        className={`relative z-10 flex-1 min-w-0 px-4 py-6 sm:px-6 lg:px-8 transition-all duration-200 ${
          isSidebarCollapsed ? "ml-[68px]" : "ml-64"
        }`}
      >
        <div className="mx-auto max-w-[1560px]">
          {/* Top Terminal Header */}
          <header className="mb-4 flex items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <h1 className="font-mono text-xl sm:text-2xl font-extrabold tracking-wider text-slate-100">
                <span className="text-emerald-400">VSF</span>{" "}
                <span className="text-cyan-400/90 font-semibold">//</span>{" "}
                <span className="text-slate-100 font-medium">Trade</span>
              </h1>
              {/* Live Pulsing Emerald Status Dot */}
              <span
                className="relative flex size-2.5"
                title={
                  isEn
                    ? "Local PostgreSQL Connected & Live"
                    : "Yerel PostgreSQL Bağlı & Canlı"
                }
              >
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-75" />
                <span className="relative inline-flex size-2.5 rounded-full bg-emerald-500 shadow-[0_0_10px_#10b981]" />
              </span>
            </div>

            {/* Top-Right Theme Switcher + Language Selector */}
            <div className="flex items-center gap-2">
              <div
                role="group"
                aria-label={isEn ? "Theme Selector" : "Tema Seçici"}
                className="inline-flex items-center gap-1 rounded-full border border-[#1E293B] bg-[#070A12]/95 p-1 shadow-lg backdrop-blur-md"
              >
                <button
                  type="button"
                  onClick={() => setTheme("dark")}
                  aria-pressed={theme === "dark" || theme === "classic-dark"}
                  title={
                    isEn
                      ? "Dark Theme — Obsidian Swiss Noir"
                      : "Koyu Tema — Obsidian Swiss Noir"
                  }
                  className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 font-mono text-xs font-bold transition-all cursor-pointer border ${
                    theme === "dark" || theme === "classic-dark"
                      ? "border-emerald-500/60 bg-emerald-500/15 text-emerald-300 shadow-[0_0_14px_rgba(16,185,129,0.2)]"
                      : "border-transparent text-zinc-400 hover:text-zinc-200"
                  }`}
                >
                  <Moon className="size-3.5 shrink-0" />
                  <span>Dark</span>
                </button>
                <button
                  type="button"
                  onClick={() => setTheme("light")}
                  aria-pressed={theme === "light"}
                  title={
                    isEn
                      ? "Light Theme — Alabaster Swiss Light"
                      : "Aydınlık Tema — Alabaster Swiss Light"
                  }
                  className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 font-mono text-xs font-bold transition-all cursor-pointer border ${
                    theme === "light"
                      ? "border-emerald-500/60 bg-emerald-500/15 text-emerald-300 shadow-[0_0_14px_rgba(16,185,129,0.2)]"
                      : "border-transparent text-zinc-400 hover:text-zinc-200"
                  }`}
                >
                  <Sun className="size-3.5 shrink-0" />
                  <span>Light</span>
                </button>
              </div>

              <div
                role="group"
                aria-label="Language Pack Selector"
                className="inline-flex items-center gap-1 rounded-full border border-[#1E293B] bg-[#070A12]/95 p-1 shadow-lg backdrop-blur-md"
              >
                <Globe className="ml-2 mr-1 size-3.5 text-zinc-400 shrink-0" />
                <button
                  type="button"
                  onClick={() => setSelectedLanguage("ENG")}
                  aria-pressed={selectedLanguage === "ENG"}
                  className={`rounded-full px-3 py-1 font-mono text-xs font-bold transition-all cursor-pointer border ${
                    selectedLanguage === "ENG"
                      ? "border-emerald-500/60 bg-emerald-500/15 text-emerald-300 shadow-[0_0_14px_rgba(16,185,129,0.2)]"
                      : "border-transparent text-zinc-400 hover:text-zinc-200"
                  }`}
                >
                  ENG
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedLanguage("TR")}
                  aria-pressed={selectedLanguage === "TR"}
                  className={`rounded-full px-3 py-1 font-mono text-xs font-bold transition-all cursor-pointer border ${
                    selectedLanguage === "TR"
                      ? "border-emerald-500/60 bg-emerald-500/15 text-emerald-300 shadow-[0_0_14px_rgba(16,185,129,0.2)]"
                      : "border-transparent text-zinc-400 hover:text-zinc-200"
                  }`}
                >
                  TR
                </button>
              </div>
            </div>
          </header>

          {/* Top 4-Tab Segmented Pill Bar (Shown only on Dashboard view) */}
          {isDashboardView ? (
            <div className="mb-6 flex justify-center border-b border-[#1E293B]/80 pb-5">
              <div
                role="tablist"
                className="h-auto flex flex-wrap items-center justify-center gap-1 rounded-full border border-[#1E293B] bg-[#070A12]/95 p-1.5 shadow-2xl backdrop-blur-md"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={activeView === "technical"}
                  onClick={() => handleSelectDashboardTab("technical")}
                  className={`rounded-full px-5 py-2 text-xs sm:text-sm font-medium transition-all cursor-pointer border ${
                    activeView === "technical"
                      ? "border-emerald-500/60 bg-emerald-500/15 text-emerald-300 shadow-[0_0_20px_rgba(16,185,129,0.2)]"
                      : "border-transparent text-slate-400 hover:text-slate-200"
                  }`}
                >
                  {isEn ? "Trading Journal" : "İşlem Günlüğü"}
                </button>

                <button
                  type="button"
                  role="tab"
                  aria-selected={activeView === "fundamental"}
                  onClick={() => handleSelectDashboardTab("fundamental")}
                  className={`rounded-full px-5 py-2 text-xs sm:text-sm font-medium transition-all cursor-pointer border ${
                    activeView === "fundamental"
                      ? "border-emerald-500/60 bg-emerald-500/15 text-emerald-300 shadow-[0_0_20px_rgba(16,185,129,0.2)]"
                      : "border-transparent text-slate-400 hover:text-slate-200"
                  }`}
                >
                  {isEn ? "Fundamental & On-Chain" : "Temel & On-Chain"}
                </button>

                <button
                  type="button"
                  role="tab"
                  aria-selected={activeView === "ta-reports"}
                  onClick={() => handleSelectDashboardTab("ta-reports")}
                  className={`inline-flex items-center gap-1.5 rounded-full px-5 py-2 text-xs sm:text-sm font-medium transition-all cursor-pointer border ${
                    activeView === "ta-reports"
                      ? "border-emerald-500/60 bg-emerald-500/15 text-emerald-300 shadow-[0_0_20px_rgba(16,185,129,0.2)]"
                      : "border-transparent text-slate-400 hover:text-slate-200"
                  }`}
                >
                  <span>{isEn ? "TA Agent Reports" : "TA Ajan Raporları"}</span>
                  <Sparkles className="size-3.5 text-emerald-400" />
                </button>

                <button
                  type="button"
                  role="tab"
                  aria-selected={activeView === "fa-reports"}
                  onClick={() => handleSelectDashboardTab("fa-reports")}
                  className={`inline-flex items-center gap-1.5 rounded-full px-5 py-2 text-xs sm:text-sm font-medium transition-all cursor-pointer border ${
                    activeView === "fa-reports"
                      ? "border-cyan-500/60 bg-cyan-500/15 text-cyan-300 shadow-[0_0_20px_rgba(6,182,212,0.2)]"
                      : "border-transparent text-slate-400 hover:text-slate-200"
                  }`}
                >
                  <span>{isEn ? "FA Agent Reports" : "FA Ajan Raporları"}</span>
                  <FileText className="size-3.5 text-cyan-400" />
                </button>
              </div>
            </div>
          ) : activeView === "portfolio-management" ? (
            <div className="mb-6 flex justify-center border-b border-[#1E293B]/80 pb-5">
              <div
                role="tablist"
                aria-label={isEn ? "Portfolio Tabs" : "Portföy Sekmeleri"}
                className="h-auto flex flex-wrap items-center justify-center gap-1 rounded-full border border-[#1E293B] bg-[#070A12]/95 p-1.5 shadow-2xl backdrop-blur-md"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={portfolioSubTab === "overview"}
                  onClick={() => setPortfolioSubTab("overview")}
                  className={`inline-flex items-center gap-1.5 rounded-full px-5 py-2 text-xs sm:text-sm font-medium transition-all cursor-pointer border ${
                    portfolioSubTab === "overview"
                      ? "border-emerald-500/60 bg-emerald-500/15 text-emerald-300 shadow-[0_0_20px_rgba(16,185,129,0.2)]"
                      : "border-transparent text-slate-400 hover:text-slate-200"
                  }`}
                >
                  <Wallet className="size-3.5 text-emerald-400" />
                  <span>{isEn ? "Portfolio Overview" : "Portföy Özeti"}</span>
                </button>

                <button
                  type="button"
                  role="tab"
                  aria-selected={portfolioSubTab === "master-king"}
                  onClick={() => setPortfolioSubTab("master-king")}
                  className={`inline-flex items-center gap-1.5 rounded-full px-5 py-2 text-xs sm:text-sm font-medium transition-all cursor-pointer border ${
                    portfolioSubTab === "master-king"
                      ? "border-amber-500/60 bg-amber-500/15 text-amber-300 shadow-[0_0_20px_rgba(245,158,11,0.2)]"
                      : "border-transparent text-slate-400 hover:text-slate-200"
                  }`}
                >
                  <Crown className="size-3.5 text-amber-400" />
                  <span>Trading Master King</span>
                </button>
              </div>
            </div>
          ) : (
            <div className="mb-6 border-b border-[#1E293B]/80 pb-2" />
          )}

          {/* Active View Content */}
          <div className="mt-0">
            {activeView === "technical" && <TechnicalAnalysisTab />}
            {activeView === "fundamental" && <FundamentalTab />}
            {activeView === "ta-reports" && (
              <AnalysisPdfsTab key="ta" reportType="TA" />
            )}
            {activeView === "fa-reports" && (
              <AnalysisPdfsTab key="fa" reportType="FA" />
            )}
            {activeView === "risk-management" && <RiskManagementTab />}
            {activeView === "portfolio-management" &&
              (portfolioSubTab === "master-king" ? (
                <TradingMasterKingTab />
              ) : (
                <PortfolioManagementTab />
              ))}
            {activeView === "backtest-management" && (
              <BacktestManagementTab />
            )}
            {activeView === "livetest-management" && (
              <LivetestManagementTab />
            )}
            {activeView === "pa-class" && <PriceActionClassTab />}
            {activeView === "tv-scripts" && <TradingViewScriptsTab />}
          </div>
        </div>
      </main>
    </div>
  );
}

export default function HomePage() {
  return (
    <LanguageProvider defaultLanguage="ENG">
      <ThemeProvider defaultTheme="dark">
        <HomePageContent />
      </ThemeProvider>
    </LanguageProvider>
  );
}
