import { connection, NextRequest, NextResponse } from "next/server";
import { rejectUntrustedRequest } from "@/lib/agent-request";
import { memberAccounts, memberErrorResponse } from "@/lib/member-data";

/** US-174: seviye listesi ve ekleme. Admin yetkisi bir seviye değildir, verilemez. */
export async function GET() {
  await connection();
  try {
    return NextResponse.json({ levels: memberAccounts().listLevels() });
  } catch (error) {
    return memberErrorResponse(error);
  }
}

export async function POST(request: NextRequest) {
  const rejected = rejectUntrustedRequest(request);
  if (rejected) return rejected;
  try {
    const level = memberAccounts().createLevel(await request.json().catch(() => null));
    return NextResponse.json({ level }, { status: 201 });
  } catch (error) {
    return memberErrorResponse(error);
  }
}
