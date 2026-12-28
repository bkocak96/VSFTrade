/**
 * US-147 / US-149: Uygulamadaki tüm ajan işlerini arka planda Claude Code ile
 * çalıştırır. Her iş ayrı bir süreçtir ve oturum kaydetmez. İş durumu bellektedir.
 * Prompt, ortam değişkenleri ve süreç çıktısı loglanmaz.
 */
import { spawn } from "child_process";
import fs from "fs";
import os from "os";
import path from "path";

export const CLAUDE_MODEL_OPUS = "claude-opus-5-6";
export const CLAUDE_MODEL_SONNET = "claude-sonnet-5-6";
export const JOB_TIMEOUT_MS = 20 * 60 * 1000;
export const LONG_JOB_TIMEOUT_MS = 60 * 60 * 1000;

const MAX_CONCURRENT_JOBS = 5;
const MAX_ERROR_LENGTH = 500;
const MAX_OUTPUT_LENGTH = 1024 * 1024;
const KILL_GRACE_MS = 10_000;
const BASE_TOOLS = ["Read", "Grep", "Glob", "Write", "Bash(node:*)"];

export type ClaudeAgent =
  | "ta-bot"
  | "fa-bot"
  | "ta-optimizer"
  | "trading-master-king"
  | "cro";

const EXTRA_TOOLS: Record<ClaudeAgent, string[]> = {
  "ta-bot": [],
  "fa-bot": ["WebSearch", "WebFetch"],
  "trading-master-king": ["WebSearch", "WebFetch"],
  "ta-optimizer": ["Edit"],
  cro: [],
};

/** CRO salt okunurdur: araç kümesi okuma araçlarıyla sınırlanır. */
function toolArgs(agent: ClaudeAgent): string[] {
  if (agent === "cro") {
    const readOnly = "Read,Grep,Glob";
    return ["--tools", readOnly, "--allowedTools", readOnly];
  }
  return ["--allowedTools", [...BASE_TOOLS, ...EXTRA_TOOLS[agent]].join(",")];
}

export interface JobError {
  tr: string;
  en: string;
}

export interface ClaudeJob {
  status: "running" | "failed" | "done";
  startedAt: number;
  /** Süreç sıraya alındı veya başlatıldı */
  submitted: boolean;
  error: JobError | null;
}

interface Store {
  jobs: Map<string, ClaudeJob>;
  queue: Array<() => Promise<void>>;
  active: number;
}

// HMR yeniden yüklemelerinde kayıt ve kuyruk kaybolmasın
const globalStore = globalThis as typeof globalThis & {
  __vsfClaudeJobs?: Store;
};
const store: Store = (globalStore.__vsfClaudeJobs ??= {
  jobs: new Map(),
  queue: [],
  active: 0,
});

export function getJob(key: string): ClaudeJob | undefined {
  return store.jobs.get(key);
}

export function isJobRunning(key: string): boolean {
  return getJob(key)?.status === "running";
}

/**
 * İşleri eşzamanlı (await'siz) ayırır. Biri zaten çalışıyorsa hiçbiri ayrılmaz
 * ve çakışan anahtar döner.
 */
export function reserveJobs(keys: string[], startedAt: number): string | null {
  const busy = keys.find(isJobRunning);
  if (busy) return busy;
  for (const key of keys) {
    store.jobs.set(key, {
      status: "running",
      startedAt,
      submitted: false,
      error: null,
    });
  }
  return null;
}

/** Ayrılmış ama süreci istenmemiş işleri bırakır. */
export function releaseJobs(keys: string[], startedAt: number): void {
  for (const key of keys) {
    const job = getJob(key);
    if (job && job.startedAt === startedAt && !job.submitted) {
      store.jobs.delete(key);
    }
  }
}

