import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

const SAMPLE_CHART_1 =
  "https://images.unsplash.com/photo-1611974789855-9c2a0a7236a3?auto=format&fit=crop&w=1600&q=85";
const SAMPLE_CHART_2 =
  "https://images.unsplash.com/photo-1642790106117-e829e14a795f?auto=format&fit=crop&w=1600&q=85";
const SAMPLE_CHART_3 =
  "https://images.unsplash.com/photo-1639762681485-074b7f938ba0?auto=format&fit=crop&w=1600&q=85";
const SAMPLE_CHART_4 =
  "https://images.unsplash.com/photo-1551288049-bebda4e38f71?auto=format&fit=crop&w=1600&q=85";
const SAMPLE_PDF_URL =
  "https://www.w3.org/WAI/ER/tests/xhtml/testfiles/resources/pdf/dummy.pdf";

async function main() {
  console.log("Seeding database...");

  // Clear existing records to make seed idempotent
  await prisma.paMaterial.deleteMany();
  await prisma.paTopic.deleteMany();
  await prisma.techAnalysis.deleteMany();
  await prisma.fundamental.deleteMany();

  // 1. Seed Technical Analysis records (ARB, ZRO, ETH, CC, LIT, MON, RENDER, EIGEN, TIA, ONDO)
  await prisma.techAnalysis.createMany({
    data: [
      {
        category: "BTC/ETH",
        ticker: "ETH",
        date: new Date("2026-10-15T12:00:00.000Z"),
        status: "Active",
        note: "Daily FVG fill expectation completed at $2,480. Price reacted strongly off the 200-EMA on the 4H timeframe with bullish divergence on RSI. Trailing stop moved to breakeven.",
        attachments: [SAMPLE_CHART_2, SAMPLE_PDF_URL],
      },
      {
        category: "ALTCOINS",
        ticker: "ARB",
        date: new Date("2026-10-15T12:00:00.000Z"),
        status: "Active",
        note: "Accumulation schematic (Wyckoff Spring) confirmed on Daily chart. Reclaimed $0.82 S/R flip level with rising volume. Targeting $1.05 macro inefficiency zone.",
        attachments: [SAMPLE_CHART_3, SAMPLE_PDF_URL],
      },
      {
        category: "ALTCOINS",
        ticker: "ZRO",
        date: new Date("2026-10-14T12:00:00.000Z"),
        status: "Pending",
        note: "4H Order Block & TraderSF_Imbalance confluence at $3.85. Waiting for liquidity sweep of equal lows before executing long setup targeting $4.60.",
        attachments: [SAMPLE_CHART_1],
      },
      {
        category: "ALTCOINS",
        ticker: "CC",
        date: new Date("2026-10-14T12:00:00.000Z"),
        status: "Pending",
        note: "Testing HTF range low demand zone after sweeping previous week low. Watching for 1H Market Structure Shift (ChoCh) confirmation.",
        attachments: [SAMPLE_CHART_4],
      },
      {
        category: "ALTCOINS",
        ticker: "LIT",
        date: new Date("2026-10-13T12:00:00.000Z"),
        status: "Canceled",
        note: "Price displaced above resistance before tapping our resting limit orders in the 4H FVG. Setup invalidated, orders canceled.",
        attachments: [SAMPLE_CHART_2],
      },
      {
        category: "ALTCOINS",
        ticker: "MON",
        date: new Date("2026-10-13T12:00:00.000Z"),
        status: "Active",
        note: "Strong breakout from multi-week compression wedge. Holding spot swing position with stop-loss below the 4H breaker block.",
        attachments: [SAMPLE_CHART_1],
      },
      {
        category: "ALTCOINS",
        ticker: "RENDER",
        date: new Date("2026-10-12T12:00:00.000Z"),
        status: "Active",
        note: "AI narrative leader reclaiming 200-SMA on Daily chart. Clean S/R flip at $5.40 offering high R:R continuation toward $6.80 supply zone.",
        attachments: [SAMPLE_CHART_3, SAMPLE_PDF_URL],
      },
      {
        category: "ALTCOINS",
        ticker: "EIGEN",
        date: new Date("2026-10-11T12:00:00.000Z"),
        status: "Pending",
        note: "Post-listing accumulation range forming. Bids laddered at the 0.618-0.786 Fibonacci retracement and unmitigated 4H bullish OB.",
        attachments: [SAMPLE_CHART_4],
      },
      {
        category: "ALTCOINS",
        ticker: "TIA",
        date: new Date("2026-10-10T12:00:00.000Z"),
        status: "Final",
        note: "Short squeeze from $4.80 demand zone reached full take-profit target at $6.15 (+3.4R) at weekly resistance.",
        attachments: [SAMPLE_CHART_2],
      },
      {
        category: "ALTCOINS",
        ticker: "ONDO",
        date: new Date("2026-10-09T12:00:00.000Z"),
        status: "Active",
        note: "RWA sector strength continues. Price respecting ascending channel support and 200-EMA on 4H timeframe. Targeting $0.95 liquidity pool.",
        attachments: [SAMPLE_CHART_1],
      },
    ],
  });

  // 2. Seed Fundamental & On-Chain records (ARB, ETH)
  await prisma.fundamental.createMany({
    data: [
      {
        asset: "ARB",
        date: new Date("2026-10-15T12:00:00.000Z"),
        note: "CVDD and Realized Price levels analysis: ARB on-chain Realized Price cohort sits near $0.78 while institutional smart money wallets have absorbed the recent cliff unlock via OTC desks (+12.4% wallet growth over 14 days).",
        attachments: [SAMPLE_CHART_3, SAMPLE_PDF_URL],
      },
      {
        asset: "ETH",
        date: new Date("2026-10-14T12:00:00.000Z"),
        note: "CVDD and Realized Price levels update: Ethereum MVRV pricing bands and Realized Price ($2,120) confirm strong macro accumulation floor. Staking inflows and negative exchange netflows point to tightening liquid supply.",
        attachments: [SAMPLE_CHART_4, SAMPLE_PDF_URL],
      },
    ],
  });

  // 3. Seed PA Class Topics & Materials
  const topicImbalance = await prisma.paTopic.create({
    data: {
      title: "TraderSF_Imbalance",
      materials: {
        create: [
          {
            title: "FVG & Imbalance Execution Playbook.pdf",
            type: "PDF",
            fileUrl: SAMPLE_PDF_URL,
          },
          {
            title: "TraderSF_Imbalance Indicator Settings",
            type: "IMG",
            fileUrl: SAMPLE_CHART_1,
          },
        ],
      },
    },
  });

  const topicPrevWeek = await prisma.paTopic.create({
    data: {
      title: "TraderSF_PrevWeekRange",
      materials: {
        create: [
          {
            title: "Previous Week High/Low Sweep Strategy.pdf",
            type: "PDF",
            fileUrl: SAMPLE_PDF_URL,
          },
          {
            title: "Monday Range & PWH/PWL Deviation Chart",
            type: "IMG",
            fileUrl: SAMPLE_CHART_2,
          },
        ],
      },
    },
  });

  const topicObSr = await prisma.paTopic.create({
    data: {
      title: "TraderSF_OB/SR",
      materials: {
        create: [
          {
            title: "High-Probability Order Block Checklist.pdf",
            type: "PDF",
            fileUrl: SAMPLE_PDF_URL,
          },
          {
            title: "HTF S/R Flip & Breaker Block Examples",
            type: "IMG",
            fileUrl: SAMPLE_CHART_3,
          },
          {
            title: "Invalidation & Stop-Loss Placement Rules.docx",
            type: "DOCX",
            fileUrl: SAMPLE_PDF_URL,
          },
        ],
      },
    },
  });

  const topicSmaDca = await prisma.paTopic.create({
    data: {
      title: "200-SMA / EMA DCA Strategies",
      materials: {
        create: [
          {
            title: "200-SMA & 200-EMA Mean Reversion Blueprint.pdf",
            type: "PDF",
            fileUrl: SAMPLE_PDF_URL,
          },
          {
            title: "Dynamic DCA Tranche Allocation Matrix.docx",
            type: "DOCX",
            fileUrl: SAMPLE_PDF_URL,
          },
          {
            title: "Historical Cycle 200-WMA Touchpoints",
            type: "IMG",
            fileUrl: SAMPLE_CHART_4,
          },
        ],
      },
    },
  });

  console.log("Seed completed successfully:", {
    topicsCreated: [
      topicImbalance.title,
      topicPrevWeek.title,
      topicObSr.title,
      topicSmaDca.title,
    ],
  });
}

main()
  .catch((e) => {
    console.error("Error seeding database:", e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
