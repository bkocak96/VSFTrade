/**
 * US-152: Rapor üretmeden 1D / 3D / 1W makro seviyeleri çıkarır (US-165: yalnızca
 * seçilen dilimler). Ajan, rapor prompt'uyla ortak analiz kurallarından kısa bir seviye JSON'u yazar; sunucu
 * doğrulayıp TaAnalysisSnapshot'a reportMode "levels" ile kaydeder.
 */
import { NextRequest, NextResponse } from "next/server";
import fs from "fs";
import path from "path";
import { prisma } from "@/lib/prisma";
import {
  CLAUDE_MODEL_SONNET,
  JOB_TIMEOUT_MS,
  buildClaudePrompt,
  getJob,
  jobView,
  releaseJobs,
  reserveJobs,
  startJob,
  timeoutError,
} from "@/lib/claude-ta-runner";
import {
  conflictResponse,
  dryRunInfo,
  rejectUntrustedRequest,
} from "@/lib/agent-request";
import {
  buildTaLevelsPrompt,
  fetchLiveMarketSnapshot,
  fetchTaArchiveBlockForTicker,
  getLocalTodayDateString,
  isFromScratchNote,
  readTaDelta,
} from "@/lib/ta-report-prompt";
import {
  LEVELS_REPORT_MODE,
  loadHelperCandles,
  normalizeSnapshotTicker,
  parseLevelsJson,
  saveLevelsSnapshot,
} from "@/lib/ta-levels-snapshot";

const TIMEFRAMES = ["1D", "3D", "1W"] as const;
type Timeframe = (typeof TIMEFRAMES)[number];

/** Alan yoksa 1D; boş dizi veya geçersiz değer için null. Tekrarlar elenir. */
function parseTimeframes(raw: unknown): Timeframe[] | null {
  if (raw === undefined) return ["1D"];
  if (!Array.isArray(raw) || raw.length === 0) return null;
  if (!raw.every((v) => (TIMEFRAMES as readonly unknown[]).includes(v))) return null;
  return TIMEFRAMES.filter((tf) => raw.includes(tf));
}

const invalidTimeframes = () =>
  NextResponse.json(
    {
      success: false,
      error: "En az bir geçerli zaman dilimi seçin (1D, 3D, 1W).",
      errorEn: "Select at least one valid timeframe (1D, 3D, 1W).",
    },
    { status: 400 }
  );
const CATEGORIES = ["Stocks", "Crypto", "BIST", "Commodities"];

// Değişmediği için ajan başlatılmayan zaman dilimleri (HMR'de korunur)
const globalRuns = globalThis as typeof globalThis & {
  __vsfMacroUnchanged?: Set<string>;
};
const unchangedRuns = (globalRuns.__vsfMacroUnchanged ??= new Set<string>());

// Rapor ucuyla aynı temizlik: iş anahtarı birebir aynı olmalı
const cleanTickerOf = (raw: unknown) =>
  String(raw || "")
    .toUpperCase()
    .trim()
    .replace(/[^A-Z0-9._-]/g, "");

const jobKeyOf = (ticker: string, category: string, tf: Timeframe) =>
  `ta|${ticker}|${category}|${tf}|investing`;

const runIdOf = (key: string, startedAt: number) => `${key}|${startedAt}`;

async function readSnapshot(ticker: string, tf: Timeframe) {
  const row = await prisma.taAnalysisSnapshot.findFirst({
    where: {
      ticker: normalizeSnapshotTicker(ticker),
      timeframe: tf,
      reportMode: { in: ["investing", LEVELS_REPORT_MODE] },
    },
    orderBy: [{ reportDate: "desc" }, { updatedAt: "desc" }],
    select: {
      updatedAt: true,
      reportMode: true,
      reportDate: true,
      zonesJson: true,
      levelsJson: true,
    },
  });
  const count = (json: string | undefined) => {
    try {
      const parsed = JSON.parse(json || "[]");
      return Array.isArray(parsed) ? parsed.length : 0;
    } catch {
      return 0;
    }
  };
  return {
    updatedAt: row?.updatedAt.getTime() ?? 0,
    reportDate: row?.reportDate ?? null,
    reportMode: row?.reportMode ?? null,
    zonesCount: count(row?.zonesJson),
    levelsCount: count(row?.levelsJson),
  };
}

const isFresh = (
  snap: Awaited<ReturnType<typeof readSnapshot>>,
  startedAt: number
) =>
  snap.reportMode === LEVELS_REPORT_MODE &&
  snap.updatedAt >= startedAt &&
  snap.zonesCount + snap.levelsCount > 0;

