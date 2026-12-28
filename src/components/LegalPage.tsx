"use client";

import { VsfLogo } from "@/components/VsfLogo";
import { LegalLinks } from "@/components/LegalLinks";
import { LangSwitch } from "@/components/MemberLang";
import { MemberThemeProvider, ThemeSwitch } from "@/components/MemberTheme";
import { LEGAL } from "@/lib/legal-config";
import "./legal-print.css";

export interface LegalSection {
  title: string;
  paragraphs?: string[];
  items?: string[];
  table?: { head: string[]; rows: string[][] };
}

export interface LegalText {
  lang: "en" | "tr";
  heading: string;
  summary: string[];
  sections: LegalSection[];
}

const LABELS = {
  en: { effective: "Effective date", version: "Version", summary: "In short", contents: "Contents", print: "Print" },
  tr: { effective: "Yürürlük tarihi", version: "Sürüm", summary: "Kısaca", contents: "İçindekiler", print: "Yazdır" },
};

const BUTTON = "cursor-pointer rounded-full border px-3 py-1 text-xs font-semibold";

/**
 * US-174 / US-178: gizlilik ve koşul sayfalarının ortak düzeni. US-183: iki dil de HTML'dedir,
 * seçili olan ilk boyamadan itibaren görünür (member-mobile.css).
 */
export function LegalPage({ texts }: { texts: LegalText[] }) {
  return (
    <MemberThemeProvider>
      <main
        data-vsf-member="legal"
        className="min-h-screen bg-[#04060B] px-4 py-6 text-sm leading-relaxed text-slate-300"
      >
        <div className="mx-auto flex max-w-3xl flex-col gap-6">
          <div data-vsf="legal-bar" className="flex flex-wrap items-center justify-between gap-3 border-b border-[#1E293B] pb-4">
            <a href="/charts" aria-label="VSF Trade" className="inline-flex min-h-10 items-center">
              <VsfLogo className="text-xl" />
            </a>
            <div className="ml-auto flex flex-wrap items-center justify-end gap-2 print:hidden">
              <LangSwitch />
              <button type="button" onClick={() => window.print()} className={`${BUTTON} border-[#1E293B] text-slate-400`}>
                <span data-l="tr">{LABELS.tr.print}</span>
                <span data-l="en">{LABELS.en.print}</span>
              </button>
              <ThemeSwitch />
            </div>
          </div>

          {texts.map((text) => {
            const { lang } = text;
            const labels = LABELS[lang];
            return (
              <div key={lang} data-l={lang} lang={lang} className="flex flex-col gap-6">
                <header className="flex flex-col gap-1">
                  <h1 className="text-2xl font-extrabold tracking-tight text-white">{text.heading}</h1>
                  <p className="font-mono text-xs text-slate-400">
                    {labels.effective}: {LEGAL.effectiveDate[lang]} · {labels.version} {LEGAL.version}
                  </p>
                </header>

                <aside className="rounded-xl border border-emerald-500/40 bg-emerald-500/10 p-4">
                  <h2 className="mb-2 text-xs font-bold uppercase tracking-wider text-emerald-300">{labels.summary}</h2>
                  <ul className="list-disc space-y-1 pl-5">
                    {text.summary.map((item) => (
                      <li key={item}>{item}</li>
                    ))}
                  </ul>
                </aside>

                <nav aria-label={labels.contents} className="rounded-xl border border-[#1E293B] p-4">
                  <h2 className="mb-2 text-xs font-bold uppercase tracking-wider text-slate-400">{labels.contents}</h2>
                  <ol className="list-decimal space-y-1 pl-5">
                    {text.sections.map((section, i) => (
                      <li key={section.title}>
                        <a href={`#${lang}-s${i + 1}`} className="underline-offset-2 hover:underline">
                          {section.title}
                        </a>
                      </li>
                    ))}
                  </ol>
                </nav>

                <article className="flex flex-col gap-6">
                  {text.sections.map((section, i) => (
                    <section key={section.title} id={`${lang}-s${i + 1}`} className="flex scroll-mt-4 flex-col gap-2">
                      <h2 className="border-b border-[#1E293B] pb-1 text-base font-bold text-white">
                        {i + 1}. {section.title}
                      </h2>
                      {section.paragraphs?.map((p) => (
                        <p key={p}>{p}</p>
                      ))}
                      {section.items && (
                        <ul className="list-disc space-y-1 pl-5">
                          {section.items.map((item) => (
                            <li key={item}>{item}</li>
                          ))}
                        </ul>
                      )}
                      {section.table && (
                        <div className="overflow-x-auto">
                          <table className="w-full border-collapse text-left text-xs">
                            <thead>
                              <tr>
                                {section.table.head.map((cell) => (
                                  <th key={cell} className="border border-[#1E293B] p-2 font-semibold text-slate-100">
                                    {cell}
                                  </th>
                                ))}
                              </tr>
                            </thead>
                            <tbody>
                              {section.table.rows.map((row) => (
                                <tr key={row[0]}>
                                  {row.map((cell, c) => (
                                    <td
                                      key={c}
                                      className="border border-[#1E293B] p-2 align-top [overflow-wrap:anywhere]"
                                    >
                                      {cell}
                                    </td>
                                  ))}
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      )}
                    </section>
                  ))}
                </article>
              </div>
            );
          })}

          <footer className="border-t border-[#1E293B] pt-4 text-center text-[11px] text-slate-400 print:hidden">
            <LegalLinks />
          </footer>
        </div>
      </main>
    </MemberThemeProvider>
  );
}
