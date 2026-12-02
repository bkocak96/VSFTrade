#!/usr/bin/env node
/**
 * VSFTrade — Single Agent / Dev Team Zero-Token Reset Script
 *
 * Resets a specific agent (e.g., ta-bot, fa-bot) or all dev agents (all-dev)
 * to a brand-new 0-token conversation on the Antigravity Language Server,
 * sets its title, updates data/agent-registry.json, and deletes the old
 * bloated trajectory.
 *
 * Usage:
 *   node scripts/reset-agent.js ta-bot
 *   node scripts/reset-agent.js fa-bot
 *   node scripts/reset-agent.js all-dev
 *   node scripts/reset-agent.js all [--dry-run]
 */

const fs = require("fs");
const os = require("os");
const path = require("path");
const { execFileSync, spawn } = require("child_process");

const PROJECT_ROOT = path.resolve(__dirname, "..");
const DATA_DIR = path.join(PROJECT_ROOT, "data");
const LS_CONFIG_PATH = path.join(DATA_DIR, "antigravity-ls-config.json");
const REGISTRY_PATH = path.join(DATA_DIR, "agent-registry.json");

const ROLES = {
  "po-sm": {
    key: "po-sm",
    agentKey: "PO_SM",
    title: "Product Owner",
    skill: ".agents/skills/role-po-sm/SKILL.md",
    role: "Product Owner, Scrum Master & Spec Planner Agent (PO/SM + BA)",
    description:
      "Ana orkestratör. Kullanıcı taleplerini analiz eder, user-stories/US-XXX.md yazar ve ilgili uzman ajanlara işaretçi (pointer) ile yönlendirir.",
  },
  "spec-planner": {
    key: "spec-planner",
    agentKey: "SPEC_PLANNER",
    title: "QA Verifier",
    skill: ".agents/skills/role-spec-planner/SKILL.md",
    role: "QA / Verifier (Black-Box Doğrulama)",
    description:
      "user-stories/US-XXX.md kabul kriterlerini kaynak kodu okumadan Kara Kutu (Black-Box) terminal komutlarıyla doğrular ve Devre Kesici uygular.",
  },
  "system-architect": {
    key: "system-architect",
    agentKey: "SYSTEM_ARCHITECT",
    title: "System Architect",
    skill: ".agents/skills/role-system-architect/SKILL.md",
    role: "System Architect (Main Developer)",
    description:
      "Next.js, TypeScript, Prisma, PostgreSQL, API ve UI mimarisi ile kod geliştirmelerinden sorumludur.",
  },
  "ta-bot": {
    key: "ta-bot",
    agentKey: "TA_BOT",
    title: "TA Bot",
    skill: ".agents/skills/role-ta-bot/SKILL.md",
    role: "Technical Analyst (TA Bot)",
    description:
      "%100 saf Price Action teknik analizi ve çift dilli (TR/EN) PDF rapor üretiminden sorumludur.",
  },
  "ta-optimizer": {
    key: "ta-optimizer",
    agentKey: "TA_OPTIMIZER",
    title: "TA Optimizer",
    skill: ".agents/skills/role-ta-optimizer/SKILL.md",
    role: "TA & Backtest Strategy Optimizer (TA Optimizer)",
    description:
      "TA Bot ile aynı Price Action yetkinliğine sahiptir; backtest sonuçlarındaki hataları analiz eder ve TA Bot ile birlikte en optimum trade sistemini kurar.",
  },
  "fa-bot": {
    key: "fa-bot",
    agentKey: "FA_BOT",
    title: "FA Bot",
    skill: ".agents/skills/role-fa-bot/SKILL.md",
    role: "Fundamental Analyst (FA Bot)",
    description:
      "%100 saf temel analiz, 0-100 Güven Skoru hesaplama ve çift dilli (TR/EN) PDF rapor üretiminden sorumludur.",
  },
  cro: {
    key: "cro",
    agentKey: "CRO",
    title: "Chief Risk Officer",
    skill: ".agents/skills/role-cro/SKILL.md",
    role: "Chief Risk Officer (CRO)",
    description:
      "Portföy, açık/bekleyen işlemler, korelasyon, kasa yönetimi ve işlem psikolojisi risk denetiminden sorumludur.",
  },
  pinescript: {
    key: "pinescript",
    agentKey: "PINESCRIPT_DEV",
    title: "PineScript Dev",
    skill: ".agents/skills/role-pinescript/SKILL.md",
    role: "TradingView Script Developer (PineScript Dev)",
    description:
      "TradingView PineScript v5/v6 indikatör, strateji geliştirme, backtest ve sinyal optimizasyonundan sorumludur.",
  },
  educator: {
    key: "educator",
    agentKey: "EDUCATOR",
    title: "Educator",
    skill: ".agents/skills/role-educator/SKILL.md",
    role: "Trading & Price Action Educator (Educator)",
    description:
      "PA Class müfredatı (PaTopic/PaMaterial), adım adım eğitim görselleri/diyagramları ve çift dilli (TR/EN) eğitim PDF/rehber üretiminden sorumludur.",
  },
  "trading-master-king": {
    key: "trading-master-king",
    agentKey: "TRADING_MASTER_KING",
    title: "Trading Master King",
    skill: ".agents/skills/role-trading-master-king/SKILL.md",
    role: "All-in-One Chief Strategist, HTF/LTF Analyst & Portfolio Manager (Trading Master King)",
    description:
      "Tüm VSFTrade ekosistemini (HTF/LTF Price Action, Kantitatif Backtest, Temel/On-Chain Analiz, 0-100 Güven Skoru ve Dinamik % Spot Tahsisi) tek beyinde birleştiren All-in-One Baş Stratejist ve Portföy Yöneticisi.",
  },
};

