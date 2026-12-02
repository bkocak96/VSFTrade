import { NextRequest, NextResponse } from "next/server";
import fs from "fs";
import path from "path";
import { execFile, execFileSync } from "child_process";
import { prisma } from "@/lib/prisma";
import {
  extractSafetyScoreFromPdf,
  getLatestFaSafetyScoresMapFromDb,
  loadFaScoreCache,
  saveFaScoreCache,
  upsertFaSafetyScoresToDb,
} from "@/lib/fa-score-history";

const DEFAULT_FA_BOT_ID = "ba93ff42-a755-4d97-b8dd-021d4812ddcd";
const DEFAULT_TA_BOT_ID = "3088f360-8bbf-488c-bc6d-b74f5329d801";

const AGENT_REGISTRY_PATH = path.join(
  process.cwd(),
  "data",
  "agent-registry.json"
);

function getAgentConversationId(
  agentKey: "FA_BOT" | "TA_BOT" | "PO_SM" | "CRO",
  flatKey: "fa-bot" | "ta-bot" | "po-sm" | "cro",
  fallbackId: string
): string {
  try {
    if (fs.existsSync(AGENT_REGISTRY_PATH)) {
      const parsed = JSON.parse(fs.readFileSync(AGENT_REGISTRY_PATH, "utf8"));
      const fromAgentsObj = parsed?.agents?.[agentKey]?.conversationId;
      if (typeof fromAgentsObj === "string" && fromAgentsObj.trim().length > 10) {
        return fromAgentsObj.trim();
      }
      const fromFlatKey = parsed?.[flatKey];
      if (typeof fromFlatKey === "string" && fromFlatKey.trim().length > 10) {
        return fromFlatKey.trim();
      }
    }
  } catch {
    // Fallback to default ID on read/parse error
  }
  return fallbackId;
}

const LS_CONFIG_PATH = path.join(
  process.cwd(),
  "data",
  "antigravity-ls-config.json"
);

interface AntigravityLsConfig {
  address: string;
  csrfToken: string;
  updatedAt?: string;
}

let cachedLsConfig: AntigravityLsConfig | null = null;

function getLocalTodayDateString(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

const EN_MONTHS = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];
const TR_MONTHS = [
  "Ocak", "Şubat", "Mart", "Nisan", "Mayıs", "Haziran",
  "Temmuz", "Ağustos", "Eylül", "Ekim", "Kasım", "Aralık",
];

/**
 * Shared, strict 3-dimension live research block used by BOTH the full FA report prompt
 * and the score-only prompt, so both pipelines research identically (min. 6 searches,
 * current month/year targeted queries, mandatory latest-news dimension + evidence list).
 */
function buildFaResearchBlock(
  ticker: string,
  category: string,
  todayDate: string
): string {
  const now = new Date();
  const year = now.getFullYear();
  const monthEn = EN_MONTHS[now.getMonth()];
  const monthTr = TR_MONTHS[now.getMonth()];
  const prevMonthEn = EN_MONTHS[(now.getMonth() + 11) % 12];
  const newsHint =
    category === "BIST"
      ? `"${ticker} KAP ${monthTr} ${year}", "${ticker} haber son dakika ${monthTr} ${year}"`
      : category === "Crypto"
      ? `"${ticker} crypto news ${monthEn} ${year}", "${ticker} partnership OR listing OR ETF ${monthEn} ${year}"`
      : category === "Commodities"
      ? `"${ticker} price news ${monthEn} ${year}", "${ticker} supply OPEC OR central bank OR tariff ${monthEn} ${year}"`
      : `"${ticker} stock news ${monthEn} ${year}", "${ticker} earnings OR guidance OR acquisition ${monthEn} ${year}"`;

  return `### 🔍 ZORUNLU 3-BOYUTLU CANLI WEB ARAŞTIRMASI (\`search_web\`) — EZBERDEN / ESKİ VERİYLE YAZMA YASAĞI
Bugünün tarihi **${todayDate}** (${monthTr} ${year}). Eğitim verindeki bilgiler ESKİDİR; skoru ve analizi yalnızca bu turda bulduğun güncel verilere dayandır.

**Asgari kural: Tur 1'de TEK SEFERDE PARALEL en az 6 adet \`search_web\` çağrısı yap (her boyut için en az 2).** 2-3 aramayla yetinmek YASAKTIR. Sorgularda genel "2025 2026" kalıbı yerine mutlaka **"${monthEn} ${year}"**, **"${prevMonthEn} ${year}"**, **"latest"**, **"this week"** gibi güncel zaman ifadeleri kullan.

- **Boyut 1 — En Güncel Finansallar / On-Chain / Arz (≥2 arama):** \`Stocks\`: en son açıklanan çeyrek bilançosu (Gelir, Net Kâr, EPS, FCF, marjlar, Guidance, P/E, EV/EBITDA); \`BIST\`: en son TMS 29 enflasyon muhasebeli bilanço, Net Borç/FAVÖK, ihracat oranı, bedelsiz/sermaye artırımı, temettü; \`Crypto\`: güncel dolaşımdaki arz, yaklaşan Unlock takvimi, TVL, protokol geliri, buyback/burn; \`Commodities\`: fiziki arz-talep dengesi, AISC maliyet tabanı, merkez bankası/endüstriyel talep. Sorguya "latest quarter" / "Q3 ${year}" gibi en son dönemi ekle.
- **Boyut 2 — En Güncel Ürün / Teknoloji / Mimari Lansmanları (≥2 arama):** Son 1-3 ayda duyurulan yeni ürünler, ağ yükseltmeleri, AI/çip/bulut ürünleri, kapasite yatırımları ve yol haritası kilometre taşları.
- **Boyut 3 — EN GÜNCEL HABERLER, Kurumsal Ortaklıklar, M&A & Regülasyon (≥2 arama — ATLANAMAZ):** Son 30 gündeki haber akışı: yeni anlaşmalar/ortaklıklar, satın almalar, KAP bildirimleri, ETF/ETP başvuruları, CEO/yönetim değişiklikleri, dava/regülasyon kararları. Örnek sorgular: ${newsHint}.

**Kanıt Kuralı:** Turunu bitirirken yazacağın özete **"📰 Son Gelişmeler"** başlığıyla, Boyut 3 aramalarından bulduğun **en az 3 güncel haberi tarihleriyle** (\`YYYY-MM-DD\` veya \`Ay YYYY\`) listele. Tarihli güncel haber bulamadıysan bunu açıkça yaz ve ek arama yap; tarihsiz/eski haberle skor üretme.`;
}

async function verifyLsConnection(
  address: string,
  csrfToken: string
): Promise<boolean> {
  if (!address || !csrfToken) return false;
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 1800);
    const res = await fetch(
      `http://${address}/exa.language_server_pb.LanguageServerService/Heartbeat`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json; charset=utf-8",
          "x-codeium-csrf-token": csrfToken,
          "Connect-Protocol-Version": "1",
        },
        body: JSON.stringify({}),
        signal: controller.signal,
      }
    );
    clearTimeout(timer);
    return res.ok;
  } catch {
    return false;
  }
}

function saveLsConfigToFile(cfg: AntigravityLsConfig) {
  try {
    const dir = path.dirname(LS_CONFIG_PATH);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
    fs.writeFileSync(
      LS_CONFIG_PATH,
      JSON.stringify(
        { ...cfg, updatedAt: new Date().toISOString() },
        null,
        2
      ),
      "utf8"
    );
  } catch {
    // Ignore file write errors
  }
}

async function discoverAntigravityLS(): Promise<AntigravityLsConfig | null> {
  // 1. Check in-memory cache
  if (
    cachedLsConfig &&
    (await verifyLsConnection(cachedLsConfig.address, cachedLsConfig.csrfToken))
  ) {
    return cachedLsConfig;
  }

  // 2. Check process.env
  const envAddr = process.env.ANTIGRAVITY_LS_ADDRESS?.trim();
  const envToken = process.env.ANTIGRAVITY_CSRF_TOKEN?.trim();
  if (envAddr && envToken && (await verifyLsConnection(envAddr, envToken))) {
    cachedLsConfig = { address: envAddr, csrfToken: envToken };
    saveLsConfigToFile(cachedLsConfig);
    return cachedLsConfig;
  }

  // 3. Check persisted config file
  try {
    if (fs.existsSync(LS_CONFIG_PATH)) {
      const parsed = JSON.parse(
        fs.readFileSync(LS_CONFIG_PATH, "utf8")
      ) as Partial<AntigravityLsConfig>;
      if (
        parsed.address &&
        parsed.csrfToken &&
        (await verifyLsConnection(parsed.address, parsed.csrfToken))
      ) {
        cachedLsConfig = {
          address: parsed.address,
          csrfToken: parsed.csrfToken,
        };
        return cachedLsConfig;
      }
    }
  } catch {
    // Ignore file read errors
  }

  // 4. Discover via OS process table (Windows PowerShell or macOS/Linux ps + lsof)
  if (process.platform === "win32") {
    try {
      const psScript = `
$p = Get-CimInstance Win32_Process -Filter "Name LIKE 'language_server%'" | Select-Object -First 1
if ($p) {
  $token = ""
  if ($p.CommandLine -match '--csrf_token[=\\s]+([a-zA-Z0-9\\-_]+)') { $token = $Matches[1] }
  $ports = Get-NetTCPConnection -OwningProcess $p.ProcessId -State Listen -ErrorAction SilentlyContinue | Select-Object -ExpandProperty LocalPort
  @{ pid = $p.ProcessId; csrfToken = $token; ports = @($ports) } | ConvertTo-Json -Compress
}
`.trim();

      const rawOut = execFileSync(
        "powershell.exe",
        ["-NoProfile", "-NonInteractive", "-Command", psScript],
        { encoding: "utf8", timeout: 6000 }
      ).trim();

      if (rawOut) {
        const info = JSON.parse(rawOut) as {
          pid?: number;
          csrfToken?: string;
          ports?: number[];
        };
        const token = info.csrfToken || envToken || "";
        const ports = Array.isArray(info.ports) ? info.ports : [];
        if (token && ports.length > 0) {
          for (const port of ports) {
            const candidateAddr = `127.0.0.1:${port}`;
            if (await verifyLsConnection(candidateAddr, token)) {
              cachedLsConfig = { address: candidateAddr, csrfToken: token };
              saveLsConfigToFile(cachedLsConfig);
              return cachedLsConfig;
            }
          }
        }
      }
    } catch (err) {
      console.warn("PowerShell LS discovery warning:", err);
    }
  } else {
    try {
      const psOut = execFileSync("ps", ["-ax", "-o", "pid=,command="], {
        encoding: "utf8",
        timeout: 5000,
      });
      const lines = psOut.split("\n");
      for (const line of lines) {
        if (!line.includes("language_server")) continue;
        const trimmed = line.trim();
        const pidMatch = trimmed.match(/^(\d+)\s+(.*)$/);
        if (!pidMatch) continue;
        const pid = pidMatch[1];
        const cmd = pidMatch[2];
        const tokenMatch = cmd.match(/--csrf_token[=\s]+([a-zA-Z0-9\-_]+)/);
        const token = tokenMatch?.[1] || envToken || "";
        if (!token) continue;

        let lsofOut = "";
        try {
          lsofOut = execFileSync(
            "lsof",
            ["-nP", "-iTCP", "-sTCP:LISTEN", "-a", "-p", pid],
            { encoding: "utf8", timeout: 5000 }
          );
        } catch {
          // Fallback if lsof exits non-zero or is in /usr/sbin/lsof
          try {
            lsofOut = execFileSync(
              "/usr/sbin/lsof",
              ["-nP", "-iTCP", "-sTCP:LISTEN", "-a", "-p", pid],
              { encoding: "utf8", timeout: 5000 }
            );
          } catch {
            continue;
          }
        }

        const portSet = new Set<number>();
        for (const lLine of lsofOut.split("\n")) {
          const m = lLine.match(/:(\d+)\s+\(LISTEN\)/);
          if (m) portSet.add(Number(m[1]));
        }

        for (const port of portSet) {
          const candidateAddr = `127.0.0.1:${port}`;
          if (await verifyLsConnection(candidateAddr, token)) {
            cachedLsConfig = { address: candidateAddr, csrfToken: token };
            saveLsConfigToFile(cachedLsConfig);
            return cachedLsConfig;
          }
        }
      }
    } catch (err) {
      console.warn("POSIX LS discovery warning:", err);
    }
  }

  return null;
}

