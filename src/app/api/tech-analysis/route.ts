import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { enrichSetupNoteWithVision } from "@/lib/vision-enricher";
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

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const category = searchParams.get("category");

    const records = await prisma.techAnalysis.findMany({
      where: category ? { category } : undefined,
      orderBy: { date: "desc" },
    });

    // Migrate any inline data: URLs to disk files transparently
    for (const rec of records) {
      if (rec.attachments?.some((a) => a.startsWith("data:"))) {
        const converted = rec.attachments.map((a) =>
          saveDataUrlIfPresent(a, "analysis")
        );
        rec.attachments = converted;
        await prisma.techAnalysis.update({
          where: { id: rec.id },
          data: { attachments: converted },
        });
      }
    }

    return NextResponse.json(records);
  } catch (error) {
    console.error("GET /api/tech-analysis error:", error);
    return NextResponse.json(
      { error: "Failed to fetch technical analyses" },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { ticker, category, date, status, note, attachments, enrichWithAi } =
      body;

    if (!ticker || !date || !status || !note) {
      return NextResponse.json(
        { error: "Missing required fields" },
        { status: 400 }
      );
    }

    const normalizedTicker = String(ticker)
      .toUpperCase()
      .replace(/\/USDT$/i, "");

    const rawAttachments: string[] = Array.isArray(attachments)
      ? attachments.map((a: string) => String(a))
      : [];

    const savedAttachments = rawAttachments.map((a: string) =>
      saveDataUrlIfPresent(a, "analysis")
    );

    let finalNote = String(note);
    if (enrichWithAi === true && rawAttachments.length > 0) {
      finalNote = await enrichSetupNoteWithVision({
        ticker: normalizedTicker,
        rawNote: finalNote,
        attachments: rawAttachments,
      });
    }

    const created = await prisma.techAnalysis.create({
      data: {
        ticker: normalizedTicker,
        category: category ? String(category) : "ALTCOINS",
        date: parseLocalNoonDate(String(date)),
        status: String(status),
        note: finalNote,
        attachments: savedAttachments,
      },
    });

    return NextResponse.json(created, { status: 201 });
  } catch (error) {
    console.error("POST /api/tech-analysis error:", error);
    return NextResponse.json(
      { error: "Failed to create technical analysis" },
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

    await prisma.techAnalysis.delete({
      where: { id },
    });

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("DELETE /api/tech-analysis error:", error);
    return NextResponse.json(
      { error: "Failed to delete technical analysis" },
      { status: 500 }
    );
  }
}
