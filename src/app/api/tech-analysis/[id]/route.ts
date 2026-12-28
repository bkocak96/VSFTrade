import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import fs from "fs";
import path from "path";

const VALID_STATUSES = ["Active", "Pending", "Canceled", "Final"];

function parseLocalNoonDate(dateStr: string): Date {
  if (/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) {
    const [y, m, d] = dateStr.split("-").map(Number);
    return new Date(Date.UTC(y, m - 1, d, 12, 0, 0));
  }
  const parsed = new Date(dateStr);
  return Number.isNaN(parsed.getTime()) ? new Date() : parsed;
}

function saveDataUrlIfPresent(dataUrl: string, prefix = "analysis"): string {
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
    const { ticker, category, date, status, note, attachments } = body;

    const updateData: {
      ticker?: string;
      category?: string;
      date?: Date;
      status?: string;
      note?: string;
      attachments?: string[];
    } = {};

    if (status !== undefined) {
      if (!VALID_STATUSES.includes(status)) {
        return NextResponse.json(
          { error: "Invalid status value" },
          { status: 400 }
        );
      }
      updateData.status = String(status);
    }

    if (ticker !== undefined && String(ticker).trim()) {
      updateData.ticker = String(ticker).trim().toUpperCase();
    }

    if (category !== undefined && String(category).trim()) {
      updateData.category = String(category).trim();
    }

    if (date !== undefined && String(date).trim()) {
      updateData.date = parseLocalNoonDate(String(date));
    }

    if (note !== undefined) {
      updateData.note = String(note);
    }

    if (Array.isArray(attachments)) {
      updateData.attachments = attachments.map((att: unknown) =>
        saveDataUrlIfPresent(String(att), "analysis")
      );
    }

    const updated = await prisma.techAnalysis.update({
      where: { id },
      data: updateData,
    });

    return NextResponse.json({
      id: updated.id,
      category: updated.category,
      ticker: updated.ticker,
      date: updated.date.toISOString(),
      status: updated.status,
      note: updated.note,
      attachments: updated.attachments,
    });
  } catch (error) {
    console.error("PATCH /api/tech-analysis/[id] error:", error);
    return NextResponse.json(
      { error: "Failed to update technical analysis record" },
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

    await prisma.techAnalysis.delete({
      where: { id },
    });

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("DELETE /api/tech-analysis/[id] error:", error);
    return NextResponse.json(
      { error: "Failed to delete technical analysis record" },
      { status: 500 }
    );
  }
}