/**
 * Her süreç kendi TMPDIR'ında çalışır: eşzamanlı işlerin mum önbellek dosyaları
 * (vsftrade_ta_<TICKER>_*.json) birbirini ezmez. Yol kısa tutulur.
 */
const makeTmpDir = () =>
  fs.realpathSync(fs.mkdtempSync(path.join("/tmp", "vsfm-")));
const removeDir = (dir: string) =>
  fs.rmSync(dir, { recursive: true, force: true });

/**
 * Rapordaki değişim kontrolü; hata olursa tam analiz gerekir. Veri motorunun
 * yazdığı mumlar da alınır (kayıtta startTime için).
 */
async function checkDelta(ticker: string, category: string, tf: Timeframe) {
  const tmp = makeTmpDir();
  let deltaStatus = "FULL_REANALYSIS_REQUIRED";
  let unchanged = false;
  try {
    const delta = await readTaDelta(ticker, category, tf, {
      ...process.env,
      TMPDIR: tmp,
    });
    deltaStatus = delta.deltaStatus;
    unchanged =
      deltaStatus === "UNCHANGED_FAST_REFRESH" &&
      ["investing", LEVELS_REPORT_MODE].includes(delta.snapMode);
  } catch {
    // tam analiz
  }
  const candles = loadHelperCandles(tmp, ticker, tf);
  removeDir(tmp);
  return { deltaStatus, unchanged, candles };
}

export async function POST(request: NextRequest) {
  const rejected = rejectUntrustedRequest(request);
  if (rejected) return rejected;

  const startedAt = Date.now();
  let keys: string[] = [];
  try {
    const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
    const ticker = cleanTickerOf(body.ticker);
    if (!ticker) {
      return NextResponse.json(
        {
          success: false,
          error: "Lütfen geçerli bir Ticker / Varlık sembolü girin (Örn: BTC, NVDA).",
          errorEn: "Please enter a valid ticker symbol (e.g. BTC, NVDA).",
        },
        { status: 400 }
      );
    }
    const requested = String(body.category || "").trim();
    const category = CATEGORIES.includes(requested) ? requested : "Crypto";
    const customNote = String(body.customNote || "").trim();
    const dryRun = Boolean(body.dryRun);
    const timeframes = parseTimeframes(body.timeframes);
    if (!timeframes) return invalidTimeframes();

    if (!dryRun) {
      keys = timeframes.map((tf) => jobKeyOf(ticker, category, tf));
      const busy = reserveJobs(keys, startedAt);
      if (busy) {
        keys = [];
        const tf = busy.split("|")[3];
        return conflictResponse(
          `${ticker} ${tf} için bir TA işi zaten çalışıyor.`,
          `A TA job for ${ticker} ${tf} is already running.`
        );
      }
    }

    // Not doluysa rapordaki gibi sonuca bakılmaz; her zaman dilimi ajana gider
    const deltas = await Promise.all(
      timeframes.map((tf) => checkDelta(ticker, category, tf))
    );
    const skip = (i: number) => !customNote && deltas[i].unchanged;

    const todayDate = getLocalTodayDateString();
    const needsAgent = timeframes.some((_, i) => dryRun || !skip(i));
    const [liveMarket, archiveBlock] = needsAgent
      ? await Promise.all([
          fetchLiveMarketSnapshot(ticker, category),
          isFromScratchNote(customNote)
            ? Promise.resolve("")
            : fetchTaArchiveBlockForTicker(ticker),
        ])
      : [null, ""];

    const items = timeframes.map((tf, i) => {
      // Scratch ve çıktı, sürecin kendi TMPDIR'ı altında: rol bekçisi yalnızca
      // oraya yazdırır. dryRun ve atlanan dilimler klasör açmaz.
      const tmp =
        !dryRun && !skip(i)
          ? makeTmpDir()
          : path.join("/private/tmp", "vsfm-dryrun");
      const scratchDir = path.join(tmp, "scratch");
      const outputFile = path.join(scratchDir, "levels.json");
      const prompt = buildClaudePrompt(
        buildTaLevelsPrompt({
          ticker,
          category,
          timeframe: tf,
          customNote,
          liveMarketSnapshot: liveMarket,
          taArchiveBlock: archiveBlock,
          outputFile,
        }),
        scratchDir
      );
      return {
        timeframe: tf,
        key: jobKeyOf(ticker, category, tf),
        tmp,
        scratchDir,
        outputFile,
        candles: deltas[i].candles,
        prompt,
        deltaStatus: deltas[i].deltaStatus,
        status: skip(i) ? ("unchanged" as const) : ("running" as const),
      };
    });

    if (!dryRun) {
      for (const item of items) {
        if (item.status === "unchanged") {
          unchangedRuns.add(runIdOf(item.key, startedAt));
          releaseJobs([item.key], startedAt);
          continue;
        }
        const { tmp } = item;
        startJob({
          key: item.key,
          startedAt,
          agent: "ta-bot",
          model: CLAUDE_MODEL_SONNET,
          prompt: item.prompt,
          scratchDir: item.scratchDir,
          workerId: `${ticker}_${item.timeframe}`,
          env: { TMPDIR: tmp },
          disallowedTools: ["Edit(./Analysis/**)"],
          verify: async ({ exitCode, isError }) => {
            if (exitCode !== 0 || isError || !fs.existsSync(item.outputFile)) {
              return false;
            }
            const cfg = parseLevelsJson(fs.readFileSync(item.outputFile, "utf8"));
            // Çıktı okundu: iş klasörü başarısızlıkta onFail ile silinir
            if (!cfg) return false;
            await saveLevelsSnapshot({
              cfg,
              candles: item.candles,
              ticker,
              category,
              timeframe: item.timeframe,
              reportDate: todayDate,
            });
            removeDir(tmp);
            return isFresh(await readSnapshot(ticker, item.timeframe), startedAt);
          },
          onFail: () => removeDir(tmp),
        });
      }
    }

    return NextResponse.json({
      success: true,
      ...(dryRun ? { dryRun: true, ...dryRunInfo("ta-bot", CLAUDE_MODEL_SONNET) } : {}),
      ticker,
      category,
      startedAt,
      model: CLAUDE_MODEL_SONNET,
      items: items.map((item) => ({
        timeframe: item.timeframe,
        status: item.status,
        deltaStatus: item.deltaStatus,
        ...(dryRun ? { prompt: item.prompt, model: CLAUDE_MODEL_SONNET } : {}),
      })),
    });
  } catch (error) {
    console.error("POST /api/ta-levels/generate failed:", error instanceof Error ? error.name : "");
    return NextResponse.json(
      {
        success: false,
        error: "Makro seviye işi başlatılamadı.",
        errorEn: "Could not start the macro levels job.",
      },
      { status: 500 }
    );
  } finally {
    // Süreci istenmemiş ayırmalar bırakılır
    releaseJobs(keys, startedAt);
  }
}

