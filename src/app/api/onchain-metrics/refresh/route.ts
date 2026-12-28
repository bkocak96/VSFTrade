import { NextRequest, NextResponse } from "next/server";
import { syncOnChainAsset, type OnChainAsset } from "@/lib/onchain-sync";
import { RateLimitedError, runManual, withSeriesLock } from "@/lib/provider-guard";

const ALLOWED_ASSETS = new Set(["BTC", "ETH"]);

export async function POST(request: NextRequest) {
  try {
    let body: { asset?: unknown; symbol?: unknown } | null = null;
    try {
      body = (await request.json()) as { asset?: unknown; symbol?: unknown };
    } catch {
      return NextResponse.json(
        { error: "Invalid JSON request body" },
        { status: 400 }
      );
    }

    const rawInput =
      typeof body?.asset === "string" && body.asset.trim()
        ? body.asset
        : typeof body?.symbol === "string"
        ? body.symbol
        : "";

    const asset = rawInput
      .toUpperCase()
      .trim()
      .replace(/USDT$|USD$|USDC$|BUSD$/i, "");

    if (!ALLOWED_ASSETS.has(asset)) {
      return NextResponse.json(
        {
          error: `Unsupported on-chain asset "${rawInput}". Supported: BTC, ETH`,
        },
        { status: 400 }
      );
    }

    const result = await runManual(() =>
      withSeriesLock(`onchain:${asset}`, () => syncOnChainAsset(asset as OnChainAsset))
    );

    return NextResponse.json({
      ok: true,
      ...result,
      syncedAt: new Date().toISOString(),
    });
  } catch (error) {
    if (error instanceof RateLimitedError) {
      return NextResponse.json({ error: error.message }, { status: 429 });
    }
    console.error("POST /api/onchain-metrics/refresh error:", error);
    return NextResponse.json(
      {
        error:
          error instanceof Error
            ? error.message
            : "Failed to refresh on-chain metrics",
      },
      { status: 500 }
    );
  }
}
