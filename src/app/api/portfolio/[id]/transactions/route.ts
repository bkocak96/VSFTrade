import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const holding = await prisma.portfolioHolding.findUnique({
      where: { id },
      include: {
        transactions: {
          orderBy: [{ date: "desc" }, { createdAt: "desc" }],
        },
      },
    });

    if (!holding) {
      return NextResponse.json(
        { error: "Portföy varlığı bulunamadı." },
        { status: 404 }
      );
    }

    return NextResponse.json(holding.transactions);
  } catch (error) {
    console.error("GET /api/portfolio/[id]/transactions error:", error);
    return NextResponse.json(
      { error: "Alım geçmişi yüklenemedi." },
      { status: 500 }
    );
  }
}
