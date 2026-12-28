import { NextRequest, NextResponse } from "next/server";
import { rejectUntrustedRequest } from "@/lib/agent-request";
import { memberAccounts, memberErrorResponse } from "@/lib/member-data";

type Context = { params: Promise<{ id: string }> };

export async function PATCH(request: NextRequest, context: Context) {
  const rejected = rejectUntrustedRequest(request);
  if (rejected) return rejected;
  const { id } = await context.params;
  try {
    const level = memberAccounts().updateLevel(id, await request.json().catch(() => null));
    return NextResponse.json({ level });
  } catch (error) {
    return memberErrorResponse(error);
  }
}

export async function DELETE(request: NextRequest, context: Context) {
  const rejected = rejectUntrustedRequest(request);
  if (rejected) return rejected;
  const { id } = await context.params;
  try {
    memberAccounts().deleteLevel(id);
    return NextResponse.json({ success: true });
  } catch (error) {
    return memberErrorResponse(error);
  }
}
