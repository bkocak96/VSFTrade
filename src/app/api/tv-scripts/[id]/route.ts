import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { scheduleDatabaseJsonSync } from "@/lib/auto-backup-sync";
import {
  buildSafePineFilename,
  getPublicScriptsDir,
  removePineFromDiskAndRefs,
  writePineToDiskAndRefs,
} from "@/lib/tv-script-sync";
import fs from "fs";
import path from "path";

async function getUsedPineFilenamesExcluding(excludeId: string): Promise<Set<string>> {
  const others = await prisma.tradingViewScript.findMany({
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

export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const existing = await prisma.tradingViewScript.findUnique({
      where: { id },
    });

    if (!existing) {
      return NextResponse.json(
        { error: "TradingView script not found" },
        { status: 404 }
      );
    }

    const contentType = request.headers.get("content-type") || "";
    const dir = getPublicScriptsDir();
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

      const pineFile = formData.get("pineFile") as File | null;
      if (pineFile && pineFile.size > 0) {
        const textContent = await pineFile.text();
        if (textContent.trim()) {
          nextCode = textContent;
        }
      }

      const usedFilenames = await getUsedPineFilenamesExcluding(id);
      const nextFilename = buildSafePineFilename(nextTitle, id, usedFilenames);
      const nextFileUrl = `/uploads/scripts/${nextFilename}`;

      const needsDiskSync =
        nextCode !== existing.code ||
        nextTitle !== existing.title ||
        existing.fileUrl !== nextFileUrl;

      if (needsDiskSync) {
        writePineToDiskAndRefs(nextFilename, nextCode);
        if (
          existing.fileUrl &&
          path.basename(existing.fileUrl).toLowerCase() !==
            nextFilename.toLowerCase()
        ) {
          removePineFromDiskAndRefs(existing.fileUrl);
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
          const filename = `tv_img_${Date.now()}_${Math.random()
            .toString(36)
            .slice(2, 8)}${ext}`;
          const buf = Buffer.from(await attFile.arrayBuffer());
          fs.writeFileSync(path.join(dir, filename), buf);
          newlySavedUrls.push(`/uploads/scripts/${filename}`);
        }
      }

      const updated = await prisma.tradingViewScript.update({
        where: { id },
        data: {
          title: nextTitle,
          description: nextDescription,
          code: nextCode,
          fileUrl: nextFileUrl,
          attachments: [...baseAttachments, ...newlySavedUrls],
          ...(formData.has("isFavorite")
            ? { isFavorite: formData.get("isFavorite") === "true" }
            : {}),
        },
      });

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

    const usedFilenames = await getUsedPineFilenamesExcluding(id);
    const nextFilename = buildSafePineFilename(nextTitle, id, usedFilenames);
    const nextFileUrl = `/uploads/scripts/${nextFilename}`;

    const needsDiskSync =
      nextCode !== existing.code ||
      nextTitle !== existing.title ||
      existing.fileUrl !== nextFileUrl;

    if (needsDiskSync) {
      writePineToDiskAndRefs(nextFilename, nextCode);
      if (
        existing.fileUrl &&
        path.basename(existing.fileUrl).toLowerCase() !==
          nextFilename.toLowerCase()
      ) {
        removePineFromDiskAndRefs(existing.fileUrl);
      }
    }

    const updated = await prisma.tradingViewScript.update({
      where: { id },
      data: {
        title: nextTitle,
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

    scheduleDatabaseJsonSync();
    return NextResponse.json(updated);
  } catch (error) {
    console.error("PATCH /api/tv-scripts/[id] error:", error);
    return NextResponse.json(
      { error: "Failed to update TradingView script" },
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
    const existing = await prisma.tradingViewScript.findUnique({
      where: { id },
    });

    if (!existing) {
      return NextResponse.json(
        { error: "TradingView script not found" },
        { status: 404 }
      );
    }

    await prisma.tradingViewScript.delete({
      where: { id },
    });
    removePineFromDiskAndRefs(existing.fileUrl);
    scheduleDatabaseJsonSync();
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("DELETE /api/tv-scripts/[id] error:", error);
    return NextResponse.json(
      { error: "Failed to delete TradingView script" },
      { status: 500 }
    );
  }
}
