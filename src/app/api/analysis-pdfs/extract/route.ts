import { NextRequest, NextResponse } from "next/server";
import fs from "fs";
import path from "path";
import zlib from "zlib";

// Precomputed CRC32 table for PNG chunk encoding
const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[n] = c >>> 0;
  }
  return table;
})();

function crc32(buf: Buffer): number {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function makePngChunk(type: string, data: Buffer): Buffer {
  const lenBuf = Buffer.alloc(4);
  lenBuf.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, "ascii");
  const crcInput = Buffer.concat([typeBuf, data]);
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(crcInput), 0);
  return Buffer.concat([lenBuf, typeBuf, data, crcBuf]);
}

function encodeRgbToPng(rgbBuf: Buffer, width: number, height: number): Buffer {
  const rowBytes = width * 3;
  const rawScanlines = Buffer.alloc((rowBytes + 1) * height);

  for (let y = 0; y < height; y++) {
    const dstOffset = y * (rowBytes + 1);
    rawScanlines[dstOffset] = 0; // Filter type 0 (None)
    const srcOffset = y * rowBytes;
    rgbBuf.copy(rawScanlines, dstOffset + 1, srcOffset, srcOffset + rowBytes);
  }

  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth 8
  ihdr[9] = 2; // color type 2 (Truecolor RGB)
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const compressed = zlib.deflateSync(rawScanlines, { level: 6 });

  return Buffer.concat([
    signature,
    makePngChunk("IHDR", ihdr),
    makePngChunk("IDAT", compressed),
    makePngChunk("IEND", Buffer.alloc(0)),
  ]);
}

function extractChartImagesFromPdf(pdfBuf: Buffer, baseSlug: string): string[] {
  const str = pdfBuf.toString("latin1");
  const uploadDir = path.join(process.cwd(), "public", "uploads", "discord");
  if (!fs.existsSync(uploadDir)) {
    fs.mkdirSync(uploadDir, { recursive: true });
  }

  const savedUrls: string[] = [];
  const re = /<<([^>]*?\/Subtype\s*\/Image[^>]*?)>>\s*stream\r?\n/g;
  let match: RegExpExecArray | null;
  let imgIndex = 0;

  while ((match = re.exec(str)) !== null) {
    const dict = match[1];
    if (dict.includes("/SMask")) continue;

    const width = Number(dict.match(/\/Width\s+(\d+)/)?.[1] || 0);
    const height = Number(dict.match(/\/Height\s+(\d+)/)?.[1] || 0);
    if (width < 450 || height < 250) continue;

    const streamStart = match.index + match[0].length;
    const streamEnd = str.indexOf("endstream", streamStart);
    if (streamEnd <= streamStart) continue;

    let rawStream = pdfBuf.subarray(streamStart, streamEnd);
    // Trim trailing CR/LF before endstream if present
    if (
      rawStream.length >= 2 &&
      rawStream[rawStream.length - 2] === 13 &&
      rawStream[rawStream.length - 1] === 10
    ) {
      rawStream = rawStream.subarray(0, rawStream.length - 2);
    } else if (
      rawStream.length >= 1 &&
      (rawStream[rawStream.length - 1] === 10 ||
        rawStream[rawStream.length - 1] === 13)
    ) {
      rawStream = rawStream.subarray(0, rawStream.length - 1);
    }

    try {
      if (dict.includes("/DCTDecode")) {
        imgIndex++;
        const fileName = `pdf_${baseSlug}_chart_${imgIndex}.jpg`;
        const filePath = path.join(uploadDir, fileName);
        if (!fs.existsSync(filePath)) {
          fs.writeFileSync(filePath, rawStream);
        }
        savedUrls.push(`/uploads/discord/${fileName}`);
      } else if (dict.includes("/FlateDecode")) {
        const inflated = zlib.inflateSync(rawStream);
        if (inflated.length === width * height * 3) {
          imgIndex++;
          const fileName = `pdf_${baseSlug}_chart_${imgIndex}.png`;
          const filePath = path.join(uploadDir, fileName);
          if (!fs.existsSync(filePath)) {
            const pngBuf = encodeRgbToPng(inflated, width, height);
            fs.writeFileSync(filePath, pngBuf);
          }
          savedUrls.push(`/uploads/discord/${fileName}`);
        }
      }
    } catch {
      // Skip malformed image stream
    }
  }

  return savedUrls;
}