function pathToFileUri(p) {
  const normalized = path.resolve(p).replace(/\\/g, "/");
  if (/^[a-zA-Z]:\//.test(normalized)) {
    const drive = normalized[0].toLowerCase();
    const rest = normalized.slice(2);
    const encodedRest = rest
      .split("/")
      .map((seg) => encodeURIComponent(seg))
      .join("/");
    return `file:///${drive}%3A${encodedRest}`;
  }
  return (
    "file://" +
    normalized
      .split("/")
      .map((seg) => encodeURIComponent(seg))
      .join("/")
  );
}

async function verifyLsConnection(address, csrfToken) {
  if (!address || !csrfToken) return false;
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 2000);
    const res = await fetch(
      `http://${address}/exa.language_server_pb.LanguageServerService/Heartbeat`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json; charset=utf-8",
          "x-codeium-csrf-token": csrfToken,
          "Connect-Protocol-Version": "1",
        },
        body: JSON.stringify({}),
        signal: controller.signal,
      }
    );
    clearTimeout(timer);
    return res.ok;
  } catch {
    return false;
  }
}

function extractProjectIdFromAgyhubProto() {
  try {
    const protoPath = path.join(
      os.homedir(),
      ".gemini",
      "antigravity",
      "agyhub_summaries_proto.pb"
    );
    if (!fs.existsSync(protoPath)) return null;
    const raw = fs.readFileSync(protoPath, "latin1");
    const match =
      raw.match(
        /file:\/\/\/[a-z]%3A[^\x00-\x1f]*?(?:VSFTrade|VSFTrade)[\s\S]{1,160}?([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})/i
      ) ||
      raw.match(
        /(?:VSFTrade|VSFTrade)[\s\S]{1,160}?([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})/i
      );
    return match ? match[1] : null;
  } catch {
    return null;
  }
}

async function discoverAntigravityLS() {
  let cachedProjectId = undefined;
  if (fs.existsSync(LS_CONFIG_PATH)) {
    try {
      const parsed = JSON.parse(fs.readFileSync(LS_CONFIG_PATH, "utf8"));
      if (typeof parsed.projectId === "string" && parsed.projectId) {
        cachedProjectId = parsed.projectId;
      }
      if (
        parsed.address &&
        parsed.csrfToken &&
        (await verifyLsConnection(parsed.address, parsed.csrfToken))
      ) {
        return {
          address: parsed.address,
          csrfToken: parsed.csrfToken,
          ...(cachedProjectId ? { projectId: cachedProjectId } : {}),
        };
      }
    } catch {
      // Ignore parse error
    }
  }

  if (process.platform === "win32") {
    try {
      const psScript = `
$p = Get-CimInstance Win32_Process -Filter "Name LIKE 'language_server%'" | Select-Object -First 1
if ($p) {
  $token = ""
  if ($p.CommandLine -match '--csrf_token[=\\s]+([a-zA-Z0-9\\-_]+)') { $token = $Matches[1] }
  $ports = Get-NetTCPConnection -OwningProcess $p.ProcessId -ErrorAction SilentlyContinue | Where-Object { $_.LocalAddress -eq '127.0.0.1' } | Select-Object -ExpandProperty LocalPort -Unique
  @{ pid = $p.ProcessId; csrfToken = $token; ports = @($ports) } | ConvertTo-Json -Compress
}
`.trim();
      const rawOut = execFileSync(
        "powershell.exe",
        ["-NoProfile", "-NonInteractive", "-Command", psScript],
        { encoding: "utf8", timeout: 6000 }
      ).trim();

      if (rawOut) {
        const info = JSON.parse(rawOut);
        const token = info.csrfToken || "";
        const ports = Array.isArray(info.ports) ? info.ports : [];
        for (const port of ports) {
          const candidateAddr = `127.0.0.1:${port}`;
          if (await verifyLsConnection(candidateAddr, token)) {
            const cfg = {
              address: candidateAddr,
              csrfToken: token,
              ...(cachedProjectId ? { projectId: cachedProjectId } : {}),
              updatedAt: new Date().toISOString(),
            };
            if (!fs.existsSync(DATA_DIR))
              fs.mkdirSync(DATA_DIR, { recursive: true });
            fs.writeFileSync(
              LS_CONFIG_PATH,
              JSON.stringify(cfg, null, 2),
              "utf8"
            );
            return cfg;
          }
        }
      }
    } catch {
      // Ignore error
    }
  } else {
    try {
      const psOut = execFileSync("ps", ["-ax", "-o", "pid=,command="], {
        encoding: "utf8",
        timeout: 5000,
      });
      for (const line of psOut.split("\n")) {
        if (!line.includes("language_server")) continue;
        const pidMatch = line.trim().match(/^(\d+)\s+/);
        const tokenMatch = line.match(/--csrf_token[=\s]+([a-zA-Z0-9\-_]+)/);
        if (!pidMatch || !tokenMatch) continue;
        const pid = pidMatch[1];
        const token = tokenMatch[1];
        let lsofOut = "";
        try {
          lsofOut = execFileSync(
            "lsof",
            ["-Pan", "-a", "-p", pid, "-iTCP", "-sTCP:LISTEN"],
            { encoding: "utf8", timeout: 5000 }
          );
        } catch {
          lsofOut = execFileSync(
            "/usr/sbin/lsof",
            ["-Pan", "-a", "-p", pid, "-iTCP", "-sTCP:LISTEN"],
            { encoding: "utf8", timeout: 5000 }
          );
        }
        const portMatches = [...lsofOut.matchAll(/:(\d+)\s+\(LISTEN\)/g)];
        for (const m of portMatches) {
          const candidateAddr = `127.0.0.1:${m[1]}`;
          if (await verifyLsConnection(candidateAddr, token)) {
            const cfg = {
              address: candidateAddr,
              csrfToken: token,
              ...(cachedProjectId ? { projectId: cachedProjectId } : {}),
              updatedAt: new Date().toISOString(),
            };
            if (!fs.existsSync(DATA_DIR))
              fs.mkdirSync(DATA_DIR, { recursive: true });
            fs.writeFileSync(
              LS_CONFIG_PATH,
              JSON.stringify(cfg, null, 2),
              "utf8"
            );
            return cfg;
          }
        }
      }
    } catch {
      // Ignore error
    }
  }
  return null;
}