export function timeoutError(timeoutMs: number): JobError {
  const minutes = Math.round(timeoutMs / 60000);
  return {
    tr: `Claude Code işi ${minutes} dakika içinde tamamlanmadı (zaman aşımı).`,
    en: `The Claude Code job did not finish within ${minutes} minutes (timeout).`,
  };
}

export type JobView =
  | { status: "running" | "done" }
  | { status: "failed"; error: string; errorEn: string };

const failedView = (e: JobError): JobView => ({
  status: "failed",
  error: e.tr,
  errorEn: e.en,
});

export function jobView(job: ClaudeJob): JobView {
  return job.status === "failed" && job.error
    ? failedView(job.error)
    : { status: job.status === "done" ? "done" : "running" };
}

/**
 * Sonucu henüz görünmeyen bir işin durumu. Kayıt bellekte yoksa (sunucu yeniden
 * başlamış olabilir) startedAt üzerinden zaman aşımı uygulanır.
 */
export function pendingJobView(
  key: string,
  startedAt: number,
  timeoutMs = JOB_TIMEOUT_MS
): JobView {
  const job = getJob(key);
  if (job && job.startedAt === startedAt) return jobView(job);
  return startedAt > 0 && Date.now() - startedAt > timeoutMs
    ? failedView(timeoutError(timeoutMs))
    : { status: "running" };
}

/** Anahtarı verilen önekle başlayan işler (GET yanıtları için). */
export function listJobs(prefix: string): Record<string, JobView> {
  const out: Record<string, JobView> = {};
  for (const [key, job] of store.jobs) {
    if (key.startsWith(prefix)) out[key.slice(prefix.length)] = jobView(job);
  }
  return out;
}

export function findClaudeCli(): string | null {
  const home = os.homedir();
  const appSupport = path.join(home, "Library", "Application Support", "Claude");
  const inBundle = path.join("claude.app", "Contents", "MacOS", "claude");
  const listDirs = (dir: string): string[] => {
    try {
      return fs
        .readdirSync(dir, { withFileTypes: true })
        .filter((e) => e.isDirectory())
        .map((e) => path.join(dir, e.name))
        .sort((a, b) => b.localeCompare(a, undefined, { numeric: true }));
    } catch {
      return [];
    }
  };

  const candidates = [
    process.env.CLAUDE_CLI_PATH || "",
    path.join(home, ".local", "bin", "claude"),
    "/opt/homebrew/bin/claude",
    "/usr/local/bin/claude",
    ...listDirs(path.join(appSupport, "claude-code-fixed")).map((d) =>
      path.join(d, inBundle)
    ),
    // Masaüstü uygulamasının sürümlü kurulumu: claude-code/<sürüm>/<hash>/
    ...listDirs(path.join(appSupport, "claude-code"))
      .flatMap(listDirs)
      .map((d) => path.join(d, inBundle)),
  ];

  for (const candidate of candidates) {
    if (!candidate) continue;
    try {
      fs.accessSync(candidate, fs.constants.X_OK);
      if (fs.statSync(candidate).isFile()) return candidate;
    } catch {
      // sıradaki aday
    }
  }
  return null;
}

export function scratchDirFor(workerId: string, startedAt: number): string {
  const safe = workerId.replace(/[^A-Za-z0-9._-]/g, "_").slice(0, 60);
  return path.join(os.tmpdir(), `vsftrade-job-${safe}-${startedAt}`);
}

export function buildClaudePrompt(
  basePrompt: string,
  scratchDir: string
): string {
  return `> **CLAUDE CODE ÇALIŞMA NOTU (aşağıdaki talimatlarla çelişirse bu not geçerlidir):**
> - Scratch klasörün: \`${scratchDir}\` — geçici scriptlerini buraya yaz ve buradan çalıştır.
> - Araç eşlemesi: \`read_file\` → Read, \`write_file\` → Write, \`run_command\` → Bash (yalnızca \`node ...\` komutları), \`search_web\` → WebSearch.
> - Başka ajan çağırma veya mesaj gönderme; Antigravity scriptlerini çalıştırma. İşin tamamını bu oturumda bitir.

${basePrompt}`;
}

