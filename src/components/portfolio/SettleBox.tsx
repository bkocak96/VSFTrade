"use client";

import * as React from "react";

/**
 * US-233: üyenin alım/satım penceresinde "tutarı USDT bakiyesine yansıt" kutusu.
 * Sahibin EUR/TRY kutusuyla aynı görünüm; tutar ve bakiye USDT adediyle yazılır.
 */
export const BALANCE_COIN = "USDT";

const STORAGE_KEY = "vsf_member_settle";

/** Sunucudaki yuvarlamayla aynı. */
export const settleAmount = (quantity: number, unitPriceUsd: number) => {
  const value = Math.round(quantity * unitPriceUsd * 1e8) / 1e8;
  return Number.isFinite(value) && value > 0 ? value : 0;
};

/** Son tercih (açık/kapalı) tarayıcıda hatırlanır; varsayılan kapalı. */
export function useSettlePreference() {
  const [on, setOn] = React.useState(false);

  React.useEffect(() => {
    try {
      // Eski kayıtlardaki coin alanı okunmaz
      setOn(JSON.parse(window.localStorage.getItem(STORAGE_KEY) ?? "null")?.on === true);
    } catch {
      // Depolama kapalıysa varsayılan kalır
    }
  }, []);

  const save = React.useCallback((next: boolean) => {
    setOn(next);
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify({ on: next }));
    } catch {
      // Tercih yalnızca bu oturumda geçerli olur
    }
  }, []);

  return [on, save] as const;
}

/**
 * Pencerenin o anki durumu. Alımda bakiye yoksa kutu kullanılamaz (`available`). `settle` isteğe
 * eklenecek değer, `short` bakiyenin yetmediği durumdur.
 */
export function settleState(on: boolean, side: "buy" | "sell", balance: number, amount: number) {
  const available = side === "sell" || balance > 0;
  const settle = on && available ? BALANCE_COIN : undefined;
  const short = side === "buy" && settle !== undefined && amount > balance + 1e-9;
  return { available, settle, short };
}

export function SettleBox({
  side,
  checked,
  onChange,
  balance,
  amount,
  hideBalances,
  disabled,
  isEn,
}: {
  side: "buy" | "sell";
  checked: boolean;
  onChange: (next: boolean) => void;
  balance: number;
  amount: number;
  hideBalances: boolean;
  disabled: boolean;
  isEn: boolean;
}) {
  const { available, short } = settleState(checked, side, balance, amount);

  if (!available) {
    return (
      <p data-testid="settle-hint" className="rounded-xl border border-blue-500/30 bg-blue-500/10 px-3.5 py-2.5 text-xs text-blue-200">
        {isEn ? "Add USDT first to deduct automatically." : "Tutarı otomatik düşmek için önce USDT ekleyin."}
      </p>
    );
  }

  const format = (n: number, digits = 2) =>
    hideBalances ? "••••" : n.toLocaleString(isEn ? "en-US" : "tr-TR", { maximumFractionDigits: digits });
  // Fark iki basamakta görünmüyorsa tam değerler yazılır
  const digits = short && format(balance) === format(amount) ? 8 : 2;

  return (
    <div data-testid="settle-box" className="space-y-2 rounded-xl border border-blue-500/30 bg-blue-500/10 px-3.5 py-2.5 text-xs">
      <label className="flex min-w-0 items-center gap-2.5 cursor-pointer select-none">
        <input
          type="checkbox"
          checked={checked}
          onChange={(e) => onChange(e.target.checked)}
          disabled={disabled}
          className="size-4 shrink-0 rounded border-zinc-600 bg-[#0d1017] accent-blue-500 cursor-pointer"
        />
        <span className="font-medium text-blue-200">
          {side === "buy"
            ? isEn
              ? "Deduct cost from my USDT balance"
              : "Tutarı USDT bakiyemden düş"
            : isEn
            ? "Add proceeds to my USDT balance"
            : "Tutarı USDT bakiyeme ekle"}
        </span>
      </label>
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 font-mono">
        <span className="text-zinc-400">
          {isEn ? "Balance" : "Bakiye"}: {format(balance, digits)} {BALANCE_COIN}
        </span>
        {amount > 0 && (
          <span className={`font-bold ${side === "buy" ? "text-rose-300" : "text-emerald-300"}`}>
            {side === "buy" ? "−" : "+"}
            {format(amount, digits)} {BALANCE_COIN}
          </span>
        )}
      </div>
      {short && (
        <p role="alert" className="text-rose-300">
          {isEn
            ? `Not enough USDT: you have ${format(balance, digits)}, ${format(amount, digits)} needed.`
            : `USDT bakiyesi yetersiz: ${format(balance, digits)} var, ${format(amount, digits)} gerekiyor.`}
        </p>
      )}
    </div>
  );
}