async function fetchJsonWithTimeout(
  url: string,
  options: RequestInit = {},
  timeoutMs = 2800
): Promise<any | null> {
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    const res = await fetch(url, {
      ...options,
      headers: {
        "User-Agent":
          "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36",
        Accept: "application/json",
        ...(options.headers || {}),
      },
      signal: controller.signal,
      cache: "no-store",
    });
    clearTimeout(timer);
    if (!res.ok) return null;
    return await res.json();
  } catch {
    return null;
  }
}

function formatPriceValue(val: number): string {
  if (!Number.isFinite(val)) return String(val);
  if (val >= 100) return val.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  if (val >= 1) return val.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 4 });
  return val.toLocaleString("en-US", { minimumFractionDigits: 4, maximumFractionDigits: 6 });
}

async function fetchLiveMarketSnapshot(
  ticker: string,
  category: string
): Promise<string | null> {
  const cleanTicker = ticker.toUpperCase().trim();

  if (category === "Crypto") {
    // 1. Hyperliquid Perp/Spot Live Mark Price
    const hlData = await fetchJsonWithTimeout(
      "https://api.hyperliquid.xyz/info",
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ type: "metaAndAssetCtxs" }),
      },
      2500
    );
    if (Array.isArray(hlData) && hlData.length >= 2) {
      const universe = hlData[0]?.universe;
      const assetCtxs = hlData[1];
      if (Array.isArray(universe) && Array.isArray(assetCtxs)) {
        const idx = universe.findIndex(
          (u: any) => String(u?.name || "").toUpperCase() === cleanTicker
        );
        if (idx !== -1 && assetCtxs[idx]?.markPx) {
          const markPx = Number(assetCtxs[idx].markPx);
          const prevDayPx = Number(assetCtxs[idx].prevDayPx || 0);
          const changePct =
            prevDayPx > 0
              ? ` | 24s Değişim: ${(((markPx - prevDayPx) / prevDayPx) * 100).toFixed(2)}%`
              : "";
          return `Anlık Canlı Kripto Fiyatı (${cleanTicker}): $${formatPriceValue(markPx)} USD${changePct} (Kaynak: Hyperliquid L1 Canlı Borsa Verisi)`;
        }
      }
    }

    // 2. Binance Spot API fallback
    const binanceData = await fetchJsonWithTimeout(
      `https://api.binance.com/api/v3/ticker/24hr?symbol=${encodeURIComponent(cleanTicker)}USDT`,
      {},
      2500
    );
    if (binanceData?.lastPrice && Number(binanceData.lastPrice) > 0) {
      const lastPx = Number(binanceData.lastPrice);
      const lowPx = Number(binanceData.lowPrice || 0);
      const highPx = Number(binanceData.highPrice || 0);
      const rangeStr =
        lowPx > 0 && highPx > 0
          ? ` | 24s Aralık: $${formatPriceValue(lowPx)} – $${formatPriceValue(highPx)}`
          : "";
      return `Anlık Canlı Kripto Fiyatı (${cleanTicker}USDT): $${formatPriceValue(lastPx)} USD${rangeStr} (Kaynak: Binance Spot Canlı Verisi)`;
    }

    // 3. Yahoo Finance Crypto fallback (${cleanTicker}-USD)
    const yfCrypto = await fetchJsonWithTimeout(
      `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(cleanTicker)}-USD?interval=1d&range=5d`,
      {},
      2500
    );
    const yfMeta = yfCrypto?.chart?.result?.[0]?.meta;
    if (yfMeta?.regularMarketPrice) {
      const px = Number(yfMeta.regularMarketPrice);
      const low52 = yfMeta.fiftyTwoWeekLow ? ` | 52H Dip/Zirve: $${formatPriceValue(Number(yfMeta.fiftyTwoWeekLow))} – $${formatPriceValue(Number(yfMeta.fiftyTwoWeekHigh))}` : "";
      return `Anlık Canlı Kripto Fiyatı (${cleanTicker}-USD): $${formatPriceValue(px)} USD${low52} (Kaynak: Yahoo Finance Canlı Verisi)`;
    }

    return null;
  }

  if (category === "BIST") {
    const cleanBist = cleanTicker.replace(/\.IS$/i, "");
    const yfBist = await fetchJsonWithTimeout(
      `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(cleanBist)}.IS?interval=1d&range=5d`,
      {},
      2800
    );
    const meta = yfBist?.chart?.result?.[0]?.meta;
    if (meta?.regularMarketPrice) {
      const px = Number(meta.regularMarketPrice);
      const low52 = Number(meta.fiftyTwoWeekLow || 0);
      const high52 = Number(meta.fiftyTwoWeekHigh || 0);
      const range52 =
        low52 > 0 && high52 > 0
          ? ` | 52 Haftalık Aralık (Bölünme/Bedelsiz Sonrası Düzeltilmiş): ₺${formatPriceValue(low52)} – ₺${formatPriceValue(high52)}`
          : "";
      return `Anlık Canlı BIST Hisse Fiyatı (${cleanBist}.IS — Bölünme/Bedelsiz Sonrası Düzeltilmiş Gerçek Fiyat): ₺${formatPriceValue(px)} TRY${range52} (Kaynak: Borsa İstanbul / Yahoo Finance Canlı Verisi)`;
    }
    return null;
  }

  if (category === "Commodities") {
    const commodityMap: Record<string, string> = {
      GOLD: "GC=F",
      XAU: "GC=F",
      XAUUSD: "GC=F",
      SILVER: "SI=F",
      XAG: "SI=F",
      XAGUSD: "SI=F",
      COPPER: "HG=F",
      HG: "HG=F",
      OIL: "CL=F",
      WTI: "CL=F",
      CRUDE: "CL=F",
      BRENT: "BZ=F",
      PLATINUM: "PL=F",
      XPT: "PL=F",
      PALLADIUM: "PA=F",
      XPD: "PA=F",
      NATGAS: "NG=F",
      NG: "NG=F",
    };
    const yahooSym = commodityMap[cleanTicker] || `${cleanTicker}=F`;
    const yfComm = await fetchJsonWithTimeout(
      `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(yahooSym)}?interval=1d&range=5d`,
      {},
      2800
    );
    const meta = yfComm?.chart?.result?.[0]?.meta;
    if (meta?.regularMarketPrice) {
      const px = Number(meta.regularMarketPrice);
      const low52 = Number(meta.fiftyTwoWeekLow || 0);
      const high52 = Number(meta.fiftyTwoWeekHigh || 0);
      const range52 =
        low52 > 0 && high52 > 0
          ? ` | 52 Haftalık Aralık: $${formatPriceValue(low52)} – $${formatPriceValue(high52)}`
          : "";
      return `Anlık Canlı Emtia Fiyatı (${cleanTicker} / ${yahooSym}): $${formatPriceValue(px)} USD${range52} (Kaynak: COMEX/NYMEX / Yahoo Finance Canlı Verisi)`;
    }
    return null;
  }

  // Default: Stocks (US / Global Equities)
  const yfStock = await fetchJsonWithTimeout(
    `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(cleanTicker)}?interval=1d&range=5d`,
    {},
    2800
  );
  const meta = yfStock?.chart?.result?.[0]?.meta;
  if (meta?.regularMarketPrice) {
    const px = Number(meta.regularMarketPrice);
    const currency = meta.currency || "USD";
    const low52 = Number(meta.fiftyTwoWeekLow || 0);
    const high52 = Number(meta.fiftyTwoWeekHigh || 0);
    const range52 =
      low52 > 0 && high52 > 0
        ? ` | 52 Haftalık Aralık: $${formatPriceValue(low52)} – $${formatPriceValue(high52)}`
        : "";
    return `Anlık Canlı Hisse Fiyatı (${cleanTicker}): $${formatPriceValue(px)} ${currency}${range52} (Kaynak: NASDAQ/NYSE / Yahoo Finance Canlı Verisi)`;
  }

  return null;
}

