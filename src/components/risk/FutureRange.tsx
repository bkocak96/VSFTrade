"use client";

/** US-218 3.4: blok bootstrap ile geçmiş verilere göre olası aralık. */
import * as React from "react";
import { BOOTSTRAP } from "@/lib/risk-config";
import { commonHistory, createBootstrap, isShortHistory, type FutureResult, type Market } from "@/lib/risk-math";
import { CARD, FIELD, INSET, MoneyInput, SectionTitle, toPositions, trSuffix, type RiskUi } from "./shared";
import type { Holding } from "./use-risk-data";

/** Eksen için yuvarlak adım. */
function niceStep(max: number): number {
  const raw = max / 4;
  const base = 10 ** Math.floor(Math.log10(raw));
  return base * ([1, 2, 2.5, 5, 10].find((m) => m * base >= raw) ?? 10);
}

/** Yatırılan toplama oran, cümle parçası olarak. */
function investedShare(ratio: number, ui: RiskUi): string {
  return ui.isEn ? `${ui.pct(ratio)} of money put in` : `yatırılanın ${ui.pct(ratio)}${trSuffix(ratio)}`;
}

function BandChart({ result, years, ui }: { result: FutureResult; years: number; ui: RiskUi }) {
  const { isEn, hide, rate, pct } = ui;
  const n = result.p50.length - 1;
  const invested = result.invested[n];
  // Eksen birimi: gizliyken yatırılan toplama oran, açıkken seçili para birimi
  const unit = hide ? 1 / invested : rate;
  const top = Math.max(...result.p90, ...result.invested) * unit;
  const step = niceStep(top);
  const max = Math.ceil(top / step) * step;
  const ticks = Array.from({ length: Math.round(max / step) + 1 }, (_, i) => i * step);
  const compact = new Intl.NumberFormat(isEn ? "en-US" : "tr-TR", { notation: "compact", maximumFractionDigits: 1 });
  const x = (i: number) => (i / n) * 600;
  const y = (v: number) => 240 - ((v * unit) / max) * 240;
  const point = (v: number, i: number) => `${x(i).toFixed(1)},${y(v).toFixed(1)}`;
  const line = (values: number[]) => values.map(point).join(" ");
  const band = `${line(result.p90)} ${result.p10.map(point).reverse().join(" ")}`;
  const grid = { stroke: "#94a3b8", strokeOpacity: 0.25, strokeWidth: 1, vectorEffect: "non-scaling-stroke" as const };
  return (
    <div>
      <p className="mb-3 text-[11px] text-zinc-500">
        {hide
          ? isEn ? "Vertical axis: share of the total money put in" : "Dikey eksen: yatırılan toplam paraya oran"
          : isEn ? `Vertical axis: ${ui.currency} and share of the total money put in` : `Dikey eksen: ${ui.currency} ve yatırılan toplam paraya oran`}
      </p>
      <div className="flex gap-2">
        <div aria-hidden="true" className="relative h-60 w-14 shrink-0 font-mono text-[10px] leading-tight text-zinc-500">
          {ticks.map((t) => (
            <span key={t} className="absolute right-0 -translate-y-1/2 text-right" style={{ top: `${100 - (t / max) * 100}%` }}>
              <span className="block">{hide ? pct(t) : compact.format(t)}</span>
              {!hide && <span className="block opacity-70">{pct(t / (invested * rate))}</span>}
            </span>
          ))}
        </div>
        <svg viewBox="0 0 600 240" preserveAspectRatio="none" role="img" aria-label={isEn ? "Range over time" : "Zaman içinde aralık"} className="h-60 min-w-0 flex-1 overflow-visible">
          {ticks.map((t) => (
            <line key={`y${t}`} x1={0} x2={600} y1={240 - (t / max) * 240} y2={240 - (t / max) * 240} {...grid} />
          ))}
          {Array.from({ length: years + 1 }, (_, i) => (
            <line key={`x${i}`} x1={x(i * 12)} x2={x(i * 12)} y1={0} y2={240} {...grid} />
          ))}
          <polygon points={band} fill="#2563EB" fillOpacity={0.2} />
          <polyline points={line(result.p90)} fill="none" stroke="#2563EB" strokeWidth={1.5} vectorEffect="non-scaling-stroke" />
          <polyline points={line(result.p10)} fill="none" stroke="#2563EB" strokeWidth={1.5} vectorEffect="non-scaling-stroke" />
          <polyline points={line(result.p50)} fill="none" stroke="#1ECB85" strokeWidth={2.5} vectorEffect="non-scaling-stroke" />
          <polyline points={line(result.invested)} fill="none" stroke="#94a3b8" strokeWidth={2} strokeDasharray="6 4" vectorEffect="non-scaling-stroke" />
        </svg>
      </div>
      <div aria-hidden="true" className="relative ml-16 mt-1.5 h-8 font-mono text-[10px] text-zinc-500">
        {Array.from({ length: years + 1 }, (_, i) => (
          <span key={i} className={`absolute top-0 ${i === 0 ? "" : i === years ? "-translate-x-full" : "-translate-x-1/2"}`} style={{ left: `${(i / years) * 100}%` }}>
            {i}
          </span>
        ))}
        <span className="absolute right-0 top-4">{isEn ? "years" : "yıl"}</span>
      </div>
    </div>
  );
}

