import { NextResponse, connection } from "next/server";
import { autoSyncStatus } from "@/lib/auto-sync";

/** US-157: otomatik turun salt okunur durumu (tutar/adet içermez). */
export async function GET() {
  await connection();
  return NextResponse.json(autoSyncStatus());
}
