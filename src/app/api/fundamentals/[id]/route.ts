import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import fs from "fs";
import path from "path";

function parseLocalNoonDate(dateStr: string): Date {
  if (/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) {
    const [y, m, d] = dateStr.split("-").map(Number);
    return new Date(Date.UTC(y, m - 1, d, 12, 0, 0));
  }
  const parsed = new Date(dateStr);
  return Number.isNaN(parsed.getTime()) ? new Date() : parsed;
}

function saveDataUrlIfPresent(dataUrl: string, prefix = "fund"): string {
  if (!dataUrl || !dataUrl.startsWith("data:")) return dataUrl;
  try {
    const match = dataUrl.match(/^data:([^;]+);base64,(.+)$/);
    if (!match) return dataUrl;
    const mime = match[1];
    const base64Data = match[2];
    let ext = ".png";
    if (mime.includes("jpeg") || mime.includes("jpg")) ext = ".jpg";
    else if (mime.includes("webp")) ext = ".webp";
    else if (mime.includes("gif")) ext = ".gif";

    const dir = path.join(process.cwd(), "public", "uploads", "discord");
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
    const filename = `${prefix}_${Date.now()}_${Math.random()
      .toString(36)
      .slice(2, 8)}${ext}`;
    fs.writeFileSync(
      path.join(dir, filename),
      Buffer.from(base64Data, "base64")
    );
    return `/uploads/discord/${filename}`;
  } catch {
    return dataUrl;
  }
}

export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const body = await request.json();
    const { asset, date, note, attachments } = body;

    const updateData: {
      asset?: string;
      date?: Date;
      note?: string;
      attachments?: string[];
    } = {};

    if (asset !== undefined && String(asset).trim()) {
      updateData.asset = String(asset).trim().toUpperCase();
    }

    if (date !== undefined && String(date).trim()) {
      updateData.date = parseLocalNoonDate(String(date));
    }

    if (note !== undefined) {
      updateData.note = String(note);
    }

    if (Array.isArray(attachments)) {
      updateData.attachments = attachments.map((att: unknown) =>
        saveDataUrlIfPresent(String(att), "fund")
      );
    }

    const updated = await prisma.fundamental.update({
      where: { id },
      data: updateData,
    });

    return NextResponse.json({
      id: updated.id,
      asset: updated.asset,
      date: updated.date.toISOString(),
      note: updated.note,
      attachments: updated.attachments,
    });
  } catch (error) {
    console.error("PATCH /api/fundamentals/[id] error:", error);
    return NextResponse.json(
      { error: "Failed to update fundamental record" },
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

    await prisma.fundamental.delete({
      where: { id },
    });

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("DELETE /api/fundamentals/[id] error:", error);
    return NextResponse.json(
      { error: "Failed to delete fundamental record" },
      { status: 500 }
    );
  }
}
