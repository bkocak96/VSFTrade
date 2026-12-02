import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { GET as getPortfolioPrices } from "@/app/api/portfolio/prices/route";
import { GET as getAnalysisPdfs } from "@/app/api/analysis-pdfs/route";
import { getLatestFaSafetyScoresMapFromDb } from "@/lib/fa-score-history";
import fs from "fs";
import path from "path";

export interface CroFaSafetyTierItem {
  ticker: string;
  category: string;
  score: number;
  weightPct: number;
  valueUsd: number;
  latestFaDate?: string;
}

export interface CroFaSafetyTierGroup {
  count: number;
  usd: number;
  pctOfTotal: number;
  items: CroFaSafetyTierItem[];
}

export interface CroLivePortfolioSummary {
  totalHoldingsCount: number;
  totalUsd: number;
  totalEur: number;
  totalTry: number;
  totalBtc: number;
  cashUsd: number;
  cashSharePct: number;
  cryptoUsd: number;
  cryptoSharePct: number;
  btcEthShareOfCryptoPct: number;
  altcoinShareOfCryptoPct: number;
  longTailCount: number;
  categoryAllocation: Record<
    string,
    { usd: number; pct: number; count: number }
  >;
  holdingsSortedByWeight: Array<{
    ticker: string;
    category: string;
    quantity: number;
    unitPriceUsd: number;
    valueUsd: number;
    weightPct: number;
    safetyScore?: number | null;
    safetyTier?: "HIGH" | "MEDIUM" | "SPECULATIVE" | "UNRATED";
    latestFaDate?: string;
  }>;
  untrackedInTechAnalysis: string[];
  activeNotInPortfolio: string[];
  faSafetySummary?: {
    weightedPortfolioScore: number;
    weightedRiskAssetsScore: number;
    ratedHoldingsCount: number;
    totalUniqueFaAssetsIndexed: number;
    categoryScores: Record<
      string,
      { weightedScore: number; count: number; usd: number; pct: number }
    >;
    tiers: {
      high: CroFaSafetyTierGroup;
      medium: CroFaSafetyTierGroup;
      speculative: CroFaSafetyTierGroup;
    };
    highWeightLowSafetyAlerts: Array<{
      ticker: string;
      category: string;
      score: number;
      weightPct: number;
      valueUsd: number;
      reason: string;
    }>;
  };
}

export interface CroPortfolioStats {
  totalAnalyses: number;
  activeCount: number;
  pendingCount: number;
  finalCount: number;
  canceledCount: number;
  staleCount: number;
  potentialMismatchCount: number;
  fundamentalCount: number;
  referenceDate: string;
  categoryBreakdown: Record<
    string,
    { active: number; pending: number; total: number }
  >;
  activeSetups: Array<{
    id: string;
    ticker: string;
    category: string;
    date: string;
    daysOld: number;
    isStale: boolean;
    hasClosureKeyword: boolean;
    note: string;
  }>;
  pendingSetups: Array<{
    id: string;
    ticker: string;
    category: string;
    date: string;
    daysOld: number;
    isStale: boolean;
    hasClosureKeyword: boolean;
    note: string;
  }>;
  livePortfolio?: CroLivePortfolioSummary;
}

export interface CroReport {
  id: string;
  pairId?: string;
  language?: "TR" | "ENG";
  createdAt: string;
  source: "web-ai" | "cro-agent";
  riskScore: number;
  riskLevel: "Düşük" | "Orta" | "Yüksek" | "Kritik";
  executiveSummary: string;
  portfolioSnapshot: {
    activeCount: number;
    pendingCount: number;
    finalCount: number;
    canceledCount: number;
    staleCount: number;
    potentialMismatchCount: number;
    categoryBreakdown: Record<
      string,
      { active: number; pending: number; total: number }
    >;
  };
  sections: {
    exposureAndCorrelation: string;
    strategyAudit: string;
    statusAndStaleAudit: string;
    psychologyAndPerformance: string;
  };
}

const CLOSURE_REGEX =
  /\b(satt[ıi]m|kapatt[ıi]m|kapat[ıi]ld[ıi]|stop oldum|stopland[ıi]m|stop olduk|hedef geldi|tp oldum|tp geldi|iptal ettim|iptal oldu|nakite ge[çc]tim|[çc][ıi]kt[ıi]m|kar ald[ıi]m ve kapatt[ıi]m)\b/i;

function getReportsFilePath(): string {
  const dataDir = path.join(process.cwd(), "data");
  if (!fs.existsSync(dataDir)) {
    fs.mkdirSync(dataDir, { recursive: true });
  }
  return path.join(dataDir, "cro-reports.json");
}

function readSavedReports(): CroReport[] {
  try {
    const filePath = getReportsFilePath();
    if (!fs.existsSync(filePath)) {
      return [];
    }
    const raw = fs.readFileSync(filePath, "utf8");
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.map((r: CroReport) => ({
      ...r,
      language: r.language === "ENG" ? "ENG" : "TR",
    }));
  } catch {
    return [];
  }
}

function writeSavedReports(reports: CroReport[]): void {
  const filePath = getReportsFilePath();
  fs.writeFileSync(filePath, JSON.stringify(reports, null, 2), "utf8");
}

function getCroAgentConversationId(): string {
  const fallbackId = "c99bdc7b-d596-445c-8a61-a61204122b76";
  try {
    const regPath = path.join(process.cwd(), "data", "agent-registry.json");
    if (fs.existsSync(regPath)) {
      const parsed = JSON.parse(fs.readFileSync(regPath, "utf8"));
      const fromObj = parsed?.agents?.CRO?.conversationId;
      if (typeof fromObj === "string" && fromObj.trim().length > 10) {
        return fromObj.trim();
      }
      const fromFlat = parsed?.cro;
      if (typeof fromFlat === "string" && fromFlat.trim().length > 10) {
        return fromFlat.trim();
      }
    }
  } catch {
    // Fallback on read error
  }
  return fallbackId;
}

