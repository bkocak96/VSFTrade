import { NextRequest, NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { GET as getPortfolioPrices } from "@/app/api/portfolio/prices/route";
import { getLatestFaSafetyScoresMapFromDb } from "@/lib/fa-score-history";
import { syncDatabaseJsonNow } from "@/lib/auto-backup-sync";
import fs from "fs";
import path from "path";
import crypto from "crypto";
import { execFileSync } from "child_process";

const NEON_MEDIUM_MODEL = "MODEL_PLACEHOLDER_M533";
const REPORTS_DIR = path.join(process.cwd(), "data", "master-king-reports");
const AGENT_REGISTRY_PATH = path.join(
  process.cwd(),
  "data",
  "agent-registry.json"
);
const LS_CONFIG_PATH = path.join(
  process.cwd(),
  "data",
  "antigravity-ls-config.json"
);

const STABLE_CASH_TICKERS = new Set([
  "USDT",
  "USDC",
  "DAI",
  "FDUSD",
  "USDE",
  "EURC",
  "USD",
  "EUR",
  "TRY",
]);

const ALIAS_TO_CANONICAL: Record<string, string> = {
  MONAD: "MON",
  MON: "MON",
  PPFB: "GOLD",
  PPFD: "SILVER",
  XAU: "GOLD",
  XAG: "SILVER",
};

interface AntigravityLsConfig {
  address: string;
  csrfToken: string;
}

function ensureReportsDir(): void {
  if (!fs.existsSync(REPORTS_DIR)) {
    fs.mkdirSync(REPORTS_DIR, { recursive: true });
  }
}

function sanitizeJobId(raw: string): string {
  return raw.replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 80);
}

function getTradingMasterKingConversationId(): string | null {
  try {
    if (!fs.existsSync(AGENT_REGISTRY_PATH)) return null;
    const parsed = JSON.parse(fs.readFileSync(AGENT_REGISTRY_PATH, "utf8"));
    const fromAgentsObj =
      parsed?.agents?.TRADING_MASTER_KING?.conversationId;
    if (typeof fromAgentsObj === "string" && fromAgentsObj.trim().length > 10) {
      return fromAgentsObj.trim();
    }
    const fromFlatKey = parsed?.["trading-master-king"];
    if (typeof fromFlatKey === "string" && fromFlatKey.trim().length > 10) {
      return fromFlatKey.trim();
    }
  } catch {
    // Ignore parse errors
  }
  return null;
}

function readLsConfigFromDisk(): AntigravityLsConfig | null {
  try {
    if (!fs.existsSync(LS_CONFIG_PATH)) return null;
    const parsed = JSON.parse(fs.readFileSync(LS_CONFIG_PATH, "utf8"));
    if (
      typeof parsed?.address === "string" &&
      parsed.address.trim() &&
      typeof parsed?.csrfToken === "string" &&
      parsed.csrfToken.trim()
    ) {
      return {
        address: parsed.address.trim(),
        csrfToken: parsed.csrfToken.trim(),
      };
    }
  } catch {
    // Ignore read errors
  }
  return null;
}

function runSyncLsConfigScript(): AntigravityLsConfig | null {
  try {
    const syncScript = path.join(process.cwd(), "scripts", "sync-ls-config.js");
    if (fs.existsSync(syncScript)) {
      execFileSync(process.execPath, [syncScript], {
        cwd: process.cwd(),
        timeout: 15000,
        windowsHide: true,
      });
    }
  } catch (err) {
    console.warn("sync-ls-config.js warning:", err);
  }
  return readLsConfigFromDisk();
}

