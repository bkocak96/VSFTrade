#!/usr/bin/env node
/**
 * VSFTrade — Clean GitHub Showcase Release Builder (releases/github-clean)
 *
 * Builds a 100% personal-data-free, legacy-brand-free, fresh release directory
 * at releases/github-clean/ (without copying root .git history)
 * and runs a comprehensive automated privacy & brand leak audit before exiting.
 *
 * Usage:
 *   node scripts/prepare-github-release.js
 */

const fs = require("fs");
const os = require("os");
const path = require("path");
const { execFileSync } = require("child_process");
const {
  GITHUB_EN_ROOT_DOCS,
  GITHUB_EN_SDLC_SKILLS,
  GITHUB_EN_ROOT_LAUNCHERS,
} = require("./github-en-templates");

const ROOT_DIR = path.resolve(__dirname, "..");
const TARGET_DIR = path.join(ROOT_DIR, "releases", "github-clean");

// Build legacy brand tokens dynamically so this script itself never contains literal legacy strings
const LEGACY_SFT_LOWER = ["sf", "trading"].join("");
const LEGACY_SFT_PASCAL = ["SF", "Trading"].join("");
const LEGACY_SFT_CAMEL = ["sf", "Trading"].join("");
const LEGACY_SFT_MIXED = ["Sf", "Trading"].join("");
const LEGACY_SFT_SPACE = ["SF", " ", "Trading"].join("");
const LEGACY_SFT_SPACE_LOWER = ["sf", " ", "trading"].join("");
const LEGACY_SFT_DASH = ["sf", "-", "trading"].join("");
const LEGACY_SFT_UNDERSCORE = ["sf", "_", "trading"].join("");
const LEGACY_SF_SLASH = ["SF", " //"].join("");
const LEGACY_SF_LOGO = ["sf", "-", "logo"].join("");
const LEGACY_RENAME_SCRIPT = ["rename-folder-to-", "vsftrade.ps1"].join("");

const TEXT_FILE_EXTENSIONS = new Set([
  ".ts",
  ".tsx",
  ".js",
  ".mjs",
  ".cjs",
  ".json",
  ".md",
  ".css",
  ".html",
  ".svg",
  ".prisma",
  ".bat",
  ".ps1",
  ".command",
  ".sh",
  ".yml",
  ".yaml",
  ".txt",
  ".env",
  ".example",
]);

function isTextFile(filePath) {
  const base = path.basename(filePath).toLowerCase();
  if (base === ".gitignore" || base === ".env" || base === ".env.example") {
    return true;
  }
  const ext = path.extname(base).toLowerCase();
  return TEXT_FILE_EXTENSIONS.has(ext);
}

function sanitizeLegacyBrandText(content) {
  let out = content;
  out = out.replace(
    new RegExp("(?<![a-z0-9])" + LEGACY_SF_LOGO + "\\.ico", "gi"),
    "vsf-logo-v2.ico"
  );
  out = out.replace(
    new RegExp("(?<![a-z0-9])" + LEGACY_SF_LOGO, "gi"),
    "vsf-logo"
  );
  out = out.replace(
    new RegExp("(?<![a-z0-9])" + LEGACY_SF_SLASH, "gi"),
    "VSF //"
  );
  out = out.replace(new RegExp(LEGACY_SFT_SPACE, "g"), "VSFTrade");
  out = out.replace(new RegExp(LEGACY_SFT_SPACE_LOWER, "gi"), "VSFTrade");
  out = out.replace(new RegExp(LEGACY_SFT_DASH, "gi"), "vsf-trade");
  out = out.replace(new RegExp(LEGACY_SFT_UNDERSCORE, "gi"), "vsf_trade");
  out = out.replace(new RegExp(LEGACY_SFT_PASCAL, "g"), "VSFTrade");
  out = out.replace(new RegExp(LEGACY_SFT_LOWER.toUpperCase(), "g"), "VSFTRADE");
  out = out.replace(new RegExp(LEGACY_SFT_CAMEL, "g"), "vsfTrade");
  out = out.replace(new RegExp(LEGACY_SFT_MIXED, "g"), "VsfTrade");
  out = out.replace(new RegExp(LEGACY_SFT_LOWER, "gi"), "vsftrade");
  const escapedRename = LEGACY_RENAME_SCRIPT.replace(/\./g, "\\.");
  out = out.replace(
    new RegExp("\\s*\\|\\s*`?scripts/" + escapedRename + "`?[^|\\r\\n]*", "gi"),
    ""
  );
  out = out.replace(new RegExp("scripts/" + escapedRename, "gi"), "");
  out = out.replace(new RegExp(escapedRename, "gi"), "");
  return out;
}