async function callLsRpc(lsConfig, method, payload) {
  const res = await fetch(
    `http://${lsConfig.address}/exa.language_server_pb.LanguageServerService/${method}`,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json; charset=utf-8",
        "x-codeium-csrf-token": lsConfig.csrfToken,
        "Connect-Protocol-Version": "1",
      },
      body: JSON.stringify(payload),
    }
  );
  const text = await res.text();
  if (!res.ok) {
    throw new Error(`RPC ${method} failed (${res.status}): ${text}`);
  }
  return text ? JSON.parse(text) : {};
}

function isSubagentSummary(cid, info) {
  if (!info) return false;
  const meta = info?.trajectoryMetadata || {};
  const parentConversationId =
    meta?.parentConversationId || info?.parentConversationId || null;
  const rootConversationId =
    meta?.rootConversationId || info?.rootConversationId || null;
  const nestingDepth = Number(meta?.nestingDepth ?? info?.nestingDepth ?? 0);
  const hasSubagentSpec = Boolean(meta?.subagentSpec || info?.subagentSpec);
  return Boolean(
    (parentConversationId && parentConversationId !== cid) ||
      (rootConversationId && rootConversationId !== cid) ||
      nestingDepth > 0 ||
      hasSubagentSpec
  );
}

function getNestingDepth(cid, info) {
  if (!info) return 0;
  const meta = info?.trajectoryMetadata || {};
  const depth = Number(meta?.nestingDepth ?? info?.nestingDepth ?? 0);
  if (depth > 0) return depth;
  return isSubagentSummary(cid, info) ? 1 : 0;
}

function sortSubagentsFirst(ids, summaries = {}) {
  return [...ids].sort((a, b) => {
    const subA = isSubagentSummary(a, summaries[a]);
    const subB = isSubagentSummary(b, summaries[b]);
    if (subA !== subB) return subA ? -1 : 1;
    return getNestingDepth(b, summaries[b]) - getNestingDepth(a, summaries[a]);
  });
}

function collectProjectTrajectoryIdsFromSummaries(
  summaries,
  projectId,
  seedIds = []
) {
  const matched = new Set();
  const knownSeeds = new Set(Array.from(seedIds).filter(Boolean));
  const roleTitles = new Set(
    Object.values(ROLES).map((r) => r.title.toLowerCase())
  );

  for (const [cid, info] of Object.entries(summaries || {})) {
    const meta = info?.trajectoryMetadata || {};
    const wsUris = [
      ...(meta?.workspaceUris || []),
      ...((meta?.workspaces || info?.workspaces || []).map(
        (w) => w.workspaceFolderAbsoluteUri || ""
      )),
    ].map((u) => u.toLowerCase());
    const matchesProject = Boolean(projectId && meta?.projectId === projectId);
    const matchesWorkspace = wsUris.some(
      (u) => u.includes("vsftrade") || u.includes("vsftrade")
    );
    if (matchesProject || matchesWorkspace) {
      matched.add(cid);
      knownSeeds.add(cid);
    }
  }

  let added = true;
  while (added) {
    added = false;
    for (const [cid, info] of Object.entries(summaries || {})) {
      if (matched.has(cid)) continue;
      const meta = info?.trajectoryMetadata || {};
      const parentId =
        meta?.parentConversationId || info?.parentConversationId || null;
      const rootId =
        meta?.rootConversationId || info?.rootConversationId || null;
      const otherProjectId = meta?.projectId || null;
      if (otherProjectId && projectId && otherProjectId !== projectId) {
        continue;
      }
      const title = String(
        info?.annotations?.title || info?.summary || ""
      ).trim();
      const hasSubagentSpec = Boolean(meta?.subagentSpec || info?.subagentSpec);
      const linkedToProject =
        (parentId && knownSeeds.has(parentId)) ||
        (rootId && knownSeeds.has(rootId));
      const matchesRoleTitleInSameOrUnsetProject =
        !otherProjectId &&
        title.length > 0 &&
        roleTitles.has(title.toLowerCase());
      const isOrphanSubagentWithoutProject =
        !otherProjectId && !info?.annotations?.title && hasSubagentSpec;

      if (
        linkedToProject ||
        matchesRoleTitleInSameOrUnsetProject ||
        isOrphanSubagentWithoutProject
      ) {
        matched.add(cid);
        knownSeeds.add(cid);
        added = true;
      }
    }
  }

  return Array.from(matched);
}

