import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { scheduleDatabaseJsonSync } from "@/lib/auto-backup-sync";
import {
  buildSafeVsfScriptFilename,
  getPublicVsfScriptsDir,
  removeVsfScriptFromDisk,
  writeVsfScriptToDisk,
} from "@/lib/vsf-script-sync";
import fs from "fs";
import path from "path";

async function getUsedVsfScriptFilenamesExcluding(
  excludeId: string
): Promise<Set<string>> {
  const others = await prisma.vsfEngineScript.findMany({
    where: { id: { not: excludeId } },
    select: { fileUrl: true },
  });
  const used = new Set<string>();
  for (const row of others) {
    if (row.fileUrl) {
      used.add(path.basename(row.fileUrl).toLowerCase());
    }
  }
  return used;
}

function normalizeLanguage(raw: unknown, fallback: string): string {
  if (raw === undefined || raw === null || raw === "") return fallback;
  const s = String(raw).toLowerCase().trim();
  return s === "javascript" || s === "js" ? "javascript" : "typescript";
}

function normalizeScriptType(raw: unknown, fallback: string): string {
  if (raw === undefined || raw === null || raw === "") return fallback;
  const s = String(raw).toUpperCase().trim();
  if (s === "STRATEGY" || s === "OVERLAY" || s === "INDICATOR") return s;
  return fallback;
}

function normalizeScriptTag(raw: unknown, fallback: string): string {
  // US-252/255: kısıtlı etiket düzenlemeyle genele açılamaz (eski sekme de dahil); yalnız açıkça
  // istenen diğer kısıtlı etikete geçer
  if (fallback === "OWNER_SCRIPT" || fallback === "PRO_SCRIPT") {
    const next = String(raw || "").toUpperCase().trim();
    return next === "OWNER_SCRIPT" || next === "PRO_SCRIPT" ? next : fallback;
  }
  if (raw === undefined || raw === null || raw === "") return fallback;
  const s = String(raw).toUpperCase().trim();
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
  if (
    s === "TA_SCRIPT" ||
    s === "TA" ||
    s === "TA_SCRIPTS" ||
    s === "TA SCRIPT"
  ) {
    return "TA_SCRIPT";
  }
  return fallback;
}