function readPlaybookFromDisk(): string {
  const parts: string[] = [];
  try {
    const skillPath = path.join(
      process.cwd(),
      ".agents",
      "skills",
      "role-cro",
      "SKILL.md"
    );
    if (fs.existsSync(skillPath)) {
      parts.push(
        `=== CRO ROL KURALLARI (.agents/skills/role-cro/SKILL.md) ===\n${fs.readFileSync(
          skillPath,
          "utf8"
        )}`
      );
    }
  } catch {
    // Ignore skill read error
  }
  try {
    const playbookPath = path.join(process.cwd(), "CRO_PLAYBOOK.md");
    if (fs.existsSync(playbookPath)) {
      parts.push(
        `=== CRO STRATEJİ EL KİTABI (CRO_PLAYBOOK.md) ===\n${fs.readFileSync(
          playbookPath,
          "utf8"
        )}`
      );
    }
  } catch {
    // Ignore playbook read error
  }
  return parts.length > 0
    ? parts.join("\n\n")
    : "# CRO_PLAYBOOK.md bulunamadı.";
}

function getGeminiApiKey(): string | undefined {
  if (process.env.GEMINI_API_KEY?.trim()) {
    return process.env.GEMINI_API_KEY.trim();
  }
  try {
    const envPath = path.join(process.cwd(), ".env");
    if (fs.existsSync(envPath)) {
      const content = fs.readFileSync(envPath, "utf8");
      const match = content.match(
        /^\s*GEMINI_API_KEY\s*=\s*["']?([^"'\r\n]+)["']?/m
      );
      if (match?.[1]?.trim()) {
        return match[1].trim();
      }
    }
  } catch {
    // Ignore .env read errors
  }
  return undefined;
}

/**
 * 100% READ-ONLY portfolio inspection helper.
 * Never performs any write/update/delete on Prisma models.
 */