const ALL_EIGHT_TITLES = Object.values(ROLES).map((r) => r.title);

function discoverDiskOrphanTrajectoryIds(
  projectId,
  targetTitles = ALL_EIGHT_TITLES,
  summaries = {},
  scanConversationsDb = true
) {
  const discovered = new Set();
  const agyDir = path.join(os.homedir(), ".gemini", "antigravity");
  const annotationsDir = path.join(agyDir, "annotations");
  const conversationsDir = path.join(agyDir, "conversations");

  const normalizedTargetTitles = new Set(
    (targetTitles || [])
      .map((t) => String(t || "").trim().toLowerCase())
      .filter(Boolean)
  );
  const allEightTitlesLower = new Set(
    ALL_EIGHT_TITLES.map((t) => t.toLowerCase())
  );
  const nonProjectUuidSet = new Set();

  // 1) ~/.gemini/antigravity/annotations/*.pbtxt scan
  if (fs.existsSync(annotationsDir)) {
    try {
      for (const file of fs.readdirSync(annotationsDir)) {
        if (!file.endsWith(".pbtxt")) continue;
        const uuid = file.slice(0, -".pbtxt".length);
        if (!uuid) continue;

        const summaryProjId =
          summaries?.[uuid]?.trajectoryMetadata?.projectId || null;
        if (summaryProjId && projectId && summaryProjId !== projectId) {
          nonProjectUuidSet.add(uuid);
          continue;
        }

        const pbtxtPath = path.join(annotationsDir, file);
        const content = fs.readFileSync(pbtxtPath, "utf8");
        const titleMatch = content.match(/title\s*:\s*"([^"]+)"/i);
        const extractedTitle = titleMatch ? titleMatch[1].trim() : "";

        if (extractedTitle) {
          const lowerTitle = extractedTitle.toLowerCase();
          if (normalizedTargetTitles.has(lowerTitle)) {
            discovered.add(uuid);
          } else if (!allEightTitlesLower.has(lowerTitle)) {
            nonProjectUuidSet.add(uuid);
          }
        }
      }
    } catch {
      // Ignore disk scan errors
    }
  }

  // 2) ~/.gemini/antigravity/conversations/*.db scan
  if (scanConversationsDb && fs.existsSync(conversationsDir)) {
    try {
      for (const file of fs.readdirSync(conversationsDir)) {
        if (!file.endsWith(".db")) continue;
        const uuid = file.slice(0, -".db".length);
        if (!uuid || nonProjectUuidSet.has(uuid)) continue;

        const summaryProjId =
          summaries?.[uuid]?.trajectoryMetadata?.projectId || null;
        if (summaryProjId && projectId && summaryProjId !== projectId) {
          continue;
        }

        const dbPath = path.join(conversationsDir, file);
        const raw = fs.readFileSync(dbPath, "latin1");
        const matchesProjectId = Boolean(projectId && raw.includes(projectId));
        const matchesWorkspaceUri =
          /file:\/\/\/[^\x00-\x20"']*(?:vsftrade|vsftrade)/i.test(raw);
        const lower = !summaryProjId && !projectId ? raw.toLowerCase() : "";
        const matchesRawWorkspace =
          !summaryProjId &&
          !projectId &&
          (lower.includes("vsftrade") || lower.includes("vsftrade"));

        if (matchesProjectId || matchesWorkspaceUri || matchesRawWorkspace) {
          discovered.add(uuid);
        }
      }
    } catch {
      // Ignore disk scan errors
    }
  }

  return Array.from(discovered);
}

function collectRoleRelatedTrajectoryIds(
  summaries,
  projectTrajectoryIdsSet,
  role,
  seedOldIds,
  projectId = null
) {
  const related = new Set(Array.from(seedOldIds).filter(Boolean));
  const targetTitle = String(role.title || "").trim().toLowerCase();

  for (const [cid, info] of Object.entries(summaries || {})) {
    if (!projectTrajectoryIdsSet.has(cid)) continue;
    const meta = info?.trajectoryMetadata || {};
    const title = String(
      info?.annotations?.title || info?.summary || ""
    ).trim();
    const hasSubagentSpec = Boolean(meta?.subagentSpec || info?.subagentSpec);

    // Same title duplicate session for this role
    if (title && title.toLowerCase() === targetTitle) {
      related.add(cid);
    }
    // Untitled orphan subagent session (subagentSpec)
    if (!info?.annotations?.title && hasSubagentSpec) {
      related.add(cid);
    }
  }

  // Also include disk-based ~/.gemini/antigravity/annotations/*.pbtxt matching role.title
  for (const diskUuid of discoverDiskOrphanTrajectoryIds(
    projectId,
    [role.title],
    summaries,
    false
  )) {
    related.add(diskUuid);
  }

  // Transitively include any subagent whose parentConversationId === oldId or rootConversationId === oldId
  let changed = true;
  while (changed) {
    changed = false;
    for (const [cid, info] of Object.entries(summaries || {})) {
      if (related.has(cid)) continue;
      const meta = info?.trajectoryMetadata || {};
      const parentConversationId =
        meta?.parentConversationId || info?.parentConversationId || null;
      const rootConversationId =
        meta?.rootConversationId || info?.rootConversationId || null;
      if (
        (parentConversationId && related.has(parentConversationId)) ||
        (rootConversationId && related.has(rootConversationId))
      ) {
        related.add(cid);
        changed = true;
      }
    }
  }

  return Array.from(related);
}

