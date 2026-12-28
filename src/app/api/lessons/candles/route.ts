import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

/**
 * US-222 / US-247: derslerin mumları (`:3000` ve üye). Yalnızca veritabanından, yalnızca kapanmış
 * mumlar; ağ isteği ve yazma yoktur. İzin listesi derslerin gerçekten kullandığı serilerdir ve
 * gate.js `LESSON_SERIES` ile aynıdır. Gün içi (4h) aralık ister.
 */
const ALLOWED: Record<string, readonly string[]> = {
  BTCUSDT: ["1d", "1w", "4h"],
  ETHUSDT: ["1d"],
  DOTUSDT: ["1d"],
  XAUUSD: ["1d"],
  XAGUSD: ["1d"],
  GOOGL: ["1d"],
  ASML: ["1d"],
  "ASELS.IS": ["1d"],
  SPX: ["1w"],
};
const MAX_INTRADAY_ROWS = 2000;
/** Günlük ve haftalık seriler tam geçmişle okunur */
const MAX_ROWS = 20000;
/** 2100-01-01 */
const MAX_TIME = 4_102_444_800;

export async function GET(request: NextRequest) {
  const params = new URL(request.url).searchParams;
  const symbol = params.get("symbol") ?? "";
  const timeframe = params.get("timeframe") ?? "";
  if (!Object.hasOwn(ALLOWED, symbol) || !ALLOWED[symbol].includes(timeframe)) {
    return NextResponse.json({ error: "Unsupported symbol or timeframe" }, { status: 400 });
  }
  const intraday = timeframe === "4h";
  // Saniye cinsinden UNIX zamanı; gün içinde ikisi de zorunlu
  const from = params.has("from") ? Number(params.get("from")) : null;
  const to = params.has("to") ? Number(params.get("to")) : null;
  const valid = (t: number | null) => (t === null ? !intraday : Number.isInteger(t) && t >= 0 && t <= MAX_TIME);
  if (!valid(from) || !valid(to) || (from !== null && to !== null && to < from)) {
    return NextResponse.json({ error: "Invalid from/to" }, { status: 400 });
  }
  const limit = intraday ? MAX_INTRADAY_ROWS : MAX_ROWS;
  try {
    const rows = await prisma.marketCandle.findMany({
      where: {
        symbol,
        timeframe,
        isClosed: true,
        openTime: {
          ...(from === null ? {} : { gte: new Date(from * 1000) }),
          ...(to === null ? {} : { lte: new Date(to * 1000) }),
        },
      },
      orderBy: { openTime: "asc" },
      take: limit + 1,
      select: { openTime: true, open: true, high: true, low: true, close: true, volume: true, isClosed: true },
    });
    if (rows.length > limit) {
      return NextResponse.json({ error: `Range exceeds ${limit} candles` }, { status: 400 });
    }
    return NextResponse.json({
      candles: rows.map(({ openTime, ...row }) => ({ time: Math.floor(openTime.getTime() / 1000), ...row })),
    });
  } catch (error) {
    console.error("[lessons/candles]", error);
    return NextResponse.json({ error: "Database read failed" }, { status: 500 });
  }
}
