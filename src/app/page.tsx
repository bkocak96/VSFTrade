"use client";

import * as React from "react";
import { TechnicalAnalysisTab } from "@/components/tabs/TechnicalAnalysisTab";
import { FundamentalTab } from "@/components/tabs/FundamentalTab";
import { JournalSubTabs, type JournalSubTab } from "@/components/JournalSubTabs";
import { PriceActionClassTab } from "@/components/tabs/PriceActionClassTab";
import { PriceActionClass2Full } from "@/components/tabs/PriceActionClass2Full";
import { TradingViewScriptsTab } from "@/components/tabs/TradingViewScriptsTab";
import { VsfEngineScriptsTab } from "@/components/tabs/VsfEngineScriptsTab";
import { AnalysisPdfsTab } from "@/components/tabs/AnalysisPdfsTab";
import { RiskManagementTab } from "@/components/tabs/RiskManagementTab";
import { PortfolioManagementTab } from "@/components/tabs/PortfolioManagementTab";
import { TradingMasterKingTab } from "@/components/tabs/TradingMasterKingTab";
import { TradingMasterKing2Tab } from "@/components/tabs/TradingMasterKing2Tab";
import { BacktestManagementTab } from "@/components/tabs/BacktestManagementTab";
import { LivetestManagementTab } from "@/components/tabs/LivetestManagementTab";
import { ChartRequestsTab } from "@/components/tabs/ChartRequestsTab";
import { TaChartsTab } from "@/components/tabs/TaChartsTab";
import { BackupControls } from "@/components/BackupControls";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { LanguageProvider, useLanguage } from "@/lib/i18n";
import { ThemeProvider, useTheme } from "@/lib/theme";
import {
  BookOpen,
  CandlestickChart,
  GraduationCap,
  TerminalSquare,
  Cpu,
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
  ImagePlus,
} from "lucide-react";

type ActiveView =
  | "trading-journal"
  | "ta-charts"
  | "ta-reports"
  | "fa-reports"
  | "portfolio-overview"
  | "master-king"
  | "master-king-2"
  | "risk-overview"
  | "backtest-management"
  | "livetest-management"
  | "pa-class"
  | "pa-class-2"
  | "tv-scripts"
  | "vsf-scripts";