async function cancelAndDeleteTrajectory(lsConfig, cascadeId) {
  let deleted = false;
  let cancelled = false;
  try {
    await callLsRpc(lsConfig, "CancelCascadeInvocation", { cascadeId });
    cancelled = true;
  } catch {
    // Ignore if not running
  }
  if (cancelled) {
    await new Promise((resolve) => setTimeout(resolve, 350));
  }
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      await callLsRpc(lsConfig, "DeleteCascadeTrajectory", { cascadeId });
      deleted = true;
      break;
    } catch {
      if (attempt === 0) {
        await new Promise((resolve) => setTimeout(resolve, 400));
      }
    }
  }
  try {
    const agyDir = path.join(os.homedir(), ".gemini", "antigravity");
    const pbtxtPath = path.join(agyDir, "annotations", `${cascadeId}.pbtxt`);
    if (fs.existsSync(pbtxtPath)) {
      fs.unlinkSync(pbtxtPath);
      deleted = true;
    }
    const dbPath = path.join(agyDir, "conversations", `${cascadeId}.db`);
    if (fs.existsSync(dbPath)) {
      fs.unlinkSync(dbPath);
      deleted = true;
    }
  } catch {
    // Ignore file unlink errors
  }
  return deleted;
}

async function resolveProjectAndTrajectories(lsConfig, registryData) {
  let projectId = null;
  let summaries = {};
  const seedIds = new Set();

  for (const role of Object.values(ROLES)) {
    if (typeof registryData?.[role.key] === "string" && registryData[role.key]) {
      seedIds.add(registryData[role.key]);
    }
    const nestedId = registryData?.agents?.[role.agentKey]?.conversationId;
    if (typeof nestedId === "string" && nestedId) {
      seedIds.add(nestedId);
    }
  }
  if (typeof registryData?.["qa-verifier"] === "string" && registryData["qa-verifier"]) {
    seedIds.add(registryData["qa-verifier"]);
  }
  if (
    typeof registryData?.agents?.QA_VERIFIER?.conversationId === "string" &&
    registryData.agents.QA_VERIFIER.conversationId
  ) {
    seedIds.add(registryData.agents.QA_VERIFIER.conversationId);
  }

  try {
    const allTraj = await callLsRpc(
      lsConfig,
      "GetAllCascadeTrajectories",
      {}
    );
    summaries = allTraj?.trajectorySummaries || {};
    const poId =
      registryData?.["po-sm"] ||
      registryData?.agents?.PO_SM?.conversationId ||
      null;

    if (poId && summaries[poId]?.trajectoryMetadata?.projectId) {
      projectId = summaries[poId].trajectoryMetadata.projectId;
    }

    if (!projectId) {
      for (const [, info] of Object.entries(summaries)) {
        const meta = info?.trajectoryMetadata;
        const wsUris = [
          ...(meta?.workspaceUris || []),
          ...((meta?.workspaces || info?.workspaces || []).map(
            (w) => w.workspaceFolderAbsoluteUri || ""
          )),
        ].map((u) => u.toLowerCase());
        if (
          wsUris.some((u) => u.includes("vsftrade") || u.includes("vsftrade"))
        ) {
          if (meta?.projectId) {
            projectId = meta.projectId;
            break;
          }
        }
      }
    }
  } catch {
    // Ignore trajectory lookup error
  }

  // Fallback chain when all trajectories were manually deleted:
  // 1) data/agent-registry.json -> registryData.projectId
  if (!projectId && typeof registryData?.projectId === "string" && registryData.projectId) {
    projectId = registryData.projectId;
  }
  // 2) data/antigravity-ls-config.json -> lsConfig.projectId
  if (!projectId && typeof lsConfig?.projectId === "string" && lsConfig.projectId) {
    projectId = lsConfig.projectId;
  }
  // 3) ~/.gemini/antigravity/agyhub_summaries_proto.pb
  if (!projectId) {
    projectId = extractProjectIdFromAgyhubProto();
  }

  if (projectId) {
    registryData.projectId = projectId;
    lsConfig.projectId = projectId;
  }

  const combinedTrajectoryIds = new Set([
    ...collectProjectTrajectoryIdsFromSummaries(summaries, projectId, seedIds),
    ...discoverDiskOrphanTrajectoryIds(
      projectId,
      ALL_EIGHT_TITLES,
      summaries,
      true
    ),
  ]);

  return {
    projectId,
    projectTrajectoryIds: Array.from(combinedTrajectoryIds),
    summaries,
  };
}

