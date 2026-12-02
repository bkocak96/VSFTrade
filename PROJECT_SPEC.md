# VSFTrade — Architecture, Release History & Product Roadmap

## 1. TECH STACK & ENVIRONMENT
- **Framework:** Next.js 16 (App Router) + React 19
- **Language:** TypeScript
- **Styling & UI:** Tailwind CSS v4 + shadcn/ui + Lucide React
- **Database & ORM:** PostgreSQL (`localhost:54321`) + Prisma ORM (13 core models)
- **Multi-Agent Architecture:** 3-Layer Memory (`AGENTS.md` + `.agents/skills/role-*/SKILL.md` + `user-stories/US-XXX.md`) with 10 specialized AI agents (`PO/SM`, `System Architect`, `QA Verifier`, `TA Bot`, `TA Optimizer`, `FA Bot`, `CRO`, `PineScript Dev`, `Educator`, `Trading Master King`)
- **Cross-Platform Environments:** Windows (`<workspace>/VSFTrade`) & macOS (`~/Desktop/VSFTrade`), running locally on `http://localhost:3000`

---

## 2. RELEASE HISTORY & ROADMAP

### ✅ v1.0.0 — Institutional Core (COMPLETED & FROZEN — `2026-10-20`)
- **Snapshot Archive:** `releases/v1.0.0/VSFTrade_v1.0.0_Code_Snapshot.zip` & `releases/v1.0.0/v1.0.0-manifest.json`
- **Completed Modules:**
  1. **Trading Journal (`TechnicalAnalysisTab`):** Multi-category (`BTC/ETH`, `ALTCOINS`, `STOCKS`, `BIST`, `COMMODITIES`) trade setup & chart tracking.
  2. **Fundamental & On-Chain (`FundamentalTab`):** Institutional fundamental research & valuation records.
  3. **TA Agent Reports (`AnalysisPdfsTab` — `TA`):** Bilingual (`TR` + `EN`) Pure Technical Analysis PDF viewer, 1-click live `TA Bot` generation, and smart export to Trading Journal.
  4. **FA Agent Reports (`AnalysisPdfsTab` — `FA`):** Bilingual (`TR` + `EN`) Fundamental Analysis PDF viewer (`160` unique assets across `Crypto`, `Stocks`, `BIST`, `Commodities`), `0–100` Safety Score Ranking, QoQ/Historical Score Delta (`▲ +X / ▼ -X`), and 4 sector-specific hover methodology cards.
  5. **Risk Management (`RiskManagementTab`):** Read-only `CRO` Playbook portfolio & open-trade risk audit engine.
  6. **Portfolio Management (`PortfolioManagementTab`):** Live asset pricing, category allocation, and historical equity curve tracking.
  7. **Price Action Class (`PriceActionClassTab`) & TradingView Scripts (`TradingViewScriptsTab`):** Educational library & PineScript repository.
  8. **Full Backup & Restore (`v4.0`):** Complete ZIP/JSON export & restore covering all PostgreSQL tables (`FaSafetyScoreHistory` included), PDFs, and UTF-8/CP1252 encoding protection.

---

