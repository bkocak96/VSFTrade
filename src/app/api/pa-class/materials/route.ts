import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { scheduleDatabaseJsonSync } from "@/lib/auto-backup-sync";
import fs from "fs";
import path from "path";

function saveDataUrlIfPresent(dataUrl: string, prefix = "pa"): string {
  if (!dataUrl || !dataUrl.startsWith("data:")) return dataUrl;
  try {
    const match = dataUrl.match(/^data:([^;]+);base64,(.+)$/);
    if (!match) return dataUrl;
    const mime = match[1];
    const base64Data = match[2];
    let ext = ".bin";
    if (mime.includes("png")) ext = ".png";
    else if (mime.includes("jpeg") || mime.includes("jpg")) ext = ".jpg";
    else if (mime.includes("webp")) ext = ".webp";
    else if (mime.includes("gif")) ext = ".gif";
    else if (mime.includes("pdf")) ext = ".pdf";
    else if (mime.includes("mp4")) ext = ".mp4";
    else if (mime.includes("webm")) ext = ".webm";
    else if (mime.includes("word") || mime.includes("officedocument")) ext = ".docx";

    const dir = path.join(process.cwd(), "public", "uploads", "pa");
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
    const filename = `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 8)}${ext}`;
    fs.writeFileSync(path.join(dir, filename), Buffer.from(base64Data, "base64"));
    return `/uploads/pa/${filename}`;
  } catch {
    return dataUrl;
  }
}

export async function POST(request: NextRequest) {
  try {
    const contentType = request.headers.get("content-type") || "";

    if (contentType.includes("multipart/form-data")) {
      const formData = await request.formData();
      const title = String(formData.get("title") || "").trim();
      const type = String(formData.get("type") || "LESSON");
      const topicId = String(formData.get("topicId") || "");
      const content = formData.get("content") ? String(formData.get("content")) : null;
      let fileUrl = formData.get("fileUrl") ? String(formData.get("fileUrl")).trim() : "";
      const isFavorite = formData.get("isFavorite") === "true";

      if (!title || !type || !topicId) {
        return NextResponse.json(
          { error: "Missing required fields (title, type, topicId)" },
          { status: 400 }
        );
      }

      const dir = path.join(process.cwd(), "public", "uploads", "pa");
      if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });

      const mainFile = formData.get("file") as File | null;
      if (mainFile && mainFile.size > 0) {
        const ext = path.extname(mainFile.name) || ".bin";
        const filename = `pa_${Date.now()}_${Math.random().toString(36).slice(2, 8)}${ext}`;
        const buf = Buffer.from(await mainFile.arrayBuffer());
        fs.writeFileSync(path.join(dir, filename), buf);
        fileUrl = `/uploads/pa/${filename}`;
      }

      const attachmentFiles = formData.getAll("attachments") as File[];
      const savedAttachments: string[] = [];
      for (const attFile of attachmentFiles) {
        if (attFile && typeof attFile === "object" && "arrayBuffer" in attFile && attFile.size > 0) {
          const ext = path.extname(attFile.name) || ".png";
          const filename = `pa_att_${Date.now()}_${Math.random().toString(36).slice(2, 8)}${ext}`;
          const buf = Buffer.from(await attFile.arrayBuffer());
          fs.writeFileSync(path.join(dir, filename), buf);
          savedAttachments.push(`/uploads/pa/${filename}`);
        }
      }

      if (!fileUrl && savedAttachments.length > 0 && type === "IMG") {
        fileUrl = savedAttachments[0];
      }

      const created = await prisma.paMaterial.create({
        data: {
          title,
          type,
          content,
          fileUrl,
          attachments: savedAttachments,
          isFavorite,
          topicId,
        },
      });

      scheduleDatabaseJsonSync();
      return NextResponse.json(created, { status: 201 });
    }

    const body = await request.json();
    const { title, type, content, fileUrl, attachments, topicId, isFavorite } = body;

    if (!title || !type || !topicId) {
      return NextResponse.json(
        { error: "Missing required fields (title, type, topicId)" },
        { status: 400 }
      );
    }

    const savedFileUrl = fileUrl ? saveDataUrlIfPresent(String(fileUrl), "pa") : "";
    const savedAttachments = Array.isArray(attachments)
      ? attachments.map((a: string) => saveDataUrlIfPresent(String(a), "pa_att"))
      : [];

    const created = await prisma.paMaterial.create({
      data: {
        title: String(title).trim(),
        type: String(type),
        content: content ? String(content) : null,
        fileUrl: savedFileUrl,
        attachments: savedAttachments,
        isFavorite: Boolean(isFavorite),
        topicId: String(topicId),
      },
    });

    scheduleDatabaseJsonSync();
    return NextResponse.json(created, { status: 201 });
  } catch (error) {
    console.error("POST /api/pa-class/materials error:", error);
    return NextResponse.json(
      { error: "Failed to create PA material" },
      { status: 500 }
    );
  }
}