function HomePageContent() {
  const [activeView, setActiveView] =
    React.useState<ActiveView>("ta-charts");
  const [journalSubTab, setJournalSubTab] =
    React.useState<JournalSubTab>("technical");
  const [chartRequestsOpen, setChartRequestsOpen] =
    React.useState<boolean>(false);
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
  const { theme, setTheme, isLight } = useTheme();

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

  const handleGoHome = () => {
    setActiveView("ta-charts");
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
      <div className="pointer-events-none fixed inset-x-0 top-0 h-96 bg-[radial-gradient(ellipse_85%_60%_at_32%_-5%,rgba(16,185,129,0.22),rgba(16,185,129,0.10)_42%,rgba(34,211,238,0.06)_68%,transparent)]" />

      {/* Left Fixed Collapsible Sidebar Navigation */}
      <aside
        className={`fixed inset-y-0 left-0 z-30 flex flex-col justify-between border-r border-[#1E293B]/90 bg-[#060911]/95 py-5 sm:py-6 lg:py-8 xl:py-9 h-screen overflow-y-auto overflow-x-hidden backdrop-blur-md transition-all duration-200 ${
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
              onClick={handleGoHome}
              className={`group flex items-center rounded-xl text-sm font-semibold text-slate-200 transition-colors hover:bg-[#1A1F2D] hover:text-white cursor-pointer ${
                isSidebarCollapsed
                  ? "w-full justify-center px-0 py-2.5"
                  : "flex-1 gap-3 px-3.5 py-2.5"
              }`}
              title={isEn ? "Home" : "Ana Sayfa"}
            >
              <House className="size-4 shrink-0 text-[#1ECB85]" />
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

          {/* Group 1: TRADES & ANALYSIS */}
          <div>
            {!isSidebarCollapsed && (
              <div className="px-3.5 mb-2 text-[11px] font-semibold uppercase tracking-widest text-slate-500">
                {isEn ? "TRADES & ANALYSIS" : "İŞLEMLER & ANALİZLER"}
              </div>
            )}
            <nav className="space-y-1.5">
              <button
                type="button"
                onClick={() => setActiveView("ta-charts")}
                title="VSF Charts"
                className={`flex w-full items-center whitespace-nowrap rounded-xl text-sm font-medium transition-all cursor-pointer border ${
                  isSidebarCollapsed
                    ? "justify-center px-0 py-2.5"
                    : "gap-3 px-3.5 py-2.5"
                } ${
                  activeView === "ta-charts"
                    ? "border-emerald-500/50 bg-emerald-500/12 text-emerald-300 shadow-[0_0_15px_rgba(30,203,133,0.14)]"
                    : "border-transparent text-slate-300 hover:bg-[#0c111d] hover:text-white"
                }`}
              >
                <CandlestickChart
                  className={`size-4 shrink-0 ${
                    activeView === "ta-charts"
                      ? "text-[#1ECB85]"
                      : "text-slate-400"
                  }`}
                />
                {!isSidebarCollapsed && (
                  <span>VSF Charts</span>
                )}
              </button>

              <button
                type="button"
                onClick={() => setActiveView("trading-journal")}
                title={isEn ? "Trading Journal" : "İşlem Günlüğü"}
                className={`flex w-full items-center whitespace-nowrap rounded-xl text-sm font-medium transition-all cursor-pointer border ${
                  isSidebarCollapsed
                    ? "justify-center px-0 py-2.5"
                    : "gap-3 px-3.5 py-2.5"
                } ${
                  activeView === "trading-journal"
                    ? "border-emerald-500/50 bg-emerald-500/12 text-emerald-300 shadow-[0_0_15px_rgba(30,203,133,0.14)]"
                    : "border-transparent text-slate-300 hover:bg-[#0c111d] hover:text-white"
                }`}
              >
                <BookOpen
                  className={`size-4 shrink-0 ${
                    activeView === "trading-journal"
                      ? "text-[#1ECB85]"
                      : "text-slate-400"
                  }`}
                />
                {!isSidebarCollapsed && (
                  <span>{isEn ? "Trading Journal" : "İşlem Günlüğü"}</span>
                )}
              </button>

              <button
                type="button"
                onClick={() => setActiveView("ta-reports")}
                title={isEn ? "TA Agent Reports" : "TA Ajan Raporları"}
                className={`flex w-full items-center whitespace-nowrap rounded-xl text-sm font-medium transition-all cursor-pointer border ${
                  isSidebarCollapsed
                    ? "justify-center px-0 py-2.5"
                    : "gap-3 px-3.5 py-2.5"
                } ${
                  activeView === "ta-reports"
                    ? "border-emerald-500/50 bg-emerald-500/12 text-emerald-300 shadow-[0_0_15px_rgba(30,203,133,0.14)]"
                    : "border-transparent text-slate-300 hover:bg-[#0c111d] hover:text-white"
                }`}
              >
                <Sparkles
                  className={`size-4 shrink-0 ${
                    activeView === "ta-reports"
                      ? "text-[#1ECB85]"
                      : "text-slate-400"
                  }`}
                />
                {!isSidebarCollapsed && (
                  <span>{isEn ? "TA Agent Reports" : "TA Ajan Raporları"}</span>
                )}
              </button>

              <button
                type="button"
                onClick={() => setActiveView("fa-reports")}
                title={isEn ? "FA Agent Reports" : "FA Ajan Raporları"}
                className={`flex w-full items-center whitespace-nowrap rounded-xl text-sm font-medium transition-all cursor-pointer border ${
                  isSidebarCollapsed
                    ? "justify-center px-0 py-2.5"
                    : "gap-3 px-3.5 py-2.5"
                } ${
                  activeView === "fa-reports"
                    ? "border-[#1ECB85]/50 bg-[#1ECB85]/12 text-[#1ECB85]"
                    : "border-transparent text-slate-300 hover:bg-[#0c111d] hover:text-white"
                }`}
              >
                <FileText
                  className={`size-4 shrink-0 ${
                    activeView === "fa-reports"
                      ? "text-[#1ECB85]"
                      : "text-slate-400"
                  }`}
                />
                {!isSidebarCollapsed && (
                  <span>{isEn ? "FA Agent Reports" : "FA Ajan Raporları"}</span>
                )}
              </button>
            </nav>
          </div>

          {/* Group 2: PORTFOLIO & RISK MANAGEMENT */}
          <div className={isSidebarCollapsed ? "mt-4" : "mt-7"}>
            {isSidebarCollapsed ? (
              <div className="my-3 border-t border-slate-800/80" />
            ) : (
              <div className="px-3.5 mb-2 text-[11px] font-semibold uppercase tracking-widest text-slate-500">
                {isEn
                  ? "PORTFOLIO & RISK MANAGEMENT"
                  : "PORTFÖY & RİSK YÖNETİMİ"}
              </div>
            )}
            <nav className="space-y-1.5">
              <button
                type="button"
                onClick={() => setActiveView("portfolio-overview")}
                title={isEn ? "Portfolio Overview" : "Portföy Özeti"}
                className={`flex w-full items-center whitespace-nowrap rounded-xl text-sm font-medium transition-all cursor-pointer border ${
                  isSidebarCollapsed
                    ? "justify-center px-0 py-2.5"
                    : "gap-3 px-3.5 py-2.5"
                } ${
                  activeView === "portfolio-overview"
                    ? "border-emerald-500/50 bg-emerald-500/12 text-emerald-300 shadow-[0_0_15px_rgba(30,203,133,0.14)]"
                    : "border-transparent text-slate-300 hover:bg-[#0c111d] hover:text-white"
                }`}
              >
                <Wallet
                  className={`size-4 shrink-0 ${
                    activeView === "portfolio-overview"
                      ? "text-[#1ECB85]"
                      : "text-slate-400"
                  }`}
                />
                {!isSidebarCollapsed && (
                  <span>{isEn ? "Portfolio Overview" : "Portföy Özeti"}</span>
                )}
              </button>

              <button
                type="button"
                onClick={() => setActiveView("master-king")}
                title="Trading Master King"
                className={`flex w-full items-center whitespace-nowrap rounded-xl text-sm font-medium transition-all cursor-pointer border ${
                  isSidebarCollapsed
                    ? "justify-center px-0 py-2.5"
                    : "gap-3 px-3.5 py-2.5"
                } ${
                  activeView === "master-king"
                    ? "border-amber-500/50 bg-amber-500/12 text-amber-300 shadow-[0_0_15px_rgba(245,158,11,0.14)]"
                    : "border-transparent text-slate-300 hover:bg-[#0c111d] hover:text-white"
                }`}
              >
                <Crown
                  className={`size-4 shrink-0 ${
                    activeView === "master-king"
                      ? "text-amber-400"
                      : "text-slate-400"
                  }`}
                />
                {!isSidebarCollapsed && <span>Trading Master King</span>}
              </button>

              <button
                type="button"
                onClick={() => setActiveView("master-king-2")}
                title="Trading Master King 2"
                className={`flex w-full items-center whitespace-nowrap rounded-xl text-sm font-medium transition-all cursor-pointer border ${
                  isSidebarCollapsed
                    ? "justify-center px-0 py-2.5"
                    : "gap-3 px-3.5 py-2.5"
                } ${
                  activeView === "master-king-2"
                    ? "border-amber-500/50 bg-amber-500/12 text-amber-300 shadow-[0_0_15px_rgba(245,158,11,0.14)]"
                    : "border-transparent text-slate-300 hover:bg-[#0c111d] hover:text-white"
                }`}
              >
                <ShieldAlert
                  className={`size-4 shrink-0 ${
                    activeView === "master-king-2"
                      ? "text-amber-400"
                      : "text-slate-400"
                  }`}
                />
                {!isSidebarCollapsed && <span>Trading Master King 2</span>}
              </button>

              <button
                type="button"
                onClick={() => setActiveView("risk-overview")}
                title={isEn ? "Risk Overview" : "Risk Özeti"}
                className={`flex w-full items-center whitespace-nowrap rounded-xl text-sm font-medium transition-all cursor-pointer border ${
                  isSidebarCollapsed
                    ? "justify-center px-0 py-2.5"
                    : "gap-3 px-3.5 py-2.5"
                } ${
                  activeView === "risk-overview"
                    ? "border-emerald-500/50 bg-emerald-500/12 text-emerald-300 shadow-[0_0_15px_rgba(30,203,133,0.14)]"
                    : "border-transparent text-slate-300 hover:bg-[#0c111d] hover:text-white"
                }`}
              >
                <ShieldAlert
                  className={`size-4 shrink-0 ${
                    activeView === "risk-overview"
                      ? "text-[#1ECB85]"
                      : "text-slate-400"
                  }`}
                />
                {!isSidebarCollapsed && (
                  <span>{isEn ? "Risk Overview" : "Risk Özeti"}</span>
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
                    ? "border-emerald-500/50 bg-emerald-500/12 text-emerald-300 shadow-[0_0_15px_rgba(30,203,133,0.14)]"
                    : "border-transparent text-slate-300 hover:bg-[#0c111d] hover:text-white"
                }`}
              >
                <FlaskConical
                  className={`size-4 shrink-0 ${
                    activeView === "backtest-management"
                      ? "text-[#1ECB85]"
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
                    ? "border-emerald-500/50 bg-emerald-500/12 text-emerald-300 shadow-[0_0_15px_rgba(30,203,133,0.14)]"
                    : "border-transparent text-slate-300 hover:bg-[#0c111d] hover:text-white"
                }`}
              >
                <Radio
                  className={`size-4 shrink-0 ${
                    activeView === "livetest-management" ||
                    livetestEngineEnabled
                      ? "text-[#1ECB85]"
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
                    ? "border-emerald-500/50 bg-emerald-500/12 text-emerald-300 shadow-[0_0_15px_rgba(30,203,133,0.14)]"
                    : "border-transparent text-slate-300 hover:bg-[#0c111d] hover:text-white"
                }`}
              >
                <GraduationCap
                  className={`size-4 shrink-0 ${
                    activeView === "pa-class"
                      ? "text-[#1ECB85]"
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
                onClick={() => setActiveView("pa-class-2")}
                title={isEn ? "From Zero to Confluence" : "Sıfırdan Confluence'a"}
                className={`flex w-full items-center whitespace-nowrap rounded-xl text-sm font-medium transition-all cursor-pointer border ${
                  isSidebarCollapsed
                    ? "justify-center px-0 py-2.5"
                    : "gap-3 px-3.5 py-2.5"
                } ${
                  activeView === "pa-class-2"
                    ? "border-emerald-500/50 bg-emerald-500/12 text-emerald-300 shadow-[0_0_15px_rgba(30,203,133,0.14)]"
                    : "border-transparent text-slate-300 hover:bg-[#0c111d] hover:text-white"
                }`}
              >
                <GraduationCap
                  className={`size-4 shrink-0 ${
                    activeView === "pa-class-2"
                      ? "text-[#1ECB85]"
                      : "text-slate-400"
                  }`}
                />
                {!isSidebarCollapsed && <span>{isEn ? "From Zero to Confluence" : "Sıfırdan Confluence'a"}</span>}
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
                    ? "border-emerald-500/50 bg-emerald-500/12 text-emerald-300 shadow-[0_0_15px_rgba(30,203,133,0.14)]"
                    : "border-transparent text-slate-300 hover:bg-[#0c111d] hover:text-white"
                }`}
              >
                <TerminalSquare
                  className={`size-4 shrink-0 ${
                    activeView === "tv-scripts"
                      ? "text-[#1ECB85]"
                      : "text-slate-400"
                  }`}
                />
                {!isSidebarCollapsed && (
                  <span>
                    {isEn ? "TradingView Scripts" : "TradingView İndikatörleri"}
                  </span>
                )}
              </button>

              <button
                type="button"
                onClick={() => setActiveView("vsf-scripts")}
                title={
                  "VSF Scripts"
                }
                className={`flex w-full items-center whitespace-nowrap rounded-xl text-sm font-medium transition-all cursor-pointer border ${
                  isSidebarCollapsed
                    ? "justify-center px-0 py-2.5"
                    : "gap-3 px-3.5 py-2.5"
                } ${
                  activeView === "vsf-scripts"
                    ? "border-emerald-500/50 bg-emerald-500/12 text-emerald-300 shadow-[0_0_15px_rgba(30,203,133,0.14)]"
                    : "border-transparent text-slate-300 hover:bg-[#0c111d] hover:text-white"
                }`}
              >
                <Cpu
                  className={`size-4 shrink-0 ${
                    activeView === "vsf-scripts"
                      ? "text-[#1ECB85]"
                      : "text-slate-400"
                  }`}
                />
                {!isSidebarCollapsed && (
                  <span>
                    VSF Scripts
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
        className={`relative z-10 flex-1 min-w-0 p-4 sm:p-6 lg:p-8 xl:p-9 transition-all duration-200 ${
          activeView === "ta-charts"
            ? "flex h-screen flex-col overflow-hidden"
            : ""
        } ${
          isSidebarCollapsed ? "ml-[68px]" : "ml-64"
        }`}
      >
        <div
          className={`mx-auto w-full lg:w-[90%] ${
            activeView === "ta-charts"
              ? "flex min-h-0 flex-1 flex-col"
              : ""
          }`}
        >
          {/* Top Terminal Header */}
          <header className="mb-4 flex min-h-10 shrink-0 items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <h1 className="flex items-center gap-[10px] font-sans">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src="/vsf-pdf-logo.svg?v=7"
                  alt="VSF Trade"
                  className="h-[24px] w-auto shrink-0 select-none"
                />
                <span
                  className={`font-sans text-[30px] font-extrabold tracking-[-0.028em] leading-none ${
                    isLight ? "text-[#0C0F16]" : "text-white"
                  }`}
                >
                  VSF Trade
                </span>
              </h1>
            </div>

            {/* Top-Right Chart Requests Icon + Theme Switcher + Language Selector */}
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setChartRequestsOpen(true)}
                title={isEn ? "Chart Requests" : "Grafik Talepleri"}
                aria-label={isEn ? "Chart Requests" : "Grafik Talepleri"}
                className={`inline-flex size-8 items-center justify-center rounded-[2px] border transition-colors cursor-pointer ${
                  isLight
                    ? "border-slate-300 bg-white text-[#0C0F16] hover:border-[#1ECB85] hover:text-[#1ECB85]"
                    : "border-[#1E293B] bg-[#070A12]/95 text-slate-300 hover:border-[#1ECB85]/70 hover:text-[#1ECB85]"
                }`}
              >
                <ImagePlus className="size-4 text-[#1ECB85]" />
              </button>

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
                      ? "Light Theme — VSF Trade v1.2 Light"
                      : "Aydınlık Tema — VSF Trade v1.2 Aydınlık"
                  }
                  className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 font-mono text-xs font-bold transition-all cursor-pointer border ${
                    theme === "light"
                      ? "border-emerald-500/60 bg-emerald-500/15 text-emerald-300 shadow-[0_0_14px_rgba(30,203,133,0.2)]"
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

          {/* Top 2-Tab Segmented Pill Bar (Shown only on Trading Journal view) */}
          {activeView === "trading-journal" ? (
            <JournalSubTabs value={journalSubTab} onChange={setJournalSubTab} />
          ) : activeView === "ta-charts" ? (
            <div className="mb-2 border-b border-[#1E293B]/60" />
          ) : (
            <div className="mb-6 border-b border-[#1E293B]/80 pb-2" />
          )}

          {/* Active View Content */}
          <div
            className={`mt-0 ${
              activeView === "ta-charts"
                ? "flex min-h-0 flex-1 flex-col"
                : ""
            }`}
          >
            {activeView === "trading-journal" &&
              (journalSubTab === "fundamental" ? (
                <FundamentalTab />
              ) : (
                <TechnicalAnalysisTab />
              ))}
            {activeView === "ta-charts" && <TaChartsTab key="ta-charts" liveCandles />}
            {activeView === "ta-reports" && (
              <AnalysisPdfsTab key="ta" reportType="TA" />
            )}
            {activeView === "fa-reports" && (
              <AnalysisPdfsTab key="fa" reportType="FA" />
            )}
            {activeView === "portfolio-overview" && <PortfolioManagementTab />}
            {activeView === "master-king" && <TradingMasterKingTab />}
            {activeView === "master-king-2" && <TradingMasterKing2Tab />}
            {activeView === "risk-overview" && <RiskManagementTab />}
            {activeView === "backtest-management" && (
              <BacktestManagementTab />
            )}
            {activeView === "livetest-management" && (
              <LivetestManagementTab />
            )}
            {activeView === "pa-class" && <PriceActionClassTab />}
            {activeView === "pa-class-2" && (
              <PriceActionClass2Full onOpenCharts={() => setActiveView("ta-charts")} />
            )}
            {activeView === "tv-scripts" && <TradingViewScriptsTab />}
            {activeView === "vsf-scripts" && <VsfEngineScriptsTab />}
          </div>
        </div>
      </main>

      {/* Chart Requests Modal Popup */}
      <Dialog open={chartRequestsOpen} onOpenChange={setChartRequestsOpen}>
        <DialogContent className="w-[96vw] max-w-[96vw] sm:max-w-[1360px] h-[88vh] flex flex-col overflow-hidden p-0">
          <DialogHeader className="shrink-0 border-b border-border px-5 py-3.5 pr-14">
            <DialogTitle className="flex items-center gap-2 text-sm font-bold tracking-tight">
              <ImagePlus className="size-4 text-[#1ECB85]" />
              <span>{isEn ? "Chart Requests" : "Grafik Talepleri"}</span>
            </DialogTitle>
          </DialogHeader>
          <div className="min-h-0 flex-1 overflow-y-auto p-5">
            <ChartRequestsTab />
          </div>
        </DialogContent>
      </Dialog>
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
