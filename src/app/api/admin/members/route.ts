import { connection, NextResponse } from "next/server";
import { memberAccounts, memberErrorResponse } from "@/lib/member-data";

/** US-174: üye listesi (yalnızca hesap bilgisi). Kapıdan yalnızca admin erişir. */
export async function GET() {
  await connection();
  try {
    const accounts = memberAccounts();
    // US-203: sahip üye değildir; diziye ve sayıma girmez
    return NextResponse.json({ members: accounts.listMembers(), owner: accounts.ownerAccount() });
  } catch (error) {
    return memberErrorResponse(error);
  }
}
