"use client";

import * as React from "react";
import { LegalLinks } from "@/components/LegalLinks";
import { MemberNav } from "@/components/MemberNav";
import { MemberThemeProvider } from "@/components/MemberTheme";
import { useLanguage } from "@/lib/i18n";
import { useGateAccess, type GateAccess } from "@/lib/use-gate-access";

/** Empty course introduction: bring your own curriculum. */
export function CourseIntroView() {
  return (
    <MemberThemeProvider>
      <Body />
    </MemberThemeProvider>
  );
}

function Body() {
  const access = useGateAccess();
  if (!access) return <main className="min-h-screen bg-[#04060B]" />;
  return <CourseIntro access={access} />;
}

export function CourseIntro({ access }: { access: GateAccess }) {
  const { isEn } = useLanguage();
  return (
    <main data-vsf-member="course" className="min-h-screen bg-[#04060B] p-2 text-slate-100 sm:p-4">
      <MemberNav access={access} />
      <p className="mt-8 text-center text-sm text-slate-300">{isEn ? "Bring your own curriculum." : "Kendi müfredatını ekle."}</p>
      <footer className="mt-8 text-center text-[11px] text-slate-400">
        <LegalLinks />
      </footer>
    </main>
  );
}