function extractPagesTextFromPdf(pdfBuf: Buffer): string[] {
  const str = pdfBuf.toString("latin1");
  const objs = new Map<number, { body: string; dec: string | null }>();
  const objRe = /(\d+)\s+0\s+obj\b/g;
  let m: RegExpExecArray | null;

  while ((m = objRe.exec(str)) !== null) {
    const id = Number(m[1]);
    const start = m.index + m[0].length;
    const endObj = str.indexOf("endobj", start);
    if (endObj === -1) continue;
    const body = str.slice(start, endObj);
    const sIdx = body.indexOf("stream");
    let dec: string | null = null;
    if (sIdx !== -1) {
      const absS = start + sIdx + 6;
      const nl =
        str[absS] === "\r"
          ? absS + 2
          : str[absS] === "\n"
          ? absS + 1
          : -1;
      const absE = str.indexOf("endstream", nl);
      if (nl !== -1 && absE !== -1) {
        try {
          dec = zlib.inflateSync(pdfBuf.subarray(nl, absE)).toString("latin1");
        } catch {
          dec = null;
        }
      }
    }
    objs.set(id, { body, dec });
  }

  // Parse ToUnicode CMaps
  const cmaps = new Map<number, Map<number, string>>();
  for (const [id, o] of objs.entries()) {
    if (o.dec && o.dec.includes("begincmap")) {
      const map = new Map<number, string>();
      for (const b of o.dec.matchAll(/beginbfchar([\s\S]*?)endbfchar/g)) {
        for (const pair of b[1].matchAll(
          /<([0-9A-Fa-f]+)>\s*<([0-9A-Fa-f]+)>/g
        )) {
          const k = parseInt(pair[1], 16);
          const hex = pair[2];
          let chars = "";
          for (let i = 0; i < hex.length; i += 4) {
            chars += String.fromCodePoint(parseInt(hex.slice(i, i + 4), 16));
          }
          map.set(k, chars);
        }
      }
      for (const b of o.dec.matchAll(/beginbfrange([\s\S]*?)endbfrange/g)) {
        for (const r of b[1].matchAll(
          /<([0-9A-Fa-f]+)>\s*<([0-9A-Fa-f]+)>\s*<([0-9A-Fa-f]+)>/g
        )) {
          const s = parseInt(r[1], 16);
          const e = parseInt(r[2], 16);
          const dst = parseInt(r[3], 16);
          for (let k = s; k <= e; k++) {
            map.set(k, String.fromCodePoint(dst + (k - s)));
          }
        }
      }
      cmaps.set(id, map);
    }
  }

  const fontCMap = new Map<number, Map<number, string>>();
  for (const [id, o] of objs.entries()) {
    const tu = o.body.match(/\/ToUnicode\s+(\d+)\s+0\s+R/);
    if (tu && cmaps.has(Number(tu[1]))) {
      fontCMap.set(id, cmaps.get(Number(tu[1]))!);
    }
  }

  const fontNameMap = new Map<string, Map<number, string>>();
  for (const [, o] of objs.entries()) {
    for (const fm of o.body.matchAll(/\/(F\d+)\s+(\d+)\s+0\s+R/g)) {
      const fId = Number(fm[2]);
      if (fontCMap.has(fId)) {
        fontNameMap.set(fm[1], fontCMap.get(fId)!);
      }
    }
  }

  const pages: string[] = [];
  for (const [, o] of objs.entries()) {
    if (o.dec && o.dec.includes("BT") && o.dec.includes("ET")) {
      let curFont: Map<number, string> | null = null;
      const lines: string[] = [];
      let curLine = "";

      const tokens = o.dec.matchAll(
        /\b(BT|ET)\b|\/(F\d+)\s+[\d.]+\s+Tf|([\d.-]+)\s+([\d.-]+)\s+Td|\[([\s\S]*?)\]\s*TJ|<([0-9A-Fa-f]+)>\s*Tj/g
      );

      for (const t of tokens) {
        if (t[1] === "ET") {
          if (curLine && !curLine.endsWith(" ")) curLine += " ";
        } else if (t[2]) {
          curFont = fontNameMap.get(t[2]) || curFont;
        } else if (t[3] && t[4]) {
          const dy = parseFloat(t[4]);
          if (Math.abs(dy) > 1) {
            if (curLine && !curLine.endsWith(" ")) curLine += " ";
          }
        } else if (t[5] !== undefined || t[6] !== undefined) {
          const raw = t[5] !== undefined ? t[5] : `<${t[6]}>`;
          for (const hm of raw.matchAll(
            /<([0-9A-Fa-f]+)>|(-?\d+(?:\.\d+)?)/g
          )) {
            if (hm[1]) {
              const hex = hm[1];
              for (let i = 0; i < hex.length; i += 4) {
                const code = parseInt(hex.slice(i, i + 4), 16);
                curLine +=
                  (curFont && curFont.get(code)) ?? String.fromCharCode(code);
              }
            } else if (hm[2] && parseFloat(hm[2]) < -120) {
              if (!curLine.endsWith(" ")) curLine += " ";
            }
          }
        }
      }
      if (curLine.trim()) lines.push(curLine.trim());
      pages.push(lines.join("\n"));
    }
  }

  return pages;
}

