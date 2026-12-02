import { NextRequest, NextResponse } from "next/server";
import fs from "fs";
import path from "path";

export async function POST(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const uploadId = searchParams.get("uploadId") || String(Date.now());
    const origName = searchParams.get("fileName") || "file.bin";
    const chunkIndex = Number(searchParams.get("chunkIndex") || "0");

    const ext = path.extname(origName) || ".bin";
    const baseName = path
      .basename(origName, ext)
      .replace(/[^a-zA-Z0-9_-]/g, "_")
      .slice(0, 60);
    const safeUploadId = uploadId.replace(/[^a-zA-Z0-9_-]/g, "");
    const targetFileName = `pa_${safeUploadId}_${baseName}${ext}`;

    const dir = path.join(process.cwd(), "public", "uploads", "pa");
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }

    const filePath = path.join(dir, targetFileName);
    const arrayBuffer = await request.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);

    if (chunkIndex === 0) {
      fs.writeFileSync(filePath, buffer);
    } else {
      fs.appendFileSync(filePath, buffer);
    }

    return NextResponse.json({
      fileUrl: `/uploads/pa/${targetFileName}`,
      chunkIndex,
      bytesWritten: buffer.length,
    });
  } catch (error) {
    console.error("POST /api/pa-class/upload-chunk error:", error);
    return NextResponse.json(
      { error: "Failed to write file chunk" },
      { status: 500 }
    );
  }
}
