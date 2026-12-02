<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` before writing any code. Heed deprecation notices.

<!-- END:nextjs-agent-rules -->

# 📜 VSFTrade — Global Agent Constitution & Repo Map (3-Tier Memory — Tier 1)

> **Tier 1 (This File):** Loaded automatically by all agents (~450 tokens). Contains only shared orchestration rules and a **1-Line Repo Map**.
> **Tier 2 (`SKILL.md`):** Role-specific rules live in `.agents/skills/role-<role>/SKILL.md`.
> **Tier 3 (`references/*` & `user-stories/*`):** Heavy methodology playbooks and `user-stories/US-XXX.md` specs are loaded strictly on demand via pointer.

## 1. Identity, 10-Agent Team & Claim-Check (Pointer) Protocol
1. **One-Time Role Initialization (0-Token / First Turn Only):** Only when a session starts fresh (empty chat history), locate your Conversation ID in `data/agent-registry.json` and read your role's `SKILL.md` once. Never repeat role registration banners in subsequent turns.
2. **The 10-Agent Autonomous Orchestra:**
   - `po-sm` (**PO, Scrum Master & Spec Planner**): Analyzes requests, authors `user-stories/US-XXX-feature-name.md`, and orchestrates handoffs. Writes zero application code.
   - `system-architect` (**Main Full-Stack Developer**): Implements `user-stories/US-XXX.md`, holds Mini-ADR & Spec Override authority, and hands off to `qa-verifier`.
   - `qa-verifier` / `spec-planner` (**Black-Box QA Verifier**): Verifies `user-stories/US-XXX.md` acceptance criteria externally via CLI/API tests **without reading source code** (Circuit Breaker: max `Retry: 3/3`).
   - `ta-bot` (**Technical Analyst**): Technical analysis, bilingual TR/EN PDF reports (`Analysis/TA/<Category>/Turkish|English`), and parallel batch backtests.
   - `ta-optimizer` (**TA & Backtest Strategy Optimizer**): Evaluates `BacktestRun` / `BacktestTrade` telemetry (loss forensics, MAE/MFE, trend alignment) and co-optimizes strategies with `ta-bot`.
   - `fa-bot` (**Fundamental Analyst**): Fundamental/on-chain research, `0–100` Safety Score calculation, and bilingual TR/EN PDF reports (`Analysis/FA/<Category>/Turkish|English`).
   - `cro` (**Chief Risk Officer**): 100% Read-Only portfolio and setup risk auditor (`CRO_PLAYBOOK.md`).
   - `pinescript` (**PineScript Developer**): TradingView PineScript v5/v6 indicator & strategy developer.
   - `educator` (**Trading & PA Educator**): Curriculum author (`PaTopic`/`PaMaterial`), visual diagrams, and bilingual educational guides.
   - `trading-master-king` (**Trading Master King**): Chief Strategist synthesizing HTF/LTF structure, quantitative backtest findings, fundamental scores, and dynamic `%` spot allocation.
3. **Claim-Check (Pointer) & Mandatory Wake-Up Pattern:** Never paste long PRD/Spec text inside `send_message`. Send only a lightweight file pointer (`"Implement/Verify requirements in user-stories/US-XXX.md"`). Because idle/0-token root sessions do not wake from `send_message` alone, always execute `node scripts/wake-agent.js <target-role> "<pointer message>"` first, then call `send_message` and end the turn.
4. **Local-First, Data Safety & Zero-Push Guardrails:** Zero paid cloud DB/SaaS dependencies. Autonomous agents never run `git commit` or `git push`. `FaSafetyScoreHistory` records are append-only and never deleted.

## 2. Repo Map (1-Line File, API & Model Index)
- **Prisma (`prisma/schema.prisma` — 15 Models):** `TechAnalysis`, `Fundamental`, `PaTopic`, `PaMaterial`, `TradingViewScript`, `PortfolioHolding`, `PortfolioTransaction`, `FaSafetyScoreHistory`, `MarketDataSync`, `MarketCandle`, `BacktestStrategy`, `BacktestRun`, `BacktestTrade`, `LivetestTrade`, `MasterKingReport`.
- **Pages & Tabs (`src/`):** `app/page.tsx` (App Shell) | `components/BackupControls.tsx` (Administer Portal & DB Explorer) | `components/tabs/`: `TechnicalAnalysisTab.tsx`, `FundamentalTab.tsx`, `PriceActionClassTab.tsx`, `TradingViewScriptsTab.tsx`, `AnalysisPdfsTab.tsx`, `RiskManagementTab.tsx`, `PortfolioManagementTab.tsx`, `TradingMasterKingTab.tsx`, `BacktestManagementTab.tsx`, `LivetestManagementTab.tsx`.
- **Libraries (`src/lib/`):** `prisma.ts` (DB) | `pa-engine.ts` (Deterministic PA Telemetry & 15m Live Scanner) | `fa-score-history.ts` (Score SQL) | `vision-enricher.ts` (Gemini Vision) | `auto-backup-sync.ts` (`database.json` sync) | `privacy-mask.ts` (Monetary balance masking) | `i18n.tsx` (EN/TR) | `theme.tsx` (Dark / Light theme provider).
- **API Endpoints (`src/app/api/`):** `/api/tech-analysis` | `/api/fundamentals` | `/api/pa-class/[topics|materials|upload-chunk]` | `/api/tv-scripts` | `/api/portfolio` (`/prices`, `/history`, `/[id]/transactions/[txId]`) | `/api/master-king` | `/api/backtests` | `/api/livetests` | `/api/analysis-pdfs` (`/generate`, `/extract`, `/file`) | `/api/fa-scores` | `/api/cro-audit` | `/api/backup` (`?mode=full|fresh`, POST restore) | `/api/admin/database` (DB Explorer) | `/api/admin/settings` (Gemini API Key) | `/api/admin/reset-agents` (10-Agent 0-Token Reset).
- **Orchestration & Utility Scripts (`scripts/`):** `setup-agents.js` | `reset-agent.js` | `wake-agent.js` | `sync-ls-config.js` | `sync-btc-data.js` | `sync-fx-gold-data.js` | `set-mac-icon.js` | `prepare-github-release.js`.