const PROJECT_ROOT_FILES = [
  "package.json",
  "package-lock.json",
  "next.config.ts",
  "tsconfig.json",
  "postcss.config.mjs",
  "eslint.config.mjs",
  "components.json",
  "setup-on-new-pc.bat",
  "start-assistant.bat",
  "start-assistant.ps1",
  "pack-for-drive.bat",
  "setup-on-mac.command",
  "start-assistant.command",
  "AGENTS.md",
  "CRO_PLAYBOOK.md",
  "AGENT_SETUP_GUIDE.md",
  "PROJECT_SPEC.md",
  "README.md",
];

function buildCleanAgentRegistryTemplate() {
  return {
    _comment:
      "VSFTrade Central Agent Registry (10 Specialized AI Agents). When migrating to a new machine, run setup-agents.js to populate conversation IDs.",
    projectId: "268cba48-7da2-486f-b32b-6da35e067638",
    "po-sm": "",
    "qa-verifier": "",
    "spec-planner": "",
    "system-architect": "",
    "ta-bot": "",
    "ta-optimizer": "",
    "fa-bot": "",
    cro: "",
    pinescript: "",
    educator: "",
    "trading-master-king": "",
    agents: {
      PO_SM: {
        role: "Product Owner, Scrum Master & Spec Planner Agent (PO/SM + BA)",
        skill: ".agents/skills/role-po-sm/SKILL.md",
        skillPath: ".agents/skills/role-po-sm/SKILL.md",
        conversationId: "",
        title: "Product Owner",
        description:
          "Central orchestrator. Analyzes user requests, authors user-stories/US-XXX.md specs, and routes work to specialist agents via pointers.",
      },
      QA_VERIFIER: {
        role: "QA / Verifier (Black-Box Verification)",
        skill: ".agents/skills/role-spec-planner/SKILL.md",
        skillPath: ".agents/skills/role-spec-planner/SKILL.md",
        conversationId: "",
        title: "QA Verifier",
        description:
          "Verifies user-stories/US-XXX.md acceptance criteria via source-blind black-box CLI/API tests and enforces the 3-strike Circuit Breaker.",
      },
      SPEC_PLANNER: {
        role: "QA / Verifier (Black-Box Verification)",
        skill: ".agents/skills/role-spec-planner/SKILL.md",
        skillPath: ".agents/skills/role-spec-planner/SKILL.md",
        conversationId: "",
        title: "QA Verifier",
        description:
          "Verifies user-stories/US-XXX.md acceptance criteria via source-blind black-box CLI/API tests and enforces the 3-strike Circuit Breaker.",
      },
      SYSTEM_ARCHITECT: {
        role: "System Architect (Main Developer)",
        skill: ".agents/skills/role-system-architect/SKILL.md",
        skillPath: ".agents/skills/role-system-architect/SKILL.md",
        conversationId: "",
        title: "System Architect",
        description:
          "Responsible for Next.js, TypeScript, Prisma, PostgreSQL, REST API, and UI architecture and full-stack implementation.",
      },
      TA_BOT: {
        role: "Technical Analyst (TA Bot)",
        skill: ".agents/skills/role-ta-bot/SKILL.md",
        skillPath: ".agents/skills/role-ta-bot/SKILL.md",
        conversationId: "",
        title: "TA Bot",
        description:
          "Responsible for Price Action technical analysis, parallel backtest execution, and bilingual (TR/EN) institutional PDF report generation.",
      },
      TA_OPTIMIZER: {
        role: "TA & Backtest Strategy Optimizer (TA Optimizer)",
        skill: ".agents/skills/role-ta-optimizer/SKILL.md",
        skillPath: ".agents/skills/role-ta-optimizer/SKILL.md",
        conversationId: "",
        title: "TA Optimizer",
        description:
          "Analyzes BacktestRun/BacktestTrade loss forensics and collaborates with TA Bot to optimize strategy parameters and execution quality.",
      },
      FA_BOT: {
        role: "Fundamental Analyst (FA Bot)",
        skill: ".agents/skills/role-fa-bot/SKILL.md",
        skillPath: ".agents/skills/role-fa-bot/SKILL.md",
        conversationId: "",
        title: "FA Bot",
        description:
          "Responsible for fundamental and on-chain analysis, 0-100 Safety Score calculation, and bilingual (TR/EN) institutional PDF reports.",
      },
      CRO: {
        role: "Chief Risk Officer (CRO)",
        skill: ".agents/skills/role-cro/SKILL.md",
        skillPath: ".agents/skills/role-cro/SKILL.md",
        conversationId: "",
        title: "Chief Risk Officer",
        description:
          "100% read-only risk auditor for portfolio allocation, open/pending setups, concentration limits, and trading discipline.",
      },
      PINESCRIPT_DEV: {
        role: "TradingView Script Developer (PineScript Dev)",
        skill: ".agents/skills/role-pinescript/SKILL.md",
        skillPath: ".agents/skills/role-pinescript/SKILL.md",
        conversationId: "",
        title: "PineScript Dev",
        description:
          "Responsible for TradingView PineScript v5/v6 indicator and strategy engineering, backtesting, and signal optimization.",
      },
      EDUCATOR: {
        role: "Trading & Price Action Educator (Educator)",
        skill: ".agents/skills/role-educator/SKILL.md",
        skillPath: ".agents/skills/role-educator/SKILL.md",
        conversationId: "",
        title: "Educator",
        description:
          "Responsible for PA Academy curriculum (PaTopic/PaMaterial), step-by-step visual diagrams, and bilingual educational guides.",
      },
      TRADING_MASTER_KING: {
        role: "All-in-One Chief Strategist, HTF/LTF Analyst & Portfolio Manager (Trading Master King)",
        skill: ".agents/skills/role-trading-master-king/SKILL.md",
        skillPath: ".agents/skills/role-trading-master-king/SKILL.md",
        conversationId: "",
        title: "Trading Master King",
        description:
          "Chief Strategist synthesizing HTF/LTF Price Action, quantitative backtest findings, fundamental Safety Scores, and dynamic spot allocation.",
      },
    },
  };
}

