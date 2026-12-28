"use client";

import * as React from "react";
import { Moon, Sun } from "lucide-react";
import { MemberLanguageProvider } from "@/components/MemberLang";
import { useLanguage } from "@/lib/i18n";
import { SEGMENT, SEGMENT_GROUP, segmentState } from "@/lib/member-controls";
import { MEMBER_THEME_KEY } from "@/lib/member-theme";
import { ThemeProvider, useTheme } from "@/lib/theme";

/** US-177 / US-183: üye sayfalarının teması ve dili yalnızca tarayıcıda saklanır. */
export function MemberThemeProvider({ children }: { children: React.ReactNode }) {
  return (
    <MemberLanguageProvider>
      <ThemeProvider localKey={MEMBER_THEME_KEY} defaultTheme="light">{children}</ThemeProvider>
    </MemberLanguageProvider>
  );
}

/**
 * Koyu / açık düğmesi. US-212 / US-232: tek simge; geçerli temayı gösterir, tıklayınca diğerine
 * geçer. Tarayıcı çubuğu rengi de temaya uyar.
 */
export function ThemeSwitch() {
  const { isEn } = useLanguage();
  const { isLight, setTheme } = useTheme();

  React.useEffect(() => {
    document
      .querySelectorAll('meta[name="theme-color"]')
      .forEach((meta) => meta.setAttribute("content", isLight ? "#FFFFFF" : "#0C0F16"));
  }, [isLight]);

  const next = isLight ? "dark" : "light";
  const label = isLight ? (isEn ? "Switch to dark theme" : "Koyu temaya geç") : isEn ? "Switch to light theme" : "Açık temaya geç";
  return (
    <span data-testid="theme-switch" className={`${SEGMENT_GROUP} print:hidden`}>
      <button
        type="button"
        data-theme-option={next}
        aria-label={label}
        title={label}
        onClick={() => setTheme(next)}
        className={`${SEGMENT} !min-w-10 ${segmentState(false)}`}
      >
        {/* iki simge de HTML'dedir; ilk boyamada doğrusu `html.theme-light` ile görünür */}
        <Moon aria-hidden="true" className="size-4 [.theme-light_&]:hidden" />
        <Sun aria-hidden="true" className="hidden size-4 [.theme-light_&]:block" />
      </button>
    </span>
  );
}