function buildFaPrompt(
  ticker: string,
  category: string,
  todayDate: string,
  customNote: string,
  liveMarketSnapshot: string | null,
  faBaselineBlock: string
): string {
  const projectRootPosix = process.cwd().replace(/\\/g, "/");
  const trPath = path.join(
    process.cwd(),
    "Analysis",
    "FA",
    category,
    "Turkish",
    `${ticker}_Temel_Analiz_Raporu_${todayDate}.pdf`
  );
  const enPath = path.join(
    process.cwd(),
    "Analysis",
    "FA",
    category,
    "English",
    `${ticker}_Fundamental_Analysis_Report_${todayDate}.pdf`
  );
  const lowerTicker = ticker.toLowerCase();
  const isCrypto = category === "Crypto";
  const templateEngine = isCrypto
    ? "render_crypto_fa.js"
    : "render_stock_fa.js";
  const renderFnName = isCrypto ? "renderCryptoFA" : "renderStockFA";

  const livePriceBlock = liveMarketSnapshot
    ? `\n\n📌 **DOĞRULANMIŞ ANLIK CANLI BORSA FİYATI (ZORUNLU REFERANS FİYAT):**\n> **${liveMarketSnapshot}**\n> ⚠️ **KESİN KURAL:** Rapordaki \`Ref Price\` (Güncel Fiyat) alanını ve \`Market Cap / FDV / P/E\` çarpan hesaplamalarını **KESİNLİKLE YUKARIDAKİ CANLI BORSA FİYATI ÜZERİNDEN** yap! \`search_web\` özetlerinde geçen eski fiyatları veya bölünme/bedelsiz öncesi eski fiyatları **ASLA KULLANMA**!`
    : `\n\n⚠️ **CANLI FİYAT KURALI:** Rapordaki \`Ref Price\` ve \`Market Cap / FDV\` değerlerini eski makalelerden değil, bugünün (${todayDate}) canlı borsa fiyatından doğrula!`;

  return `[WEB APP] ⚡ **1-CLICK FA RAPOR TALEBİ (\`FA_REPORT\`) — ${ticker} (${category}) | Tarih: ${todayDate}**

Kullanıcı web uygulamasındaki **FA Agent Reports** sekmesinden **"⚡ FA Analiz Üret"** butonuna basarak **\`${ticker}\` (\`${category}\`)** varlığı için yeni bir çift dilli (TR + EN) **Temel Analiz (FA) Raporu** üretilmesini talep etti.${
    customNote ? `\n\n📌 **Kullanıcı Özel Odak / Notu:** "${customNote}"` : ""
  }${livePriceBlock}${faBaselineBlock}

---
### ⚡ SÜRE OPTİMİZASYONU (KALİTEDEN %0 ÖDÜN — 2 TURDA TAMAMLAMA PROTOKOLÜ)
1. **Tur 1 (Tek Turda Paralel Referans Okuma + En Az 6x \`search_web\`):**
   - \`.agents/skills/role-fa-bot/references/arastirma-kontrol-listesi.md\` ve \`.agents/skills/role-fa-bot/references/guven-skoru-metodolojisi.md\` dosyalarını okurken **AYNI TURDA PARALEL OLARAK en az 6 adet \`search_web\` aramasını** birlikte çağır! Ayrı bir okuma turu harcama.
2. **Motor Dosyalarını Okuma ve Düzenleme Yasağı (\`0 Saniye Kayıp\`):**
   - \`.agents/skills/role-fa-bot/scripts/${templateEngine}\` dosyasını **KESİNLİKLE \`read_file\` ile okuma ve \`edit_file\` ile düzenleme!** Motor zaten tüm \`YYYY-MM-DD\` tarihlerini dinamik çevirir, \`--no-sandbox\` + geçici ASCII PDF kopyalama ile hedef klasöre ilk denemede ~7 saniyede basar ve sonunda otomatik \`SELF_AUDIT_OK\` çıktısı verir. Doğrudan \`.agents/skills/role-fa-bot/SKILL.md\` §4.3 içindeki hazır \`${renderFnName}(cfg)\` şemasını kullan:
     \`\`\`js
     const { ${renderFnName} } = require("${projectRootPosix}/.agents/skills/role-fa-bot/scripts/${templateEngine.replace(".js", "")}");
     \`\`\`
3. **Tur 2 (\`write_file\` + \`run_command\` Aynı Turda — Ekstra Tur Açılmaz):**
   - Araştırma biter bitmez **aynı turda** kendi scratch klasörüne \`run_${lowerTicker}.js\` dosyasını \`write_file\` ile yaz **VE HEMEN AYNI TURDA** \`run_command\` ile \`node "<scratch>/run_${lowerTicker}.js"\` komutunu çalıştır.
   - Konsolda \`SELF_AUDIT_OK\` çıktısını gördüğünde ekstra bir \`node -e\` öz-denetim turu, PNG ekran görüntüsü okuma turu veya \`localhost:3000\` fetch turu **AÇMA** (Web App yeni PDF'leri otomatik algılayıp Güven Skorunu PostgreSQL \`FaSafetyScoreHistory\` tablosuna ve \`fa-scores-cache.json\` dosyasına kendisi kaydediyor).
   - Bu görev \`[WEB APP]\` kaynaklı olduğu için **hiçbir ajana \`send_message\` gönderme**; konsolda \`SELF_AUDIT_OK\` görür görmez 5 kriter puan kırılımını ve **"📰 Son Gelişmeler"** listesini yazıp turunu derhal bitir.

${buildFaResearchBlock(ticker, category, todayDate)}

---
### 📄 RAPOR ÜRETİM & KALİTE STANDARTLARI (\`FA_REPORT\`)
1. **Sıkı Kalibre Edilmiş Yatırım Güven Skoru (\`0–100\`):**
   - Güven Skorunu \`guven-skoru-metodolojisi.md\` içindeki 5 ağırlıklı kritere, kırmızı çizgi tavanlarına ve lig çapalarına göre hesapla; \`safetyScore\` alanına tam sayı olarak ver ve \`scoreBars\` dizisinde 5 kriteri göster.
   - Önceki skor mevcutsa rapor içinde değişim nedenini somut verilerle açıkla.
2. **%100 Kişisel Veri Gizliliği & Dil Saflığı (\`AGENTS.md\` §6.3 & §6.4):**
   - Rapor içinde kullanıcının portföy adedi, kişisel maliyeti veya bakiyesi **KESİNLİKLE YER ALAMAZ**.
   - TR alanlarda İngilizce terim/etiket, EN alanlarda Türkçe kelime bulunamaz.
3. **Hedef PDF Çıktı Yolları:**
   - **Türkçe PDF:** \`${trPath}\`
   - **İngilizce PDF:** \`${enPath}\``;
}

function buildTaPrompt(
  ticker: string,
  category: string,
  todayDate: string,
  customNote: string,
  liveMarketSnapshot: string | null,
  taArchiveBlock = "",
  taMode: "trading" | "investing" = "trading"
): string {
  const isInvesting = taMode === "investing";
  const projectRootPosix = process.cwd().replace(/\\/g, "/");
  const trFileName = isInvesting
    ? `${ticker}_Teknik_Analiz_Spot_Raporu_${todayDate}.pdf`
    : `${ticker}_Teknik_Analiz_Trading_Raporu_${todayDate}.pdf`;
  const enFileName = isInvesting
    ? `${ticker}_Technical_Analysis_Spot_Report_${todayDate}.pdf`
    : `${ticker}_Technical_Analysis_Trading_Report_${todayDate}.pdf`;
  const trPath = path.join(
    process.cwd(),
    "Analysis",
    "TA",
    category,
    "Turkish",
    trFileName
  );
  const enPath = path.join(
    process.cwd(),
    "Analysis",
    "TA",
    category,
    "English",
    enFileName
  );
  const lowerTicker = ticker.toLowerCase();
  const livePriceBlock = liveMarketSnapshot
    ? `\n\n📌 **DOĞRULANMIŞ ANLIK CANLI BORSA FİYATI (ZORUNLU REFERANS FİYAT):**\n> **${liveMarketSnapshot}**`
    : "";

  const modeHeader = isInvesting
    ? `[WEB APP] 🏦 **1-CLICK TA SPOT YATIRIM RAPOR TALEBİ (\`TA_SPOT_REPORT\` — Investing / Spot Modu) — ${ticker} (${category}) | Tarih: ${todayDate}**

Kullanıcı web uygulamasındaki **TA Agent Reports** sekmesinden **"⚡ TA Analiz Üret → Investing (Spot)"** modunu seçerek **\`${ticker}\` (\`${category}\`)** varlığı için **spot yatırımcı bakış açısıyla** hazırlanmış çift dilli (TR + EN) **Saf Price Action Teknik Analiz (Spot) Raporu** talep etti.`
    : `[WEB APP] ⚡ **1-CLICK TA RAPOR TALEBİ (\`TA_TRADING_REPORT\` — Trading Modu) — ${ticker} (${category}) | Tarih: ${todayDate}**

Kullanıcı web uygulamasındaki **TA Agent Reports** sekmesinden **"⚡ TA Analiz Üret → Trading"** modunu seçerek **\`${ticker}\` (\`${category}\`)** varlığı için yeni bir çift dilli (TR + EN) **Teknik Analiz (Trading) Raporu** üretilmesini talep etti.`;

  const modeSpecificRules = isInvesting
    ? `4. **🏦 INVESTING (SPOT) MODU — KESİN KURALLAR VE YASAKLAR (\`reportMode: "investing"\`):**
   - \`renderTaReport(cfg)\` çağrısında **MUTLAKA \`reportMode: "investing"\`** parametresini ver ve Sayfa 3 için \`setups\` yerine **\`spotDemandZones: [...]\`** (kademeli spot alım / Makro Talep bölgeleri) ve **\`spotSupplyZones: [...]\`** (kademeli kâr realizasyonu / Makro Arz bölgeleri) dizilerini doldur:
     - Her bölge objesi: \`{ tierTr, tierEn, priceBand, anchorTr, anchorEn, actionTr, actionEn, pillColor: "green" | "red" | "amber" | "" }\`.
   - **KESİN YASAKLAR (SIFIR TOLERANS):** Raporun **hiçbir yerinde** (grafik, tablo, başlık, paragraf, özet) trade setup senaryosu (\`Setup A/B/C\`), \`1R\` / \`R-Multiple\` / \`R:R\`, \`Stop-Loss\`, \`Short\`, kaldıraç veya kısa vadeli trade stratejisi **KESİNLİKLE YER ALMAZ**. Grafik \`paths\` dizisi verilmez (temiz mumlar + makro Demand/Supply kutuları + makro seviyeler çizilir).
   - **YATIRIMCI ODAĞI (%100 SAF PRICE ACTION):** Yine bizim HTF Price Action tekniklerimiz (HTF Market Structure, Makro OB/IC, S/R Flip, Range Low/EQ/High, Logaritmik Fib OTE, 50W/200W SMA, Yıllık Açılış) kullanılarak bir spot yatırımcısının **hangi makro talep (Demand) bölgelerinden kademeli spot alım yapabileceği** ve **hangi makro arz (Supply) bölgelerinden kademeli satış / kâr realizasyonu yapabileceği** net fiyat bantları, teknik dayanakları ve yatırımcı aksiyon mantığıyla sunulur. (Bilanço/temel analiz verisi eklenmez; %100 saf teknik analiz korunur.)`
    : `4. **⚡ TRADING MODU (\`reportMode: "trading"\`):**
   - \`renderTaReport(cfg)\` çağrısında **\`reportMode: "trading"\`** parametresini ver; Sayfa 3'te mevcut 2–3 adet Long/Short işlem kurulumu (\`setups\` — \`Setup A/B/C\`, Stop-Loss, TP1/TP2/TP3, \`1R\` / \`R:R\` protokolü) eksiksiz yer alır.`;

  return `${modeHeader}${
    customNote ? `\n\n📌 **Kullanıcı Özel Odak / Notu:** "${customNote}"` : ""
  }${livePriceBlock}${taArchiveBlock}

---
### ⚡ SÜRE OPTİMİZASYONU VE HİBRİT SENTEZ PROTOKOLÜ (2 TURDA TAMAMLAMA)
1. **Tur 1 (Tek Komutta Tüm Price Action Verisi + Referans & Kullanıcı Grafiği Okuma):**
   - \`python\` kullanma ve eski HTML/PS1 dosyalarını \`read_file\` ile okuma!
   - \`.agents/skills/role-ta-bot/SKILL.md\` ve \`.agents/skills/role-ta-bot/references/tradersf_master_playbook.md\` dosyalarını okurken **AYNI TURDA PARALEL OLARAK** hazır veri motorunu çalıştır:
     \`\`\`bash
     node "${projectRootPosix}/.agents/skills/role-ta-bot/scripts/ta_data_helper.js" ${ticker} ${category} 1W
     \`\`\`
   - Bu komut 2 saniyede kullanıcının \`TechAnalysis\` arşivini (\`userHybridArchive\` — notlar ve \`attachmentPaths\` tam disk yolları), \`1W\` / \`1D\` mumlarını (Binance + Hyperliquid L1 + Yahoo tam geçmiş), \`SMA50/100/200\`, \`EMA50/200\`, \`RSI14\`, kurumsal açılışları (\`YO/MO/WO/PWH/PWL\`), Swing High/Low, gövde bazlı \`OB\` / \`IC\` / \`FVG\` bölgelerini ve Logaritmik Fibonacci (\`0.382\`, \`0.500 EQ\`, \`0.618–0.705 OTE\`) seviyelerini hazır verir ve mumları \`os.tmpdir()\` içine önbelleğe alır.
   - **ZORUNLU HİBRİT GÖRSEL REFERANS (Kullanıcı Analizi + Kendi Analizin):** Yukarıda veya \`ta_data_helper.js\` çıktısındaki \`userHybridArchive\` içinde yakın tarihli bir kullanıcı analizi ve \`attachmentPaths\` görseli varsa, **en güncel grafik görselini \`read_file\` ile açıp kullanıcının çizdiği kutu/çizgi seviyelerini ve beklenti yönünü görsel olarak referans al**. Kullanıcının işaretlediği kilit seviyeler ile kendi güncel Price Action analizini harmanlayarak **ortaya karışık (hibrit sentez)** bir kurumsal analiz oluştur.
2. **Motor Dosyasını Okuma ve Sıfırdan HTML/PS1 Yazma Yasağı (\`0 Saniye Kayıp\`):**
   - Ham HTML/CSS veya PowerShell grafik scripti **YAZMA** ve \`.agents/skills/role-ta-bot/scripts/render_ta_report.js\` dosyasını **\`read_file\` ile okuma!**
   - Doğrudan \`.agents/skills/role-ta-bot/SKILL.md\` §6.2 içindeki hazır \`renderTaReport(cfg)\` şemasını kullan:
     \`\`\`js
     const { renderTaReport } = require("${projectRootPosix}/.agents/skills/role-ta-bot/scripts/render_ta_report");
     \`\`\`
3. **Tur 2 (\`write_file\` + \`run_command\` Aynı Turda — Ekstra Tur Açılmaz):**
   - Kendi scratch klasörüne \`run_${lowerTicker}_ta.js\` dosyasını \`write_file\` ile yaz **VE HEMEN AYNI TURDA** \`run_command\` ile \`node "<scratch>/run_${lowerTicker}_ta.js"\` komutunu çalıştır.
   - Motor otomatik olarak %100 Türkçe ve %100 İngilizce etiketli kurumsal mum grafiklerini (\`base64\`) **0'dan** çizer, 3 sayfalık TR + EN PDF'leri \`os.tmpdir()\` üzerinden hedef klasöre ~6 saniyede basar ve konsola \`SELF_AUDIT_OK\` çıktısı verir.
   - Konsolda \`SELF_AUDIT_OK\` gördüğünde PDF'leri tekrar \`read_file\` ile açma veya \`send_message\` gönderme; kısa bir özet yazıp turunu derhal bitir.

---
### 📐 TEKNİK ANALİZ, HİBRİT SENTEZ VE SADE GÖRÜNÜM KURALLARI
1. **Varsayılan Zaman Dilimi:** Kullanıcı özel notunda farklı bir zaman dilimi belirtmediyse analiz **Haftalık (\`1W\` / Weekly)** ana zaman dilimi (HTF) merkezli kurgulanır.
2. **Hibrit Sentez & 0'dan Sade Grafik Çizimi:**
   - Yakın tarihli kullanıcı analizindeki kilit seviyeleri (Range sınırları, OB/IC kutuları, S/R Flip bölgeleri, ana yatay seviyeler) analizin omurgasına dahil et ve güncel mum yapısıyla sentezle.
   - Grafikler her zaman \`render_ta_report.js\` ile **0'dan** oluşturulur. **Grafik sade ve ferah gözükmelidir:** \`chartConfig\` içinde **en fazla 2–3 ana kutu (\`zones\`)** ve **en fazla 2–3 yatay seviye (\`levels\`)** tanımla; zaten kutu çizilen bir fiyat bandının içine ayrıca yatay çizgi çekme, kutular üst üste binmesin ve etiketler kısa/temiz olsun.
3. **%100 Saf Teknik Analiz, Sıfır Logo & %100 Kişisel Veri Gizliliği:** Rapor içine kesinlikle bilanço, F/K, piyasa değeri, tokenomics, haber veya logo ekleme. Kullanıcının portföy büyüklüğü veya kişisel maliyeti **KESİNLİKLE YER ALAMAZ**.
${modeSpecificRules}
5. **Hedef PDF Çıktı Yolları:**
   - **Türkçe PDF:** \`${trPath}\`
   - **İngilizce PDF:** \`${enPath}\``;
}