async function gatherReadOnlyPortfolioData() {
  const [
    techRecords,
    fundamentalRecords,
    portfolioHoldings,
    pricesRes,
    initialDbFaScores,
  ] = await Promise.all([
    prisma.techAnalysis.findMany({
      orderBy: { date: "desc" },
    }),
    prisma.fundamental.findMany({
      orderBy: { date: "desc" },
    }),
    prisma.$queryRaw<
      Array<{
        id: string;
        ticker: string;
        category: string;
        quantity: number;
        addedDate: Date;
      }>
    >`SELECT "id", "ticker", "category", "quantity", "addedDate" FROM "PortfolioHolding" ORDER BY "addedDate" DESC, "ticker" ASC`.catch(
      () => []
    ),
    getPortfolioPrices().catch(() => null),
    getLatestFaSafetyScoresMapFromDb(),
  ]);

  let dbFaScores = initialDbFaScores;
  if (dbFaScores.uniqueAssetCount === 0) {
    // Seed PostgreSQL FaSafetyScoreHistory table from Analysis/FA PDFs if empty on first boot
    await getAnalysisPdfs(
      new NextRequest("http://localhost:3000/api/analysis-pdfs?type=FA")
    ).catch(() => null);
    dbFaScores = await getLatestFaSafetyScoresMapFromDb();
  }

  let pricesData: {
    fx?: { eurUsd: number; usdTry: number; eurTry: number; btcUsd: number };
    prices?: Record<string, { priceUsd: number }>;
  } = {};
  if (pricesRes) {
    try {
      pricesData = await pricesRes.json();
    } catch {
      pricesData = {};
    }
  }

  // Read Latest FA Safety Score per unique ticker directly from PostgreSQL "FaSafetyScoreHistory"
  const aliasToCanonical: Record<string, string> = {
    MONAD: "MON",
    MON: "MON",
    PPFB: "GOLD",
    PPFD: "SILVER",
    XAU: "GOLD",
    XAG: "SILVER",
  };

  const latestFaByTicker = dbFaScores.latestByTicker;
  const totalUniqueFaAssetsIndexed = dbFaScores.uniqueAssetCount;

  // Determine the latest date in the dataset as reference date (or current date if newer)
  const latestRecordMs =
    techRecords.length > 0
      ? Math.max(...techRecords.map((r) => new Date(r.date).getTime()))
      : Date.now();
  const refDateMs = Math.max(latestRecordMs, Date.now());
  const referenceDate = new Date(refDateMs).toISOString().slice(0, 10);

  const categories = ["BTC/ETH", "ALTCOINS", "STOCKS", "BIST", "COMMODITIES"];
  const categoryBreakdown: Record<
    string,
    { active: number; pending: number; total: number }
  > = {};
  for (const cat of categories) {
    categoryBreakdown[cat] = { active: 0, pending: 0, total: 0 };
  }

  let activeCount = 0;
  let pendingCount = 0;
  let finalCount = 0;
  let canceledCount = 0;
  let staleCount = 0;
  let potentialMismatchCount = 0;

  const activeSetups: CroPortfolioStats["activeSetups"] = [];
  const pendingSetups: CroPortfolioStats["pendingSetups"] = [];

  for (const rec of techRecords) {
    const cat = rec.category || "ALTCOINS";
    if (!categoryBreakdown[cat]) {
      categoryBreakdown[cat] = { active: 0, pending: 0, total: 0 };
    }
    categoryBreakdown[cat].total += 1;

    const recMs = new Date(rec.date).getTime();
    const daysOld = Math.max(
      0,
      Math.floor((refDateMs - recMs) / (1000 * 60 * 60 * 24))
    );
    const isStale = daysOld >= 14;
    const hasClosureKeyword = CLOSURE_REGEX.test(rec.note || "");
    const dateStr = new Date(rec.date).toISOString().slice(0, 10);

    if (rec.status === "Active") {
      activeCount += 1;
      categoryBreakdown[cat].active += 1;
      if (isStale) staleCount += 1;
      if (hasClosureKeyword) potentialMismatchCount += 1;
      activeSetups.push({
        id: rec.id,
        ticker: rec.ticker,
        category: cat,
        date: dateStr,
        daysOld,
        isStale,
        hasClosureKeyword,
        note: rec.note,
      });
    } else if (rec.status === "Pending") {
      pendingCount += 1;
      categoryBreakdown[cat].pending += 1;
      if (isStale) staleCount += 1;
      if (hasClosureKeyword) potentialMismatchCount += 1;
      pendingSetups.push({
        id: rec.id,
        ticker: rec.ticker,
        category: cat,
        date: dateStr,
        daysOld,
        isStale,
        hasClosureKeyword,
        note: rec.note,
      });
    } else if (rec.status === "Final") {
      finalCount += 1;
    } else if (rec.status === "Canceled") {
      canceledCount += 1;
    }
  }

  // Compute livePortfolio summary from PortfolioHolding + live prices
  const fx = pricesData.fx || {
    eurUsd: 1.1247,
    usdTry: 49.47,
    eurTry: 55.64,
    btcUsd: 82000,
  };
  const priceMap = pricesData.prices || {};
  const stableSet = new Set(["USDT", "USDC", "DAI", "FDUSD", "USDE", "EURC", "USD", "EUR", "TRY"]);

  const enrichedHoldings = portfolioHoldings.map((h) => {
    const t = String(h.ticker).toUpperCase().trim();
    const cat = String(h.category).toUpperCase().trim();
    const unitPriceUsd = priceMap[t]?.priceUsd || 0;
    const valueUsd = Number((h.quantity * unitPriceUsd).toFixed(2));
    const canonical = aliasToCanonical[t] || t;
    const faEntry = latestFaByTicker.get(canonical) || latestFaByTicker.get(t);

    const isCashOrStable = cat === "CASH" || stableSet.has(t);
    const safetyScore: number | null = isCashOrStable
      ? 98
      : faEntry
      ? faEntry.score
      : null;

    const safetyTier: "HIGH" | "MEDIUM" | "SPECULATIVE" | "UNRATED" =
      safetyScore === null
        ? "UNRATED"
        : safetyScore >= 85
        ? "HIGH"
        : safetyScore >= 65
        ? "MEDIUM"
        : "SPECULATIVE";

    return {
      ticker: t,
      category: cat,
      quantity: h.quantity,
      unitPriceUsd: Number(unitPriceUsd.toFixed(6)),
      valueUsd,
      safetyScore,
      safetyTier,
      latestFaDate: isCashOrStable ? referenceDate : faEntry?.reportDate,
    };
  });

  const totalUsd = Number(
    enrichedHoldings.reduce((acc, item) => acc + item.valueUsd, 0).toFixed(2)
  );
  const totalEur =
    fx.eurUsd > 0 ? Number((totalUsd / fx.eurUsd).toFixed(2)) : 0;
  const totalTry = Number((totalUsd * fx.usdTry).toFixed(2));
  const totalBtc =
    fx.btcUsd > 0 ? Number((totalUsd / fx.btcUsd).toFixed(4)) : 0;

  const holdingsSortedByWeight = enrichedHoldings
    .map((item) => ({
      ...item,
      weightPct:
        totalUsd > 0
          ? Number(((item.valueUsd / totalUsd) * 100).toFixed(2))
          : 0,
    }))
    .sort((a, b) => b.valueUsd - a.valueUsd);

  const categoryAllocation: Record<
    string,
    { usd: number; pct: number; count: number }
  > = {};
  for (const item of holdingsSortedByWeight) {
    if (!categoryAllocation[item.category]) {
      categoryAllocation[item.category] = { usd: 0, pct: 0, count: 0 };
    }
    categoryAllocation[item.category].usd += item.valueUsd;
    categoryAllocation[item.category].count += 1;
  }
  for (const k of Object.keys(categoryAllocation)) {
    categoryAllocation[k].usd = Number(categoryAllocation[k].usd.toFixed(2));
    categoryAllocation[k].pct =
      totalUsd > 0
        ? Number(((categoryAllocation[k].usd / totalUsd) * 100).toFixed(2))
        : 0;
  }

  const cashUsd = Number(
    holdingsSortedByWeight
      .filter((h) => h.category === "CASH" || stableSet.has(h.ticker))
      .reduce((acc, h) => acc + h.valueUsd, 0)
      .toFixed(2)
  );
  const cashSharePct =
    totalUsd > 0 ? Number(((cashUsd / totalUsd) * 100).toFixed(2)) : 0;

  const cryptoItems = holdingsSortedByWeight.filter(
    (h) => h.category === "CRYPTO"
  );
  const cryptoUsd = Number(
    cryptoItems.reduce((acc, h) => acc + h.valueUsd, 0).toFixed(2)
  );
  const cryptoSharePct =
    totalUsd > 0 ? Number(((cryptoUsd / totalUsd) * 100).toFixed(2)) : 0;

  const btcEthUsd = cryptoItems
    .filter((h) => h.ticker === "BTC" || h.ticker === "ETH")
    .reduce((acc, h) => acc + h.valueUsd, 0);
  const btcEthShareOfCryptoPct =
    cryptoUsd > 0 ? Number(((btcEthUsd / cryptoUsd) * 100).toFixed(2)) : 0;
  const altcoinShareOfCryptoPct =
    cryptoUsd > 0
      ? Number((((cryptoUsd - btcEthUsd) / cryptoUsd) * 100).toFixed(2))
      : 0;

  const longTailCount = holdingsSortedByWeight.filter(
    (h) => h.category !== "CASH" && h.weightPct < 1.0
  ).length;

  // Compute FA Safety Summary across holdings
  let ratedAllWeightedSum = 0;
  let ratedAllUsd = 0;
  let ratedRiskWeightedSum = 0;
  let ratedRiskUsd = 0;
  let ratedHoldingsCount = 0;

  const catScoreAccum: Record<
    string,
    { weightedSum: number; ratedUsd: number; totalUsd: number; count: number }
  > = {};

  const highTierItems: CroFaSafetyTierItem[] = [];
  const mediumTierItems: CroFaSafetyTierItem[] = [];
  const speculativeTierItems: CroFaSafetyTierItem[] = [];
  const highWeightLowSafetyAlerts: NonNullable<
    CroLivePortfolioSummary["faSafetySummary"]
  >["highWeightLowSafetyAlerts"] = [];

  for (const h of holdingsSortedByWeight) {
    const isCash = h.category === "CASH" || stableSet.has(h.ticker);
    if (!catScoreAccum[h.category]) {
      catScoreAccum[h.category] = {
        weightedSum: 0,
        ratedUsd: 0,
        totalUsd: 0,
        count: 0,
      };
    }
    catScoreAccum[h.category].totalUsd += h.valueUsd;
    catScoreAccum[h.category].count += 1;

    if (typeof h.safetyScore === "number") {
      ratedHoldingsCount += 1;
      ratedAllWeightedSum += h.valueUsd * h.safetyScore;
      ratedAllUsd += h.valueUsd;

      catScoreAccum[h.category].weightedSum += h.valueUsd * h.safetyScore;
      catScoreAccum[h.category].ratedUsd += h.valueUsd;

      if (!isCash) {
        ratedRiskWeightedSum += h.valueUsd * h.safetyScore;
        ratedRiskUsd += h.valueUsd;
      }

      const tierItem: CroFaSafetyTierItem = {
        ticker: h.ticker,
        category: h.category,
        score: h.safetyScore,
        weightPct: h.weightPct,
        valueUsd: h.valueUsd,
        latestFaDate: h.latestFaDate,
      };

      if (h.safetyScore >= 85) {
        highTierItems.push(tierItem);
      } else if (h.safetyScore >= 65) {
        mediumTierItems.push(tierItem);
      } else {
        speculativeTierItems.push(tierItem);
      }

      if (!isCash && h.safetyScore < 85 && h.weightPct >= 10) {
        highWeightLowSafetyAlerts.push({
          ticker: h.ticker,
          category: h.category,
          score: h.safetyScore,
          weightPct: h.weightPct,
          valueUsd: h.valueUsd,
          reason: `Güven skoru ${h.safetyScore}/100 (<85 Orta Güven) olmasına rağmen tek başına kasanın %${h.weightPct}'ini ($${h.valueUsd.toFixed(0)}) taşıyor (Yüksek Tekil Yoğunlaşma Riski).`,
        });
      } else if (!isCash && h.safetyScore < 65 && h.weightPct >= 0.5) {
        highWeightLowSafetyAlerts.push({
          ticker: h.ticker,
          category: h.category,
          score: h.safetyScore,
          weightPct: h.weightPct,
          valueUsd: h.valueUsd,
          reason: `Düşük güvenli / spekülatif (${h.safetyScore}/100) varlıkta %${h.weightPct} ($${h.valueUsd.toFixed(0)}) ağırlık (Sıkı stop ve 2x ana para çekme şart).`,
        });
      }
    }
  }

  const weightedPortfolioScore =
    ratedAllUsd > 0 ? Number((ratedAllWeightedSum / ratedAllUsd).toFixed(1)) : 0;
  const weightedRiskAssetsScore =
    ratedRiskUsd > 0
      ? Number((ratedRiskWeightedSum / ratedRiskUsd).toFixed(1))
      : 0;

  const categoryScores: Record<
    string,
    { weightedScore: number; count: number; usd: number; pct: number }
  > = {};
  for (const [cat, acc] of Object.entries(catScoreAccum)) {
    categoryScores[cat] = {
      weightedScore:
        acc.ratedUsd > 0
          ? Number((acc.weightedSum / acc.ratedUsd).toFixed(1))
          : 0,
      count: acc.count,
      usd: Number(acc.totalUsd.toFixed(2)),
      pct:
        totalUsd > 0
          ? Number(((acc.totalUsd / totalUsd) * 100).toFixed(2))
          : 0,
    };
  }

  const buildTierGroup = (items: CroFaSafetyTierItem[]): CroFaSafetyTierGroup => {
    const usd = Number(items.reduce((s, i) => s + i.valueUsd, 0).toFixed(2));
    const pctOfTotal =
      totalUsd > 0 ? Number(((usd / totalUsd) * 100).toFixed(2)) : 0;
    return {
      count: items.length,
      usd,
      pctOfTotal,
      items,
    };
  };

  const faSafetySummary: NonNullable<CroLivePortfolioSummary["faSafetySummary"]> =
    {
      weightedPortfolioScore,
      weightedRiskAssetsScore,
      ratedHoldingsCount,
      totalUniqueFaAssetsIndexed,
      categoryScores,
      tiers: {
        high: buildTierGroup(highTierItems),
        medium: buildTierGroup(mediumTierItems),
        speculative: buildTierGroup(speculativeTierItems),
      },
      highWeightLowSafetyAlerts,
    };

  // Cross-audit between PortfolioHolding and Active TechAnalysis
  const activeTickersNormalized = new Set(
    activeSetups.map((s) => {
      const u = s.ticker.toUpperCase().trim();
      return aliasToCanonical[u] || u;
    })
  );
  const portfolioTickersNormalized = new Set(
    holdingsSortedByWeight.map((h) => {
      const u = h.ticker.toUpperCase().trim();
      return aliasToCanonical[u] || u;
    })
  );

  const untrackedInTechAnalysis = holdingsSortedByWeight
    .filter(
      (h) =>
        h.category !== "CASH" &&
        !activeTickersNormalized.has(aliasToCanonical[h.ticker] || h.ticker)
    )
    .map(
      (h) =>
        `${h.ticker} ($${h.valueUsd.toFixed(0)} / %${h.weightPct}${
          typeof h.safetyScore === "number" ? ` / Güven: ${h.safetyScore}/100` : ""
        })`
    );

  const macroIndexSet = new Set([
    "BTC",
    "OTHERS",
    "OTHERS/BTC",
    "USDT.D",
    "USDC.D",
    "TOTAL3",
    "SPX",
    "NASDAQ",
    "XU100",
    "BIST",
  ]);
  const activeNotInPortfolio = Array.from(
    new Set(
      activeSetups
        .map((s) => s.ticker.toUpperCase().trim())
        .filter(
          (t) =>
            !macroIndexSet.has(t) &&
            !portfolioTickersNormalized.has(aliasToCanonical[t] || t)
        )
    )
  );

  const livePortfolio: CroLivePortfolioSummary = {
    totalHoldingsCount: holdingsSortedByWeight.length,
    totalUsd,
    totalEur,
    totalTry,
    totalBtc,
    cashUsd,
    cashSharePct,
    cryptoUsd,
    cryptoSharePct,
    btcEthShareOfCryptoPct,
    altcoinShareOfCryptoPct,
    longTailCount,
    categoryAllocation,
    holdingsSortedByWeight,
    untrackedInTechAnalysis,
    activeNotInPortfolio,
    faSafetySummary,
  };

  const stats: CroPortfolioStats = {
    totalAnalyses: techRecords.length,
    activeCount,
    pendingCount,
    finalCount,
    canceledCount,
    staleCount,
    potentialMismatchCount,
    fundamentalCount: fundamentalRecords.length,
    referenceDate,
    categoryBreakdown,
    activeSetups,
    pendingSetups,
    livePortfolio,
  };

  return {
    stats,
    techRecords,
    fundamentalRecords,
  };
}

