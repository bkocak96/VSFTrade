import { NextRequest, NextResponse } from "next/server";
import fs from "fs";
import os from "os";
import path from "path";
import { execFile, execFileSync } from "child_process";

const RESET_LOG_PATH = path.join(os.tmpdir(), "vsftrade_reset_agent.log");
const DELAYED_DEBOUNCE_MS = 25000;

const globalForScheduledResets = globalThis as unknown as {
  __vsfTradeResetDebounce?: Map<string, number>;
  __vsfTradeResetQueue?: Promise<void>;
};

function enqueueServerResetTask(task: () => Promise<void>): void {
  const prev = globalForScheduledResets.__vsfTradeResetQueue ?? Promise.resolve();
  globalForScheduledResets.__vsfTradeResetQueue = prev
    .catch(() => {})
    .then(() => task())
    .catch(() => {});
}

function getResetDebounceMap(): Map<string, number> {
  if (!globalForScheduledResets.__vsfTradeResetDebounce) {
    globalForScheduledResets.__vsfTradeResetDebounce = new Map<string, number>();
  }
  return globalForScheduledResets.__vsfTradeResetDebounce;
}

function appendServerResetLog(message: string): void {
  try {
    fs.appendFileSync(
      RESET_LOG_PATH,
      `[${new Date().toISOString()}] ${message}\n`,
      "utf8"
    );
  } catch {
    // Ignore non-fatal log errors
  }
}

const PROJECT_ROOT = process.cwd();
const DATA_DIR = path.join(PROJECT_ROOT, "data");
const LS_CONFIG_PATH = path.join(DATA_DIR, "antigravity-ls-config.json");
const REGISTRY_PATH = path.join(DATA_DIR, "agent-registry.json");

interface AgentRoleDef {
  key: string;
  agentKey: string;
  title: string;
  skill: string;
  role: string;
  description: string;
}