export async function PATCH(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const contentType = request.headers.get("content-type") || "";

    if (contentType.includes("multipart/form-data")) {
      const formData = await request.formData();
      const id = searchParams.get("id") || String(formData.get("id") || "");
      if (!id) {
        return NextResponse.json(
          { error: "Material ID is required" },
          { status: 400 }
        );
      }

      const existing = await prisma.paMaterial.findUnique({ where: { id } });
      if (!existing) {
        return NextResponse.json(
          { error: "PA material not found" },
          { status: 404 }
        );
      }

      const dir = path.join(process.cwd(), "public", "uploads", "pa");
      if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });

      let nextFileUrl = formData.has("fileUrl")
        ? String(formData.get("fileUrl") || "").trim()
        : existing.fileUrl;

      const mainFile = formData.get("file") as File | null;
      if (mainFile && mainFile.size > 0) {
        const ext = path.extname(mainFile.name) || ".bin";
        const filename = `pa_${Date.now()}_${Math.random().toString(36).slice(2, 8)}${ext}`;
        const buf = Buffer.from(await mainFile.arrayBuffer());
        fs.writeFileSync(path.join(dir, filename), buf);
        nextFileUrl = `/uploads/pa/${filename}`;
      }

      let baseAttachments: string[] = Array.isArray(existing.attachments)
        ? [...existing.attachments]
        : [];
      if (formData.has("keepAttachments")) {
        try {
          const parsed = JSON.parse(String(formData.get("keepAttachments") || "[]"));
          if (Array.isArray(parsed)) {
            baseAttachments = parsed.map(String);
          }
        } catch {
          // keep existing
        }
      }

      const uploadedFiles = [
        ...(formData.getAll("files") as File[]),
        ...(formData.getAll("attachments") as File[]),
      ];
      const newUrls: string[] = [];
      for (const attFile of uploadedFiles) {
        if (attFile && typeof attFile === "object" && "arrayBuffer" in attFile && attFile.size > 0) {
          const ext = path.extname(attFile.name) || ".png";
          const filename = `pa_att_${Date.now()}_${Math.random().toString(36).slice(2, 8)}${ext}`;
          const buf = Buffer.from(await attFile.arrayBuffer());
          fs.writeFileSync(path.join(dir, filename), buf);
          newUrls.push(`/uploads/pa/${filename}`);
        }
      }

      const updated = await prisma.paMaterial.update({
        where: { id },
        data: {
          title: formData.has("title")
            ? String(formData.get("title") || "").trim() || existing.title
            : existing.title,
          type: formData.has("type")
            ? String(formData.get("type") || existing.type)
            : existing.type,
          content: formData.has("content")
            ? formData.get("content")
              ? String(formData.get("content"))
              : null
            : existing.content,
          fileUrl: nextFileUrl,
          attachments: [...baseAttachments, ...newUrls],
          isFavorite: formData.has("isFavorite")
            ? formData.get("isFavorite") === "true"
            : existing.isFavorite,
          topicId: formData.has("topicId")
            ? String(formData.get("topicId") || existing.topicId)
            : existing.topicId,
        },
      });

      scheduleDatabaseJsonSync();
      return NextResponse.json(updated);
    }

    const body = await request.json().catch(() => ({}));
    const id = searchParams.get("id") || (body.id ? String(body.id) : "");

    if (!id) {
      return NextResponse.json(
        { error: "Material ID is required" },
        { status: 400 }
      );
    }

    const existing = await prisma.paMaterial.findUnique({ where: { id } });
    if (!existing) {
      return NextResponse.json(
        { error: "PA material not found" },
        { status: 404 }
      );
    }

    const nextFileUrl =
      body.fileUrl !== undefined
        ? body.fileUrl
          ? saveDataUrlIfPresent(String(body.fileUrl), "pa")
          : ""
        : existing.fileUrl;

    const nextAttachments = Array.isArray(body.attachments)
      ? body.attachments.map((a: string) => saveDataUrlIfPresent(String(a), "pa_att"))
      : existing.attachments;

    const updated = await prisma.paMaterial.update({
      where: { id },
      data: {
        ...(typeof body.title === "string" && body.title.trim()
          ? { title: body.title.trim() }
          : {}),
        ...(typeof body.type === "string" && body.type.trim()
          ? { type: body.type.trim() }
          : {}),
        ...(body.content !== undefined
          ? { content: body.content ? String(body.content) : null }
          : {}),
        fileUrl: nextFileUrl,
        attachments: nextAttachments,
        ...(typeof body.isFavorite === "boolean"
          ? { isFavorite: body.isFavorite }
          : {}),
        ...(typeof body.topicId === "string" && body.topicId.trim()
          ? { topicId: body.topicId.trim() }
          : {}),
      },
    });

    scheduleDatabaseJsonSync();
    return NextResponse.json(updated);
  } catch (error) {
    console.error("PATCH /api/pa-class/materials error:", error);
    return NextResponse.json(
      { error: "Failed to update PA material" },
      { status: 500 }
    );
  }
}

export async function DELETE(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const id = searchParams.get("id");

    if (!id) {
      return NextResponse.json(
        { error: "Material ID parameter is required" },
        { status: 400 }
      );
    }

    await prisma.paMaterial.delete({
      where: { id },
    });

    scheduleDatabaseJsonSync();
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("DELETE /api/pa-class/materials error:", error);
    return NextResponse.json(
      { error: "Failed to delete PA material" },
      { status: 500 }
    );
  }
}