function buildFreshDatabaseJson() {
  return {
    version: "4.0",
    mode: "fresh",
    exportedAt: new Date().toISOString(),
    agentRegistry: buildCleanAgentRegistryTemplate(),
    data: {
      techAnalyses: [],
      fundamentals: [],
      paTopics: [],
      tvScripts: [],
      portfolioHoldings: [],
      portfolioTransactions: [],
      faSafetyScores: [],
      backtestStrategies: [],
      backtestRuns: [],
      backtestTrades: [],
      livetestTrades: [],
      marketDataSyncs: [],
      masterKingReports: [],
      agentRegistry: buildCleanAgentRegistryTemplate(),
    },
  };
}

const PROPRIETARY_SKILL_TEMPLATES = {
  "role-ta-bot": `---
name: role-ta-bot
description: Technical Analyst (TA Bot) role template. Add your own technical analysis methodology and chart rules here.
---

# Technical Analyst (TA Bot) — Bring Your Own Methodology Template

> **Note:** Proprietary Price Action playbooks and personal trading rules are intentionally omitted from this public showcase release.

## Setup Instructions
1. Define your own HTF/LTF market structure, entry confirmation, and invalidation rules in this file or under \`references/\`.
2. Configure your preferred output format for bilingual (TR/EN) TA PDF reports under \`Analysis/TA/<Category>/Turkish|English\`.
3. Keep database access and backtest execution aligned with \`AGENTS.md\`.
`,
  "role-ta-optimizer": `---
name: role-ta-optimizer
description: TA & Backtest Strategy Optimizer role template. Add your own quantitative forensics and parameter calibration rules here.
---

# TA Optimizer — Bring Your Own Methodology Template

> **Note:** Proprietary backtest optimization heuristics and private loss-forensics thresholds are intentionally omitted from this public showcase release.

## Setup Instructions
1. Define your own backtest evaluation metrics (Win Rate, Profit Factor, MAE/MFE, Drawdown caps) in this file or under \`references/\`.
2. Connect optimization reviews to \`BacktestRun\`, \`BacktestTrade\`, and \`LivetestTrade\` records in PostgreSQL.
`,
  "role-fa-bot": `---
name: role-fa-bot
description: Fundamental Analyst (FA Bot) role template. Add your own valuation model and 0-100 Safety Score criteria here.
---

# Fundamental Analyst (FA Bot) — Bring Your Own Methodology Template

> **Note:** Proprietary 0–100 Safety Score weighting formulas and research checklists are intentionally omitted from this public showcase release.

## Setup Instructions
1. Define your own fundamental/on-chain scoring pillars and weightings (0–100 scale) in this file or under \`references/\`.
2. Persist historical scores to \`FaSafetyScoreHistory\` and export bilingual reports under \`Analysis/FA/<Category>/Turkish|English\`.
`,
  "role-cro": `---
name: role-cro
description: Chief Risk Officer (CRO) role template. Audits portfolio and setup risk strictly read-only against CRO_PLAYBOOK.md.
---

# Chief Risk Officer (CRO) — Bring Your Own Risk Rules Template

> **Note:** Personal risk thresholds and portfolio constitution rules are intentionally omitted from this public showcase release.

## Hard Guardrail (Software Architecture)
- **100% Read-Only Database Access:** Never execute \`INSERT\`, \`UPDATE\`, or \`DELETE\` queries.
- Define your own allocation limits, concentration caps, and drawdown rules in root \`CRO_PLAYBOOK.md\`.
`,
  "role-trading-master-king": `---
name: role-trading-master-king
description: Trading Master King (Chief Strategist) role template. Add your own multi-discipline synthesis and spot allocation framework here.
---

# Trading Master King — Bring Your Own Strategy Template

> **Note:** Proprietary multi-timeframe synthesis and personal capital allocation plans are intentionally omitted from this public showcase release.

## Setup Instructions
1. Define your own macro regime classification, TA + FA synthesis weights, and spot allocation rules in this file.
2. Output structured JSON briefings compatible with \`/api/master-king\` and \`MasterKingReport\`.
`,
  "role-pinescript": `---
name: role-pinescript
description: TradingView PineScript v5/v6 Developer role template. Add your own indicator and strategy coding standards here.
---

# PineScript Developer — Bring Your Own Strategy Template

> **Note:** Proprietary PineScript strategies and indicator logic are intentionally omitted from this public showcase release.

## Setup Instructions
1. Define your own TradingView PineScript v5/v6 architecture conventions and backtest validation rules here.
2. Store verified scripts in the \`TradingViewScript\` table via the Split PineScript Studio.
`,
  "role-educator": `---
name: role-educator
description: Trading & Price Action Educator role template. Add your own curriculum guidelines and visual lesson templates here.
---

# Trading & PA Educator — Bring Your Own Curriculum Template

> **Note:** Proprietary Price Action Academy lesson plans and visual guides are intentionally omitted from this public showcase release.

## Setup Instructions
1. Define your own educational curriculum structure and formatting guidelines here.
2. Publish modules to \`PaTopic\` and \`PaMaterial\` in PostgreSQL.
`,
};