function buildChildEnv(workerId: string, scratchDir: string): NodeJS.ProcessEnv {
  const env: NodeJS.ProcessEnv = { ...process.env };
  for (const name of Object.keys(env)) {
    if (name === "CLAUDECODE" || /^(CLAUDE|ANTHROPIC)_/.test(name)) {
      delete env[name];
    }
  }
  env.NO_AUTO_RESET = "1";
  env.TA_WORKER_ID = workerId;
  env.TA_SCRATCH_DIR = scratchDir;
  // Rol hook'u ve rapor scriptleri `node` komutunu bulabilmeli
  env.PATH = [path.dirname(process.execPath), env.PATH]
    .filter(Boolean)
    .join(path.delimiter);
  return env;
}

function describeFailure(
  cli: string,
  exitCode: number | null,
  isError: boolean,
  detail: string
): JobError {
  const clip = (s: string) => s.slice(0, MAX_ERROR_LENGTH);
  if (/not logged in/i.test(detail)) {
    const onPath = (process.env.PATH || "")
      .split(path.delimiter)
      .some((dir) => dir && path.join(dir, "claude") === cli);
    const command = onPath ? "claude auth login" : `"${cli}" auth login`;
    return {
      tr: clip(`Claude Code girişi yapılmamış. Terminalde \`${command}\` çalıştırın.`),
      en: clip(`Claude Code is not logged in. Run \`${command}\` in a terminal.`),
    };
  }

  const suffix = detail ? `: ${detail}` : ".";
  if (exitCode === 0 && !isError) {
    return {
      tr: clip(`Claude Code bitti ama beklenen sonuç oluşmadı${suffix}`),
      en: clip(`Claude Code finished but the expected result was not produced${suffix}`),
    };
  }
  return {
    tr: clip(`Claude Code süreci hata ile kapandı (çıkış ${exitCode ?? "?"})${suffix}`),
    en: clip(`The Claude Code process failed (exit ${exitCode ?? "?"})${suffix}`),
  };
}

export interface ClaudeJobOptions {
  key: string;
  startedAt: number;
  agent: ClaudeAgent;
  model: string;
  prompt: string;
  scratchDir: string;
  workerId: string;
  timeoutMs?: number;
  /** Alt sürece eklenen ortam değişkenleri */
  env?: Record<string, string>;
  /** CLI --disallowedTools kuralları */
  disallowedTools?: string[];
  /** Süreç kapandıktan sonra beklenen sonuç oluştu mu? */
  verify: (run: {
    exitCode: number | null;
    isError: boolean;
    /** Ajanın son mesajı */
    result: string;
  }) => boolean | Promise<boolean>;
  /** Süreç çıktısı kişisel veri içerebilir: hata metnine eklenmez */
  hideOutput?: boolean;
  onFail?: (error: JobError) => void | Promise<void>;
}

