"use client";

import * as React from "react";
import { CandlestickChart, FileText, Lock, NotebookPen, Wallet } from "lucide-react";
import { AuthCorner } from "@/components/AuthCorner";
import { LangSwitch } from "@/components/MemberLang";
import { ThemeSwitch } from "@/components/MemberTheme";
import { VsfLogo } from "@/components/VsfLogo";
import { PAGE_PLAN, type LockablePage } from "@/lib/page-plans";
import { SEGMENT, SEGMENT_GROUP, segmentState } from "@/lib/member-controls";
import type { GateAccess } from "@/lib/use-gate-access";
import { useLanguage } from "@/lib/i18n";
import { usePhoneLayout } from "@/lib/use-phone-layout";

export type MemberPage = "charts" | "journal" | "portfolio" | "reports";

const ICONS = { charts: CandlestickChart, journal: NotebookPen, portfolio: Wallet, reports: FileText };

/**
 * US-173: üyelerin üst gezinmesi. Ziyaretçide sekme yoktur.
 * US-174: köşede giriş / çıkış. Düz bağlantı: her sayfa temiz durumla yüklenir.
 * US-248: `active` verilmezse (eğitim sayfası) sekme yoktur; yalnızca logo, dil, tema ve hesap.
 */
export function MemberNav({ access, active }: { access: GateAccess; active?: MemberPage }) {
  const { isEn } = useLanguage();
  const phone = usePhoneLayout();
  // Seçili gösterge, sayfa yüklenmeden tıklanan öğeye geçer
  const [pending, setPending] = React.useState<MemberPage | null>(null);
  React.useEffect(() => {
    const reset = () => setPending(null);
    window.addEventListener("pageshow", reset);
    return () => window.removeEventListener("pageshow", reset);
  }, []);
  const current = pending ?? active ?? null;
  // US-220 / US-230: tanıtım izninde sekme kilitli görünür ve tıklanır
  const hasJournal = access.journal || access.journalTeaser;
  const hasPortfolio = access.portfolio || access.portfolioTeaser;
  const hasReports = access.reports || access.reportsTeaser;
  const hasTabs = !access.fullApp && active !== undefined;
  // Ana uygulama görünümünde (fullApp) tema anahtarı yoktur
  const themeSwitch = !access.fullApp;
  if (!hasTabs && !access.signedIn && !access.loginAvailable && !themeSwitch) return null;
  // US-212: `short` yalnızca telefondaki alt çubukta görünür
  const items: Array<{ id: MemberPage; label: string; short: string; plan?: string }> = [
    { id: "charts", label: "Charts", short: isEn ? "Charts" : "Grafikler" },
  ];
  const add = (id: Exclude<LockablePage, "course" | "courseAdvanced">, open: boolean | undefined, label: string, short: string) =>
    items.push({ id, label, short, plan: open ? undefined : PAGE_PLAN[id] });
  if (hasJournal) add("journal", access.journal, "Trading Journal", isEn ? "Journal" : "Günlük");
  if (hasPortfolio) {
    const label = access.owner ? (isEn ? "Portfolio" : "Portföy") : isEn ? "Crypto Portfolio" : "Kripto Portföy";
    add("portfolio", access.portfolio, label, isEn ? "Portfolio" : "Portföy");
  }
  if (hasReports) add("reports", access.reports, isEn ? "Reports" : "Raporlar", isEn ? "Reports" : "Raporlar");
  // US-230: etiketli sekmeler orta genişlikte sığsın diye kısa adlar, simgesiz
  const tight = items.some((item) => item.plan);
  const account = <AuthCorner key="account" access={access} />;
  const switches = themeSwitch && (
    <React.Fragment key="switches">
      <LangSwitch />
      <ThemeSwitch />
    </React.Fragment>
  );
  return (
    // US-185: geniş ekranda logo solda, menü sayfaya göre ortada, dil/tema/hesap sağda
    <div
      data-vsf="member-nav"
      className="flex shrink-0 flex-wrap items-center gap-2 lg:grid lg:grid-cols-[1fr_auto_1fr]"
    >
      {/* Ana uygulama görünümünde logo yoktur */}
      {!access.fullApp && (
        <a
          href="https://vsftrade.com"
          aria-label="VSF Trade"
          data-vsf="home-link"
          className="-my-2 inline-flex min-h-10 min-w-6 items-center justify-center justify-self-start"
        >
          {/* dar ekranda yalnızca amblem */}
          <VsfLogo className="text-xl" textClassName="hidden sm:inline" />
        </a>
      )}
      {hasTabs && (
        <nav
          aria-label={isEn ? "Sections" : "Bölümler"}
          className={`mx-auto -my-0.5 lg:col-start-2 ${SEGMENT_GROUP}`}
        >
          {items.map((item) => {
            const Icon = ICONS[item.id];
            const selected = current === item.id;
            return (
              <a
                key={item.id}
                href={`/${item.id}`}
                aria-current={active === item.id ? "page" : undefined}
                data-locked={item.plan ? true : undefined}
                data-selected={selected || undefined}
                onClick={(event) => {
                  if (event.button === 0 && !event.metaKey && !event.ctrlKey && !event.shiftKey) setPending(item.id);
                }}
                className={`${SEGMENT} px-3.5 ${segmentState(selected)}`}
              >
                <Icon
                  aria-hidden="true"
                  className={`size-4 shrink-0 ${tight ? "md:max-xl:!hidden" : ""} ${selected ? "text-emerald-300" : ""}`}
                />
                <span data-vsf="long" className={tight ? "md:max-xl:!hidden" : undefined}>{item.label}</span>
                <span data-vsf="short" className={tight ? "md:max-xl:!inline" : undefined}>{item.short}</span>
                {item.plan && (
                  <>
                    {/* Kilitli script satırlarının `· Basic` / `· Pro` dili; renk sekmeden gelir */}
                    <span
                      aria-hidden="true"
                      data-testid={`plan-tag-${item.id}`}
                      className="inline-flex items-center gap-0.5 rounded border border-dashed border-current px-1 font-mono text-[10px] leading-3 font-semibold"
                    >
                      {/* `!`: telefondaki alt çubuk svg boyutu kilidi büyütmesin */}
                      <Lock className="!size-2.5" />
                      {item.plan}
                    </span>
                    <span className="sr-only">
                      {isEn ? `, locked, included in ${item.plan}` : `, kilitli, ${item.plan} planda`}
                    </span>
                  </>
                )}
              </a>
            );
          })}
        </nav>
      )}
      {/* -my: 40 px dokunma alanı satırı yükseltip grafiği kısaltmaz */}
      <div
        data-vsf="member-actions"
        // US-232: sığmazsa ikinci satıra iner; üst satıra binmesin diye orta genişlikte eksi boşluk küçüktür
        className={`ml-auto flex shrink-0 items-center gap-1 lg:col-start-3 lg:ml-0 lg:justify-self-end ${
          hasTabs ? "-my-0.5 lg:-my-2" : "-my-2"
        }`}
      >
        {/* US-232: web'de giriş / hesap en sağda; telefonda sıra değişmez */}
        {phone ? [account, switches] : [switches, account]}
      </div>
    </div>
  );
}