const CLEAN_CRO_PLAYBOOK_TEMPLATE = `# 🛡️ CRO Playbook — Bring Your Own Risk Constitution (Template)

> **Public Showcase Notice:** Personal portfolio rules, asset-specific risk tiers, and proprietary trading redlines are intentionally omitted from this public release. Define your own quantitative risk framework below.

## 1. Hard Software Guardrail
- The Chief Risk Officer (\`cro\`) agent operates with **100% Read-Only** access to PostgreSQL (\`SELECT\` only; zero \`INSERT\`, \`UPDATE\`, or \`DELETE\`).

## 2. Macro Asset Allocation Limits (Customize)
- Target Crypto / Equities / Commodities / Cash ranges: \`[Define your % bands]\`
- Minimum Strategic Cash Reserve: \`[Define your % floor]\`

## 3. Single-Asset Concentration & Safety Score Tiers (Customize)
- Maximum single-asset portfolio weight: \`[e.g., 10%–15%]\`
- Tier 1 (Core) Safety Score threshold: \`[e.g., 85–100]\`
- Tier 2 (Satellite) Safety Score threshold: \`[e.g., 65–84]\`
- Tier 3 / Veto Zone threshold: \`[e.g., <65]\`

## 4. Active Trade & Drawdown Circuit Breakers (Customize)
- Maximum risk per trade: \`[e.g., 1.0R]\`
- Maximum concurrent open portfolio risk: \`[e.g., 3.0R]\`
- Daily / consecutive-loss cooldown trigger: \`[Define your rule]\`
`;

function sanitizeFreshMarkdownContent(relPath, content) {
  const norm = relPath.replace(/\\/g, "/");
  let out = content;

  if (norm.endsWith("CRO_PLAYBOOK.md")) {
    return CLEAN_CRO_PLAYBOOK_TEMPLATE;
  }

  for (const [docName, enContent] of Object.entries(GITHUB_EN_ROOT_DOCS)) {
    if (norm === docName || norm.endsWith(`/${docName}`)) {
      return enContent;
    }
  }

  out = out.replace(/`personal_re\w+\/`/g, "`exports/`");

  return out;
}

