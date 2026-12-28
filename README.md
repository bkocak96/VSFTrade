<div align="center">
  <a href="https://vsftrade.com">
    <picture>
      <source media="(prefers-color-scheme: dark)" srcset="docs/vsf-logo-dark.png">
      <source media="(prefers-color-scheme: light)" srcset="docs/vsf-logo-light.png">
      <img src="docs/vsf-logo-light.png" alt="VSF Trade" width="360">
    </picture>
  </a>
  <h1>Crypto Charts, Price Action Scripts and a Trading Journal</h1>
  <p>A trading platform built on price action and on-chain data, developed and run with a team of 10 AI agents.</p>
  <p><a href="https://vsftrade.com">vsftrade.com</a> • <a href="https://app.vsftrade.com">app.vsftrade.com</a> • <a href="https://www.youtube.com/@VSF_Trade">YouTube @VSF_Trade</a></p>
</div>

## 🎬 Platform Walkthrough

[![VSF Trade: Free Crypto Charts, Price Action Scripts and a Trading Journal](https://img.youtube.com/vi/q52q2w6rFpE/maxresdefault.jpg)](https://www.youtube.com/watch?v=q52q2w6rFpE)

> **Version:** `4.0.0` | **Architecture:** 10-Agent Autonomous Orchestra & Full-Stack Quantitative Trading Platform  
> **Tech Stack:** Next.js 16 (App Router) • TypeScript • React 19 • PostgreSQL • Prisma ORM (19 Models) • Claude Code • lightweight-charts • Bilingual TR/EN UI

**VSFTrade** is a dual-purpose institutional engineering system:
1. **A 10-Agent Autonomous Software Development & Quantitative Financial Intelligence Orchestra:** 10 specialized AI agents collaborating via the **Claim-Check (Pointer) pattern**, a **3-Tier Progressive Disclosure Memory Architecture**, a **Zero-Token Context Reset Engine**, and a **Source-Blind Black-Box QA Circuit-Breaker loop**.
2. **A Local-First Quantitative FinTech Terminal:** A full-stack trading, multi-asset backtesting (local OHLCV candle warehouse), real-time 15m livetesting, fundamental safety scoring (`0–100`), risk-auditing, Trading Master King synthesis, Price Action academy, and portfolio management platform covering **Crypto, FX (`EURUSD`), Commodities (`XAUUSD`), US Equities (`STOCKS`), and `BIST`**.

> **What this repository is:** the application source code. Methodology, strategy prompts, indicator scripts, course content and all data ship **empty** (bring your own). The membership gate and publishing tools of the live site are intentionally not included.

---

## 🌐 Live Website

The hosted version runs at [app.vsftrade.com](https://app.vsftrade.com), introduced on [vsftrade.com](https://vsftrade.com):

- **Charts:** market charts with live crypto prices, a dark theme, on-chain views and chart scripts.
- **Journal:** a personal trading journal for chart notes and their status.
- **Portfolio:** holdings, buy/sell history and allocation overview.
- **Reports:** published technical analysis reports.
- **Course:** *From Zero to Confluence*, an interactive course on price action, risk and financial literacy.

Which pages are open to you depends on your membership level on the live site. The interface is available in English and Turkish.

---

## 🧠 1. System Architecture & 10-Agent Autonomous Orchestra

Instead of stuffing all context into a single monolithic LLM window, VSFTrade decomposes both **autonomous software engineering delivery (Track A — SDLC)** and **quantitative research, verification, risk auditing, education, and portfolio synthesis (Track B — FinTech)** into **10 domain-isolated specialist agents** connected to a local-first PostgreSQL & deterministic engine layer:

### 1.1 Dual-Track 10-Agent System Architecture (`flowchart TD`)

```mermaid
flowchart TD
    User(["👤 User / Strategist"]) --> POSM["🎯 PO / SM & Spec Planner (po-sm)<br/>Central Orchestrator • US-XXX Author • Writes Zero App Code"]

    subgraph MEM ["🗂️ 3-Tier Progressive Disclosure Memory"]
        direction LR
        T1["Tier 1: AGENTS.md<br/>(Global Constitution & Repo Map)"] --> T2["Tier 2: role-*/SKILL.md<br/>(Role Playbook • Loaded Once per Session)"]
        T2 --> T3["Tier 3: user-stories/US-XXX.md & references/*<br/>(Loaded On-Demand via Pointer Only)"]
    end

    POSM -. "Context Loading" .-> MEM

    subgraph SDLC ["🛠️ Track A: Autonomous Software Delivery Loop (SDLC — 3 Agents)"]
        POSM -- "Claim-Check Pointer<br/>(user-stories/US-XXX.md)" --> Arch["🏗️ System Architect (system-architect)<br/>Main Full-Stack Dev • Mini-ADR & Spec Override"]
        Arch -- "Pointer Handoff" --> QA["🧪 QA / Verifier (qa-verifier)<br/>Source-Blind Black-Box CLI/API Testing"]
        QA -- "QA_FAIL (Retry 1..2/3)" --> Arch
        QA -- "QA_PASS or Circuit Breaker (Retry 3/3 BLOCKED)" --> POSM
    end

    subgraph FIN ["📊 Track B: Quantitative Analysis, Risk, Strategy & Education Orchestra (7 Agents)"]
        POSM -- "TA_REPORT / BATCH_BACKTEST_RUN" --> TABot["📈 TA Bot (ta-bot)<br/>Pure Price Action • Spot/Trading PDFs • Parallel Subagent Backtests"]
        POSM -- "OPTIMIZE_BACKTEST" --> TAOpt["🔬 TA Optimizer (ta-optimizer)<br/>7-Dimension Loss Forensics & Strategy Calibration"]
        TABot <--> TAOpt
        POSM -- "FA_REPORT / BATCH FA_REFRESH" --> FABot["🏛️ FA Bot (fa-bot)<br/>Fundamental/On-Chain • 0-100 Safety Score • TR/EN PDF"]
        POSM -- "CRO_AUDIT" --> CRO["🛡️ Chief Risk Officer (cro)<br/>100% Read-Only Portfolio & Correlation Auditor"]
        POSM -- "PINESCRIPT" --> Pine["🌲 PineScript Dev (pinescript)<br/>TradingView Pine v5/v6 & Parameter Studio"]
        POSM -- "EDUCATION" --> Edu["🎓 Educator (educator)<br/>PA Academy Curriculum & SVG Visual Guides"]
        POSM -- "MASTER_STRATEGY" --> TMK["👑 Trading Master King (trading-master-king)<br/>Chief Strategist & Dynamic % Spot Allocation Synthesis"]
    end

    subgraph DATA ["⚙️ Local-First Data, Deterministic Engine & Security Layer"]
        PG[("PostgreSQL + Prisma ORM<br/>19 Models • Local OHLCV Candles")]
        PAEngine["Deterministic PA Engine<br/>(src/lib/pa-engine.ts • 10 Strategies & 15m Scanner)"]
        Tools["Tool Layer<br/>Claude Code Headless Runner • Privacy Mask"]
    end

    Arch --> PG
    TABot --> PAEngine
    TAOpt --> PG
    FABot --> PG
    CRO -. "Read-Only SELECT + CRO_PLAYBOOK.md" .-> PG
    Pine --> PG
    Edu --> PG
    TMK --> PG
    PAEngine --> PG
    TABot --> Tools
    FABot --> Tools
```

### 1.2 End-to-End Multi-Agent Execution & Verification Flow (`sequenceDiagram`)

```mermaid
sequenceDiagram
    actor User as User / Strategist
    participant PO as PO/SM Orchestrator (po-sm)
    participant Run as Claude Code Runner
    participant TA as TA Bot + TA Optimizer
    participant FA as FA Bot (fa-bot)
    participant Pine as PineScript Dev
    participant CRO as Chief Risk Officer (Read-Only)
    participant TMK as Trading Master King
    participant DB as PostgreSQL / PA Engine

    User->>PO: Multi-asset / strategy analysis & portfolio audit request
    PO->>Run: Start specialist agents (Claim-Check Pointer)

    par Parallel Specialist Analysis Track
        PO->>TA: TA_REPORT / BATCH_BACKTEST_RUN pointer
        TA->>DB: Query local OHLCV (1w/1d/4h/1h/15m) & pa-engine.ts
        DB-->>TA: Structural PA telemetry, BacktestRun & BacktestTrade
        TA-->>PO: Bilingual (TR/EN) Spot/Trading PDF + 7-Dim Loss Forensics
    and
        PO->>FA: FA_REPORT pointer
        FA->>DB: Append to FaSafetyScoreHistory (immutable score history)
        FA-->>PO: 0-100 Safety Score + Bilingual (TR/EN) FA PDF
    and
        PO->>Pine: PINESCRIPT indicator/strategy verification pointer
        Pine->>DB: TradingViewScript (v5/v6 + parsed input.* schema)
        Pine-->>PO: Verified PineScript artifact
    end

    PO->>CRO: CRO_AUDIT (live portfolio + active setups cross-check)
    CRO->>DB: Read-Only (SELECT) live weights, latest FA scores & TechAnalysis
    CRO-->>PO: 0-100 Weighted Risk Score & 4-Pillar Audit Report

    PO->>TMK: MASTER_STRATEGY synthesis request
    TMK->>DB: Read portfolio snapshot, FA scores & persist MasterKingReport
    TMK-->>PO: Unified HTF/LTF & Dynamic % Spot Allocation Report

    PO->>Run: Temporary agents start with a clean context
    PO-->>User: Synthesized, audited decision-support output (Privacy Mode compliant)
```

### Agent Roles & Boundaries (10 Specialists)
| Agent ID | Role Title | Core Responsibility |
| :--- | :--- | :--- |
| **`po-sm`** | **PO, Scrum Master & Spec Planner** | Analyzes user requests, authors `user-stories/US-XXX.md` specs, orchestrates batches, and routes pointers. Never writes application code. |
| **`system-architect`** | **System Architect (Main Dev)** | Implements `US-XXX.md` stories, holds Mini-ADR & Spec Override authority, runs `tsc`/build checks, and hands off to Black-Box QA. |
| **`qa-verifier`** | **Black-Box QA Verifier** | Verifies acceptance criteria strictly via terminal/API assertions **without reading source code**. Enforces a **3-strike Circuit Breaker (`Retry: 3/3`)**. |
| **`ta-bot`** | **Technical Analyst Bot** | Generates bilingual (TR/EN) institutional Price Action PDF reports (`Analysis/TA/<Category>/Turkish\|English`) and executes multi-strategy quantitative backtests (using parallel subagents for batch runs). |
| **`ta-optimizer`** | **TA & Backtest Strategy Optimizer** | Performs **7-Dimension Loss Forensics** (`MAE/MFE`, counter-trend leaks, chase ratio, POI mitigation fatigue, confirmation quality) on `BacktestRun`/`BacktestTrade` data and co-optimizes strategies with `ta-bot`. |
| **`fa-bot`** | **Fundamental Analyst Bot** | Computes **0–100 Investment Safety Scores**, persists longitudinal score history (`FaSafetyScoreHistory`), and renders bilingual FA PDF reports (`Analysis/FA/<Category>/Turkish\|English`). |
| **`cro`** | **Chief Risk Officer** | Audits live portfolio holdings, asset concentration, correlation risks, and setup discipline against `CRO_PLAYBOOK.md` (100% Read-Only DB access). |
| **`pinescript`** | **PineScript Developer** | Develops and optimizes custom TradingView PineScript v5/v6 indicators and algorithmic strategies. |
| **`educator`** | **Trading & Price Action Educator** | Authors structured Price Action Academy modules (`PaTopic`/`PaMaterial`), step-by-step visual SVG diagrams, and bilingual (TR/EN) educational guides. |
| **`trading-master-king`** | **Trading Master King (Chief Strategist)** | Unifies HTF/LTF Pure Price Action, quantitative backtest locks, On-Chain/Fundamental valuation (`0–100` Safety Score), and dynamic `%` spot portfolio allocation in a single synthesis brain. |

---

## 🗂️ 2. Three-Tier Context & Memory Architecture

To eliminate context bloat and keep long-running sessions focused, all 10 agents follow a **3-Tier Progressive Disclosure Memory Model**. Agent jobs run through **Claude Code**: the app starts headless runs with `src/lib/claude-ta-runner.ts`, so the `claude` CLI must be installed and signed in for agent features.

```mermaid
flowchart LR
    T1["📜 Tier 1: Global Constitution<br/>(AGENTS.md)<br/>Always loaded • 1-Line Repo Map"] --> T2["🎭 Tier 2: Role Playbook<br/>(.agents/skills/role-*/SKILL.md)<br/>Loaded once per role session"]
    T2 --> T3["📁 Tier 3: On-Demand Artifacts<br/>(user-stories/US-XXX.md & references/*)<br/>Loaded only when pointed to"]
```

- **Claim-Check Pointer Protocol:** Agents never pass raw code or multi-page specifications inside chat messages. They pass lightweight file pointers (`"Implement requirements in user-stories/US-052.md"`).
- **Clean context per job:** temporary specialist agents start with an empty context.

---

## 💻 3. Full-Stack FinTech Terminal Modules

- **📈 VSF Charts (`TaChartsTab.tsx`):**
  - Candlestick charts built on `lightweight-charts`, live crypto prices over the Binance public WebSocket (`src/lib/use-live-candle.ts`), a dark chart theme, on-chain metrics for `BTC` and `ETH`, favorites and a script menu.
- **🔬 Quantitative Backtest & Livetest Engine (`BacktestManagementTab.tsx`, `LivetestManagementTab.tsx`, `src/lib/pa-engine.ts`):**
  - **Local Multi-Asset Candle Warehouse:** Persistent PostgreSQL OHLCV storage (`MarketDataSync` & `MarketCandle`), filled with `scripts/sync-btc-data.js` and `scripts/sync-fx-gold-data.js`.
  - **10 Pure Price Action Strategy Slots:** The deterministic engine and the strategy parameters are included; the written entry/exit rules in the backtest catalog are blank for you to fill in.
  - **Trade Analytics:** Tracks `MAE/MFE`, range zone, trend alignment and per-symbol overrides.
  - **15m Live Scanner & Catch-Up Engine:** Scans strategy×symbol pairs on 15m bar closes and catches up missed candles on server startup.
- **🎓 Price Action Academy & Inline Reader (`PriceActionClassTab.tsx`):**
  - Left curriculum sidebar (`All Lessons` + `Favorites`), inline rich Markdown lesson reader, multi-image carousel with fullscreen zoom lightbox, full-text search across titles/descriptions/content, and direct `Ctrl+V` clipboard image pasting.
- **🧭 From Zero to Confluence (Course Page):**
  - Only the page shell is included. **Bring your own curriculum:** lesson texts, questions and interactive exercises are not part of this repository.
- **🌲 Split PineScript Studio & Chart Script Studio (`TradingViewScriptsTab.tsx`, `VsfEngineScriptsTab.tsx`):**
  - Dual-pane developer studio with `Pine v5 / v6` badge detection, line-numbered code view, visual chart gallery and an auto-parsed `input.*` parameter summary, plus a TypeScript/JavaScript indicator studio for the native charts. No indicator scripts are included.
- **👑 Trading Master King Synthesis Portal (`TradingMasterKingTab.tsx` & `/api/master-king`):**
  - Dedicated strategic command desk under Portfolio Management that generates persistent `MasterKingReport` briefings combining HTF/LTF Price Action, FA Safety Scores, macro regime verdicts, side-by-side allocation cards, and default-on **Privacy Mode (`••••••`)**.
- **📊 Multi-Market Portfolio & Portrait Snapshot Card (`PortfolioManagementTab.tsx`):**
  - Live multi-provider price feeds across **Crypto** (`Binance`/`CoinGecko`), **BIST** (`Yahoo Finance .IS`), **US Stocks**, **Commodities** (`Gold`/`Silver`), and **FX/Cash** (`EUR`, `USD`, `TRY`, `BTC`), full cost-basis transaction history (`PortfolioTransaction`), interactive **TradingView-style SVG Charting Engine**, **Privacy Mode (`% Only`)**, and 1-click **Portrait Portfolio Summary Card (`3×2` Intra-Category Donut Grid)** PNG generator.
- **📓 Trading Journal (`TechnicalAnalysisTab.tsx`):**
  - Chart screenshots with Price Action notes, categories and trade status (`Pending`, `Active`, `Final`, `Canceled`).
- **🏛️ Fundamental & Dual-Column TA Intelligence (`FundamentalTab.tsx` & `AnalysisPdfsTab.tsx`):**
  - Longitudinal tracking of **0–100 Fundamental Safety Scores** with raw SQL history preservation (`FaSafetyScoreHistory`), trend delta badges (`▲ / ▼`), dual-column **Spot Reports (Investing)** vs. **Trading Reports** TA library, and a viewer for bilingual (`TR` + `EN`) PDF reports.
- **🛡️ Chief Risk Officer Audit Portal (`RiskManagementTab.tsx`):**
  - Automated 4-pillar read-only risk audit evaluating macro asset allocation, single-asset concentration (`>10%`), FA Safety Score vs. portfolio weight mismatches, and stale/conflicting trade setups against `./CRO_PLAYBOOK.md`.
- **👥 Member Pages:**
  - Charts, Journal, Portfolio, Reports and Course pages with a phone layout, dark/light theme and TR/EN language switch. Sign-in and membership levels belong to the live site's gate, which is not included.
- **⚙️ Administer Portal (`BackupControls.tsx`):**
  - Live **Database Explorer**, backup and restore tools and application settings.

---

## 🚀 4. Quick Start (Local Development)

### Prerequisites
- **Node.js** `v20+`
- **PostgreSQL** (a local instance, or the embedded one from `npx prisma dev`)
- **Claude Code CLI** (only for agent features)

### Installation
```bash
# 1. Install dependencies
npm install

# 2. Configure environment variables: copy .env.example to .env and edit DATABASE_URL

# 3. Generate the Prisma client and push the schema to PostgreSQL
npx prisma generate
npx prisma db push

# 4. (Optional) Sync historical BTCUSDT, EURUSD & XAUUSD candles for Backtest/Livetest
node scripts/sync-btc-data.js
node scripts/sync-fx-gold-data.js

# 5. Start the development server
npm run dev
```

### Configure Your Agent Skills & Risk Playbook (Required)

All **10 agent skill files** and the root risk constitution are shipped as **blank "Bring Your Own Methodology" templates** (no proprietary strategies or personal portfolio rules). Agent prompts inside the app are reduced to templates too. Fill them in with your own rules before using the agents:

- `.agents/skills/role-po-sm/SKILL.md` — Orchestration and user story rules
- `.agents/skills/role-system-architect/SKILL.md` — Development rules
- `.agents/skills/role-spec-planner/SKILL.md` — Black-box QA rules
- `.agents/skills/role-ta-bot/SKILL.md` — Technical analysis & chart rules
- `.agents/skills/role-ta-optimizer/SKILL.md` — Backtest forensics & strategy calibration rules
- `.agents/skills/role-fa-bot/SKILL.md` — Fundamental / on-chain valuation & 0–100 Safety Score criteria
- `.agents/skills/role-cro/SKILL.md` — Read-only Chief Risk Officer audit guidelines
- `.agents/skills/role-pinescript/SKILL.md` — TradingView PineScript v5/v6 coding & strategy standards
- `.agents/skills/role-educator/SKILL.md` — Academy curriculum & lesson authoring guidelines
- `.agents/skills/role-trading-master-king/SKILL.md` — Multi-discipline synthesis & spot allocation framework
- `CRO_PLAYBOOK.md` — Your personal portfolio allocation limits, concentration caps, and drawdown rules

PDF report renderers are not included; add your own if you want the agents to produce PDF reports.

Open [http://localhost:3000](http://localhost:3000) in your browser.

---

## 📁 Repository Structure

```text
VSFTrade/
├── AGENTS.md                  # Tier 1: Global Agent Constitution (template)
├── CRO_PLAYBOOK.md            # Chief Risk Officer Audit Rules (template)
├── database.json              # Empty database template
├── .env.example               # Environment variable template
├── .agents/skills/            # Tier 2: blank role-specific SKILL.md templates
│   ├── role-po-sm/            # Product Owner, Scrum Master & Spec Planner
│   ├── role-system-architect/ # Main Full-Stack Developer
│   ├── role-spec-planner/     # Source-Blind Black-Box QA Verifier
│   ├── role-ta-bot/           # Technical Analyst & Parallel Backtest Runner
│   ├── role-ta-optimizer/     # Loss Forensics & Strategy Optimizer
│   ├── role-fa-bot/           # Fundamental Analyst & 0–100 Safety Score
│   ├── role-cro/              # Read-Only Chief Risk Officer
│   ├── role-pinescript/       # TradingView PineScript v5/v6 Developer
│   ├── role-educator/         # Price Action Academy Educator
│   └── role-trading-master-king/ # Chief Strategist & Spot Allocation Manager
├── prisma/schema.prisma       # PostgreSQL Schema (19 models)
├── public/                    # Fonts, icons and logos
├── scripts/                   # Candle / on-chain sync and chart rendering
│   ├── sync-btc-data.js       # BTCUSDT historical candle sync
│   ├── sync-fx-gold-data.js   # EURUSD & XAUUSD historical candle sync
│   ├── sync-market-candles.js # Incremental candle sync
│   ├── sync-onchain-metrics.js # BTC/ETH on-chain metric sync
│   └── render-generic-ohlcv-chart.js # Vector OHLCV chart renderer
└── src/
    ├── app/                   # Next.js App Router pages & REST API endpoints
    ├── components/            # UI Shell, Administer Portal & Functional Tabs
    └── lib/                   # Prisma client, PA Engine, live prices, i18n
```
