"use client";

import * as React from "react";
import { Lock, X } from "lucide-react";
import { SCRIPT_GUIDE_URL, type ScriptGuide } from "@/lib/script-guide";

/** Aynı anda tek kart: açılan kart diğerlerini bu olayla kapatır. */
const OPEN_EVENT = "vsf-script-guide-open";

/**
 * US-184: script yanındaki "?" (scripti açıp kapatmaz) veya yetki olmayan rolde kilitli satır (Pro; US-224: ziyaretçide Basic).
 * US-215: kart yalnızca açıkken DOM'dadır; `popover` bilmeyen (televizyon) tarayıcıda da kapalı kalır.
 * `fixed` olduğu için kaydırılan listede kırpılmaz.
 */
export function ScriptHelp({
  guide,
  isEn,
  locked = false,
  row = false,
  compact = false,
}: {
  guide: ScriptGuide;
  isEn: boolean;
  locked?: boolean;
  /** US-212: telefondaki script panelinde kilitli scriptin tam satırı */
  row?: boolean;
  /** US-215: web script satırında "?" adın hemen yanında, 32 px dokunma alanı */
  compact?: boolean;
}) {
  const [open, setOpen] = React.useState(false);
  const trigger = React.useRef<HTMLButtonElement | null>(null);
  const card = React.useRef<HTMLDivElement | null>(null);
  const id = `vsf-guide-${guide.slug}`;
  const label = `${guide.name}: ${isEn ? "what is it for?" : "ne işe yarar?"}`;
  // US-224: Pro olmayan script yalnızca ziyaretçide kilitli görünür
  const tier = guide.pro ? "Pro" : "Basic";

  const close = React.useCallback(() => {
    setOpen(false);
    trigger.current?.focus({ preventScroll: true });
  }, []);
  const toggle = () => {
    if (open) return close();
    window.dispatchEvent(new Event(OPEN_EVENT));
    setOpen(true);
  };

  React.useEffect(() => {
    if (!open) return;
    const items = () => Array.from(card.current?.querySelectorAll<HTMLElement>("button, a[href]") ?? []);
    items()[0]?.focus({ preventScroll: true });
    const other = () => setOpen(false);
    const keys = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        // Yalnızca kart kapanır; telefondaki script paneli ve tam ekran açık kalır
        event.stopPropagation();
        close();
      } else if (event.key === "Tab") {
        const list = items();
        const next = list.indexOf(document.activeElement as HTMLElement) + (event.shiftKey ? -1 : 1);
        event.preventDefault();
        list[(next + list.length) % list.length]?.focus();
      }
    };
    window.addEventListener(OPEN_EVENT, other);
    document.addEventListener("keydown", keys, true);
    return () => {
      window.removeEventListener(OPEN_EVENT, other);
      document.removeEventListener("keydown", keys, true);
    };
  }, [open, close]);

  const trig = {
    ref: trigger,
    type: "button" as const,
    onClick: toggle,
    "aria-expanded": open,
    "aria-controls": open ? id : undefined,
  };

  return (
    <>
      {locked && row ? (
        <button
          {...trig}
          data-testid={`script-locked-${guide.slug}`}
          data-vsf="script-item"
          className="flex w-full cursor-pointer items-center gap-2 text-left text-slate-500"
        >
          <span className="min-w-0 flex-1">
            <span className="block truncate text-sm font-semibold">{guide.name}</span>
            <span className="block truncate text-xs">{(isEn ? guide.en : guide.tr)[0]}</span>
          </span>
          <Lock aria-hidden="true" className="size-3.5 shrink-0" />
          <span className="shrink-0 text-xs font-bold">{tier}</span>
        </button>
      ) : locked ? (
        <button
          {...trig}
          data-testid={`script-locked-${guide.slug}`}
          className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-dashed border-[#CBD5E1] bg-white px-2.5 py-1 font-mono text-[11px] font-semibold text-slate-500"
        >
          <Lock aria-hidden="true" className="size-3" />
          <span className="max-w-[320px] truncate">{guide.name} · {tier}</span>
        </button>
      ) : (
        <button
          {...trig}
          aria-label={label}
          title={label}
          data-testid={`script-help-${guide.slug}`}
          // -my: dokunma alanı satırı yükseltip grafiği kısaltmaz
          className={`inline-flex shrink-0 cursor-pointer items-center focus-visible:outline-2 focus-visible:outline-emerald-500 ${
            compact ? "-my-[3px] h-8 w-8 !min-w-8 justify-start pl-[5px]" : "-my-2 -ml-1.5 h-10 w-10 !min-w-10 justify-center"
          }`}
        >
          <span
            aria-hidden="true"
            className="flex size-4 items-center justify-center rounded-full border border-[#CBD5E1] font-mono text-[10px] font-bold text-slate-500"
          >
            ?
          </span>
        </button>
      )}
      {open && (
        <div
          data-testid="script-guide-backdrop"
          onClick={(event) => {
            event.stopPropagation();
            if (event.target === event.currentTarget) close();
          }}
          className="fixed top-0 right-0 bottom-0 left-0 z-[1000] flex cursor-default items-center justify-center bg-[rgb(0_0_0/0.4)] p-3"
        >
          <div
            ref={card}
            id={id}
            // "dialog" rolü değil: tema kuralları kartın görünümünü değiştirirdi
            role="group"
            aria-label={guide.name}
            data-testid="script-guide"
            className="relative max-h-full w-full max-w-[360px] overflow-y-auto rounded-lg border border-[#1E293B] bg-popover p-4 text-left font-sans text-[13px] leading-snug text-slate-300 shadow-xl"
          >
            <button
              type="button"
              onClick={close}
              aria-label={isEn ? "Close" : "Kapat"}
              data-testid="script-guide-close"
              className="absolute top-1 right-1 flex h-10 w-10 cursor-pointer items-center justify-center rounded-md text-slate-400 focus-visible:outline-2 focus-visible:outline-emerald-400"
            >
              <X aria-hidden="true" className="size-4" />
            </button>
            <p className="pr-9 text-sm font-bold whitespace-normal text-white">{guide.name}</p>
            {locked && (
              <p className="mt-0.5 text-xs font-semibold text-emerald-300">
                {tier} ·{" "}
                {guide.pro
                  ? isEn ? "Coming soon" : "Yakında"
                  : isEn ? "Unlocks when you sign in" : "Giriş yapınca açılır"}
              </p>
            )}
            <ul className="mt-2 list-disc space-y-1.5 pl-4 whitespace-normal">
              {(isEn ? guide.en : guide.tr).map((line) => (
                <li key={line}>{line}</li>
              ))}
            </ul>
            <p className="mt-2 text-[11px] whitespace-normal text-slate-400">
              {isEn ? "Educational, not investment advice." : "Eğitim amaçlıdır, yatırım tavsiyesi değildir."}
            </p>
            <a
              href={`${SCRIPT_GUIDE_URL}?lang=${isEn ? "en" : "tr"}#${guide.slug}`}
              target="_blank"
              rel="noopener noreferrer"
              className="mt-2 inline-flex min-h-10 items-center font-semibold text-emerald-300 underline"
            >
              {isEn ? "See examples" : "Örnekleri gör"}
            </a>
          </div>
        </div>
      )}
    </>
  );
}
