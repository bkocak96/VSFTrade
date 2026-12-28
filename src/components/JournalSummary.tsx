"use client";

import * as React from "react";

/** US-224: journal'ın tek satırlık özeti (masaüstü). Telefon kendi sayaç şeridini korur. */
export interface JournalSummaryItem {
  label: string;
  value: number;
  /** verilirse tıklanabilir filtredir */
  filter?: { pressed: boolean; toggle: () => void; title: string; tone: "emerald" | "amber" };
}

const PRESSED = {
  emerald: "border-emerald-500/50 bg-emerald-500/15 text-emerald-300",
  amber: "border-amber-500/50 bg-amber-500/15 text-amber-300",
};

export function JournalSummary({ items }: { items: JournalSummaryItem[] }) {
  return (
    <div data-testid="journal-summary" className="flex min-h-9 flex-wrap items-center gap-x-1 text-xs">
      {items.map(({ label, value, filter }, index) => {
        const content = (
          <>
            <span className={filter?.pressed ? "" : "text-slate-400"}>{label}</span>
            <span className={`font-mono text-sm font-bold ${filter?.pressed ? "" : "text-slate-200"}`}>{value}</span>
          </>
        );
        return (
          <React.Fragment key={label}>
            {index > 0 && <span aria-hidden="true" className="text-slate-500">·</span>}
            {filter ? (
              <button
                type="button"
                onClick={filter.toggle}
                aria-pressed={filter.pressed}
                title={filter.title}
                className={`inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-lg border px-2.5 focus-visible:outline-2 focus-visible:outline-emerald-400 ${
                  filter.pressed ? PRESSED[filter.tone] : "border-transparent hover:border-slate-700"
                }`}
              >
                {content}
              </button>
            ) : (
              <span className="inline-flex h-9 items-center gap-1.5 px-2.5">{content}</span>
            )}
          </React.Fragment>
        );
      })}
    </div>
  );
}