async function resetSingleAgent(
  lsConfig,
  registryData,
  projectId,
  roleKey,
  dryRun = false,
  summaries = {},
  projectTrajectoryIds = []
) {
  const normalizedKey = roleKey === "qa-verifier" ? "spec-planner" : roleKey;
  const role = ROLES[normalizedKey];
  if (!role) {
    throw new Error(`Bilinmeyen ajan rolü: ${roleKey}`);
  }

  const oldIdsToDelete = new Set();
  const topLevelOldId =
    typeof registryData?.[role.key] === "string" && registryData[role.key]
      ? registryData[role.key]
      : null;
  const nestedOldId =
    typeof registryData?.agents?.[role.agentKey]?.conversationId === "string" &&
    registryData.agents[role.agentKey].conversationId
      ? registryData.agents[role.agentKey].conversationId
      : null;
  const primaryOldId = topLevelOldId || nestedOldId || null;
  if (topLevelOldId) oldIdsToDelete.add(topLevelOldId);
  if (nestedOldId) oldIdsToDelete.add(nestedOldId);
  if (role.key === "spec-planner") {
    if (registryData?.["qa-verifier"]) {
      oldIdsToDelete.add(registryData["qa-verifier"]);
    }
    if (registryData?.agents?.QA_VERIFIER?.conversationId) {
      oldIdsToDelete.add(registryData.agents.QA_VERIFIER.conversationId);
    }
  }

  const projectTrajectoryIdsSet = new Set([
    ...projectTrajectoryIds,
    ...oldIdsToDelete,
  ]);
  for (const relatedId of collectRoleRelatedTrajectoryIds(
    summaries,
    projectTrajectoryIdsSet,
    role,
    oldIdsToDelete,
    projectId
  )) {
    oldIdsToDelete.add(relatedId);
  }

  if (dryRun) {
    return {
      key: role.key,
      title: role.title,
      role: role.role,
      oldId: primaryOldId,
      newId: primaryOldId,
      oldIdsToDelete: Array.from(oldIdsToDelete),
      projectId,
      dryRun: true,
    };
  }

  const workspaceUri = pathToFileUri(PROJECT_ROOT);
  const startPayload = projectId
    ? {
        source: "CORTEX_TRAJECTORY_SOURCE_CASCADE_CLIENT",
        projectEnvConfig: {
          projectId,
          defaultProjectEnvironment: {},
        },
      }
    : {
        source: "CORTEX_TRAJECTORY_SOURCE_CASCADE_CLIENT",
        workspaceUris: [workspaceUri],
      };

  const started = await callLsRpc(lsConfig, "StartCascade", startPayload);
  const newId = started.cascadeId;
  if (!newId) {
    throw new Error(`${role.title} için StartCascade cascadeId döndürmedi.`);
  }

  await callLsRpc(lsConfig, "UpdateConversationAnnotations", {
    cascadeId: newId,
    annotations: {
      title: role.title,
    },
  });

  // Update registryData in place (preserving all other agents)
  registryData.updatedAt = new Date().toISOString();
  registryData[role.key] = newId;
  if (role.key === "spec-planner") {
    registryData["qa-verifier"] = newId;
  }

  if (!registryData.agents || typeof registryData.agents !== "object") {
    registryData.agents = {};
  }
  registryData.agents[role.agentKey] = {
    ...(registryData.agents[role.agentKey] || {}),
    title: role.title,
    role: role.role,
    skill: role.skill,
    conversationId: newId,
    description: role.description,
  };
  if (role.key === "spec-planner") {
    registryData.agents.QA_VERIFIER = {
      ...(registryData.agents.QA_VERIFIER || {}),
      title: role.title,
      role: role.role,
      skill: role.skill,
      conversationId: newId,
      description: role.description,
    };
  }

  // Pass 1: Delete subagents first, then root sessions
  const sortedTargets = sortSubagentsFirst(
    Array.from(oldIdsToDelete).filter((id) => id && id !== newId),
    summaries
  );
  for (const oldId of sortedTargets) {
    await cancelAndDeleteTrajectory(lsConfig, oldId);
  }

  // Pass 2 (Verification Pass): Re-check GetAllCascadeTrajectories and disk annotations for any remaining subagents/duplicates of this role
  try {
    const verifyTraj = await callLsRpc(
      lsConfig,
      "GetAllCascadeTrajectories",
      {}
    );
    const verifySummaries = verifyTraj?.trajectorySummaries || {};
    const verifyProjectIds = new Set(
      collectProjectTrajectoryIdsFromSummaries(verifySummaries, projectId, [
        ...oldIdsToDelete,
        newId,
      ])
    );
    const remainingForRole = collectRoleRelatedTrajectoryIds(
      verifySummaries,
      verifyProjectIds,
      role,
      oldIdsToDelete,
      projectId
    ).filter((cid) => cid && cid !== newId);

    for (const orphanId of sortSubagentsFirst(
      remainingForRole,
      verifySummaries
    )) {
      await cancelAndDeleteTrajectory(lsConfig, orphanId);
    }
  } catch {
    // Ignore verification lookup errors
  }

  return {
    key: role.key,
    title: role.title,
    role: role.role,
    oldId: primaryOldId,
    newId,
    oldIdsToDelete: Array.from(oldIdsToDelete),
    projectId,
    dryRun: false,
  };
}

