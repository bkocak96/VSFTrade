"use client";

/**
 * US-218: Trading Master King 2 — risk uyarıları ve simülasyon. Yapay zekâ
 * çalışmaz; hesaplar `lib/risk-math.ts` içindedir. Yalnızca okuma uçları kullanılır.
 */
import * as React from "react";
import { Eye, EyeOff, RefreshCw } from "lucide-react";
import { useLanguage } from "@/lib/i18n";
import { DemoPortfolio } from "@/components/risk/DemoPortfolio";
import { FutureRange } from "@/components/risk/FutureRange";
import { RiskMirror } from "@/components/risk/RiskMirror";
import { ShockScenarios } from "@/components/risk/ShockScenarios";
import { WhatIf } from "@/components/risk/WhatIf";
import { BTN, BTN_OFF, BTN_ON, CARD, createRiskUi, type DisplayCurrency } from "@/components/risk/shared";
import {
  loadPortfolioHoldings,
  useMarket,
  useReferenceData,
  type AssetRef,
  type Holding,
} from "@/components/risk/use-risk-data";

type Source = "portfolio" | "demo";
type Section = "mirror" | "shock" | "whatif" | "future";

const SOURCE_KEY = "vsf_tmk2_source";
const DEMO_KEY = "vsf_tmk2_demo";
const SECTIONS: { id: Section; tr: string; en: string }[] = [
  { id: "mirror", tr: "Risk Aynası", en: "Risk Mirror" },
  { id: "shock", tr: "Şok Senaryoları", en: "Shock Scenarios" },
  { id: "whatif", tr: "Ya Şöyle Olsaydı?", en: "What If?" },
  { id: "future", tr: "Gelecek Aralığı", en: "Future Range" },
];

function store(key: string, value: string) {
  try {
    localStorage.setItem(key, value);
  } catch {
    // Tarayıcı deposu kapalıysa seçim yalnızca bu oturumda kalır
  }
}