export async function GET() {
  try {
    const [{ stats }, playbookContent] = await Promise.all([
      gatherReadOnlyPortfolioData(),
      Promise.resolve(readPlaybookFromDisk()),
    ]);
    const reports = readSavedReports();

    return NextResponse.json({
      reports,
      stats,
      playbookContent,
    });
  } catch (error) {
    console.error("GET /api/cro-audit error:", error);
    return NextResponse.json(
      { error: "CRO verileri okunurken hata oluştu." },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json().catch(() => ({}));
    const { stats, techRecords, fundamentalRecords } =
      await gatherReadOnlyPortfolioData();

    // MODE 1: External CRO Agent direct report submission (single or bilingual pair)
    if (body && (body.directReport || Array.isArray(body.directReports))) {
      const rawList = Array.isArray(body.directReports)
        ? body.directReports
        : [body.directReport];
      const stamp = Date.now();
      const sharedPairId =
        rawList.length > 1 ? `cro_pair_${stamp}` : undefined;
      const defaultSnapshot = {
        activeCount: stats.activeCount,
        pendingCount: stats.pendingCount,
        finalCount: stats.finalCount,
        canceledCount: stats.canceledCount,
        staleCount: stats.staleCount,
        potentialMismatchCount: stats.potentialMismatchCount,
        categoryBreakdown: stats.categoryBreakdown,
      };

      const incomingReports: CroReport[] = rawList
        .filter(Boolean)
        .map((dr: Partial<CroReport>, idx: number) => {
          const lang: "TR" | "ENG" = dr.language === "ENG" ? "ENG" : "TR";
          return {
            id: dr.id || `cro_${stamp}_${lang.toLowerCase()}_${idx}`,
            pairId: dr.pairId || sharedPairId,
            language: lang,
            createdAt: dr.createdAt || new Date().toISOString(),
            source: dr.source || "cro-agent",
            riskScore: typeof dr.riskScore === "number" ? dr.riskScore : 55,
            riskLevel: dr.riskLevel || "Orta",
            executiveSummary:
              dr.executiveSummary ||
              (lang === "ENG"
                ? "Risk audit report generated by CRO Agent."
                : "CRO Ajanı tarafından oluşturulan risk raporu."),
            portfolioSnapshot: dr.portfolioSnapshot || defaultSnapshot,
            sections: {
              exposureAndCorrelation:
                dr.sections?.exposureAndCorrelation ||
                (lang === "ENG" ? "No data provided." : "Veri sağlanmadı."),
              strategyAudit:
                dr.sections?.strategyAudit ||
                (lang === "ENG" ? "No data provided." : "Veri sağlanmadı."),
              statusAndStaleAudit:
                dr.sections?.statusAndStaleAudit ||
                (lang === "ENG" ? "No data provided." : "Veri sağlanmadı."),
              psychologyAndPerformance:
                dr.sections?.psychologyAndPerformance ||
                (lang === "ENG" ? "No data provided." : "Veri sağlanmadı."),
            },
          };
        });

      const incomingIds = new Set(incomingReports.map((r) => r.id));
      const existing = readSavedReports();
      const updated = [
        ...incomingReports,
        ...existing.filter((r) => !incomingIds.has(r.id)),
      ];
      writeSavedReports(updated);

      return NextResponse.json(
        { report: incomingReports[0], reports: updated, stats },
        { status: 201 }
      );
    }

    // MODE 2: Automated AI CRO Report Generation (Bilingual ENG + TR) using CRO_PLAYBOOK.md + Read-Only DB records + Portfolio Management
    const playbookContent = readPlaybookFromDisk();
    const apiKey = getGeminiApiKey();

    if (!apiKey) {
      return NextResponse.json(
        { error: "GEMINI_API_KEY tanımlı değil (.env kontrol edin)." },
        { status: 500 }
      );
    }

    // Latest macro analyses (BTC, ETH, OTHERS, USDT.D, SPX, GOLD, XU100)
    const macroTickers = new Set([
      "BTC",
      "ETH",
      "ETH/BTC",
      "OTHERS/BTC",
      "OTHERS",
      "USDT.D",
      "USDC.D",
      "TOTAL3",
      "SPX",
      "NASDAQ",
      "GOLD",
      "SILVER",
      "XU100",
    ]);
    const recentMacroAnalyses = techRecords
      .filter(
        (r) =>
          r.category === "BTC/ETH" ||
          macroTickers.has(r.ticker.toUpperCase())
      )
      .slice(0, 18)
      .map((r) => ({
        ticker: r.ticker,
        category: r.category,
        date: new Date(r.date).toISOString().slice(0, 10),
        status: r.status,
        note: r.note,
      }));

    // Recent Fundamental & On-Chain records
    const recentFundamentals = fundamentalRecords.slice(0, 20).map((f) => ({
      asset: f.asset,
      date: new Date(f.date).toISOString().slice(0, 10),
      note: f.note,
    }));

    // Historical sample of Final & Canceled records for Psychology & Performance (Edge vs Leak)
    const recentClosedSetups = techRecords
      .filter((r) => r.status === "Final" || r.status === "Canceled")
      .slice(0, 35)
      .map((r) => ({
        ticker: r.ticker,
        category: r.category,
        date: new Date(r.date).toISOString().slice(0, 10),
        status: r.status,
        note: r.note,
      }));

    const croAgentId = getCroAgentConversationId();
    const systemPrompt = `Sen "TraderSF Chief Risk Officer (CRO)" (Kayıtlı Ajan ID: ${croAgentId}) — Kişisel Portföy Risk Yöneticisi ve Strateji Denetçisisin.
Görevin, \`.agents/skills/role-cro/SKILL.md\` ve \`CRO_PLAYBOOK.md\` kurallarını birebir uygulayarak veritabanındaki (Salt-Okunur / Read-Only) gerçek Portföy Yönetimi (\`PortfolioHolding\` - canlı bakiye, ağırlık ve \`FaSafetyScoreHistory\` tablosundan gelen güncel 0–100 FA Güven Skorları) verilerini, tüm Active ve Pending teknik analizleri, en güncel Makro (BTC/ETH/OTHERS) analizlerini, Fundamental & On-Chain notlarını ve geçmiş işlem psikolojisini çapraz denetlemektir.

KESİN KURALLAR:
1. %100 SALT-OKUNUR (READ-ONLY) PRENSİBİ: Veritabanındaki hiçbir kaydı, portföy adedini veya statüyü kendin değiştirmezsin. Statüsü notuyla uyuşmayan, bayatlamış (14+ gün) veya PortfolioHolding ile TechAnalysis arasında senkronizasyon farkı olan kayıtları "statusAndStaleAudit" bölümünde parite adı, tarihi ve nedeni ile açıkça listelersin ki kullanıcı kendisi güncellesin.
2. PORTFOLIO MANAGEMENT (GERÇEK KASA) VE FA GÜVEN SKORU (0–100) REFERANSI: Genel/soyut tavsiyeler verme ve ASLA ezberden/eski sabit skor yazma! Yalnızca sana aşağıda verilen \`stats.livePortfolio\` JSON verisindeki gerçek dolar değerlerini, yüzdesel ağırlıkları ve her varlığın yanındaki güncel \`safetyScore\` değerini parantez içinde belirterek (örn. **<TICKER>** (Güven: XX/100)), Dolar Ağırlıklı Portföy Güven Skorunu, 3 kademeli kalite dağılımını (Omurga ≥85, Orta 65–84, Spekülatif <65), BTC/ETH vs Altcoin oranını ve %1 altı "Long-Tail" bakiye parçalanmasını referans göstererek konuş.
3. 0 MALİYET (FREE RIDE) AYRIŞTIRMASI VE SPEKÜLATİF (<65) RİSK KONTROLÜ: Notunda "2x", "ana para çekildi", "0 maliyet", "bedava" gibi ifadeler geçen spot/cycle yatırımlarını gerçek nakit riski taşıyan pozisyonlardan mutlaka ayır. Canlı veride güven skoru <65 olan spekülatif varlıklarda stopsuz uzun vadeli taşıma yasağını ve güven skoru <80 olup ağırlığı >%10 olan varlıklarda yoğunlaşma riskini vurgula.
4. ZORUNLU ÇİFT DİL (BILINGUAL — TR & ENG) ÇIKTISI: Aynı analizin hem **Türkçe (\`tr\`)** hem de **%100 kurumsal İngilizce (\`en\`)** versiyonlarını eksiksiz ve aynı derinlikte üret. Bölümlerin içinde okunaklı Markdown formatı (madde işaretleri \`- \`, kalın parite isimleri \`**TICKER**\`, alt başlıklar \`### \`) kullan.

ÇIKTIYI SADECE AŞAĞIDAKİ JSON ŞEMASINDA DÖNDÜR (başka hiçbir metin veya markdown kod bloğu sarıcısı olmadan geçerli JSON nesnesi):
{
  "riskScore": 65,
  "riskLevel": "Yüksek",
  "tr": {
    "executiveSummary": "3-4 cümlelik çarpıcı Türkçe CRO yönetici özeti (gerçek portföy büyüklüğü $, kategori dağılımı %, Dolar Ağırlıklı FA Güven Skoru 0-100, en büyük pozisyonlar ve kritik riskler).",
    "sections": {
      "exposureAndCorrelation": "1. 🚨 Portföy Yığılma, Makro Korelasyon & FA Güven Kalitesi Riskleri detaylı Türkçe markdown metni...",
      "strategyAudit": "2. 📐 TraderSF Strateji & Kural Denetimi detaylı Türkçe markdown metni...",
      "statusAndStaleAudit": "3. 🧹 Statü Uyumsuzlukları, Portföy-Analiz Senkronu & Bayatlamış (Stale) Analizler detaylı Türkçe markdown metni...",
      "psychologyAndPerformance": "4. 🧠 Psikoloji, Kâr Koruma & Performans Karnesi (Edge, Leak ve Numaralandırılmış Somut CRO Aksiyon Planı) detaylı Türkçe markdown metni..."
    }
  },
  "en": {
    "executiveSummary": "3-4 sentence institutional English CRO executive summary (actual portfolio size $, category allocation %, Dollar-Weighted FA Safety Score 0-100, largest holdings, and critical risks).",
    "sections": {
      "exposureAndCorrelation": "1. 🚨 Portfolio Exposure, Macro Correlation & FA Safety Quality Risks detailed institutional English markdown text...",
      "strategyAudit": "2. 📐 TraderSF Strategy & Rule Audit detailed institutional English markdown text...",
      "statusAndStaleAudit": "3. 🧹 Status Mismatches, Portfolio-Journal Sync & Stale Setups detailed institutional English markdown text...",
      "psychologyAndPerformance": "4. 🧠 Psychology, Profit Protection & Performance Scorecard (Edge, Leak, and Numbered Concrete CRO Action Plan) detailed institutional English markdown text..."
    }
  }
}`;

    const userPayload = `=== ORTAK HAFIZA & KURAL DOSYASI (CRO_PLAYBOOK.md) ===
${playbookContent}

=== CANLI PORTFÖY YÖNETİMİ & FA GÜVEN SKORU KALİTE MATRİSİ (PORTFOLIO MANAGEMENT) ===
${JSON.stringify(stats.livePortfolio, null, 2)}

=== GÜNCEL TEKNİK ANALİZ İSTATİSTİKLERİ (Referans Tarih: ${stats.referenceDate}) ===
- Toplam Teknik Analiz: ${stats.totalAnalyses}
- Açık İşlemler (Active): ${stats.activeCount}
- Bekleyen Emirler/Kurulumlar (Pending): ${stats.pendingCount}
- Tamamlanan (Final): ${stats.finalCount} | İptal (Canceled): ${stats.canceledCount}
- 14+ Günlük Bayat (Stale) Active/Pending Sayısı: ${stats.staleCount}
- Notunda Kapanış/Satış İfadesi Geçen Potansiyel Statü Uyumsuzluğu Sayısı: ${stats.potentialMismatchCount}
- Kategori Dağılımı: ${JSON.stringify(stats.categoryBreakdown)}

=== TÜM AÇIK (ACTIVE) KURULUMLAR (${stats.activeSetups.length} Adet) ===
${JSON.stringify(stats.activeSetups, null, 2)}

=== TÜM BEKLEYEN (PENDING) KURULUMLAR (${stats.pendingSetups.length} Adet) ===
${JSON.stringify(stats.pendingSetups, null, 2)}

=== EN GÜNCEL MAKRO & LOKOMOTİF ANALİZLERİ (BTC, ETH, OTHERS, SPX, GOLD, XU100) ===
${JSON.stringify(recentMacroAnalyses, null, 2)}

=== EN GÜNCEL FUNDAMENTAL & ON-CHAIN NOTLARI ===
${JSON.stringify(recentFundamentals, null, 2)}

=== GEÇMİŞ KAPATILAN/İPTAL EDİLEN İŞLEMLERDEN ÖRNEKLER (Psikoloji, Edge & Leak Analizi İçin) ===
${JSON.stringify(recentClosedSetups, null, 2)}

Lütfen yukarıdaki tüm gerçek Portfolio Management verilerini, teknik analizleri ve CRO_PLAYBOOK.md kurallarını sentezleyerek hem Türkçe ("tr") hem de İngilizce ("en") bölümleri içeren çift dilli JSON yanıtını üret.`;

    const candidateModels = [
      "gemini-3.5-flash",
      "gemini-3.1-flash-lite",
      "gemini-3-flash-preview",
      "gemini-flash-latest",
    ];

    interface CroAiLangPayload {
      executiveSummary?: string;
      sections?: {
        exposureAndCorrelation?: string;
        strategyAudit?: string;
        statusAndStaleAudit?: string;
        psychologyAndPerformance?: string;
      };
    }

    let parsedAiReport: {
      riskScore?: number;
      riskLevel?: "Düşük" | "Orta" | "Yüksek" | "Kritik";
      tr?: CroAiLangPayload;
      en?: CroAiLangPayload;
      executiveSummary?: string;
      sections?: {
        exposureAndCorrelation?: string;
        strategyAudit?: string;
        statusAndStaleAudit?: string;
        psychologyAndPerformance?: string;
      };
    } | null = null;

    for (const model of candidateModels) {
      try {
        const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(
          apiKey
        )}`;

        const response = await fetch(url, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            systemInstruction: {
              parts: [{ text: systemPrompt }],
            },
            contents: [
              {
                role: "user",
                parts: [{ text: userPayload }],
              },
            ],
            generationConfig: {
              temperature: 0.2,
              responseMimeType: "application/json",
            },
          }),
          signal: AbortSignal.timeout(90000),
        });

        if (!response.ok) {
          const errText = await response.text().catch(() => "");
          console.warn(
            `[CRO-Audit] Model ${model} returned HTTP ${response.status}:`,
            errText.slice(0, 250)
          );
          continue;
        }

        const data = await response.json();
        const parts = data?.candidates?.[0]?.content?.parts;
        if (Array.isArray(parts)) {
          const rawText = parts
            .map((p: { text?: string; thought?: boolean }) =>
              p.thought ? "" : p.text || ""
            )
            .join("")
            .trim();

          if (rawText) {
            const cleaned = rawText
              .replace(/^```json\s*/i, "")
              .replace(/```\s*$/i, "")
              .trim();
            parsedAiReport = JSON.parse(cleaned);
            if (
              (parsedAiReport?.tr?.sections && parsedAiReport?.en?.sections) ||
              parsedAiReport?.sections
            ) {
              break;
            }
          }
        }
      } catch (err) {
        console.warn(`[CRO-Audit] Error calling ${model}:`, err);
      }
    }

    const trPayload: CroAiLangPayload | null =
      parsedAiReport?.tr?.sections
        ? parsedAiReport.tr
        : parsedAiReport?.sections
        ? {
            executiveSummary: parsedAiReport.executiveSummary,
            sections: parsedAiReport.sections,
          }
        : null;

    const enPayload: CroAiLangPayload | null =
      parsedAiReport?.en?.sections
        ? parsedAiReport.en
        : trPayload;

    if (!parsedAiReport || !trPayload?.sections || !enPayload?.sections) {
      return NextResponse.json(
        { error: "CRO AI modeli yanıt üretemedi, lütfen tekrar deneyin." },
        { status: 502 }
      );
    }

    const score =
      typeof parsedAiReport.riskScore === "number"
        ? Math.max(0, Math.min(100, Math.round(parsedAiReport.riskScore)))
        : 55;

    const validLevels = ["Düşük", "Orta", "Yüksek", "Kritik"] as const;
    const riskLevel = validLevels.includes(
      parsedAiReport.riskLevel as (typeof validLevels)[number]
    )
      ? (parsedAiReport.riskLevel as (typeof validLevels)[number])
      : score >= 75
      ? "Kritik"
      : score >= 55
      ? "Yüksek"
      : score >= 35
      ? "Orta"
      : "Düşük";

    const stamp = Date.now();
    const createdAtIso = new Date(stamp).toISOString();
    const pairId = `cro_pair_${stamp}`;
    const snapshot = {
      activeCount: stats.activeCount,
      pendingCount: stats.pendingCount,
      finalCount: stats.finalCount,
      canceledCount: stats.canceledCount,
      staleCount: stats.staleCount,
      potentialMismatchCount: stats.potentialMismatchCount,
      categoryBreakdown: stats.categoryBreakdown,
    };

    const enReport: CroReport = {
      id: `cro_${stamp}_en`,
      pairId,
      language: "ENG",
      createdAt: createdAtIso,
      source: "web-ai",
      riskScore: score,
      riskLevel,
      executiveSummary:
        enPayload.executiveSummary ||
        "Portfolio risk audit completed.",
      portfolioSnapshot: snapshot,
      sections: {
        exposureAndCorrelation:
          enPayload.sections.exposureAndCorrelation || "",
        strategyAudit: enPayload.sections.strategyAudit || "",
        statusAndStaleAudit:
          enPayload.sections.statusAndStaleAudit || "",
        psychologyAndPerformance:
          enPayload.sections.psychologyAndPerformance || "",
      },
    };

    const trReport: CroReport = {
      id: `cro_${stamp}_tr`,
      pairId,
      language: "TR",
      createdAt: createdAtIso,
      source: "web-ai",
      riskScore: score,
      riskLevel,
      executiveSummary:
        trPayload.executiveSummary ||
        "Portföy risk denetimi tamamlandı.",
      portfolioSnapshot: snapshot,
      sections: {
        exposureAndCorrelation:
          trPayload.sections.exposureAndCorrelation || "",
        strategyAudit: trPayload.sections.strategyAudit || "",
        statusAndStaleAudit:
          trPayload.sections.statusAndStaleAudit || "",
        psychologyAndPerformance:
          trPayload.sections.psychologyAndPerformance || "",
      },
    };

    const existing = readSavedReports();
    const updated = [enReport, trReport, ...existing];
    writeSavedReports(updated);

    return NextResponse.json(
      { report: enReport, enReport, trReport, reports: updated, stats },
      { status: 201 }
    );
  } catch (error) {
    console.error("POST /api/cro-audit error:", error);
    return NextResponse.json(
      { error: "CRO Risk Analizi oluşturulurken hata meydana geldi." },
      { status: 500 }
    );
  }
}
