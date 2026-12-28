"use client";

/** US-218 3.3: kopya portföy. Değişiklikleri yalnız kullanıcı yapar; gerçek portföye yazılmaz. */
import * as React from "react";
import { MAX_SCENARIOS } from "@/lib/risk-config";
import { computeMirror, type Market } from "@/lib/risk-math";
import { BTN, BTN_OFF, CARD, FIELD, INSET, MoneyInput, RANGE, SectionTitle, toPositions, type RiskUi } from "./shared";
import { CASH_REFS, chartSymbolRef, selectableSymbols, type AssetRef, type ChartSymbol, type Holding } from "./use-risk-data";

interface Scenario {
  name: string;
  items: Holding[];
}

function readScenarios(key: string): Scenario[] {
  try {
    const list = JSON.parse(localStorage.getItem(key) ?? "[]");
    return Array.isArray(list) ? list.filter((s) => s?.name && Array.isArray(s.items)).slice(0, MAX_SCENARIOS) : [];
  } catch {
    return [];
  }
}

export function AssetSelect({
  symbols,
  value,
  onChange,
  exclude,
  isEn,
}: {
  symbols: ChartSymbol[];
  value: string;
  onChange: (ref: AssetRef | null) => void;
  exclude?: Set<string>;
  isEn: boolean;
}) {
  const options = React.useMemo(
    () => [...CASH_REFS, ...selectableSymbols(symbols).map(chartSymbolRef)].filter((r) => !exclude?.has(r.key)),
    [symbols, exclude]
  );
  return (
    <select
      aria-label={isEn ? "Asset" : "Varlık"}
      value={value}
      onChange={(e) => onChange(options.find((o) => o.key === e.target.value) ?? null)}
      className={FIELD}
    >
      <option value="">{isEn ? "Choose an asset" : "Varlık seçin"}</option>
      {options.map((o) => (
        <option key={o.key} value={o.key}>
          {o.isCash ? `${o.label} (${isEn ? "cash" : "nakit"})` : o.label}
        </option>
      ))}
    </select>
  );
}

