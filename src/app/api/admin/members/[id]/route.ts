import { NextRequest, NextResponse } from "next/server";
import { rejectUntrustedRequest } from "@/lib/agent-request";
import { memberAccounts, memberErrorResponse } from "@/lib/member-data";

type Context = { params: Promise<{ id: string }> };

/** US-174: seviye, bitiş tarihi ve engel. */
export async function PATCH(request: NextRequest, context: Context) {
  const rejected = rejectUntrustedRequest(request);
  if (rejected) return rejected;
  const { id } = await context.params;
  try {
    memberAccounts().updateMember(id, await request.json().catch(() => null));
    return NextResponse.json({ success: true });
  } catch (error) {
    return memberErrorResponse(error);
  }
}

/** Üyenin hesabı ve tüm verisi silinir (ekranda onay istenir). */
export async function DELETE(request: NextRequest, context: Context) {
  const rejected = rejectUntrustedRequest(request);
  if (rejected) return rejected;
  const { id } = await context.params;
  try {
    memberAccounts().removeMember(id);
    return NextResponse.json({ success: true });
  } catch (error) {
    return memberErrorResponse(error);
  }
}