function formatScenarioText(pages: string[]): string {
  if (pages.length === 0) return "";

  const lastPage = pages[pages.length - 1];
  const fullText = pages.join("\n\n");

  // Candidate markers where the Game Plan / Setup Scenarios section starts
  const sectionMarkers = [
    /\d+\.\s*UYGULANABİLİR\s+LTF/i,
    /\d+\.\s*YATIRIMCI\s+VE\s+TRADER/i,
    /UYGULANABİLİR\s+LTF.*İŞLEM\s+KURULUMLARI/i,
    /YATIRIMCI\s+VE\s+TRADER['’]?LAR\s+İÇİN\s+OYUN\s+PLANI/i,
    /\d+\.\s*ACTIONABLE\s+GAME\s+PLAN/i,
    /\d+\.\s*ACTIONABLE\s+LTF/i,
    /ACTIONABLE\s+GAME\s+PLAN/i,
    /EXECUTION\s+PLAYBOOK/i,
    /Setup\s+A\s*:/i,
    /Senaryo\s+1/i,
    /Scenario\s+1/i,
  ];

  let extracted = "";
  for (const marker of sectionMarkers) {
    const mLast = lastPage.match(marker);
    if (mLast && mLast.index !== undefined) {
      extracted = lastPage.slice(mLast.index);
      break;
    }
  }

  if (!extracted) {
    for (const marker of sectionMarkers) {
      const mFull = fullText.match(marker);
      if (mFull && mFull.index !== undefined) {
        extracted = fullText.slice(mFull.index);
        break;
      }
    }
  }

  if (!extracted) {
    extracted = lastPage;
  }

  // Remove running footer at the very end (e.g., "Sayfa 2 / 2", "Page 3 / 3", "TraderSF Kurumsal...")
  extracted = extracted
    .replace(
      /(?:TraderSF\s+Kurumsal|Price\s+Action\s+&\s+Equity\s+Research|Bölüm\s+II:|Sayfa\s+\d+\s*\/\s*\d+|Page\s+\d+\s*\/\s*\d+)[\s\S]*$/i,
      ""
    )
    .trim();

  // Format key headings onto clean lines for readability in Trading Journal
  const formatted = extracted
    .replace(/\s+/g, " ")
    .replace(
      /(Setup\s+[A-Z]\s*:|Senaryo\s+\d+(?:\s*&\s*\d+)?\s*(?:\([^)]*\))?\s*:|Scenario\s+\d+(?:\s*&\s*\d+)?\s*(?:\([^)]*\))?\s*:)/g,
      "\n\n📌 $1"
    )
    .replace(
      /(Tetikleyici\s*\(Trigger\)\s*:|Trigger\s*:|Geçersizlik\s*\(SL\)\s*:|Invalidation\s*\(SL\)\s*:|Hedefler\s*:|Targets\s*:|"Sniper"\s+Swing\s+Long[^:]*:|Senaryo\s+\d+\s*—[^:]*:|Scenario\s+\d+\s*—[^:]*:)/g,
      "\n  • $1"
    )
    .replace(
      /(Yönetici\s+Özeti\s*:|Executive\s+Summary\s*:|Kurumsal\s+Risk\s+ve\s+Uygulama\s+Protokolü[^:]*:)/g,
      "\n\n💡 $1"
    )
    .trim();

  return formatted;
}

