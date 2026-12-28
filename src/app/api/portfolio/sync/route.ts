import { NextRequest, NextResponse } from "next/server";
import { conflictResponse, rejectUntrustedRequest } from "@/lib/agent-request";
import { syncPortfolioCandles } from "@/lib/portfolio-candle-sync";

/** US-155: "Fiyatları Yenile" — portföy mumlarını dış kaynaklardan DB'ye tamamlar. */
export async function POST(request: NextRequest) {
  const rejected = rejectUntrustedRequest(request);
  if (rejected) return rejected;
  try {
    const results = await syncPortfolioCandles();
    if (!results) {
      return conflictResponse(
        "Yenileme zaten çalışıyor.",
        "A refresh is already running."
      );
    }
    return NextResponse.json({
      success: true,
      failed: results.filter((r) => !r.ok).map((r) => r.symbol),
      retryAt: Math.max(0, ...results.map((r) => r.retryAt ?? 0)) || null,
      results,
    });
  } catch (error) {
    console.error("POST /api/portfolio/sync error:", error);
    return NextResponse.json(
      { success: false, error: "Portföy mumları senkronize edilemedi." },
      { status: 500 }
    );
  }
}