export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const existing = await prisma.vsfEngineScript.findUnique({
      where: { id },
    });

    if (!existing) {
      return NextResponse.json(
        { error: "VSF Engine script not found" },
        { status: 404 }
      );
    }

    const contentType = request.headers.get("content-type") || "";
    const dir = getPublicVsfScriptsDir();
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });

    if (contentType.includes("multipart/form-data")) {
      const formData = await request.formData();

      const nextTitle = formData.has("title")
        ? String(formData.get("title") || "").trim() || existing.title
        : existing.title;
      const nextDescription = formData.has("description")
        ? String(formData.get("description") || "").trim() || null
        : existing.description;
      let nextCode = formData.has("code")
        ? String(formData.get("code") || "") || existing.code
        : existing.code;
      let nextLanguage = normalizeLanguage(
        formData.get("language"),
        existing.language
      );
      const nextScriptType = normalizeScriptType(
        formData.get("scriptType"),
        existing.scriptType
      );
      const nextScriptTag = normalizeScriptTag(
        formData.get("scriptTag"),
        existing.scriptTag
      );

      const scriptFile = formData.get("scriptFile") as File | null;
      if (scriptFile && scriptFile.size > 0) {
        const textContent = await scriptFile.text();
        if (textContent.trim()) {
          nextCode = textContent;
        }
        if (/\.jsx?$/i.test(scriptFile.name)) {
          nextLanguage = "javascript";
        }
      }

      const usedFilenames = await getUsedVsfScriptFilenamesExcluding(id);
      const nextFilename = buildSafeVsfScriptFilename(
        nextTitle,
        nextLanguage,
        id,
        usedFilenames
      );
      const nextFileUrl = `/uploads/vsf-scripts/${nextFilename}`;

      const needsDiskSync =
        nextCode !== existing.code ||
        nextTitle !== existing.title ||
        nextLanguage !== existing.language ||
        existing.fileUrl !== nextFileUrl;

      if (needsDiskSync) {
        writeVsfScriptToDisk(nextFilename, nextCode);
        if (
          existing.fileUrl &&
          path.basename(existing.fileUrl).toLowerCase() !==
            nextFilename.toLowerCase()
        ) {
          removeVsfScriptFromDisk(existing.fileUrl);
        }
      }

      let baseAttachments: string[] = Array.isArray(existing.attachments)
        ? [...existing.attachments]
        : [];

      if (formData.has("keepAttachments")) {
        try {
          const parsedKeep = JSON.parse(
            String(formData.get("keepAttachments") || "[]")
          );
          if (Array.isArray(parsedKeep)) {
            baseAttachments = parsedKeep.map(String);
          }
        } catch {
          // Keep existing attachments if JSON parse fails
        }
      }

      const uploadedFiles = [
        ...(formData.getAll("files") as File[]),
        ...(formData.getAll("attachments") as File[]),
      ];

      const newlySavedUrls: string[] = [];
      for (const attFile of uploadedFiles) {
        if (
          attFile &&
          typeof attFile === "object" &&
          "arrayBuffer" in attFile &&
          attFile.size > 0
        ) {
          const ext = path.extname(attFile.name) || ".png";
          const filename = `vsf_img_${Date.now()}_${Math.random()
            .toString(36)
            .slice(2, 8)}${ext}`;
          const buf = Buffer.from(await attFile.arrayBuffer());
          fs.writeFileSync(path.join(dir, filename), buf);
          newlySavedUrls.push(`/uploads/vsf-scripts/${filename}`);
        }
      }

      let updated: Record<string, unknown>;
      try {
        updated = await prisma.vsfEngineScript.update({
          where: { id },
          data: {
            title: nextTitle,
            description: nextDescription,
            code: nextCode,
            language: nextLanguage,
            scriptType: nextScriptType,
            scriptTag: nextScriptTag,
            fileUrl: nextFileUrl,
            attachments: [...baseAttachments, ...newlySavedUrls],
            ...(formData.has("isFavorite")
              ? { isFavorite: formData.get("isFavorite") === "true" }
              : {}),
          },
        });
      } catch {
        const base = await prisma.vsfEngineScript.update({
          where: { id },
          data: {
            title: nextTitle,
            description: nextDescription,
            code: nextCode,
            language: nextLanguage,
            scriptType: nextScriptType,
            fileUrl: nextFileUrl,
            attachments: [...baseAttachments, ...newlySavedUrls],
            ...(formData.has("isFavorite")
              ? { isFavorite: formData.get("isFavorite") === "true" }
              : {}),
          },
        });
        await prisma.$executeRaw`
          UPDATE "VsfEngineScript" SET "scriptTag" = ${nextScriptTag} WHERE "id" = ${id}
        `;
        updated = { ...base, scriptTag: nextScriptTag };
      }

      scheduleDatabaseJsonSync();
      return NextResponse.json(updated);
    }

    const body = await request.json().catch(() => ({}));
    const nextTitle =
      typeof body.title === "string" && body.title.trim()
        ? body.title.trim()
        : existing.title;
    const hasNewCode =
      typeof body.code === "string" && body.code.trim().length > 0;
    const nextCode = hasNewCode ? body.code : existing.code;
    const nextLanguage = normalizeLanguage(body.language, existing.language);
    const nextScriptType = normalizeScriptType(
      body.scriptType,
      existing.scriptType
    );
    const nextScriptTag = normalizeScriptTag(
      body.scriptTag,
      existing.scriptTag
    );

    const usedFilenames = await getUsedVsfScriptFilenamesExcluding(id);
    const nextFilename = buildSafeVsfScriptFilename(
      nextTitle,
      nextLanguage,
      id,
      usedFilenames
    );
    const nextFileUrl = `/uploads/vsf-scripts/${nextFilename}`;

    const needsDiskSync =
      nextCode !== existing.code ||
      nextTitle !== existing.title ||
      nextLanguage !== existing.language ||
      existing.fileUrl !== nextFileUrl;

    if (needsDiskSync) {
      writeVsfScriptToDisk(nextFilename, nextCode);
      if (
        existing.fileUrl &&
        path.basename(existing.fileUrl).toLowerCase() !==
          nextFilename.toLowerCase()
      ) {
        removeVsfScriptFromDisk(existing.fileUrl);
      }
    }

    let updated: Record<string, unknown>;
    try {
      updated = await prisma.vsfEngineScript.update({
        where: { id },
        data: {
          title: nextTitle,
          language: nextLanguage,
          scriptType: nextScriptType,
          scriptTag: nextScriptTag,
          fileUrl: nextFileUrl,
          ...(body.description !== undefined
            ? { description: body.description ? String(body.description) : null }
            : {}),
          ...(hasNewCode ? { code: body.code } : {}),
          ...(Array.isArray(body.attachments)
            ? { attachments: body.attachments.map(String) }
            : {}),
          ...(typeof body.isFavorite === "boolean"
            ? { isFavorite: body.isFavorite }
            : {}),
        },
      });
    } catch {
      const base = await prisma.vsfEngineScript.update({
        where: { id },
        data: {
          title: nextTitle,
          language: nextLanguage,
          scriptType: nextScriptType,
          fileUrl: nextFileUrl,
          ...(body.description !== undefined
            ? { description: body.description ? String(body.description) : null }
            : {}),
          ...(hasNewCode ? { code: body.code } : {}),
          ...(Array.isArray(body.attachments)
            ? { attachments: body.attachments.map(String) }
            : {}),
          ...(typeof body.isFavorite === "boolean"
            ? { isFavorite: body.isFavorite }
            : {}),
        },
      });
      await prisma.$executeRaw`
        UPDATE "VsfEngineScript" SET "scriptTag" = ${nextScriptTag} WHERE "id" = ${id}
      `;
      updated = { ...base, scriptTag: nextScriptTag };
    }

    scheduleDatabaseJsonSync();
    return NextResponse.json(updated);
  } catch (error) {
    console.error("PATCH /api/vsf-scripts/[id] error:", error);
    return NextResponse.json(
      { error: "Failed to update VSF Engine script" },
      { status: 500 }
    );
  }
}

export async function DELETE(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const existing = await prisma.vsfEngineScript.findUnique({
      where: { id },
    });

    if (!existing) {
      return NextResponse.json(
        { error: "VSF Engine script not found" },
        { status: 404 }
      );
    }

    await prisma.vsfEngineScript.delete({
      where: { id },
    });
    removeVsfScriptFromDisk(existing.fileUrl);
    scheduleDatabaseJsonSync();
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("DELETE /api/vsf-scripts/[id] error:", error);
    return NextResponse.json(
      { error: "Failed to delete VSF Engine script" },
      { status: 500 }
    );
  }
}
