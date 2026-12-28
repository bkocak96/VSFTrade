import { NextRequest, NextResponse } from "next/server";
import { rejectUntrustedRequest } from "@/lib/agent-request";
import { memberAccounts, memberErrorResponse } from "@/lib/member-data";

/**
 * US-179: kurtarma anahtarı yalnızca bu bilgisayarda, uygulamaya doğrudan (:3000) bağlanınca
 * verilir. Kapıdan (admin dahil) gelen istek reddedilir.
 */
function isLocalDirect(request: NextRequest): boolean {
  if (request.headers.has("x-vsf-gate") || !request.headers.get("origin")) return false;
  const [name, port] = (request.headers.get("host") || "").split(":");
  return (name === "127.0.0.1" || name === "localhost") && port === (process.env.PORT || "3000");
}

export async function POST(request: NextRequest) {
  const rejected = rejectUntrustedRequest(request);
  if (rejected) return rejected;
  if (!isLocalDirect(request)) {
    return NextResponse.json(
      {
        error: "Kurtarma anahtarı yalnızca bu bilgisayarda, :3000 üzerinden görülebilir",
        errorEn: "The recovery key is only shown on this computer, on :3000",
      },
      { status: 403 }
    );
  }
  const body = (await request.json().catch(() => null)) as { confirm?: unknown } | null;
  if (body?.confirm !== true) {
    return NextResponse.json({ error: "Onay gerekli / Confirmation required" }, { status: 400 });
  }
  try {
    return NextResponse.json(
      { recoveryKey: memberAccounts().recoveryKey() },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch (error) {
    return memberErrorResponse(error);
  }
}
