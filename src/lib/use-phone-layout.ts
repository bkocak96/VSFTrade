import * as React from "react";

/** US-212: member-mobile.css ile aynı telefon sorgusu. */
const QUERY = "(max-width: 767px), (max-width: 1023px) and (max-height: 500px)";

function subscribe(listener: () => void) {
  const media = window.matchMedia(QUERY);
  media.addEventListener("change", listener);
  return () => media.removeEventListener("change", listener);
}

// Yalnızca üye sayfalarında: aynı bileşenleri kullanan ana uygulama değişmez
const read = () => window.matchMedia(QUERY).matches && document.querySelector("[data-vsf-member]") !== null;

/** US-250: çizim sırasında tek seferlik okuma (kanca dışı) */
export const isPhoneLayout = () => typeof window !== "undefined" && read();

export function usePhoneLayout(): boolean {
  return React.useSyncExternalStore(subscribe, read, () => false);
}