async function sendToMasterKingWithNeonMedium(
  lsConfig: AntigravityLsConfig,
  cascadeId: string,
  prompt: string
): Promise<void> {
  const headers = {
    "Content-Type": "application/json; charset=utf-8",
    "x-codeium-csrf-token": lsConfig.csrfToken,
    "Connect-Protocol-Version": "1",
  };

  // Step 1: LoadTrajectory (rehydrate agent session without resetting memory)
  const loadRes = await fetch(
    `http://${lsConfig.address}/exa.language_server_pb.LanguageServerService/LoadTrajectory`,
    {
      method: "POST",
      headers,
      body: JSON.stringify({ cascadeId }),
    }
  );

  if (!loadRes.ok) {
    const errText = await loadRes.text().catch(() => "");
    throw new Error(`LoadTrajectory ${loadRes.status}: ${errText}`);
  }

  // Step 2: SendUserCascadeMessage locked strictly to Gemini 4 Neon Medium (MODEL_PLACEHOLDER_M533)
  const sendPayload = {
    cascadeId,
    items: [{ text: prompt }],
    cascadeConfig: {
      plannerConfig: {
        conversational: {},
        planModel: NEON_MEDIUM_MODEL,
        requestedModel: { model: NEON_MEDIUM_MODEL },
      },
    },
  };

  const sendRes = await fetch(
    `http://${lsConfig.address}/exa.language_server_pb.LanguageServerService/SendUserCascadeMessage`,
    {
      method: "POST",
      headers,
      body: JSON.stringify(sendPayload),
    }
  );

  if (!sendRes.ok) {
    const errText = await sendRes.text().catch(() => "");
    throw new Error(`SendUserCascadeMessage ${sendRes.status}: ${errText}`);
  }
}

