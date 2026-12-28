"use client";

import * as React from "react";
import { Banknote, Camera, Check, Eye, EyeOff, Minus, Plus, RefreshCw } from "lucide-react";
import { ActionMenu, MENU_ITEM } from "@/components/portfolio/ActionMenu";

const CURRENCIES = [
  ["USD", "$ USD"],
  ["EUR", "€ EUR"],
  ["TRY", "₺ TRY"],
] as const;

/**
 * US-224/225: değer + grafik kartının başlığı. Telefonda (`phone`) para birimi `⋯` menüsündedir,
 * Alım/Satış grafiğin altındadır (`PhoneTradeButtons`). Metinler hazır gelir.
 */
export function ValueHeader({
  isEn,
  phone = false,
  label,
  cashExcluded,
  total,
  change,
  positive,
  period,
  currency,
  onCurrency,
  unit,
  hidden,
  onToggleHidden,
  refresh,
  cash,
  onBuy,
  onSell,
  sellDisabled,
  onScreenshot,
  screenshotDisabled,
  details,
}: {
  isEn: boolean;
  phone?: boolean;
  label: string;
  cashExcluded: boolean;
  total: string;
  change: string;
  positive: boolean;
  period: string;
  currency: string;
  /** verilmezse para birimi seçimi çizilmez (US-236: üyede tek birim USDT) */
  onCurrency?: (id: "USD" | "EUR" | "TRY") => void;
  /** toplamın sonundaki birim küçük yazılır, dar ekranda taşmaz */
  unit?: string;
  hidden: boolean;
  onToggleHidden: () => void;
  refresh?: { run: () => void; busy: boolean };
  cash?: { toggle: () => void };
  onBuy: () => void;
  onSell: () => void;
  sellDisabled: boolean;
  onScreenshot: () => void;
  screenshotDisabled: boolean;
  /** `⋯` menüsündeki bilgi satırları (kurlar, diğer karşılıklar, zirve/dip) */
  details: Array<[string, string]>;
}) {
  const suffix = unit && total.endsWith(` ${unit}`) ? unit : null;
  const icon =
    `inline-flex ${phone ? "size-10" : "size-9"} shrink-0 cursor-pointer items-center justify-center rounded-lg border border-zinc-800 text-zinc-300 hover:border-zinc-700 disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-emerald-400`;
  const hideLabel = hidden
    ? isEn ? "Show balances" : "Bakiyeleri göster"
    : isEn ? "Hide balances" : "Bakiyeleri gizle";
  const refreshLabel = isEn
    ? "Refresh: reloads the latest data. Data updates automatically every 15 min."
    : "Yenile: son veriyi yeniden yükler. Veriler 15 dakikada bir otomatik güncellenir.";

  const item = phone ? `${MENU_ITEM} !min-h-10` : MENU_ITEM;
  const eye = (
    <button type="button" className={icon} onClick={onToggleHidden} aria-label={hideLabel} title={hideLabel}>
      {hidden ? <EyeOff aria-hidden="true" className="size-4 text-amber-400" /> : <Eye aria-hidden="true" className="size-4" />}
    </button>
  );
  const refreshButton = refresh && (
    <button
      type="button"
      className={icon}
      onClick={refresh.run}
      disabled={refresh.busy}
      aria-label={isEn ? "Refresh" : "Yenile"}
      title={refreshLabel}
    >
      <RefreshCw aria-hidden="true" className={`size-4 ${refresh.busy ? "animate-spin" : ""}`} />
    </button>
  );
  const menu = (
    <ActionMenu label={isEn ? "More options" : "Diğer seçenekler"} testId="portfolio-menu" wide large={phone}>
      {phone && onCurrency && (
        <div role="group" aria-label={isEn ? "Currency" : "Para birimi"} className="mb-1 grid grid-cols-3 gap-1 border-b border-zinc-800 pb-1">
          {CURRENCIES.map(([id, text]) => (
            <button
              key={id}
              type="button"
              role="menuitemradio"
              aria-checked={currency === id}
              tabIndex={-1}
              onClick={() => onCurrency(id)}
              className={`h-10 cursor-pointer rounded-md border font-mono text-xs font-bold ${
                currency === id ? "border-emerald-500/40 bg-emerald-500/20 text-emerald-300" : "border-transparent text-zinc-400"
              }`}
            >
              {text}
            </button>
          ))}
        </div>
      )}
      {cash && (
      <button
        type="button"
        role="menuitemcheckbox"
        aria-checked={cashExcluded}
        tabIndex={-1}
        className={item}
        onClick={cash.toggle}
      >
        <Banknote aria-hidden="true" className="size-3.5 text-zinc-400" />
        <span className="flex-1">{isEn ? "Exclude cash" : "Nakit Hariç"}</span>
        {cashExcluded && <Check aria-hidden="true" className="size-3.5 text-emerald-400" />}
      </button>
      )}
      <button
      type="button"
      role="menuitem"
      tabIndex={-1}
      data-testid="portfolio-screenshot-btn"
      disabled={screenshotDisabled}
      className={item}
      onClick={onScreenshot}
      >
      <Camera aria-hidden="true" className="size-3.5 text-zinc-400" />
      {isEn ? "Screenshot" : "Ekran görüntüsü"}
      </button>
      <dl role="none" data-testid="portfolio-menu-details" className="mt-1 space-y-1 border-t border-zinc-800 px-2.5 py-2">
      {details.map(([name, value]) => (
        <div key={name} className="flex justify-between gap-3">
          <dt className="text-zinc-500">{name}</dt>
          <dd className="text-right font-mono text-zinc-200">{value}</dd>
        </div>
      ))}
      </dl>
    </ActionMenu>
  );
  const heading = (
    <div className="flex flex-wrap items-center gap-2 text-xs text-zinc-400">
      <h2 className="font-medium">{label}</h2>
      {cashExcluded && (
        <span data-testid="portfolio-cash-excluded" className="rounded border border-amber-500/40 px-1.5 text-[11px] text-amber-300">
          {isEn ? "Excluding cash" : "Nakit hariç"}
        </span>
      )}
    </div>
  );
  const amounts = (
    <>
      <p data-testid="portfolio-total" className={`mt-1 font-mono font-bold tracking-tight break-all text-zinc-100 ${phone ? "text-3xl" : "text-4xl"}`}>
        {suffix ? (
          <>
            {total.slice(0, -suffix.length - 1)} <span className="text-base font-semibold text-zinc-400">{suffix}</span>
          </>
        ) : (
          total
        )}
      </p>
      <p className="mt-1 flex flex-wrap items-baseline gap-x-2 font-mono text-sm">
        <span className={`font-bold ${positive ? "text-emerald-400" : "text-rose-400"}`}>{change}</span>
        <span className="text-[11px] text-zinc-500">{period}</span>
      </p>
    </>
  );

  if (phone) {
    return (
      <div>
        <div className="flex items-center gap-1.5">
          <div className="min-w-0 flex-1">{heading}</div>
          {eye}
          {refreshButton}
          {menu}
        </div>
        {amounts}
      </div>
    );
  }

  return (
    <div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-3">
      <div className="min-w-0">
        {heading}
        {amounts}
      </div>

      <div className="flex flex-wrap items-center gap-2">
        {onCurrency && (
          <div role="group" aria-label={isEn ? "Currency" : "Para birimi"} className="inline-flex items-center rounded-lg border border-zinc-800 p-0.5">
            {(["USD", "EUR", "TRY"] as const).map((id) => (
              <button
                key={id}
                type="button"
                aria-pressed={currency === id}
                onClick={() => onCurrency(id)}
                className={`h-8 cursor-pointer rounded-md border px-2.5 font-mono text-xs font-bold ${
                  currency === id
                    ? "border-emerald-500/40 bg-emerald-500/20 text-emerald-300"
                    : "border-transparent text-zinc-400 hover:text-zinc-200"
                }`}
              >
                {id === "USD" ? "$ USD" : id === "EUR" ? "€ EUR" : "₺ TRY"}
              </button>
            ))}
          </div>
        )}
        {eye}
        <span className="inline-flex items-center gap-2">
          {refreshButton}
          <button
            type="button"
            onClick={onBuy}
            className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-lg border border-emerald-600 bg-emerald-600 px-4 text-sm font-semibold text-white hover:bg-emerald-500"
          >
            <Plus aria-hidden="true" className="size-4" />
            {isEn ? "Buy" : "Alım"}
          </button>
        </span>
        <button
          type="button"
          onClick={onSell}
          disabled={sellDisabled}
          className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-lg border border-zinc-700 px-4 text-sm font-semibold text-zinc-200 hover:border-zinc-600 disabled:opacity-45"
        >
          <Minus aria-hidden="true" className="size-4" />
          {isEn ? "Sell" : "Satış"}
        </button>
        {menu}
      </div>
    </div>
  );
}

/** Telefonda grafiğin altındaki iki ana işlem (44 px). */
export function PhoneTradeButtons({
  isEn,
  onBuy,
  onSell,
  sellDisabled,
}: {
  isEn: boolean;
  onBuy: () => void;
  onSell: () => void;
  sellDisabled: boolean;
}) {
  const base = "flex h-11 cursor-pointer items-center justify-center gap-1.5 rounded-lg border text-sm font-semibold";
  return (
    <div className="grid grid-cols-2 gap-2">
      <button type="button" onClick={onBuy} className={`${base} border-emerald-600 bg-emerald-600 text-white`}>
        <Plus aria-hidden="true" className="size-4" />
        {isEn ? "Buy" : "Alım"}
      </button>
      <button type="button" onClick={onSell} disabled={sellDisabled} className={`${base} border-zinc-700 text-zinc-200 disabled:opacity-45`}>
        <Minus aria-hidden="true" className="size-4" />
        {isEn ? "Sell" : "Satış"}
      </button>
    </div>
  );
}