### ✅ v2.0.0 — Brand Identity, Bilingual (`i18n`), TradingView Portfolio Charting, 3-Layer Agent Memory & Cross-Platform Admin Portal (COMPLETED & FROZEN — `2026-10-27`)
- **Completed User Stories:** `US-001` through `US-022` (`user-stories/US-001*.md` .. `user-stories/US-022*.md`)
- **Completed Capabilities & Modules:**
  1. **Brand Identity, Collapsible Sidebar & Full Bilingual (`TR` / `EN`) System (`US-005`, `US-020`, `US-022`):**
     - Official `VSF // Trade` brand header, custom desktop shortcut icons on both Windows (`public/vsf-logo-v2.ico`) and macOS (`public/icon.png` via `scripts/set-mac-icon.js`), and Next.js dev indicator suppression (`devIndicators: false`).
     - Global `ENG` / `TR` language switcher (`src/lib/i18n.tsx`) with 100% bilingual UI coverage across all tabs, modals, charts, and tooltips.
     - Collapsible Left Sidebar (`isSidebarCollapsed` with `localStorage` persistence): expands (`w-64`) with full labels or collapses (`w-[68px]`) into a sleek **Icon-Only Mode** (including the bottom `Administer` shield button).
  2. **TradingView-Grade Portfolio Terminal & Interactive Historical Chart (`US-008` – `US-016`):**
     - **Bi-Directional Category Filtering (`US-008`):** `ALL | CRYPTO | STOCKS | BIST | COMMODITIES` selector pills on the historical growth chart bi-directionally synced with the Portfolio Holdings table.
     - **Unified Donut Allocation & Fullscreen `98vw` Popups (`US-009`, `US-010`, `US-011`):** Merged `2. Asset & Intra-Category Weight Analysis (%)` card with `ALL` support; added top-right `Maximize2` fullscreen popup mode (`!max-w-[98vw] w-[98vw] h-[94vh]`) with `Previous / Next` navigation across all portfolio charts.
     - **TradingView Timeframes & Date Ranges (`US-011`, `US-012`):** Multi-interval support (`1H`, `4H`, `D`, `W`, `M`) backed by per-interval server caching (`/api/portfolio/history?interval=1h|4h|1d|1w|1M`) alongside `1M | 3M | 6M | 1Y | ALL` range filters.
     - **Right-Side Value Axis, `Log / Reg` Scale & Interactive Axis Dragging (`US-011`, `US-012`, `US-013`, `US-016`):**
       - Moved the vertical value axis to the right side (`rightAxisX`) like TradingView.
       - Added `Log | Reg` scale toggle with **Logarithmic (`Log`)** as the default scale.
       - Direct mouse dragging on the bottom X-axis (`↔`) to narrow/expand visible time, right Y-axis (`↕`) to scale value range, plot area dragging (`pan`), `⟲ Reset` button, and mouse-wheel zoom enabled exclusively inside the fullscreen popup (`enableWheelZoom`).
       - Unique SVG `clipPath` / `linearGradient` instance IDs (`React.useId()`) and clean baseline presentation (removed dashed start reference line).
     - **Line & Candlestick (`Candles`) Modes (`US-014`, `US-015`):** Switchable `📈 Line` (default) and `🕯️ Candles` views with green (`#10b981`) and red (`#f43f5e`) candle bodies, proportional upper/lower wicks (`bodySpan` & `avgBodySpan` calibrated), and live **O / H / L / C** hover tooltips.
  3. **Trading Journal Smart Sorting & Vision Enricher (`US-002`):**
     - Ticker filter dropdown in `TechnicalAnalysisTab` sorted by analysis count (highest to lowest) with count badges (`BTC (42)`).
     - Gemini Vision Enricher (`src/lib/vision-enricher.ts`) for automated chart price/box extraction on `+New Setup`.
  4. **Administer Portal, Database Explorer, Fresh Backup & Atomic Cross-Platform Restore (`US-001`, `US-006`, `US-017`, `US-018`, `US-021`):**
     - Unified bottom-left **Administer** portal housing **Backup with Data (Full Backup)**, **Backup without Data (Fresh Backup — 100% sanitized 0-data installer package)**, **Restore**, **Gemini API Key Settings**, and **Database Explorer** (live inspection of all PostgreSQL tables).
     - Cross-platform Windows ↔ macOS restore compatibility (`ensureWritableRecursiveSync` fixing `0555` `EACCES` permissions, `onlyNewerOrChangedCode` preventing mid-request `next dev` restarts, and `prisma.$transaction(ops)` atomic batch restore with `paTopic.createMany` + `paMaterial.createMany` guaranteeing zero data loss).
  5. **3-Layer Agent Memory, Zero-Token Reset & Auto Wake-Up Engine (`US-003`, `US-004`, `US-007`, `US-019`):**
     - Refactored agent architecture into a 3-layer memory hierarchy (`AGENTS.md` Layer 1 -> `.agents/skills/role-*/SKILL.md` Layer 2 -> `user-stories/US-XXX.md` Layer 3) with pointer-only (`Claim Check`) handoffs and black-box `QA Verifier` circuit breaker (`Retry: 3/3`).
     - Automatic post-analysis 0-token reset for `TA Bot` & `FA Bot`, plus 1-click **"Reset All 10 AI Agents"** in the Admin Portal with detached background orphan-trajectory cleanup.
     - Built `scripts/wake-agent.js` to reliably wake 0-token or idle root agent sessions via Antigravity Language Server (`LoadTrajectory` + `SendUserCascadeMessage` with full `cascadeConfig`).