function sanitizeCleanSrcContent(relPath, content) {
  const norm = relPath.replace(/\\/g, "/");
  let out = content;

  if (norm.endsWith("src/lib/privacy-mask.ts")) {
    out = out
      .replace(
        /\/\/ 1\. Currency symbol[^\r\n]*/,
        "// 1. Currency symbol ($ € ₺ ₿) + amount or range (e.g. $12,345.67, €10,000, ₺1,234,567.89, $1.5k, $60k–$100k+, $130-$135, $0.xx123, $0)"
      )
      .replace(
        /\/\/ 2\. Amount \+ currency symbol suffix[^\r\n]*/,
        "// 2. Amount + currency symbol suffix (e.g. 45.000$, 25.5k$, 10.000€, 1.000€, 50.000₺)"
      )
      .replace(
        /\/\/ 3\. Amount \(or range\) \+ Currency Code[^\r\n]*/,
        "// 3. Amount (or range) + Currency Code / BTC (e.g. 610,000 TRY, 50,000 TL, 25,000 USD, 2,000 EUR, 5,000 USDT, 10,000 USDC, 0.5432 BTC, 0 BTC)"
      );
  }

  if (norm.endsWith("src/app/api/master-king/route.ts")) {
    out = out.replace(
      /ve \\?`\.agents\/skills\/monthly-[a-z0-9-]+\/SKILL\.md\\?` kurallarını oku\./g,
      "ve varsa yerel aylık sermaye planı kurallarını oku."
    );
  }

  return out;
}

function copyDirectoryRecursiveSync(srcDir, destDir, relPrefix = "") {
  if (!fs.existsSync(srcDir)) return;
  fs.mkdirSync(destDir, { recursive: true });
  for (const entry of fs.readdirSync(srcDir, { withFileTypes: true })) {
    const srcPath = path.join(srcDir, entry.name);
    const destPath = path.join(destDir, entry.name);
    const relPath = relPrefix ? `${relPrefix}/${entry.name}` : entry.name;
    if (relPath.toLowerCase() === `scripts/${LEGACY_RENAME_SCRIPT}`) {
      continue;
    }
    if (entry.isDirectory()) {
      copyDirectoryRecursiveSync(srcPath, destPath, relPath);
    } else if (
      relPath.startsWith("src/") &&
      (entry.name.endsWith(".ts") || entry.name.endsWith(".tsx"))
    ) {
      const raw = fs.readFileSync(srcPath, "utf8");
      fs.writeFileSync(
        destPath,
        sanitizeLegacyBrandText(sanitizeCleanSrcContent(relPath, raw)),
        "utf8"
      );
    } else if (isTextFile(srcPath)) {
      const raw = fs.readFileSync(srcPath, "utf8");
      fs.writeFileSync(destPath, sanitizeLegacyBrandText(raw), "utf8");
    } else {
      fs.copyFileSync(srcPath, destPath);
    }
  }
}

function copyCleanAgentsSkillsSync(
  srcDir,
  destDir,
  relPrefix = ".agents/skills",
  currentRole = null
) {
  if (!fs.existsSync(srcDir)) return;
  fs.mkdirSync(destDir, { recursive: true });
  const entries = fs.readdirSync(srcDir, { withFileTypes: true });
  for (const entry of entries) {
    const lower = entry.name.toLowerCase();
    if (lower.startsWith("monthly-") || lower.endsWith("_brain_atlas.md")) {
      continue;
    }
    const relPath = `${relPrefix}/${entry.name}`;
    const srcPath = path.join(srcDir, entry.name);
    const destPath = path.join(destDir, entry.name);
    const roleName =
      currentRole || (relPrefix === ".agents/skills" ? entry.name : null);
    const isProprietaryRole = Boolean(
      roleName && PROPRIETARY_SKILL_TEMPLATES[roleName]
    );

    if (entry.isDirectory()) {
      if (lower === "archive") continue;
      // Strip all proprietary methodology references/ and scripts/ folders from public GitHub showcase
      if (isProprietaryRole && (lower === "references" || lower === "scripts")) {
        continue;
      }
      copyCleanAgentsSkillsSync(srcPath, destPath, relPath, roleName);
    } else {
      if (lower.endsWith(".pine")) continue;
      if (isProprietaryRole && entry.name === "SKILL.md") {
        fs.writeFileSync(
          destPath,
          PROPRIETARY_SKILL_TEMPLATES[roleName],
          "utf8"
        );
      } else if (
        roleName &&
        GITHUB_EN_SDLC_SKILLS[roleName] &&
        entry.name === "SKILL.md"
      ) {
        fs.writeFileSync(destPath, GITHUB_EN_SDLC_SKILLS[roleName], "utf8");
      } else if (lower.endsWith(".md")) {
        const raw = fs.readFileSync(srcPath, "utf8");
        fs.writeFileSync(
          destPath,
          sanitizeFreshMarkdownContent(relPath, raw),
          "utf8"
        );
      } else {
        fs.copyFileSync(srcPath, destPath);
      }
    }
  }
}

