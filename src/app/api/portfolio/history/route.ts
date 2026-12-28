import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { loadPortfolioMarket, toUsd } from "@/lib/portfolio-db-pricing";

/**
 * US-155: Günlük portföy değeri yalnızca yerel DB mumlarından hesaplanır
 * (dış ağ yok). Her nokta o günün döviz kurunu taşır.
 */
export interface PortfolioHistoryPoint {
  date: string;
  totalUsd: number;
  cryptoUsd: number;
  cashUsd: number;
  stocksUsd: number;
  commoditiesUsd: number;
  bistUsd: number;
  eurUsd: number;
  usdTry: number;
}

export interface PortfolioHistorySummary {
  startDate: string;
  endDate: string;
  startValueUsd: number;
  currentValueUsd: number;
  netChangeUsd: number;
  netChangePct: number;
  highValueUsd: number;
  highDate: string;
  lowValueUsd: number;
  lowDate: string;
}

function buildDateGrid(startDateStr: string, endDateStr: string): string[] {
  const dates: string[] = [];
  const cur = new Date(`${startDateStr}T12:00:00Z`);
  const end = new Date(`${endDateStr}T12:00:00Z`);
  while (cur <= end) {
    dates.push(cur.toISOString().slice(0, 10));
    cur.setUTCDate(cur.getUTCDate() + 1);
  }
  return dates;
}

export async function GET() {
  try {
    const holdings = await prisma.portfolioHolding.findMany({
      include: {
        transactions: {
          orderBy: [{ date: "asc" }, { createdAt: "asc" }],
        },
      },
      orderBy: { addedDate: "asc" },
    });
    const todayStr = new Date().toISOString().slice(0, 10);

    let points: PortfolioHistoryPoint[] = [];
    if (holdings.length > 0) {
      const earliestMs = Math.min(
        ...holdings.flatMap((h) =>
          h.transactions.length > 0
            ? h.transactions.map((t) => t.date.getTime())
            : [h.addedDate.getTime()]
        )
      );
      const grid = buildDateGrid(
        new Date(earliestMs).toISOString().slice(0, 10),
        todayStr
      );
      const market = await loadPortfolioMarket(holdings, earliestMs);

      points = grid.map((date, i) => {
        // Son nokta, üstteki toplamla aynı olsun diye en son mum ve kurla hesaplanır
        const isLast = i === grid.length - 1;
        const eurUsd = isLast ? market.latestFx.eurUsd : market.eurUsdOn(date);
        const usdTry = isLast ? market.latestFx.usdTry : market.usdTryOn(date);
        const sums = { CRYPTO: 0, CASH: 0, STOCKS: 0, COMMODITIES: 0, BIST: 0 };

        holdings.forEach((h, idx) => {
          let qty = 0;
          if (h.transactions.length > 0) {
            for (const t of h.transactions) {
              if (t.date.toISOString().slice(0, 10) <= date) {
                qty += String(t.type).toUpperCase() === "SELL" ? -t.quantity : t.quantity;
              }
            }
          } else if (h.addedDate.toISOString().slice(0, 10) <= date) {
            qty = h.quantity;
          }
          if (qty <= 0) return;

          const asset = market.assets[idx];
          const unitUsd = asset.hasData
            ? toUsd(
                isLast ? asset.latestNative() : asset.nativeOn(date),
                asset.currency,
                eurUsd,
                usdTry
              )
            : h.avgCostUsd;
          const category = String(h.category).toUpperCase().trim();
          if (category in sums) sums[category as keyof typeof sums] += qty * unitUsd;
        });

        const total = Object.values(sums).reduce((a, b) => a + b, 0);
        return {
          date,
          totalUsd: Number(total.toFixed(2)),
          cryptoUsd: Number(sums.CRYPTO.toFixed(2)),
          cashUsd: Number(sums.CASH.toFixed(2)),
          stocksUsd: Number(sums.STOCKS.toFixed(2)),
          commoditiesUsd: Number(sums.COMMODITIES.toFixed(2)),
          bistUsd: Number(sums.BIST.toFixed(2)),
          eurUsd,
          usdTry,
        };
      });
    }

    const first = points[0];
    const last = points[points.length - 1];
    const high = points.reduce((a, p) => (p.totalUsd > a.totalUsd ? p : a), first);
    const low = points.reduce((a, p) => (p.totalUsd < a.totalUsd ? p : a), first);
    const startValueUsd = first?.totalUsd || 0;
    const currentValueUsd = last?.totalUsd || 0;
    const netChangeUsd = currentValueUsd - startValueUsd;

    const summary: PortfolioHistorySummary = {
      startDate: first?.date || todayStr,
      endDate: last?.date || todayStr,
      startValueUsd,
      currentValueUsd,
      netChangeUsd: Number(netChangeUsd.toFixed(2)),
      netChangePct:
        startValueUsd > 0 ? Number(((netChangeUsd / startValueUsd) * 100).toFixed(2)) : 0,
      highValueUsd: high?.totalUsd || 0,
      highDate: high?.date || todayStr,
      lowValueUsd: low?.totalUsd || 0,
      lowDate: low?.date || todayStr,
    };

    return NextResponse.json({ interval: "1d", points, summary });
  } catch (error) {
    console.error("GET /api/portfolio/history error:", error);
    return NextResponse.json(
      { error: "Portföy tarihsel değişim verisi hesaplanamadı." },
      { status: 500 }
    );
  }
}
