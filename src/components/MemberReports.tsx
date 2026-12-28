"use client";

import * as React from "react";
import { PhoneReportsEmpty, type PhoneReportGroup } from "@/components/PhoneReports";
import { ReportCards } from "@/components/ReportCards";
import { useLanguage } from "@/lib/i18n";
import { usePhoneLayout } from "@/lib/use-phone-layout";

/**
 * US-214: Reports sayfasının salt okunur listesi. Üye yayındaki 1W kripto raporlarını, sahip
 * bütün TA/FA raporlarını görür; hangisinin döneceğine kapı karar verir.
 */

interface Report {
  /** yalnızca sahip listesinde */
  id?: string;
  lang?: "tr" | "en" | null;
  published?: boolean;
  mode?: "trading" | "investing" | null;
  ticker: string;
  reportType: "TA" | "FA";
  category: string;
  date: string | null;
  timeframe: string | null;
}

interface Row {
  key: string;
  report: Report;
  /** dile göre dosya; üyede iki dil de her zaman vardır */
  files: Partial<Record<"tr" | "en" | "any", Report>>;
}

const FIELD =
  "h-10 min-w-0 rounded-lg border border-[#1E293B] bg-[#070A12] px-3 text-sm text-slate-200 placeholder:text-slate-500";

/** Varlık → satırlar; en yeni rapor ve en yeni raporu olan varlık önde. */
function groupReports(reports: Report[]) {
  const rows = new Map<string, Row>();
  for (const r of reports) {
    const key = [r.category, r.ticker, r.reportType, r.date ?? r.id, r.timeframe, r.mode].join("|");
    const row = rows.get(key) ?? { key, report: r, files: {} };
    row.files[r.lang ?? "any"] = r;
    if (r.published) row.report = { ...row.report, published: true };
    rows.set(key, row);
  }
  const groups = new Map<string, { key: string; ticker: string; category: string; rows: Row[] }>();
  const sorted = [...rows.values()].sort(
    (a, b) =>
      (b.report.date ?? "").localeCompare(a.report.date ?? "") || a.report.ticker.localeCompare(b.report.ticker)
  );
  for (const row of sorted) {
    const { ticker, category } = row.report;
    const key = `${category}|${ticker}`;
    const group = groups.get(key) ?? { key, ticker, category, rows: [] };
    group.rows.push(row);
    groups.set(key, group);
  }
  return [...groups.values()];
}

/** "22 Ara 2026" / "Dec 22, 2026"; UTC olarak okunup yazılır, gün kaymaz. */
function formatDate(date: string | null, isEn: boolean) {
  const time = date ? Date.parse(`${date}T00:00:00Z`) : NaN;
  if (!Number.isFinite(time)) return date ?? "—";
  return new Date(time).toLocaleDateString(isEn ? "en-US" : "tr-TR", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });
}

