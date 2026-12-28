import { requestPrioritySync } from "@/lib/auto-sync";
import { NextRequest, NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";

export interface PortfolioTransactionRecord {
  id: string;
  holdingId: string;
  ticker: string;
  category: string;
  type: string;
  quantity: number;
  unitPriceUsd: number;
  date: string;
  note: string | null;
  createdAt: string;
}

export interface PortfolioHoldingRecord {
  id: string;
  ticker: string;
  category: string;
  quantity: number;
  avgCostUsd: number;
  addedDate: string;
  transactions?: PortfolioTransactionRecord[];
}

export type CashSyncCurrency = "EUR" | "TRY";

export interface CashSyncResult {
  enabled: boolean;
  currency: CashSyncCurrency;
  direction: "DEDUCT" | "CREDIT" | "SKIPPED";
  requestedAmount: number;
  appliedAmount: number;
  fxRate: number;
  remainingQty: number;
  cashHoldingId?: string;
  cashTransactionId?: string;
  note?: string;
}

export interface EurSyncResult {
  enabled: boolean;
  direction: "DEDUCT" | "CREDIT" | "SKIPPED";
  requestedEur: number;
  appliedEur: number;
  eurUsdRate: number;
  remainingEurQty: number;
  eurHoldingId?: string;
  eurTransactionId?: string;
  note?: string;
}

function toEurSyncResult(sync: CashSyncResult | null): EurSyncResult | null {
  if (!sync || sync.currency !== "EUR") return null;
  return {
    enabled: sync.enabled,
    direction: sync.direction,
    requestedEur: sync.requestedAmount,
    appliedEur: sync.appliedAmount,
    eurUsdRate: sync.fxRate,
    remainingEurQty: sync.remainingQty,
    eurHoldingId: sync.cashHoldingId,
    eurTransactionId: sync.cashTransactionId,
    note: sync.note,
  };
}

function resolveCashCurrencyForCategory(
  effectiveCategory: string,
  requestedCashCurrency?: unknown
): CashSyncCurrency {
  const cat = String(effectiveCategory || "").toUpperCase();
  if (cat === "BIST") return "TRY";
  if (String(requestedCashCurrency || "").toUpperCase() === "TRY") return "TRY";
  return "EUR";
}

function isSelfCashTicker(
  ticker: string,
  cashCurrency: CashSyncCurrency
): boolean {
  const upper = String(ticker || "").trim().toUpperCase();
  if (cashCurrency === "EUR") return upper === "EUR";
  return upper === "TRY" || upper === "TL";
}

const VALID_CATEGORIES = new Set([
  "CRYPTO",
  "CASH",
  "STOCKS",
  "BIST",
  "COMMODITIES",
]);

const QTY_EPSILON = 1e-9;

export function normalizePortfolioTicker(
  rawTicker: string,
  category: string
): string {
  let t = String(rawTicker || "")
    .trim()
    .toUpperCase();
  if (category === "CRYPTO") {
    t = t.replace(/\/(USDT|USDC|USD|BUSD)$/i, "");
  } else if (category === "BIST") {
    t = t.replace(/\.IS$/i, "");
  }
  return t;
}

export function parseLocalNoonDate(dateStr?: string): Date {
  if (dateStr && /^\d{4}-\d{2}-\d{2}$/.test(dateStr)) {
    const [y, m, d] = dateStr.split("-").map(Number);
    return new Date(Date.UTC(y, m - 1, d, 12, 0, 0));
  }
  if (dateStr) {
    const parsed = new Date(dateStr);
    if (!Number.isNaN(parsed.getTime())) return parsed;
  }
  return new Date();
}

async function resolveLiveEurUsdRate(providedRate?: unknown): Promise<number> {
  const num = Number(providedRate);
  if (Number.isFinite(num) && num > 0) return num;

  // Try live Binance EURUSDT ticker
  try {
    const res = await fetch(
      "https://api.binance.com/api/v3/ticker/price?symbol=EURUSDT",
      { signal: AbortSignal.timeout(3500), cache: "no-store" }
    );
    if (res.ok) {
      const data = await res.json();
      const price = Number(data?.price);
      if (Number.isFinite(price) && price > 0) return price;
    }
  } catch {
    // Fallback below
  }

  // Fallback to EUR holding avgCostUsd if available
  try {
    const eurHolding = await prisma.portfolioHolding.findFirst({
      where: { ticker: { equals: "EUR", mode: "insensitive" } },
      select: { avgCostUsd: true },
    });
    if (eurHolding && eurHolding.avgCostUsd > 0) {
      return eurHolding.avgCostUsd;
    }
  } catch {
    // Fallback below
  }

  return 1.1248;
}

async function resolveLiveUsdTryRate(providedRate?: unknown): Promise<number> {
  const num = Number(providedRate);
  if (Number.isFinite(num) && num > 0) return num;

  // 1. Try live Binance USDTTRY ticker
  try {
    const res = await fetch(
      "https://api.binance.com/api/v3/ticker/price?symbol=USDTTRY",
      { signal: AbortSignal.timeout(3500), cache: "no-store" }
    );
    if (res.ok) {
      const data = await res.json();
      const price = Number(data?.price);
      if (Number.isFinite(price) && price > 0) return price;
    }
  } catch {
    // Fallback below
  }

  // 2. Try open.er-api.com USD/TRY rate
  try {
    const res = await fetch("https://open.er-api.com/v6/latest/USD", {
      signal: AbortSignal.timeout(3500),
      cache: "no-store",
    });
    if (res.ok) {
      const data = await res.json();
      const rate = Number(data?.rates?.TRY);
      if (Number.isFinite(rate) && rate > 0) return rate;
    }
  } catch {
    // Fallback below
  }

  // 3. Fallback to existing TRY/TL holding (1 / avgCostUsd) if available
  try {
    const tryHolding =
      (await prisma.portfolioHolding.findFirst({
        where: { ticker: { equals: "TRY", mode: "insensitive" } },
        select: { avgCostUsd: true },
      })) ||
      (await prisma.portfolioHolding.findFirst({
        where: { ticker: { equals: "TL", mode: "insensitive" } },
        select: { avgCostUsd: true },
      }));
    if (tryHolding && tryHolding.avgCostUsd > 0) {
      return 1 / tryHolding.avgCostUsd;
    }
  } catch {
    // Fallback below
  }

  return 49.47;
}

async function applyAutoCashSyncInTx(
  tx: Prisma.TransactionClient,
  opts: {
    cashCurrency: CashSyncCurrency;
    direction: "DEDUCT" | "CREDIT";
    targetTicker: string;
    totalUsd: number;
    fxRate: number;
    txDate: Date;
  }
): Promise<CashSyncResult> {
  const { cashCurrency, direction, targetTicker, totalUsd, fxRate, txDate } =
    opts;

  if (
    isSelfCashTicker(targetTicker, cashCurrency) ||
    !Number.isFinite(totalUsd) ||
    totalUsd <= 0 ||
    !Number.isFinite(fxRate) ||
    fxRate <= 0
  ) {
    return {
      enabled: true,
      currency: cashCurrency,
      direction: "SKIPPED",
      requestedAmount: 0,
      appliedAmount: 0,
      fxRate,
      remainingQty: 0,
      note: `Skipped ${cashCurrency} sync`,
    };
  }

  const cashDelta =
    cashCurrency === "TRY" ? totalUsd * fxRate : totalUsd / fxRate;
  const cashUnitPriceUsd = cashCurrency === "TRY" ? 1 / fxRate : fxRate;

  const cashHolding =
    cashCurrency === "TRY"
      ? (await tx.portfolioHolding.findFirst({
          where: { ticker: { equals: "TRY", mode: "insensitive" } },
        })) ||
        (await tx.portfolioHolding.findFirst({
          where: { ticker: { equals: "TL", mode: "insensitive" } },
        }))
      : await tx.portfolioHolding.findFirst({
          where: { ticker: { equals: "EUR", mode: "insensitive" } },
        });

  if (direction === "DEDUCT") {
    if (!cashHolding || cashHolding.quantity <= QTY_EPSILON) {
      return {
        enabled: true,
        currency: cashCurrency,
        direction: "DEDUCT",
        requestedAmount: cashDelta,
        appliedAmount: 0,
        fxRate,
        remainingQty: cashHolding?.quantity || 0,
        cashHoldingId: cashHolding?.id,
        note: `Insufficient or missing ${cashCurrency} balance; main BUY completed.`,
      };
    }

    const deductAmount = Math.min(cashHolding.quantity, cashDelta);
    const newCashQty = Math.max(0, cashHolding.quantity - deductAmount);

    const cashTx = await tx.portfolioTransaction.create({
      data: {
        holdingId: cashHolding.id,
        ticker: cashHolding.ticker,
        category: "CASH",
        type: "SELL",
        quantity: deductAmount,
        unitPriceUsd: cashUnitPriceUsd,
        date: txDate,
        note: `Auto-deducted for BUY ${targetTicker}`,
      },
    });

    await tx.portfolioHolding.update({
      where: { id: cashHolding.id },
      data: {
        quantity: newCashQty,
      },
    });

    return {
      enabled: true,
      currency: cashCurrency,
      direction: "DEDUCT",
      requestedAmount: cashDelta,
      appliedAmount: deductAmount,
      fxRate,
      remainingQty: newCashQty,
      cashHoldingId: cashHolding.id,
      cashTransactionId: cashTx.id,
      ...(deductAmount + QTY_EPSILON < cashDelta
        ? {
            note: `Partial ${cashCurrency} deduction (balance depleted to 0); main BUY completed.`,
          }
        : {}),
    };
  }

  // CREDIT (from SELL)
  if (cashHolding) {
    const oldQty = Number(cashHolding.quantity) || 0;
    const oldAvg = Number(cashHolding.avgCostUsd) || 0;
    const newCashQty = oldQty + cashDelta;
    const newCashAvg =
      oldAvg > 0
        ? (oldQty * oldAvg + cashDelta * cashUnitPriceUsd) / newCashQty
        : cashUnitPriceUsd;

    const cashTx = await tx.portfolioTransaction.create({
      data: {
        holdingId: cashHolding.id,
        ticker: cashHolding.ticker,
        category: "CASH",
        type: "BUY",
        quantity: cashDelta,
        unitPriceUsd: cashUnitPriceUsd,
        date: txDate,
        note: `Auto-credited from SELL ${targetTicker}`,
      },
    });

    await tx.portfolioHolding.update({
      where: { id: cashHolding.id },
      data: {
        quantity: newCashQty,
        avgCostUsd: newCashAvg,
      },
    });

    return {
      enabled: true,
      currency: cashCurrency,
      direction: "CREDIT",
      requestedAmount: cashDelta,
      appliedAmount: cashDelta,
      fxRate,
      remainingQty: newCashQty,
      cashHoldingId: cashHolding.id,
      cashTransactionId: cashTx.id,
    };
  }

  // Create new CASH holding (EUR or TRY) if it doesn't exist
  const createdCash = await tx.portfolioHolding.create({
    data: {
      ticker: cashCurrency,
      category: "CASH",
      quantity: cashDelta,
      avgCostUsd: cashUnitPriceUsd,
      addedDate: txDate,
      transactions: {
        create: {
          ticker: cashCurrency,
          category: "CASH",
          type: "BUY",
          quantity: cashDelta,
          unitPriceUsd: cashUnitPriceUsd,
          date: txDate,
          note: `Auto-credited from SELL ${targetTicker}`,
        },
      },
    },
    include: { transactions: true },
  });

  return {
    enabled: true,
    currency: cashCurrency,
    direction: "CREDIT",
    requestedAmount: cashDelta,
    appliedAmount: cashDelta,
    fxRate,
    remainingQty: cashDelta,
    cashHoldingId: createdCash.id,
    cashTransactionId: createdCash.transactions[0]?.id,
  };
}

export async function GET() {
  try {
    const rows = await prisma.portfolioHolding.findMany({
      include: {
        transactions: {
          orderBy: [{ date: "desc" }, { createdAt: "desc" }],
        },
      },
      orderBy: [{ addedDate: "desc" }, { ticker: "asc" }],
    });

    return NextResponse.json(rows);
  } catch (error) {
    console.error("GET /api/portfolio error:", error);
    return NextResponse.json(
      { error: "Portföy verileri yüklenemedi." },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const rawType = String(body.type || body.action || "BUY")
      .trim()
      .toUpperCase();
    const txType = rawType === "SELL" ? "SELL" : "BUY";

    const rawCategory = String(body.category || "CRYPTO").toUpperCase();
    const category = VALID_CATEGORIES.has(rawCategory) ? rawCategory : "CRYPTO";
    const ticker = normalizePortfolioTicker(body.ticker, category);
    const holdingId =
      typeof body.holdingId === "string" && body.holdingId.trim().length > 0
        ? body.holdingId.trim()
        : null;
    const quantity = Number(body.quantity);
    const rawUnitPrice =
      body.unitPriceUsd !== undefined &&
      body.unitPriceUsd !== null &&
      body.unitPriceUsd !== ""
        ? Number(body.unitPriceUsd)
        : 0;
    const txDate = parseLocalNoonDate(body.date || body.addedDate);
    const note =
      typeof body.note === "string" && body.note.trim().length > 0
        ? body.note.trim()
        : null;
    const autoSyncCash = Boolean(body.autoSyncCash ?? body.autoSyncEur);

    if (!ticker && !holdingId) {
      return NextResponse.json(
        { error: "Lütfen geçerli bir ürün kodu (Ticker) girin." },
        { status: 400 }
      );
    }

    if (!Number.isFinite(quantity) || quantity <= 0) {
      return NextResponse.json(
        { error: "Lütfen 0'dan büyük geçerli bir adet (Quantity) girin." },
        { status: 400 }
      );
    }

    if (!Number.isFinite(rawUnitPrice) || rawUnitPrice < 0) {
      return NextResponse.json(
        { error: "Lütfen 0 veya daha büyük geçerli bir birim fiyat girin." },
        { status: 400 }
      );
    }

    const unitPriceUsd = rawUnitPrice;
    const totalUsd = quantity * unitPriceUsd;

    // ─── SELL FLOW (Net Cost Basis / Effective Avg Cost + Optional EUR/TRY Credit) ───
    if (txType === "SELL") {
      const existing = holdingId
        ? await prisma.portfolioHolding.findUnique({ where: { id: holdingId } })
        : await prisma.portfolioHolding.findFirst({
            where: {
              ticker: {
                equals: ticker,
                mode: "insensitive",
              },
            },
          });

      if (!existing) {
        return NextResponse.json(
          { error: "Satılacak varlık portföyünüzde bulunamadı." },
          { status: 404 }
        );
      }

      const oldQuantity = Number(existing.quantity) || 0;
      const oldAvgCostUsd = Number(existing.avgCostUsd) || 0;

      if (quantity > oldQuantity + QTY_EPSILON) {
        return NextResponse.json(
          { error: "Mevcut adetten fazlasını satamazsınız." },
          { status: 400 }
        );
      }

      const oldCostBasis = oldQuantity * oldAvgCostUsd;
      const sellProceeds = quantity * unitPriceUsd;
      const realizedPnlUsd = (unitPriceUsd - oldAvgCostUsd) * quantity;

      const sellCashCurrency = resolveCashCurrencyForCategory(
        existing.category,
        body.cashCurrency
      );
      const sellIsSelfCash = isSelfCashTicker(
        existing.ticker,
        sellCashCurrency
      );
      const sellFxRate =
        autoSyncCash && !sellIsSelfCash
          ? sellCashCurrency === "TRY"
            ? await resolveLiveUsdTryRate(body.usdTryRate)
            : await resolveLiveEurUsdRate(body.eurUsdRate)
          : 0;

      // Full close (100% sell)
      if (Math.abs(oldQuantity - quantity) <= QTY_EPSILON) {
        const cashSync = await prisma.$transaction(async (tx) => {
          await tx.portfolioHolding.delete({
            where: { id: existing.id },
          });

          if (autoSyncCash) {
            return applyAutoCashSyncInTx(tx, {
              cashCurrency: sellCashCurrency,
              direction: "CREDIT",
              targetTicker: existing.ticker,
              totalUsd: sellProceeds,
              fxRate: sellFxRate,
              txDate,
            });
          }
          return null;
        });

        const eurSync = toEurSyncResult(cashSync);

        return NextResponse.json(
          {
            closed: true,
            id: existing.id,
            ticker: existing.ticker,
            category: existing.category,
            quantity: 0,
            avgCostUsd: 0,
            realizedPnlUsd,
            ...(cashSync ? { cashSync } : {}),
            ...(eurSync ? { eurSync } : {}),
          },
          { status: 200 }
        );
      }

      // Partial sell -> Net Cost Basis recalculation
      const newQuantity = oldQuantity - quantity;
      const remainingCostBasis = Math.max(0, oldCostBasis - sellProceeds);
      const newAvgCostUsd = remainingCostBasis / newQuantity;

      const { updated, cashSync } = await prisma.$transaction(async (tx) => {
        await tx.portfolioTransaction.create({
          data: {
            holdingId: existing.id,
            ticker: existing.ticker,
            category: existing.category,
            type: "SELL",
            quantity,
            unitPriceUsd,
            date: txDate,
            note,
          },
        });

        const updatedHolding = await tx.portfolioHolding.update({
          where: { id: existing.id },
          data: {
            quantity: newQuantity,
            avgCostUsd: newAvgCostUsd,
          },
          include: {
            transactions: {
              orderBy: [{ date: "desc" }, { createdAt: "desc" }],
            },
          },
        });

        let syncRes: CashSyncResult | null = null;
        if (autoSyncCash) {
          syncRes = await applyAutoCashSyncInTx(tx, {
            cashCurrency: sellCashCurrency,
            direction: "CREDIT",
            targetTicker: existing.ticker,
            totalUsd: sellProceeds,
            fxRate: sellFxRate,
            txDate,
          });
        }

        return { updated: updatedHolding, cashSync: syncRes };
      });

      const eurSync = toEurSyncResult(cashSync);

      return NextResponse.json(
        {
          ...updated,
          realizedPnlUsd,
          ...(cashSync ? { cashSync } : {}),
          ...(eurSync ? { eurSync } : {}),
        },
        { status: 200 }
      );
    }

    // ─── BUY FLOW (Weighted Average Cost Merge / New Holding + Optional EUR/TRY Deduct) ───
    const existing = await prisma.portfolioHolding.findFirst({
      where: {
        ticker: {
          equals: ticker,
          mode: "insensitive",
        },
      },
      include: {
        _count: {
          select: { transactions: true },
        },
      },
    });

    const effectiveBuyCategory = existing ? existing.category : category;
    const effectiveBuyTicker = existing ? existing.ticker : ticker;
    const buyCashCurrency = resolveCashCurrencyForCategory(
      effectiveBuyCategory,
      body.cashCurrency
    );
    const buyIsSelfCash = isSelfCashTicker(effectiveBuyTicker, buyCashCurrency);
    const buyFxRate =
      autoSyncCash && !buyIsSelfCash
        ? buyCashCurrency === "TRY"
          ? await resolveLiveUsdTryRate(body.usdTryRate)
          : await resolveLiveEurUsdRate(body.eurUsdRate)
        : 0;

    if (existing) {
      const { merged, cashSync } = await prisma.$transaction(async (tx) => {
        const oldQuantity = Number(existing.quantity) || 0;
        const oldAvgCostUsd = Number(existing.avgCostUsd) || 0;
        const hasHistory = (existing._count?.transactions || 0) > 0;
        const newQuantity = oldQuantity + quantity;
        const newAvgCostUsd =
          oldAvgCostUsd > 0 || hasHistory
            ? (oldQuantity * oldAvgCostUsd + quantity * unitPriceUsd) /
              newQuantity
            : unitPriceUsd;

        await tx.portfolioTransaction.create({
          data: {
            holdingId: existing.id,
            ticker: existing.ticker,
            category: existing.category,
            type: "BUY",
            quantity,
            unitPriceUsd,
            date: txDate,
            note,
          },
        });

        const updatedHolding = await tx.portfolioHolding.update({
          where: { id: existing.id },
          data: {
            quantity: newQuantity,
            avgCostUsd: newAvgCostUsd,
          },
          include: {
            transactions: {
              orderBy: [{ date: "desc" }, { createdAt: "desc" }],
            },
          },
        });

        let syncRes: CashSyncResult | null = null;
        if (autoSyncCash) {
          syncRes = await applyAutoCashSyncInTx(tx, {
            cashCurrency: buyCashCurrency,
            direction: "DEDUCT",
            targetTicker: existing.ticker,
            totalUsd,
            fxRate: buyFxRate,
            txDate,
          });
        }

        return { merged: updatedHolding, cashSync: syncRes };
      });

      const eurSync = toEurSyncResult(cashSync);

      return NextResponse.json(
        {
          ...merged,
          ...(cashSync ? { cashSync } : {}),
          ...(eurSync ? { eurSync } : {}),
        },
        { status: 200 }
      );
    }

    // Create new PortfolioHolding + initial PortfolioTransaction atomically
    const { created, cashSync } = await prisma.$transaction(async (tx) => {
      const createdHolding = await tx.portfolioHolding.create({
        data: {
          ticker,
          category,
          quantity,
          avgCostUsd: unitPriceUsd,
          addedDate: txDate,
          transactions: {
            create: {
              ticker,
              category,
              type: "BUY",
              quantity,
              unitPriceUsd,
              date: txDate,
              note,
            },
          },
        },
        include: {
          transactions: {
            orderBy: [{ date: "desc" }, { createdAt: "desc" }],
          },
        },
      });

      let syncRes: CashSyncResult | null = null;
      if (autoSyncCash) {
        syncRes = await applyAutoCashSyncInTx(tx, {
          cashCurrency: buyCashCurrency,
          direction: "DEDUCT",
          targetTicker: ticker,
          totalUsd,
          fxRate: buyFxRate,
          txDate,
        });
      }

      return { created: createdHolding, cashSync: syncRes };
    });

    const eurSync = toEurSyncResult(cashSync);
    // US-159: yeni varlığın geçmişi otomatik turda öne alınır
    requestPrioritySync(created.ticker, created.category);

    return NextResponse.json(
      {
        ...created,
        ...(cashSync ? { cashSync } : {}),
        ...(eurSync ? { eurSync } : {}),
      },
      { status: 201 }
    );
  } catch (error) {
    console.error("POST /api/portfolio error:", error);
    return NextResponse.json(
      { error: "Portföy işlemi kaydedilirken bir hata oluştu." },
      { status: 500 }
    );
  }
}
