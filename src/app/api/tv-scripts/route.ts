import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { scheduleDatabaseJsonSync } from "@/lib/auto-backup-sync";
import {
  buildSafePineFilename,
  getPublicScriptsDir,
  writePineToDiskAndRefs,
} from "@/lib/tv-script-sync";
import crypto from "crypto";
import fs from "fs";
import path from "path";

async function getUsedPineFilenames(): Promise<Set<string>> {
  const existing = await prisma.tradingViewScript.findMany({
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

export async function GET() {
  try {
    const scripts = await prisma.tradingViewScript.findMany({
      orderBy: [{ isFavorite: "desc" }, { createdAt: "asc" }],
    });
    return NextResponse.json(scripts);
  } catch (error) {
    console.error("GET /api/tv-scripts error:", error);
    return NextResponse.json(
      { error: "Failed to fetch TradingView scripts" },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  try {
    const contentType = request.headers.get("content-type") || "";
    const dir = getPublicScriptsDir();
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });

    if (contentType.includes("multipart/form-data")) {
      const formData = await request.formData();
      let title = String(formData.get("title") || "").trim();
      const description = formData.get("description")
        ? String(formData.get("description")).trim()
        : null;
      let code = formData.get("code") ? String(formData.get("code")) : "";
      const isFavorite = formData.get("isFavorite") === "true";

      const pineFile = formData.get("pineFile") as File | null;
      if (pineFile && pineFile.size > 0) {
        const textContent = await pineFile.text();
        if (!code.trim()) {
          code = textContent;
        }
        if (!title) {
          title = pineFile.name.replace(/\.pine$/i, "");
        }
      }

      if (!title || !code.trim()) {
        return NextResponse.json(
          { error: "Title and Pine Script code (or .pine file) are required" },
          { status: 400 }
        );
      }

      const id = crypto.randomUUID();
      const usedFilenames = await getUsedPineFilenames();
      const filename = buildSafePineFilename(title, id, usedFilenames);
      const fileUrl = writePineToDiskAndRefs(filename, code);

      const attachmentFiles = [
        ...(formData.getAll("files") as File[]),
        ...(formData.getAll("attachments") as File[]),
      ];
      const savedAttachments: string[] = [];
      for (const attFile of attachmentFiles) {
        if (attFile && typeof attFile === "object" && "arrayBuffer" in attFile && attFile.size > 0) {
          const ext = path.extname(attFile.name) || ".png";
          const attFilename = `tv_img_${Date.now()}_${Math.random().toString(36).slice(2, 8)}${ext}`;
          const buf = Buffer.from(await attFile.arrayBuffer());
          fs.writeFileSync(path.join(dir, attFilename), buf);
          savedAttachments.push(`/uploads/scripts/${attFilename}`);
        }
      }

      const created = await prisma.tradingViewScript.create({
        data: {
          id,
          title,
          description,
          code,
          fileUrl,
          attachments: savedAttachments,
          isFavorite,
        },
      });

      scheduleDatabaseJsonSync();
      return NextResponse.json(created, { status: 201 });
    }

    const body = await request.json();
    const { title, description, code, attachments, isFavorite } = body;

    if (!title || !code) {
      return NextResponse.json(
        { error: "Title and code are required" },
        { status: 400 }
      );
    }

    const cleanTitle = String(title).trim();
    const cleanCode = String(code);
    const id = crypto.randomUUID();
    const usedFilenames = await getUsedPineFilenames();
    const filename = buildSafePineFilename(cleanTitle, id, usedFilenames);
    const syncedFileUrl = writePineToDiskAndRefs(filename, cleanCode);

    const created = await prisma.tradingViewScript.create({
      data: {
        id,
        title: cleanTitle,
        description: description ? String(description) : null,
        code: cleanCode,
        fileUrl: syncedFileUrl,
        attachments: Array.isArray(attachments) ? attachments.map(String) : [],
        isFavorite: Boolean(isFavorite),
      },
    });

    scheduleDatabaseJsonSync();
    return NextResponse.json(created, { status: 201 });
  } catch (error) {
    console.error("POST /api/tv-scripts error:", error);
    return NextResponse.json(
      { error: "Failed to create TradingView script" },
      { status: 500 }
    );
  }
}