function buildFaScoreOnlyPrompt(
  ticker: string,
  category: string,
  todayDate: string,
  customNote: string,
  liveMarketSnapshot: string | null,
  faBaselineBlock: string
): string {
  const livePriceBlock = liveMarketSnapshot
    ? `\n\n📌 **DOĞRULANMIŞ ANLIK CANLI BORSA FİYATI (ZORUNLU REFERANS FİYAT):**\n> **${liveMarketSnapshot}**\n> ⚠️ **KESİN KURAL:** Değerleme (\`Market Cap / FDV / P/E / EV-EBITDA\`) ve Güven Skoru hesaplamalarını **KESİNLİKLE YUKARIDAKİ CANLI BORSA FİYATI ÜZERİNDEN** yap! \`search_web\` özetlerinde geçen eski fiyatları veya bölünme/bedelsiz öncesi eski fiyatları **ASLA KULLANMA**!`
    : `\n\n⚠️ **CANLI FİYAT KURALI:** Değerleme ve Güven Skoru hesabını eski makalelerden değil, bugünün (${todayDate}) canlı borsa fiyatından doğrula!`;

  return `[WEB APP] 🛡️ **1-CLICK CANLI GÜVEN SKORU HESAPLAMA TALEBİ (\`SCORE_ONLY\`) — ${ticker} (${category}) | Tarih: ${todayDate}**

Kullanıcı web uygulamasındaki **FA Agent Reports** sekmesinden **"🛡️ Güven Skoru Hesapla"** butonuna basarak **\`${ticker}\` (\`${category}\`)** varlığı için **PDF RAPOR ÜRETMEDEN**, tam kapsamlı canlı temel araştırma yapılmasını ve **0–100 Temel Yatırım Güven Skorunun** hesaplanıp doğrudan PostgreSQL \`FaSafetyScoreHistory\` veritabanına kaydedilmesini talep etti.${
    customNote ? `\n\n📌 **Kullanıcı Özel Odak / Notu:** "${customNote}"` : ""
  }${livePriceBlock}${faBaselineBlock}

---
### 📚 ZORUNLU KURAL KİTABI VE REFERANS DOSYALARI
İşleme başlamadan önce şu 3 kural dosyasını oku ve **\`SCORE_ONLY\` (4 Adımlı Canlı Araştırma & Skorlama Protokolü)** kurallarını %100 uygula:
1. \`.agents/skills/role-fa-bot/SKILL.md\` (Bölüm 3: \`SCORE_ONLY\` İş Akışı)
2. \`.agents/skills/role-fa-bot/references/arastirma-kontrol-listesi.md\` (Kategoriye özel 3-boyutlu araştırma kontrol listesi)
3. \`.agents/skills/role-fa-bot/references/guven-skoru-metodolojisi.md\` (5 ağırlıklı kriter, kırmızı çizgi tavanları ve lig çapaları)

> ⚠️ **KRİTİK İLKE:** \`SCORE_ONLY\` modunda araştırma derinliği tam PDF rapor üretimi (\`FA_REPORT\`) ile **%100 aynıdır**; tur sınırı veya yüzeysel geçiştirme **YOKTUR**. Tek fark HTML/PDF render edilmemesidir.

---
### 🛡️ 4 ADIMLI CANLI ARAŞTIRMA VE SKORLAMA PROTOKOLÜ

#### Adım 1 — Canlı Fiyat & Mevcut Skor Geçmişi Kontrolü
- Yukarıdaki doğrulanmış canlı borsa fiyatını baz al.
- Yukarıdaki mevcut skor bilgisini kontrol et (gerekirse \`GET http://localhost:3000/api/fa-scores?ticker=${ticker}\` ile teyit et).

#### Adım 2 — 3-Boyutlu Canlı Web Araştırması (\`search_web\`)
${buildFaResearchBlock(ticker, category, todayDate)}

#### Adım 3 — 5 Ağırlıklı Kriter Puanlaması & Çapa Kalibrasyonu
- \`.agents/skills/role-fa-bot/references/guven-skoru-metodolojisi.md\` dosyasına göre **\`${category}\`** kategorisinin 5 ağırlıklı kriterini tek tek puanla:
  - Kriter 1 (30p) + Kriter 2 (25p) + Kriter 3 (20p) + Kriter 4 (15p) + Kriter 5 (10p) = **Toplam Skor (0–100)**.
- Kırmızı çizgi tavan kurallarını ve aynı kategorideki lig çapalarını (Peer Calibration) uygula.
- Önceki bir skor varsa, eski skor ile yeni skor arasındaki farkın (veya aynı kalmasının) nedenini güncel verilerle açıkla.

#### Adım 4 — Veritabanına Kayıt & Önbellek Yenileme (Sıfır PDF Üretimi)
- **HİÇBİR PDF, HTML VEYA PNG DOSYASI ÜRETME.**
- Hesapladığın \`<SKOR>\` tam sayısını \`POST http://localhost:3000/api/fa-scores\` uç noktasına kaydet ve ardından önbelleği yenile (hem Windows hem macOS uyumlu \`node -e\` komutu):
  \`\`\`bash
  node -e 'const body={ticker:"${ticker}",category:"${category}",reportDate:"${todayDate}",score:<SKOR>,riskLevel:"<Düşük|Orta|Yüksek|Spekülatif>",summary:"<5 kriter puan kırılımı ve ana gerekçe>",sourceReport:"FA Bot Live Score Assessment (${todayDate})"};fetch("http://localhost:3000/api/fa-scores",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(body)}).then(r=>r.json()).then(d=>{console.log(d);return fetch("http://localhost:3000/api/analysis-pdfs?refresh=1");}).catch(console.error);'
  \`\`\`
- Bu talep \`[WEB APP]\` kaynaklı olduğu için **hiçbir ajana \`send_message\` gönderme**. Sohbet ekranına 5 kriterin puan kırılımını, önceki skora göre değişim gerekçesini ve **"📰 Son Gelişmeler"** listesini (en az 3 tarihli güncel haber) yazıp turunu tamamla.`;
}

