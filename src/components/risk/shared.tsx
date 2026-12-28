"use client";

import * as React from "react";
import { PRIVACY_MASK_TOKEN } from "@/lib/privacy-mask";
import type { RiskPosition } from "@/lib/risk-math";
import type { FxRates, Holding } from "./use-risk-data";

export type DisplayCurrency = "USD" | "EUR" | "TRY";

/** Bölümlerin ortak görünüm bağlamı (veri kaynağından bağımsız). */
export interface RiskUi {
  isEn: boolean;
  hide: boolean;
  currency: DisplayCurrency;
  /** 1 USD'nin seçili para birimindeki karşılığı. */
  rate: number;
  money: (usd: number) => string;
  pct: (ratio: number | null, digits?: number) => string;
  signedPct: (ratio: number | null) => string;
}

export function createRiskUi(isEn: boolean, hide: boolean, currency: DisplayCurrency, fx: FxRates | null): RiskUi {
  const rate = !fx || currency === "USD" ? 1 : currency === "EUR" ? 1 / fx.eurUsd : fx.usdTry;
  const locale = isEn ? "en-US" : "tr-TR";
  const num = (v: number, digits: number) =>
    v.toLocaleString(locale, { minimumFractionDigits: digits, maximumFractionDigits: digits });
  const pct = (ratio: number | null, digits = 0) => {
    if (ratio === null || !Number.isFinite(ratio)) return "—";
    const scale = 10 ** digits;
    const value = Math.round(ratio * 100 * scale) / scale || 0;
    const text = num(Math.abs(value), digits);
    return `${value < 0 ? "−" : ""}${isEn ? `${text}%` : `%${text}`}`;
  };
  return {
    isEn,
    hide,
    currency,
    rate,
    money: (usd) => (hide ? PRIVACY_MASK_TOKEN : `${num(usd * rate, 0)} ${currency}`),
    pct,
    signedPct: (ratio) => (ratio !== null && ratio >= 0.005 ? `+${pct(ratio)}` : pct(ratio)),
  };
}

/**
 * Türkçe yüzde eki: "%30'u", "%72'si"; `object` ile "%98'ini", "%90'ını".
 * Ek, sayının okunuşundaki son sözcüğe göre seçilir.
 */
export function trSuffix(ratio: number, object = false): string {
  const n = Math.abs(Math.round(ratio * 100));
  const ones = ["ı", "i", "si", "ü", "ü", "i", "sı", "si", "i", "u"];
  const tens = ["", "u", "si", "u", "ı", "si", "ı", "i", "i", "ı"];
  const suffix = n === 0 ? "ı" : n % 10 ? ones[n % 10] : n % 100 ? tens[(n % 100) / 10] : n % 1000 ? "ü" : "i";
  if (!object) return `'${suffix}`;
  return `'${suffix}n${suffix[suffix.length - 1]}`;
}

export function toPositions(holdings: Holding[]): RiskPosition[] {
  return holdings.map((h) => ({ key: h.ref.key, valueUsd: h.valueUsd }));
}

export const CARD = "min-w-0 rounded-xl border border-zinc-800/90 bg-[#0d1017]/95 p-4";
// Köşe sınıfı yok: tema, grid içindeki "rounded-" kutuların sağ kenarını siliyor
export const INSET = "min-w-0 border border-zinc-800 bg-[#090b10] p-3";
export const FIELD =
  "h-10 w-full min-w-0 rounded-lg border border-zinc-800 bg-[#090b10] px-3 text-sm text-zinc-100 outline-none placeholder:text-zinc-500 focus-visible:border-emerald-500/60 disabled:opacity-60";
export const BTN =
  "inline-flex min-h-10 min-w-10 items-center justify-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-semibold transition-colors cursor-pointer outline-none focus-visible:ring-2 focus-visible:ring-emerald-500/60 disabled:cursor-default disabled:opacity-50";
export const BTN_OFF = "border-zinc-800 bg-[#12161f] text-zinc-300 hover:text-zinc-100";
export const BTN_ON = "border-emerald-500/60 bg-emerald-500/15 text-emerald-300";
export const RANGE = "h-10 w-full min-w-0 cursor-pointer accent-[#1ECB85] disabled:cursor-default disabled:opacity-50";

export function SectionTitle({ children, note }: { children: React.ReactNode; note?: React.ReactNode }) {
  return (
    <div className="mb-3 space-y-1">
      <h3 className="text-sm font-bold text-zinc-100">{children}</h3>
      {note && <p className="text-xs leading-relaxed text-zinc-400">{note}</p>}
    </div>
  );
}

/** Seçili para biriminde tutar girişi; değer USD tutulur. */
export function MoneyInput({
  usd,
  rate,
  onChange,
  label,
  placeholder,
  disabled,
}: {
  usd: number | null;
  rate: number;
  onChange: (usd: number | null) => void;
  label: string;
  placeholder?: string;
  disabled?: boolean;
}) {
  const [draft, setDraft] = React.useState<string | null>(null);
  const shown = usd === null ? "" : String(Math.round(usd * rate * 100) / 100);
  return (
    <input
      type="number"
      inputMode="decimal"
      min={0}
      aria-label={label}
      placeholder={placeholder}
      disabled={disabled}
      className={FIELD}
      value={draft ?? shown}
      onChange={(e) => {
        setDraft(e.target.value);
        const v = Number(e.target.value);
        onChange(e.target.value === "" || !Number.isFinite(v) ? null : Math.max(0, v) / rate);
      }}
      onBlur={() => setDraft(null)}
    />
  );
}
