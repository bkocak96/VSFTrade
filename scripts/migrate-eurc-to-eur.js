#!/usr/bin/env node
/**
 * Idempotent migration script for US-058:
 * Migrates PortfolioHolding & PortfolioTransaction records from EURC -> EUR (category: CASH).
 * If both EURC and EUR already exist, merges lots into EUR and recalculates quantity/avgCostUsd.
 */

const fs = require("fs");
const path = require("path");

const envPath = path.join(__dirname, "..", ".env");
if (fs.existsSync(envPath)) {
  const lines = fs.readFileSync(envPath, "utf8").split(/\r?\n/);
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eq = trimmed.indexOf("=");
    if (eq > 0) {
      const key = trimmed.slice(0, eq).trim();
      let val = trimmed.slice(eq + 1).trim();
      if (
        (val.startsWith('"') && val.endsWith('"')) ||
        (val.startsWith("'") && val.endsWith("'"))
      ) {
        val = val.slice(1, -1);
      }
      if (!process.env[key]) process.env[key] = val;
    }
  }
}

const { PrismaClient } = require("@prisma/client");
const prisma = new PrismaClient();

async function main() {
  console.log("[US-058 Migration] Checking EURC -> EUR records...");

  const eurcHolding = await prisma.portfolioHolding.findFirst({
    where: { ticker: { equals: "EURC", mode: "insensitive" } },
    include: { transactions: true },
  });

  const eurHolding = await prisma.portfolioHolding.findFirst({
    where: { ticker: { equals: "EUR", mode: "insensitive" } },
    include: { transactions: true },
  });

  if (!eurcHolding) {
    // Still normalize any stray PortfolioTransaction rows with ticker EURC
    const stray = await prisma.portfolioTransaction.updateMany({
      where: { ticker: { equals: "EURC", mode: "insensitive" } },
      data: { ticker: "EUR", category: "CASH" },
    });
    console.log(
      `[US-058 Migration] No EURC holding found. EUR exists=${Boolean(
        eurHolding
      )}, strayTxUpdated=${stray.count}. Done.`
    );
    return;
  }

  if (!eurHolding) {
    await prisma.$transaction(async (tx) => {
      await tx.portfolioHolding.update({
        where: { id: eurcHolding.id },
        data: { ticker: "EUR", category: "CASH" },
      });
      await tx.portfolioTransaction.updateMany({
        where: { holdingId: eurcHolding.id },
        data: { ticker: "EUR", category: "CASH" },
      });
    });
    console.log(
      `[US-058 Migration] Renamed EURC -> EUR (id=${eurcHolding.id}, qty=${eurcHolding.quantity}, avgCostUsd=${eurcHolding.avgCostUsd}, lots=${eurcHolding.transactions.length}).`
    );
  } else {
    // Merge EURC into existing EUR holding
    await prisma.$transaction(async (tx) => {
      await tx.portfolioTransaction.updateMany({
        where: { holdingId: eurcHolding.id },
        data: { holdingId: eurHolding.id, ticker: "EUR", category: "CASH" },
      });
      await tx.portfolioHolding.delete({ where: { id: eurcHolding.id } });

      const allLots = await tx.portfolioTransaction.findMany({
        where: { holdingId: eurHolding.id },
        orderBy: [{ date: "asc" }, { createdAt: "asc" }],
      });

      let runningQty = 0;
      let runningCost = 0;
      for (const lot of allLots) {
        const q = Number(lot.quantity || 0);
        const p = Number(lot.unitPriceUsd || 0);
        if (String(lot.type || "BUY").toUpperCase() === "SELL") {
          runningQty = Math.max(0, runningQty - q);
          runningCost = Math.max(0, runningCost - q * p);
        } else {
          runningQty += q;
          runningCost += q * p;
        }
      }
      const newAvg = runningQty > 0 ? runningCost / runningQty : eurHolding.avgCostUsd;
      await tx.portfolioHolding.update({
        where: { id: eurHolding.id },
        data: { quantity: runningQty, avgCostUsd: newAvg, category: "CASH" },
      });
    });
    console.log("[US-058 Migration] Merged EURC into existing EUR holding.");
  }
}

main()
  .catch((err) => {
    console.error("[US-058 Migration] Fatal error:", err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