export function FutureRange({
  market,
  holdings,
  ui,
}: {
  market: Market;
  holdings: Holding[];
  ui: RiskUi;
}) {
  const { isEn, pct, money, hide } = ui;
  const [startUsd, setStartUsd] = React.useState<number | null>(null);
  const [monthlyUsd, setMonthlyUsd] = React.useState<number | null>(null);
  const [years, setYears] = React.useState(5);
  const [fee, setFee] = React.useState("0");
  const [cautious, setCautious] = React.useState(true);
  const [skipShort, setSkipShort] = React.useState(true);
  const [result, setResult] = React.useState<FutureResult | null>(null);

  const data = React.useMemo(() => {
    const all = toPositions(holdings);
    const total = all.reduce((s, p) => s + p.valueUsd, 0);
    const short = all.filter((p) => p.valueUsd > 0 && isShortHistory(market, p.key));
    const used = all.filter((p) => market.assets.get(p.key)?.first && !(skipShort && short.includes(p)));
    const usedTotal = used.reduce((s, p) => s + p.valueUsd, 0);
    return {
      history: commonHistory(market, used),
      short,
      total: usedTotal,
      coverage: total > 0 ? usedTotal / total : 0,
    };
  }, [market, holdings, skipShort]);

  const { returns, range, limitingKey } = data.history;
  const enough = returns.length >= BOOTSTRAP.minCommonDays;
  const start = startUsd ?? data.total;
  const monthly = monthlyUsd ?? 0;
  const feeRatio = Math.min(20, Math.max(0, Number(fee) || 0)) / 100;
  const label = (key: string) => holdings.find((h) => h.ref.key === key)?.ref.label ?? key;

  React.useEffect(() => {
    setResult(null);
    if (!enough || start + monthly <= 0) return;
    let timer: ReturnType<typeof setTimeout>;
    const run = createBootstrap(returns, { start, monthly, years, fee: feeRatio, cautious });
    const tick = () => {
      if (run.step(100)) setResult(run.result());
      else timer = setTimeout(tick, 0);
    };
    timer = setTimeout(tick, 250);
    return () => clearTimeout(timer);
  }, [enough, returns, start, monthly, years, feeRatio, cautious]);

  const end = result ? result.p50.length - 1 : 0;
  /** Gizliyken yalnızca oran; açıkken tutar ve altında oran. */
  const outcome = (usd: number): string[] => {
    const share = investedShare(usd / result!.invested[end], ui);
    return hide ? [share] : [money(usd), share];
  };

  return (
    <div className="space-y-4">
      <section className={CARD}>
        <SectionTitle
          note={
            isEn
              ? "Possible range based on past data. Not a forecast and not a promise."
              : "Geçmiş verilere göre olası aralık. Tahmin veya vaat değildir."
          }
        >
          {isEn ? "Future range" : "Gelecek aralığı"}
        </SectionTitle>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <label className="min-w-0 space-y-1 text-xs text-zinc-300">
            <span>{isEn ? "Starting amount" : "Başlangıç tutarı"} ({ui.currency})</span>
            <MoneyInput
              usd={hide && startUsd === null ? null : start}
              rate={ui.rate}
              label={isEn ? "Starting amount" : "Başlangıç tutarı"}
              placeholder={isEn ? "Current portfolio value" : "Portföyün güncel değeri"}
              onChange={setStartUsd}
            />
          </label>
          <label className="min-w-0 space-y-1 text-xs text-zinc-300">
            <span>{isEn ? "Monthly contribution" : "Aylık ekleme"} ({ui.currency})</span>
            <MoneyInput usd={monthlyUsd} rate={ui.rate} label={isEn ? "Monthly contribution" : "Aylık ekleme"} placeholder="0" onChange={setMonthlyUsd} />
          </label>
          <label className="min-w-0 space-y-1 text-xs text-zinc-300">
            <span>{isEn ? "Duration (years)" : "Süre (yıl)"}</span>
            <select value={years} onChange={(e) => setYears(Number(e.target.value))} className={FIELD}>
              {Array.from({ length: BOOTSTRAP.maxYears }, (_, i) => i + 1).map((y) => (
                <option key={y} value={y}>{y}</option>
              ))}
            </select>
          </label>
          <label className="min-w-0 space-y-1 text-xs text-zinc-300">
            <span>{isEn ? "Yearly fee %" : "Yıllık masraf %"}</span>
            <input type="number" inputMode="decimal" min={0} max={20} step={0.1} value={fee} onChange={(e) => setFee(e.target.value)} className={FIELD} />
          </label>
        </div>
        <label className="mt-3 flex min-h-10 cursor-pointer items-center gap-2.5 text-xs text-zinc-300">
          <input type="checkbox" checked={cautious} onChange={(e) => setCautious(e.target.checked)} className="size-5 shrink-0 accent-[#1ECB85]" />
          <span>
            <span className="font-bold">{isEn ? "Cautious mode" : "İhtiyatlı mod"}: </span>
            {cautious
              ? isEn
                ? "The past rate of rise is not counted; only the swings are used."
                : "Geçmişteki yükseliş hızı sayılmaz; yalnızca dalgalanma kullanılır."
              : isEn
                ? "off; past returns, including strong rises, are used as they were."
                : "kapalı; güçlü yükselişler dahil geçmiş getiriler olduğu gibi kullanılır."}
          </span>
        </label>
        {data.short.length > 0 && (
          <label className="flex min-h-10 cursor-pointer items-center gap-2.5 text-xs text-zinc-300">
            <input type="checkbox" checked={skipShort} onChange={(e) => setSkipShort(e.target.checked)} className="size-5 shrink-0 accent-[#1ECB85]" />
            <span>
              {isEn ? "Leave out of this calculation the assets with under 1 year of history" : "Geçmişi 1 yıldan kısa varlıkları bu hesabın dışında bırak"}
              {" "}({data.short.map((p) => label(p.key)).join(", ")})
            </span>
          </label>
        )}
        <p className="mt-2 text-xs text-zinc-400">
          {range && (
            <>
              {isEn ? "Data range" : "Veri aralığı"}: <span className="font-mono">{range[0]} → {range[1]}</span>
              {limitingKey && ` (${isEn ? "limited by" : "sınırlayan"}: ${label(limitingKey)})`}
              {" · "}
            </>
          )}
          {isEn ? `covers ${pct(data.coverage)} of the portfolio · past window at most the last ${BOOTSTRAP.maxHistoryDays / 365} years` : `portföyün ${pct(data.coverage)}${trSuffix(data.coverage, true)} kapsar · geçmiş penceresi en çok son ${BOOTSTRAP.maxHistoryDays / 365} yıl`}
        </p>
      </section>

      <section className={CARD}>
        {!enough ? (
          <p className="text-sm text-zinc-300">
            {data.total <= 0 && isEn
              ? "Not calculated: no asset with a price series is left in the calculation."
              : isEn
              ? `Not calculated: the common price history is ${returns.length} days, at least ${BOOTSTRAP.minCommonDays} are needed.${limitingKey ? ` The shortest is ${label(limitingKey)}.` : " No asset has a price series."}`
              : data.total <= 0
              ? "Hesaplanmadı: hesaba giren, fiyat serisi olan varlık kalmadı."
              : `Hesaplanmadı: ortak fiyat geçmişi ${returns.length} gün, en az ${BOOTSTRAP.minCommonDays} gün gerekir.${limitingKey ? ` En kısa olan ${label(limitingKey)}.` : " Hiçbir varlığın fiyat serisi yok."}`}
          </p>
        ) : !result ? (
          <p className="text-sm text-zinc-400" role="status">
            {start + monthly <= 0
              ? isEn ? "Enter a starting or monthly amount." : "Başlangıç veya aylık tutar girin."
              : isEn ? "Calculating…" : "Hesaplanıyor…"}
          </p>
        ) : (
          <>
            <BandChart result={result} years={years} ui={ui} />
            <ul className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-zinc-400">
              <li><span aria-hidden="true" className="mr-1.5 inline-block h-2 w-4 align-middle" style={{ backgroundColor: "rgba(37,99,235,0.45)" }} />{isEn ? "10%–90% band" : "%10–%90 bandı"}</li>
              <li><span aria-hidden="true" className="mr-1.5 inline-block h-0.5 w-4 align-middle" style={{ backgroundColor: "#1ECB85" }} />{isEn ? "50% (middle)" : "%50 (orta)"}</li>
              <li><span aria-hidden="true" className="mr-1.5 inline-block w-4 border-t-2 border-dashed align-middle" style={{ borderColor: "#94a3b8" }} />{isEn ? "Money put in" : "Yatırılan toplam para"}</li>
            </ul>
            <div className="mt-3 grid grid-cols-1 gap-2.5 sm:grid-cols-2 xl:grid-cols-3">
              {([
                [isEn ? "10% of trials end below" : "Denemelerin %10'u bunun altında", outcome(result.p10[end])],
                [isEn ? "50% of trials end below" : "Denemelerin %50'si bunun altında", outcome(result.p50[end])],
                [isEn ? "90% of trials end below" : "Denemelerin %90'ı bunun altında", outcome(result.p90[end])],
                [isEn ? "Money put in" : "Yatırılan toplam para", [money(result.invested[end])]],
                [isEn ? "Share ending below money put in" : "Yatırılanın altında bitme oranı", [pct(result.belowInvested)]],
                [isEn ? "Middle largest drop along the way" : "Yol boyunca en büyük düşüşün ortancası", [pct(result.medianDrawdown)]],
              ] as [string, string[]][]).map(([title, [value, sub]]) => (
                <div key={title} className={INSET}>
                  <div className="text-xs text-zinc-400">{title}</div>
                  <div className="break-words font-mono text-xl font-bold text-zinc-100">{value}</div>
                  {sub && <div className="text-[11px] text-zinc-500">{sub}</div>}
                </div>
              ))}
            </div>
          </>
        )}
        <p className="mt-3 text-[11px] leading-relaxed text-zinc-500">
          {isEn
            ? `Method: block bootstrap of the portfolio's past daily returns (${BOOTSTRAP.blockDays}-day blocks, ${BOOTSTRAP.trials} trials, fixed seed). Assets are sampled together with today's weights held constant. Contributions are added at each month end. Ratios are USD based; other currencies are shown at the latest rate. The drop figure excludes contributions.`
            : `Yöntem: portföyün geçmiş günlük getirilerinden blok bootstrap (${BOOTSTRAP.blockDays} günlük blok, ${BOOTSTRAP.trials} deneme, sabit tohum). Varlıklar bugünkü ağırlıklar sabit tutularak birlikte örneklenir. Aylık tutar her ay sonunda eklenir. Oranlar USD bazlıdır; diğer para birimleri son kurla gösterilir. Düşüş rakamı para girişlerini içermez.`}
        </p>
      </section>
    </div>
  );
}
