import fs from "fs";
import path from "path";
import { execFile } from "child_process";
import { promisify } from "util";
import type { TvChartSpec } from "@/lib/tv-vision-extractor";
import { releasePrismaConnection } from "@/lib/prisma";

const execFileAsync = promisify(execFile);

const PROJECT_ROOT = process.cwd();
const BRANDED_CHARTS_DIR = path.join(
  PROJECT_ROOT,
  "exports",
  "Branded_Charts"
);
const SCRIPTS_DIR = path.join(PROJECT_ROOT, "scripts");

export interface LocalChartGenInput {
  symbol: string;
  chartType: string;
  timeframe?: string;
  tradingViewLinks: string[];
  cachedSpecJson?: TvChartSpec | TvChartSpec[] | null;
  existingCharts?: string[];
}

export interface LocalChartGenResult {
  generatedCharts: string[];
  detectedTimeframe?: string;
  chartSpecJson?: TvChartSpec | TvChartSpec[] | null;
  mode: "ZERO_TOKEN_LOCAL";
}

function getTodayIso(): string {
  return new Date().toISOString().slice(0, 10);
}

export function allocateVersionedFileName(basePrefix: string): {
  fileName: string;
  fullPath: string;
} {
  fs.mkdirSync(BRANDED_CHARTS_DIR, { recursive: true });
  const dateStr = getTodayIso();
  const baseName = `${basePrefix}_${dateStr}`;

  let maxVersion = 0;
  try {
    const entries = fs.readdirSync(BRANDED_CHARTS_DIR);
    const exactName = `${baseName}.png`.toLowerCase();
    const escapedBase = baseName.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const verRegex = new RegExp(`^${escapedBase}_v(\\d+)\\.png$`, "i");

    for (const entry of entries) {
      const lower = entry.toLowerCase();
      if (lower === exactName) {
        maxVersion = Math.max(maxVersion, 1);
      } else {
        const m = entry.match(verRegex);
        if (m) {
          maxVersion = Math.max(maxVersion, Number(m[1]) || 1);
        }
      }
    }
  } catch {
    // Fallback below
  }

  const candidate =
    maxVersion === 0 ? `${baseName}.png` : `${baseName}_v${maxVersion + 1}.png`;
  const fullPath = path.join(BRANDED_CHARTS_DIR, candidate);
  return { fileName: candidate, fullPath };
}

async function runNodeScript(
  scriptPath: string,
  args: string[],
  options: { timeoutMs?: number; needsDbRelease?: boolean } = {}
): Promise<string> {
  const { timeoutMs = 120000, needsDbRelease = false } = options;
  if (needsDbRelease) {
    // Release Next.js PGlite single-connection slot before spawning child DB script
    await releasePrismaConnection();
  }
  const { stdout } = await execFileAsync(
    process.execPath,
    [scriptPath, ...args],
    {
      cwd: PROJECT_ROOT,
      timeout: timeoutMs,
      windowsHide: true,
      maxBuffer: 10 * 1024 * 1024,
    }
  );
  return stdout;
}

function parseOverlayMeta(stdout: string): { timeframe?: string } {
  const lines = String(stdout || "")
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  for (let i = lines.length - 1; i >= 0; i--) {
    if (lines[i].startsWith("{") && lines[i].endsWith("}")) {
      try {
        const parsed = JSON.parse(lines[i]);
        if (parsed && typeof parsed === "object") {
          return {
            timeframe:
              typeof parsed.timeframe === "string" && parsed.timeframe.trim()
                ? parsed.timeframe.trim().toUpperCase()
                : undefined,
          };
        }
      } catch {
        // continue
      }
    }
  }
  return {};
}

async function renderOnChainLeg(symbol: string): Promise<string> {
  const sym = symbol.toUpperCase().replace(/[^A-Z0-9]/g, "");
  if (sym === "BTC" || sym === "BTCUSD" || sym === "BTCUSDT") {
    const { fileName, fullPath } = allocateVersionedFileName(
      "VSFTrade_BTC_OnChain_Valuation_1W"
    );
    await runNodeScript(
      path.join(BRANDED_CHARTS_DIR, "onchain-valuation-chart.js"),
      ["--db", fullPath],
      { needsDbRelease: true }
    );
    if (!fs.existsSync(fullPath)) {
      throw new Error("BTC On-Chain chart output was not created");
    }
    return fileName;
  }

  if (sym === "ETH" || sym === "ETHUSD" || sym === "ETHUSDT") {
    const { fileName, fullPath } = allocateVersionedFileName(
      "VSFTrade_ETH_OnChain_Valuation_1W"
    );
    await runNodeScript(
      path.join(BRANDED_CHARTS_DIR, "eth-onchain-valuation-chart.js"),
      ["--db", fullPath],
      { needsDbRelease: true }
    );
    if (!fs.existsSync(fullPath)) {
      throw new Error("ETH On-Chain chart output was not created");
    }
    return fileName;
  }

  throw new Error(
    `On-Chain valuation model currently supports BTC and ETH (received: ${symbol})`
  );
}

async function renderTechnicalLeg(
  symbol: string,
  tradingViewLinks: string[]
): Promise<{
  files: string[];
  detectedTimeframe?: string;
}> {
  const cleanLinks = (tradingViewLinks || [])
    .map((l) => String(l || "").trim())
    .filter(Boolean);

  if (cleanLinks.length === 0) {
    throw new Error(
      "Please enter at least one TradingView link for technical chart generation."
    );
  }

  const cleanSym =
    symbol.toUpperCase().replace(/[^A-Z0-9]/g, "") || "ASSET";
  const overlayScript = path.join(SCRIPTS_DIR, "render-tv-exact-overlay.js");
  const outputs: string[] = [];
  let detectedTimeframe: string | undefined;

  for (let i = 0; i < cleanLinks.length; i++) {
    const link = cleanLinks[i];
    const suffix = cleanLinks.length > 1 ? `_${i + 1}` : "";
    const { fileName, fullPath } = allocateVersionedFileName(
      `VSFTrade_${cleanSym}_Vector${suffix}`
    );

    const stdout = await runNodeScript(overlayScript, [
      "--url",
      link,
      "--symbol",
      cleanSym,
      "--out",
      fullPath,
    ]);

    if (!fs.existsSync(fullPath)) {
      throw new Error(
        `0-token TV overlay output was not created for ${cleanSym}`
      );
    }

    const meta = parseOverlayMeta(stdout);
    if (!detectedTimeframe && meta.timeframe) {
      detectedTimeframe = meta.timeframe;
    }
    outputs.push(fileName);
  }

  return { files: outputs, detectedTimeframe };
}

export async function generateChartsLocallyZeroToken(
  input: LocalChartGenInput
): Promise<LocalChartGenResult> {
  const chartType = (input.chartType || "TECHNICAL").toUpperCase().trim();
  const generatedCharts: string[] = [];
  let detectedTimeframe: string | undefined;

  if (chartType === "ONCHAIN") {
    const fileName = await renderOnChainLeg(input.symbol);
    generatedCharts.push(fileName);
    detectedTimeframe = "1W";
  } else {
    const techRes = await renderTechnicalLeg(
      input.symbol,
      input.tradingViewLinks
    );
    generatedCharts.push(...techRes.files);
    detectedTimeframe = techRes.detectedTimeframe;
  }

  return {
    generatedCharts,
    ...(detectedTimeframe ? { detectedTimeframe } : {}),
    mode: "ZERO_TOKEN_LOCAL",
  };
}

export const generateLocalCharts = generateChartsLocallyZeroToken;