const MAX_PARALLEL_WAVE_SIZE = 5;

function parseNormalizedTickers(body: Record<string, unknown>): string[] {
  const rawList: string[] = [];
  if (Array.isArray(body.tickers)) {
    for (const entry of body.tickers) {
      rawList.push(String(entry || ""));
    }
  } else if (typeof body.tickers === "string") {
    rawList.push(...body.tickers.split(/[,;\s]+/));
  }
  if (rawList.length === 0 && typeof body.ticker === "string") {
    rawList.push(...body.ticker.split(/[,;\s]+/));
  }

  const unique: string[] = [];
  const seen = new Set<string>();
  for (const item of rawList) {
    const cleaned = item
      .toUpperCase()
      .trim()
      .replace(/[^A-Z0-9._-]/g, "");
    if (cleaned && !seen.has(cleaned)) {
      seen.add(cleaned);
      unique.push(cleaned);
      if (unique.length >= MAX_PARALLEL_WAVE_SIZE) break;
    }
  }
  return unique;
}

function buildExpectedPathsForTicker(
  ticker: string,
  reportType: "FA" | "TA",
  category: string,
  todayDate: string,
  scoreOnly: boolean,
  taMode: "trading" | "investing"
): { tr: string; en: string } {
  if (scoreOnly) {
    return {
      tr: `PostgreSQL FaSafetyScoreHistory (${ticker} • ${category})`,
      en: `0–100 Safety Score Leaderboard (${todayDate})`,
    };
  }
  if (reportType === "FA") {
    return {
      tr: `FA/${category}/Turkish/${ticker}_Temel_Analiz_Raporu_${todayDate}.pdf`,
      en: `FA/${category}/English/${ticker}_Fundamental_Analysis_Report_${todayDate}.pdf`,
    };
  }
  if (taMode === "investing") {
    return {
      tr: `TA/${category}/Turkish/${ticker}_Teknik_Analiz_Spot_Raporu_${todayDate}.pdf`,
      en: `TA/${category}/English/${ticker}_Technical_Analysis_Spot_Report_${todayDate}.pdf`,
    };
  }
  return {
    tr: `TA/${category}/Turkish/${ticker}_Teknik_Analiz_Trading_Raporu_${todayDate}.pdf`,
    en: `TA/${category}/English/${ticker}_Technical_Analysis_Trading_Report_${todayDate}.pdf`,
  };
}

interface BatchTickerContext {
  ticker: string;
  liveMarketSnapshot: string | null;
  faBaselineBlock: string;
  taArchiveBlock: string;
  expectedPaths: { tr: string; en: string };
}

function buildTaBatchPrompt(
  entries: BatchTickerContext[],
  category: string,
  todayDate: string,
  customNote: string,
  taMode: "trading" | "investing"
): string {
  const isInvesting = taMode === "investing";
  const projectRootPosix = process.cwd().replace(/\\/g, "/");
  const tickerList = entries.map((e) => e.ticker).join(", ");
  const modeLabel = isInvesting ? "Investing (Spot)" : "Trading";

  const perTickerSpecs = entries
    .map((entry, idx) => {
      const trPath = path.join(process.cwd(), "Analysis", entry.expectedPaths.tr);
      const enPath = path.join(process.cwd(), "Analysis", entry.expectedPaths.en);
      return `#### Varlık #${idx + 1}: \`${entry.ticker}\` (\`${category}\` — ${modeLabel})
- **Role:** \`"TA Analyst (${entry.ticker})"\`
- **İzole Ortam Değişkeni:** \`TA_WORKER_ID=${entry.ticker}\` (komutu çalıştırırken mutlaka \`TA_WORKER_ID=${entry.ticker}\` ayarla!)
- **Renderer Zorunlu Ayarı:** \`renderTaReport({ ..., reportMode: "${taMode}", autoReset: false })\`
- **Canlı Fiyat:** ${entry.liveMarketSnapshot || "Canlı borsa API'sinden doğrula (`ta_data_helper.js`)."}
- **Hedef TR PDF:** \`${trPath}\`
- **Hedef EN PDF:** \`${enPath}\`${entry.taArchiveBlock ? `\n${entry.taArchiveBlock}` : ""}`;
    })
    .join("\n\n");

  const modeRules = isInvesting
    ? `- **Investing (Spot) Modu (\`reportMode: "investing"\`):** Her subagent \`spotDemandZones\` ve \`spotSupplyZones\` doldurur. Trade setup (\`Setup A/B/C\`), \`1R\` / \`R-Multiple\` / \`R:R\`, \`Stop-Loss\`, \`Short\`, kaldıraç ve \`chartConfig.paths\` **KESİNLİKLE YASAKTIR**.`
    : `- **Trading Modu (\`reportMode: "trading"\`):** Her subagent mevcut 2–3 Long/Short kurulumunu (\`setups\` — \`Setup A/B/C\`, Stop-Loss, TP1–3, \`1R\`) eksiksiz üretir.`;

  return `[WEB APP] ⚡ **PARALEL SUBAGENT TA BATCH RAPOR TALEBİ (\`TA_BATCH_REPORT\` — ${modeLabel}) — ${entries.length} Varlık (${tickerList}) | Kategori: ${category} | Tarih: ${todayDate}**

Kullanıcı web uygulamasından **${entries.length} varlık (${tickerList})** için paralel çift dilli (TR + EN) **Teknik Analiz (${modeLabel})** raporları talep etti.${
    customNote ? `\n\n📌 **Kullanıcı Özel Odak / Notu:** "${customNote}"` : ""
  }

---
### 🚀 ZORUNLU PARALEL SUBAGENT İCRA PROTOKOLÜ (MAKS. 5 EŞZAMANLI — SIFIR KALİTE KAYBI)
1. **Tur 1'de TEK SEFERDE PARALEL \`invoke_subagent\` Çağır:**
   - Varlıkları sırayla tek tek **YAPMA**! Aynı tur içinde aşağıdaki **${entries.length} varlığın HER BİRİ için paralel olarak** \`invoke_subagent\` çağır:
     - \`TypeName: "self"\`
     - \`Model: "inherit"\` *(Gemini 4 Neon Medium ile %100 aynı model ve tam kalite)*
     - \`Role: "TA Analyst (<TICKER>)"\`
2. **Her Subagent'ın Prompt'unda Olması Gereken Zorunlu Kurallar:**
   - Tur 1'de \`.agents/skills/role-ta-bot/SKILL.md\` + \`.agents/skills/role-ta-bot/references/tradersf_master_playbook.md\` okurken paralel olarak \`node "${projectRootPosix}/.agents/skills/role-ta-bot/scripts/ta_data_helper.js" <TICKER> ${category} 1W\` çalıştırır; varsa en güncel kullanıcı grafik görselini \`read_file\` ile okuyup hibrit sentez yapar.
   - Tur 2'de \`write_file\` ile \`run_<ticker>_ta.js\` yazar (\`renderTaReport({ ..., reportMode: "${taMode}", autoReset: false })\`) ve aynı turda izole **\`TA_WORKER_ID=<TICKER>\`** ile çalıştırır (Windows PowerShell: \`$env:TA_WORKER_ID="<TICKER>"; node "<scratch>/run_<ticker>_ta.js"\`, macOS/Linux: \`TA_WORKER_ID=<TICKER> node "<scratch>/run_<ticker>_ta.js"\`).
   - ${modeRules}
   - **KESİN KURAL:** Subagent'lar **ASLA \`scripts/reset-agent.js\` çalıştırmaz** ve başka ajana \`send_message\` göndermez; \`SELF_AUDIT_OK\` görünce kısa özetle ana ajana döner.
3. **Ana \`ta-bot\` Final Adımı:**
   - Tüm ${entries.length} subagent tamamlanana kadar bekle; hepsi bitince özet bir tablo yaz ve turunu bitir. (**\`reset-agent.js\` ÇALIŞTIRMA** — tüm dalgalar bitince Next.js sunucusu otomatik tek seferde 0-token sıfırlama yapacaktır.)

---
### 📋 PARALEL VARLIK LİSTESİ (${entries.length} Adet)
${perTickerSpecs}`;
}