export function TradingMasterKing2Tab() {
  const { isEn } = useLanguage();
  const [source, setSource] = React.useState<Source | null>(null);
  const [demo, setDemo] = React.useState<Holding[]>([]);
  const [portfolio, setPortfolio] = React.useState<Holding[] | null>(null);
  const [portfolioError, setPortfolioError] = React.useState<string | null>(null);
  const [reload, setReload] = React.useState(0);
  const [currency, setCurrency] = React.useState<DisplayCurrency>("USD");
  const [hide, setHide] = React.useState(true);
  const [section, setSection] = React.useState<Section>("mirror");
  const [visited, setVisited] = React.useState<Set<Section>>(new Set(["mirror"]));
  const [copyRefs, setCopyRefs] = React.useState<AssetRef[]>([]);

  React.useEffect(() => {
    let saved: Source = "portfolio";
    try {
      if (localStorage.getItem(SOURCE_KEY) === "demo") saved = "demo";
      const list = JSON.parse(localStorage.getItem(DEMO_KEY) ?? "[]");
      if (Array.isArray(list)) setDemo(list.filter((i) => i?.ref?.key && i.valueUsd > 0));
    } catch {
      // Bozuk kayıt yok sayılır
    }
    setSource(saved);
  }, []);

  React.useEffect(() => {
    if (source !== "portfolio") return;
    let cancelled = false;
    setPortfolio(null);
    setPortfolioError(null);
    loadPortfolioHoldings()
      .then((list) => !cancelled && setPortfolio(list))
      .catch((e: Error) => !cancelled && setPortfolioError(e.message));
    return () => {
      cancelled = true;
    };
  }, [source, reload]);

  const { symbols, fx, error: referenceError } = useReferenceData();
  const holdings = source === "demo" ? demo : portfolio;
  const refs = React.useMemo(
    () => [...(holdings ?? []).map((h) => h.ref), ...copyRefs],
    [holdings, copyRefs]
  );
  const { market, error: marketError, retry } = useMarket(refs, symbols);
  // Kopyaya sonradan giren varlık yüklenirken bölümler ekrandan kalkmaz
  const ready = !!market && !!holdings && holdings.every((h) => market.assets.has(h.ref.key));
  const ui = createRiskUi(isEn, hide, fx ? currency : "USD", fx);
  const error = portfolioError ?? marketError ?? referenceError;
  const signature = `${source}:${(holdings ?? []).map((h) => `${h.ref.key}=${Math.round(h.valueUsd)}`).join(",")}`;

  const chooseSource = (next: Source) => {
    setSource(next);
    setCopyRefs([]);
    store(SOURCE_KEY, next);
  };
  const changeDemo = (next: Holding[]) => {
    setDemo(next);
    setCopyRefs([]);
    store(DEMO_KEY, JSON.stringify(next));
  };
  const openSection = (id: Section) => {
    setSection(id);
    setVisited((prev) => new Set(prev).add(id));
    // Dar ekranda kaydırılabilir şeritte seçilen sekme tam görünsün
    document.getElementById(`tmk2-tab-${id}`)?.scrollIntoView({ block: "nearest", inline: "nearest" });
  };
  const onTabKey = (e: React.KeyboardEvent, index: number) => {
    const step = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
    if (!step) return;
    e.preventDefault();
    const next = SECTIONS[(index + step + SECTIONS.length) % SECTIONS.length].id;
    openSection(next);
    document.getElementById(`tmk2-tab-${next}`)?.focus();
  };

  return (
    <div lang={isEn ? "en" : "tr"} className="min-w-0 space-y-4">
      <div className={CARD}>
        <h2 className="text-base font-bold text-zinc-100">
          {isEn ? "Trading Master King 2 — Risk and Simulation" : "Trading Master King 2 — Risk ve Simülasyon"}
        </h2>
        <p className="mt-1 text-xs text-zinc-400">
          {isEn
            ? "Shows risks and lets you try your own scenarios. All results come from fixed formulas on past daily closes."
            : "Riskleri gösterir, kendi senaryolarınızı denemenizi sağlar. Bütün sonuçlar geçmiş günlük kapanışlar üzerinde açık formüllerle hesaplanır."}
        </p>

        <div className="mt-3 flex flex-wrap items-center gap-2">
          <div role="group" aria-label={isEn ? "Source" : "Kaynak"} className="flex flex-wrap gap-2">
            {(["portfolio", "demo"] as const).map((s) => (
              <button key={s} type="button" aria-pressed={source === s} onClick={() => chooseSource(s)} className={`${BTN} ${source === s ? BTN_ON : BTN_OFF}`}>
                {s === "portfolio" ? (isEn ? "My portfolio" : "Portföyüm") : isEn ? "Practice portfolio" : "Deneme portföyü"}
              </button>
            ))}
          </div>
          <div role="group" aria-label={isEn ? "Currency" : "Para birimi"} className="flex gap-2">
            {(["USD", "EUR", "TRY"] as const).map((c) => (
              <button key={c} type="button" aria-pressed={currency === c} disabled={!fx && c !== "USD"} onClick={() => setCurrency(c)} className={`${BTN} ${currency === c ? BTN_ON : BTN_OFF}`}>
                {c}
              </button>
            ))}
          </div>
          <button type="button" aria-pressed={hide} onClick={() => setHide((v) => !v)} className={`${BTN} ${BTN_OFF}`}>
            {hide ? <EyeOff className="size-3.5" /> : <Eye className="size-3.5" />}
            {hide ? (isEn ? "Balances hidden" : "Bakiyeler gizli") : isEn ? "Hide balances" : "Bakiyeleri gizle"}
          </button>
          {source === "portfolio" && (
            <button type="button" onClick={() => setReload((n) => n + 1)} className={`${BTN} ${BTN_OFF}`}>
              <RefreshCw className="size-3.5" />
              {isEn ? "Read again" : "Yeniden oku"}
            </button>
          )}
        </div>
      </div>

      {source === "demo" && <DemoPortfolio items={demo} onChange={changeDemo} symbols={symbols} ui={ui} />}

      {error && (
        <div role="alert" className="flex flex-wrap items-center gap-3 rounded-xl border border-rose-500/45 bg-rose-500/12 px-4 py-3 text-xs text-rose-200">
          <span className="min-w-0 break-all">{isEn ? "Data could not be read" : "Veri okunamadı"}: {error}</span>
          <button
            type="button"
            onClick={() => {
              setReload((n) => n + 1);
              retry();
            }}
            className={`${BTN} ${BTN_OFF}`}
          >
            {isEn ? "Try again" : "Tekrar dene"}
          </button>
        </div>
      )}

      <div role="tablist" aria-label={isEn ? "Sections" : "Bölümler"} className="flex gap-2 overflow-x-auto">
        {SECTIONS.map((s, i) => (
          <button
            key={s.id}
            id={`tmk2-tab-${s.id}`}
            type="button"
            role="tab"
            aria-selected={section === s.id}
            aria-controls={`tmk2-panel-${s.id}`}
            tabIndex={section === s.id ? 0 : -1}
            onClick={() => openSection(s.id)}
            onKeyDown={(e) => onTabKey(e, i)}
            className={`${BTN} ${section === s.id ? BTN_ON : BTN_OFF} flex-auto shrink-0 whitespace-nowrap`}
          >
            {isEn ? s.en : s.tr}
          </button>
        ))}
      </div>

      {!ready ? (
        !error && (
          <p role="status" className={`${CARD} text-sm text-zinc-400`}>
            {isEn ? "Loading price data…" : "Fiyat verisi yükleniyor…"}
          </p>
        )
      ) : holdings.length === 0 ? (
        <p className={`${CARD} text-sm text-zinc-400`}>
          {source === "demo"
            ? isEn ? "Put at least one asset in the practice portfolio." : "Deneme portföyüne en az bir varlık koyun."
            : isEn ? "The portfolio has no holdings. You can use the practice portfolio." : "Portföyde varlık yok. Deneme portföyünü kullanabilirsiniz."}
        </p>
      ) : (
        SECTIONS.filter((s) => visited.has(s.id)).map((s) => (
          <div key={s.id} id={`tmk2-panel-${s.id}`} role="tabpanel" aria-labelledby={`tmk2-tab-${s.id}`} hidden={section !== s.id}>
            {s.id === "mirror" && <RiskMirror market={market} holdings={holdings} ui={ui} />}
            {s.id === "shock" && <ShockScenarios key={signature} market={market} holdings={holdings} ui={ui} />}
            {s.id === "whatif" && (
              <WhatIf key={signature} market={market} holdings={holdings} symbols={symbols} storageKey={`vsf_tmk2_scenarios_${source}`} onRefsChange={setCopyRefs} ui={ui} />
            )}
            {s.id === "future" && <FutureRange key={signature} market={market} holdings={holdings} ui={ui} />}
          </div>
        ))
      )}

      <p className="rounded-lg border border-zinc-800 px-3 py-2.5 text-xs text-zinc-400">
        {isEn
          ? "This is a calculation tool, not investment advice. Past results do not indicate future results."
          : "Hesaplama aracıdır, yatırım tavsiyesi değildir. Geçmiş sonuçlar geleceği göstermez."}
      </p>
    </div>
  );
}
