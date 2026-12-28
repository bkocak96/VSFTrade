import { NextRequest, NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { scheduleDatabaseJsonSync } from "@/lib/auto-backup-sync";
import { generateLocalCharts } from "@/lib/local-chart-generator";
import type { TvChartSpec } from "@/lib/tv-vision-extractor";
import {
  CLAUDE_MODEL_SONNET,
  releaseJobs,
  reserveJobs,
} from "@/lib/claude-ta-runner";
import {
  buildChartPrompt,
  chartJobKey,
  startChartJob,
} from "@/lib/chart-request-agent";
import {
  conflictResponse,
  dryRunInfo,
  rejectUntrustedRequest,
  runnerInfo,
} from "@/lib/agent-request";
import fs from "fs";
import path from "path";

const BRANDED_CHARTS_DIR = path.resolve(
  process.cwd(),
  "exports",
  "Branded_Charts"
);
const ALLOWED_IMAGE_EXTS = new Set([".png", ".jpg", ".jpeg", ".webp"]);

const ALLOWED_TYPES = new Set(["TECHNICAL", "ONCHAIN"]);
const ALLOWED_STATUSES = new Set([
  "PENDING",
  "IN_PROGRESS",
  "COMPLETED",
  "FAILED",
]);

async function cleanupUnreferencedChartFiles(
  candidateNames: string[]
): Promise<string[]> {
  const deletedFiles: string[] = [];
  const uniqueCharts = Array.from(
    new Set(
      (candidateNames || [])
        .map((n) => String(n || "").trim())
        .filter(Boolean)
    )
  );

  for (const rawName of uniqueCharts) {
    if (
      rawName.includes("..") ||
      rawName.includes("/") ||
      rawName.includes("\\") ||
      rawName.includes("\0")
    ) {
      continue;
    }
    const safeName = path.basename(rawName);
    if (safeName !== rawName) continue;
    const ext = path.extname(safeName).toLowerCase();
    if (!ALLOWED_IMAGE_EXTS.has(ext)) continue;

    // Shared reference guard: skip deletion if another ChartRequest still references this file
    const remainingRefs = await prisma.chartRequest.count({
      where: {
        generatedCharts: { has: safeName },
      },
    });
    if (remainingRefs > 0) continue;

    const resolvedPath = path.resolve(BRANDED_CHARTS_DIR, safeName);
    if (!resolvedPath.startsWith(BRANDED_CHARTS_DIR + path.sep)) continue;

    try {
      if (fs.existsSync(resolvedPath) && fs.statSync(resolvedPath).isFile()) {
        fs.unlinkSync(resolvedPath);
        deletedFiles.push(safeName);
      }
    } catch (unlinkErr) {
      console.warn(`Could not delete chart file ${safeName}:`, unlinkErr);
    }
  }

  return deletedFiles;
}

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  let reservedKeys: string[] = [];
  const startedAt = Date.now();
  try {
    const rejected = rejectUntrustedRequest(request);
    if (rejected) return rejected;

    const { id } = await context.params;
    const existing = await prisma.chartRequest.findUnique({ where: { id } });
    if (!existing) {
      return NextResponse.json(
        { error: "Chart request not found" },
        { status: 404 }
      );
    }

    const body = await request.json();
    const dryRun = Boolean(body?.dryRun);
    const updateData: Record<string, unknown> = {};

    if (typeof body?.symbol === "string" && body.symbol.trim()) {
      updateData.symbol = body.symbol.toUpperCase().trim();
    }
    if (typeof body?.chartType === "string") {
      const ct = body.chartType.toUpperCase().trim();
      if (ALLOWED_TYPES.has(ct)) updateData.chartType = ct;
    }
    if (typeof body?.timeframe === "string" && body.timeframe.trim()) {
      updateData.timeframe = body.timeframe.toUpperCase().trim();
    }
    if (Array.isArray(body?.tradingViewLinks)) {
      updateData.tradingViewLinks = body.tradingViewLinks
        .map((s: unknown) => String(s || "").trim())
        .filter((s: string) => s.length > 0);
    }
    if (typeof body?.note === "string") {
      updateData.note = body.note.trim();
    }
    if (typeof body?.status === "string") {
      const st = body.status.toUpperCase().trim();
      if (ALLOWED_STATUSES.has(st)) updateData.status = st;
    }
    if (Array.isArray(body?.generatedCharts)) {
      updateData.generatedCharts = body.generatedCharts
        .map((s: unknown) => path.basename(String(s || "").trim()))
        .filter((s: string) => s.length > 0);
    }
    if (body?.analysisText !== undefined) {
      updateData.analysisText =
        body.analysisText === null ? null : String(body.analysisText);
    }
    if (body?.chartSpecJson !== undefined) {
      updateData.chartSpecJson =
        body.chartSpecJson === null
          ? Prisma.DbNull
          : (body.chartSpecJson as Prisma.InputJsonValue);
    }

    let dispatchStatus: "DISPATCHED" | "SKIPPED" | "ERROR" = "SKIPPED";
    const isDispatchAction = body?.action === "dispatch";
    const revisionNote =
      typeof body?.revisionNote === "string" ? body.revisionNote.trim() : "";

    if (dryRun) {
      const needsAgent = isDispatchAction && revisionNote.length > 0;
      return NextResponse.json({
        dryRun: true,
        dispatchStatus: "SKIPPED",
        ...(needsAgent
          ? {
              ...dryRunInfo("ta-bot", CLAUDE_MODEL_SONNET),
              prompt: buildChartPrompt(
                { ...existing, ...updateData } as typeof existing,
                revisionNote
              ),
            }
          : {}),
      });
    }

    if (isDispatchAction) {
      const key = chartJobKey(id);
      if (reserveJobs([key], startedAt)) {
        return conflictResponse(
          "Bu grafik talebi zaten işleniyor.",
          "This chart request is already being processed."
        );
      }
      reservedKeys = [key];
    }

    // Mode A (Revision with empty note): 0-Token Local Chart Refresh (no agent)
    if (isDispatchAction && revisionNote.length === 0) {
      // Yerel yenileme ajan süreci kullanmaz
      releaseJobs(reservedKeys, startedAt);
      reservedKeys = [];

      const targetSymbol =
        typeof updateData.symbol === "string"
          ? updateData.symbol
          : existing.symbol;
      const targetChartType =
        typeof updateData.chartType === "string"
          ? updateData.chartType
          : existing.chartType;
      const targetTimeframe =
        typeof updateData.timeframe === "string"
          ? updateData.timeframe
          : existing.timeframe;
      const targetLinks = Array.isArray(updateData.tradingViewLinks)
        ? (updateData.tradingViewLinks as string[])
        : existing.tradingViewLinks;

      if (body?.runLocalGenerator === false) {
        const updated = await prisma.chartRequest.update({
          where: { id },
          data: updateData,
        });
        scheduleDatabaseJsonSync();
        return NextResponse.json({
          ...updated,
          mode: "ZERO_TOKEN_LOCAL",
          dispatchStatus: "SKIPPED",
        });
      }

      const cachedSpec = (
        body?.chartSpecJson !== undefined
          ? body.chartSpecJson
          : existing.chartSpecJson
      ) as TvChartSpec | TvChartSpec[] | null;

      try {
        const genResult = await generateLocalCharts({
          symbol: targetSymbol,
          chartType: targetChartType,
          timeframe: targetTimeframe,
          tradingViewLinks: targetLinks,
          cachedSpecJson: cachedSpec,
          existingCharts: existing.generatedCharts || [],
        });

        const updated = await prisma.chartRequest.update({
          where: { id },
          data: {
            ...updateData,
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

        // Clean up any old PNGs that are no longer in generatedCharts and unreferenced elsewhere
        const newSet = new Set(genResult.generatedCharts);
        const obsoleteFiles = (existing.generatedCharts || []).filter(
          (f) => !newSet.has(f)
        );
        const cleanedFiles = await cleanupUnreferencedChartFiles(obsoleteFiles);

        scheduleDatabaseJsonSync();
        return NextResponse.json({
          ...updated,
          mode: "ZERO_TOKEN_LOCAL",
          dispatchStatus: "LOCAL_COMPLETED",
          cleanedFiles,
        });
      } catch (genErr) {
        const errMessage =
          genErr instanceof Error
            ? genErr.message
            : "Local chart refresh failed";
        const failed = await prisma.chartRequest.update({
          where: { id },
          data: {
            ...updateData,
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

    // Mode B (Revision with note): Agent Dispatch to TA Bot
    if (isDispatchAction) {
      updateData.status = "IN_PROGRESS";
      updateData.promptDispatchedAt = new Date();
      const baseNote =
        typeof updateData.note === "string" ? updateData.note : existing.note;
      updateData.note = baseNote
        ? `${baseNote}\n[Revision] ${revisionNote}`
        : `[Revision] ${revisionNote}`;
    }

    const updated = await prisma.chartRequest.update({
      where: { id },
      data: updateData,
    });

    if (isDispatchAction && body?.dispatchToAgent !== false) {
      startChartJob(id, buildChartPrompt(updated, revisionNote), startedAt);
      reservedKeys = [];
      dispatchStatus = "DISPATCHED";
    }
    // SKIPPED: ayrılan iş kullanılmadı
    releaseJobs(reservedKeys, startedAt);

    scheduleDatabaseJsonSync();

    return NextResponse.json(
      isDispatchAction
        ? {
            ...updated,
            mode: "AGENT_DISPATCH",
            dispatchStatus,
            ...runnerInfo("ta-bot", CLAUDE_MODEL_SONNET),
          }
        : updated
    );
  } catch (err) {
    releaseJobs(reservedKeys, startedAt);
    console.error("PATCH /api/chart-requests/[id] error:", err);
    return NextResponse.json(
      { error: "Failed to update chart request" },
      { status: 500 }
    );
  }
}

export async function DELETE(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const existing = await prisma.chartRequest.findUnique({ where: { id } });
    if (!existing) {
      return NextResponse.json(
        { error: "Chart request not found" },
        { status: 404 }
      );
    }

    await prisma.chartRequest.delete({ where: { id } });
    const deletedFiles = await cleanupUnreferencedChartFiles(
      existing.generatedCharts || []
    );

    scheduleDatabaseJsonSync();

    return NextResponse.json({ deleted: true, id, deletedFiles });
  } catch (err) {
    console.error("DELETE /api/chart-requests/[id] error:", err);
    return NextResponse.json(
      { error: "Failed to delete chart request" },
      { status: 500 }
    );
  }
}