function formatFaSummaryText(pages: string[]): string {
  if (pages.length === 0) return "";

  const cleanedPages = pages
    .map((p) =>
      p
        .replace(
          /(?:TraderSF\s+Kurumsal|Fundamental\s+&\s+Valuation\s+Research|Sayfa\s+\d+\s*\/\s*\d+|Page\s+\d+\s*\/\s*\d+)/gi,
          ""
        )
        .replace(/\s+/g, " ")
        .trim()
    )
    .filter(Boolean);

  const fullText = cleanedPages.join("\n\n");
  if (!fullText) return "";

  const formatted = fullText
    .replace(
      /(\b\d+\.\s*(?:ŞİRKET|PROJE|FAALİYET|REKABET|MOAT|FİNANSAL|DEĞERLEME|TOKENOMICS|ON-CHAIN|GELECEK|YOL\s+HARİTASI|KATALİZÖR|STRATEJİK|PARTNER|KURUMSAL\s+YATIRIMCI|YATIRIM\s+GÜVENLİĞİ|RİSK\s+ANALİZİ|GENEL\s+DEĞERLENDİRME|COMPANY|PROJECT|VALUATION|FINANCIALS|CATALYSTS|PARTNERSHIPS|INVESTMENT\s+SAFETY)[^:.\n]*[:.]?)/gi,
      "\n\n📊 $1\n"
    )
    .replace(
      /(Yönetici\s+Özeti\s*:|Executive\s+Summary\s*:|Temel\s+Yatırım\s+Tezi\s*:|Core\s+Investment\s+Thesis\s*:|Sonuç\s+ve\s+Stratejik\s+Özet\s*:)/gi,
      "\n\n💡 $1 "
    )
    .replace(
      /(Temel\s+Yatırım\s+Güven\s+Skoru[^:]*:|Investment\s+Safety\s+Score[^:]*:|Güven\s+Derecesi[^:]*:)/gi,
      "\n\n🛡️ $1 "
    )
    .replace(
      /(Büyüme\s+Katalizörleri\s*:|Stratejik\s+Partnerlikler[^:]*:|Kurumsal\s+Yatırımcılar[^:]*:|Growth\s+Catalysts\s*:|Strategic\s+Partnerships[^:]*:)/gi,
      "\n\n🚀 $1 "
    )
    .replace(/\n{3,}/g, "\n\n")
    .trim();

  return formatted || formatScenarioText(pages);
}

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const relPath = searchParams.get("path");

    if (!relPath) {
      return NextResponse.json(
        { error: "Missing path parameter" },
        { status: 400 }
      );
    }

    const analysisRoot = path.resolve(process.cwd(), "Analysis");
    const targetPath = path.resolve(analysisRoot, relPath);

    if (!targetPath.startsWith(analysisRoot + path.sep)) {
      return NextResponse.json({ error: "Access denied" }, { status: 403 });
    }

    if (!fs.existsSync(targetPath) || !fs.statSync(targetPath).isFile()) {
      return NextResponse.json({ error: "PDF not found" }, { status: 404 });
    }

    const pdfBuf = fs.readFileSync(targetPath);
    const fileName = path.basename(targetPath, ".pdf");
    const safeSlug = fileName.replace(/[^a-zA-Z0-9_-]/g, "_").toLowerCase();

    const normalized = relPath.replace(/\\/g, "/");
    const parts = normalized.split("/");

    let reportType: "TA" | "FA" = "TA";
    let folderCategory = "Crypto";

    if (parts[0] === "TA" || parts[0] === "FA") {
      reportType = parts[0];
      folderCategory = parts[1] || "Crypto";
    } else {
      folderCategory = parts.length >= 2 ? parts[0] : "Crypto";
      if (/(?:_FA_|Fundamental|Temel_Analiz)/i.test(fileName)) {
        reportType = "FA";
      } else {
        reportType = "TA";
      }
    }

    const images = extractChartImagesFromPdf(pdfBuf, safeSlug);
    const pages = extractPagesTextFromPdf(pdfBuf);
    const scenarioText =
      reportType === "FA"
        ? formatFaSummaryText(pages)
        : formatScenarioText(pages);

    const ticker = (fileName.split("_")[0] || "ASSET").toUpperCase();

    let suggestedCategory = "ALTCOINS";
    if (folderCategory === "Crypto") {
      suggestedCategory =
        ticker === "BTC" || ticker === "ETH" ? "BTC/ETH" : "ALTCOINS";
    } else if (folderCategory === "Stocks") {
      suggestedCategory = "STOCKS";
    } else if (folderCategory === "BIST") {
      suggestedCategory = "BIST";
    } else if (folderCategory === "Commodities") {
      suggestedCategory = "COMMODITIES";
    }

    return NextResponse.json({
      ticker,
      reportType,
      suggestedCategory,
      images,
      scenarioText,
    });
  } catch (error) {
    console.error("Error extracting PDF data:", error);
    return NextResponse.json(
      { error: "Failed to extract PDF content" },
      { status: 500 }
    );
  }
}
