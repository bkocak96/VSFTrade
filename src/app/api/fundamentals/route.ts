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
    else if (mime.includes("pdf")) ext = ".pdf";
    else if (mime.includes("word") || mime.includes("officedocument"))
      ext = ".docx";

    const dir = path.join(process.cwd(), "public", "uploads", "discord");
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
    const filename = `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 8)}${ext}`;
    fs.writeFileSync(path.join(dir, filename), Buffer.from(base64Data, "base64"));
    return `/uploads/discord/${filename}`;
  } catch {
    return dataUrl;
  }
}

export async function GET() {
  try {
    const records = await prisma.fundamental.findMany({
      orderBy: { date: "desc" },
    });

    for (const rec of records) {
      if (rec.attachments?.some((a) => a.startsWith("data:"))) {
        const converted = rec.attachments.map((a) =>
          saveDataUrlIfPresent(a, "fund")
        );
        rec.attachments = converted;
        await prisma.fundamental.update({
          where: { id: rec.id },
          data: { attachments: converted },
        });
      }
    }

    return NextResponse.json(records);
  } catch (error) {
    console.error("GET /api/fundamentals error:", error);
    return NextResponse.json(
      { error: "Failed to fetch fundamental records" },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { asset, date, note, attachments } = body;

    if (!asset || !date || !note) {
      return NextResponse.json(
        { error: "Missing required fields" },
        { status: 400 }
      );
    }

    const savedAttachments = Array.isArray(attachments)
      ? attachments.map((a: string) => saveDataUrlIfPresent(String(a), "fund"))
      : [];

    const created = await prisma.fundamental.create({
      data: {
        asset: String(asset).toUpperCase().replace(/\/USDT$/i, ""),
        date: parseLocalNoonDate(String(date)),
        note: String(note),
        attachments: savedAttachments,
      },
    });

    return NextResponse.json(created, { status: 201 });
  } catch (error) {
    console.error("POST /api/fundamentals error:", error);
    return NextResponse.json(
      { error: "Failed to create fundamental record" },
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
        { error: "ID parameter is required" },
        { status: 400 }
      );
    }

    await prisma.fundamental.delete({
      where: { id },
    });

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("DELETE /api/fundamentals error:", error);
    return NextResponse.json(
      { error: "Failed to delete fundamental record" },
      { status: 500 }
    );
  }
}
