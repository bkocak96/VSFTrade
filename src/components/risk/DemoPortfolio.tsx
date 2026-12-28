"use client";

/** US-218: elle kurulan deneme portföyü (yalnızca bu tarayıcıda). */
import * as React from "react";
import { BTN, BTN_OFF, CARD, MoneyInput, SectionTitle, type RiskUi } from "./shared";
import type { ChartSymbol, Holding, AssetRef } from "./use-risk-data";
import { AssetSelect } from "./WhatIf";

export function DemoPortfolio({
  items,
  onChange,
  symbols,
  ui,
}: {
  items: Holding[];
  onChange: (next: Holding[]) => void;
  symbols: ChartSymbol[];
  ui: RiskUi;
}) {
  const { isEn, money } = ui;
  const [ref, setRef] = React.useState<AssetRef | null>(null);
  const [amount, setAmount] = React.useState<number | null>(null);
  const [round, setRound] = React.useState(0);

  return (
    <section className={CARD}>
      <SectionTitle
        note={
          isEn
            ? "Choose assets from the Charts list and type an amount. Stored only in this browser."
            : "Charts listesinden varlık seçip tutar yazın. Yalnızca bu tarayıcıda saklanır."
        }
      >
        {isEn ? "Practice portfolio" : "Deneme portföyü"}
      </SectionTitle>
      <form
        className="grid grid-cols-1 gap-2 sm:grid-cols-[minmax(0,16rem)_minmax(0,12rem)_auto]"
        onSubmit={(e) => {
          e.preventDefault();
          if (!ref || !amount) return;
          const rest = items.filter((i) => i.ref.key !== ref.key);
          onChange([...rest, { ref, valueUsd: amount }]);
          setRef(null);
          setAmount(null);
          setRound((n) => n + 1);
        }}
      >
        <AssetSelect symbols={symbols} value={ref?.key ?? ""} onChange={setRef} isEn={isEn} />
        <MoneyInput key={round} usd={amount} rate={ui.rate} label={`${isEn ? "Amount" : "Tutar"} (${ui.currency})`} placeholder={`${isEn ? "Amount" : "Tutar"} (${ui.currency})`} onChange={setAmount} />
        <button type="submit" disabled={!ref || !amount} className={`${BTN} ${BTN_OFF}`}>
          {isEn ? "Put in portfolio" : "Portföye koy"}
        </button>
      </form>
      {items.length > 0 && (
        <ul className="mt-3 flex flex-wrap gap-2">
          {items.map((i) => (
            <li key={i.ref.key}>
              <button
                type="button"
                onClick={() => onChange(items.filter((x) => x.ref.key !== i.ref.key))}
                aria-label={`${i.ref.label}: ${isEn ? "remove" : "çıkar"}`}
                className={`${BTN} ${BTN_OFF}`}
              >
                <span className="font-mono">{i.ref.label}</span>
                <span className="text-zinc-500">{money(i.valueUsd)}</span>
                <span aria-hidden="true">✕</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
