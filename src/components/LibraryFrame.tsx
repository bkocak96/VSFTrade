"use client";

import * as React from "react";
import { LegalLinks } from "@/components/LegalLinks";
import { MemberNav } from "@/components/MemberNav";
import { MemberThemeProvider } from "@/components/MemberTheme";
import { useLanguage } from "@/lib/i18n";
import { COURSE } from "@/lib/library-name";
import { SEGMENT, SEGMENT_GROUP, segmentState } from "@/lib/member-controls";
import { useGateAccess, type GateAccess } from "@/lib/use-gate-access";

export type LibrarySection = "course" | "reports";

type Props = {
  section: () => LibrarySection;
  children: (access: GateAccess, section: LibrarySection) => React.ReactNode;
};

/**
 * US-247: Library sayfalarının ortak kabuğu (üst gezinme ve iki bölüm geçişi). Ders kodu buradan
 * `import` edilmez; bölümler arası geçiş düz bağlantıdır.
 */
export function LibraryFrame(props: Props) {
  return (
    <MemberThemeProvider>
      <FrameBody {...props} />
    </MemberThemeProvider>
  );
}

function FrameBody({ section: readSection, children }: Props) {
  const access = useGateAccess();
  const { isEn } = useLanguage();

  if (!access) return <main className="min-h-screen bg-[#04060B]" />;
  if (access.fullApp) {
    return (
      <main className="min-h-screen bg-[#04060B] p-8 text-center text-sm text-slate-300">
        <p data-l="en" lang="en">This page is for members only.</p>
        <p data-l="tr" lang="tr">Bu sayfa yalnızca üyeler içindir.</p>
        <a href="/charts" className="text-emerald-300 underline">
          VSF Charts
        </a>
      </main>
    );
  }

  // Erişim yalnızca tarayıcıda okunur; bu noktada adres de okunabilir
  const section = readSection();
  const links: Array<[LibrarySection, string, string]> = [
    ["course", access.course ? "/library/course" : "/library", COURSE[isEn ? "EN" : "TR"].title],
    ["reports", "/library?section=reports", isEn ? "Reports" : "Raporlar"],
  ];

  return (
    <main data-vsf-member="library" className="min-h-screen bg-[#04060B] p-2 text-slate-100 sm:p-4">
      <MemberNav access={access} active="reports" />
      <div className="mx-auto mt-4 flex max-w-[1600px] flex-col gap-4">
        <nav aria-label={isEn ? "Library sections" : "Kütüphane bölümleri"} className={`mx-auto max-w-full ${SEGMENT_GROUP}`}>
          {links.map(([id, href, label]) => (
            <a
              key={id}
              href={href}
              aria-current={id === section ? "page" : undefined}
              className={`${SEGMENT} min-w-0 px-4 ${segmentState(id === section)}`}
            >
              <span className="truncate">{label}</span>
            </a>
          ))}
        </nav>
        {children(access, section)}
        <footer className="text-center text-[11px] text-slate-400">
          <LegalLinks />
        </footer>
      </div>
    </main>
  );
}