const ROLES: Record<string, AgentRoleDef> = {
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

const ALL_EIGHT_KEYS = [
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
];

function pathToFileUri(p: string): string {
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

async function verifyLsConnection(
  address: string,
  csrfToken: string
): Promise<boolean> {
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

function extractProjectIdFromAgyhubProto(): string | null {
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

async function discoverAntigravityLS(): Promise<{
  address: string;
  csrfToken: string;
  projectId?: string;
} | null> {
  let cachedProjectId: string | undefined;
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
$procs = @(Get-CimInstance Win32_Process -Filter "Name LIKE 'language_server%'")
$out = @()
foreach ($p in $procs) {
  $token = ""
  if ($p.CommandLine -match '--csrf_token[=\\s]+([a-zA-Z0-9\\-_]+)') { $token = $Matches[1] }
  $ports = @(Get-NetTCPConnection -OwningProcess $p.ProcessId -State Listen -ErrorAction SilentlyContinue | Select-Object -ExpandProperty LocalPort)
  $out += @{ pid = $p.ProcessId; csrfToken = $token; ports = $ports }
}
$out | ConvertTo-Json -Compress -Depth 4
`.trim();
      const rawOut = execFileSync(
        "powershell.exe",
        ["-NoProfile", "-NonInteractive", "-Command", psScript],
        { encoding: "utf8", timeout: 8000 }
      ).trim();

      if (rawOut) {
        const parsed = JSON.parse(rawOut);
        const list = Array.isArray(parsed) ? parsed : [parsed];
        for (const info of list) {
          const token = info?.csrfToken || "";
          const ports = Array.isArray(info?.ports) ? info.ports : [];
          for (const port of ports) {
            const candidateAddr = `127.0.0.1:${port}`;
            if (await verifyLsConnection(candidateAddr, token)) {
              const cfg: {
                address: string;
                csrfToken: string;
                projectId?: string;
                updatedAt: string;
              } = {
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
            const cfg: {
              address: string;
              csrfToken: string;
              projectId?: string;
              updatedAt: string;
            } = {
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

async function callLsRpc(
  lsConfig: { address: string; csrfToken: string; projectId?: string },
  method: string,
  payload: Record<string, unknown>
): Promise<any> {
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

function isSubagentSummary(cid: string, info: any): boolean {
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

function getNestingDepth(cid: string, info: any): number {
  if (!info) return 0;
  const meta = info?.trajectoryMetadata || {};
  const depth = Number(meta?.nestingDepth ?? info?.nestingDepth ?? 0);
  if (depth > 0) return depth;
  return isSubagentSummary(cid, info) ? 1 : 0;
}

function sortSubagentsFirst(
  ids: string[],
  summaries: Record<string, any>
): string[] {
  return [...ids].sort((a, b) => {
    const subA = isSubagentSummary(a, summaries[a]);
    const subB = isSubagentSummary(b, summaries[b]);
    if (subA !== subB) return subA ? -1 : 1;
    return getNestingDepth(b, summaries[b]) - getNestingDepth(a, summaries[a]);
  });
}

function collectProjectTrajectoryIdsFromSummaries(
  summaries: Record<string, any>,
  projectId: string | null,
  seedIds: Iterable<string> = []
): string[] {
  const matched = new Set<string>();
  const knownSeeds = new Set<string>(
    Array.from(seedIds).filter((x): x is string => Boolean(x))
  );
  const roleTitles = new Set<string>(
    Object.values(ROLES).map((r) => r.title.toLowerCase())
  );

  for (const [cid, info] of Object.entries<any>(summaries)) {
    const meta = info?.trajectoryMetadata || {};
    const wsUris = [
      ...(meta?.workspaceUris || []),
      ...((meta?.workspaces || info?.workspaces || []).map(
        (w: any) => w.workspaceFolderAbsoluteUri || ""
      )),
    ].map((u: string) => u.toLowerCase());
    const matchesProject = Boolean(projectId && meta?.projectId === projectId);
    const matchesWorkspace = wsUris.some(
      (u: string) => u.includes("vsftrade") || u.includes("vsftrade")
    );
    if (matchesProject || matchesWorkspace) {
      matched.add(cid);
      knownSeeds.add(cid);
    }
  }

  // Second pass: include subagent trajectories linked via parentConversationId / rootConversationId
  // or untitled subagentSpec sessions belonging to this project
  let added = true;
  while (added) {
    added = false;
    for (const [cid, info] of Object.entries<any>(summaries)) {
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
        !otherProjectId && ! info?.annotations?.title && hasSubagentSpec;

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
  projectId: string | null,
  targetTitles: string[] = ALL_EIGHT_TITLES,
  summaries: Record<string, any> = {},
  scanConversationsDb = true
): string[] {
  const discovered = new Set<string>();
  const agyDir = path.join(os.homedir(), ".gemini", "antigravity");
  const annotationsDir = path.join(agyDir, "annotations");
  const conversationsDir = path.join(agyDir, "conversations");

  const normalizedTargetTitles = new Set(
    targetTitles
      .map((t) => String(t || "").trim().toLowerCase())
      .filter(Boolean)
  );
  const allEightTitlesLower = new Set(
    ALL_EIGHT_TITLES.map((t) => t.toLowerCase())
  );
  const nonProjectUuidSet = new Set<string>();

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

async function resolveProjectAndTrajectories(
  lsConfig: { address: string; csrfToken: string; projectId?: string },
  registryData: Record<string, any>
): Promise<{
  projectId: string | null;
  projectTrajectoryIds: string[];
  summaries: Record<string, any>;
}> {
  let projectId: string | null = null;
  let summaries: Record<string, any> = {};
  const seedIds = new Set<string>();

  for (const roleKey of ALL_EIGHT_KEYS) {
    const role = ROLES[roleKey];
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
      for (const [, info] of Object.entries<any>(summaries)) {
        const meta = info?.trajectoryMetadata;
        const wsUris = [
          ...(meta?.workspaceUris || []),
          ...((meta?.workspaces || info?.workspaces || []).map(
            (w: any) => w.workspaceFolderAbsoluteUri || ""
          )),
        ].map((u: string) => u.toLowerCase());
        if (
          wsUris.some(
            (u: string) => u.includes("vsftrade") || u.includes("vsftrade")
          )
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

  const combinedTrajectoryIds = new Set<string>([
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

async function cancelAndDeleteTrajectory(
  lsConfig: { address: string; csrfToken: string; projectId?: string },
  cascadeId: string
): Promise<boolean> {
  let deleted = false;
  try {
    await callLsRpc(lsConfig, "CancelCascadeInvocation", { cascadeId });
  } catch {
    // Ignore if trajectory is not currently running
  }
  try {
    await callLsRpc(lsConfig, "DeleteCascadeTrajectory", { cascadeId });
    deleted = true;
  } catch {
    // Ignore if trajectory was not in LS memory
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
    // Ignore file unlink error
  }
  return deleted;
}

async function handleResetAgentsRequest(
  request: NextRequest,
  forceDryRun = false
) {
  try {
    const urlDryRun =
      forceDryRun ||
      request.nextUrl.searchParams.get("dryRun") === "true" ||
      request.nextUrl.searchParams.get("dryRun") === "1";
    const body =
      request.method === "POST"
        ? await request.json().catch(() => ({}))
        : {};
    const dryRun = Boolean(urlDryRun || body?.dryRun);

    // Server-side delayed single-agent reset (immune to Windows Job Object KILL_ON_JOB_CLOSE)
    if (
      request.method === "POST" &&
      typeof body?.role === "string" &&
      body.role.trim().length > 0 &&
      Number(body?.delaySeconds) > 0
    ) {
      const requestedRole = body.role.trim().toLowerCase();
      const normalizedRole =
        requestedRole === "qa-verifier" ? "spec-planner" : requestedRole;
      if (!ROLES[normalizedRole]) {
        return NextResponse.json(
          {
            success: false,
            error: `Unknown agent role: ${requestedRole}`,
          },
          { status: 400 }
        );
      }

      const delaySeconds = Math.min(
        300,
        Math.max(1, Math.round(Number(body.delaySeconds)))
      );

      if (dryRun) {
        return NextResponse.json({
          success: true,
          scheduled: true,
          dryRun: true,
          role: requestedRole,
          delaySeconds,
          via: "nextjs-server",
        });
      }

      const debounceMap = getResetDebounceMap();
      const now = Date.now();
      const prevTs = debounceMap.get(normalizedRole);
      if (prevTs !== undefined && now - prevTs < DELAYED_DEBOUNCE_MS) {
        return NextResponse.json({
          success: true,
          scheduled: false,
          reason: "already_scheduled",
          role: requestedRole,
          delaySeconds,
          elapsedMs: now - prevTs,
          via: "nextjs-server",
        });
      }

      debounceMap.set(normalizedRole, now);
      appendServerResetLog(
        `SCHEDULED via=nextjs-server role=${requestedRole} delay=${delaySeconds}s`
      );

      const resetScriptPath = path.join(
        PROJECT_ROOT,
        "scripts",
        "reset-agent.js"
      );
      setTimeout(() => {
        enqueueServerResetTask(
          () =>
            new Promise<void>((resolve) => {
              execFile(
                process.execPath,
                [resetScriptPath, requestedRole],
                {
                  cwd: PROJECT_ROOT,
                  windowsHide: true,
                  timeout: 60000,
                },
                (err, stdout, stderr) => {
                  if (err) {
                    appendServerResetLog(
                      `ERROR via=nextjs-server role=${requestedRole} delay=${delaySeconds}s ${(err.message || stderr || "").trim()}`
                    );
                  } else {
                    const firstLine =
                      String(stdout || "")
                        .trim()
                        .split(/\r?\n/)[0] || "completed";
                    appendServerResetLog(
                      `SERVER_OK via=nextjs-server role=${requestedRole} delay=${delaySeconds}s ${firstLine}`
                    );
                  }
                  resolve();
                }
              );
            })
        );
      }, delaySeconds * 1000);

      return NextResponse.json({
        success: true,
        scheduled: true,
        role: requestedRole,
        delaySeconds,
        via: "nextjs-server",
      });
    }

    const rawKeepIds = Array.isArray(body?.keepIds)
      ? body.keepIds
      : typeof request.nextUrl.searchParams.get("keepIds") === "string"
      ? request.nextUrl.searchParams
          .get("keepIds")!
          .split(",")
          .map((s) => s.trim())
          .filter(Boolean)
      : [];
    const keepIdsSet = new Set<string>(
      rawKeepIds.filter(
        (id: unknown): id is string =>
          typeof id === "string" && id.trim().length > 0
      )
    );

    const lsConfig = await discoverAntigravityLS();
    if (!lsConfig) {
      return NextResponse.json(
        {
          success: false,
          error:
            "Antigravity Language Server not found. Please make sure Antigravity IDE is open.",
        },
        { status: 503 }
      );
    }

    let registryData: Record<string, any> = {};
    if (fs.existsSync(REGISTRY_PATH)) {
      try {
        registryData = JSON.parse(fs.readFileSync(REGISTRY_PATH, "utf8"));
      } catch {
        registryData = {};
      }
    }

    const { projectId, projectTrajectoryIds, summaries: initialSummaries } =
      await resolveProjectAndTrajectories(lsConfig, registryData);
    const workspaceUri = pathToFileUri(PROJECT_ROOT);

    const results: Array<{
      key: string;
      agentKey: string;
      envKey: string;
      title: string;
      role: string;
      oldId: string | null;
      newId: string | null;
      projectId: string | null;
      dryRun: boolean;
    }> = [];

    const oldIdsToDelete = new Set<string>(projectTrajectoryIds);

    for (const roleKey of ALL_EIGHT_KEYS) {
      const role = ROLES[roleKey];
      const topLevelOldId =
        typeof registryData?.[role.key] === "string" && registryData[role.key]
          ? registryData[role.key]
          : null;
      const nestedOldId =
        typeof registryData?.agents?.[role.agentKey]?.conversationId ===
          "string" && registryData.agents[role.agentKey].conversationId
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

      if (dryRun) {
        results.push({
          key: role.key,
          agentKey: role.agentKey,
          envKey: role.agentKey,
          title: role.title,
          role: role.role,
          oldId: primaryOldId,
          newId: primaryOldId,
          projectId,
          dryRun: true,
        });
        continue;
      }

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
      const newId = started.cascadeId as string | undefined;
      if (!newId) {
        throw new Error(`StartCascade did not return cascadeId for ${role.title}`);
      }

      await callLsRpc(lsConfig, "UpdateConversationAnnotations", {
        cascadeId: newId,
        annotations: {
          title: role.title,
        },
      });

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

      results.push({
        key: role.key,
        agentKey: role.agentKey,
        envKey: role.agentKey,
        title: role.title,
        role: role.role,
        oldId: primaryOldId,
        newId,
        projectId,
        dryRun: false,
      });
    }

    const oldIdsList = Array.from(oldIdsToDelete).filter(Boolean);
    let purgedCount = 0;
    let remainingOrphanCount = 0;

    if (dryRun) {
      const currentActiveIds = new Set<string>(
        results
          .map((r) => r.oldId)
          .filter((id): id is string => Boolean(id))
      );
      for (const keepId of keepIdsSet) {
        currentActiveIds.add(keepId);
      }
      remainingOrphanCount = projectTrajectoryIds.filter(
        (cid) => !currentActiveIds.has(cid)
      ).length;
    } else {
      if (!fs.existsSync(DATA_DIR)) {
        fs.mkdirSync(DATA_DIR, { recursive: true });
      }
      if (projectId) {
        registryData.projectId = projectId;
      }
      fs.writeFileSync(
        REGISTRY_PATH,
        JSON.stringify(registryData, null, 2),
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

      const newIdsSet = new Set<string>(
        results.map((r) => r.newId).filter((id): id is string => Boolean(id))
      );
      const protectedIds = new Set<string>([...newIdsSet, ...keepIdsSet]);

      const idsToPurge = sortSubagentsFirst(
        oldIdsList.filter(
          (oldId) => Boolean(oldId) && !protectedIds.has(oldId)
        ),
        initialSummaries
      );

      const purgedIdsSet = new Set<string>();

      // Pass 1: Cancel active invocations, delete subagents first, then root sessions
      for (const id of idsToPurge) {
        const deleted = await cancelAndDeleteTrajectory(lsConfig, id);
        if (deleted) {
          purgedIdsSet.add(id);
        }
      }

      // Pass 2 (Verification & Retry Pass): Re-query GetAllCascadeTrajectories and purge any remaining orphans/duplicates
      try {
        const verifyTraj = await callLsRpc(
          lsConfig,
          "GetAllCascadeTrajectories",
          {}
        );
        const verifySummaries = verifyTraj?.trajectorySummaries || {};
        const remainingProjectIds = Array.from(
          new Set<string>([
            ...collectProjectTrajectoryIdsFromSummaries(
              verifySummaries,
              projectId,
              [...oldIdsList, ...newIdsSet]
            ),
            ...discoverDiskOrphanTrajectoryIds(
              projectId,
              ALL_EIGHT_TITLES,
              verifySummaries,
              true
            ),
          ])
        );
        const retryTargets = sortSubagentsFirst(
          remainingProjectIds.filter((cid) => !protectedIds.has(cid)),
          verifySummaries
        );

        for (const orphanId of retryTargets) {
          const deleted = await cancelAndDeleteTrajectory(lsConfig, orphanId);
          if (deleted) {
            purgedIdsSet.add(orphanId);
          }
        }

        // Final verification count after retry pass
        const finalTraj = await callLsRpc(
          lsConfig,
          "GetAllCascadeTrajectories",
          {}
        );
        const finalSummaries = finalTraj?.trajectorySummaries || {};
        const finalProjectIds = Array.from(
          new Set<string>([
            ...collectProjectTrajectoryIdsFromSummaries(
              finalSummaries,
              projectId,
              newIdsSet
            ),
            ...discoverDiskOrphanTrajectoryIds(
              projectId,
              ALL_EIGHT_TITLES,
              finalSummaries,
              true
            ),
          ])
        );
        remainingOrphanCount = finalProjectIds.filter(
          (cid) => !protectedIds.has(cid)
        ).length;
      } catch {
        remainingOrphanCount = 0;
      }

      purgedCount = purgedIdsSet.size;
    }

    return NextResponse.json({
      success: true,
      dryRun,
      projectId,
      agentCount: results.length,
      oldIdsToDeleteCount: oldIdsList.length,
      oldIdsToDelete: oldIdsList,
      purgedCount,
      remainingOrphanCount,
      results,
      agents: results,
    });
  } catch (error: any) {
    console.error("/api/admin/reset-agents error:", error);
    return NextResponse.json(
      {
        success: false,
        error: error?.message || "Failed to reset all 10 AI agents",
      },
      { status: 500 }
    );
  }
}

export async function GET(request: NextRequest) {
  return handleResetAgentsRequest(request, true);
}

export async function POST(request: NextRequest) {
  return handleResetAgentsRequest(request, false);
}
