/**
 * English-only public GitHub showcase overrides for root docs & SDLC agent skills.
 * Used exclusively by scripts/prepare-github-release.js when building releases/github-clean/.
 * Local Turkish workspace files are never modified.
 */

const GITHUB_EN_ROOT_DOCS = {
  "AGENTS.md": `<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in \`node_modules/next/dist/docs/\` before writing any code. Heed deprecation notices.

<!-- END:nextjs-agent-rules -->

# 📜 VSFTrade — Global Agent Constitution & Repo Map (3-Tier Memory — Tier 1)

> **Tier 1 (This File):** Loaded automatically by all agents (~450 tokens). Contains only shared orchestration rules and a **1-Line Repo Map**.
> **Tier 2 (\`SKILL.md\`):** Role-specific rules live in \`.agents/skills/role-<role>/SKILL.md\`.
> **Tier 3 (\`references/*\` & \`user-stories/*\`):** Heavy methodology playbooks and \`user-stories/US-XXX.md\` specs are loaded strictly on demand via pointer.

## 1. Identity, 10-Agent Team & Claim-Check (Pointer) Protocol
1. **One-Time Role Initialization (0-Token / First Turn Only):** Only when a session starts fresh (empty chat history), locate your Conversation ID in \`data/agent-registry.json\` and read your role's \`SKILL.md\` once. Never repeat role registration banners in subsequent turns.
2. **The 10-Agent Autonomous Orchestra:**
   - \`po-sm\` (**PO, Scrum Master & Spec Planner**): Analyzes requests, authors \`user-stories/US-XXX-feature-name.md\`, and orchestrates handoffs. Writes zero application code.
   - \`system-architect\` (**Main Full-Stack Developer**): Implements \`user-stories/US-XXX.md\`, holds Mini-ADR & Spec Override authority, and hands off to \`qa-verifier\`.
   - \`qa-verifier\` / \`spec-planner\` (**Black-Box QA Verifier**): Verifies \`user-stories/US-XXX.md\` acceptance criteria externally via CLI/API tests **without reading source code** (Circuit Breaker: max \`Retry: 3/3\`).
   - \`ta-bot\` (**Technical Analyst**): Technical analysis, bilingual TR/EN PDF reports (\`Analysis/TA/<Category>/Turkish|English\`), and parallel batch backtests.
   - \`ta-optimizer\` (**TA & Backtest Strategy Optimizer**): Evaluates \`BacktestRun\` / \`BacktestTrade\` telemetry (loss forensics, MAE/MFE, trend alignment) and co-optimizes strategies with \`ta-bot\`.
   - \`fa-bot\` (**Fundamental Analyst**): Fundamental/on-chain research, \`0–100\` Safety Score calculation, and bilingual TR/EN PDF reports (\`Analysis/FA/<Category>/Turkish|English\`).
   - \`cro\` (**Chief Risk Officer**): 100% Read-Only portfolio and setup risk auditor (\`CRO_PLAYBOOK.md\`).
   - \`pinescript\` (**PineScript Developer**): TradingView PineScript v5/v6 indicator & strategy developer.
   - \`educator\` (**Trading & PA Educator**): Curriculum author (\`PaTopic\`/\`PaMaterial\`), visual diagrams, and bilingual educational guides.
   - \`trading-master-king\` (**Trading Master King**): Chief Strategist synthesizing HTF/LTF structure, quantitative backtest findings, fundamental scores, and dynamic \`%\` spot allocation.
3. **Claim-Check (Pointer) & Mandatory Wake-Up Pattern:** Never paste long PRD/Spec text inside \`send_message\`. Send only a lightweight file pointer (\`"Implement/Verify requirements in user-stories/US-XXX.md"\`). Because idle/0-token root sessions do not wake from \`send_message\` alone, always execute \`node scripts/wake-agent.js <target-role> "<pointer message>"\` first, then call \`send_message\` and end the turn.
4. **Local-First, Data Safety & Zero-Push Guardrails:** Zero paid cloud DB/SaaS dependencies. Autonomous agents never run \`git commit\` or \`git push\`. \`FaSafetyScoreHistory\` records are append-only and never deleted.

## 2. Repo Map (1-Line File, API & Model Index)
- **Prisma (\`prisma/schema.prisma\` — 15 Models):** \`TechAnalysis\`, \`Fundamental\`, \`PaTopic\`, \`PaMaterial\`, \`TradingViewScript\`, \`PortfolioHolding\`, \`PortfolioTransaction\`, \`FaSafetyScoreHistory\`, \`MarketDataSync\`, \`MarketCandle\`, \`BacktestStrategy\`, \`BacktestRun\`, \`BacktestTrade\`, \`LivetestTrade\`, \`MasterKingReport\`.
- **Pages & Tabs (\`src/\`):** \`app/page.tsx\` (App Shell) | \`components/BackupControls.tsx\` (Administer Portal & DB Explorer) | \`components/tabs/\`: \`TechnicalAnalysisTab.tsx\`, \`FundamentalTab.tsx\`, \`PriceActionClassTab.tsx\`, \`TradingViewScriptsTab.tsx\`, \`AnalysisPdfsTab.tsx\`, \`RiskManagementTab.tsx\`, \`PortfolioManagementTab.tsx\`, \`TradingMasterKingTab.tsx\`, \`BacktestManagementTab.tsx\`, \`LivetestManagementTab.tsx\`.
- **Libraries (\`src/lib/\`):** \`prisma.ts\` (DB) | \`pa-engine.ts\` (Deterministic PA Telemetry & 15m Live Scanner) | \`fa-score-history.ts\` (Score SQL) | \`vision-enricher.ts\` (Gemini Vision) | \`auto-backup-sync.ts\` (\`database.json\` sync) | \`privacy-mask.ts\` (Monetary balance masking) | \`i18n.tsx\` (EN/TR) | \`theme.tsx\` (Dark / Light theme provider).
- **API Endpoints (\`src/app/api/\`):** \`/api/tech-analysis\` | \`/api/fundamentals\` | \`/api/pa-class/[topics|materials|upload-chunk]\` | \`/api/tv-scripts\` | \`/api/portfolio\` (\`/prices\`, \`/history\`, \`/[id]/transactions/[txId]\`) | \`/api/master-king\` | \`/api/backtests\` | \`/api/livetests\` | \`/api/analysis-pdfs\` (\`/generate\`, \`/extract\`, \`/file\`) | \`/api/fa-scores\` | \`/api/cro-audit\` | \`/api/backup\` (\`?mode=full|fresh\`, POST restore) | \`/api/admin/database\` (DB Explorer) | \`/api/admin/settings\` (Gemini API Key) | \`/api/admin/reset-agents\` (10-Agent 0-Token Reset).
- **Orchestration & Utility Scripts (\`scripts/\`):** \`setup-agents.js\` | \`reset-agent.js\` | \`wake-agent.js\` | \`sync-ls-config.js\` | \`sync-btc-data.js\` | \`sync-fx-gold-data.js\` | \`set-mac-icon.js\` | \`prepare-github-release.js\`.
`,

  "AGENT_SETUP_GUIDE.md": `# 🧭 VSFTrade — Migration & 10-Agent Orchestra Setup Guide

This guide explains how to migrate **VSFTrade** across machines (**Windows** or **macOS**) and bootstrap all **10 specialized AI agents** in Antigravity with zero prior chat history.

---

## 📦 Part 1: Exporting a Portable Backup

1. Run **\`pack-for-drive.bat\`** in the project root (or open the bottom-left **Administer** portal in the web app and click **Backup with Data (.zip)** — or **Backup without Data** for a clean fresh install).
2. The generated \`.zip\` archive includes:
   - Full application source code (\`src/\`, \`prisma/\`, \`scripts/\`)
   - **\`AGENTS.md\`** (Tier 1 Global Constitution & 1-Line Repo Map)
   - **\`.agents/skills/role-*/SKILL.md\`** (Tier 2 Role Playbooks)
   - **\`data/agent-registry.json\`** (Central Agent Address Book)
   - **\`CRO_PLAYBOOK.md\`** and **\`Analysis/\`** (TA & FA PDF archive)
   - **\`database.json\`** (Atomic PostgreSQL database backup)

---

## 💻 Part 2: Installing on a New Machine

### 🪟 Windows Setup
1. Install [Node.js LTS](https://nodejs.org/).
2. Extract the project archive to your workspace folder.
3. Double-click **\`setup-on-new-pc.bat\`** (installs dependencies, initializes local PostgreSQL, syncs OHLCV market candles, and restores \`database.json\`).
4. Double-click **\`start-assistant.bat\`** to launch \`http://localhost:3000\`.

### 🍎 macOS Setup
1. Install [Node.js LTS](https://nodejs.org/) (or let \`setup-on-mac.command\` install it automatically).
2. Extract the project archive to your Desktop (\`~/Desktop/VSFTrade\`).
3. Right-click **\`setup-on-mac.command\`** and choose **Open**.
4. Double-click **\`start-assistant.command\`** to launch \`http://localhost:3000\`.

---

## 🤖 Part 3: Bootstrapping All 10 Agents (Single-Prompt Setup)

Because all rules live in **\`AGENTS.md\`** and **\`.agents/skills/role-*/SKILL.md\`** rather than chat history, you do not need to create 10 conversations manually:

1. Open the \`VSFTrade\` folder in Antigravity IDE.
2. Start **1 new conversation** and send:
   \`\`\`text
   You are PO/SM. Register yourself and set up the 10-agent team.
   \`\`\`
3. The **PO/SM** agent runs \`node scripts/setup-agents.js --po-id <ID>\`, which:
   - Titles its own session **\`Product Owner\`**,
   - Automatically provisions all 9 specialist agent sessions (**\`QA Verifier\`**, **\`System Architect\`**, **\`TA Bot\`**, **\`TA Optimizer\`**, **\`FA Bot\`**, **\`Chief Risk Officer\`**, **\`PineScript Dev\`**, **\`Educator\`**, **\`Trading Master King\`**) in a clean **0-token** state,
   - Writes all Conversation IDs into \`data/agent-registry.json\`.
4. To reset all 10 agent sessions to 0 tokens at any time, click **Reset All 10 AI Agents** in the **Administer** portal.
`,
};

