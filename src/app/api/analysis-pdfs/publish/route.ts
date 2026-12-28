/**
 * US-214: raporu üyelere yayınlar veya yayından kaldırır. Yalnızca doğrudan :3000;
 * kapı bu yolu hiçbir role açmaz.
 */
import { NextRequest, NextResponse } from "next/server";
import { rejectUntrustedRequest } from "@/lib/agent-request";
import { publishedReports } from "@/lib/published-reports";

export async function POST(request: NextRequest) {
  if (request.headers.has("x-vsf-gate")) {
    return NextResponse.json({ error: "Yetkiniz yok / Not allowed" }, { status: 403 });
  }
  const rejected = rejectUntrustedRequest(request);
  if (rejected) return rejected;
  const body = await request.json().catch(() => null);
  try {
    publishedReports().setPublished(body?.path, body?.publish);
    return NextResponse.json({ success: true });
  } catch (error) {
    const known = error as { status?: unknown; message?: string; code?: string; name?: string };
    if (typeof known.status === "number") {
      return NextResponse.json({ error: known.message }, { status: known.status });
    }
    console.error("Report publish failed:", known.code || known.name);
    return NextResponse.json({ error: "İşlem başarısız / Request failed" }, { status: 500 });
  }
}
