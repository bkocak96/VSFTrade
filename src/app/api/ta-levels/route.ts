import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { normalizeSnapshotTicker } from "@/lib/ta-levels-snapshot";

function normalizeTaTimeframe(raw: string): string {
  const trimmed = String(raw || "").trim();
  if (!trimmed) return "";
  if (trimmed === "1M" || trimmed.toUpperCase() === "1MO") return "1M";
  return trimmed.toUpperCase();
}

function safeParseJsonArray(raw: string | null | undefined): unknown[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const rawSymbol =
      searchParams.get("symbol") || searchParams.get("ticker") || "";
    const rawTf =
      searchParams.get("timeframe") || searchParams.get("tf") || "";
    const rawMode = (searchParams.get("mode") || "").trim().toLowerCase();

    const ticker = normalizeSnapshotTicker(rawSymbol);
    const timeframe = normalizeTaTimeframe(rawTf);

    if (!ticker || !timeframe) {
      return NextResponse.json({ snapshot: null });
    }

    // Strict ticker + timeframe match — NEVER fall back to another timeframe
    const where: {
      ticker: string;
      timeframe: string;
      reportMode?: string;
    } = { ticker, timeframe };
    if (rawMode === "trading" || rawMode === "investing") {
      where.reportMode = rawMode;
    }

    const row = await prisma.taAnalysisSnapshot.findFirst({
      where,
      orderBy: [{ reportDate: "desc" }, { updatedAt: "desc" }],
    });

    if (!row) {
      return NextResponse.json({ snapshot: null });
    }

    return NextResponse.json({
      snapshot: {
        id: row.id,
        ticker: row.ticker,
        category: row.category,
        timeframe: row.timeframe,
        reportMode: row.reportMode,
        reportDate: row.reportDate,
        spotPrice: row.spotPrice,
        bias: row.bias,
        invalidationPrice: row.invalidationPrice,
        zones: safeParseJsonArray(row.zonesJson),
        levels: safeParseJsonArray(row.levelsJson),
        createdAt: row.createdAt,
        updatedAt: row.updatedAt,
      },
    });
  } catch (err) {
    console.error("GET /api/ta-levels error:", err);
    return NextResponse.json(
      {
        error:
          err instanceof Error ? err.message : "Failed to load TA Bot levels",
      },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  try {
    const body = (await request.json().catch(() => ({}))) as Record<
      string,
      unknown
    >;
    const ticker = normalizeSnapshotTicker(
      String(body.ticker || body.symbol || "")
    );
    const timeframe = normalizeTaTimeframe(
      String(body.timeframe || body.tf || "")
    );
    if (!ticker || !timeframe) {
      return NextResponse.json(
        { error: "ticker (or symbol) and timeframe are required" },
        { status: 400 }
      );
    }

    const category = String(body.category || "Crypto").trim() || "Crypto";
    const reportMode =
      String(body.reportMode || body.mode || "trading")
        .trim()
        .toLowerCase() === "investing"
        ? "investing"
        : "trading";
    const reportDate =
      String(body.reportDate || new Date().toISOString().slice(0, 10)).trim();
    const spotPrice = Number(body.spotPrice);
    if (!Number.isFinite(spotPrice)) {
      return NextResponse.json(
        { error: "spotPrice must be a valid finite number" },
        { status: 400 }
      );
    }

    const bias =
      body.bias !== undefined && body.bias !== null
        ? String(body.bias).trim()
        : null;
    const invNum =
      body.invalidationPrice !== undefined &&
      body.invalidationPrice !== null &&
      body.invalidationPrice !== ""
        ? Number(body.invalidationPrice)
        : null;
    const invalidationPrice =
      invNum !== null && Number.isFinite(invNum) ? invNum : null;

    const zones = Array.isArray(body.zones)
      ? body.zones
      : typeof body.zonesJson === "string"
      ? safeParseJsonArray(body.zonesJson)
      : [];
    const levels = Array.isArray(body.levels)
      ? body.levels
      : typeof body.levelsJson === "string"
      ? safeParseJsonArray(body.levelsJson)
      : [];

    let reportCfgJson = "{}";
    if (typeof body.reportCfgJson === "string") {
      reportCfgJson = body.reportCfgJson;
    } else if (body.reportCfg && typeof body.reportCfg === "object") {
      const sanitized = { ...(body.reportCfg as Record<string, unknown>) };
      delete sanitized.candles;
      if (
        sanitized.chartConfig &&
        typeof sanitized.chartConfig === "object"
      ) {
        const cc = {
          ...(sanitized.chartConfig as Record<string, unknown>),
        };
        delete cc.candles;
        sanitized.chartConfig = cc;
      }
      reportCfgJson = JSON.stringify(sanitized);
    }

    const saved = await prisma.taAnalysisSnapshot.upsert({
      where: {
        ticker_timeframe_reportMode_reportDate: {
          ticker,
          timeframe,
          reportMode,
          reportDate,
        },
      },
      update: {
        category,
        spotPrice,
        bias,
        invalidationPrice,
        zonesJson: JSON.stringify(zones),
        levelsJson: JSON.stringify(levels),
        reportCfgJson,
      },
      create: {
        ticker,
        category,
        timeframe,
        reportMode,
        reportDate,
        spotPrice,
        bias,
        invalidationPrice,
        zonesJson: JSON.stringify(zones),
        levelsJson: JSON.stringify(levels),
        reportCfgJson,
      },
    });

    return NextResponse.json({
      ok: true,
      snapshot: {
        id: saved.id,
        ticker: saved.ticker,
        category: saved.category,
        timeframe: saved.timeframe,
        reportMode: saved.reportMode,
        reportDate: saved.reportDate,
        spotPrice: saved.spotPrice,
        bias: saved.bias,
        invalidationPrice: saved.invalidationPrice,
        zones,
        levels,
      },
    });
  } catch (err) {
    console.error("POST /api/ta-levels error:", err);
    return NextResponse.json(
      {
        error:
          err instanceof Error ? err.message : "Failed to save TA Bot levels",
      },
      { status: 500 }
    );
  }
}

export async function DELETE(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const id = (searchParams.get("id") || "").trim();
    if (id) {
      await prisma.taAnalysisSnapshot.delete({ where: { id } }).catch(() => null);
      return NextResponse.json({ ok: true, deletedId: id });
    }
    const ticker = normalizeSnapshotTicker(
      searchParams.get("ticker") || searchParams.get("symbol") || ""
    );
    const timeframe = normalizeTaTimeframe(
      searchParams.get("timeframe") || searchParams.get("tf") || ""
    );
    const reportDate = (searchParams.get("reportDate") || "").trim();
    if (!ticker || !timeframe) {
      return NextResponse.json(
        { error: "id or ticker+timeframe required" },
        { status: 400 }
      );
    }
    const res = await prisma.taAnalysisSnapshot.deleteMany({
      where: {
        ticker,
        timeframe,
        ...(reportDate ? { reportDate } : {}),
      },
    });
    return NextResponse.json({ ok: true, deletedCount: res.count });
  } catch (err) {
    console.error("DELETE /api/ta-levels error:", err);
    return NextResponse.json(
      {
        error:
          err instanceof Error ? err.message : "Failed to delete TA snapshot",
      },
      { status: 500 }
    );
  }
}
