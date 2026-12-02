/**
 * CLI Helper: Upsert Fundamental Investment Safety Score (0-100) into PostgreSQL FaSafetyScoreHistory
 * Usage: node scripts/upsert-fa-score.js <TICKER> <CATEGORY> <YYYY-MM-DD> <SCORE>
 * Example: node scripts/upsert-fa-score.jsRENDER Crypto 2026-10-21 82
 */

const fs = require("fs");
const path = require("path");
const { PrismaClient } = require("@prisma/client");

async function main() {
  const args = process.argv.slice(2);
  if (args.length < 4) {
    console.error(
      "Usage: node scripts/upsert-fa-score.js <TICKER> <CATEGORY> <YYYY-MM-DD> <SCORE>"
    );
    process.exit(1);
  }

  const ticker = String(args[0] || "")
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9._-]/g, "");
  const rawCategory = String(args[1] || "Stocks").trim();
  const validCategories = ["Stocks", "Crypto", "BIST", "Commodities"];
  const category =
    validCategories.find(
      (c) => c.toLowerCase() === rawCategory.toLowerCase()
    ) || "Stocks";
  const reportDate = String(args[2] || "").trim();
  const score = Math.round(Number(args[3]));

  if (!ticker) {
    console.error("Error: Invalid ticker.");
    process.exit(1);
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(reportDate)) {
    console.error(
      `Error: Invalid reportDate "${reportDate}". Expected YYYY-MM-DD.`
    );
    process.exit(1);
  }
  if (!Number.isFinite(score) || score < 0 || score > 100) {
    console.error(`Error: Invalid score "${args[3]}". Expected 0-100.`);
    process.exit(1);
  }

  const prisma = new PrismaClient();
  try {
    const id = `fascore_${ticker}_${reportDate}`;
    await prisma.$executeRaw`
      INSERT INTO "FaSafetyScoreHistory" ("id", "ticker", "category", "reportDate", "score", "createdAt", "updatedAt")
      VALUES (${id}, ${ticker}, ${category}, ${reportDate}, ${score}, NOW(), NOW())
      ON CONFLICT ("ticker", "reportDate")
      DO UPDATE SET
        "score" = EXCLUDED."score",
        "category" = EXCLUDED."category",
        "updatedAt" = NOW()
    `;

    // Also keep data/fa-scores-cache.json in sync if any PDFs for this ticker+date exist in cache
    const cacheFile = path.join(process.cwd(), "data", "fa-scores-cache.json");
    if (fs.existsSync(cacheFile)) {
      try {
        const cache = JSON.parse(fs.readFileSync(cacheFile, "utf8"));
        let updatedCache = false;
        const trPrefix = `FA/${category}/Turkish/${ticker}_`;
        const enPrefix = `FA/${category}/English/${ticker}_`;
        for (const key of Object.keys(cache)) {
          if (
            (key.startsWith(trPrefix) || key.startsWith(enPrefix)) &&
            key.includes(reportDate)
          ) {
            cache[key].score = score;
            updatedCache = true;
          }
        }
        if (updatedCache) {
          fs.writeFileSync(cacheFile, JSON.stringify(cache, null, 2), "utf8");
        }
      } catch {
        // Ignore cache sync errors
      }
    }

    console.log(
      `✅ Upserted FA Safety Score: ${ticker} (${category}) [${reportDate}] => ${score}/100`
    );
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((err) => {
  console.error("Failed to upsert FA safety score:", err);
  process.exit(1);
});
