import { NextRequest, NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { scheduleDatabaseJsonSync } from "@/lib/auto-backup-sync";
import { generateChartsLocallyZeroToken } from "@/lib/local-chart-generator";
import type { TvChartSpec } from "@/lib/tv-vision-extractor";
import {
  CLAUDE_MODEL_SONNET,
  reserveJobs,
} from "@/lib/claude-ta-runner";
import {
  buildChartPrompt,
  chartJobKey,
  startChartJob,
  withChartJobState,
} from "@/lib/chart-request-agent";
import {
  dryRunInfo,
  rejectUntrustedRequest,
  runnerInfo,
} from "@/lib/agent-request";

const ALLOWED_TYPES = new Set(["TECHNICAL", "ONCHAIN"]);
const ALLOWED_STATUSES = new Set([
  "PENDING",
  "IN_PROGRESS",
  "COMPLETED",
  "FAILED",
]);

function normalizeLinks(raw: unknown): string[] {
  if (Array.isArray(raw)) {
    return raw
      .map((s) => String(s || "").trim())
      .filter((s) => s.length > 0);
  }
  if (typeof raw === "string") {
    return raw
      .split(/\r?\n/)
      .map((s) => s.trim())
      .filter((s) => s.length > 0);
  }
  return [];
}

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const statusParam = searchParams.get("status")?.trim().toUpperCase();
    const symbolParam = searchParams.get("symbol")?.trim().toUpperCase();

    const where: Record<string, unknown> = {};
    if (statusParam && ALLOWED_STATUSES.has(statusParam)) {
      where.status = statusParam;
    }
    if (symbolParam) {
      where.symbol = { contains: symbolParam, mode: "insensitive" };
    }

    const items = await prisma.chartRequest.findMany({
      where,
      orderBy: { createdAt: "desc" },
    });

    return NextResponse.json(items.map(withChartJobState));
  } catch (err) {
    console.error("GET /api/chart-requests error:", err);
    return NextResponse.json(
      { error: "Failed to load chart requests" },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  try {
    const rejected = rejectUntrustedRequest(request);
    if (rejected) return rejected;

    const body = await request.json();
    const dryRun = Boolean(body?.dryRun);
    const symbol = String(body?.symbol || "")
      .toUpperCase()
      .trim();
    if (!symbol) {
      return NextResponse.json(
        { error: "Symbol is required" },
        { status: 400 }
      );
    }

    const rawType = String(body?.chartType || "TECHNICAL")
      .toUpperCase()
      .trim();
    const chartType = ALLOWED_TYPES.has(rawType) ? rawType : "TECHNICAL";
    const rawTimeframe =
      typeof body?.timeframe === "string"
        ? body.timeframe.toUpperCase().trim()
        : "";
    const timeframe = rawTimeframe || "AUTO";
    const tradingViewLinks = normalizeLinks(body?.tradingViewLinks);
    const note = typeof body?.note === "string" ? body.note.trim() : "";

    const isZeroTokenLocal = note.length === 0;
    const mode: "ZERO_TOKEN_LOCAL" | "AGENT_DISPATCH" = isZeroTokenLocal
      ? "ZERO_TOKEN_LOCAL"
      : "AGENT_DISPATCH";

    if (dryRun) {
      return NextResponse.json({
        mode,
        dispatchStatus: "SKIPPED",
        dryRun: true,
        ...(isZeroTokenLocal
          ? {}
          : {
              ...dryRunInfo("ta-bot", CLAUDE_MODEL_SONNET),
              prompt: buildChartPrompt({
                id: "DRY_RUN",
                symbol,
                chartType,
                timeframe,
                tradingViewLinks,
                note,
              }),
            }),
      });
    }

    // Mode A: 0-Token Deterministic Local Generation (note is empty)
    if (isZeroTokenLocal) {
      const skipLocalRender =
        body?.dispatchToAgent === false || body?.runLocalGenerator === false;

      if (skipLocalRender) {
        const created = await prisma.chartRequest.create({
          data: {
            symbol,
            chartType,
            timeframe,
            tradingViewLinks,
            note: "",
            status: ALLOWED_STATUSES.has(String(body?.status || "").toUpperCase())
              ? String(body.status).toUpperCase()
              : "PENDING",
            generatedCharts: Array.isArray(body?.generatedCharts)
              ? body.generatedCharts.map(String).filter(Boolean)
              : [],
            chartSpecJson:
              body?.chartSpecJson !== undefined && body?.chartSpecJson !== null
                ? (body.chartSpecJson as Prisma.InputJsonValue)
                : Prisma.DbNull,
            analysisText:
              typeof body?.analysisText === "string" ? body.analysisText : null,
            promptDispatchedAt: null,
          },
        });
        scheduleDatabaseJsonSync();
        return NextResponse.json(
          { ...created, mode, dispatchStatus: "SKIPPED" },
          { status: 201 }
        );
      }

      if (!skipLocalRender && chartType === "TECHNICAL" && tradingViewLinks.length === 0) {
        return NextResponse.json(
          {
            error:
              "Please enter at least one TradingView link for technical chart generation.",
          },
          { status: 400 }
        );
      }

      const initialSpecJson =
        body?.chartSpecJson !== undefined && body?.chartSpecJson !== null
          ? (body.chartSpecJson as TvChartSpec | TvChartSpec[])
          : null;

      const created = await prisma.chartRequest.create({
        data: {
          symbol,
          chartType,
          timeframe,
          tradingViewLinks,
          note: "",
          status: "IN_PROGRESS",
          generatedCharts: [],
          chartSpecJson:
            initialSpecJson !== null
              ? (initialSpecJson as unknown as Prisma.InputJsonValue)
              : Prisma.DbNull,
          analysisText: null,
          promptDispatchedAt: null,
        },
      });

      try {
        const genResult = await generateChartsLocallyZeroToken({
          symbol,
          chartType,
          timeframe,
          tradingViewLinks,
          cachedSpecJson: initialSpecJson,
        });

        const completed = await prisma.chartRequest.update({
          where: { id: created.id },
          data: {
            status: "COMPLETED",
            generatedCharts: genResult.generatedCharts,
            ...(genResult.detectedTimeframe
              ? { timeframe: genResult.detectedTimeframe }
              : {}),
            ...(genResult.chartSpecJson !== undefined &&
            genResult.chartSpecJson !== null
              ? {
                  chartSpecJson:
                    genResult.chartSpecJson as unknown as Prisma.InputJsonValue,
                }
              : {}),
          },
        });

        scheduleDatabaseJsonSync();
        return NextResponse.json(
          {
            ...completed,
            mode: "ZERO_TOKEN_LOCAL",
            dispatchStatus: "LOCAL_COMPLETED",
          },
          { status: 201 }
        );
      } catch (genErr) {
        const errMessage =
          genErr instanceof Error ? genErr.message : "Local chart generation failed";
        const failed = await prisma.chartRequest.update({
          where: { id: created.id },
          data: {
            status: "FAILED",
          },
        });
        scheduleDatabaseJsonSync();
        return NextResponse.json(
          {
            ...failed,
            mode: "ZERO_TOKEN_LOCAL",
            dispatchStatus: "LOCAL_FAILED",
            error: errMessage,
          },
          { status: 500 }
        );
      }
    }

    // Mode B: Agent Dispatch (note is provided -> TA Bot job)
    const shouldDispatch = body?.dispatchToAgent !== false;
    const initialStatus = shouldDispatch
      ? "IN_PROGRESS"
      : ALLOWED_STATUSES.has(String(body?.status || "").toUpperCase())
      ? String(body.status).toUpperCase()
      : "PENDING";

    const created = await prisma.chartRequest.create({
      data: {
        symbol,
        chartType,
        timeframe,
        tradingViewLinks,
        note,
        status: initialStatus,
        generatedCharts: Array.isArray(body?.generatedCharts)
          ? body.generatedCharts.map(String).filter(Boolean)
          : [],
        chartSpecJson:
          body?.chartSpecJson !== undefined && body?.chartSpecJson !== null
            ? (body.chartSpecJson as Prisma.InputJsonValue)
            : Prisma.DbNull,
        analysisText:
          typeof body?.analysisText === "string" ? body.analysisText : null,
        promptDispatchedAt: shouldDispatch ? new Date() : null,
      },
    });

    let dispatchStatus: "DISPATCHED" | "SKIPPED" | "ERROR" = "SKIPPED";
    if (shouldDispatch) {
      const startedAt = Date.now();
      reserveJobs([chartJobKey(created.id)], startedAt);
      startChartJob(created.id, buildChartPrompt(created), startedAt);
      dispatchStatus = "DISPATCHED";
    }

    scheduleDatabaseJsonSync();

    return NextResponse.json(
      {
        ...created,
        mode,
        dispatchStatus,
        ...(shouldDispatch ? runnerInfo("ta-bot", CLAUDE_MODEL_SONNET) : {}),
      },
      { status: 201 }
    );
  } catch (err) {
    console.error("POST /api/chart-requests error:", err);
    return NextResponse.json(
      { error: "Failed to create chart request" },
      { status: 500 }
    );
  }
}