function buildFaBatchPrompt(
  entries: BatchTickerContext[],
  category: string,
  todayDate: string,
  customNote: string
): string {
  const projectRootPosix = process.cwd().replace(/\\/g, "/");
  const isCrypto = category === "Crypto";
  const templateEngine = isCrypto ? "render_crypto_fa.js" : "render_stock_fa.js";
  const renderFnName = isCrypto ? "renderCryptoFA" : "renderStockFA";
  const tickerList = entries.map((e) => e.ticker).join(", ");

  const perTickerSpecs = entries
    .map((entry, idx) => {
      const trPath = path.join(process.cwd(), "Analysis", entry.expectedPaths.tr);
      const enPath = path.join(process.cwd(), "Analysis", entry.expectedPaths.en);
      return `#### Varlık #${idx + 1}: \`${entry.ticker}\` (\`${category}\`)
- **Role:** \`"FA Analyst (${entry.ticker})"\`
- **İzole Ortam Değişkeni:** \`FA_WORKER_ID=${entry.ticker}\` (komutu çalıştırırken mutlaka \`FA_WORKER_ID=${entry.ticker}\` ayarla!)
- **Renderer Zorunlu Ayarı:** \`${renderFnName}({ ..., autoReset: false })\` (\`${projectRootPosix}/.agents/skills/role-fa-bot/scripts/${templateEngine.replace(".js", "")}\`)
- **Canlı Fiyat:** ${entry.liveMarketSnapshot || "Bugünün canlı borsa fiyatını doğrula."}
- **Hedef TR PDF:** \`${trPath}\`
- **Hedef EN PDF:** \`${enPath}\`${entry.faBaselineBlock ? `\n${entry.faBaselineBlock}` : ""}`;
    })
    .join("\n\n");

  return `[WEB APP] ⚡ **PARALEL SUBAGENT FA BATCH RAPOR TALEBİ (\`FA_BATCH_REPORT\`) — ${entries.length} Varlık (${tickerList}) | Kategori: ${category} | Tarih: ${todayDate}**

Kullanıcı web uygulamasından **${entries.length} varlık (${tickerList})** için paralel çift dilli (TR + EN) **Temel Analiz (FA)** raporları talep etti.${
    customNote ? `\n\n📌 **Kullanıcı Özel Odak / Notu:** "${customNote}"` : ""
  }

---
### 🚀 ZORUNLU PARALEL SUBAGENT İCRA PROTOKOLÜ (MAKS. 5 EŞZAMANLI — SIFIR KALİTE KAYBI)
1. **Tur 1'de TEK SEFERDE PARALEL \`invoke_subagent\` Çağır:**
   - Varlıkları sırayla tek tek **YAPMA**! Aynı tur içinde aşağıdaki **${entries.length} varlığın HER BİRİ için paralel olarak** \`invoke_subagent\` çağır:
     - \`TypeName: "self"\`
     - \`Model: "inherit"\` *(Gemini 4 Neon Medium ile %100 aynı model ve tam kalite)*
     - \`Role: "FA Analyst (<TICKER>)"\`
2. **Her Subagent'ın Prompt'unda Olması Gereken Zorunlu Kurallar:**
   - Tur 1'de \`.agents/skills/role-fa-bot/references/arastirma-kontrol-listesi.md\` ve \`guven-skoru-metodolojisi.md\` okurken **AYNI TURDA PARALEL en az 6 adet \`search_web\`** (3-boyutlu araştırma: Finansallar/Arz + Ürün/Teknoloji + Güncel Haberler/Ortaklıklar) yapar.
   - Tur 2'de \`write_file\` ile \`run_<ticker>.js\` yazar (\`${renderFnName}({ ..., autoReset: false })\`, motor dosyasını okumadan!) ve aynı turda izole **\`FA_WORKER_ID=<TICKER>\`** ile çalıştırır (Windows PowerShell: \`$env:FA_WORKER_ID="<TICKER>"; node "<scratch>/run_<ticker>.js"\`, macOS/Linux: \`FA_WORKER_ID=<TICKER> node "<scratch>/run_<ticker>.js"\`).
   - %100 kişisel veri gizliliği (portföy adedi/maliyeti yasak) ve %100 dil saflığı (TR/EN).
   - **KESİN KURAL:** Subagent'lar **ASLA \`scripts/reset-agent.js\` çalıştırmaz** ve başka ajana \`send_message\` göndermez; \`SELF_AUDIT_OK\` görünce 5 kriter puan kırılımı + en az 3 tarihli güncel haber özetiyle ana ajana döner.
3. **Ana \`fa-bot\` Final Adımı:**
   - Tüm ${entries.length} subagent tamamlanana kadar bekle; hepsi bitince karşılaştırmalı özet tablo (\`Ticker | Kategori | Canlı Fiyat | Skor | Not\`) yaz ve turunu bitir. (**\`reset-agent.js\` ÇALIŞTIRMA** — tüm dalgalar bitince Next.js sunucusu otomatik tek seferde 0-token sıfırlama yapacaktır.)

${buildFaResearchBlock("<TICKER>", category, todayDate)}

---
### 📋 PARALEL VARLIK LİSTESİ (${entries.length} Adet)
${perTickerSpecs}`;
}

function buildFaScoreOnlyBatchPrompt(
  entries: BatchTickerContext[],
  category: string,
  todayDate: string,
  customNote: string
): string {
  const tickerList = entries.map((e) => e.ticker).join(", ");

  const perTickerSpecs = entries
    .map((entry, idx) => {
      return `#### Varlık #${idx + 1}: \`${entry.ticker}\` (\`${category}\` — SCORE_ONLY)
- **Role:** \`"FA Scorer (${entry.ticker})"\`
- **Canlı Fiyat:** ${entry.liveMarketSnapshot || "Bugünün canlı borsa fiyatını doğrula."}
- **DB Kayıt Endpoint'i:** \`POST http://localhost:3000/api/fa-scores\` (\`ticker: "${entry.ticker}"\`, \`category: "${category}"\`, \`reportDate: "${todayDate}"\`, \`score: <SKOR>\`)${entry.faBaselineBlock ? `\n${entry.faBaselineBlock}` : ""}`;
    })
    .join("\n\n");

  return `[WEB APP] 🛡️ **PARALEL SUBAGENT CANLI GÜVEN SKORU TALEBİ (\`SCORE_ONLY_BATCH\`) — ${entries.length} Varlık (${tickerList}) | Kategori: ${category} | Tarih: ${todayDate}**

Kullanıcı web uygulamasından **${entries.length} varlık (${tickerList})** için **PDF ÜRETMEDEN** paralel canlı 3-boyutlu temel araştırma ve 0–100 Güven Skoru hesaplaması talep etti.${
    customNote ? `\n\n📌 **Kullanıcı Özel Odak / Notu:** "${customNote}"` : ""
  }

---
### 🚀 ZORUNLU PARALEL SUBAGENT İCRA PROTOKOLÜ (MAKS. 5 EŞZAMANLI — SIFIR PDF)
1. **Tur 1'de TEK SEFERDE PARALEL \`invoke_subagent\` Çağır:**
   - Aynı tur içinde aşağıdaki **${entries.length} varlığın HER BİRİ için paralel olarak** \`invoke_subagent\` çağır:
     - \`TypeName: "self"\`
     - \`Model: "inherit"\` *(Gemini 4 Neon Medium ile %100 aynı model)*
     - \`Role: "FA Scorer (<TICKER>)"\`
2. **Her Subagent'ın Kuralları:**
   - \`.agents/skills/role-fa-bot/SKILL.md\`, \`references/arastirma-kontrol-listesi.md\` ve \`references/guven-skoru-metodolojisi.md\` kurallarına göre **en az 6 paralel \`search_web\`** (3-boyutlu araştırma) yapar, 5 kriteri puanlayıp lig çapalarıyla kalibre eder.
   - **HİÇBİR PDF, HTML VEYA PNG ÜRETMEZ.** Hesapladığı skoru \`POST http://localhost:3000/api/fa-scores\` uç noktasına kaydeder ve \`GET http://localhost:3000/api/analysis-pdfs?refresh=1\` ile önbelleği yeniler.
   - **KESİN KURAL:** Subagent'lar **ASLA \`scripts/reset-agent.js\` çalıştırmaz**; 5 kriter kırılımı + 3 tarihli haber özetiyle ana ajana döner.
3. **Ana \`fa-bot\` Final Adımı:**
   - Tüm ${entries.length} subagent bitince özet tablo yazıp turu bitir (**\`reset-agent.js\` ÇALIŞTIRMA** — Next.js sunucusu otomatik tek seferde sıfırlama yapacaktır).

${buildFaResearchBlock("<TICKER>", category, todayDate)}

---
### 📋 PARALEL VARLIK LİSTESİ (${entries.length} Adet)
${perTickerSpecs}`;
}

async function fetchTaArchiveBlockForTicker(rawTicker: string): Promise<string> {
  try {
    const cleanTicker = rawTicker.replace(/\.IS$/i, "");
    const projectRootPosix = process.cwd().replace(/\\/g, "/");
    const taRecords = await prisma.techAnalysis.findMany({
      where: {
        OR: [
          { ticker: { equals: cleanTicker, mode: "insensitive" } },
          { ticker: { startsWith: `${cleanTicker}/`, mode: "insensitive" } },
          { ticker: { startsWith: `${cleanTicker}-`, mode: "insensitive" } },
          { ticker: { equals: `${cleanTicker}USDT`, mode: "insensitive" } },
        ],
      },
      orderBy: { date: "desc" },
      take: 3,
    });
    if (taRecords.length === 0) return "";
    const formatted = taRecords
      .map((r, idx) => {
        const dStr =
          r.date instanceof Date
            ? r.date.toISOString().slice(0, 10)
            : String(r.date || "").slice(0, 10);
        const attPaths = (r.attachments || [])
          .filter((a) => a && !a.startsWith("data:"))
          .map((a) =>
            a.startsWith("/")
              ? `${projectRootPosix}/public${a}`
              : `${projectRootPosix}/public/${a}`
          );
        const attLine =
          attPaths.length > 0
            ? `\n  - **Grafik Görseli (\`read_file\` ile aç):** \`${attPaths.join("`, `")}\``
            : "";
        return `- **#${idx + 1} [${dStr}] (${r.ticker} • ${r.status}):** ${r.note}${attLine}`;
      })
      .join("\n");
    return `\n\n📂 **KULLANICININ GÜNCEL TEKNİK ANALİZ ARŞİVİ (\`TechAnalysis\` — Hibrit Sentez İçin Zorunlu Referans):**\n${formatted}\n> 📌 **HİBRİT ANALİZ KURALI:** Yukarıdaki en güncel kullanıcı analizindeki kilit seviyeleri ve varsa grafik görselini (\`read_file\` ile açarak) referans al; kendi güncel Price Action analizinle harmanlayarak ortaya karışık (hibrit) bir analiz üret.`;
  } catch {
    return "";
  }
}

