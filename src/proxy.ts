/**
 * US-223: `/api` altındaki her istek route kodundan önce burada denetlenir (CSRF ve DNS
 * rebinding). İzinli adres listesi: `src/lib/local-origins.ts`.
 *
 * Bilerek `matcher` yok: eşleştirici yol yazımına duyarlıdır, karar `isApiPath` ile verilir.
 */
import { NextResponse, type NextRequest } from "next/server";
import { checkLocalRequest, isApiPath } from "@/lib/local-origins";

/** next.config.ts `proxyClientMaxBodySize` ile aynı; aşan gövde Next'te sessizce kırpılır. */
const MAX_BODY_BYTES = 50 * 1024 * 1024;

/** `x-vsf-guard`: yanıtı proxy üretti, route kodu çalışmadı (testler bununla ayırt eder). */
const reject = (status: number, code: string, error: string) =>
  NextResponse.json(
    { success: false, code, error },
    { status, headers: { "cache-control": "no-store", "x-vsf-guard": "proxy" } }
  );

export function proxy(request: NextRequest) {
  if (!isApiPath(request.nextUrl.pathname)) return NextResponse.next();

  const rejected = checkLocalRequest(request.method, request.headers);
  if (rejected) return reject(403, rejected.code, rejected.error);

  // Yarım gövde route koduna ulaşmasın: boyu büyük veya bilinmeyen istek baştan reddedilir
  if (Number(request.headers.get("content-length")) > MAX_BODY_BYTES) {
    return reject(413, "BODY_TOO_LARGE", "İstek çok büyük (en fazla 50 MB). / Request too large (50 MB max).");
  }
  if (request.headers.has("transfer-encoding")) {
    return reject(411, "LENGTH_REQUIRED", "Content-Length gerekli. / Content-Length required.");
  }
  return NextResponse.next();
}
