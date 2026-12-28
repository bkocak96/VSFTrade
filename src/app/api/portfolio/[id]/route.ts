import { requestPrioritySync } from "@/lib/auto-sync";
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { normalizePortfolioTicker, parseLocalNoonDate } from "../route";

const VALID_CATEGORIES = new Set([
  "CRYPTO",
  "CASH",
  "STOCKS",
  "BIST",
  "COMMODITIES",
]);

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const body = await request.json();

    const current = await prisma.portfolioHolding.findUnique({
      where: { id },
    });

    if (!current) {
      return NextResponse.json(
        { error: "Güncellenecek kayıt bulunamadı." },
        { status: 404 }
      );
    }

    const rawCategory = body.category
      ? String(body.category).toUpperCase()
      : current.category;
    const category = VALID_CATEGORIES.has(rawCategory)
      ? rawCategory
      : current.category;

    const ticker =
      body.ticker !== undefined
        ? normalizePortfolioTicker(body.ticker, category)
        : current.ticker;

    const quantity =
      body.quantity !== undefined ? Number(body.quantity) : current.quantity;

    const avgCostUsd =
      body.avgCostUsd !== undefined
        ? Number(body.avgCostUsd)
        : current.avgCostUsd;

    const addedDate =
      body.addedDate !== undefined
        ? parseLocalNoonDate(String(body.addedDate))
        : current.addedDate;

    if (!ticker) {
      return NextResponse.json(
        { error: "Ürün kodu (Ticker) boş olamaz." },
        { status: 400 }
      );
    }

    if (!Number.isFinite(quantity) || quantity <= 0) {
      return NextResponse.json(
        { error: "Adet (Quantity) 0'dan büyük olmalıdır." },
        { status: 400 }
      );
    }

    if (!Number.isFinite(avgCostUsd) || avgCostUsd < 0) {
      return NextResponse.json(
        { error: "Ortalama maliyet (avgCostUsd) 0 veya daha büyük olmalıdır." },
        { status: 400 }
      );
    }

    // Check duplicate ticker if changed
    const duplicate = await prisma.portfolioHolding.findFirst({
      where: {
        ticker: { equals: ticker, mode: "insensitive" },
        id: { not: id },
      },
      select: { id: true, ticker: true },
    });

    if (duplicate) {
      return NextResponse.json(
        {
          error: `"${ticker}" kodu başka bir kayıtta zaten mevcut! Çift kayıt oluşturulamaz.`,
        },
        { status: 409 }
      );
    }

    const updated = await prisma.portfolioHolding.update({
      where: { id },
      data: {
        ticker,
        category,
        quantity,
        avgCostUsd,
        addedDate,
      },
      include: {
        transactions: {
          orderBy: [{ date: "desc" }, { createdAt: "desc" }],
        },
      },
    });

    // US-159: kod/kategori değiştiyse yeni serinin geçmişi öne alınır
    requestPrioritySync(updated.ticker, updated.category);

    return NextResponse.json(updated);
  } catch (error) {
    console.error("PATCH /api/portfolio/[id] error:", error);
    return NextResponse.json(
      { error: "Portföy kaydı güncellenirken hata oluştu." },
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
    await prisma.portfolioHolding.delete({
      where: { id },
    });
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("DELETE /api/portfolio/[id] error:", error);
    return NextResponse.json(
      { error: "Portföy kaydı silinirken hata oluştu." },
      { status: 500 }
    );
  }
}
