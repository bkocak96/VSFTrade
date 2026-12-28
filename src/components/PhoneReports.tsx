"use client";

import * as React from "react";
import { FileText } from "lucide-react";

/**
 * US-214 / US-231: Reports satır tipleri (metinler ve bağlantılar MemberReports'ta hazırlanır) ve
 * telefonun boş durumu. Kartlar telefonda da ReportCards'tır.
 */

export interface PhoneReportRow {
  key: string;
  /** sahipte "TA · 1W"; üyede boş */
  type: string;
  date: string;
  /** seçili dilde dosya yoksa mevcut dil */
  lang: string;
  published: boolean;
  openHref: string;
  downloadHref: string;
}

export interface PhoneReportGroup {
  key: string;
  ticker: string;
  category: string;
  rows: PhoneReportRow[];
}

export function PhoneReportsEmpty({ isEn }: { isEn: boolean }) {
  return (
    <div className="flex flex-col items-center gap-2 px-3 py-12 text-center">
      <FileText aria-hidden="true" className="size-10 text-slate-500 opacity-50" />
      <p className="text-sm text-slate-300">{isEn ? "No reports published yet." : "Henüz yayınlanmış rapor yok."}</p>
      <p className="text-xs text-slate-400">
        {isEn ? "New reports will appear here once published." : "Yeni raporlar yayınlandığında burada görünür."}
      </p>
    </div>
  );
}
