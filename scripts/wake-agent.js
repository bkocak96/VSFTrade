#!/usr/bin/env node
/**
 * VSFTrade — Zero-Token & Idle Agent Wake-Up Helper Script
 *
 * Safely wakes up a target agent session (including brand-new 0-token sessions
 * created via StartCascade) by injecting the full cascadeConfig (planModel,
 * declarativeMixinConfig, toolConfig, executorConfig) and userAgentSpec.
 *
 * Usage:
 *   node scripts/wake-agent.js <role-or-cascadeId> [message] [--dry-run]
 *
 * Examples:
 *   node scripts/wake-agent.js qa-verifier "user-stories/US-007.md dosyasını doğrula."
 *   node scripts/wake-agent.js system-architect "user-stories/US-007.md dosyasındaki gereksinimleri uygula."
 *   node scripts/wake-agent.js ta-bot --dry-run
 */

const fs = require("fs");
const path = require("path");
const { execFileSync } = require("child_process");

const PROJECT_ROOT = path.resolve(__dirname, "..");
const DATA_DIR = path.join(PROJECT_ROOT, "data");
const LS_CONFIG_PATH = path.join(DATA_DIR, "antigravity-ls-config.json");
const REGISTRY_PATH = path.join(DATA_DIR, "agent-registry.json");

const ROLE_ALIASES = {
  "ta-optimizer": "ta-optimizer",
  ta_optimizer: "ta-optimizer",
  optimizer: "ta-optimizer",
  "qa-verifier": "qa-verifier",
  qa_verifier: "qa-verifier",
  educator: "educator",
  "pa-educator": "educator",
  pa_educator: "educator",
  "trading-master-king": "trading-master-king",
  trading_master_king: "trading-master-king",
  "master-king": "trading-master-king",
  tmk: "trading-master-king",
};

const DEFAULT_PLAN_MODEL = "MODEL_PLACEHOLDER_M533"; // Gemini 4 Neon (Medium)

const ROLE_PINNED_MODELS = {
  "ta-bot": DEFAULT_PLAN_MODEL,
  "fa-bot": DEFAULT_PLAN_MODEL,
};

const ROLE_TO_AGENT_KEY = {
  "po-sm": "PO_SM",
  "qa-verifier": "QA_VERIFIER",
  "spec-planner": "SPEC_PLANNER",
  "system-architect": "SYSTEM_ARCHITECT",
  "ta-bot": "TA_BOT",
  "ta-optimizer": "TA_OPTIMIZER",
  "fa-bot": "FA_BOT",
  cro: "CRO",
  pinescript: "PINESCRIPT_DEV",
  educator: "EDUCATOR",
  "trading-master-king": "TRADING_MASTER_KING",
};

const FALLBACK_CASCADE_CONFIG = {
  plannerConfig: {
    declarativeMixinConfig: {
      promptSections: [
        { builtinName: "identity" },
        { builtinName: "terminal_sandbox" },
        { builtinName: "artifacts" },
        { builtinName: "conversation_transcript" },
        { builtinName: "guidelines" },
        { builtinName: "communication_style" },
        { builtinName: "slash_commands" },
        { builtinName: "messaging" },
        { builtinName: "mcp_servers" },
        { builtinName: "subagents" },
        { builtinName: "user_rules" },
        { builtinName: "skills" },
        { builtinName: "user_information" },
        { builtinName: "subagent_reminder" },
      ],
      tools: [
        { name: "read_file", builtin: true },
        { name: "rewrite_run_command", builtin: true },
        { name: "rewrite_manage_task", builtin: true },
        { name: "rewrite_send_message", builtin: true },
        { name: "rewrite_schedule", builtin: true },
        { name: "rewrite_invoke_subagent", builtin: true },
        { name: "rewrite_define_subagent", builtin: true },
        { name: "rewrite_manage_subagents", builtin: true },
        { name: "write_file", builtin: true },
        { name: "edit_file", builtin: true },
        { name: "rewrite_search_web", builtin: true },
        { name: "ask_question", builtin: true },
      ],
      preInvocationHooks: [
        { name: "message_delivery", builtin: true },
        { name: "context_summary", builtin: true },
      ],
      postInvocationHooks: [
        { name: "command_assessor", builtin: true },
        { name: "message_continue_check", builtin: true },
        { name: "terminal_step_check", builtin: true },
        { name: "max_generator_invocations_check", builtin: true },
        { name: "empty_output_continuation_check", builtin: true },
        { name: "force_invocation", builtin: true },
        { name: "no_tool_call_check", builtin: true },
      ],
      preToolHooks: [
        { name: "battle_mode_tool_args", builtin: true },
        { name: "command_assessor", builtin: true },
        { name: "timeout_long_running_search_command", builtin: true },
        { name: "auto_run_safety_gate", builtin: true },
      ],
      postToolHooks: [{ name: "command_assessor", builtin: true }],
      stopHooks: [
        { name: "goal_stop", builtin: true },
        { name: "idle_subagent_guard", builtin: true },
      ],
      toolDecorators: [{ name: "output_truncation", builtin: true }],
      forceDisableFundamentalComponents: true,
    },
    customizationDiscoveryConfig: {
      skills: {
        builtinSkillNames: [
          "agy-customizations",
          "antigravity_guide",
          "automation",
          "generative_ui",
          "migrate-workflows",
          "plugin",
          "ui-plugin-navigation",
        ],
      },
      agents: {
        builtinAgentNames: [
          "self",
          "research",
          "browser",
          "teamwork_preview",
          "DeepCoder",
          "DeepInvestigator",
          "image-generator",
        ],
      },
    },
    toolConfig: {
      runCommand: {
        autoCommandConfig: {
          autoExecutionPolicy: "CASCADE_COMMANDS_AUTO_EXECUTION_EAGER",
        },
      },
      notifyUser: {},
    },
    planModel: DEFAULT_PLAN_MODEL,
    useAiCredits: false,
    supportsLatexRendering: true,
  },
  executorConfig: {
    useCoreDirect: true,
  },
  conversationHistoryConfig: {},
};

