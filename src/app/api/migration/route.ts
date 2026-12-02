import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import fs from "fs/promises";
import path from "path";
import crypto from "crypto";

export type TechnicalCategory =
  | "BTC/ETH"
  | "ALTCOINS"
  | "STOCKS"
  | "BIST"
  | "COMMODITIES";

const VALID_CATEGORIES: TechnicalCategory[] = [
  "BTC/ETH",
  "ALTCOINS",
  "STOCKS",
  "BIST",
  "COMMODITIES",
];

export interface DiscordAttachmentInput {
  id?: string;
  url?: string;
  proxy_url?: string;
  fileName?: string;
  filename?: string;
  name?: string;
  contentType?: string;
  content_type?: string;
}

export interface DiscordMessageInput {
  id?: string | number;
  ID?: string | number;
  type?: string | number;
  timestamp?: string;
  Timestamp?: string;
  content?: string;
  Contents?: string;
  attachments?: Array<DiscordAttachmentInput | string> | string;
  Attachments?: Array<DiscordAttachmentInput | string> | string;
}

export interface MigrationFilePayload {
  fileName: string;
  category?: string;
  channelName?: string;
  messages: DiscordMessageInput[];
}

/**
 * Maps a filename or Discord channel name (e.g. "altcoin.json", "btc-eth.json", "bist-analiz.json")
 * to one of the 5 Technical Analysis tab categories.
 */
function inferCategory(
  fileName: string,
  channelName?: string,
  explicitCategory?: string
): TechnicalCategory {
  if (
    explicitCategory &&
    VALID_CATEGORIES.includes(explicitCategory as TechnicalCategory)
  ) {
    return explicitCategory as TechnicalCategory;
  }

  const combined = `${fileName} ${channelName ?? ""}`
    .toLowerCase()
    .replace(/ı/g, "i")
    .replace(/ğ/g, "g")
    .replace(/ü/g, "u")
    .replace(/ş/g, "s")
    .replace(/ö/g, "o")
    .replace(/ç/g, "c");

  if (
    combined.includes("btc") ||
    combined.includes("eth") ||
    combined.includes("bitcoin") ||
    combined.includes("ethereum") ||
    combined.includes("major")
  ) {
    return "BTC/ETH";
  }

  if (
    combined.includes("bist") ||
    combined.includes("borsa") ||
    combined.includes("xu100") ||
    combined.includes("viop") ||
    combined.includes("tr-hisse") ||
    combined.includes("turk")
  ) {
    return "BIST";
  }

  if (
    combined.includes("stock") ||
    combined.includes("nasdaq") ||
    combined.includes("sp500") ||
    combined.includes("spx") ||
    combined.includes("nyse") ||
    combined.includes("abd") ||
    combined.includes("us-market") ||
    combined.includes("equit") ||
    combined.includes("hisse")
  ) {
    return "STOCKS";
  }

  if (
    combined.includes("commodit") ||
    combined.includes("emtia") ||
    combined.includes("gold") ||
    combined.includes("silver") ||
    combined.includes("xau") ||
    combined.includes("xag") ||
    combined.includes("oil") ||
    combined.includes("brent") ||
    combined.includes("altin") ||
    combined.includes("gumus") ||
    combined.includes("maden") ||
    combined.includes("forex") ||
    combined.includes("fx")
  ) {
    return "COMMODITIES";
  }

  return "ALTCOINS";
}

/**
 * Splits a Discord message content by the first " - " occurrence.
 * Left side -> ticker (uppercase)
 * Right side -> note
 * If no " - " exists -> ticker = "UNKNOWN", note = entire content
 */
function parseDiscordContent(rawContent: string | undefined | null): {
  ticker: string;
  note: string;
} {
  const content = typeof rawContent === "string" ? rawContent.trim() : "";
  const delimiter = " - ";
  const splitIndex = content.indexOf(delimiter);

  if (splitIndex !== -1) {
    const rawTicker = content.slice(0, splitIndex).trim();
    const rawNote = content.slice(splitIndex + delimiter.length).trim();

    return {
      ticker: rawTicker.length > 0 ? rawTicker.toUpperCase() : "UNKNOWN",
      note: rawNote,
    };
  }

  return {
    ticker: "UNKNOWN",
    note: content,
  };
}

/**
 * Determines file extension from original filename, URL pathname, or Content-Type header.
 */