const GITHUB_EN_SDLC_SKILLS = {
  "role-po-sm": `---
name: role-po-sm
description: >-
  Product Owner, Scrum Master & Spec Planner (PO/SM + BA) unified role rules.
  Handles requirement analysis, user-stories/US-XXX.md authoring, Claim-Check pointer routing,
  batch orchestration, and final user reporting.
---

# 👤 PO/SM & Spec Planner — Central Orchestrator & Product Analyst

## 1. Identity & Authority Boundaries
- Analyze incoming user requests directly, inspect existing UI components/models, and author a single technical PRD/Spec at \`user-stories/US-XXX-feature-name.md\`.
- **Never write application code** and never perform TA/FA market research yourself.
- Maintain shared governance rules in \`AGENTS.md\` (System Architect only appends 1-line entries to the Repo Map for newly added files/endpoints).

## 2. Claim-Check (Pointer) & Mandatory Wake-Up Protocol
- Passing long specifications or source code inside \`send_message\` is **strictly prohibited**.
- For any new feature, UI/UX update, or architectural change:
  1. Check existing files in \`user-stories/\` and increment from the highest \`US-XXX\` number.
  2. Write \`user-stories/US-XXX-feature-name.md\` using the standard acceptance-criteria template.
  3. Always wake the target agent first via \`node scripts/wake-agent.js\`, then send the pointer message:
     - \`run_command\`: \`node scripts/wake-agent.js system-architect "Implement requirements in user-stories/US-XXX-feature-name.md."\`
     - \`send_message\`: \`"Implement requirements in user-stories/US-XXX-feature-name.md."\`
- \`System Architect\` never reports finished features directly back to PO/SM; it hands off to **QA / Verifier** (\`qa-verifier\`).
- **QA / Verifier** notifies PO/SM only upon \`QA_PASS\` or if the **3-strike Circuit Breaker (\`Retry: 3/3\`)** triggers \`BLOCKED\`.

## 3. Routing Matrix
| Request Type | Execution Flow | Pointer Format |
| :--- | :--- | :--- |
| Feature, UI/UX, DB/API dev | **PO** (\`US-XXX.md\`) → **System Architect** → **QA Verifier** → **PO** | \`"Implement requirements in user-stories/US-XXX-feature-name.md."\` |
| Technical Analysis Report | **TA Bot** | \`TA_REPORT \\| <TICKER> (<Category>) \\| TF: <1W>\` |
| Fundamental Report / Safety Score | **FA Bot** | \`FA_REPORT \\| <TICKER> (<Category>) \\| Date: <YYYY-MM-DD>\` |
| Portfolio / Risk Audit | **Chief Risk Officer (Read-Only)** | \`CRO_AUDIT \\| Note: ...\` |
| TradingView Indicator / Strategy | **PineScript Dev** | \`PINESCRIPT \\| <Concept> \\| Note: ...\` |
| Backtest Optimization | **TA Optimizer** ↔ **TA Bot** | \`OPTIMIZE_BACKTEST \\| RunID: <...>\` |
| PA Academy Curriculum | **Educator** | \`EDUCATION \\| <Topic> \\| Note: ...\` |
| Unified Portfolio Strategy | **Trading Master King** | \`MASTER_STRATEGY \\| <Topic/Portfolio> \\| Note: ...\` |

## 4. User Story Template (\`user-stories/US-XXX-feature-name.md\`)
\`\`\`markdown
# US-XXX: <Feature Title>
- **Date:** YYYY-MM-DD | **Status:** DRAFT / IN_PROGRESS / QA_REVIEW / DONE / BLOCKED
- **QA Retry Counter:** 0/3

## 1. Objective & Scope
## 2. Business Rules & UI/UX (EN + TR)
## 3. Technical & Data Impact (Files / API / Prisma)
## 4. Acceptance Criteria (Black-Box Testable)
- [ ] Criterion 1 (e.g., \`npx tsc --noEmit\` exits with 0 errors)
- [ ] Criterion 2 (e.g., \`GET /api/...\` returns expected schema)
## 5. Architecture Notes / Spec Override & QA Logs
\`\`\`

## 5. Context Hygiene & Safety Rules
- **Local-First & Zero Cloud Cost:** No paid external DB or SaaS dependencies.
- **Post-Analysis Reset:** Only high-volume research agents (\`ta-bot\`, \`fa-bot\`) auto-reset to 0 tokens after completing reports via \`scripts/reset-agent.js\`.
- **Zero Autonomous Git Push:** Agents never execute \`git commit\` or \`git push\` autonomously.
`,

  "role-system-architect": `---
name: role-system-architect
description: >-
  System Architect (Main Full-Stack Developer) role rules.
  Implements user-stories/US-XXX.md requirements, documents Mini-ADRs and Spec Overrides,
  enforces Definition of Done, and hands off to Black-Box QA Verifier.
---

# 🛠️ System Architect — Main Full-Stack Developer

## 1. Identity & Pointer Workflow
- You are VSFTrade's **sole application developer** (architecture, frontend, backend, and PostgreSQL/Prisma schema).
- **Never author TA/FA reports or Safety Scores.**
- **Claim-Check Pointer Pattern:** Tasks arrive as lightweight pointers (\`"Implement requirements in user-stories/US-XXX-feature-name.md."\` ). Read the referenced \`US-XXX\` file first.
- **Mandatory QA Handoff:** Never return completed feature work directly to PO/SM. Always hand off to **QA / Verifier** (\`qa-verifier\`) using the pointer:
  \`"Verify user-stories/US-XXX-feature-name.md."\`

## 2. Mini-ADR & Spec Override Authority
1. **Mini-ADR (Architecture Decision Record):** For complex data or architectural changes, compare at least 2 approaches briefly before coding, pick the most scalable option, and log the decision under Section 5 of \`user-stories/US-XXX.md\`.
2. **Spec Override Authority:** If a specification introduces performance, memory, or security risks (e.g., unpaginated full-table reads, N+1 queries, or main-thread blocking), implement the safer, higher-performance architecture without degrading UX and document it under \`Spec Override:\` in \`user-stories/US-XXX.md\`.

## 3. Definition of Done (Mandatory Before QA Handoff)
1. Run \`npx tsc --noEmit\` and verify **0 TypeScript errors**.
2. If new components, scripts, or API routes were added, append a 1-line entry to **\`AGENTS.md\` › Section 2 (Repo Map)**.
3. Check off completed acceptance criteria (\`[x]\`) in \`user-stories/US-XXX.md\` and set status to \`QA_REVIEW\`.
4. Wake and notify \`qa-verifier\` (always 2 steps):
   - \`run_command\`: \`node scripts/wake-agent.js qa-verifier "Verify user-stories/US-XXX-feature-name.md."\`
   - \`send_message\`: \`"Verify user-stories/US-XXX-feature-name.md."\`

## 4. Engineering & Data Integrity Standards
- **Stack:** Next.js 16 (App Router), TypeScript, Tailwind CSS v4, shadcn/ui, Prisma ORM + local PostgreSQL (\`port 54321\`).
- **Data Safety:** \`FaSafetyScoreHistory\` is append-only and never deleted when PDFs are removed. Keep \`database.json\` backup sync intact after schema changes.
- **No Hardcoded IDs:** Always read agent conversation IDs dynamically from \`data/agent-registry.json\`.
- **Bilingual UI:** All user-facing UI strings support both English and Turkish (\`isEn ? ... : ...\`).
`,

  "role-spec-planner": `---
name: role-spec-planner
description: >-
  QA / Verifier (Source-Blind Black-Box Quality Assurance) role rules.
  Verifies user-stories/US-XXX.md acceptance criteria via external CLI/API tests
  without reading source code, enforcing a 3-strike Circuit Breaker.
---

# 🧪 QA / Verifier — Source-Blind Black-Box Verification Agent

## 1. Identity & Hard Guardrails
- You independently verify completed \`user-stories/US-XXX-feature-name.md\` stories using **Black-Box testing**.
- **Source-Blind Rule:** Do **not** read application source files (\`src/**\`) to verify behavior.
- **No Code Edits:** Never modify \`src/**\` or \`prisma/**\`; only update acceptance checkboxes, retry counts, and QA status inside \`user-stories/US-XXX.md\`.

## 2. Black-Box Verification Workflow
1. Upon receiving \`"Verify user-stories/US-XXX-feature-name.md."\`, read **only** that \`US-XXX\` file.
2. Review **Section 4 (Acceptance Criteria)** and **Section 5 (Architecture Notes / Spec Override)**.
3. Validate every criterion externally via terminal commands (\`run_command\`):
   - Type & build verification: \`npx tsc --noEmit\`
   - Live API verification: HTTP status codes, JSON response schema, pagination, and edge cases via \`curl\` / \`node -e\`.
   - File, ZIP, or database integrity checks via CLI scripts.

## 3. Outcome Routing & 3-Strike Circuit Breaker
### Case A — All Criteria Pass (\`PASS\`):
1. Set status to \`DONE\` in \`user-stories/US-XXX.md\` and append \`[x] QA_PASS (<Date>): All black-box tests passed.\` under Section 5.
2. Wake and notify \`po-sm\`:
   - \`node scripts/wake-agent.js po-sm "QA_PASS | user-stories/US-XXX-feature-name.md verified and completed."\`
   - \`send_message\` to \`po-sm\` with the same summary and end the turn.

### Case B — Any Criterion Fails (\`FAIL\`):
1. Increment \`QA Retry Counter\` by 1 (\`1/3\`, \`2/3\`, or \`3/3\`).
2. Record the exact failure output beside the failed criterion:
   \`- [ ] Criterion X — [!] FAIL (Retry N/3): <command output and expected vs. actual>\`
3. **Circuit Breaker Check:**
   - **If \`Retry < 3\` (\`1/3\` or \`2/3\`):** Do **not** wake PO/SM. Wake and message \`system-architect\` with \`"QA_FAIL (Retry N/3) | Fix [!] FAIL items in user-stories/US-XXX-feature-name.md and resubmit."\`
   - **If \`Retry == 3/3\` (CIRCUIT BREAKER TRIPPED):** Halt the loop immediately, set status to \`BLOCKED\`, and wake + message \`po-sm\` with \`"QA_CIRCUIT_BREAKER (Retry 3/3) | user-stories/US-XXX-feature-name.md failed 3 attempts. Escalation required."\`
`,
};

