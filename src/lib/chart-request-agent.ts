/** US-149: Notlu grafik taleplerini tek bir TA Bot süreci olarak çalıştırır. */
import { prisma } from "@/lib/prisma";
import { scheduleDatabaseJsonSync } from "@/lib/auto-backup-sync";
import {
  CLAUDE_MODEL_SONNET,
  JOB_TIMEOUT_MS,
  buildClaudePrompt,
  getJob,
  scratchDirFor,
  startJob,
} from "@/lib/claude-ta-runner";

export const chartJobKey = (id: string) => `chart|${id}`;

interface ChartPromptInput {
  id: string;
  symbol: string;
  chartType: string;
  timeframe: string;
  tradingViewLinks: string[];
  note: string | null;
}

export function buildChartPrompt(
  request: ChartPromptInput,
  revisionNote = ""
): string {
  // Bring your own methodology: write your instructions for this agent here.
  return [
    "Follow the rules in .agents/skills/role-ta-bot/SKILL.md.",
    "Task input:",
    JSON.stringify(Array.from(arguments)),
  ].join("\n");
}

/** Ayrılmış bir grafik işini başlatır; başarısız olursa kayıt FAILED olur. */
export function startChartJob(
  id: string,
  prompt: string,
  startedAt: number
): void {
  const scratchDir = scratchDirFor(id, startedAt);
  startJob({
    key: chartJobKey(id),
    startedAt,
    agent: "ta-bot",
    model: CLAUDE_MODEL_SONNET,
    prompt: buildClaudePrompt(prompt, scratchDir),
    scratchDir,
    workerId: id,
    verify: async () =>
      (await prisma.chartRequest.findUnique({ where: { id } }))?.status ===
      "COMPLETED",
    onFail: async () => {
      await prisma.chartRequest.updateMany({
        where: { id, status: "IN_PROGRESS" },
        data: { status: "FAILED" },
      });
      scheduleDatabaseJsonSync();
    },
  });
}

/**
 * GET yanıtı için: başarısız işin hata metnini ekler. Sunucu yeniden başladığı
 * için işi kaybolan notlu talep, kayda yazmadan FAILED gösterilir.
 */
export function withChartJobState<
  T extends {
    id: string;
    status: string;
    promptDispatchedAt: Date | null;
  },
>(item: T): T & { jobError?: string; jobErrorEn?: string } {
  const job = getJob(chartJobKey(item.id));
  if (job) {
    return job.status === "failed" && job.error
      ? { ...item, jobError: job.error.tr, jobErrorEn: job.error.en }
      : item;
  }
  const stale =
    item.status === "IN_PROGRESS" &&
    item.promptDispatchedAt !== null &&
    Date.now() - item.promptDispatchedAt.getTime() > JOB_TIMEOUT_MS;
  return stale
    ? {
        ...item,
        status: "FAILED",
        jobError: "Grafik işi tamamlanmadı (sunucu yeniden başlamış olabilir).",
        jobErrorEn: "The chart job did not finish (the server may have restarted).",
      }
    : item;
}
