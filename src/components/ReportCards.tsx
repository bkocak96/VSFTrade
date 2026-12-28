"use client";

import * as React from "react";
import { ChevronRight, Download, ExternalLink } from "lucide-react";
import type { PhoneReportGroup, PhoneReportRow } from "@/components/PhoneReports";

/**
 * US-224 / US-231: Reports kartları; telefon ve geniş ekran ortaktır, telefonda (`phone`) yalnızca
 * ölçü değişir (dokunma alanı 44 px). Metinler ve bağlantılar MemberReports'ta hazırlanır.
 */

const LINK =
  "inline-flex h-10 items-center justify-center gap-2 rounded-lg border px-4 text-sm font-semibold focus-visible:outline-2 focus-visible:outline-emerald-400";
// `text-[#fff]`: açık tema `text-white` sınıfını koyu mürekkebe çevirir
const PRIMARY = `${LINK} border-emerald-600 bg-emerald-600 text-[#fff] hover:bg-emerald-500`;
const PLAIN = `${LINK} border-[#1E293B] text-slate-300 hover:border-slate-600`;
const ICON = "w-10 !px-0";
const NEW_TAB = { target: "_blank", rel: "noopener noreferrer" } as const;
const OWNER_VISIBLE = 3;

const name = (ticker: string, row: PhoneReportRow) => `${ticker} ${row.type} ${row.date}`.replace(/\s+/g, " ");

type LineProps = { ticker: string; row: PhoneReportRow; isEn: boolean; phone: boolean };

function DownloadLink({ ticker, row, isEn, phone }: LineProps) {
  const label = `${isEn ? "Download report" : "Raporu indir"}: ${name(ticker, row)}`;
  return (
    <a className={`${PLAIN} ${ICON} shrink-0 ${phone ? "!h-11 !w-11" : ""}`} href={row.downloadHref} download aria-label={label} title={label}>
      <Download aria-hidden="true" className="size-4" />
    </a>
  );
}

function ReportLine({ ticker, row, isEn, phone }: LineProps) {
  return (
    <li data-testid="report-row" className="flex items-center gap-3 border-t border-[#1E293B] py-2">
      <span className="flex min-w-0 flex-1 flex-wrap items-center gap-x-2 font-mono text-xs text-slate-300">
        {row.type && <span className="font-bold">{row.type}</span>}
        <span>{row.date}</span>
        {row.lang && <span>{row.lang}</span>}
        {row.published && (
          <span className="font-sans font-semibold text-emerald-300">{isEn ? "Published" : "Yayında"}</span>
        )}
      </span>
      <a
        className={`${PLAIN} ${phone ? "!h-11" : "!h-9"} shrink-0 !px-3 !text-xs`}
        href={row.openHref}
        aria-label={`${isEn ? "Open report" : "Raporu aç"}: ${name(ticker, row)}`}
        {...NEW_TAB}
      >
        <ExternalLink aria-hidden="true" className="size-3.5" />
        {isEn ? "Open" : "Aç"}
      </a>
      <DownloadLink ticker={ticker} row={row} isEn={isEn} phone={phone} />
    </li>
  );
}

function Older({ summary, phone, children }: { summary: string; phone: boolean; children: React.ReactNode }) {
  return (
    <details className="group mt-3">
      <summary className={`${phone ? "min-h-11" : ""} flex w-fit cursor-pointer list-none items-center gap-1 text-xs font-semibold text-slate-400 hover:text-slate-200 [&::-webkit-details-marker]:hidden`}>
        <ChevronRight aria-hidden="true" className="size-3.5 group-open:rotate-90" />
        {summary}
      </summary>
      <ul className="mt-2">{children}</ul>
    </details>
  );
}

type CardProps = { owner: boolean; isEn: boolean; phone: boolean };

function ReportCard({ group, owner, isEn, phone }: CardProps & { group: PhoneReportGroup }) {
  const { ticker, rows } = group;
  const [latest, ...older] = rows;
  const hidden = owner ? rows.slice(OWNER_VISIBLE) : older;
  const line = (row: PhoneReportRow) => (
    <ReportLine key={row.key} ticker={ticker} row={row} isEn={isEn} phone={phone} />
  );

  return (
    // başlık satırı kartın içinde; tema dosyalarındaki `article.rounded-xl` kuralı yoktur
    <article className={`min-w-0 self-start rounded-xl border border-[#1E293B] hover:border-emerald-500/40 ${phone ? "p-3" : "p-5"}`}>
      <header className="flex items-start justify-between gap-3">
        <h2 className="min-w-0">
          <span className="block truncate font-mono text-2xl font-bold tracking-tight text-slate-100">{ticker}</span>
          {owner && <span className="block text-[11px] font-medium text-slate-500">{group.category}</span>}
        </h2>
        {!owner && (
          <span className="rounded-md border border-[#1E293B] px-2 py-0.5 font-mono text-xs font-bold text-slate-400">1W</span>
        )}
      </header>

      {owner ? (
        <ul className="mt-3">{rows.slice(0, OWNER_VISIBLE).map(line)}</ul>
      ) : (
        <div data-testid="report-row" className="mt-4">
          <p className="flex flex-wrap items-center gap-x-2 text-xs text-slate-400">
            <span className="font-semibold text-emerald-300">{isEn ? "Latest" : "En yeni"}</span>
            <span className="font-mono">{latest.date}</span>
            {latest.lang && <span className="font-mono">{latest.lang}</span>}
          </p>
          <div className="mt-2 flex items-center gap-2">
            <a className={`${PRIMARY} min-w-0 flex-1 ${phone ? "!h-11" : ""}`} href={latest.openHref} {...NEW_TAB}>
              <ExternalLink aria-hidden="true" className="size-4" />
              {isEn ? "Open report" : "Raporu aç"}
            </a>
            <DownloadLink ticker={ticker} row={latest} isEn={isEn} phone={phone} />
          </div>
        </div>
      )}

      {hidden.length > 0 && (
        <Older
          phone={phone}
          summary={
            owner
              ? isEn ? `${hidden.length} more` : `${hidden.length} rapor daha`
              : isEn ? `Previous reports (${hidden.length})` : `Önceki raporlar (${hidden.length})`
          }
        >
          {hidden.map(line)}
        </Older>
      )}
    </article>
  );
}

export function ReportCards({ groups, ...props }: CardProps & { groups: PhoneReportGroup[] }) {
  const single = groups.length === 1;
  return (
    <div className={single ? "mx-auto w-full max-w-md" : "grid grid-cols-1 gap-4 md:grid-cols-2"}>
      {groups.map((group) => (
        <ReportCard key={group.key} group={group} {...props} />
      ))}
    </div>
  );
}
