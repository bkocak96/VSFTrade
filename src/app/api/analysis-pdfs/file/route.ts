import { NextRequest, NextResponse } from "next/server";
import fs from "fs";
import path from "path";

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const relPath = searchParams.get("path");
    const isDownload = searchParams.get("download") === "1";

    if (!relPath) {
      return NextResponse.json({ error: "Missing file path" }, { status: 400 });
    }

    const analysisRoot = path.resolve(process.cwd(), "Analysis");
    const targetPath = path.resolve(analysisRoot, relPath);

    // Prevent path traversal outside Analysis directory
    if (!targetPath.startsWith(analysisRoot + path.sep)) {
      return NextResponse.json({ error: "Access denied" }, { status: 403 });
    }

    if (!fs.existsSync(targetPath) || !fs.statSync(targetPath).isFile()) {
      return NextResponse.json({ error: "PDF file not found" }, { status: 404 });
    }

    const fileBuffer = fs.readFileSync(targetPath);
    const fileName = path.basename(targetPath);

    return new NextResponse(fileBuffer, {
      status: 200,
      headers: {
        "Content-Type": "application/pdf",
        "Content-Length": String(fileBuffer.length),
        "Content-Disposition": `${
          isDownload ? "attachment" : "inline"
        }; filename="${encodeURIComponent(fileName)}"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (error) {
    console.error("Error serving Analysis PDF file:", error);
    return NextResponse.json({ error: "Failed to serve PDF" }, { status: 500 });
  }
}
