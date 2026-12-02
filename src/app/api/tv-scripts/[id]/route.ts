import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { scheduleDatabaseJsonSync } from "@/lib/auto-backup-sync";
import fs from "fs";
import path from "path";

function syncPineFileOnDisk(fileUrl: string | null | undefined, code: string) {
  if (!fileUrl || !fileUrl.startsWith("/uploads/scripts/")) return;
  try {
    const absPath = path.join(process.cwd(), "public", fileUrl.replace(/^\//, ""));
    const dir = path.dirname(absPath);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
    fs.writeFileSync(absPath, Buffer.from(code, "utf8"));
  } catch (err) {
    console.warn("syncPineFileOnDisk warning:", err);
  }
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
    const dir = path.join(process.cwd(), "public", "uploads", "scripts");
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

      if (nextCode !== existing.code) {
        syncPineFileOnDisk(existing.fileUrl, nextCode);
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
    const hasNewCode = typeof body.code === "string" && body.code.trim().length > 0;
    if (hasNewCode && body.code !== existing.code) {
      syncPineFileOnDisk(existing.fileUrl, body.code);
    }

    const updated = await prisma.tradingViewScript.update({
      where: { id },
      data: {
        ...(typeof body.title === "string" && body.title.trim()
          ? { title: body.title.trim() }
          : {}),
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
    await prisma.tradingViewScript.delete({
      where: { id },
    });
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