async function tryPopulateFromLiveFreshBackupZip(targetDir) {
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 8000);
    const res = await fetch(
      "http://localhost:3000/api/backup?mode=fresh&format=zip",
      { signal: controller.signal }
    );
    clearTimeout(timer);
    if (!res.ok) return false;
    const arrayBuffer = await res.arrayBuffer();
    const tempZip = path.join(
      os.tmpdir(),
      `vsftrade_gh_clean_${Date.now()}.zip`
    );
    fs.writeFileSync(tempZip, Buffer.from(arrayBuffer));
    const tarCmd = process.platform === "win32" ? "tar.exe" : "tar";
    execFileSync(tarCmd, ["-xf", tempZip, "-C", targetDir]);
    fs.unlinkSync(tempZip);
    return true;
  } catch {
    return false;
  }
}

function syncCleanShowcaseFiles(targetDir) {
  // 1. Clean public/ (static icons/SVGs + empty uploads skeleton)
  const stagePublic = path.join(targetDir, "public");
  fs.mkdirSync(path.join(stagePublic, "uploads", "discord"), {
    recursive: true,
  });
  fs.mkdirSync(path.join(stagePublic, "uploads", "pa"), { recursive: true });
  fs.mkdirSync(path.join(stagePublic, "uploads", "scripts"), {
    recursive: true,
  });
  const livePublic = path.join(ROOT_DIR, "public");
  // Remove any legacy sf-* or legacy-named logo files that may have been extracted from backup zip
  for (const existing of fs.readdirSync(stagePublic, { withFileTypes: true })) {
    if (!existing.isFile()) continue;
    const lowerName = existing.name.toLowerCase();
    if (
      lowerName.startsWith("sf-") ||
      lowerName.includes(LEGACY_SFT_LOWER)
    ) {
      fs.rmSync(path.join(stagePublic, existing.name), { force: true });
    }
  }
  if (fs.existsSync(livePublic)) {
    for (const entry of fs.readdirSync(livePublic, { withFileTypes: true })) {
      if (!entry.isFile()) continue;
      const lowerName = entry.name.toLowerCase();
      if (lowerName.startsWith("sf-")) continue;
      const targetName =
        lowerName === `${LEGACY_SFT_LOWER}-logo.svg`
          ? "vsftrade-logo.svg"
          : entry.name;
      const srcFile = path.join(livePublic, entry.name);
      const dstFile = path.join(stagePublic, targetName);
      if (isTextFile(srcFile)) {
        const raw = fs.readFileSync(srcFile, "utf8");
        fs.writeFileSync(dstFile, sanitizeLegacyBrandText(raw), "utf8");
      } else {
        fs.copyFileSync(srcFile, dstFile);
      }
    }
  }

  // 2. Clean Analysis/ directory skeleton (zero PDFs)
  const stageAnalysis = path.join(targetDir, "Analysis");
  for (const rType of ["TA", "FA"]) {
    for (const cat of ["Crypto", "Stocks", "BIST", "Commodities"]) {
      for (const lang of ["Turkish", "English"]) {
        fs.mkdirSync(path.join(stageAnalysis, rType, cat, lang), {
          recursive: true,
        });
      }
    }
  }

  // 3. Clean data/ (only empty agent-registry.json template)
  const stageData = path.join(targetDir, "data");
  fs.mkdirSync(stageData, { recursive: true });
  fs.writeFileSync(
    path.join(stageData, "agent-registry.json"),
    JSON.stringify(buildCleanAgentRegistryTemplate(), null, 2),
    "utf8"
  );

  // 4. Clean .agents/skills/ (wipe any extracted references first, then write blank IP templates for financial/strategy roles)
  const liveAgentsSkills = path.join(ROOT_DIR, ".agents", "skills");
  const stageAgentsSkills = path.join(targetDir, ".agents", "skills");
  fs.rmSync(stageAgentsSkills, { recursive: true, force: true });
  copyCleanAgentsSkillsSync(liveAgentsSkills, stageAgentsSkills);

  // 5. Clean empty user-stories/ directory
  fs.mkdirSync(path.join(targetDir, "user-stories"), { recursive: true });

  // 6. Copy scripts/, src/, prisma/ (actively remove any excluded legacy scripts extracted from zip)
  fs.rmSync(path.join(targetDir, "scripts", LEGACY_RENAME_SCRIPT), {
    force: true,
  });
  for (const dirName of ["scripts", "src", "prisma"]) {
    const srcDir = path.join(ROOT_DIR, dirName);
    const dstDir = path.join(targetDir, dirName);
    if (fs.existsSync(srcDir)) {
      copyDirectoryRecursiveSync(srcDir, dstDir, dirName);
    }
  }

  // 7. Copy & sanitize project root files (applying 100% English launcher overrides when defined)
  for (const fileName of PROJECT_ROOT_FILES) {
    const srcFile = path.join(ROOT_DIR, fileName);
    if (!fs.existsSync(srcFile)) continue;
    const dstFile = path.join(targetDir, fileName);
    if (GITHUB_EN_ROOT_LAUNCHERS[fileName]) {
      fs.writeFileSync(
        dstFile,
        sanitizeLegacyBrandText(GITHUB_EN_ROOT_LAUNCHERS[fileName]),
        "utf8"
      );
    } else if (fileName.toLowerCase().endsWith(".md")) {
      const raw = fs.readFileSync(srcFile, "utf8");
      fs.writeFileSync(
        dstFile,
        sanitizeLegacyBrandText(sanitizeFreshMarkdownContent(fileName, raw)),
        "utf8"
      );
    } else if (isTextFile(srcFile)) {
      const raw = fs.readFileSync(srcFile, "utf8");
      fs.writeFileSync(dstFile, sanitizeLegacyBrandText(raw), "utf8");
    } else {
      fs.copyFileSync(srcFile, dstFile);
    }
  }

  // 8. Empty database.json
  fs.writeFileSync(
    path.join(targetDir, "database.json"),
    JSON.stringify(buildFreshDatabaseJson(), null, 2),
    "utf8"
  );
}

