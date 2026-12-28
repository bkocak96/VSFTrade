"use client";

import * as React from "react";
import { LanguageContext, useLanguage, type AppLanguage } from "@/lib/i18n";
import { SEGMENT, SEGMENT_GROUP, segmentState } from "@/lib/member-controls";
import { MEMBER_LANG_KEY } from "@/lib/member-lang";

const listeners = new Set<() => void>();
const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => void listeners.delete(listener);
};
// `<html data-lang>` ilk boyamadan önce layout'taki script ile yazılır
const read = (): AppLanguage =>
  document.documentElement.getAttribute("data-lang") === "tr" ? "TR" : "ENG";

function write(language: AppLanguage) {
  const code = language === "TR" ? "tr" : "en";
  document.documentElement.lang = code;
  document.documentElement.setAttribute("data-lang", code);
  try {
    localStorage.setItem(MEMBER_LANG_KEY, code);
  } catch {
    // Depolama kapalıysa seçim yalnızca bu sayfada geçerlidir
  }
  listeners.forEach((listener) => listener());
}

/** US-183: üye sayfalarının dili. `english` ana uygulama görünümü içindir (dili değişmez). */
export function MemberLanguageProvider({
  children,
  english = false,
}: {
  children: React.ReactNode;
  english?: boolean;
}) {
  const stored = React.useSyncExternalStore(subscribe, read, () => "ENG" as const);
  const language = english ? "ENG" : stored;
  const value = React.useMemo(
    () => ({ language, setLanguage: write, isEn: language === "ENG" }),
    [language]
  );
  return <LanguageContext.Provider value={value}>{children}</LanguageContext.Provider>;
}

/**
 * Tema anahtarının yanındaki dil düğmesi (üye ve yasal sayfalarda ortak). US-212 / US-232: tek
 * düğme; seçili dili gösterir, tıklayınca diğerine geçer.
 */
export function LangSwitch() {
  const { language } = useLanguage();
  const next = language === "TR" ? "ENG" : "TR";
  const label = next === "TR" ? "Türkçeye geç" : "Switch to English";
  return (
    <span data-testid="lang-switch" className={`${SEGMENT_GROUP} print:hidden`}>
      <button
        type="button"
        lang={next === "TR" ? "tr" : "en"}
        aria-label={label}
        title={label}
        onClick={() => write(next)}
        className={`${SEGMENT} !min-w-10 px-2 ${segmentState(false)}`}
      >
        {/* iki dil de HTML'dedir; ilk boyamada doğrusu CSS ile görünür */}
        <span data-l="tr">TR</span>
        <span data-l="en">EN</span>
      </button>
    </span>
  );
}
