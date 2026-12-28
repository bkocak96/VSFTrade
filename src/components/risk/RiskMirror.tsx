"use client";

/** US-218 3.1: Risk Aynası. Durumu ve olası etkisini anlatır, yönlendirme yapmaz. */
import * as React from "react";
import { ILLUSTRATIVE_DROP, RISK_THRESHOLDS, RISK_WINDOWS } from "@/lib/risk-config";
import { computeMirror, type Market, type MirrorResult } from "@/lib/risk-math";
import { CARD, INSET, SectionTitle, toPositions, trSuffix, type RiskUi } from "./shared";
import type { Holding } from "./use-risk-data";

type Level = "info" | "warn" | "high";
interface Warning {
  id: string;
  level: Level;
  title: string;
  text: string;
  rule?: string;
}

const LEVEL_STYLE: Record<Level, { box: string; tag: string; tr: string; en: string }> = {
  info: { box: "border-blue-500/45 bg-blue-500/10", tag: "text-blue-300", tr: "Bilgi", en: "Info" },
  warn: { box: "border-amber-500/45 bg-amber-500/10", tag: "text-amber-300", tr: "Dikkat", en: "Caution" },
  high: { box: "border-rose-500/45 bg-rose-500/10", tag: "text-rose-300", tr: "Yüksek", en: "High" },
};

function levelOf(value: number | null, t: { warn: number; high?: number }): Level | null {
  if (value === null || value < t.warn - 1e-9) return null;
  return t.high !== undefined && value >= t.high - 1e-9 ? "high" : "warn";
}