export function MemberReports({ owner }: { owner: boolean }) {
  const { isEn } = useLanguage();
  const phone = usePhoneLayout();
  const [reports, setReports] = React.useState<Report[] | null>(null);
  const [failed, setFailed] = React.useState(false);
  const [type, setType] = React.useState("");
  const [category, setCategory] = React.useState("");
  const [search, setSearch] = React.useState("");

  React.useEffect(() => {
    let cancelled = false;
    fetch("/api/reports", { cache: "no-store" })
      .then(async (res) => {
        if (!res.ok) throw new Error(String(res.status));
        const data = await res.json();
        if (!cancelled) setReports(data.reports);
      })
      .catch(() => {
        if (!cancelled) setFailed(true);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const categories = React.useMemo(() => [...new Set((reports ?? []).map((r) => r.category))].sort(), [reports]);
  const groups = React.useMemo(() => {
    const query = search.trim().toUpperCase();
    return groupReports(
      (reports ?? []).filter(
        (r) =>
          (!type || r.reportType === type) &&
          (!category || r.category === category) &&
          (!query || r.ticker.includes(query))
      )
    );
  }, [reports, type, category, search]);

  const lang = isEn ? "en" : "tr";
  const href = (file: Report, download: boolean) => {
    const params = new URLSearchParams(
      file.id ? { id: file.id } : { ticker: file.ticker, date: file.date ?? "", lang }
    );
    if (download) params.set("download", "1");
    return `/api/reports/file?${params}`;
  };
  /** Seçili dildeki dosya; sahipte yoksa mevcut olan. */
  const pick = ({ report, files }: Row) => files[lang] ?? files.any ?? files.en ?? files.tr ?? report;
  const typeLabel = (report: Report) =>
    [
      owner ? report.reportType : null,
      report.timeframe,
      owner && report.mode === "trading" ? "Trading" : null,
    ]
      .filter(Boolean)
      .join(" · ");
  const cardGroups = (): PhoneReportGroup[] =>
    groups.map((group) => ({
      ...group,
      rows: group.rows.map((row) => {
        const file = pick(row);
        return {
          key: row.key,
          type: owner ? typeLabel(row.report) : "",
          date: formatDate(row.report.date, isEn),
          lang: file.lang && file.lang !== lang ? file.lang.toUpperCase() : "",
          published: owner && row.report.published === true,
          openHref: href(file, false),
          downloadHref: href(file, true),
        };
      }),
    }));
  const count = groups.reduce((sum, group) => sum + group.rows.length, 0);
  /** Telefonda etiket görünür, yerel seçim üstünde saydam durur (US-212 `selwrap`). */
  const select = (label: string, value: string, onChange: (value: string) => void, options: Array<[string, string]>) => (
    <span data-vsf="selwrap" className={phone ? "min-w-0 flex-1 justify-center rounded-lg text-slate-300" : undefined}>
      {phone && (
        <span aria-hidden="true" className="truncate">
          {options.find(([id]) => id === value)?.[1]} ▾
        </span>
      )}
      <select aria-label={label} className={FIELD} value={value} onChange={(e) => onChange(e.target.value)}>
        {options.map(([id, text]) => (
          <option key={id} value={id}>{text}</option>
        ))}
      </select>
    </span>
  );
  const note = (text: string) => <p className="py-10 text-center text-sm text-slate-400">{text}</p>;

  return (
    <section data-testid="member-reports" className={`mx-auto flex w-full flex-col ${phone ? "max-w-3xl gap-2.5 md:gap-3" : "max-w-5xl gap-5 py-2"}`}>
      {/* US-224: başlık her genişlikte; telefondaki boyutlar korunur */}
      <header>
        <h1 className={`font-bold text-slate-200 ${phone ? "text-lg" : "text-2xl tracking-tight"}`}>{isEn ? "Reports" : "Raporlar"}</h1>
        <p className={`text-slate-400 ${phone ? "truncate text-xs" : "mt-1 text-sm"}`}>
          {!owner
            ? isEn ? "Weekly (1W) crypto technical analysis" : "Haftalık (1W) kripto teknik analizleri"
            : reports
              ? isEn ? `${count} ${count === 1 ? "report" : "reports"}` : `${count} rapor`
              : "\u00a0"}
        </p>
      </header>

      {owner && (
        <div className="flex flex-wrap gap-2">
          {select(isEn ? "Report type" : "Rapor türü", type, setType, [
            ["", isEn ? "All types" : "Tüm türler"],
            ["TA", "TA"],
            ["FA", "FA"],
          ])}
          {select(isEn ? "Category" : "Kategori", category, setCategory, [
            ["", isEn ? "All categories" : "Tüm kategoriler"],
            ...categories.map((c): [string, string] => [c, c]),
          ])}
          <input
            type="search"
            aria-label={isEn ? "Search ticker" : "Ticker ara"}
            placeholder={isEn ? "Search ticker" : "Ticker ara"}
            className={`${FIELD} flex-1 ${phone ? "basis-full placeholder:text-sm" : "basis-32"}`}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
      )}

      {failed
        ? note(isEn ? "Reports could not be loaded." : "Raporlar yüklenemedi.")
        : !reports
          ? note(isEn ? "Loading..." : "Yükleniyor...")
          : reports.length === 0 && !owner
            ? phone ? <PhoneReportsEmpty isEn={isEn} /> : note(isEn ? "No reports published yet." : "Henüz yayınlanmış rapor yok.")
            : groups.length === 0
              ? note(isEn ? "No matching reports." : "Eşleşen rapor yok.")
              : <ReportCards groups={cardGroups()} owner={owner} isEn={isEn} phone={phone} />}

      <p className="text-center text-[11px] text-slate-400">
        {isEn
          ? "Reports are analytical content, not investment advice."
          : "Raporlar analitik içeriktir, yatırım tavsiyesi değildir."}
      </p>
    </section>
  );
}