export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const ticker = cleanTickerOf(searchParams.get("ticker"));
  const requested = searchParams.get("category") || "";
  const category = CATEGORIES.includes(requested) ? requested : "Crypto";
  const startedAt = Number(searchParams.get("startedAt")) || 0;
  if (!ticker || !startedAt) {
    return NextResponse.json(
      { error: "ticker ve startedAt gerekli." },
      { status: 400 }
    );
  }

  const timeframes = parseTimeframes(
    searchParams.has("timeframes")
      ? searchParams.getAll("timeframes").flatMap((v) => v.split(","))
      : undefined
  );
  if (!timeframes) return invalidTimeframes();

  const items = await Promise.all(
    timeframes.map(async (tf) => {
      const key = jobKeyOf(ticker, category, tf);
      const snap = await readSnapshot(ticker, tf);
      const base = {
        timeframe: tf,
        zonesCount: snap.zonesCount,
        levelsCount: snap.levelsCount,
        reportDate: snap.reportDate,
      };
      if (unchangedRuns.has(runIdOf(key, startedAt))) {
        return { ...base, status: "unchanged" };
      }
      const job = getJob(key);
      if (job && job.startedAt === startedAt) {
        const view = jobView(job);
        return view.status === "failed"
          ? { ...base, status: "failed", error: view.error, errorEn: view.errorEn }
          : { ...base, status: view.status === "done" ? "completed" : "running" };
      }
      // Kayıt bellekte yok (sunucu yeniden başlamış veya yeni iş açılmış olabilir)
      if (isFresh(snap, startedAt)) return { ...base, status: "completed" };
      if (Date.now() - startedAt > JOB_TIMEOUT_MS) {
        const e = timeoutError(JOB_TIMEOUT_MS);
        return { ...base, status: "failed", error: e.tr, errorEn: e.en };
      }
      return { ...base, status: "running" };
    })
  );

  const has = (s: string) => items.some((i) => i.status === s);
  return NextResponse.json({
    ticker,
    status: has("running") ? "running" : has("failed") ? "failed" : "completed",
    items,
  });
}
