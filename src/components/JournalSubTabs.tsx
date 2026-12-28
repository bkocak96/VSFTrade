"use client";

import { useLanguage } from "@/lib/i18n";

export type JournalSubTab = "technical" | "fundamental";

/** Trading Journal'ın iki alt sekmesi (ana kabuk ve üye sayfası ortak). */
export function JournalSubTabs({
  value,
  onChange,
}: {
  value: JournalSubTab;
  onChange: (tab: JournalSubTab) => void;
}) {
  const { isEn } = useLanguage();
  return (
    <div data-vsf="journal-subtabs" className="mb-6 flex justify-center border-b border-[#1E293B]/80 pb-5">
      <div
        role="tablist"
        aria-label={
          isEn ? "Trading Journal Tabs" : "İşlem Günlüğü Sekmeleri"
        }
        className="h-auto flex flex-wrap items-center justify-center gap-1 rounded-full border border-[#1E293B] bg-[#070A12]/95 p-1.5 shadow-2xl backdrop-blur-md"
      >
        <button
          type="button"
          role="tab"
          aria-selected={value === "technical"}
          onClick={() => onChange("technical")}
          className={`rounded-full px-5 py-2 text-xs sm:text-sm font-medium transition-all cursor-pointer border ${
            value === "technical"
              ? "border-emerald-500/60 bg-emerald-500/15 text-emerald-300 shadow-[0_0_20px_rgba(16,185,129,0.2)]"
              : "border-transparent text-slate-400 hover:text-slate-200"
          }`}
        >
          {isEn ? "Technical Analysis" : "Teknik Analiz"}
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={value === "fundamental"}
          onClick={() => onChange("fundamental")}
          className={`rounded-full px-5 py-2 text-xs sm:text-sm font-medium transition-all cursor-pointer border ${
            value === "fundamental"
              ? "border-emerald-500/60 bg-emerald-500/15 text-emerald-300 shadow-[0_0_20px_rgba(16,185,129,0.2)]"
              : "border-transparent text-slate-400 hover:text-slate-200"
          }`}
        >
          {isEn ? "Fundamental & On-Chain" : "Temel & On-Chain"}
        </button>
      </div>
    </div>
  );
}