function buildWarnings(m: MirrorResult, label: (key: string) => string, ui: RiskUi): Warning[] {
  const { isEn, pct } = ui;
  const out: Warning[] = [];
  const rule = (t: { warn: number; high?: number }, fmt: (v: number) => string = (v) => pct(v)) =>
    isEn
      ? `App threshold: caution ≥ ${fmt(t.warn)}${t.high !== undefined ? `, high ≥ ${fmt(t.high)}` : ""}`
      : `Uygulama eşiği: dikkat ≥ ${fmt(t.warn)}${t.high !== undefined ? `, yüksek ≥ ${fmt(t.high)}` : ""}`;
  const add = (
    id: string,
    value: number | null,
    t: { warn: number; high?: number },
    title: string,
    text: string,
    fmt?: (v: number) => string
  ) => {
    const level = levelOf(value, t);
    if (level) out.push({ id, level, title, text, rule: rule(t, fmt) });
  };
  const drop = pct(ILLUSTRATIVE_DROP);
  const dec = (v: number) => v.toLocaleString(isEn ? "en-US" : "tr-TR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

  if (m.largest) {
    const name = label(m.largest.key);
    const effect = pct(m.largest.share * ILLUSTRATIVE_DROP);
    add(
      "single",
      m.largest.share,
      RISK_THRESHOLDS.single,
      isEn ? "Single asset share" : "Tek varlık payı",
      isEn
        ? `${pct(m.largest.share)} of the portfolio is in a single asset (${name}); if it falls ${drop} and nothing else moves, the portfolio falls about ${effect}.`
        : `Portföyün ${pct(m.largest.share)}${trSuffix(m.largest.share)} tek varlıkta (${name}); bu varlık ${drop} düşer ve diğerleri değişmezse portföy yaklaşık ${effect} azalır.`
    );
  }
  if (m.top3.keys.length === 3) {
    add(
      "top3",
      m.top3.share,
      RISK_THRESHOLDS.top3,
      isEn ? "Top three share" : "İlk üç varlık payı",
      isEn
        ? `${m.top3.keys.map(label).join(", ")} make up ${pct(m.top3.share)}; if all three fall ${drop}, the portfolio falls about ${pct(m.top3.share * ILLUSTRATIVE_DROP)}.`
        : `${m.top3.keys.map(label).join(", ")} toplamı ${pct(m.top3.share)}; üçü birlikte ${drop} düşerse portföy yaklaşık ${pct(m.top3.share * ILLUSTRATIVE_DROP)} azalır.`
    );
  }
  add(
    "volatility",
    m.volatility,
    RISK_THRESHOLDS.volatility,
    isEn ? "Volatility" : "Oynaklık",
    isEn
      ? `Annualised volatility over the past data window is ${pct(m.volatility)}; swings of this size in both directions were part of the history.`
      : `Geçmiş veri aralığında yıllık oynaklık ${pct(m.volatility)}; iki yönde de bu büyüklükte dalgalanma geçmişte yaşandı.`
  );
  if (m.drawdown !== null) {
    const back = m.drawdown < 1 ? pct(m.drawdown / (1 - m.drawdown)) : "—";
    add(
      "drawdown",
      m.drawdown,
      RISK_THRESHOLDS.drawdown,
      isEn ? "Past largest drawdown" : "Geçmiş en büyük düşüş",
      isEn
        ? `With today's weights, the largest peak-to-trough fall in the past data is ${pct(m.drawdown)}; returning to the peak from there takes a ${back} rise.`
        : `Bugünkü ağırlıklarla geçmiş verideki en büyük tepe-dip düşüşü ${pct(m.drawdown)}; o noktadan eski değere dönmek ${back} yükseliş gerektirir.`
    );
  }
  if (m.correlation !== null) {
    add(
      "correlation",
      m.correlation,
      RISK_THRESHOLDS.correlation,
      isEn ? "Assets move together" : "Varlıklar birlikte hareket ediyor",
      isEn
        ? `Weighted average correlation is ${dec(m.correlation)}; in the past data the assets mostly moved together, so holding several of them did not mean they fell separately.`
        : `Ağırlıklı ortalama korelasyon ${dec(m.correlation)}; geçmiş veride varlıklar çoğunlukla birlikte hareket etti, sayıca fazla olmaları düşüşte ayrı davrandıkları anlamına gelmedi.`,
      dec
    );
  }
  add(
    "short",
    m.shortShare,
    RISK_THRESHOLDS.shortHistory,
    isEn ? "Short price history" : "Kısa fiyat geçmişi",
    isEn
      ? `${pct(m.shortShare)} is in assets with less than 1 year of history (${m.shortKeys.map(label).join(", ")}); their past figures say little about large falls.`
      : `${pct(m.shortShare)} geçmişi 1 yıldan kısa varlıklarda (${m.shortKeys.map(label).join(", ")}); bunların geçmiş verisi büyük düşüşler hakkında az şey söyler.`
  );
  if (m.missingKeys.length) {
    out.push({
      id: "missing",
      level: "info",
      title: isEn ? "Assets without price data" : "Fiyat verisi olmayan varlıklar",
      text: isEn
        ? `No daily series could be read for ${m.missingKeys.map(label).join(", ")}. Volatility, drawdown, beta and correlation cover ${pct(m.coverage)} of the portfolio; shares above include every asset.`
        : `${m.missingKeys.map(label).join(", ")} için günlük seri okunamadı. Oynaklık, düşüş, beta ve korelasyon portföyün ${pct(m.coverage)}${trSuffix(m.coverage, true)} kapsar; pay göstergeleri bütün varlıkları içerir.`,
    });
  }
  const order: Level[] = ["high", "warn", "info"];
  return out.sort((a, b) => order.indexOf(a.level) - order.indexOf(b.level));
}

export function RiskMirror({
  market,
  holdings,
  ui,
}: {
  market: Market;
  holdings: Holding[];
  ui: RiskUi;
}) {
  const { isEn, pct } = ui;
  const m = React.useMemo(() => computeMirror(market, toPositions(holdings)), [market, holdings]);
  const label = (key: string) => holdings.find((h) => h.ref.key === key)?.ref.label ?? key;
  const warnings = buildWarnings(m, label, ui);
  const dec = (v: number | null) =>
    v === null
      ? "—"
      : v.toLocaleString(isEn ? "en-US" : "tr-TR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const range = (r: [string, string] | null) => (r ? `${r[0]} → ${r[1]}` : isEn ? "no data" : "veri yok");

  const indicators = [
    {
      title: isEn ? "Largest asset share" : "En büyük varlık payı",
      value: pct(m.largest?.share ?? 0),
      note: m.largest ? `${label(m.largest.key)} · ${isEn ? "cash excluded" : "nakit hariç"}` : isEn ? "cash excluded" : "nakit hariç",
    },
    {
      title: isEn ? "Top three share" : "İlk üç payı",
      value: pct(m.top3.share),
      note: isEn ? "cash excluded" : "nakit hariç",
    },
    {
      title: isEn ? "Cash share" : "Nakit payı",
      value: pct(m.cashShare),
      note: isEn ? "USD, stablecoins, EUR, TRY" : "USD, sabit coin, EUR, TRY",
    },
    { title: isEn ? "Volatility (annual)" : "Yıllık oynaklık", value: pct(m.volatility), note: range(m.volatilityRange) },
    { title: isEn ? "Largest drawdown" : "En büyük düşüş", value: pct(m.drawdown), note: range(m.drawdownRange) },
    {
      title: isEn ? "Sensitivity to BTC falls (beta)" : "BTC düşüşlerine duyarlılık (beta)",
      value: dec(m.beta),
      note: isEn
        ? `weeks BTC fell, last 3 years · covers ${pct(m.betaCoverage)}`
        : `son 3 yılda BTC'nin düştüğü haftalar · kapsam ${pct(m.betaCoverage)}`,
    },
  ];

  return (
    <div className="space-y-4">
      <section className={CARD}>
        <SectionTitle
          note={
            isEn
              ? `Total ${ui.money(m.totalUsd)}. Price-based figures cover ${pct(m.coverage)} of it.`
              : `Toplam ${ui.money(m.totalUsd)}. Fiyata dayalı göstergeler bunun ${pct(m.coverage)}${trSuffix(m.coverage, true)} kapsar.`
          }
        >
          {isEn ? "Indicators" : "Göstergeler"}
        </SectionTitle>
        <dl className="grid grid-cols-2 gap-2.5 xl:grid-cols-3">
          {indicators.map((i) => (
            <div key={i.title} className={INSET}>
              <dt className="text-xs text-zinc-400">{i.title}</dt>
              <dd className="font-mono text-2xl font-bold text-zinc-100">{i.value}</dd>
              <dd className="text-[11px] text-zinc-500">{i.note}</dd>
            </div>
          ))}
        </dl>
      </section>

      <section className={CARD}>
        <SectionTitle
          note={
            isEn
              ? "Thresholds are limits chosen by this app, not generally accepted standards."
              : "Eşikler genel kabul gören standartlar değil, uygulamanın seçtiği sınırlardır."
          }
        >
          {isEn ? "Risk cards" : "Uyarı kartları"}
        </SectionTitle>
        {warnings.length === 0 ? (
          <p className="text-xs text-zinc-400">
            {isEn
              ? "No app threshold is exceeded in this data. This does not mean there is no risk."
              : "Bu veride uygulama eşiklerinden hiçbiri aşılmıyor. Bu, risk olmadığı anlamına gelmez."}
          </p>
        ) : (
          <ul className="space-y-2.5">
            {warnings.map((w) => (
              <li key={w.id} className={`rounded-lg border p-3 ${LEVEL_STYLE[w.level].box}`}>
                <div className="flex flex-wrap items-center gap-x-2 text-xs font-bold">
                  <span className={`uppercase ${LEVEL_STYLE[w.level].tag}`}>
                    {isEn ? LEVEL_STYLE[w.level].en : LEVEL_STYLE[w.level].tr}
                  </span>
                  <span className="text-zinc-100">{w.title}</span>
                </div>
                <p className="mt-1 text-sm leading-relaxed text-zinc-200">{w.text}</p>
                {w.rule && <p className="mt-1 text-[11px] text-zinc-500">{w.rule}</p>}
              </li>
            ))}
          </ul>
        )}
      </section>

      {m.correlationKeys.length > 1 && (
        <section className={CARD}>
          <SectionTitle
            note={
              isEn
                ? `Weekly returns, last 1 year, largest ${RISK_WINDOWS.correlationAssets} non-cash assets. 1.00 = moved in step, 0 = no link. “—” = fewer than ${RISK_WINDOWS.minWeeks} common weeks.`
                : `Haftalık getiriler, son 1 yıl, nakit dışı en büyük ${RISK_WINDOWS.correlationAssets} varlık. 1,00 = birlikte hareket, 0 = ilişki yok. “—” = ${RISK_WINDOWS.minWeeks} haftadan az ortak veri.`
            }
          >
            {isEn ? "Correlation" : "Korelasyon tablosu"}
          </SectionTitle>
          <div className="overflow-x-auto" tabIndex={0} role="region" aria-label={isEn ? "Correlation" : "Korelasyon tablosu"}>
            <table className="w-full border-collapse text-center text-xs">
              <thead>
                <tr>
                  <th />
                  {m.correlationKeys.map((k) => (
                    <th key={k} scope="col" className="px-2 py-1.5 font-mono font-bold text-zinc-300">
                      {label(k)}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {m.correlationKeys.map((k, i) => (
                  <tr key={k} className="border-t border-zinc-800">
                    <th scope="row" className="px-2 py-1.5 text-left font-mono font-bold text-zinc-300">
                      {label(k)}
                    </th>
                    {m.correlationMatrix[i].map((c, j) => (
                      <td
                        key={m.correlationKeys[j]}
                        className="px-2 py-1.5 font-mono text-zinc-200"
                        style={c !== null && i !== j ? { backgroundColor: `rgba(37,99,235,${Math.max(0, c) * 0.4})` } : undefined}
                      >
                        {dec(c)}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      <p className="text-[11px] leading-relaxed text-zinc-500">
        {isEn
          ? "Assumptions: today's weights are held constant every day; daily closes; non-trading days carry the last price; if an asset had no data yet on a day, its weight is spread over the others; EUR and TRY assets are converted to USD at that day's rate; cash is treated as not following BTC."
          : "Varsayımlar: bugünkü ağırlıklar her gün sabit tutulur; günlük kapanış kullanılır; işlem olmayan günde son fiyat taşınır; bir varlığın o gün henüz verisi yoksa ağırlığı diğerlerine dağıtılır; EUR ve TRY varlıklar o günün kuruyla USD'ye çevrilir; nakit BTC'yi izlemez kabul edilir."}
      </p>
    </div>
  );
}
