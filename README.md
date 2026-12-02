# ⚡ VSF // Trade — 10-Agent Autonomous Orchestra & Quantitative Backtest/Livetest FinTech Terminal

## 🎬 Full 2K Platform Walkthrough (EN / TR Subtitles)

[![Watch the VSF Trade 2K Walkthrough on YouTube](https://img.youtube.com/vi/HgMPcmp4Hkg/maxresdefault.jpg)](https://www.youtube.com/watch?v=HgMPcmp4Hkg)

[![Watch the VSF Trade 2K Walkthrough on YouTube](https://img.youtube.com/vi/VIDEO_ID/maxresdefault.jpg)](https://www.youtube.com/watch?v=HgMPcmp4Hkg)

> **Version:** `3.1.0` | **Architecture:** 10-Agent Autonomous Orchestra & Full-Stack Quantitative Trading Platform  
> **Tech Stack:** Next.js 16 (App Router) • TypeScript • React 19 • PostgreSQL • Prisma ORM (15 Models) • Google Antigravity • Gemini Vision API • Headless Chromium PDF Engine

**VSFTrade** is a dual-purpose institutional engineering system:
1. **A 10-Agent Autonomous Software Development & Quantitative Financial Intelligence Orchestra:** 10 specialized AI agents collaborating via the **Claim-Check (Pointer) pattern**, a **3-Tier Progressive Disclosure Memory Architecture**, a **Zero-Token Context Reset Engine**, and a **Source-Blind Black-Box QA Circuit-Breaker loop**.
2. **A Local-First Quantitative FinTech Terminal:** A full-stack trading, multi-asset backtesting (`1,000,000+` local OHLCV candles), real-time 15m livetesting, fundamental safety scoring (`0–100`), risk-auditing, Trading Master King synthesis, Price Action academy, and portfolio management platform covering **Crypto, FX (`EURUSD`), Commodities (`XAUUSD`), US Equities (`STOCKS`), and `BIST`**.

---

## 🧠 1. System Architecture & 10-Agent Autonomous Orchestra

Instead of stuffing all context into a single monolithic LLM window, VSFTrade decomposes both **autonomous software engineering delivery (Track A — SDLC)** and **quantitative research, verification, risk auditing, education, and portfolio synthesis (Track B — FinTech)** into **10 domain-isolated specialist agents** connected to a local-first PostgreSQL & deterministic engine layer:

### 1.1 Dual-Track 10-Agent System Architecture (`flowchart TD`)

```mermaid
flowchart TD
    User(["👤 User / Strategist"]) --> POSM["🎯 PO / SM & Spec Planner (po-sm)<br/>Central Orchestrator • US-XXX Author • Writes Zero App Code"]

    subgraph MEM ["🗂️ 3-Tier Progressive Disclosure Memory (>80% Token Savings)"]
        direction LR
        T1["Tier 1: AGENTS.md<br/>(~450 Tokens • Global Constitution & Repo Map)"] --> T2["Tier 2: role-*/SKILL.md<br/>(Role Playbook • Loaded Once per Session)"]
        T2 --> T3["Tier 3: user-stories/US-XXX.md & references/*<br/>(Loaded On-Demand via Pointer Only)"]
    end

    POSM -. "Context Loading" .-> MEM

    subgraph SDLC ["🛠️ Track A: Autonomous Software Delivery Loop (SDLC — 3 Agents)"]
        POSM -- "Claim-Check Pointer<br/>(user-stories/US-XXX.md + wake-agent.js)" --> Arch["🏗️ System Architect (system-architect)<br/>Main Full-Stack Dev • Mini-ADR & Spec Override"]
        Arch -- "Wake + Pointer Handoff" --> QA["🧪 QA / Verifier (qa-verifier)<br/>Source-Blind Black-Box CLI/API Testing"]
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
        PG[("PostgreSQL + Prisma ORM<br/>15 Models • 1,000,000+ OHLCV Candles")]
        PAEngine["Deterministic PA Engine<br/>(src/lib/pa-engine.ts • 10 Strategies & 15m Scanner)"]
        Tools["Tool Layer<br/>Gemini Vision • Headless Chromium PDF • Privacy Mask"]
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
    participant Wake as Wake & Registry (wake-agent.js)
    participant TA as TA Bot + TA Optimizer
    participant FA as FA Bot (fa-bot)
    participant Pine as PineScript Dev
    participant CRO as Chief Risk Officer (Read-Only)
    participant TMK as Trading Master King
    participant DB as PostgreSQL / PA Engine

    User->>PO: Multi-asset / strategy analysis & portfolio audit request
    PO->>Wake: Wake target specialist sessions (Claim-Check Pointer)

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

    PO->>Wake: Post-analysis Context Hygiene (reset-agent.js ta-bot / fa-bot)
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

## 🗂️ 2. Three-Tier Context & Memory Architecture (>80% Token Savings)

To eliminate context bloat and prevent hallucination across long-running sessions, all 10 agents adhere to a **3-Tier Progressive Disclosure Memory Model** paired with a **Zero-Token Context Reset** engine (`/api/admin/reset-agents` & `scripts/reset-agent.js`):

```mermaid
flowchart LR
    T1["📜 Tier 1: Global Constitution<br/>(AGENTS.md • ~450 tokens)<br/>Always loaded • 1-Line Repo Map"] --> T2["🎭 Tier 2: Role Playbook<br/>(.agents/skills/role-*/SKILL.md)<br/>Loaded once per role session"]
    T2 --> T3["📁 Tier 3: On-Demand Artifacts<br/>(user-stories/US-XXX.md & references/*)<br/>Loaded only when pointed to"]
```

- **Claim-Check Pointer Protocol:** Agents never pass raw code or multi-page specifications inside chat messages. They pass lightweight file pointers (`"Implement requirements in user-stories/US-052.md"`) and wake target sessions via `node scripts/wake-agent.js`.
- **Zero-Token 10-Agent Reset & Orphan Cleanup:** One-click reset in the Administer Portal rotates all 10 agent conversation IDs back to a clean 0-token state while automatically purging orphaned historical sessions and subagent trajectories.

---

## 💻 3. Full-Stack FinTech Terminal Modules

- **🔬 Quantitative Backtest & Livetest Engine (`BacktestManagementTab.tsx`, `LivetestManagementTab.tsx`, `src/lib/pa-engine.ts`):**
  - **Local Multi-Asset Candle Warehouse (`1,000,000+` Candles):** Persistent PostgreSQL OHLCV storage (`MarketDataSync` & `MarketCandle`) for `BTCUSDT`, `EURUSD`, and `XAUUSD` across `1w`, `1d`, `4h`, `1h`, and `15m` timeframes (`scripts/sync-btc-data.js` & `scripts/sync-fx-gold-data.js`).
  - **10 Institutional Pure Price Action Strategies:** Covers Range Deviation/SFP (`Strat 1`), HTF Key Level S/R Flip (`Strat 2`), Sweep Order Block (`Strat 3`), Indecision Candle (`IC`) Retest (`Strat 4`), Log Fib OTE `0.618–0.705` (`Strat 5`), `0.382` Trend Continuation (`Strat 6`), Monday Range Sweep & Reclaim (`Strat 7`), `PWH/PWL` Liquidity Reclaim (`Strat 8`), Diagonal Trendline Break & Retest (`Strat 9`), and the **Triple-Confluence Institutional Flagship (`Strat 10`)**.
  - **7-Dimension Loss Forensics & Symbol Overrides:** Tracks `MAE/MFE`, range zone (`Q1–Q4`), chase ratio, POI touch count, and asset-specific `symbolOverrides` calibrated by `ta-optimizer`.
  - **15m Automated Live Scanner & Catch-Up Engine:** Continuously scans all 30 strategy×symbol pairs on every 15m bar close and automatically catches up missed candles on server startup.
- **🎓 Price Action Academy & Inline Reader (`PriceActionClassTab.tsx`):**
  - Left curriculum sidebar (`All Lessons` + `Favorites`), inline rich Markdown lesson reader, multi-image carousel with fullscreen zoom lightbox, full-text search across titles/descriptions/content, and direct `Ctrl+V` clipboard image pasting.
- **🌲 Split PineScript Studio (`TradingViewScriptsTab.tsx`):**
  - Dual-pane developer studio featuring automatic `Pine v5 / v6` badge detection, line-numbered syntax highlighting (`Code (Pine)`), visual chart gallery (`Visuals`), and an auto-parsed `input.*` **Parameters Summary** tab.
- **👑 Trading Master King Synthesis Portal (`TradingMasterKingTab.tsx` & `/api/master-king`):**
  - Dedicated strategic command desk under Portfolio Management that generates persistent `MasterKingReport` briefings combining HTF/LTF Price Action, FA Safety Scores, macro regime verdicts, side-by-side allocation cards, and default-on **Privacy Mode (`••••••`)**.
- **📊 Multi-Market Portfolio & Portrait Snapshot Card (`PortfolioManagementTab.tsx`):**
  - Live multi-provider price feeds across **Crypto** (`Binance`/`CoinGecko`), **BIST** (`Yahoo Finance .IS`), **US Stocks**, **Commodities** (`Gold`/`Silver`), and **FX/Cash** (`EUR`, `USD`, `TRY`, `BTC`), full cost-basis transaction history (`PortfolioTransaction`), interactive **TradingView-style SVG Charting Engine**, **Privacy Mode (`% Only`)**, and 1-click **Portrait Portfolio Summary Card (`3×2` Intra-Category Donut Grid)** PNG generator.
- **👁️ Multimodal AI Trading Journal (`TechnicalAnalysisTab.tsx` & `vision-enricher.ts`):**
  - Upload chart screenshots and let **Gemini Vision API** automatically extract supply/demand zones, order blocks, current price, and timeframe metadata into structured Price Action notes.
- **🏛️ Fundamental & Dual-Column TA Intelligence (`FundamentalTab.tsx` & `AnalysisPdfsTab.tsx`):**
  - Longitudinal tracking of **0–100 Fundamental Safety Scores** with raw SQL history preservation (`FaSafetyScoreHistory`), trend delta badges (`▲ / ▼`), dual-column **Spot Reports (Investing)** vs. **Trading Reports** TA library, and bilingual (`TR` + `EN`) institutional PDF reports.
- **🛡️ Chief Risk Officer Audit Portal (`RiskManagementTab.tsx`):**
  - Automated 4-pillar read-only risk audit evaluating macro asset allocation, single-asset concentration (`>10%`), FA Safety Score vs. portfolio weight mismatches, and stale/conflicting trade setups against `./CRO_PLAYBOOK.md`.
- **⚙️ Administer Portal & Atomic Cross-Platform Disaster Recovery (`BackupControls.tsx`):**
  - 3-group collapsible sidebar (`WORKSPACE` • `QUANTITATIVE TRADING` • `LIBRARY`), live **Database Explorer** (15 tables), **Full Backup**, **Fresh Install Backup** (`?mode=fresh` — 100% sanitized zero-personal-data package), **1-Click 10-Agent 0-Token Reset**, and atomic `prisma.$transaction` cross-platform (`Windows` ↔ `macOS`) restore.

---

## 🚀 4. Quick Start (Local Development)

### Prerequisites
- **Node.js** `v20+`
- **PostgreSQL** (local instance or embedded setup via installer scripts)

### Installation
```bash
# 1. Install dependencies
npm install

# 2. Configure environment variables (.env)
# DATABASE_URL="postgresql://postgres:postgres@localhost:54321/vsftrade?schema=public"

# 3. Push Prisma schema to PostgreSQL
npx prisma db push

# 4. (Optional) Sync 1,000,000+ historical BTCUSDT, EURUSD & XAUUSD candles for Backtest/Livetest
node scripts/sync-btc-data.js
node scripts/sync-fx-gold-data.js

# 5. Start the development server
npm run dev
```

### Configure Your Agent Skills & Risk Playbook (Required)

The **3 core SDLC agents** (`po-sm`, `system-architect`, and `qa-verifier`) are pre-configured and work out of the box.

However, the **7 financial, strategy, and education agent skill files** plus the root risk constitution are intentionally shipped as **blank "Bring Your Own Methodology" templates** (zero proprietary strategies or personal portfolio rules). Before using those agents, populate them with your own trading rules, valuation criteria, and risk limits:

- `.agents/skills/role-ta-bot/SKILL.md` — Technical analysis & chart rules
- `.agents/skills/role-ta-optimizer/SKILL.md` — Backtest forensics & strategy calibration rules
- `.agents/skills/role-fa-bot/SKILL.md` — Fundamental / on-chain valuation & 0–100 Safety Score criteria
- `.agents/skills/role-cro/SKILL.md` — Read-only Chief Risk Officer audit guidelines
- `.agents/skills/role-pinescript/SKILL.md` — TradingView PineScript v5/v6 coding & strategy standards
- `.agents/skills/role-educator/SKILL.md` — Academy curriculum & lesson authoring guidelines
- `.agents/skills/role-trading-master-king/SKILL.md` — Multi-discipline synthesis & spot allocation framework
- `CRO_PLAYBOOK.md` — Your personal portfolio allocation limits, concentration caps, and drawdown rules

Open [http://localhost:3000](http://localhost:3000) in your browser.

---

## 📁 Repository Structure

```text
VSFTrade/
├── AGENTS.md                  # Tier 1: Global Agent Constitution & 1-Line Repo Map (10 Agents)
├── CRO_PLAYBOOK.md            # Chief Risk Officer Audit Rules & Price Action Redlines
├── PROJECT_SPEC.md            # Master Product & Release Specification (v1.0 -> v3.0)
├── AGENT_SETUP_GUIDE.md       # 10-Agent Registration & Cross-Platform Migration Guide
├── .agents/skills/            # Tier 2 & 3: Role-specific SKILL.md playbooks & PDF/PA engines
│   ├── role-po-sm/            # Product Owner, Scrum Master & Spec Planner
│   ├── role-system-architect/ # Main Full-Stack Developer
│   ├── role-spec-planner/     # Source-Blind Black-Box QA Verifier
│   ├── role-ta-bot/           # Technical Analyst & Parallel Backtest Runner
│   ├── role-ta-optimizer/     # 7-Dimension Loss Forensics & Strategy Optimizer
│   ├── role-fa-bot/           # Fundamental Analyst & 0–100 Safety Score Engine
│   ├── role-cro/              # Read-Only Chief Risk Officer
│   ├── role-pinescript/       # TradingView PineScript v5/v6 Developer
│   ├── role-educator/         # Price Action Academy Curriculum & Visual Educator
│   └── role-trading-master-king/ # All-in-One Chief Strategist & Spot Allocation Manager
├── prisma/schema.prisma       # PostgreSQL Schema (15 core models incl. MarketCandle, Backtest/Livetest & MasterKingReport)
├── scripts/                   # Orchestration, candle sync & clean release utilities
│   ├── setup-agents.js        # 1-command 10-agent zero-token setup
│   ├── reset-agent.js         # Single or full 10-agent zero-token reset
│   ├── wake-agent.js          # Language Server agent wake-up helper
│   ├── sync-btc-data.js       # BTCUSDT 1d/4h/1h/15m historical candle sync
│   ├── sync-fx-gold-data.js   # EURUSD & XAUUSD 1w/1d/4h/1h/15m historical candle sync
│   └── prepare-github-release.js # Clean zero-personal-data GitHub showcase builder
└── src/
    ├── app/                   # Next.js App Router pages & REST API endpoints
    ├── components/            # UI Shell, Administer Portal & 10 Functional Tabs
    └── lib/                   # Prisma client, PA Engine (10 strategies), Vision enricher, i18n
```
