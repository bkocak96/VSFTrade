"use client";

import * as React from "react";
import { CourseIntro } from "@/components/CourseIntro";
import { LegalLinks } from "@/components/LegalLinks";
import { MemberNav } from "@/components/MemberNav";
import { MemberThemeProvider } from "@/components/MemberTheme";
import { useGateAccess } from "@/lib/use-gate-access";

export const openCharts = () => window.location.assign("/charts");

/**
 * US-248: `/course`, uygulamadan ayrı sayfa: üye sekmeleri yok; yalnızca logo, dil, tema ve hesap.
 * US-251: iki ders görünümünün ortak çerçevesi; ders kodu `import` etmez.
 */
export function CourseFrame({ children }: { children: React.ReactNode }) {
  return (
    <MemberThemeProvider>
      <Body>{children}</Body>
    </MemberThemeProvider>
  );
}

function Body({ children }: { children: React.ReactNode }) {
  const access = useGateAccess();

  if (!access) return <main className="min-h-screen bg-[#04060B]" />;
  // Kapı izinsiz isteğe tanıtımı verir; burada (doğrudan :3000) da ders kodu çizilmez
  if (access.course !== true) return <CourseIntro access={access} />;
  return (
    <main data-vsf-member="course" className="min-h-screen bg-[#04060B] p-2 text-slate-100 sm:p-4">
      <MemberNav access={access} />
      <div className="mx-auto mt-4 flex max-w-[1600px] flex-col gap-4">
        <div className="min-w-0 text-foreground">
          {children}
        </div>
        <footer className="text-center text-[11px] text-slate-400">
          <LegalLinks />
        </footer>
      </div>
    </main>
  );
}
