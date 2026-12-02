#!/usr/bin/env node
/**
 * VSFTrade — Automatic 7-Agent Setup & Zero-Token Reset Script (Windows & macOS)
 *
 * Usage:
 *   1) On a new PC (when user opens 1 chat and says "Sen PO/SM'sin. Kaydını yap."):
 *      node scripts/setup-agents.js --po-id <CURRENT_CONVERSATION_ID> [--delete-old]
 *
 *   2) Full 7-agent reset (creates a brand-new PO/SM chat + 6 specialist chats):
 *      node scripts/setup-agents.js --new-po [--delete-old]
 */

const fs = require("fs");
const os = require("os");
const path = require("path");
const { pathToFileURL } = require("url");
const { execSync, execFileSync } = require("child_process");

const PROJECT_ROOT = path.resolve(__dirname, "..");
const REGISTRY_PATH = path.join(PROJECT_ROOT, "data", "agent-registry.json");
const LS_CONFIG_PATH = path.join(PROJECT_ROOT, "data", "antigravity-ls-config.json");

const ROLES = [
  {
    flatKey: "po-sm",
    agentKey: "PO_SM",
    title: "Product Owner",
    roleDesc: "Product Owner, Scrum Master & Spec Planner Agent (PO/SM + BA)",
    skill: ".agents/skills/role-po-sm/SKILL.md",
  },
  {
    flatKey: "spec-planner",
    aliasFlatKey: "qa-verifier",
    agentKey: "QA_VERIFIER",
    aliasAgentKey: "SPEC_PLANNER",
    title: "QA Verifier",
    roleDesc: "QA / Verifier Agent (Black-Box Quality Assurance)",
    skill: ".agents/skills/role-spec-planner/SKILL.md",
  },
  {
    flatKey: "system-architect",
    agentKey: "SYSTEM_ARCHITECT",
    title: "System Architect",
    roleDesc: "System Architect Agent (Main Developer)",
    skill: ".agents/skills/role-system-architect/SKILL.md",
  },
  {
    flatKey: "ta-bot",
    agentKey: "TA_BOT",
    title: "TA Bot",
    roleDesc: "Technical Analyst Agent (TA Bot / TraderSF Bot)",
    skill: ".agents/skills/role-ta-bot/SKILL.md",
  },
  {
    flatKey: "ta-optimizer",
    agentKey: "TA_OPTIMIZER",
    title: "TA Optimizer",
    roleDesc: "TA & Backtest Strategy Optimizer (TA Optimizer)",
    skill: ".agents/skills/role-ta-optimizer/SKILL.md",
  },
  {
    flatKey: "fa-bot",
    agentKey: "FA_BOT",
    title: "FA Bot",
    roleDesc: "Fundamental Analyst Agent (FA Bot)",
    skill: ".agents/skills/role-fa-bot/SKILL.md",
  },
  {
    flatKey: "cro",
    agentKey: "CRO",
    title: "Chief Risk Officer",
    roleDesc: "Chief Risk Officer Agent (CRO)",
    skill: ".agents/skills/role-cro/SKILL.md",
  },
  {
    flatKey: "pinescript",
    agentKey: "PINESCRIPT_DEV",
    title: "PineScript Dev",
    roleDesc: "TradingView Script Developer Agent (PineScript Dev)",
    skill: ".agents/skills/role-pinescript/SKILL.md",
  },
  {
    flatKey: "educator",
    agentKey: "EDUCATOR",
    title: "Educator",
    roleDesc: "Trading & Price Action Educator (Educator)",
    skill: ".agents/skills/role-educator/SKILL.md",
  },
  {
    flatKey: "trading-master-king",
    agentKey: "TRADING_MASTER_KING",
    title: "Trading Master King",
    roleDesc:
      "All-in-One Chief Strategist, HTF/LTF Analyst & Portfolio Manager (Trading Master King)",
    skill: ".agents/skills/role-trading-master-king/SKILL.md",
  },
];

function getWorkspaceUri() {
  const rawUri = pathToFileURL(PROJECT_ROOT).href;
  // On Windows, Antigravity stores drive letter colon encoded as %3A in workspaceUris
  return rawUri.replace(/^file:\/\/\/([a-zA-Z]):/, (_, d) => `file:///${d.toLowerCase()}%3A`);
}