async function gatherPortfolioSnapshotData() {
  const [holdings, transactions, pricesRes, dbFaScores] = await Promise.all([
    prisma.portfolioHolding.findMany({
      orderBy: [{ addedDate: "desc" }, { ticker: "asc" }],
    }),
    prisma.portfolioTransaction.findMany({
      orderBy: [{ date: "desc" }, { createdAt: "desc" }],
    }),
    getPortfolioPrices().catch(() => null),
    getLatestFaSafetyScoresMapFromDb().catch(() => ({
      latestByTicker: new Map<string, { score: number; reportDate: string }>(),
      uniqueAssetCount: 0,
    })),
  ]);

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

  const fx = pricesData.fx || {
    eurUsd: 1.1247,
    usdTry: 49.47,
    eurTry: 55.64,
    btcUsd: 82000,
  };
  const priceMap = pricesData.prices || {};
  const latestFaByTicker = dbFaScores.latestByTicker;

  const enrichedHoldings = holdings.map((h) => {
    const ticker = String(h.ticker).toUpperCase().trim();
    const category = String(h.category).toUpperCase().trim();
    const unitPriceUsd = Number(priceMap[ticker]?.priceUsd || 0);
    const valueUsd = Number((h.quantity * unitPriceUsd).toFixed(2));
    const avgCostUsd = Number(h.avgCostUsd || 0);
    const costBasisUsd = Number((h.quantity * avgCostUsd).toFixed(2));
    const unrealizedPnlUsd =
      avgCostUsd > 0 && unitPriceUsd > 0
        ? Number((valueUsd - costBasisUsd).toFixed(2))
        : null;
    const unrealizedPnlPct =
      avgCostUsd > 0 && unitPriceUsd > 0
        ? Number((((unitPriceUsd - avgCostUsd) / avgCostUsd) * 100).toFixed(2))
        : null;

    const canonical = ALIAS_TO_CANONICAL[ticker] || ticker;
    const faEntry =
      latestFaByTicker.get(canonical) || latestFaByTicker.get(ticker);
    const isCash = category === "CASH" || STABLE_CASH_TICKERS.has(ticker);
    const safetyScore = isCash ? 98 : faEntry ? faEntry.score : null;

    return {
      id: h.id,
      ticker,
      category,
      quantity: h.quantity,
      avgCostUsd,
      unitPriceUsd: Number(unitPriceUsd.toFixed(6)),
      valueUsd,
      costBasisUsd,
      unrealizedPnlUsd,
      unrealizedPnlPct,
      safetyScore,
      latestFaDate: faEntry?.reportDate || null,
      addedDate: h.addedDate.toISOString(),
    };
  });

  const totalUsd = Number(
    enrichedHoldings.reduce((sum, item) => sum + item.valueUsd, 0).toFixed(2)
  );
  const totalEur =
    fx.eurUsd > 0 ? Number((totalUsd / fx.eurUsd).toFixed(2)) : 0;
  const totalTry = Number((totalUsd * fx.usdTry).toFixed(2));
  const totalBtc =
    fx.btcUsd > 0 ? Number((totalUsd / fx.btcUsd).toFixed(4)) : 0;

  const holdingsWithWeight = enrichedHoldings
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
  for (const h of holdingsWithWeight) {
    if (!categoryAllocation[h.category]) {
      categoryAllocation[h.category] = { usd: 0, pct: 0, count: 0 };
    }
    categoryAllocation[h.category].usd += h.valueUsd;
    categoryAllocation[h.category].count += 1;
  }
  for (const key of Object.keys(categoryAllocation)) {
    categoryAllocation[key].usd = Number(
      categoryAllocation[key].usd.toFixed(2)
    );
    categoryAllocation[key].pct =
      totalUsd > 0
        ? Number(((categoryAllocation[key].usd / totalUsd) * 100).toFixed(2))
        : 0;
  }

  const cashUsd = Number(
    holdingsWithWeight
      .filter((h) => h.category === "CASH" || STABLE_CASH_TICKERS.has(h.ticker))
      .reduce((sum, h) => sum + h.valueUsd, 0)
      .toFixed(2)
  );
  const cashSharePct =
    totalUsd > 0 ? Number(((cashUsd / totalUsd) * 100).toFixed(2)) : 0;

  const formattedTransactions = transactions.map((tx) => ({
    id: tx.id,
    holdingId: tx.holdingId,
    ticker: String(tx.ticker).toUpperCase().trim(),
    category: String(tx.category).toUpperCase().trim(),
    type: String(tx.type || "BUY").toUpperCase(),
    quantity: tx.quantity,
    unitPriceUsd: tx.unitPriceUsd,
    totalUsd: Number((tx.quantity * tx.unitPriceUsd).toFixed(2)),
    date: tx.date.toISOString(),
    note: tx.note || null,
    createdAt: tx.createdAt.toISOString(),
  }));

  const buyCount = formattedTransactions.filter((t) => t.type === "BUY").length;
  const sellCount = formattedTransactions.filter(
    (t) => t.type === "SELL"
  ).length;

  const portfolioSummary = {
    asOf: new Date().toISOString(),
    totalHoldingsCount: holdingsWithWeight.length,
    totalTransactionsCount: formattedTransactions.length,
    buyCount,
    sellCount,
    totalUsd,
    totalEur,
    totalTry,
    totalBtc,
    cashUsd,
    cashSharePct,
    fx,
    categoryAllocation,
  };

  return {
    portfolioSummary,
    holdings: holdingsWithWeight,
    transactions: formattedTransactions,
  };
}