async function resetAgents(targetArg, options = {}) {
  const dryRun = Boolean(options.dryRun);
  const normalizedArg = String(targetArg || "")
    .trim()
    .toLowerCase();
  if (!normalizedArg) {
    throw new Error(
      "Kullanım: node scripts/reset-agent.js <ta-bot|ta-optimizer|fa-bot|po-sm|system-architect|spec-planner|qa-verifier|cro|pinescript|educator|trading-master-king|all-dev|all> [--dry-run]"
    );
  }

  const lsConfig = await discoverAntigravityLS();
  if (!lsConfig) {
    throw new Error(
      "Antigravity Language Server bulunamadı. Lütfen Antigravity IDE'nin açık olduğundan emin olun."
    );
  }

  let registryData = {};
  if (fs.existsSync(REGISTRY_PATH)) {
    try {
      registryData = JSON.parse(fs.readFileSync(REGISTRY_PATH, "utf8"));
    } catch {
      registryData = {};
    }
  }

  const { projectId, projectTrajectoryIds, summaries } =
    await resolveProjectAndTrajectories(lsConfig, registryData);

  const isFullEightReset =
    normalizedArg === "all" ||
    normalizedArg === "all-7" ||
    normalizedArg === "all-8" ||
    normalizedArg === "all-9" ||
    normalizedArg === "all-10";

  const targets = isFullEightReset
    ? [
        "po-sm",
        "spec-planner",
        "system-architect",
        "ta-bot",
        "ta-optimizer",
        "fa-bot",
        "cro",
        "pinescript",
        "educator",
        "trading-master-king",
      ]
    : normalizedArg === "all-dev"
    ? [
        "system-architect",
        "spec-planner",
        "ta-bot",
        "ta-optimizer",
        "fa-bot",
        "cro",
        "pinescript",
        "educator",
        "trading-master-king",
      ]
    : [normalizedArg];

  const results = [];
  for (const key of targets) {
    const res = await resetSingleAgent(
      lsConfig,
      registryData,
      projectId,
      key,
      dryRun,
      summaries,
      projectTrajectoryIds
    );
    results.push(res);
  }

  if (!dryRun) {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    // Re-read latest agent-registry.json from disk and merge only the updated roles
    // so concurrent single-agent resets never clobber each other's UUIDs.
    let latestRegistry = {};
    if (fs.existsSync(REGISTRY_PATH)) {
      try {
        latestRegistry = JSON.parse(fs.readFileSync(REGISTRY_PATH, "utf8"));
      } catch {
        latestRegistry = {};
      }
    }
    const mergedRegistry = {
      ...latestRegistry,
      updatedAt: new Date().toISOString(),
      ...(projectId ? { projectId } : {}),
      agents: {
        ...(latestRegistry.agents && typeof latestRegistry.agents === "object"
          ? latestRegistry.agents
          : {}),
      },
    };
    for (const r of results) {
      const roleDef = ROLES[r.key];
      if (!roleDef || !r.newId) continue;
      mergedRegistry[roleDef.key] = r.newId;
      mergedRegistry.agents[roleDef.agentKey] = {
        ...(mergedRegistry.agents[roleDef.agentKey] || {}),
        ...(registryData.agents?.[roleDef.agentKey] || {}),
        conversationId: r.newId,
      };
      if (roleDef.key === "spec-planner") {
        mergedRegistry["qa-verifier"] = r.newId;
        mergedRegistry.agents.QA_VERIFIER = {
          ...(mergedRegistry.agents.QA_VERIFIER || {}),
          ...(registryData.agents?.QA_VERIFIER || {}),
          conversationId: r.newId,
        };
      }
    }
    registryData = mergedRegistry;
    fs.writeFileSync(
      REGISTRY_PATH,
      JSON.stringify(mergedRegistry, null, 2),
      "utf8"
    );
    fs.writeFileSync(
      LS_CONFIG_PATH,
      JSON.stringify(
        {
          address: lsConfig.address,
          csrfToken: lsConfig.csrfToken,
          ...(projectId ? { projectId } : {}),
          updatedAt: new Date().toISOString(),
        },
        null,
        2
      ),
      "utf8"
    );

    if (isFullEightReset || normalizedArg === "all-dev") {
      const keepIdsSet = new Set(results.map((r) => r.newId).filter(Boolean));
      if (normalizedArg === "all-dev") {
        const poId =
          registryData?.["po-sm"] ||
          registryData?.agents?.PO_SM?.conversationId ||
          null;
        if (poId) keepIdsSet.add(poId);
      }

      // Pass 1: Delete remaining project trajectories (subagents first, then roots)
      const firstPassOrphans = sortSubagentsFirst(
        projectTrajectoryIds.filter((cid) => cid && !keepIdsSet.has(cid)),
        summaries
      );
      for (const orphanId of firstPassOrphans) {
        await cancelAndDeleteTrajectory(lsConfig, orphanId);
      }

      // Pass 2 (Verification Pass): Re-query GetAllCascadeTrajectories and disk annotations/conversations
      try {
        const verifyTraj = await callLsRpc(
          lsConfig,
          "GetAllCascadeTrajectories",
          {}
        );
        const verifySummaries = verifyTraj?.trajectorySummaries || {};
        const remainingProjectIds = Array.from(
          new Set([
            ...collectProjectTrajectoryIdsFromSummaries(
              verifySummaries,
              projectId,
              [...projectTrajectoryIds, ...keepIdsSet]
            ),
            ...discoverDiskOrphanTrajectoryIds(
              projectId,
              ALL_EIGHT_TITLES,
              verifySummaries,
              true
            ),
          ])
        );
        const secondPassOrphans = sortSubagentsFirst(
          remainingProjectIds.filter((cid) => cid && !keepIdsSet.has(cid)),
          verifySummaries
        );
        for (const orphanId of secondPassOrphans) {
          await cancelAndDeleteTrajectory(lsConfig, orphanId);
        }
      } catch {
        // Ignore verification errors
      }
    }
  }

  return results;
}

