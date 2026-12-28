"use client";

/** US-218 3.2: geçmiş dönem ve kullanıcının kurduğu şoklar. */
import * as React from "react";
import { SHOCK_SCENARIOS } from "@/lib/risk-config";
import { betaChange, computeShock, historicalChange, isShortHistory, type Market } from "@/lib/risk-math";
import { BTN, BTN_OFF, BTN_ON, CARD, FIELD, INSET, RANGE, SectionTitle, toPositions, trSuffix, type RiskUi } from "./shared";
import type { Holding } from "./use-risk-data";

export function ShockScenarios({
  market,
  holdings,
  ui,
}: {
  market: Market;
  holdings: Holding[];
  ui: RiskUi;
}) {
  const { isEn, pct, signedPct, money } = ui;
  const [mode, setMode] = React.useState<string>(SHOCK_SCENARIOS[0].id);
  const [estimate, setEstimate] = React.useState(false);
  const [btcShock, setBtcShock] = React.useState(-30);
  const [manual, setManual] = React.useState<Record<string, string>>({});

  const scenario = SHOCK_SCENARIOS.find((s) => s.id === mode) ?? null;
  const btcChange = scenario ? historicalChange(market, "BTC", scenario.start, scenario.end) : btcShock / 100;

  // Elle girilen değerler her senaryo için ayrı tutulur
  const manualKey = (key: string) => `${mode}:${key}`;
  const manualValue = (key: string): number | null => {
    const text = manual[manualKey(key)];
    if (text === undefined || text.trim() === "") return null;
    const v = Number(text);
    return Number.isFinite(v) ? Math.min(1000, Math.max(-100, v)) / 100 : null;
  };
  const estimated = new Set<string>();
  const changeOf = (key: string): number | null => {
    if (scenario) {
      const real = historicalChange(market, key, scenario.start, scenario.end);
      if (real !== null) return real;
      const typed = manualValue(key);
      if (typed !== null) return typed;
      if (!estimate || btcChange === null) return null;
      const guess = betaChange(market, key, btcChange);
      if (guess !== null) estimated.add(key);
      return guess;
    }
    const own = manualValue(key);
    if (own !== null) return own;
    return betaChange(market, key, btcShock / 100);
  };
  const result = computeShock(toPositions(holdings), changeOf);
  const label = (key: string) => holdings.find((h) => h.ref.key === key)?.ref.label ?? key;
  const hasGaps = !!scenario && holdings.some((h) => historicalChange(market, h.ref.key, scenario.start, scenario.end) === null);

  return (
    <div className="space-y-4">
      <section className={CARD}>
        <SectionTitle
          note={
            isEn
              ? "What the listed period, or a shock you set yourself, would mean for today's holdings. This is not a forecast."
              : "Listedeki dönemin veya kendi kurduğunuz şokun bugünkü varlıklara etkisi. Tahmin değildir."
          }
        >
          {isEn ? "Shock scenarios" : "Şok senaryoları"}
        </SectionTitle>
        <div className="flex flex-wrap gap-2">
          {SHOCK_SCENARIOS.map((s) => (
            <button key={s.id} type="button" aria-pressed={mode === s.id} onClick={() => setMode(s.id)} className={`${BTN} ${mode === s.id ? BTN_ON : BTN_OFF}`}>
              {isEn ? s.en : s.tr}
            </button>
          ))}
          <button type="button" aria-pressed={!scenario} onClick={() => setMode("custom")} className={`${BTN} ${!scenario ? BTN_ON : BTN_OFF}`}>
            {isEn ? "Your own shock" : "Kendi şokun"}
          </button>
        </div>

        {scenario ? (
          <div className="mt-3 space-y-2">
            <p className="text-xs text-zinc-300">
              {isEn ? "Data range" : "Veri aralığı"}: <span className="font-mono">{scenario.start} → {scenario.end}</span>
              {" · "}BTC {isEn ? "close to close" : "kapanıştan kapanışa"}: <span className="font-mono font-bold">{signedPct(btcChange)}</span>
            </p>
            {hasGaps && (
              <label className="flex min-h-10 cursor-pointer items-center gap-2.5 text-xs text-zinc-300">
                <input type="checkbox" checked={estimate} onChange={(e) => setEstimate(e.target.checked)} className="size-5 shrink-0 accent-[#1ECB85]" />
                <span>
                  {isEn
                    ? "Estimate assets with no data for this period from their BTC sensitivity (estimate, not real data; not done for under 1 year of history)"
                    : "Bu dönemde verisi olmayan varlıkları BTC duyarlılığıyla tahmin et (tahmindir, gerçek veri değil; 1 yıldan kısa geçmişlide yapılmaz)"}
                </span>
              </label>
            )}
          </div>
        ) : (
          <div className="mt-3">
            <label className="block text-xs text-zinc-300" htmlFor="tmk2-btc-shock">
              BTC: <span className="font-mono font-bold">{signedPct(btcShock / 100)}</span>
            </label>
            <input id="tmk2-btc-shock" type="range" min={-90} max={100} step={5} value={btcShock} onChange={(e) => setBtcShock(Number(e.target.value))} className={RANGE} />
            <p className="text-[11px] text-zinc-500">
              {isEn
                ? "Other assets follow BTC by their past sensitivity (estimate). Cash is held unchanged. No estimate is made for assets with under 1 year of history. Type a value on any row to set it yourself."
                : "Diğer varlıklar BTC'yi geçmiş duyarlılıklarıyla izler (tahmin). Nakit değişmez kabul edilir. 1 yıldan kısa geçmişli varlıkta tahmin yapılmaz. Herhangi bir satıra değer yazarak kendiniz belirleyebilirsiniz."}
            </p>
            {Object.keys(manual).some((k) => k.startsWith("custom:")) && (
              <button type="button" onClick={() => setManual((prev) => Object.fromEntries(Object.entries(prev).filter(([k]) => !k.startsWith("custom:"))))} className={`${BTN} ${BTN_OFF} mt-2`}>
                {isEn ? "Clear manual values" : "Elle girilenleri temizle"}
              </button>
            )}
          </div>
        )}
      </section>

      <section className={CARD}>
        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 xl:grid-cols-4">
          {[
            [isEn ? "Value before" : "Önceki değer", money(result.beforeUsd)],
            [isEn ? "Value after" : "Sonraki değer", result.change === null ? "—" : money(result.afterUsd)],
            [isEn ? "Change" : "Değişim", signedPct(result.change)],
            [isEn ? "Rise needed to return" : "Eski değere dönmek için gereken", result.recovery === null ? "—" : pct(result.recovery)],
          ].map(([title, value]) => (
            <div key={title} className={INSET}>
              <div className="text-xs text-zinc-400">{title}</div>
              <div className="break-words font-mono text-xl font-bold text-zinc-100">{value}</div>
            </div>
          ))}
        </div>
        <p className="mt-2 text-xs text-zinc-400">
          {isEn
            ? `These figures cover ${pct(result.coverage)} of the portfolio; the rest has no result and is not counted as unchanged.`
            : `Bu rakamlar portföyün ${pct(result.coverage)}${trSuffix(result.coverage, true)} kapsar; kalanı için sonuç yoktur ve değişmemiş sayılmaz.`}
        </p>

        <ul className="mt-3">
          <li className="grid grid-cols-3 gap-2 pb-1 text-[11px] uppercase text-zinc-500">
            <span>{isEn ? "Asset" : "Varlık"}</span>
            <span className="text-right">{isEn ? "Change" : "Değişim"}</span>
            <span className="text-right">{isEn ? "Effect on total" : "Toplama katkı"}</span>
          </li>
          {result.rows.map((row) => (
            <li key={row.key} className="grid grid-cols-3 items-center gap-2 border-t border-zinc-800 py-1.5 text-xs">
              <span className="min-w-0">
                <span className="block truncate font-mono font-bold text-zinc-200">{label(row.key)}</span>
                <span className="block text-[11px] text-zinc-500">{money(row.valueUsd)}</span>
              </span>
              <span className="min-w-0 text-right font-mono text-zinc-200">
                {scenario && !(isShortHistory(market, row.key) && historicalChange(market, row.key, scenario.start, scenario.end) === null) ? (
                  row.change === null ? (
                    <span className="text-zinc-500">{isEn ? "no data" : "veri yok"}</span>
                  ) : (
                    <>
                      {signedPct(row.change)}
                      {estimated.has(row.key) && <span className="block text-[11px] text-amber-300">{isEn ? "estimate" : "tahmin"}</span>}
                    </>
                  )
                ) : (
                  <input
                    type="number"
                    inputMode="decimal"
                    min={-100}
                    max={1000}
                    aria-label={`${label(row.key)} ${isEn ? "change %" : "değişim %"}`}
                    value={manual[manualKey(row.key)] ?? ""}
                    placeholder={row.change === null ? (isEn ? "no data" : "veri yok") : String(Math.round(row.change * 100))}
                    onChange={(e) => setManual((prev) => ({ ...prev, [manualKey(row.key)]: e.target.value }))}
                    className={`${FIELD} text-right`}
                  />
                )}
              </span>
              <span className="text-right font-mono text-zinc-300">
                {row.contribution === null ? "—" : signedPct(row.contribution)}
              </span>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
