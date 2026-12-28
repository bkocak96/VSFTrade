/**
 * US-223: `/api` için izinli Host ve Origin listesi (tek tanım yeri) ve ret kararı.
 * Bağımsız modüldür (import yok): proxy, uçlar ve `npm run api:check` aynı kodu kullanır.
 *
 * Port sunucunun kendi portudur (`next start|dev` PORT değişkenini yazar), istekten okunmaz.
 */
const serverPort = () => process.env.PORT || "3000";

export const allowedHosts = (): string[] => [`localhost:${serverPort()}`, `127.0.0.1:${serverPort()}`];
export const allowedOrigins = (): string[] => allowedHosts().map((host) => `http://${host}`);

/** Origin istemeyen metotlar. */
const SAFE_METHODS = new Set(["GET", "HEAD", "OPTIONS"]);

export type Rejection = {
  code: "LOCAL_HOST_REJECTED" | "LOCAL_ORIGIN_REJECTED";
  error: string;
};

/** Reddedilecekse gerekçe, geçecekse null. Host ile Origin birbiriyle karşılaştırılmaz. */
export function checkLocalRequest(method: string, headers: Headers): Rejection | null {
  if (!allowedHosts().includes(headers.get("host") ?? "")) {
    return { code: "LOCAL_HOST_REJECTED", error: "İstek adresi reddedildi. / Request host rejected." };
  }
  // Güvenli metotta Origin aranmaz; diğerlerinde listede olmalıdır (yok, "null" ve yabancı ret)
  const origin = headers.get("origin") ?? "";
  if (!SAFE_METHODS.has(method.toUpperCase()) && !allowedOrigins().includes(origin)) {
    return { code: "LOCAL_ORIGIN_REJECTED", error: "İstek kaynağı reddedildi. / Request origin rejected." };
  }
  return null;
}

/** Yolun yazılışı (büyük harf, kodlanmış karakter, çift/ters eğik çizgi) denetimi atlatamaz. */
export function isApiPath(pathname: string): boolean {
  let path = pathname;
  try {
    // Çift kodlama için en fazla üç tur
    for (let i = 0; i < 3 && path.includes("%"); i++) path = decodeURIComponent(path);
  } catch {
    return true;
  }
  return /^\/api(\/|$)/i.test(path.replace(/\\/g, "/").replace(/\/{2,}/g, "/"));
}