export async function POST(request: NextRequest) {
  try {
    const body = (await request.json().catch(() => ({}))) as Record<
      string,
      unknown
    >;
    const tickers = parseNormalizedTickers(body);

    if (tickers.length === 0) {
      return NextResponse.json(
        { error: "Lütfen geçerli bir Ticker / Varlık sembolü girin (Örn: NVDA, BTC, THYAO)." },
        { status: 400 }
      );
    }

    const rawTicker = tickers[0];
    const batchMode = tickers.length > 1;

    const reportType: "FA" | "TA" =
      String(body.reportType || "FA").toUpperCase() === "TA" ? "TA" : "FA";

    const validCategories = ["Stocks", "Crypto", "BIST", "Commodities"];

    const requestedCat = String(body.category || "").trim();
    const category = validCategories.includes(requestedCat)
      ? requestedCat
      : reportType === "FA"
      ? "Stocks"
      : "Crypto";

    const customNote = String(body.customNote || "").trim();
    const scoreOnly = reportType === "FA" && Boolean(body.scoreOnly);
    const taMode: "trading" | "investing" =
      reportType === "TA" &&
      String(body.taMode || "").trim().toLowerCase() === "investing"
        ? "investing"
        : "trading";
    const dryRun = Boolean(body.dryRun);
    const todayDate = getLocalTodayDateString();
    const startedAt = Date.now();

    // Ensure target directories exist (when generating full PDF reports)
    if (!scoreOnly) {
      const analysisRoot = path.join(process.cwd(), "Analysis");
      for (const lang of ["Turkish", "English"]) {
        const dir = path.join(analysisRoot, reportType, category, lang);
        if (!fs.existsSync(dir)) {
          fs.mkdirSync(dir, { recursive: true });
        }
      }
    }

    const targetAgentId =
      reportType === "FA"
        ? getAgentConversationId("FA_BOT", "fa-bot", DEFAULT_FA_BOT_ID)
        : getAgentConversationId("TA_BOT", "ta-bot", DEFAULT_TA_BOT_ID);
    const targetAgentName =
      reportType === "FA"
        ? "FA Bot (Fundamental Analyst)"
        : "TA Bot (Technical Analyst)";

    const expectedPathsByTicker: Record<string, { tr: string; en: string }> = {};
    for (const t of tickers) {
      expectedPathsByTicker[t] = buildExpectedPathsForTicker(
        t,
        reportType,
        category,
        todayDate,
        scoreOnly,
        taMode
      );
    }
    const expectedPaths = expectedPathsByTicker[rawTicker];

    const lsConfig = await discoverAntigravityLS();
    if (!lsConfig && !dryRun) {
      return NextResponse.json(
        {
          error:
            "Antigravity Language Server bağlantısı bulunamadı. Lütfen Antigravity IDE'nin açık olduğundan emin olun.",
        },
        { status: 503 }
      );
    }

    // Load shared FA score baseline once if FA mode
    let faScoresMap: Awaited<ReturnType<typeof getLatestFaSafetyScoresMapFromDb>> | null =
      null;
    if (reportType === "FA") {
      try {
        faScoresMap = await getLatestFaSafetyScoresMapFromDb();
      } catch {
        faScoresMap = null;
      }
    }

    const batchContexts: BatchTickerContext[] = await Promise.all(
      tickers.map(async (t) => {
        const liveMarketSnapshot = await fetchLiveMarketSnapshot(t, category);
        let faBaselineBlock = "";
        if (reportType === "FA" && faScoresMap) {
          const existingLatest = faScoresMap.latestByTicker.get(t);
          const tickerHistory = faScoresMap.allHistory
            .filter((h) => h.ticker.toUpperCase() === t)
            .slice(0, 5);
          if (existingLatest) {
            const histStr = tickerHistory
              .map((h) => `${h.reportDate}: ${h.score}/100`)
              .join(" | ");
            faBaselineBlock = `\n\n📊 **MEVCUT VERİTABANI GÜVEN SKORU GEÇMİŞİ (\`FaSafetyScoreHistory\` — ${t}):**\n> **Son Kayıtlı Skor:** **${existingLatest.score} / 100** (Tarih: \`${existingLatest.reportDate}\`${
              existingLatest.previousScore !== null &&
              existingLatest.previousScore !== undefined
                ? `, Önceki: ${existingLatest.previousScore}/100 (${existingLatest.previousDate})`
                : ""
            })\n> **Son Tarihçe:** ${histStr}\n> 📌 Yeni skoru belirlerken bu geçmiş skoru baz al ve değişim nedenini güncel verilerle gerekçelendir.`;
          } else {
            faBaselineBlock = `\n\n📊 **MEVCUT VERİTABANI GÜVEN SKORU GEÇMİŞİ (\`FaSafetyScoreHistory\` — ${t}):**\n> Veritabanında \`${t}\` için henüz kayıtlı bir geçmiş Güven Skoru bulunmuyor (İlk kez puanlanacak).`;
          }
        }
        const taArchiveBlock =
          reportType === "TA" ? await fetchTaArchiveBlockForTicker(t) : "";
        return {
          ticker: t,
          liveMarketSnapshot,
          faBaselineBlock,
          taArchiveBlock,
          expectedPaths: expectedPathsByTicker[t],
        };
      })
    );

    const prompt = batchMode
      ? scoreOnly
        ? buildFaScoreOnlyBatchPrompt(
            batchContexts,
            category,
            todayDate,
            customNote
          )
        : reportType === "FA"
        ? buildFaBatchPrompt(batchContexts, category, todayDate, customNote)
        : buildTaBatchPrompt(
            batchContexts,
            category,
            todayDate,
            customNote,
            taMode
          )
      : scoreOnly
      ? buildFaScoreOnlyPrompt(
          rawTicker,
          category,
          todayDate,
          customNote,
          batchContexts[0].liveMarketSnapshot,
          batchContexts[0].faBaselineBlock
        )
      : reportType === "FA"
      ? buildFaPrompt(
          rawTicker,
          category,
          todayDate,
          customNote,
          batchContexts[0].liveMarketSnapshot,
          batchContexts[0].faBaselineBlock
        )
      : buildTaPrompt(
          rawTicker,
          category,
          todayDate,
          customNote,
          batchContexts[0].liveMarketSnapshot,
          batchContexts[0].taArchiveBlock,
          taMode
        );

    if (!dryRun && lsConfig) {
      const headers = {
        "Content-Type": "application/json; charset=utf-8",
        "x-codeium-csrf-token": lsConfig.csrfToken,
        "Connect-Protocol-Version": "1",
      };

      // Step 1: LoadTrajectory (Rehydrate agent executor)
      const loadRes = await fetch(
        `http://${lsConfig.address}/exa.language_server_pb.LanguageServerService/LoadTrajectory`,
        {
          method: "POST",
          headers,
          body: JSON.stringify({ cascadeId: targetAgentId }),
        }
      );

      if (!loadRes.ok) {
        const errText = await loadRes.text().catch(() => "");
        return NextResponse.json(
          {
            error: `Ajan uyandırılırken hata oluştu (LoadTrajectory ${loadRes.status}): ${errText}`,
          },
          { status: 502 }
        );
      }

      // Step 2: SendUserCascadeMessage (Trigger agent execution with full prompt using Gemini 4 Neon Medium)
      const sendPayload = {
        cascadeId: targetAgentId,
        items: [{ text: prompt }],
        cascadeConfig: {
          plannerConfig: {
            conversational: {},
            planModel: "MODEL_PLACEHOLDER_M533",
            requestedModel: { model: "MODEL_PLACEHOLDER_M533" },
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
        return NextResponse.json(
          {
            error: `Ajana analiz emri gönderilirken hata oluştu (SendUserCascadeMessage ${sendRes.status}): ${errText}`,
          },
          { status: 502 }
        );
      }
    }

    return NextResponse.json({
      success: true,
      dryRun,
      batchMode,
      scoreOnly,
      jobId: `${reportType}${scoreOnly ? "_SCORE" : ""}${batchMode ? "_BATCH" : ""}__${tickers.join("_")}__${startedAt}`,
      ticker: rawTicker,
      tickers,
      reportType,
      ...(reportType === "TA" ? { taMode } : {}),
      category,
      targetAgentId,
      targetAgentName,
      startedAt,
      expectedPaths,
      expectedPathsByTicker,
      ...(dryRun ? { prompt } : {}),
    });
  } catch (error) {
    console.error("Error in POST /api/analysis-pdfs/generate:", error);
    return NextResponse.json(
      { error: "Rapor üretim isteği başlatılırken sunucu hatası oluştu." },
      { status: 500 }
    );
  }
}

function findGeneratedPdfInDir(
  dirPath: string,
  relPrefix: string,
  ticker: string,
  startedAt: number,
  taMode: "trading" | "investing" | null = null
): { ready: boolean; relPath: string | null; fullPath: string | null; mtimeMs: number } {
  if (!fs.existsSync(dirPath)) {
    return { ready: false, relPath: null, fullPath: null, mtimeMs: 0 };
  }

  const prefixUpper = `${ticker.toUpperCase()}_`;
  const entries = fs.readdirSync(dirPath, { withFileTypes: true });
  let bestModeMatch: {
    relPath: string;
    fullPath: string;
    mtimeMs: number;
  } | null = null;
  let bestFallbackMatch: {
    relPath: string;
    fullPath: string;
    mtimeMs: number;
  } | null = null;

  for (const entry of entries) {
    if (!entry.isFile() || !entry.name.toLowerCase().endsWith(".pdf")) continue;
    const upperName = entry.name.toUpperCase();
    if (!upperName.startsWith(prefixUpper)) continue;

    // Prevent same-day collision between Trading and Spot TA reports
    if (taMode === "investing" && upperName.includes("_TRADING_")) continue;
    if (taMode === "trading" && upperName.includes("_SPOT_")) continue;

    const fullPath = path.join(dirPath, entry.name);
    const stat = fs.statSync(fullPath);

    // Must be modified after job started (with 10s grace window) and non-empty (> 5KB)
    if (stat.mtimeMs >= startedAt - 10000 && stat.size > 5000) {
      const relPath = `${relPrefix}/${entry.name}`;
      const isExactModeTag =
        (taMode === "investing" && upperName.includes("_SPOT_")) ||
        (taMode === "trading" && upperName.includes("_TRADING_"));

      if (isExactModeTag) {
        if (!bestModeMatch || stat.mtimeMs > bestModeMatch.mtimeMs) {
          bestModeMatch = { relPath, fullPath, mtimeMs: stat.mtimeMs };
        }
      } else if (!bestFallbackMatch || stat.mtimeMs > bestFallbackMatch.mtimeMs) {
        bestFallbackMatch = { relPath, fullPath, mtimeMs: stat.mtimeMs };
      }
    }
  }

  const bestMatch = bestModeMatch || bestFallbackMatch;
  if (!bestMatch) {
    return { ready: false, relPath: null, fullPath: null, mtimeMs: 0 };
  }

  return {
    ready: true,
    relPath: bestMatch.relPath,
    fullPath: bestMatch.fullPath,
    mtimeMs: bestMatch.mtimeMs,
  };
}

const completedResetJobs = new Set<string>();

/**
 * Zero-Token Reset: After a TA or FA job completes, schedules a 6-second delayed
 * reset inside the long-lived Next.js server process (immune to Windows Job Object
 * termination), guarded by the shared 25s server-side debounce.
 */
async function resetAnalysisAgentAfterCompletion(
  reportType: "FA" | "TA",
  jobDedupeKey: string
): Promise<void> {
  if (completedResetJobs.has(jobDedupeKey)) return;
  completedResetJobs.add(jobDedupeKey);

  const roleKey = reportType === "TA" ? "ta-bot" : "fa-bot";
  const delaySeconds = 6;

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 2500);
    const res = await fetch("http://localhost:3000/api/admin/reset-agents", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ role: roleKey, delaySeconds }),
      signal: controller.signal,
    });
    clearTimeout(timer);
    if (res.ok) return;
  } catch {
    // Fallback to direct in-process Next.js setTimeout + execFile below
  }

  try {
    const resetScriptPath = path.join(
      process.cwd(),
      "scripts",
      "reset-agent.js"
    );
    if (!fs.existsSync(resetScriptPath)) return;

    setTimeout(() => {
      execFile(
        process.execPath,
        [resetScriptPath, roleKey],
        {
          cwd: process.cwd(),
          windowsHide: true,
          timeout: 60000,
        },
        () => {}
      );
    }, delaySeconds * 1000);
  } catch (err) {
    console.warn(
      "Non-fatal error scheduling analysis agent reset after completion:",
      err
    );
  }
}

