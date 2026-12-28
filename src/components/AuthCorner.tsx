"use client";

import * as React from "react";
import { ChevronDown } from "lucide-react";
import { SEGMENT, SEGMENT_GROUP, segmentState } from "@/lib/member-controls";
import type { GateAccess } from "@/lib/use-gate-access";
import { useLanguage } from "@/lib/i18n";
import { usePhoneLayout } from "@/lib/use-phone-layout";

const ITEM =
  "flex h-10 w-full cursor-pointer items-center rounded-lg px-3 text-left text-xs font-medium whitespace-nowrap hover:bg-slate-500/15";

/** Google girişi; dönüş bulunulan sayfayadır (sunucu yalnızca sabit sayfa listesini kabul eder). */
export const signIn = () =>
  window.location.assign(`/__auth/login?next=${encodeURIComponent(window.location.pathname)}`);

/** US-174 / US-185: köşedeki giriş düğmesi veya seviye adlı küçük hesap menüsü. */
export function AuthCorner({ access }: { access: GateAccess }) {
  const { isEn } = useLanguage();
  const phone = usePhoneLayout();
  const [open, setOpen] = React.useState(false);
  const root = React.useRef<HTMLDivElement | null>(null);
  const toggle = React.useRef<HTMLButtonElement | null>(null);

  React.useEffect(() => {
    if (!open) return;
    const outside = (event: PointerEvent) => {
      if (!root.current?.contains(event.target as Node)) setOpen(false);
    };
    const escape = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      setOpen(false);
      toggle.current?.focus();
    };
    // Grafik tuvali olayı yutabildiği için yakalama aşamasında dinlenir
    document.addEventListener("pointerdown", outside, true);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("pointerdown", outside, true);
      document.removeEventListener("keydown", escape);
    };
  }, [open]);

  if (!access.signedIn) {
    if (!access.loginAvailable) return null;
    const link = (
      <a
        // US-232: web'de dolu yeşil (rapor kartlarındaki "Raporu aç" ile aynı); telefonda gri
        className={`${SEGMENT} px-3 ${phone ? segmentState(false) : "bg-emerald-600 text-[#fff] hover:bg-emerald-500"}`}
        href="/__auth/login"
        onClick={(event) => {
          event.preventDefault();
          signIn();
        }}
      >
        {isEn ? "Sign in with Google" : "Google ile giriş"}
      </a>
    );
    return phone ? <span className={SEGMENT_GROUP}>{link}</span> : link;
  }

  const send = async (path: "logout" | "delete-account") => {
    const res = await fetch(`/__auth/${path}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: "{}",
    }).catch(() => null);
    if (res?.ok) window.location.assign("/charts");
    else window.alert(isEn ? "Request failed" : "İşlem başarısız");
  };

  return (
    <div
      ref={root}
      className="relative"
      // Klavyeyle menüden çıkılınca kapanır
      onBlur={(event) => {
        if (event.relatedTarget && !event.currentTarget.contains(event.relatedTarget)) setOpen(false);
      }}
    >
      <span className={SEGMENT_GROUP}>
        <button
          ref={toggle}
          type="button"
          data-testid="account-menu-button"
          aria-expanded={open}
          aria-controls="vsf-account-menu"
          aria-label={`${isEn ? "Account" : "Hesap"}: ${access.levelName}`}
          onClick={() => setOpen((value) => !value)}
          className={`${SEGMENT} px-3 ${segmentState(open)}`}
        >
          {access.levelName}
          <ChevronDown aria-hidden="true" className={`size-3.5 ${open ? "rotate-180" : ""}`} />
        </button>
      </span>
      {open && (
        <div
          id="vsf-account-menu"
          data-testid="account-menu"
          className="absolute top-full right-0 z-[80] mt-1 min-w-44 rounded-xl border border-[#1E293B] bg-popover p-1 text-slate-300 shadow-xl"
        >
          <button type="button" className={ITEM} onClick={() => void send("logout")}>
            {isEn ? "Sign out" : "Çıkış"}
          </button>
          {!access.fullApp && !access.owner && !access.testLevel && (
            <div className="mt-1 border-t border-[#1E293B] pt-1">
              <button
                type="button"
                className={`${ITEM} text-rose-400`}
                onClick={() => {
                  setOpen(false);
                  const question = isEn
                    ? "Delete your account and all your data (journal, portfolio, images, favorites)? This cannot be undone."
                    : "Hesabınız ve tüm verileriniz (journal, portföy, görseller, favoriler) silinsin mi? Geri alınamaz.";
                  if (window.confirm(question)) void send("delete-account");
                }}
              >
                {isEn ? "Delete my account" : "Hesabımı sil"}
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