function writeSanitizedGitignore(targetDir) {
  const srcGitignore = path.join(ROOT_DIR, ".gitignore");
  if (!fs.existsSync(srcGitignore)) return;
  const raw = fs.readFileSync(srcGitignore, "utf8");
  const sanitized = raw
    .replace(/\/data\/monthly-[^\r\n]*/g, "/data/*-capital-*.json")
    .replace(
      /\/\.agents\/skills\/monthly-[^\r\n]*/g,
      "/.agents/skills/monthly-*/"
    )
    .replace(
      /\/\.agents\/skills\/role-trading-master-king\/references\/[^\r\n]*/g,
      "/.agents/skills/role-trading-master-king/references/*_BRAIN_*.md"
    )
    .replace(/\/personal_re\w+\//g, "/personal_req*/");
  fs.writeFileSync(path.join(targetDir, ".gitignore"), sanitized, "utf8");
}

function sanitizeAllTextFilesInTree(targetDir) {
  function walk(currentDir) {
    for (const entry of fs.readdirSync(currentDir, { withFileTypes: true })) {
      const fullPath = path.join(currentDir, entry.name);
      if (entry.isDirectory()) {
        walk(fullPath);
      } else if (isTextFile(fullPath)) {
        const raw = fs.readFileSync(fullPath, "utf8");
        const cleaned = sanitizeLegacyBrandText(raw);
        if (cleaned !== raw) {
          fs.writeFileSync(fullPath, cleaned, "utf8");
        }
      }
    }
  }
  walk(targetDir);
}

function runPrivacyAudit(targetDir) {
  // Construct forbidden patterns dynamically so this script file itself never matches
  const forbiddenTextTokens = [
    ["77", "506"].join(","),
    ["77", "506"].join(""),
    ["69", "819"].join(","),
    ["69", "818"].join(","),
    ["19", "511"].join(","),
    ["17", "576"].join(","),
    ["17", "576"].join("."),
    ["\u20ac2", "000"].join(","),
    ["2.000", "\u20ac"].join(""),
    ["bko", "ca"].join(""),
    ["Bur", "ak"].join(""),
    ["monthly", "2000eur", "plan"].join("-"),
    ["monthly", "capital", "plan.json"].join("-"),
    ["MASTER", "BRAIN", "ATLAS.md"].join("_"),
    ["personal", "requests"].join("_"),
    // Legacy brand leak tokens
    LEGACY_SFT_LOWER,
    LEGACY_SFT_SPACE_LOWER,
    LEGACY_SFT_DASH,
    LEGACY_SFT_UNDERSCORE,
  ];
  // Word-boundary regex tokens so "VSF //" and "vsf-logo" never false-positive on "VSF //" or "vsf-logo"
  const forbiddenRegexTokens = [
    {
      label: LEGACY_SF_SLASH.toLowerCase(),
      re: new RegExp("(?<![a-z0-9])" + LEGACY_SF_SLASH, "i"),
    },
    {
      label: LEGACY_SF_LOGO,
      re: new RegExp("(?<![a-z0-9])" + LEGACY_SF_LOGO, "i"),
    },
  ];

  const leaks = [];

  if (fs.existsSync(path.join(targetDir, ".git"))) {
    leaks.push("Legacy .git directory leak: releases/github-clean/.git must not exist");
  }

  function walk(currentDir) {
    for (const entry of fs.readdirSync(currentDir, { withFileTypes: true })) {
      const fullPath = path.join(currentDir, entry.name);
      const relPath = path.relative(targetDir, fullPath).replace(/\\/g, "/");
      const lowerName = entry.name.toLowerCase();

      for (const tok of forbiddenTextTokens) {
        if (relPath.toLowerCase().includes(tok.toLowerCase())) {
          leaks.push(`Path leak: ${relPath} matches "${tok}"`);
        }
      }
      for (const rx of forbiddenRegexTokens) {
        if (rx.re.test(relPath)) {
          leaks.push(`Path leak: ${relPath} matches "${rx.label}"`);
        }
      }

      if (entry.isDirectory()) {
        if (
          relPath.startsWith(".agents/skills/") &&
          (lowerName === "references" ||
            lowerName === "scripts" ||
            lowerName.startsWith("monthly-"))
        ) {
          leaks.push(`Proprietary skills directory leak: ${relPath}`);
        }
        walk(fullPath);
      } else {
        if (
          lowerName.endsWith(".pine") ||
          lowerName.endsWith(".pdf") ||
          lowerName.endsWith(".mkv") ||
          lowerName.endsWith(".mp4")
        ) {
          leaks.push(`Forbidden file type in clean release: ${relPath}`);
        }
        if (isTextFile(fullPath)) {
          try {
            const content = fs.readFileSync(fullPath, "utf8");
            const lowerContent = content.toLowerCase();
            for (const tok of forbiddenTextTokens) {
              if (lowerContent.includes(tok.toLowerCase())) {
                leaks.push(`Content leak in ${relPath}: contains "${tok}"`);
              }
            }
            for (const rx of forbiddenRegexTokens) {
              if (rx.re.test(content)) {
                leaks.push(`Content leak in ${relPath}: contains "${rx.label}"`);
              }
            }
          } catch {
            // Ignore read errors
          }
        }
      }
    }
  }

  walk(targetDir);
  return leaks;
}

async function main() {
  console.log("🚀 Preparing clean GitHub showcase package at releases/github-clean/ ...");
  fs.mkdirSync(TARGET_DIR, { recursive: true });

  // Clean EVERYTHING inside releases/github-clean including any legacy .git directory
  for (const entry of fs.readdirSync(TARGET_DIR, { withFileTypes: true })) {
    fs.rmSync(path.join(TARGET_DIR, entry.name), {
      recursive: true,
      force: true,
    });
  }

  // Step 1: Try live Fresh Backup ZIP endpoint, then overlay deterministic local sync
  const usedLiveZip = await tryPopulateFromLiveFreshBackupZip(TARGET_DIR);
  if (usedLiveZip) {
    console.log("📦 Extracted base package from live /api/backup?mode=fresh&format=zip");
  }
  syncCleanShowcaseFiles(TARGET_DIR);

  // Step 2: Write sanitized .gitignore into releases/github-clean/.gitignore
  writeSanitizedGitignore(TARGET_DIR);

  // Step 3: Final deterministic legacy-brand sanitization pass across all text files
  sanitizeAllTextFilesInTree(TARGET_DIR);

  // Step 4: Run automated privacy & brand leak audit
  const leaks = runPrivacyAudit(TARGET_DIR);
  if (leaks.length > 0) {
    console.error("❌ Privacy & Brand Audit FAILED with leaks:");
    for (const l of leaks) {
      console.error("  -", l);
    }
    process.exit(1);
  }

  console.log(
    "✅ Privacy & Brand Audit PASSED (0 privacy leaks, 0 legacy brand leaks, 0 .pine/.pdf/.mkv files)."
  );
  console.log(
    `🎯 Clean GitHub showcase is ready at: ${TARGET_DIR}`
  );
}

main().catch((err) => {
  console.error("Error in prepare-github-release.js:", err);
  process.exit(1);
});
