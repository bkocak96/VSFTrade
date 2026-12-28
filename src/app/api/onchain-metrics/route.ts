import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

/**
 * GET /api/onchain-metrics?asset=BTC
 *
 * Pure local PostgreSQL read from the `OnChainMetric` table (zero external API calls).
 * Serves daily historical on-chain metrics (Realized Cap, Supply, Transfer Volume,
 * MVRV, Market Cap, Price USD) to VSF Engine On-Chain Scripts.
 */
export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const rawAsset = searchParams.get("asset") || "BTC";
    const metaOnly = searchParams.get("metaOnly") === "1";
    const asset = rawAsset
      .toUpperCase()
      .trim()
      .replace(/USDT$|USD$|USDC$|BUSD$/i, "");

    if (!asset || !/^[A-Z0-9]{2,12}$/.test(asset)) {
      return NextResponse.json(
        { error: "Invalid asset parameter" },
        { status: 400 }
      );
    }

    if (metaOnly) {
      const agg = await prisma.onChainMetric.aggregate({
        where: { asset },
        _count: { _all: true },
        _min: { date: true },
        _max: { date: true, updatedAt: true },
      });
      return NextResponse.json({
        asset,
        count: agg._count._all || 0,
        firstDate: agg._min.date ? agg._min.date.toISOString().slice(0, 10) : null,
        latestDate: agg._max.date ? agg._max.date.toISOString().slice(0, 10) : null,
        lastSyncedAt: agg._max.updatedAt ? agg._max.updatedAt.toISOString() : null,
      });
    }

    const [records, agg] = await Promise.all([
      prisma.onChainMetric.findMany({
        where: { asset },
        orderBy: { date: "asc" },
        select: {
          date: true,
          priceUsd: true,
          marketCapUsd: true,
          mvrv: true,
          realizedCapUsd: true,
          supply: true,
          transferVolNtv: true,
        },
      }),
      prisma.onChainMetric.aggregate({
        where: { asset },
        _max: { updatedAt: true },
      }),
    ]);

    const rows = records.map((r) => ({
      time: Math.floor(r.date.getTime() / 1000),
      date: r.date.toISOString().slice(0, 10),
      priceUsd: r.priceUsd,
      marketCapUsd: r.marketCapUsd,
      mvrv: r.mvrv,
      realizedCapUsd: r.realizedCapUsd,
      supply: r.supply,
      transferVolNtv: r.transferVolNtv,
    }));

    return NextResponse.json({
      asset,
      count: rows.length,
      firstDate: rows.length > 0 ? rows[0].date : null,
      latestDate: rows.length > 0 ? rows[rows.length - 1].date : null,
      lastSyncedAt: agg._max.updatedAt ? agg._max.updatedAt.toISOString() : null,
      rows,
    });
  } catch (error) {
    console.error("GET /api/onchain-metrics error:", error);
    return NextResponse.json(
      { error: "Failed to fetch on-chain metrics from PostgreSQL" },
      { status: 500 }
    );
  }
}