async function verifyLs(address, csrfToken) {
  if (!address || !csrfToken) return false;
  try {
    const res = await fetch(
      `http://${address}/exa.language_server_pb.LanguageServerService/Heartbeat`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json; charset=utf-8",
          "x-codeium-csrf-token": csrfToken,
          "Connect-Protocol-Version": "1",
        },
        body: "{}",
      }
    );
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

async function discoverLanguageServer() {
  let cachedProjectId = undefined;
  if (fs.existsSync(LS_CONFIG_PATH)) {
    try {
      const cfg = JSON.parse(fs.readFileSync(LS_CONFIG_PATH, "utf8"));
      if (typeof cfg.projectId === "string" && cfg.projectId) {
        cachedProjectId = cfg.projectId;
      }
      if (cfg.address && cfg.csrfToken && (await verifyLs(cfg.address, cfg.csrfToken))) {
        return {
          address: cfg.address,
          csrfToken: cfg.csrfToken,
          ...(cachedProjectId ? { projectId: cachedProjectId } : {}),
        };
      }
    } catch {}
  }

  const envAddr = (process.env.ANTIGRAVITY_LS_ADDRESS || "").trim();
  const envToken = (process.env.ANTIGRAVITY_CSRF_TOKEN || "").trim();
  if (envAddr && envToken && (await verifyLs(envAddr, envToken))) {
    return {
      address: envAddr,
      csrfToken: envToken,
      ...(cachedProjectId ? { projectId: cachedProjectId } : {}),
    };
  }

  if (process.platform === "win32") {
    try {
      const psScript = `
$p = Get-CimInstance Win32_Process -Filter "Name LIKE 'language_server%'" | Select-Object -First 1
if ($p) {
  $token = ""
  if ($p.CommandLine -match '--csrf_token[=\\s]+([a-zA-Z0-9\\-_]+)') { $token = $Matches[1] }
  $ports = Get-NetTCPConnection -OwningProcess $p.ProcessId -ErrorAction SilentlyContinue | Where-Object { $_.LocalAddress -eq '127.0.0.1' } | Select-Object -ExpandProperty LocalPort -Unique
  @{ csrfToken = $token; ports = @($ports) } | ConvertTo-Json -Compress
}`.trim();
      const raw = execFileSync(
        "powershell.exe",
        ["-NoProfile", "-NonInteractive", "-Command", psScript],
        { encoding: "utf8", timeout: 6000 }
      ).trim();
      if (raw) {
        const info = JSON.parse(raw);
        for (const port of info.ports || []) {
          const addr = `127.0.0.1:${port}`;
          if (await verifyLs(addr, info.csrfToken)) {
            return {
              address: addr,
              csrfToken: info.csrfToken,
              ...(cachedProjectId ? { projectId: cachedProjectId } : {}),
            };
          }
        }
      }
    } catch {}
  } else {
    try {
      const psOut = execSync("ps -ax -o pid=,command=", { encoding: "utf8" });
      const line = psOut
        .split("\n")
        .find((l) => l.includes("language_server") && l.includes("csrf_token"));
      if (line) {
        const pid = line.trim().split(/\s+/)[0];
        const m = line.match(/--csrf_token[=\s]+([a-zA-Z0-9\-_]+)/);
        const token = m ? m[1] : "";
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
        const ports = [...lsofOut.matchAll(/:(\d+)\s+\(LISTEN\)/g)].map((x) => x[1]);
        for (const port of ports) {
          const addr = `127.0.0.1:${port}`;
          if (await verifyLs(addr, token)) {
            return {
              address: addr,
              csrfToken: token,
              ...(cachedProjectId ? { projectId: cachedProjectId } : {}),
            };
          }
        }
      }
    } catch {}
  }

  throw new Error(
    "Antigravity Language Server bulunamadı. Lütfen Antigravity IDE'nin açık olduğundan emin olun."
  );
}

async function callLs(ls, method, payload) {
  const res = await fetch(
    `http://${ls.address}/exa.language_server_pb.LanguageServerService/${method}`,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json; charset=utf-8",
        "x-codeium-csrf-token": ls.csrfToken,
        "Connect-Protocol-Version": "1",
      },
      body: JSON.stringify(payload),
    }
  );
  if (!res.ok) {
    const txt = await res.text().catch(() => "");
    throw new Error(`${method} failed (${res.status}): ${txt}`);
  }
  return res.json().catch(() => ({}));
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

const ALL_EIGHT_TITLES = ROLES.map((r) => r.title);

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
    } catch {}
  }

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
    } catch {}
  }

  return Array.from(discovered);
}

