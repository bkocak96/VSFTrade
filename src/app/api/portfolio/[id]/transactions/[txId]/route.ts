import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

export async function DELETE(
  _request: NextRequest,
  context: { params: Promise<{ id: string; txId: string }> }
) {
  try {
    const { id, txId } = await context.params;

    const existingTx = await prisma.portfolioTransaction.findFirst({
      where: { id: txId, holdingId: id },
    });

    if (!existingTx) {
      return NextResponse.json(
        { error: "Silinecek işlem lotu bulunamadı." },
        { status: 404 }
      );
    }

    const result = await prisma.$transaction(async (tx) => {
      await tx.portfolioTransaction.delete({
        where: { id: txId },
      });

      // Chronological replay (date ASC, createdAt ASC) using Net Cost Basis rules
      const remainingAsc = await tx.portfolioTransaction.findMany({
        where: { holdingId: id },
        orderBy: [{ date: "asc" }, { createdAt: "asc" }],
      });

      const holding = await tx.portfolioHolding.findUnique({
        where: { id },
      });

      if (!holding) {
        return { holding: null, remainingCount: 0, preservedFallback: false };
      }

      if (remainingAsc.length > 0) {
        let runningQty = 0;
        let runningCostBasis = 0;

        for (const lot of remainingAsc) {
          const qty = Number(lot.quantity || 0);
          const price = Number(lot.unitPriceUsd || 0);
          const lotType = String(lot.type || "BUY").toUpperCase();

          if (lotType === "SELL") {
            runningQty = Math.max(0, runningQty - qty);
            runningCostBasis = Math.max(0, runningCostBasis - qty * price);
          } else {
            runningQty += qty;
            runningCostBasis += qty * price;
          }
        }

        const newAvgCostUsd =
          runningQty > 0 ? runningCostBasis / runningQty : 0;

        const updatedHolding = await tx.portfolioHolding.update({
          where: { id },
          data: {
            quantity: runningQty,
            avgCostUsd: newAvgCostUsd,
          },
          include: {
            transactions: {
              orderBy: [{ date: "desc" }, { createdAt: "desc" }],
            },
          },
        });

        return {
          holding: updatedHolding,
          remainingCount: remainingAsc.length,
          preservedFallback: false,
        };
      }

      // No remaining lots: preserve existing holding quantity and avgCostUsd
      const preservedHolding = await tx.portfolioHolding.findUnique({
        where: { id },
        include: {
          transactions: {
            orderBy: [{ date: "desc" }, { createdAt: "desc" }],
          },
        },
      });

      return {
        holding: preservedHolding,
        remainingCount: 0,
        preservedFallback: true,
      };
    });

    return NextResponse.json({
      success: true,
      deletedId: txId,
      holding: result.holding,
      remainingCount: result.remainingCount,
      preservedFallback: result.preservedFallback,
    });
  } catch (error) {
    console.error("DELETE /api/portfolio/[id]/transactions/[txId] error:", error);
    return NextResponse.json(
      { error: "İşlem lotu silinirken hata oluştu." },
      { status: 500 }
    );
  }
}
