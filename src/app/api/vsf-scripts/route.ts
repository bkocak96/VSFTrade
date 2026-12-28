import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { scheduleDatabaseJsonSync } from "@/lib/auto-backup-sync";
import {
  buildSafeVsfScriptFilename,
  getPublicVsfScriptsDir,
  writeVsfScriptToDisk,
} from "@/lib/vsf-script-sync";
import crypto from "crypto";
import fs from "fs";
import path from "path";

async function getUsedVsfScriptFilenames(): Promise<Set<string>> {
  const existing = await prisma.vsfEngineScript.findMany({
    select: { fileUrl: true },
  });
  const used = new Set<string>();
  for (const row of existing) {
    if (row.fileUrl) {
      used.add(path.basename(row.fileUrl).toLowerCase());
    }
  }
  return used;
}

function normalizeLanguage(raw: unknown): string {
  const s = String(raw || "typescript").toLowerCase().trim();
  return s === "javascript" || s === "js" ? "javascript" : "typescript";
}

function normalizeScriptType(raw: unknown): string {
  const s = String(raw || "INDICATOR").toUpperCase().trim();
  if (s === "STRATEGY" || s === "OVERLAY" || s === "INDICATOR") return s;
  return "INDICATOR";
}

function normalizeScriptTag(raw: unknown): string {
  const s = String(raw || "TA_SCRIPT").toUpperCase().trim();
  // US-252: yalnız Owner'a görünen script; bilinmeyen etikete düşüp üyelere açılmasın
  if (s === "OWNER_SCRIPT") return "OWNER_SCRIPT";
  if (s === "PRO_SCRIPT") return "PRO_SCRIPT";
  if (s === "ONCHAIN_BTC" || s === "BTC_ONCHAIN" || s === "ONCHAIN BTC") {
    return "ONCHAIN_BTC";
  }
  if (s === "ONCHAIN_ETH" || s === "ETH_ONCHAIN" || s === "ONCHAIN ETH") {
    return "ONCHAIN_ETH";
  }
  if (
    s === "ONCHAIN_SCRIPT" ||
    s === "ONCHAIN" ||
    s === "ONCHAIN_SCRIPTS" ||
    s === "ONCHAIN SCRIPT"
  ) {
    return "ONCHAIN_SCRIPT";
  }
  return "TA_SCRIPT";
}