async function runJob(options: ClaudeJobOptions, job: ClaudeJob): Promise<void> {
  const { agent, model, prompt, scratchDir, workerId, verify, onFail } = options;
  const timeoutMs = options.timeoutMs ?? JOB_TIMEOUT_MS;

  const fail = async (error: JobError) => {
    if (job.status !== "running") return;
    job.status = "failed";
    job.error = error;
    try {
      await onFail?.(error);
    } catch {
      console.warn("Claude job failure handler failed:", options.key);
    }
  };
  const failToStart = (reason: string) =>
    fail({
      tr: `Claude Code süreci başlatılamadı: ${reason}`.slice(0, MAX_ERROR_LENGTH),
      en: `Could not start the Claude Code process: ${reason}`.slice(0, MAX_ERROR_LENGTH),
    });

  const cli = findClaudeCli();
  if (!cli) {
    await fail({
      tr: "Claude Code CLI bulunamadı. CLAUDE_CLI_PATH ile yolunu belirtin.",
      en: "Claude Code CLI was not found. Set its location with CLAUDE_CLI_PATH.",
    });
    return;
  }

  try {
    fs.mkdirSync(scratchDir, { recursive: true });
    const child = spawn(
      cli,
      [
        "-p",
        "--agent", agent,
        "--model", model,
        "--no-session-persistence",
        "--permission-mode", "dontAsk",
        ...toolArgs(agent),
        ...(options.disallowedTools?.length
          ? ["--disallowedTools", options.disallowedTools.join(",")]
          : []),
        "--strict-mcp-config",
        "--output-format", "json",
      ],
      {
        cwd: process.cwd(),
        env: { ...buildChildEnv(workerId, scratchDir), ...options.env },
        shell: false,
        stdio: ["pipe", "pipe", "pipe"],
        windowsHide: true,
      }
    );

    let stdout = "";
    let stderr = "";
    child.stdout.setEncoding("utf8").on("data", (chunk: string) => {
      stdout = (stdout + chunk).slice(-MAX_OUTPUT_LENGTH);
    });
    child.stderr.setEncoding("utf8").on("data", (chunk: string) => {
      stderr = (stderr + chunk).slice(-MAX_OUTPUT_LENGTH);
    });
    // Süreç prompt okunmadan kapanırsa EPIPE; sonuç "close" ile raporlanır
    child.stdin.on("error", () => {});
    child.stdin.end(prompt);

    await new Promise<void>((resolve) => {
      let killTimer: NodeJS.Timeout | undefined;
      let timedOut: Promise<void> | undefined;
      const timeout = setTimeout(() => {
        timedOut = fail(timeoutError(timeoutMs));
        child.kill("SIGTERM");
        killTimer = setTimeout(() => child.kill("SIGKILL"), KILL_GRACE_MS);
      }, timeoutMs);
      const finish = async (work: () => Promise<void>) => {
        clearTimeout(timeout);
        clearTimeout(killTimer);
        try {
          await timedOut;
          await work();
        } finally {
          resolve();
        }
      };

      child.on("error", (err) => void finish(() => failToStart(err.message)));
      child.on("close", (code) =>
        void finish(async () => {
          if (job.status !== "running") return;
          let isError = false;
          let detail = "";
          let result = "";
          try {
            const parsed = JSON.parse(stdout) as {
              is_error?: unknown;
              result?: unknown;
            };
            isError = parsed.is_error === true;
            if (typeof parsed.result === "string") detail = result = parsed.result;
          } catch {
            // JSON değil
          }
          detail = (detail || stderr || stdout).trim();
          let ok = false;
          try {
            ok = await verify({ exitCode: code, isError, result });
          } catch {
            ok = false;
          }
          if (ok) job.status = "done";
          else {
            // Giriş hatası metni sabittir; çıktının kendisi sızmaz
            const shown =
              options.hideOutput && !/not logged in/i.test(detail) ? "" : detail;
            await fail(describeFailure(cli, code, isError, shown));
          }
        })
      );
    });
  } catch (err) {
    await failToStart(err instanceof Error ? err.message : String(err));
  }
}

function drainQueue(): void {
  while (store.active < MAX_CONCURRENT_JOBS && store.queue.length > 0) {
    const task = store.queue.shift()!;
    store.active += 1;
    void task()
      .catch(() => {})
      .finally(() => {
        store.active -= 1;
        drainQueue();
      });
  }
}

/**
 * Ayrılmış bir işi kuyruğa alır; boş yer varsa hemen başlar. Zaman aşımı süreç
 * başlayınca işler. Hata fırlatmaz; sonuç iş kaydına yazılır.
 */
export function startJob(options: ClaudeJobOptions): void {
  const job = getJob(options.key);
  if (!job || job.startedAt !== options.startedAt) return;
  job.submitted = true;
  store.queue.push(() => runJob(options, job));
  drainQueue();
}