const FALLBACK_USER_AGENT_SPEC = {
  builtinAgent: {
    defaultAgent: {
      isGoogle: false,
      isInteractive: true,
      surface: "AGENT_SURFACE_HUB",
    },
  },
};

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

async function discoverAntigravityLS() {
  if (fs.existsSync(LS_CONFIG_PATH)) {
    try {
      const parsed = JSON.parse(fs.readFileSync(LS_CONFIG_PATH, "utf8"));
      if (
        parsed.address &&
        parsed.csrfToken &&
        (await verifyLsConnection(parsed.address, parsed.csrfToken))
      ) {
        return { address: parsed.address, csrfToken: parsed.csrfToken };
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

function resolveCascadeId(targetArg, registryData) {
  const raw = String(targetArg || "").trim();
  if (!raw) {
    throw new Error(
      "Kullanım: node scripts/wake-agent.js <rol-veya-cascadeId> [mesaj] [--dry-run]"
    );
  }

  const rawLower = raw.toLowerCase();
  const lower = ROLE_ALIASES[rawLower] || rawLower;
  if (registryData && typeof registryData === "object") {
    if (typeof registryData[lower] === "string" && registryData[lower].trim()) {
      return { role: lower, cascadeId: registryData[lower].trim() };
    }
    const agentKey = ROLE_TO_AGENT_KEY[lower];
    if (
      agentKey &&
      typeof registryData?.agents?.[agentKey]?.conversationId === "string" &&
      registryData.agents[agentKey].conversationId.trim()
    ) {
      return {
        role: lower,
        cascadeId: registryData.agents[agentKey].conversationId.trim(),
      };
    }
  }

  // Direct UUID check
  if (/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(raw)) {
    return { role: "custom", cascadeId: raw };
  }

  throw new Error(
    `Hedef ajan rolü veya cascadeId çözümlenemedi: "${raw}". data/agent-registry.json dosyasını kontrol edin.`
  );
}

function extractConfigFromSteps(steps) {
  if (!Array.isArray(steps)) return null;
  for (let i = steps.length - 1; i >= 0; i--) {
    const step = steps[i];
    if (
      step?.type === "CORTEX_STEP_TYPE_USER_INPUT" &&
      step?.userInput?.userConfig?.plannerConfig
    ) {
      const userConfig = JSON.parse(JSON.stringify(step.userInput.userConfig));
      if (!userConfig.plannerConfig.planModel) {
        userConfig.plannerConfig.planModel = DEFAULT_PLAN_MODEL;
      }
      const userAgentSpec = step.userInput.userAgentSpec
        ? JSON.parse(JSON.stringify(step.userInput.userAgentSpec))
        : FALLBACK_USER_AGENT_SPEC;
      return { cascadeConfig: userConfig, userAgentSpec };
    }
  }
  return null;
}

async function resolveActiveCascadeConfig(lsConfig, registryData, targetSteps) {
  // 1. Check target trajectory itself first
  const fromTarget = extractConfigFromSteps(targetSteps);
  if (fromTarget) return fromTarget;

  // 2. Check po-sm trajectory
  const poId =
    registryData?.["po-sm"] ||
    registryData?.agents?.PO_SM?.conversationId ||
    null;
  if (poId) {
    try {
      const poTraj = await callLsRpc(lsConfig, "GetCascadeTrajectory", {
        cascadeId: poId,
      });
      const fromPo = extractConfigFromSteps(poTraj?.trajectory?.steps);
      if (fromPo) return fromPo;
    } catch {
      // Ignore error
    }
  }

  // 3. Scan any trajectory in GetAllCascadeTrajectories with stepCount > 0
  try {
    const allTraj = await callLsRpc(lsConfig, "GetAllCascadeTrajectories", {});
    const summaries = allTraj?.trajectorySummaries || {};
    for (const [cid, summary] of Object.entries(summaries)) {
      if ((summary?.stepCount || 0) > 0 && cid !== poId) {
        try {
          const traj = await callLsRpc(lsConfig, "GetCascadeTrajectory", {
            cascadeId: cid,
          });
          const extracted = extractConfigFromSteps(traj?.trajectory?.steps);
          if (extracted) return extracted;
        } catch {
          // Ignore individual trajectory error
        }
      }
    }
  } catch {
    // Ignore error
  }

  // 4. Built-in fallback template
  return {
    cascadeConfig: JSON.parse(JSON.stringify(FALLBACK_CASCADE_CONFIG)),
    userAgentSpec: JSON.parse(JSON.stringify(FALLBACK_USER_AGENT_SPEC)),
  };
}

async function wakeAgent(targetArg, messageArg, options = {}) {
  const dryRun = Boolean(options.dryRun);
  const message =
    typeof messageArg === "string" && messageArg.trim()
      ? messageArg.trim()
      : "Kuyruktaki mesajını işle.";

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

  const { role, cascadeId } = resolveCascadeId(targetArg, registryData);

  let targetTraj = {};
  try {
    targetTraj = await callLsRpc(lsConfig, "GetCascadeTrajectory", {
      cascadeId,
    });
  } catch {
    targetTraj = {};
  }

  const status = targetTraj?.status || "CASCADE_RUN_STATUS_UNKNOWN";
  const steps = targetTraj?.trajectory?.steps || [];
  const stepCount = steps.length;

  const { cascadeConfig, userAgentSpec } = await resolveActiveCascadeConfig(
    lsConfig,
    registryData,
    steps
  );
  if (ROLE_PINNED_MODELS[role]) {
    if (!cascadeConfig.plannerConfig) {
      cascadeConfig.plannerConfig = {};
    }
    cascadeConfig.plannerConfig.planModel = ROLE_PINNED_MODELS[role];
  }
  const planModel =
    cascadeConfig?.plannerConfig?.planModel || DEFAULT_PLAN_MODEL;

  if (dryRun) {
    return {
      role,
      cascadeId,
      status,
      stepCount,
      planModel,
      dryRun: true,
      wokenUp: false,
    };
  }

  if (status === "CASCADE_RUN_STATUS_RUNNING") {
    return {
      role,
      cascadeId,
      status,
      stepCount,
      planModel,
      dryRun: false,
      wokenUp: false,
      alreadyRunning: true,
    };
  }

  await callLsRpc(lsConfig, "LoadTrajectory", { cascadeId });
  await callLsRpc(lsConfig, "SendUserCascadeMessage", {
    cascadeId,
    items: [{ text: message }],
    cascadeConfig,
    userAgentSpec,
  });

  return {
    role,
    cascadeId,
    status,
    stepCount,
    planModel,
    dryRun: false,
    wokenUp: true,
  };
}

if (require.main === module) {
  const rawArgs = process.argv.slice(2);
  const dryRun = rawArgs.includes("--dry-run");
  const positional = rawArgs.filter((a) => !a.startsWith("--"));
  const targetArg = positional[0];
  const messageArg = positional.slice(1).join(" ");

  wakeAgent(targetArg, messageArg, { dryRun })
    .then((res) => {
      console.log(JSON.stringify(res, null, 2));
    })
    .catch((err) => {
      console.error("❌ Ajan uyandırma hatası:", err.message || err);
      process.exit(1);
    });
}

module.exports = {
  wakeAgent,
  FALLBACK_CASCADE_CONFIG,
  FALLBACK_USER_AGENT_SPEC,
};
