import { NextRequest, NextResponse } from "next/server";
import { rejectUntrustedRequest } from "@/lib/agent-request";
import { memberAccounts, memberErrorResponse } from "@/lib/member-data";

/**
 * US-203: sahibin deneyeceği seviye. Kapıdan (admin dahil) gelen istek reddedilir; üye kayıtları
 * değişmez, kimseye Owner yetkisi verilmez.
 */
export async function PATCH(request: NextRequest) {
  const rejected = rejectUntrustedRequest(request);
  if (rejected) return rejected;
  if (request.headers.has("x-vsf-gate")) {
    return NextResponse.json({ error: "Bu içerik için yetkiniz yok / Not allowed" }, { status: 403 });
  }
  try {
    memberAccounts().setOwnerLevel(await request.json().catch(() => null));
    return NextResponse.json({ success: true });
  } catch (error) {
    return memberErrorResponse(error);
  }
}

/** US-227: test hesabının örnek portföy/journal'ını yeniden yazar. Gövde okunmaz; hedef sabittir. */
export async function POST(request: NextRequest) {
  const rejected = rejectUntrustedRequest(request);
  if (rejected) return rejected;
  if (request.headers.has("x-vsf-gate")) {
    return NextResponse.json({ error: "Bu içerik için yetkiniz yok / Not allowed" }, { status: 403 });
  }
  try {
    memberAccounts().resetOwnerSamples();
    return NextResponse.json({ success: true });
  } catch (error) {
    return memberErrorResponse(error);
  }
}