function resolveFileExtension(
  originalName: string,
  urlStr: string,
  contentType: string | null
): string {
  const allowedExts = [
    ".png",
    ".jpg",
    ".jpeg",
    ".webp",
    ".gif",
    ".svg",
    ".bmp",
    ".pdf",
    ".docx",
    ".doc",
    ".txt",
  ];

  if (originalName) {
    const ext = path.extname(originalName).toLowerCase();
    if (allowedExts.includes(ext)) return ext;
  }

  try {
    const parsedUrl = new URL(urlStr);
    const ext = path.extname(parsedUrl.pathname).toLowerCase();
    if (allowedExts.includes(ext)) return ext;
  } catch {
    // ignore URL parse error
  }

  if (contentType) {
    const lowerType = contentType.toLowerCase();
    if (lowerType.includes("image/png")) return ".png";
    if (lowerType.includes("image/jpeg") || lowerType.includes("image/jpg"))
      return ".jpg";
    if (lowerType.includes("image/webp")) return ".webp";
    if (lowerType.includes("image/gif")) return ".gif";
    if (lowerType.includes("application/pdf")) return ".pdf";
  }

  return ".png";
}

/**
 * Downloads an attachment from Discord CDN (or external URL) and saves it locally
 * under `public/uploads/discord/<unique_filename>`.
 * Returns the public relative path (e.g. `/uploads/discord/img_123.png`).
 */
async function downloadAttachmentToLocal(
  att: DiscordAttachmentInput | string,
  uploadDir: string
): Promise<string | null> {
  const rawUrl =
    typeof att === "string"
      ? att.trim()
      : (att?.url || att?.proxy_url || "").trim();

  if (!rawUrl) return null;

  // If already a local path inside /uploads/discord/, keep it as-is
  if (rawUrl.startsWith("/uploads/discord/")) {
    return rawUrl;
  }

  const originalName =
    typeof att === "object" && att !== null
      ? att.fileName || att.filename || att.name || ""
      : "";

  // Handle data: URLs if present in custom exports by writing them as files too
  if (rawUrl.startsWith("data:")) {
    const match = rawUrl.match(/^data:([^;]+);base64,(.+)$/);
    if (!match) return null;
    const mimeType = match[1];
    const base64Data = match[2];
    const ext = resolveFileExtension(originalName, "", mimeType);
    const uniqueFileName = `discord_${Date.now()}_${crypto
      .randomUUID()
      .slice(0, 8)}${ext}`;
    const destPath = path.join(uploadDir, uniqueFileName);
    await fs.writeFile(destPath, Buffer.from(base64Data, "base64"));
    return `/uploads/discord/${uniqueFileName}`;
  }

  const response = await fetch(rawUrl, {
    headers: {
      "User-Agent":
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.0.0 Safari/537.36",
    },
  });

  if (!response.ok) {
    throw new Error(`HTTP ${response.status} when downloading ${rawUrl}`);
  }

  const contentType = response.headers.get("content-type");
  const ext = resolveFileExtension(originalName, rawUrl, contentType);

  // Sanitize base name if available
  const rawBase = originalName
    ? path
        .basename(originalName, path.extname(originalName))
        .replace(/[^a-zA-Z0-9_-]/g, "_")
        .slice(0, 32)
    : "chart";

  const uniqueFileName = `${Date.now()}_${crypto
    .randomUUID()
    .slice(0, 8)}_${rawBase || "chart"}${ext}`;

  const filePath = path.join(uploadDir, uniqueFileName);
  const arrayBuffer = await response.arrayBuffer();
  const buffer = Buffer.from(arrayBuffer);

  await fs.writeFile(filePath, buffer);

  return `/uploads/discord/${uniqueFileName}`;
}

/**
 * Extracts a normalized list of MigrationFilePayload from either:
 * - JSON body `{ files: [...] }`
 * - JSON body `{ fileName, category, messages: [...] }`
 * - Multipart FormData containing `.json` files
 */
async function extractPayloadsFromRequest(
  request: NextRequest
): Promise<MigrationFilePayload[]> {
  const contentType = request.headers.get("content-type") || "";

  if (contentType.includes("multipart/form-data")) {
    const formData = await request.formData();
    const uploadedFiles = formData.getAll("files");
    const payloads: MigrationFilePayload[] = [];

    for (const item of uploadedFiles) {
      if (item instanceof File) {
        const text = await item.text();
        const parsed = JSON.parse(text);
        const messages: DiscordMessageInput[] = Array.isArray(parsed)
          ? parsed
          : Array.isArray(parsed?.messages)
          ? parsed.messages
          : [];
        const channelName =
          typeof parsed?.channel?.name === "string"
            ? parsed.channel.name
            : undefined;

        payloads.push({
          fileName: item.name,
          channelName,
          messages,
        });
      }
    }
    return payloads;
  }

  const body = await request.json();

  if (Array.isArray(body?.files)) {
    return body.files.map((f: Record<string, unknown>) => ({
      fileName: String(f.fileName || "discord.json"),
      category: typeof f.category === "string" ? f.category : undefined,
      channelName:
        typeof f.channelName === "string" ? f.channelName : undefined,
      messages: Array.isArray(f.messages) ? f.messages : [],
    }));
  }

  if (Array.isArray(body?.messages)) {
    return [
      {
        fileName: String(body.fileName || "discord.json"),
        category: typeof body.category === "string" ? body.category : undefined,
        channelName:
          typeof body.channelName === "string"
            ? body.channelName
            : typeof body?.channel?.name === "string"
            ? body.channel.name
            : undefined,
        messages: body.messages,
      },
    ];
  }

  if (Array.isArray(body)) {
    return [
      {
        fileName: "discord.json",
        messages: body,
      },
    ];
  }

  return [];
}