function buildMasterKingPrompt(params: {
  jobId: string;
  inputRelPath: string;
  outputRelPath: string;
  language: "TR" | "EN";
  customNote: string;
}): string {
  const { jobId, inputRelPath, outputRelPath, language, customNote } = params;
  const isEn = language === "EN";

  return `[WEB APP] 👑 TRADING MASTER KING — PORTFOLIO STRATEGY & ACTION PLAN (${jobId})

Girdi verisi (güncel PortfolioHolding, tüm BUY/SELL PortfolioTransaction geçmişi ve en güncel FaSafetyScoreHistory skorları): \`${inputRelPath}\`
Çıktı hedefi (yalnızca geçerli UTF-8 JSON): \`${outputRelPath}\`
Rapor dili: **${isEn ? "English (EN)" : "Türkçe (TR)"}**${
    customNote ? `\nKullanıcı Odak Notu: "${customNote}"` : ""
  }

GÖREV:
1. \`${inputRelPath}\` dosyasını, \`.agents/skills/role-trading-master-king/SKILL.md\` ve varsa yerel aylık sermaye planı kurallarını oku.
2. Aşağıdaki 4 bölümü eksiksiz ve veriye dayalı (tarih, fiyat, adet, maliyet etkisi, oranlar ve somut fiyat seviyeleriyle) içeren kurumsal bir strateji & aksiyon planı raporu hazırla:
   - **1) Güncel Portföy Dağılımı & Son BUY/SELL Aksiyonları Değerlendirmesi** (tarih, fiyat, adet, ortalama maliyet etkisi)
   - **2) Nakit / Kova A–B & Aylık Plan (Tasarruf / Birikim) Durumu**
   - **3) Varlık Bazlı Güncel Strateji Matrisi** (Tut / Kademeli Alım / Kademeli Satış & kritik fiyat seviyeleri — Markdown tablosu kullan)
   - **4) Kısa ve Orta Vadeli Somut Aksiyon Planı** (önceliklendirilmiş maddeler)
   - **Tablo Format Kuralı:** Birbiriyle satır ilişkisi olmayan iki ayrı veri setini (ör. \`Asset Class Breakdown\` ve \`CRO Safety-Tier Breakdown\`) **ASLA tek bir 8 sütunlu tabloda birleştirme**; bunun yerine iki ayrı bağımsız 4 sütunlu Markdown tablosu olarak art arda yaz.
3. Sonucu \`${outputRelPath}\` dosyasına tam olarak şu JSON şemasıyla yaz:
\`\`\`json
{
  "title": "Kısa ve net rapor başlığı",
  "summary": "2-4 cümlelik yönetici özeti",
  "marketRegime": "RISK_ON | ACCUMULATION | NEUTRAL | CAUTIOUS | RISK_OFF",
  "actionVerdict": "DEPLOY_CASH | STAGED_ACCUMULATE | HOLD_AND_MONITOR | TAKE_PROFIT | DEFENSIVE",
  "highlights": ["Öne çıkan somut bulgu 1", "Öne çıkan somut bulgu 2", "Öne çıkan somut bulgu 3"],
  "contentMd": "## 1. ...\\n\\nZengin Markdown rapor içeriği..."
}
\`\`\`
4. Bu görev \`[WEB APP]\` kaynaklıdır: başka hiçbir ajana \`send_message\` gönderme, sohbet geçmişini sıfırlama. \`${outputRelPath}\` dosyasını yazıp doğruladıktan sonra kısa bir teyit mesajıyla turu bitir.`;
}

function normalizeHighlights(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .map((item) => String(item ?? "").trim())
    .filter(Boolean)
    .slice(0, 12);
}

