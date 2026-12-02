# 🧭 VSFTrade — Migration & 10-Agent Orchestra Setup Guide

This guide explains how to migrate **VSFTrade** across machines (**Windows** or **macOS**) and bootstrap all **10 specialized AI agents** in Antigravity with zero prior chat history.

---

## 📦 Part 1: Exporting a Portable Backup

1. Run **`pack-for-drive.bat`** in the project root (or open the bottom-left **Administer** portal in the web app and click **Backup with Data (.zip)** — or **Backup without Data** for a clean fresh install).
2. The generated `.zip` archive includes:
   - Full application source code (`src/`, `prisma/`, `scripts/`)
   - **`AGENTS.md`** (Tier 1 Global Constitution & 1-Line Repo Map)
   - **`.agents/skills/role-*/SKILL.md`** (Tier 2 Role Playbooks)
   - **`data/agent-registry.json`** (Central Agent Address Book)
   - **`CRO_PLAYBOOK.md`** and **`Analysis/`** (TA & FA PDF archive)
   - **`database.json`** (Atomic PostgreSQL database backup)

---

## 💻 Part 2: Installing on a New Machine

### 🪟 Windows Setup
1. Install [Node.js LTS](https://nodejs.org/).
2. Extract the project archive to your workspace folder.
3. Double-click **`setup-on-new-pc.bat`** (installs dependencies, initializes local PostgreSQL, syncs OHLCV market candles, and restores `database.json`).
4. Double-click **`start-assistant.bat`** to launch `http://localhost:3000`.

### 🍎 macOS Setup
1. Install [Node.js LTS](https://nodejs.org/) (or let `setup-on-mac.command` install it automatically).
2. Extract the project archive to your Desktop (`~/Desktop/VSFTrade`).
3. Right-click **`setup-on-mac.command`** and choose **Open**.
4. Double-click **`start-assistant.command`** to launch `http://localhost:3000`.

---

## 🤖 Part 3: Bootstrapping All 10 Agents (Single-Prompt Setup)

Because all rules live in **`AGENTS.md`** and **`.agents/skills/role-*/SKILL.md`** rather than chat history, you do not need to create 10 conversations manually:

1. Open the `VSFTrade` folder in Antigravity IDE.
2. Start **1 new conversation** and send:
   ```text
   You are PO/SM. Register yourself and set up the 10-agent team.
   ```
3. The **PO/SM** agent runs `node scripts/setup-agents.js --po-id <ID>`, which:
   - Titles its own session **`Product Owner`**,
   - Automatically provisions all 9 specialist agent sessions (**`QA Verifier`**, **`System Architect`**, **`TA Bot`**, **`TA Optimizer`**, **`FA Bot`**, **`Chief Risk Officer`**, **`PineScript Dev`**, **`Educator`**, **`Trading Master King`**) in a clean **0-token** state,
   - Writes all Conversation IDs into `data/agent-registry.json`.
4. To reset all 10 agent sessions to 0 tokens at any time, click **Reset All 10 AI Agents** in the **Administer** portal.
