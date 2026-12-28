"use client";

import * as React from "react";
import dynamic from "next/dynamic";
import { JournalSubTabs, type JournalSubTab } from "@/components/JournalSubTabs";
import { LegalLinks } from "@/components/LegalLinks";
import { MemberNav } from "@/components/MemberNav";
import { MemberThemeProvider } from "@/components/MemberTheme";
import { localizeError } from "@/lib/member-lang";
import { useGateAccess } from "@/lib/use-gate-access";

const showError = (message: string) => window.alert(localizeError(message));

/** US-230: journal ve portföy bileşenleri de yalnızca izni olana yüklenir. */
const PortfolioManagementTab = dynamic(
  () => import("@/components/tabs/PortfolioManagementTab").then((m) => m.PortfolioManagementTab),
  { ssr: false }
);
const TechnicalAnalysisTab = dynamic(
  () => import("@/components/tabs/TechnicalAnalysisTab").then((m) => m.TechnicalAnalysisTab),
  { ssr: false }
);
const FundamentalTab = dynamic(() => import("@/components/tabs/FundamentalTab").then((m) => m.FundamentalTab), {
  ssr: false,
});
const MemberReports = dynamic(() => import("@/components/MemberReports").then((m) => m.MemberReports), { ssr: false });
const ReportsTeaser = dynamic(() => import("@/components/ReportsTeaser").then((m) => m.ReportsTeaser), { ssr: false });
const PageTeaser = dynamic(() => import("@/components/PageTeaser").then((m) => m.PageTeaser), { ssr: false });

/**
 * US-173: üyenin journal, portföy ve rapor sayfaları; mevcut sekme bileşenleri kullanılır.
 * Veri bileşenleri yalnızca kapı "üye" derse çizilir: üye hiçbir zaman admin verisiyle çalışmaz.
 * US-230: izin yoksa ve tanıtım izni varsa (ziyaretçi dahil) yalnızca tanıtım çizilir.
 * US-181: sahip (access.owner) aynı sayfalarda ana veritabanını ve admin görünümünü alır; üye
 * sınırları ve "Kripto Portföy" adı uygulanmaz. Yetkiyi kapı denetler.
 */
export function MemberPageView(props: { page: "journal" | "portfolio" | "reports" }) {
  return (
    <MemberThemeProvider>
      <MemberPageBody {...props} />
    </MemberThemeProvider>
  );
}

function MemberPageBody({ page }: { page: "journal" | "portfolio" | "reports" }) {
  const access = useGateAccess();
  const [subTab, setSubTab] = React.useState<JournalSubTab>("technical");

  if (!access) return <main className="min-h-screen bg-[#04060B]" />;
  // US-220 / US-230: sayfa izni olmadan tanıtım izni (ziyaretçi üye değildir)
  const teaser = !access[page] && access[`${page}Teaser`] === true;
  if (!teaser && !(access.member && access[page])) {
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

  return (
    <main data-vsf-member={page} className="min-h-screen bg-[#04060B] p-2 text-slate-100 sm:p-4">
      {/* US-187: üst satır Charts ile aynı genişlikte; sınır yalnızca içeriktedir */}
      <MemberNav access={access} active={page} />
      <div className="mx-auto mt-4 flex max-w-[1600px] flex-col gap-4">
        {page === "reports" ? (
          teaser ? (
            <ReportsTeaser
              plan={access.member ? access.levelName : undefined}
              canSignIn={access.loginAvailable === true && !access.signedIn}
            />
          ) : (
            <MemberReports owner={access.owner === true} />
          )
        ) : teaser ? (
          <PageTeaser page={page} canSignIn={access.loginAvailable === true && !access.signedIn} />
        ) : page === "portfolio" ? (
          <PortfolioManagementTab memberMode={!access.owner} />
        ) : (
          <div>
            <JournalSubTabs value={subTab} onChange={setSubTab} />
            {subTab === "fundamental" ? (
              <FundamentalTab onSaveError={showError} imagesOnly unlimited={access.owner} />
            ) : (
              <TechnicalAnalysisTab onSaveError={showError} imagesOnly unlimited={access.owner} />
            )}
          </div>
        )}
        <footer className="text-center text-[11px] text-slate-400">
          <LegalLinks />
        </footer>
      </div>
    </main>
  );
}