export async function GET(request: NextRequest) {
  try {
    const rawJobId = request.nextUrl.searchParams.get("jobId");

    // Polling mode: check if jobId output has been written & persist to DB
    if (rawJobId) {
      const jobId = sanitizeJobId(rawJobId);
      if (!jobId) {
        return NextResponse.json({ status: "running", jobId: rawJobId });
      }

      // 1. Already imported into PostgreSQL?
      const existing = await prisma.masterKingReport.findUnique({
        where: { jobId },
      });
      if (existing) {
        return NextResponse.json({
          status: "completed",
          jobId,
          report: existing,
        });
      }

      // 2. Check output JSON file written by trading-master-king agent
      const outputPath = path.join(REPORTS_DIR, `${jobId}_output.json`);
      if (!fs.existsSync(outputPath)) {
        return NextResponse.json({ status: "running", jobId });
      }

      let parsedOutput: Record<string, unknown>;
      try {
        const rawText = fs.readFileSync(outputPath, "utf8").trim();
        if (!rawText) {
          return NextResponse.json({ status: "running", jobId });
        }
        parsedOutput = JSON.parse(rawText);
      } catch {
        // File might still be mid-write; treat as still running
        return NextResponse.json({ status: "running", jobId });
      }

      const contentMd = String(parsedOutput.contentMd || "").trim();
      const title = String(parsedOutput.title || "").trim();
      if (!contentMd || !title) {
        return NextResponse.json({ status: "running", jobId });
      }

      // Read optional input metadata snapshot
      let inputMeta: Record<string, any> = {};
      const inputPath = path.join(REPORTS_DIR, `${jobId}_input.json`);
      if (fs.existsSync(inputPath)) {
        try {
          inputMeta = JSON.parse(fs.readFileSync(inputPath, "utf8"));
        } catch {
          inputMeta = {};
        }
      }

      const language =
        String(
          parsedOutput.language || inputMeta.language || "TR"
        ).toUpperCase() === "EN"
          ? "EN"
          : "TR";

      const highlights = normalizeHighlights(parsedOutput.highlights);
      const snapshotPayload = inputMeta.portfolioSummary
        ? {
            portfolioSummary: inputMeta.portfolioSummary,
            holdingsCount: Array.isArray(inputMeta.holdings)
              ? inputMeta.holdings.length
              : 0,
            transactionsCount: Array.isArray(inputMeta.transactions)
              ? inputMeta.transactions.length
              : 0,
          }
        : null;

      const report = await prisma.masterKingReport.upsert({
        where: { jobId },
        update: {
          title,
          language,
          summary: String(parsedOutput.summary || "").trim(),
          marketRegime: String(
            parsedOutput.marketRegime || "NEUTRAL"
          )
            .toUpperCase()
            .trim()
            .slice(0, 64),
          actionVerdict: String(
            parsedOutput.actionVerdict || "HOLD_AND_MONITOR"
          )
            .toUpperCase()
            .trim()
            .slice(0, 64),
          highlightsJson: highlights as Prisma.InputJsonValue,
          contentMd,
          portfolioSnapshotJson: snapshotPayload
            ? (snapshotPayload as Prisma.InputJsonValue)
            : Prisma.DbNull,
          customNote: inputMeta.customNote
            ? String(inputMeta.customNote)
            : null,
          modelUsed: NEON_MEDIUM_MODEL,
        },
        create: {
          jobId,
          title,
          language,
          summary: String(parsedOutput.summary || "").trim(),
          marketRegime: String(
            parsedOutput.marketRegime || "NEUTRAL"
          )
            .toUpperCase()
            .trim()
            .slice(0, 64),
          actionVerdict: String(
            parsedOutput.actionVerdict || "HOLD_AND_MONITOR"
          )
            .toUpperCase()
            .trim()
            .slice(0, 64),
          highlightsJson: highlights as Prisma.InputJsonValue,
          contentMd,
          portfolioSnapshotJson: snapshotPayload
            ? (snapshotPayload as Prisma.InputJsonValue)
            : Prisma.DbNull,
          customNote: inputMeta.customNote
            ? String(inputMeta.customNote)
            : null,
          modelUsed: NEON_MEDIUM_MODEL,
        },
      });

      await syncDatabaseJsonNow().catch(() => null);

      return NextResponse.json({
        status: "completed",
        jobId,
        report,
      });
    }

    // Default GET: return archived reports + recent BUY/SELL transactions + live portfolio summary
    const [reports, snapshot] = await Promise.all([
      prisma.masterKingReport.findMany({
        orderBy: { createdAt: "desc" },
      }),
      gatherPortfolioSnapshotData(),
    ]);

    return NextResponse.json({
      reports,
      recentTransactions: snapshot.transactions.slice(0, 30),
      portfolioSummary: snapshot.portfolioSummary,
    });
  } catch (error) {
    console.error("GET /api/master-king error:", error);
    return NextResponse.json(
      { error: "Master King verileri okunurken sunucu hatası oluştu." },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json().catch(() => ({}));
    const customNote =
      typeof body?.customNote === "string" ? body.customNote.trim() : "";
    const language: "TR" | "EN" =
      String(body?.language || "TR").toUpperCase() === "EN" ? "EN" : "TR";
    const dryRun = Boolean(body?.dryRun);

    const targetAgentId = getTradingMasterKingConversationId();
    if (!targetAgentId) {
      return NextResponse.json(
        {
          error:
            "data/agent-registry.json içinde trading-master-king ajan kimliği bulunamadı.",
        },
        { status: 500 }
      );
    }

    ensureReportsDir();
    const jobId = `mk_${Date.now()}_${crypto.randomBytes(3).toString("hex")}`;
    const inputRelPath = `data/master-king-reports/${jobId}_input.json`;
    const outputRelPath = `data/master-king-reports/${jobId}_output.json`;
    const inputAbsPath = path.join(process.cwd(), inputRelPath);

    const snapshot = await gatherPortfolioSnapshotData();
    const inputPayload = {
      jobId,
      createdAt: new Date().toISOString(),
      language,
      customNote: customNote || null,
      modelUsed: NEON_MEDIUM_MODEL,
      portfolioSummary: snapshot.portfolioSummary,
      holdings: snapshot.holdings,
      transactions: snapshot.transactions,
    };

    fs.writeFileSync(inputAbsPath, JSON.stringify(inputPayload, null, 2), "utf8");

    const prompt = buildMasterKingPrompt({
      jobId,
      inputRelPath,
      outputRelPath,
      language,
      customNote,
    });

    if (!dryRun) {
      let lsConfig = readLsConfigFromDisk();
      if (!lsConfig) {
        lsConfig = runSyncLsConfigScript();
      }
      if (!lsConfig) {
        return NextResponse.json(
          {
            error:
              "Antigravity Language Server bağlantısı bulunamadı (data/antigravity-ls-config.json).",
          },
          { status: 502 }
        );
      }

      try {
        await sendToMasterKingWithNeonMedium(lsConfig, targetAgentId, prompt);
      } catch (firstErr) {
        console.warn(
          "Master King LS first attempt failed, running sync-ls-config.js and retrying:",
          firstErr
        );
        const refreshedConfig = runSyncLsConfigScript();
        if (!refreshedConfig) {
          return NextResponse.json(
            {
              error: `Trading Master King uyandırılamadı: ${
                firstErr instanceof Error ? firstErr.message : String(firstErr)
              }`,
            },
            { status: 502 }
          );
        }
        try {
          await sendToMasterKingWithNeonMedium(
            refreshedConfig,
            targetAgentId,
            prompt
          );
        } catch (retryErr) {
          return NextResponse.json(
            {
              error: `Trading Master King uyandırma yeniden denemesi başarısız: ${
                retryErr instanceof Error ? retryErr.message : String(retryErr)
              }`,
            },
            { status: 502 }
          );
        }
      }
    }

    return NextResponse.json({
      success: true,
      jobId,
      status: "running",
      language,
      modelUsed: NEON_MEDIUM_MODEL,
      targetAgentId,
      startedAt: Date.now(),
      inputPath: inputRelPath,
      outputPath: outputRelPath,
      ...(dryRun ? { prompt } : {}),
    });
  } catch (error) {
    console.error("POST /api/master-king error:", error);
    return NextResponse.json(
      { error: "Strateji raporu başlatılırken sunucu hatası oluştu." },
      { status: 500 }
    );
  }
}

export async function DELETE(request: NextRequest) {
  try {
    const id = request.nextUrl.searchParams.get("id")?.trim();
    if (!id) {
      return NextResponse.json(
        { error: "Silinecek rapor ID bilgisi eksik." },
        { status: 400 }
      );
    }

    const existing = await prisma.masterKingReport.findUnique({
      where: { id },
    });
    if (!existing) {
      return NextResponse.json(
        { error: "Rapor bulunamadı." },
        { status: 404 }
      );
    }

    await prisma.masterKingReport.delete({ where: { id } });
    await syncDatabaseJsonNow().catch(() => null);

    return NextResponse.json({ success: true, id });
  } catch (error) {
    console.error("DELETE /api/master-king error:", error);
    return NextResponse.json(
      { error: "Rapor silinirken sunucu hatası oluştu." },
      { status: 500 }
    );
  }
}