export async function GET(request: NextRequest) {
  try {
    const sp = request.nextUrl.searchParams;
    const rawTickersParam = String(sp.get("tickers") || "").trim();
    const batchTickers = rawTickersParam
      ? Array.from(
          new Set(
            rawTickersParam
              .split(/[,;\s]+/)
              .map((s) =>
                s
                  .toUpperCase()
                  .trim()
                  .replace(/[^A-Z0-9._-]/g, "")
              )
              .filter(Boolean)
          )
        )
      : [];
    const ticker = String(sp.get("ticker") || "")
      .toUpperCase()
      .trim()
      .replace(/[^A-Z0-9._-]/g, "");
    const reportType: "FA" | "TA" =
      String(sp.get("reportType") || "FA").toUpperCase() === "TA"
        ? "TA"
        : "FA";
    const category = String(sp.get("category") || "Stocks").trim();
    const startedAt = Number(sp.get("startedAt") || 0);
    const scoreOnly =
      sp.get("scoreOnly") === "1" || sp.get("scoreOnly") === "true";
    const skipAutoReset =
      sp.get("skipAutoReset") === "1" || sp.get("skipAutoReset") === "true";
    const taModeRaw = String(sp.get("taMode") || "").trim().toLowerCase();
    const taMode: "trading" | "investing" | null =
      reportType === "TA" &&
      (taModeRaw === "investing" || taModeRaw === "trading")
        ? taModeRaw
        : null;

    // Parallel Batch Polling Mode (?tickers=NVDA,MSFT,AAPL)
    if (batchTickers.length > 0) {
      const analysisRoot = path.join(process.cwd(), "Analysis");
      const trDir = path.join(analysisRoot, reportType, category, "Turkish");
      const enDir = path.join(analysisRoot, reportType, category, "English");
      const minUpdated = new Date(Math.max(0, startedAt - 5000));

      const faScoreCache = reportType === "FA" && !scoreOnly ? loadFaScoreCache() : {};
      let cacheDirty = false;
      const dbUpserts: Array<{
        ticker: string;
        category: string;
        reportDate: string;
        score: number;
      }> = [];

      const items = await Promise.all(
        batchTickers.map(async (t) => {
          if (scoreOnly && reportType === "FA") {
            const rows = await prisma.$queryRaw<
              Array<{ score: number; reportDate: string; updatedAt: Date }>
            >`
              SELECT "score", "reportDate", "updatedAt"
              FROM "FaSafetyScoreHistory"
              WHERE UPPER("ticker") = ${t}
                AND "updatedAt" >= ${minUpdated}
              ORDER BY "updatedAt" DESC
              LIMIT 1
            `;
            const found = Array.isArray(rows) && rows.length > 0 ? rows[0] : null;
            const completed = Boolean(found && typeof found.score === "number");
            return {
              ticker: t,
              status: (completed ? "completed" : "running") as "running" | "completed",
              trReady: completed,
              enReady: completed,
              trFile: null as string | null,
              enFile: null as string | null,
              safetyScore: completed && found ? Number(found.score) : null,
            };
          }

          const trCheck = findGeneratedPdfInDir(
            trDir,
            `${reportType}/${category}/Turkish`,
            t,
            startedAt,
            taMode
          );
          const enCheck = findGeneratedPdfInDir(
            enDir,
            `${reportType}/${category}/English`,
            t,
            startedAt,
            taMode
          );
          const trReady = trCheck.ready;
          const enReady = enCheck.ready;
          const completed = trReady && enReady;

          let safetyScore: number | null = null;
          if (reportType === "FA" && (trReady || enReady)) {
            let trScore: number | null = null;
            let enScore: number | null = null;
            if (trCheck.fullPath && trCheck.relPath) {
              trScore = extractSafetyScoreFromPdf(trCheck.fullPath);
              if (typeof trScore === "number") {
                faScoreCache[trCheck.relPath] = {
                  mtimeMs: Math.round(trCheck.mtimeMs),
                  score: trScore,
                };
                cacheDirty = true;
              }
            }
            if (enCheck.fullPath && enCheck.relPath) {
              enScore = extractSafetyScoreFromPdf(enCheck.fullPath);
              if (typeof enScore === "number") {
                faScoreCache[enCheck.relPath] = {
                  mtimeMs: Math.round(enCheck.mtimeMs),
                  score: enScore,
                };
                cacheDirty = true;
              }
            }
            safetyScore = trScore ?? enScore ?? null;
            if (safetyScore !== null) {
              if (trCheck.relPath && trScore === null) {
                faScoreCache[trCheck.relPath] = {
                  mtimeMs: Math.round(trCheck.mtimeMs),
                  score: safetyScore,
                };
                cacheDirty = true;
              }
              if (enCheck.relPath && enScore === null) {
                faScoreCache[enCheck.relPath] = {
                  mtimeMs: Math.round(enCheck.mtimeMs),
                  score: safetyScore,
                };
                cacheDirty = true;
              }
              if (completed) {
                const refName = trCheck.relPath || enCheck.relPath || "";
                const dateMatch = refName.match(/_(\d{4}-\d{2}-\d{2})\.pdf$/i);
                const reportDate = dateMatch
                  ? dateMatch[1]
                  : getLocalTodayDateString();
                dbUpserts.push({
                  ticker: t,
                  category,
                  reportDate,
                  score: safetyScore,
                });
              }
            }
          }

          return {
            ticker: t,
            status: (completed ? "completed" : "running") as "running" | "completed",
            trReady,
            enReady,
            trFile: trCheck.relPath,
            enFile: enCheck.relPath,
            safetyScore,
          };
        })
      );

      if (cacheDirty) {
        saveFaScoreCache(faScoreCache);
      }
      if (dbUpserts.length > 0) {
        await upsertFaSafetyScoresToDb(dbUpserts).catch((err) =>
          console.warn("Failed to upsert batch FA scores to DB:", err)
        );
      }

      const completedCount = items.filter((i) => i.status === "completed").length;
      const totalCount = items.length;
      const allCompleted = totalCount > 0 && completedCount === totalCount;

      if (allCompleted && !skipAutoReset) {
        void resetAnalysisAgentAfterCompletion(
          reportType,
          `${reportType}_BATCH__${batchTickers.join("_")}__${startedAt}`
        );
      }

      return NextResponse.json({
        batchMode: true,
        reportType,
        category,
        scoreOnly,
        status: allCompleted ? "completed" : "running",
        completedCount,
        totalCount,
        items,
      });
    }

    if (!ticker) {
      return NextResponse.json(
        { error: "Missing ticker parameter" },
        { status: 400 }
      );
    }

    if (scoreOnly && reportType === "FA") {
      const minUpdated = new Date(Math.max(0, startedAt - 5000));
      const rows = await prisma.$queryRaw<
        Array<{ score: number; reportDate: string; updatedAt: Date }>
      >`
        SELECT "score", "reportDate", "updatedAt"
        FROM "FaSafetyScoreHistory"
        WHERE UPPER("ticker") = ${ticker}
          AND "updatedAt" >= ${minUpdated}
        ORDER BY "updatedAt" DESC
        LIMIT 1
      `;

      const found = Array.isArray(rows) && rows.length > 0 ? rows[0] : null;
      const completed = Boolean(found && typeof found.score === "number");

      if (completed && !skipAutoReset) {
        void resetAnalysisAgentAfterCompletion(
          "FA",
          `FA_SCORE__${ticker}__${startedAt}`
        );
      }

      return NextResponse.json({
        ticker,
        reportType,
        category,
        scoreOnly: true,
        status: completed ? "completed" : "running",
        trReady: completed,
        enReady: completed,
        trFile: null,
        enFile: null,
        safetyScore: completed && found ? Number(found.score) : null,
      });
    }

    const analysisRoot = path.join(process.cwd(), "Analysis");
    const trDir = path.join(analysisRoot, reportType, category, "Turkish");
    const enDir = path.join(analysisRoot, reportType, category, "English");

    const trCheck = findGeneratedPdfInDir(
      trDir,
      `${reportType}/${category}/Turkish`,
      ticker,
      startedAt,
      taMode
    );
    const enCheck = findGeneratedPdfInDir(
      enDir,
      `${reportType}/${category}/English`,
      ticker,
      startedAt,
      taMode
    );

    const trReady = trCheck.ready;
    const enReady = enCheck.ready;
    const completed = trReady && enReady;

    let safetyScore: number | null = null;

    if (reportType === "FA" && (trReady || enReady)) {
      const faScoreCache = loadFaScoreCache();
      let cacheDirty = false;

      let trScore: number | null = null;
      let enScore: number | null = null;

      if (trCheck.fullPath && trCheck.relPath) {
        trScore = extractSafetyScoreFromPdf(trCheck.fullPath);
        if (typeof trScore === "number") {
          faScoreCache[trCheck.relPath] = {
            mtimeMs: Math.round(trCheck.mtimeMs),
            score: trScore,
          };
          cacheDirty = true;
        }
      }

      if (enCheck.fullPath && enCheck.relPath) {
        enScore = extractSafetyScoreFromPdf(enCheck.fullPath);
        if (typeof enScore === "number") {
          faScoreCache[enCheck.relPath] = {
            mtimeMs: Math.round(enCheck.mtimeMs),
            score: enScore,
          };
          cacheDirty = true;
        }
      }

      safetyScore = trScore ?? enScore ?? null;

      // Sync sibling score if one language extracted cleanly
      if (safetyScore !== null) {
        if (trCheck.relPath && trScore === null) {
          faScoreCache[trCheck.relPath] = {
            mtimeMs: Math.round(trCheck.mtimeMs),
            score: safetyScore,
          };
          cacheDirty = true;
        }
        if (enCheck.relPath && enScore === null) {
          faScoreCache[enCheck.relPath] = {
            mtimeMs: Math.round(enCheck.mtimeMs),
            score: safetyScore,
          };
          cacheDirty = true;
        }
      }

      if (cacheDirty) {
        saveFaScoreCache(faScoreCache);
      }

      if (completed && typeof safetyScore === "number") {
        const refName = trCheck.relPath || enCheck.relPath || "";
        const dateMatch = refName.match(/_(\d{4}-\d{2}-\d{2})\.pdf$/i);
        const reportDate = dateMatch
          ? dateMatch[1]
          : getLocalTodayDateString();

        await upsertFaSafetyScoresToDb([
          {
            ticker,
            category,
            reportDate,
            score: safetyScore,
          },
        ]).catch((err) =>
          console.warn("Failed to upsert newly generated FA score to DB:", err)
        );
      }
    }

    if (completed && !skipAutoReset) {
      void resetAnalysisAgentAfterCompletion(
        reportType,
        `${reportType}__${ticker}__${startedAt}`
      );
    }

    return NextResponse.json({
      ticker,
      reportType,
      category,
      status: completed ? "completed" : "running",
      trReady,
      enReady,
      trFile: trCheck.relPath,
      enFile: enCheck.relPath,
      safetyScore,
    });
  } catch (error) {
    console.error("Error in GET /api/analysis-pdfs/generate:", error);
    return NextResponse.json(
      { error: "Üretim durumu kontrol edilirken hata oluştu." },
      { status: 500 }
    );
  }
}