export function WhatIf({
  market,
  holdings,
  symbols,
  storageKey,
  onRefsChange,
  ui,
}: {
  market: Market;
  holdings: Holding[];
  symbols: ChartSymbol[];
  storageKey: string;
  /** Kopyaya giren yeni varlıkların serileri yüklensin diye. */
  onRefsChange: (refs: AssetRef[]) => void;
  ui: RiskUi;
}) {
  const { isEn, pct, money, hide } = ui;
  const [copy, setCopy] = React.useState<Holding[]>(() => holdings.map((h) => ({ ...h })));
  const [scenarios, setScenarios] = React.useState<Scenario[]>(() => readScenarios(storageKey));
  const [name, setName] = React.useState("");

  React.useEffect(() => {
    onRefsChange(copy.map((c) => c.ref));
  }, [copy, onRefsChange]);

  const before = React.useMemo(() => computeMirror(market, toPositions(holdings)), [market, holdings]);
  const after = React.useMemo(() => computeMirror(market, toPositions(copy)), [market, copy]);
  const loading = copy.some((c) => !market.assets.has(c.ref.key));
  const total = copy.reduce((s, c) => s + c.valueUsd, 0);
  const used = React.useMemo(() => new Set(copy.map((c) => c.ref.key)), [copy]);

  const setValue = (key: string, valueUsd: number) =>
    setCopy((prev) => prev.map((c) => (c.ref.key === key ? { ...c, valueUsd } : c)));

  /** Toplam sabit kalır; diğerleri kendi oranlarını koruyarak ölçeklenir. */
  const setWeight = (key: string, weight: number) =>
    setCopy((prev) => {
      const sum = prev.reduce((s, c) => s + c.valueUsd, 0);
      const current = prev.find((c) => c.ref.key === key)!.valueUsd;
      const others = sum - current;
      if (sum <= 0 || others <= 0) return prev;
      const factor = (sum * (1 - weight)) / others;
      return prev.map((c) => ({ ...c, valueUsd: c.ref.key === key ? sum * weight : c.valueUsd * factor }));
    });

  const persist = (next: Scenario[]) => {
    setScenarios(next);
    try {
      localStorage.setItem(storageKey, JSON.stringify(next));
    } catch {
      // Tarayıcı deposu kapalıysa senaryo yalnızca bu oturumda kalır
    }
  };
  const trimmed = name.trim();
  const full = scenarios.length >= MAX_SCENARIOS && !scenarios.some((s) => s.name === trimmed);
  const save = () => {
    if (!trimmed || full) return;
    persist([...scenarios.filter((s) => s.name !== trimmed), { name: trimmed, items: copy }]);
    setName("");
  };

  const dec = (v: number | null) =>
    v === null ? "—" : v.toLocaleString(isEn ? "en-US" : "tr-TR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const rows: Array<[string, number | null, number | null, (v: number | null) => string]> = [
    [isEn ? "Largest asset share" : "En büyük varlık payı", before.largest?.share ?? 0, after.largest?.share ?? 0, (v) => pct(v)],
    [isEn ? "Top three share" : "İlk üç payı", before.top3.share, after.top3.share, (v) => pct(v)],
    [isEn ? "Cash share" : "Nakit payı", before.cashShare, after.cashShare, (v) => pct(v)],
    [isEn ? "Volatility (annual)" : "Yıllık oynaklık", before.volatility, after.volatility, (v) => pct(v)],
    [isEn ? "Largest drawdown" : "En büyük düşüş", before.drawdown, after.drawdown, (v) => pct(v)],
    [isEn ? "Beta to BTC falls" : "BTC düşüş betası", before.beta, after.beta, dec],
    [isEn ? "Average correlation" : "Ortalama korelasyon", before.correlation, after.correlation, dec],
    [isEn ? "Short-history share" : "Kısa geçmişli pay", before.shortShare, after.shortShare, (v) => pct(v)],
    [isEn ? "Data coverage" : "Veri kapsamı", before.coverage, after.coverage, (v) => pct(v)],
  ];

  return (
    <div className="space-y-4">
      <section className={CARD}>
        <SectionTitle
          note={
            isEn
              ? "This is a copy. Your real portfolio is not changed. Arrows show only the direction of change."
              : "Bu bir kopyadır, gerçek portföy değişmez. Oklar yalnızca değişimin yönünü gösterir."
          }
        >
          {isEn ? "Before / after" : "Önce / sonra"}
        </SectionTitle>
        <p className="mb-2 text-xs text-zinc-400">
          {isEn ? "Total" : "Toplam"}: <span className="font-mono">{money(before.totalUsd)}</span> → <span className="font-mono">{money(total)}</span>
          {loading && <span className="ml-2" role="status">{isEn ? "Loading price data…" : "Fiyat verisi yükleniyor…"}</span>}
        </p>
        <div className="grid grid-cols-[minmax(0,1fr)_auto_auto] gap-x-3 text-xs sm:gap-x-8">
          <span className="pb-1 text-[11px] uppercase text-zinc-500">{isEn ? "Indicator" : "Gösterge"}</span>
          <span className="pb-1 text-right text-[11px] uppercase text-zinc-500">{isEn ? "Before" : "Önce"}</span>
          <span className="pb-1 text-right text-[11px] uppercase text-zinc-500">{isEn ? "After" : "Sonra"}</span>
          {rows.map(([title, a, b, fmt]) => {
            const diff = a !== null && b !== null && fmt(a) !== fmt(b) ? Math.sign(b - a) : 0;
            const tone = diff > 0 ? "text-blue-300" : diff < 0 ? "text-violet-300" : "text-zinc-200";
            return (
              <React.Fragment key={title}>
                <span className="border-t border-zinc-800 py-1.5 text-zinc-300">{title}</span>
                <span className="border-t border-zinc-800 py-1.5 text-right font-mono text-zinc-300">{fmt(a)}</span>
                <span className={`border-t border-zinc-800 py-1.5 text-right font-mono font-bold ${tone}`}>
                  {diff > 0 ? "↑ " : diff < 0 ? "↓ " : ""}
                  {fmt(b)}
                </span>
              </React.Fragment>
            );
          })}
        </div>
      </section>

      <section className={CARD}>
        <SectionTitle
          note={
            isEn
              ? "The slider shifts weight while the total stays the same. The amount field changes the total."
              : "Kaydırıcı toplamı sabit tutarak ağırlığı kaydırır. Tutar alanı toplamı değiştirir."
          }
        >
          {isEn ? "Copy portfolio" : "Kopya portföy"}
        </SectionTitle>
        <ul className="space-y-2">
          {copy.map((c) => {
            const weight = total > 0 ? c.valueUsd / total : 0;
            const amountLabel = `${c.ref.label} ${isEn ? "amount" : "tutarı"} (${ui.currency})`;
            return (
              <li key={c.ref.key} className={`${INSET} grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2 sm:grid-cols-[9rem_minmax(0,1fr)_10rem_auto]`}>
                <span className="font-mono text-xs font-bold text-zinc-200">
                  {c.ref.label} · {pct(weight)}
                </span>
                <input
                  type="range"
                  min={0}
                  max={99}
                  step={1}
                  aria-label={`${c.ref.label} ${isEn ? "weight" : "ağırlığı"}`}
                  value={Math.round(weight * 100)}
                  disabled={total - c.valueUsd <= 0}
                  onChange={(e) => setWeight(c.ref.key, Number(e.target.value) / 100)}
                  className={`${RANGE} col-span-2 sm:col-span-1`}
                />
                <span className="col-span-2 min-w-0 sm:col-span-1">
                  {hide ? (
                    <span className="font-mono text-xs text-zinc-500">{money(c.valueUsd)}</span>
                  ) : (
                    <MoneyInput usd={c.valueUsd} rate={ui.rate} label={amountLabel} onChange={(v) => setValue(c.ref.key, v ?? 0)} />
                  )}
                </span>
                <button type="button" onClick={() => setCopy((prev) => prev.filter((x) => x.ref.key !== c.ref.key))} className={`${BTN} ${BTN_OFF} col-start-2 row-start-1 sm:col-start-auto sm:row-start-auto`} aria-label={`${c.ref.label}: ${isEn ? "take out of copy" : "kopyadan çıkar"}`}>
                  ✕
                </button>
              </li>
            );
          })}
        </ul>
        <div className="mt-3 flex flex-col gap-2 sm:flex-row">
          <div className="min-w-0 sm:w-64">
            <AssetSelect symbols={symbols} value="" exclude={used} isEn={isEn} onChange={(ref) => ref && setCopy((prev) => [...prev, { ref, valueUsd: 0 }])} />
          </div>
          <button type="button" onClick={() => setCopy(holdings.map((h) => ({ ...h })))} className={`${BTN} ${BTN_OFF}`}>
            {isEn ? "Reset the copy" : "Kopyayı sıfırla"}
          </button>
        </div>
        {hide && (
          <p className="mt-2 text-[11px] text-zinc-500">
            {isEn ? "Show balances to type amounts." : "Tutar yazmak için bakiyeleri gösterin."}
          </p>
        )}
      </section>

      <section className={CARD}>
        <SectionTitle
          note={
            isEn
              ? `Up to ${MAX_SCENARIOS} scenarios are kept in this browser.`
              : `Bu tarayıcıda en çok ${MAX_SCENARIOS} senaryo saklanır.`
          }
        >
          {isEn ? "Saved scenarios" : "Kayıtlı senaryolar"}
        </SectionTitle>
        <form
          className="flex flex-col gap-2 sm:flex-row"
          onSubmit={(e) => {
            e.preventDefault();
            save();
          }}
        >
          <input value={name} onChange={(e) => setName(e.target.value)} maxLength={40} aria-label={isEn ? "Scenario name" : "Senaryo adı"} placeholder={isEn ? "Scenario name" : "Senaryo adı"} className={`${FIELD} sm:w-64`} />
          <button type="submit" disabled={!trimmed || full} className={`${BTN} ${BTN_OFF}`}>
            {isEn ? "Save scenario" : "Senaryoyu sakla"}
          </button>
        </form>
        <ul className="mt-2 space-y-2">
          {scenarios.map((s) => (
            <li key={s.name} className="flex flex-wrap items-center gap-2">
              <button type="button" onClick={() => setCopy(s.items.map((i) => ({ ...i })))} className={`${BTN} ${BTN_OFF} min-w-0 max-w-full`}>
                <span className="truncate">{s.name}</span>
              </button>
              <button type="button" onClick={() => persist(scenarios.filter((x) => x.name !== s.name))} className={`${BTN} ${BTN_OFF}`} aria-label={`${s.name}: ${isEn ? "delete" : "sil"}`}>
                ✕
              </button>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