function collectProjectAndSubagentIds(summaries, projectId, seedIds = []) {
  const matched = new Set(Array.from(seedIds).filter(Boolean));
  for (const [cid, s] of Object.entries(summaries || {})) {
    const meta = s?.trajectoryMetadata;
    const uris = meta?.workspaceUris || [];
    const ws = (meta?.workspaces || s?.workspaces || []).map(
      (w) => w.workspaceFolderAbsoluteUri || ""
    );
    const matchesProject = Boolean(projectId && meta?.projectId === projectId);
    const matchesWorkspace =
      uris.some((u) => {
        const lower = u.toLowerCase();
        return lower.includes("vsftrade") || lower.includes("vsftrade");
      }) ||
      ws.some((u) => {
        const lower = u.toLowerCase();
        return lower.includes("vsftrade") || lower.includes("vsftrade");
      });
    if (matchesProject || matchesWorkspace) {
      matched.add(cid);
    }
  }

  for (const diskUuid of discoverDiskOrphanTrajectoryIds(
    projectId,
    ALL_EIGHT_TITLES,
    summaries,
    true
  )) {
    matched.add(diskUuid);
  }

  let added = true;
  while (added) {
    added = false;
    for (const [cid, s] of Object.entries(summaries || {})) {
      if (matched.has(cid)) continue;
      const meta = s?.trajectoryMetadata || {};
      const parentId =
        meta?.parentConversationId || s?.parentConversationId || null;
      const rootId = meta?.rootConversationId || s?.rootConversationId || null;
      const otherProjectId = meta?.projectId || null;
      if (otherProjectId && projectId && otherProjectId !== projectId) {
        continue;
      }
      const hasSubagentSpec = Boolean(meta?.subagentSpec || s?.subagentSpec);
      if (
        (parentId && matched.has(parentId)) ||
        (rootId && matched.has(rootId)) ||
        (!otherProjectId && !s?.annotations?.title && hasSubagentSpec)
      ) {
        matched.add(cid);
        added = true;
      }
    }
  }

  return Array.from(matched);
}

async function cancelAndDeleteTrajectory(ls, cascadeId) {
  let deleted = false;
  await callLs(ls, "CancelCascadeInvocation", { cascadeId }).catch(() => {});
  try {
    await callLs(ls, "DeleteCascadeTrajectory", { cascadeId });
    deleted = true;
  } catch {}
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
  } catch {}
  return deleted;
}