export async function GET(request: NextRequest) {
  try {
    const rawTag = new URL(request.url).searchParams.get("tag");
    const targetTag = rawTag ? normalizeScriptTag(rawTag) : null;
    const tagList =
      targetTag === "ONCHAIN_SCRIPT"
        ? ["ONCHAIN_SCRIPT", "ONCHAIN_BTC", "ONCHAIN_ETH"]
        : targetTag === "ONCHAIN_BTC"
        ? ["ONCHAIN_BTC", "ONCHAIN_SCRIPT"]
        : targetTag === "ONCHAIN_ETH"
        ? ["ONCHAIN_ETH", "ONCHAIN_SCRIPT"]
        : targetTag
        ? [targetTag]
        : null;
    try {
      const scripts = await prisma.vsfEngineScript.findMany({
        where: tagList ? { scriptTag: { in: tagList } } : undefined,
        orderBy: [{ isFavorite: "desc" }, { createdAt: "asc" }],
      });
      if (scripts.length === 0 || "scriptTag" in scripts[0]) {
        return NextResponse.json(scripts);
      }
      throw new Error("Stale PrismaClient DMMF missing scriptTag");
    } catch {
      // Fallback when Next.js dev server holds a pre-migration cached PrismaClient DMMF
      const allRows = await prisma.$queryRaw<Array<Record<string, unknown>>>`
        SELECT * FROM "VsfEngineScript"
        ORDER BY "isFavorite" DESC, "createdAt" ASC
      `;
      const filtered = tagList
        ? allRows.filter((r) => tagList.includes(String(r.scriptTag || "TA_SCRIPT")))
        : allRows;
      return NextResponse.json(filtered);
    }
  } catch (error) {
    console.error("GET /api/vsf-scripts error:", error);
    return NextResponse.json(
      { error: "Failed to fetch VSF Engine scripts" },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  try {
    const contentType = request.headers.get("content-type") || "";
    const dir = getPublicVsfScriptsDir();
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });

    if (contentType.includes("multipart/form-data")) {
      const formData = await request.formData();
      let title = String(formData.get("title") || "").trim();
      const description = formData.get("description")
        ? String(formData.get("description")).trim()
        : null;
      let code = formData.get("code") ? String(formData.get("code")) : "";
      let language = normalizeLanguage(formData.get("language"));
      const scriptType = normalizeScriptType(formData.get("scriptType"));
      const scriptTag = normalizeScriptTag(formData.get("scriptTag"));
      const isFavorite = formData.get("isFavorite") === "true";

      const scriptFile = formData.get("scriptFile") as File | null;
      if (scriptFile && scriptFile.size > 0) {
        const textContent = await scriptFile.text();
        if (!code.trim()) {
          code = textContent;
        }
        if (!title) {
          title = scriptFile.name.replace(/\.(ts|tsx|js|jsx|txt)$/i, "");
        }
        if (/\.jsx?$/i.test(scriptFile.name)) {
          language = "javascript";
        }
      }

      if (!title || !code.trim()) {
        return NextResponse.json(
          { error: "Title and VSF Engine script code (or .ts/.js file) are required" },
          { status: 400 }
        );
      }

      const id = crypto.randomUUID();
      const usedFilenames = await getUsedVsfScriptFilenames();
      const filename = buildSafeVsfScriptFilename(title, language, id, usedFilenames);
      const fileUrl = writeVsfScriptToDisk(filename, code);

      const attachmentFiles = [
        ...(formData.getAll("files") as File[]),
        ...(formData.getAll("attachments") as File[]),
      ];
      const savedAttachments: string[] = [];
      for (const attFile of attachmentFiles) {
        if (
          attFile &&
          typeof attFile === "object" &&
          "arrayBuffer" in attFile &&
          attFile.size > 0
        ) {
          const ext = path.extname(attFile.name) || ".png";
          const attFilename = `vsf_img_${Date.now()}_${Math.random()
            .toString(36)
            .slice(2, 8)}${ext}`;
          const buf = Buffer.from(await attFile.arrayBuffer());
          fs.writeFileSync(path.join(dir, attFilename), buf);
          savedAttachments.push(`/uploads/vsf-scripts/${attFilename}`);
        }
      }

      let created: Record<string, unknown>;
      try {
        created = await prisma.vsfEngineScript.create({
          data: {
            id,
            title,
            description,
            code,
            language,
            scriptType,
            scriptTag,
            fileUrl,
            attachments: savedAttachments,
            isFavorite,
          },
        });
      } catch {
        const base = await prisma.vsfEngineScript.create({
          data: {
            id,
            title,
            description,
            code,
            language,
            scriptType,
            fileUrl,
            attachments: savedAttachments,
            isFavorite,
          },
        });
        await prisma.$executeRaw`
          UPDATE "VsfEngineScript" SET "scriptTag" = ${scriptTag} WHERE "id" = ${id}
        `;
        created = { ...base, scriptTag };
      }

      scheduleDatabaseJsonSync();
      return NextResponse.json(created, { status: 201 });
    }

    const body = await request.json();
    const {
      title,
      description,
      code,
      language,
      scriptType,
      scriptTag,
      attachments,
      isFavorite,
    } = body;

    if (!title || !code) {
      return NextResponse.json(
        { error: "Title and code are required" },
        { status: 400 }
      );
    }

    const cleanTitle = String(title).trim();
    const cleanCode = String(code);
    const cleanLang = normalizeLanguage(language);
    const cleanType = normalizeScriptType(scriptType);
    const cleanTag = normalizeScriptTag(scriptTag);
    const id = crypto.randomUUID();
    const usedFilenames = await getUsedVsfScriptFilenames();
    const filename = buildSafeVsfScriptFilename(cleanTitle, cleanLang, id, usedFilenames);
    const syncedFileUrl = writeVsfScriptToDisk(filename, cleanCode);

    let created: Record<string, unknown>;
    try {
      created = await prisma.vsfEngineScript.create({
        data: {
          id,
          title: cleanTitle,
          description: description ? String(description) : null,
          code: cleanCode,
          language: cleanLang,
          scriptType: cleanType,
          scriptTag: cleanTag,
          fileUrl: syncedFileUrl,
          attachments: Array.isArray(attachments) ? attachments.map(String) : [],
          isFavorite: Boolean(isFavorite),
        },
      });
    } catch {
      const base = await prisma.vsfEngineScript.create({
        data: {
          id,
          title: cleanTitle,
          description: description ? String(description) : null,
          code: cleanCode,
          language: cleanLang,
          scriptType: cleanType,
          fileUrl: syncedFileUrl,
          attachments: Array.isArray(attachments) ? attachments.map(String) : [],
          isFavorite: Boolean(isFavorite),
        },
      });
      await prisma.$executeRaw`
        UPDATE "VsfEngineScript" SET "scriptTag" = ${cleanTag} WHERE "id" = ${id}
      `;
      created = { ...base, scriptTag: cleanTag };
    }

    scheduleDatabaseJsonSync();
    return NextResponse.json(created, { status: 201 });
  } catch (error) {
    console.error("POST /api/vsf-scripts error:", error);
    return NextResponse.json(
      { error: "Failed to create VSF Engine script" },
      { status: 500 }
    );
  }
}