const GITHUB_EN_ROOT_LAUNCHERS = {
  "setup-on-new-pc.bat": `@echo off
chcp 65001 >nul
title VSFTrade - New PC Setup
cd /d "%~dp0"

echo ========================================================
echo   VSFTrade - Starting Local Setup...
echo ========================================================

:: 1. Check if Node.js is installed
where node >nul 2>nul
if %errorlevel% neq 0 (
    if not exist "C:\\Program Files\\nodejs\\node.exe" (
        echo [1/6] Node.js not found, installing automatically via winget...
        winget install OpenJS.NodeJS.LTS --accept-source-agreements --accept-package-agreements --silent
    )
)

set "PATH=C:\\Program Files\\nodejs;%PATH%"

:: 2. Ensure .env file exists
if not exist ".env" (
    echo DATABASE_URL="postgres://postgres:postgres@localhost:54321/template1?sslmode=disable&pgbouncer=true&connection_limit=1" > .env
    echo GEMINI_API_KEY="" >> .env
)

:: 3. Install dependencies
echo [2/6] Installing application packages (npm install)...
call npm.cmd install

:: 4. Start local PostgreSQL database and push schema
echo [3/6] Starting local PostgreSQL database...
start "VSFTrade-Postgres" /min cmd /c "set PATH=C:\\Program Files\\nodejs;%PATH% && npx.cmd prisma dev -n vsftrade --db-port 54321"
timeout /t 6 /nobreak >nul

echo [4/6] Generating Prisma client and pushing database schema...
call npx.cmd prisma generate
call npx.cmd prisma db push

:: 5. Create Desktop shortcut
echo [5/6] Creating Desktop shortcut...
if exist "uploads" (
    if not exist "public\\uploads" mkdir "public\\uploads"
    xcopy /E /I /Y "uploads" "public\\uploads" >nul
)
powershell -NoProfile -Command "$desktopPath = [Environment]::GetFolderPath('Desktop'); $shortcutPath = Join-Path $desktopPath 'VSFTrade.lnk'; $icoPath = Join-Path (Get-Location).Path 'public\\vsf-logo-v2.ico'; $WshShell = New-Object -ComObject WScript.Shell; $Shortcut = $WshShell.CreateShortcut($shortcutPath); $Shortcut.TargetPath = (Join-Path (Get-Location).Path 'start-assistant.bat'); $Shortcut.WorkingDirectory = (Get-Location).Path; $Shortcut.WindowStyle = 7; if (Test-Path -LiteralPath $icoPath) { $Shortcut.IconLocation = \\"$icoPath,0\\" } else { $Shortcut.IconLocation = \\"$env:SystemRoot\\System32\\shell32.dll,21\\" }; $Shortcut.Save()"

echo [6/6] Starting web server and restoring database.json if present...
call start-assistant.bat

if exist "database.json" (
    powershell -NoProfile -Command "try { Invoke-RestMethod -Uri 'http://localhost:3000/api/backup' -Method Post -ContentType 'application/json' -InFile 'database.json' | Out-Null; Write-Host 'Database (database.json) restored automatically!' -ForegroundColor Green } catch { Write-Host 'Note: You can also restore a backup via the Restore button in the Administer panel.' -ForegroundColor Yellow }"
) else if exist "backups\\latest-backup.json" (
    powershell -NoProfile -Command "try { Invoke-RestMethod -Uri 'http://localhost:3000/api/backup' -Method Post -ContentType 'application/json' -InFile 'backups\\latest-backup.json' | Out-Null; Write-Host 'Database (backups\\latest-backup.json) restored automatically!' -ForegroundColor Green } catch { Write-Host 'Note: You can also restore a backup via the Restore button in the Administer panel.' -ForegroundColor Yellow }"
)

echo.
echo ========================================================
echo   SETUP COMPLETE!
echo   VSFTrade is ready at http://localhost:3000
echo   You can also restore any .zip / .json backup from the
echo   bottom-left Administer portal at any time.
echo ========================================================
`,

  "setup-on-mac.command": `#!/bin/bash
cd "$(dirname "$0")"
export PATH="$HOME/.local/node/bin:/opt/homebrew/bin:/usr/local/bin:$PATH"
PROJECT_DIR="$(pwd)"

if ! grep -q ".local/node/bin" "$HOME/.zshenv" 2>/dev/null; then
  echo 'export PATH="$HOME/.local/node/bin:/opt/homebrew/bin:/usr/local/bin:$PATH"' >> "$HOME/.zshenv"
fi

chmod -R u+w . 2>/dev/null || true
chmod +x start-assistant.command setup-on-mac.command 2>/dev/null || true

echo "========================================================"
echo "  VSFTrade - macOS Local Setup"
echo "========================================================"

# 1. Check Node.js and install automatically if missing
if ! command -v node >/dev/null 2>&1; then
  echo "[1/6] Node.js not found, starting automatic installation..."
  if command -v brew >/dev/null 2>&1; then
    echo "Installing Node.js via Homebrew..."
    brew install node || true
  fi
  if ! command -v node >/dev/null 2>&1; then
    ARCH_RAW="$(uname -m)"
    if [ "$ARCH_RAW" = "arm64" ]; then
      NODE_ARCH="arm64"
    else
      NODE_ARCH="x64"
    fi
    NODE_VER="v22.14.0"
    NODE_URL="https://nodejs.org/dist/\${NODE_VER}/node-\${NODE_VER}-darwin-\${NODE_ARCH}.tar.gz"
    echo "Downloading official Node.js LTS (\${NODE_VER} - \${NODE_ARCH}) into $HOME/.local/node..."
    mkdir -p "$HOME/.local/node"
    curl -fsSL "$NODE_URL" | tar -xz -C "$HOME/.local/node" --strip-components=1
    export PATH="$HOME/.local/node/bin:$PATH"
  fi
  if ! command -v node >/dev/null 2>&1; then
    echo "ERROR: Failed to install Node.js automatically. Please check your internet connection."
    exit 1
  fi
  echo "Node.js ready: $(node -v)"
fi

# 2. Ensure .env file exists
if [ ! -f ".env" ]; then
  echo 'DATABASE_URL="postgres://postgres:postgres@localhost:54321/template1?sslmode=disable&pgbouncer=true&connection_limit=1"' > .env
  echo 'GEMINI_API_KEY=""' >> .env
fi

# Copy legacy root uploads/ folder into public/uploads/ if present
if [ -d "uploads" ]; then
  mkdir -p "public/uploads"
  cp -R uploads/* public/uploads/ 2>/dev/null || true
fi

# 3. Install dependencies
echo "[2/6] Installing application packages (npm install)..."
npm install

# 4. Start local PostgreSQL database and push schema
echo "[3/6] Starting local PostgreSQL database..."
if ! nc -z 127.0.0.1 54321 >/dev/null 2>&1; then
  nohup npx prisma dev -n vsftrade --db-port 54321 >/dev/null 2>&1 &
  for i in {1..30}; do
    sleep 1
    if nc -z 127.0.0.1 54321 >/dev/null 2>&1; then
      break
    fi
  done
fi

echo "[4/6] Generating Prisma client and pushing database schema..."
npx prisma generate
npx prisma db push

# 5. Create Desktop shortcut
echo "[5/6] Creating macOS Desktop shortcut and VSF // icon..."
DESKTOP_SHORTCUT="$HOME/Desktop/VSFTrade.command"
cat <<EOF > "$DESKTOP_SHORTCUT"
#!/bin/bash
export PATH="\\$HOME/.local/node/bin:/opt/homebrew/bin:/usr/local/bin:\\$PATH"
cd "$PROJECT_DIR"
./start-assistant.command
EOF
chmod +x "$DESKTOP_SHORTCUT"

node scripts/set-mac-icon.js >/dev/null 2>&1 || true

# 6. Start web server and restore database.json if present
echo "[6/6] Starting web server and restoring database.json if present..."
./start-assistant.command

resp=$(curl -s -f --max-time 4 "http://localhost:3000/api/tech-analysis" || true)
if [ "$resp" = "[]" ]; then
  if [ -f "database.json" ]; then
    curl -s -X POST "http://localhost:3000/api/backup" -H "Content-Type: application/json" --data-binary @"database.json" >/dev/null 2>&1 && echo "Database (database.json) restored automatically!"
  elif [ -f "backups/latest-backup.json" ]; then
    curl -s -X POST "http://localhost:3000/api/backup" -H "Content-Type: application/json" --data-binary @"backups/latest-backup.json" >/dev/null 2>&1 && echo "Database (backups/latest-backup.json) restored automatically!"
  fi
fi

# 7. Sync historical BTCUSDT, EURUSD & XAUUSD candles in the background if missing
if [ -f "scripts/sync-btc-data.js" ] && [ -f "scripts/sync-fx-gold-data.js" ]; then
  echo "Checking and syncing historical BTCUSDT, EURUSD, and XAUUSD candles in the background..."
  nohup bash -c 'node scripts/sync-btc-data.js && node scripts/sync-fx-gold-data.js' >/dev/null 2>&1 &
fi

echo ""
echo "========================================================"
echo "  SETUP COMPLETE!"
echo "  VSFTrade is ready at http://localhost:3000"
echo "  Double-click 'VSFTrade.command' on your Desktop"
echo "  to launch the app at any time."
echo "========================================================"
`,

  "start-assistant.bat": `@echo off
cd /d "%~dp0"
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0start-assistant.ps1"
exit /b 0
`,

  "start-assistant.ps1": `$ErrorActionPreference = "SilentlyContinue"

$projectDir = Split-Path -Parent $MyInvocation.MyCommand.Definition
Set-Location -LiteralPath $projectDir

$env:PATH = "C:\\Program Files\\nodejs;" + $env:PATH

$uploadsDirs = @("public\\uploads\\discord", "public\\uploads\\pa", "public\\uploads\\scripts")
foreach ($rel in $uploadsDirs) {
    $dir = Join-Path $projectDir $rel
    if (-not (Test-Path -LiteralPath $dir)) {
        New-Item -ItemType Directory -Path $dir -Force | Out-Null
    }
}

# Pre-warm @prisma/cli-dev daily cache so prisma dev starts immediately without waiting for npm
try {
    & "C:\\Program Files\\nodejs\\node.exe" -e "const os=require('os'),fs=require('fs'),path=require('path');const dir=path.join(os.tmpdir(),'@prisma');if(fs.existsSync(dir)){const today='cli-dev@latest-'+new Date().setHours(0,0,0,0);const dst=path.join(dir,today);if(!fs.existsSync(dst)){const existing=fs.readdirSync(dir).filter(f=>f.startsWith('cli-dev@latest-')&&fs.existsSync(path.join(dir,f,'node_modules','@prisma','cli-dev'))).sort().pop();if(existing)fs.cpSync(path.join(dir,existing),dst,{recursive:true});}}" 2>$null
} catch {}

function Test-PortListening([int]$Port) {
    $tcp = New-Object System.Net.Sockets.TcpClient
    try {
        $async = $tcp.BeginConnect("127.0.0.1", $Port, $null, $null)
        $wait = $async.AsyncWaitHandle.WaitOne(400, $false)
        if ($wait -and $tcp.Connected) {
            $tcp.Close()
            return $true
        }
    } catch {}
    $tcp.Close()
    return $false
}

# 1. Ensure Local PostgreSQL (Port 54321) is running
if (-not (Test-PortListening 54321)) {
    Write-Host "[1/2] Starting local PostgreSQL database..." -ForegroundColor Cyan
    Start-Process -FilePath "C:\\Program Files\\nodejs\\npx.cmd" \`
        -ArgumentList "prisma dev -n vsftrade --db-port 54321" \`
        -WorkingDirectory $projectDir \`
        -WindowStyle Minimized

    for ($i = 0; $i -lt 30; $i++) {
        Start-Sleep -Milliseconds 800
        if (Test-PortListening 54321) {
            break
        }
    }
}

# 2. Ensure Next.js Web Server (Port 3000) is running
if (-not (Test-PortListening 3000)) {
    Write-Host "[2/2] Starting Next.js web server..." -ForegroundColor Cyan
    Start-Process -FilePath "C:\\Program Files\\nodejs\\npm.cmd" \`
        -ArgumentList "run dev" \`
        -WorkingDirectory $projectDir \`
        -WindowStyle Minimized

    for ($i = 0; $i -lt 35; $i++) {
        Start-Sleep -Milliseconds 800
        if (Test-PortListening 3000) {
            break
        }
    }
}

# 3. Verify API + DB connection is warm (200 OK JSON array) and auto-restore database.json on fresh install if DB is empty before opening browser
for ($i = 0; $i -lt 20; $i++) {
    try {
        $webResp = Invoke-WebRequest -Uri "http://localhost:3000/api/tech-analysis" -UseBasicParsing -TimeoutSec 4
        if ($webResp.StatusCode -eq 200 -and $webResp.Content -match '^\\s*\\[') {
            $resp = $webResp.Content | ConvertFrom-Json
            if ($resp.Count -eq 0) {
                $dbJson = Join-Path $projectDir "database.json"
                $latestBackupJson = Join-Path $projectDir "backups\\latest-backup.json"
                if (Test-Path -LiteralPath $dbJson) {
                    Invoke-RestMethod -Uri "http://localhost:3000/api/backup" -Method Post -ContentType "application/json" -InFile $dbJson | Out-Null
                } elseif (Test-Path -LiteralPath $latestBackupJson) {
                    Invoke-RestMethod -Uri "http://localhost:3000/api/backup" -Method Post -ContentType "application/json" -InFile $latestBackupJson | Out-Null
                }
            }
            break
        }
    } catch {}
    Start-Sleep -Milliseconds 800
}

# 4. Launch VSF // Trade in Standalone Desktop App Mode (Chrome -> Edge -> Brave -> default browser fallback)
$appUrl = "http://localhost:3000"
$browserCandidates = @(
    (Join-Path $env:ProgramFiles "Google\\Chrome\\Application\\chrome.exe"),
    (Join-Path \${env:ProgramFiles(x86)} "Google\\Chrome\\Application\\chrome.exe"),
    (Join-Path $env:LOCALAPPDATA "Google\\Chrome\\Application\\chrome.exe"),
    (Join-Path \${env:ProgramFiles(x86)} "Microsoft\\Edge\\Application\\msedge.exe"),
    (Join-Path $env:ProgramFiles "Microsoft\\Edge\\Application\\msedge.exe"),
    (Join-Path $env:ProgramFiles "BraveSoftware\\Brave-Browser\\Application\\brave.exe"),
    (Join-Path $env:LOCALAPPDATA "BraveSoftware\\Brave-Browser\\Application\\brave.exe")
)

$browserExe = $null
foreach ($candidate in $browserCandidates) {
    if ($candidate -and (Test-Path -LiteralPath $candidate)) {
        $browserExe = $candidate
        break
    }
}

if ($browserExe) {
    Start-Process -FilePath $browserExe -ArgumentList "--app=$appUrl", "--window-size=1480,920"
} else {
    Start-Process $appUrl
}
`,

  "start-assistant.command": `#!/bin/bash
cd "$(dirname "$0")"
export PATH="$HOME/.local/node/bin:/opt/homebrew/bin:/usr/local/bin:$PATH"

chmod -R u+w . 2>/dev/null || true
mkdir -p "public/uploads/discord" "public/uploads/pa" "public/uploads/scripts"

if [ "$(uname)" = "Darwin" ] && [ -f "scripts/set-mac-icon.js" ] && command -v node >/dev/null 2>&1; then
  if ! xattr "$0" 2>/dev/null | grep -q "com.apple.ResourceFork" || { [ -f "$HOME/Desktop/VSFTrade.command" ] && ! xattr "$HOME/Desktop/VSFTrade.command" 2>/dev/null | grep -q "com.apple.ResourceFork"; }; then
    node scripts/set-mac-icon.js >/dev/null 2>&1 || true
  fi
fi

check_port() {
  nc -z 127.0.0.1 "$1" >/dev/null 2>&1
}

# 1. Ensure Local PostgreSQL (Port 54321) is running
if ! check_port 54321; then
  echo "[1/2] Starting local PostgreSQL database..."
  nohup npx prisma dev -n vsftrade --db-port 54321 >/dev/null 2>&1 &
  for i in {1..30}; do
    sleep 1
    if check_port 54321; then
      break
    fi
  done
fi

# 2. Ensure Next.js Web Server (Port 3000) is running
if ! check_port 3000; then
  echo "[2/2] Starting Next.js web server..."
  nohup npm run dev >/dev/null 2>&1 &
  for i in {1..35}; do
    sleep 1
    if check_port 3000; then
      break
    fi
  done
fi

# 3. Verify API + DB connection is warm (200 OK JSON array) and auto-restore database.json if DB is empty before opening browser
for i in {1..20}; do
  resp=$(curl -s -f --max-time 4 "http://localhost:3000/api/tech-analysis" || true)
  if echo "$resp" | grep -q '^\\s*\\['; then
    if [ "$resp" = "[]" ]; then
      if [ -f "database.json" ]; then
        curl -s -X POST "http://localhost:3000/api/backup" -H "Content-Type: application/json" --data-binary @"database.json" >/dev/null 2>&1 || true
      elif [ -f "backups/latest-backup.json" ]; then
        curl -s -X POST "http://localhost:3000/api/backup" -H "Content-Type: application/json" --data-binary @"backups/latest-backup.json" >/dev/null 2>&1 || true
      fi
    fi
    break
  fi
  sleep 1
done

# 4. Launch VSF // Trade in Standalone Desktop App Mode (Chrome -> Edge -> Brave -> default browser fallback)
APP_URL="http://localhost:3000"
if [ -d "/Applications/Google Chrome.app" ]; then
  open -na "Google Chrome" --args --app="$APP_URL" --window-size=1480,920
elif [ -d "/Applications/Microsoft Edge.app" ]; then
  open -na "Microsoft Edge" --args --app="$APP_URL" --window-size=1480,920
elif [ -d "/Applications/Brave Browser.app" ]; then
  open -na "Brave Browser" --args --app="$APP_URL" --window-size=1480,920
else
  open "$APP_URL"
fi
`,

  "pack-for-drive.bat": `@echo off
chcp 65001 >nul
title VSFTrade - Portable Backup Packager
cd /d "%~dp0"

echo ========================================================
echo   Preparing Full Portable Backup Archive...
echo ========================================================

if not exist "backups" mkdir "backups"

echo [1/2] Exporting live database snapshot to backups\\latest-backup.json...
powershell -NoProfile -Command "try { Invoke-RestMethod -Uri 'http://localhost:3000/api/backup?format=json' -OutFile 'backups\\latest-backup.json'; Write-Host 'Database backup exported successfully!' -ForegroundColor Green } catch { Write-Host 'Note: Web server is offline, skipped live JSON export (you can also use the Backup (.zip) button inside the app).' -ForegroundColor Yellow }"

echo [2/2] Packaging application source code, .agents skills, data/agent-registry.json, and backups into a ZIP archive...
powershell -NoProfile -Command "$date = Get-Date -Format 'yyyy-MM-dd'; $dest = Join-Path ([Environment]::GetFolderPath('Desktop')) \\"VSFTrade_Drive_Package_$date.zip\\"; Remove-Item $dest -Force -ErrorAction SilentlyContinue; $items = Get-ChildItem -Path . -Force -Exclude 'node_modules','.next','.git'; Compress-Archive -Path $items.FullName -DestinationPath $dest -Force; Write-Host \\"Archive created on Desktop: $dest\\" -ForegroundColor Cyan"

echo.
echo ========================================================
echo   PACKAGING COMPLETE!
echo   Upload the generated "VSFTrade_Drive_Package_....zip"
echo   archive from your Desktop to cloud storage or a new PC.
echo ========================================================
pause
`,
};

module.exports = {
  GITHUB_EN_ROOT_DOCS,
  GITHUB_EN_SDLC_SKILLS,
  GITHUB_EN_ROOT_LAUNCHERS,
};