async function main() {
  const args = process.argv.slice(2);
  const poIdIdx = args.indexOf("--po-id");
  const providedPoId = poIdIdx !== -1 && args[poIdIdx + 1] ? args[poIdIdx + 1].trim() : null;
  const createNewPo = args.includes("--new-po") || !providedPoId;
  const deleteOld = args.includes("--delete-old");

  const lsConfig = await discoverLanguageServer();
  const ls = lsConfig;
  fs.mkdirSync(path.dirname(LS_CONFIG_PATH), { recursive: true });
  fs.writeFileSync(
    LS_CONFIG_PATH,
    JSON.stringify({ ...lsConfig, updatedAt: new Date().toISOString() }, null, 2),
    "utf8"
  );

  let registryData = {};
  const oldIds = new Set();
  if (fs.existsSync(REGISTRY_PATH)) {
    try {
      registryData = JSON.parse(fs.readFileSync(REGISTRY_PATH, "utf8"));
      for (const r of ROLES) {
        if (registryData[r.flatKey] && typeof registryData[r.flatKey] === "string") {
          oldIds.add(registryData[r.flatKey]);
        }
        if (r.aliasFlatKey && typeof registryData[r.aliasFlatKey] === "string") {
          oldIds.add(registryData[r.aliasFlatKey]);
        }
      }
    } catch {
      registryData = {};
    }
  }

  const workspaceUri = getWorkspaceUri();

  // Discover the Antigravity projectId for this workspace so chats are created inside the project (not Standalone)
  let projectId = null;
  let initialSummaries = {};
  try {
    const allTraj = await callLs(ls, "GetAllCascadeTrajectories", {});
    initialSummaries = allTraj.trajectorySummaries || {};
    if (providedPoId && initialSummaries[providedPoId]?.trajectoryMetadata?.projectId) {
      projectId = initialSummaries[providedPoId].trajectoryMetadata.projectId;
    } else {
      for (const [, s] of Object.entries(initialSummaries)) {
        const meta = s?.trajectoryMetadata;
        if (!meta?.projectId) continue;
        const uris = meta.workspaceUris || [];
        const ws = (meta.workspaces || []).map((w) => w.workspaceFolderAbsoluteUri || "");
        if (
          uris.some((u) => {
            const lower = u.toLowerCase();
            return lower.includes("vsftrade") || lower.includes("vsftrade");
          }) ||
          ws.some((u) => {
            const lower = u.toLowerCase();
            return lower.includes("vsftrade") || lower.includes("vsftrade");
          })
        ) {
          projectId = meta.projectId;
          break;
        }
      }
    }

    for (const cid of collectProjectAndSubagentIds(
      initialSummaries,
      projectId,
      oldIds
    )) {
      oldIds.add(cid);
    }
  } catch {}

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

  const newRegistry = {
    _comment:
      "VSFTrade Merkezi Ajan Adres Defteri. Yeni bir bilgisayara taşındığında yalnızca buradaki ID değerlerini güncellemek yeterlidir.",
    ...(projectId ? { projectId } : {}),
  };
  const agentsObj = {};

  for (const role of ROLES) {
    let cid = null;
    if (role.flatKey === "po-sm" && providedPoId && !args.includes("--new-po")) {
      cid = providedPoId;
      await callLs(ls, "UpdateConversationAnnotations", {
        cascadeId: cid,
        annotations: { title: role.title },
      }).catch(() => {});
    } else {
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
      const started = await callLs(ls, "StartCascade", startPayload);
      cid = started.cascadeId;
      await callLs(ls, "UpdateConversationAnnotations", {
        cascadeId: cid,
        annotations: { title: role.title },
      });
    }

    newRegistry[role.flatKey] = cid;
    if (role.aliasFlatKey) newRegistry[role.aliasFlatKey] = cid;
    agentsObj[role.agentKey] = {
      role: role.roleDesc,
      skill: role.skill,
      conversationId: cid,
      title: role.title,
    };
    if (role.aliasAgentKey) {
      agentsObj[role.aliasAgentKey] = {
        role: role.roleDesc,
        skill: role.skill,
        conversationId: cid,
        title: role.title,
      };
    }
    console.log(`✅ ${role.title.padEnd(18)} -> ${cid}`);
  }

  newRegistry.agents = agentsObj;
  newRegistry.updatedAt = new Date().toISOString();
  fs.writeFileSync(REGISTRY_PATH, JSON.stringify(newRegistry, null, 2) + "\n", "utf8");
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

  if (providedPoId && args.includes("--new-po")) {
    await callLs(ls, "UpdateConversationAnnotations", {
      cascadeId: providedPoId,
      annotations: { title: "Product Owner (Eski)" },
    }).catch(() => {});
  }

  if (deleteOld && oldIds.size > 0) {
    const keepSet = new Set(Object.values(ROLES).map((r) => newRegistry[r.flatKey]));
    if (providedPoId && !args.includes("--new-po")) keepSet.add(providedPoId);

    // Pass 1: Delete subagents first, then root sessions
    const pass1Targets = sortSubagentsFirst(
      Array.from(oldIds).filter((id) => id && !keepSet.has(id)),
      initialSummaries
    );
    for (const oldId of pass1Targets) {
      const deleted = await cancelAndDeleteTrajectory(ls, oldId);
      if (deleted) {
        console.log(`🗑️  Eski sohbet silindi: ${oldId}`);
      }
    }

    // Pass 2 (Verification Pass): Re-check GetAllCascadeTrajectories for any remaining project orphans/subagents
    try {
      const verifyTraj = await callLs(ls, "GetAllCascadeTrajectories", {});
      const verifySummaries = verifyTraj.trajectorySummaries || {};
      const remainingIds = collectProjectAndSubagentIds(
        verifySummaries,
        projectId,
        [...oldIds, ...keepSet]
      );
      const pass2Targets = sortSubagentsFirst(
        remainingIds.filter((id) => id && !keepSet.has(id)),
        verifySummaries
      );
      for (const orphanId of pass2Targets) {
        const deleted = await cancelAndDeleteTrajectory(ls, orphanId);
        if (deleted) {
          console.log(`🗑️  Yetim/subagent sohbet silindi (Pass 2): ${orphanId}`);
        }
      }
    } catch {}
  }

  console.log("\n🎯 Tüm ajan sohbetleri 0 token ile oluşturuldu ve data/agent-registry.json güncellendi!");
}

main().catch((err) => {
  console.error("Hata:", err.message || err);
  process.exit(1);
});