if (require.main === module) {
  const args = process.argv.slice(2);
  const dryRun = args.includes("--dry-run");
  const isDelayedChild = args.includes("--_delayed-child");

  let delaySeconds = 0;
  for (let i = 0; i < args.length; i++) {
    if (args[i] === "--delay" && args[i + 1] !== undefined) {
      delaySeconds = Number(args[i + 1]);
      i++;
    } else if (args[i].startsWith("--delay=")) {
      delaySeconds = Number(args[i].slice("--delay=".length));
    }
  }
  if (!Number.isFinite(delaySeconds) || delaySeconds < 0) {
    delaySeconds = 0;
  }

  const targetArg = args.find((a, idx) => {
    if (a.startsWith("--")) return false;
    if (idx > 0 && args[idx - 1] === "--delay") return false;
    return true;
  });

  if (!targetArg) {
    console.error(
      "❌ Kullanım: node scripts/reset-agent.js <ta-bot|fa-bot|all-dev|all> [--delay <saniye>] [--dry-run]"
    );
    process.exit(1);
  }

  const RESET_LOG_PATH = path.join(os.tmpdir(), "vsftrade_reset_agent.log");
  const DEBOUNCE_MS = 25000;
  const safeRoleKey = String(targetArg).replace(/[^a-z0-9_-]/gi, "_").toLowerCase();
  const lockPath = path.join(os.tmpdir(), `vsftrade_reset_lock_${safeRoleKey}.json`);

  function appendResetLog(message) {
    try {
      fs.appendFileSync(
        RESET_LOG_PATH,
        `[${new Date().toISOString()}] ${message}\n`,
        "utf8"
      );
    } catch {
      // Ignore log write errors
    }
  }

  // Delayed reset: prefer long-lived Next.js server scheduler (immune to Windows Job Object KILL_ON_JOB_CLOSE);
  // fall back to local detached child spawn only if localhost:3000 is unreachable.
  if (delaySeconds > 0 && !isDelayedChild) {
    if (dryRun) {
      console.log(
        JSON.stringify({
          scheduled: true,
          dryRun: true,
          role: targetArg,
          delaySeconds,
        })
      );
      process.exit(0);
    }

    (async () => {
      try {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 2500);
        const res = await fetch("http://localhost:3000/api/admin/reset-agents", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ role: targetArg, delaySeconds }),
          signal: controller.signal,
        });
        clearTimeout(timer);
        if (res.ok) {
          const data = await res.json().catch(() => null);
          if (data && data.via === "nextjs-server") {
            console.log(JSON.stringify(data));
            process.exit(0);
          }
        }
      } catch {
        // Next.js server unavailable; fall back to local detached spawn
      }

      // Local fallback debounce guard (25s)
      try {
        if (fs.existsSync(lockPath)) {
          const prev = JSON.parse(fs.readFileSync(lockPath, "utf8"));
          const elapsed = Date.now() - Number(prev?.scheduledAt || 0);
          if (Number.isFinite(elapsed) && elapsed >= 0 && elapsed < DEBOUNCE_MS) {
            console.log(
              JSON.stringify({
                scheduled: false,
                reason: "already_scheduled",
                role: targetArg,
                delaySeconds,
                elapsedMs: elapsed,
                via: "local-spawn",
              })
            );
            process.exit(0);
          }
        }
        fs.writeFileSync(
          lockPath,
          JSON.stringify({
            role: targetArg,
            scheduledAt: Date.now(),
            delaySeconds,
          }),
          "utf8"
        );
      } catch {
        // Proceed even if temp lock file cannot be written
      }

      const child = spawn(
        process.execPath,
        [__filename, targetArg, "--delay", String(delaySeconds), "--_delayed-child"],
        {
          cwd: PROJECT_ROOT,
          detached: true,
          stdio: "ignore",
          windowsHide: true,
        }
      );
      child.unref();

      console.log(
        JSON.stringify({
          scheduled: true,
          role: targetArg,
          delaySeconds,
          via: "local-spawn",
        })
      );
      process.exit(0);
    })();
    return;
  }

  const runNow = async () => {
    if (isDelayedChild && delaySeconds > 0) {
      await new Promise((resolve) => setTimeout(resolve, delaySeconds * 1000));
    }
    return resetAgents(targetArg, { dryRun });
  };

  runNow()
    .then((results) => {
      if (!dryRun) {
        const summary = results
          .map((r) => `${r.key}:${r.oldId || "none"}->${r.newId || "none"}`)
          .join(", ");
        appendResetLog(`OK role=${targetArg} delay=${delaySeconds}s ${summary}`);
      }
      for (const r of results) {
        if (r.dryRun) {
          console.log(
            `🧪 [DRY-RUN] [${r.title}] (${r.key}): mevcut=${r.oldId || "yok"} | projectId=${r.projectId || "default"}`
          );
        } else {
          console.log(
            `✅ [${r.title}] sıfırlandı (${r.key}): ${r.oldId || "yok"} -> ${r.newId}`
          );
        }
      }
    })
    .catch((err) => {
      if (!dryRun) {
        appendResetLog(
          `ERROR role=${targetArg} delay=${delaySeconds}s ${err?.message || err}`
        );
      }
      console.error("❌ Ajan sıfırlama hatası:", err.message || err);
      process.exit(1);
    });
}

module.exports = { resetAgents, ROLES };
