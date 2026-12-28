import { NextRequest, NextResponse } from "next/server";
import fs from "fs";
import path from "path";

const BRANDED_CHARTS_DIR = path.resolve(
  process.cwd(),
  "exports",
  "Branded_Charts"
);

const MIME_BY_EXT: Record<string, string> = {
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
};

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const rawName = searchParams.get("name") || "";

    if (
      !rawName ||
      rawName.includes("..") ||
      rawName.includes("/") ||
      rawName.includes("\\") ||
      rawName.includes("\0")
    ) {
      return NextResponse.json({ error: "Invalid file name" }, { status: 400 });
    }

    const safeName = path.basename(rawName);
    if (safeName !== rawName) {
      return NextResponse.json({ error: "Invalid file name" }, { status: 400 });
    }

    const ext = path.extname(safeName).toLowerCase();
    const contentType = MIME_BY_EXT[ext];
    if (!contentType) {
      return NextResponse.json(
        { error: "Unsupported file type" },
        { status: 400 }
      );
    }

    const resolvedPath = path.resolve(BRANDED_CHARTS_DIR, safeName);
    if (!resolvedPath.startsWith(BRANDED_CHARTS_DIR + path.sep)) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    if (!fs.existsSync(resolvedPath) || !fs.statSync(resolvedPath).isFile()) {
      return NextResponse.json({ error: "File not found" }, { status: 404 });
    }

    const buffer = fs.readFileSync(resolvedPath);
    return new NextResponse(buffer, {
      status: 200,
      headers: {
        "Content-Type": contentType,
        "Cache-Control": "no-cache",
        "Content-Disposition": `inline; filename="${safeName}"`,
      },
    });
  } catch (err) {
    console.error("GET /api/chart-requests/file error:", err);
    return NextResponse.json(
      { error: "Failed to serve chart file" },
      { status: 500 }
    );
  }
}