export async function POST(request: NextRequest) {
  try {
    const uploadDir = path.join(process.cwd(), "public", "uploads", "discord");
    await fs.mkdir(uploadDir, { recursive: true });

    const filePayloads = await extractPayloadsFromRequest(request);

    if (filePayloads.length === 0) {
      return NextResponse.json(
        { error: "İşlenecek geçerli bir Discord JSON verisi bulunamadı." },
        { status: 400 }
      );
    }

    let importedCount = 0;
    let skippedEmptyCount = 0;
    let downloadedImagesCount = 0;
    let failedImagesCount = 0;
    const importedItems: Array<{
      id: string;
      ticker: string;
      category: string;
      date: string;
      attachmentsCount: number;
    }> = [];
    const warnings: string[] = [];

    for (const filePayload of filePayloads) {
      const targetCategory = inferCategory(
        filePayload.fileName,
        filePayload.channelName,
        filePayload.category
      );

      const recordsToCreate: Array<{
        category: string;
        ticker: string;
        date: Date;
        status: string;
        note: string;
        attachments: string[];
      }> = [];

      for (const msg of filePayload.messages) {
        const rawContentValue = msg?.content ?? msg?.Contents ?? "";
        const rawContent =
          typeof rawContentValue === "string" ? rawContentValue.trim() : "";

        const rawAttField = msg?.attachments ?? msg?.Attachments ?? [];
        const rawAttachments: Array<DiscordAttachmentInput | string> =
          Array.isArray(rawAttField)
            ? rawAttField
            : typeof rawAttField === "string" && rawAttField.trim().length > 0
            ? rawAttField
                .trim()
                .split(/\s+/)
                .filter((u) => u.startsWith("http") || u.startsWith("/"))
            : [];

        // Skip completely empty messages (neither text nor attachment)
        if (!rawContent && rawAttachments.length === 0) {
          skippedEmptyCount++;
          continue;
        }

        const { ticker, note } = parseDiscordContent(rawContent);

        const rawTimestamp = msg?.timestamp ?? msg?.Timestamp;
        let parsedDate = rawTimestamp ? new Date(rawTimestamp) : new Date();
        if (Number.isNaN(parsedDate.getTime())) {
          parsedDate = new Date();
        }

        const localAttachmentPaths: string[] = [];

        for (const att of rawAttachments) {
          try {
            const savedRelativePath = await downloadAttachmentToLocal(
              att,
              uploadDir
            );
            if (savedRelativePath) {
              localAttachmentPaths.push(savedRelativePath);
              downloadedImagesCount++;
            }
          } catch (downloadErr) {
            failedImagesCount++;
            const errMsg =
              downloadErr instanceof Error
                ? downloadErr.message
                : "Görsel indirilemedi";
            warnings.push(
              `[${filePayload.fileName} - ${ticker}] Görsel indirilemedi: ${errMsg}`
            );
          }
        }

        recordsToCreate.push({
          category: targetCategory,
          ticker,
          date: parsedDate,
          status: "Active",
          note,
          attachments: localAttachmentPaths,
        });
      }

      if (recordsToCreate.length > 0) {
        // Save records using Prisma
        for (const record of recordsToCreate) {
          const created = await prisma.techAnalysis.create({
            data: record,
          });
          importedCount++;
          importedItems.push({
            id: created.id,
            ticker: created.ticker,
            category: created.category,
            date: created.date.toISOString(),
            attachmentsCount: created.attachments.length,
          });
        }
      }
    }

    return NextResponse.json({
      success: true,
      importedCount,
      skippedEmptyCount,
      downloadedImagesCount,
      failedImagesCount,
      importedItems,
      warnings,
    });
  } catch (error) {
    console.error("POST /api/migration error:", error);
    return NextResponse.json(
      {
        error:
          error instanceof Error
            ? error.message
            : "Migration işlemi sırasında sunucu hatası oluştu.",
      },
      { status: 500 }
    );
  }
}