---

### ✅ v3.0.0 — 10-Agent Autonomous Orchestra, Quantitative Backtest & Livetest Engine, PA Academy Reader & Split PineScript Studio (`2026-11-12`)
- **Completed User Stories:** `US-023` through `US-052`
- **Completed Capabilities & Modules:**
  1. **10-Agent Autonomous Orchestra (`ta-optimizer`, `educator`, `trading-master-king` Added):**
     - Expanded the specialized multi-agent team to **10 autonomous agents**: `po-sm`, `system-architect`, `qa-verifier`, `ta-bot`, `ta-optimizer` (7-Dimension Loss Forensics & Strategy Optimizer), `fa-bot`, `cro`, `pinescript`, `educator` (PA Academy Curriculum & Bilingual Visual Guides), and `trading-master-king` (All-in-One Chief Strategist, HTF/LTF Analyst & Safety-Weighted Spot Allocation Manager).
  2. **Quantitative Backtest & Livetest Engine (`BacktestManagementTab.tsx`, `LivetestManagementTab.tsx`, `src/lib/pa-engine.ts`):**
     - Persistent multi-asset OHLCV candle store (`MarketDataSync` & `MarketCandle`) holding **`1,000,000+` local candles** across `BTCUSDT`, `EURUSD`, and `XAUUSD` (`1w`, `1d`, `4h`, `1h`, `15m`) synced via `scripts/sync-btc-data.js` and `scripts/sync-fx-gold-data.js`.
     - **10 Institutional Pure Price Action Strategies** (`Strat 1` Range Deviation/SFP .. `Strat 10` Triple-Confluence Flagship) with parallel subagent batch execution (`BATCH_BACKTEST_RUN`), `MAE/MFE` telemetry, and **7-Dimension Loss Forensics** (`symbolOverrides`).
     - **15m Automated Live Scanner & Catch-Up Engine (`LivetestTrade`):** Real-time forward testing across all 30 strategy×symbol pairs with historical catch-up scanning on startup.
  3. **Price Action Academy & Inline Reader (`PriceActionClassTab.tsx`):**
     - Modular curriculum sidebar, inline rich Markdown reader (`renderMarkdownContent`), multi-image carousel + fullscreen zoom lightbox, full-text search, favorites filter, and direct `Ctrl+V` clipboard screenshot paste.
  4. **Split PineScript Studio (`TradingViewScriptsTab.tsx`):**
     - Dual-pane PineScript studio with automatic `Pine v5 / v6` badge detection, line-numbered syntax highlighting, visual gallery, and an auto-parsed `input.*` **Parameters Summary** tab.
  5. **Multi-Market Portrait Portfolio Snapshot Card (`PortfolioManagementTab.tsx`):**
     - Privacy mode (`% Only` toggle masking currency amounts while keeping weights visible) and 1-click **Portrait Summary Card (`1120px`, 3×2 Intra-Category Donut Grid)** high-resolution PNG export.
