"use client";

import * as React from "react";
import { Loader2, RefreshCw, SlidersHorizontal, X } from "lucide-react";
import { ScriptHelp } from "@/components/ScriptHelp";
import type { ScriptGuide } from "@/lib/script-guide";

export interface PhoneScriptRow {
  id: string;
  name: string;
  guide?: ScriptGuide;
  /** "?" rehber düğmesi */
  help: boolean;
  active: boolean;
  mounting: boolean;
  error?: string;
}

/**
 * US-212: telefonda script seçimi. Tek satırlık şerit (düğme + açık scriptler) ve grafiği
 * karartmayan alt panel. Renkler Charts temasıyla (vsf-chart-dark) aynı sınıflardan gelir.
 */
export function PhoneScripts({
  isEn,
  pending,
  technical,
  onchain,
  locked,
  onToggle,
  onClear,
  onReload,
  reloading,
}: {
  isEn: boolean;
  pending: boolean;
  technical: PhoneScriptRow[];
  onchain: PhoneScriptRow[];
  locked: ScriptGuide[];
  onToggle: (id: string) => void;
  onClear: () => void;
  onReload?: () => void;
  reloading: boolean;
}) {
  const [open, setOpen] = React.useState(false);
  const [drag, setDrag] = React.useState(0);
  const dragStart = React.useRef<number | null>(null);
  const trigger = React.useRef<HTMLButtonElement | null>(null);
  const sheet = React.useRef<HTMLDivElement | null>(null);
  const active = [...technical, ...onchain].filter((s) => s.active);
  const title = isEn ? "Scripts" : "Scriptler";

  const close = React.useCallback(() => {
    setOpen(false);
    setDrag(0);
  }, []);

  // Panel açıkken grafik kartı panelin üstünde kalan boşluğa sığar. Genişlik değişmediği için
  // grafiğin zaman aralığı korunur; kapanınca kart eski boyuna döner.
  React.useLayoutEffect(() => {
    const button = trigger.current;
    const card = button?.closest<HTMLElement>('[data-vsf="chart-card"]');
    const panel = sheet.current;
    if (!open || !card || !panel) return;
    window.scrollTo(0, 0);
    card.setAttribute("data-sheet-open", "");
    const fit = () => {
      const height = window.innerHeight - panel.offsetHeight - card.getBoundingClientRect().top;
      card.style.flex = "none";
      card.style.height = `${Math.max(120, Math.floor(height))}px`;
    };
    fit();
    const observer = new ResizeObserver(fit);
    observer.observe(panel);
    window.addEventListener("resize", fit);
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", fit);
      card.removeAttribute("data-sheet-open");
      card.style.flex = "";
      card.style.height = "";
      // Şerit panel açıkken gizli olduğu için odak ancak geri göründükten sonra döner
      button?.focus({ preventScroll: true });
    };
  }, [open]);

  React.useEffect(() => {
    if (!open) return;
    sheet.current?.focus();
    const outside = (event: PointerEvent) => {
      const target = event.target as Node;
      if (!sheet.current?.contains(target) && !trigger.current?.contains(target)) close();
    };
    const escape = (event: KeyboardEvent) => {
      // Açık rehber kartı Esc'i kendisi yakalar, buraya ulaşmaz
      if (event.key === "Escape") close();
    };
    // Grafik tuvali olayı yutabildiği için yakalama aşamasında dinlenir
    document.addEventListener("pointerdown", outside, true);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("pointerdown", outside, true);
      document.removeEventListener("keydown", escape);
    };
  }, [open, close]);

  const endDrag = () => {
    if (dragStart.current === null) return;
    dragStart.current = null;
    if (drag > 60) close();
    else setDrag(0);
  };

  const renderRow = (row: PhoneScriptRow) => (
    <div key={row.id} data-vsf="script-item" className="flex items-center gap-2 border-b border-[#E2E8F0]">
      <div className="min-w-0 flex-1 cursor-pointer" onClick={() => onToggle(row.id)}>
        <span className="block truncate text-sm font-semibold text-[#0C0F16]">{row.name}</span>
        {row.error ? (
          <span className="block truncate text-xs text-rose-700">
            {isEn ? "Error" : "Hata"}: {row.error}
          </span>
        ) : row.mounting ? (
          <span className="block text-xs text-slate-500">{isEn ? "Loading..." : "Yükleniyor..."}</span>
        ) : (
          row.guide && <span className="block truncate text-xs text-slate-500">{(isEn ? row.guide.en : row.guide.tr)[0]}</span>
        )}
      </div>
      {row.mounting && <Loader2 aria-hidden="true" className="size-3.5 shrink-0 animate-spin text-[#10B981]" />}
      {row.help && row.guide && <ScriptHelp guide={row.guide} isEn={isEn} />}
      <button
        type="button"
        role="switch"
        aria-checked={row.active}
        aria-label={row.name}
        onClick={() => onToggle(row.id)}
        className="flex h-10 w-11 shrink-0 cursor-pointer items-center justify-end"
      >
        <span
          aria-hidden="true"
          data-vsf="switch-track"
          className={`flex h-6 w-10 items-center px-0.5 ${row.active ? "justify-end bg-[#10B981]" : "justify-start bg-[#CBD5E1]"}`}
        >
          <span data-vsf="switch-knob" />
        </span>
      </button>
    </div>
  );

  const group = (heading: string, rows: PhoneScriptRow[], guides: ScriptGuide[]) =>
    (rows.length > 0 || guides.length > 0) && (
      <section>
        <h4 className="pt-2 text-[11px] font-bold tracking-wider text-slate-500 uppercase">{heading}</h4>
        {rows.map(renderRow)}
        {guides.map((g) => (
          <ScriptHelp key={g.slug} guide={g} isEn={isEn} locked row />
        ))}
      </section>
    );

  return (
    <>
      <div data-vsf="script-strip" className="flex shrink-0 items-center gap-1.5 border-t border-[#E2E8F0] bg-[#F8FAFC] px-2">
        <button
          ref={trigger}
          type="button"
          data-testid="script-sheet-button"
          aria-expanded={open}
          onClick={() => (open ? close() : setOpen(true))}
          className="inline-flex shrink-0 cursor-pointer items-center gap-1.5 border border-[#CBD5E1] bg-white px-2.5 text-[13px] font-bold text-[#0C0F16]"
        >
          <SlidersHorizontal aria-hidden="true" className="size-3.5" />
          {title}
          {active.length > 0 && (
            <span className="bg-[#0C0F16] px-1.5 py-0.5 text-[11px] leading-none text-[#1ECB85]">{active.length}</span>
          )}
        </button>
        {pending ? (
          <span className="truncate text-xs text-slate-500">{isEn ? "Loading scripts..." : "Scriptler yükleniyor..."}</span>
        ) : active.length === 0 ? (
          <span className="truncate text-xs text-slate-500">{isEn ? "Choose scripts" : "Script seçin"}</span>
        ) : (
          <div data-vsf="script-chips" className="flex min-w-0 flex-1 gap-1 overflow-x-auto">
            {active.map((s) => (
              <button
                key={s.id}
                type="button"
                aria-label={`${s.name}: ${isEn ? "turn off" : "kapat"}`}
                onClick={() => onToggle(s.id)}
                className="flex shrink-0 cursor-pointer items-center"
              >
                <span
                  className={`flex items-center gap-1 border px-2 py-1 text-xs font-semibold whitespace-nowrap ${
                    s.error ? "border-rose-400 bg-rose-50 text-rose-700" : "border-[#CBD5E1] bg-white text-[#0C0F16]"
                  }`}
                >
                  {s.mounting && <Loader2 aria-hidden="true" className="size-3 animate-spin" />}
                  {s.name}
                  <X aria-hidden="true" className="size-3 text-slate-500" />
                </span>
              </button>
            ))}
          </div>
        )}
      </div>

      {open && (
        <div
          ref={sheet}
          role="dialog"
          aria-label={title}
          tabIndex={-1}
          data-vsf="script-sheet"
          style={drag ? { transform: `translateY(${drag}px)` } : undefined}
          className="flex flex-col border-t border-[#CBD5E1] bg-white text-[#0C0F16] outline-none"
        >
          <div
            data-vsf="sheet-grip"
            className="shrink-0 border-b border-[#E2E8F0] px-3"
            onPointerDown={(e) => {
              if ((e.target as HTMLElement).closest("button")) return;
              dragStart.current = e.clientY;
              e.currentTarget.setPointerCapture(e.pointerId);
            }}
            onPointerMove={(e) => {
              if (dragStart.current !== null) setDrag(Math.max(0, e.clientY - dragStart.current));
            }}
            onPointerUp={endDrag}
            onPointerCancel={endDrag}
          >
            <div aria-hidden="true" data-vsf="sheet-handle" className="mx-auto bg-[#CBD5E1]" />
            <div className="flex items-center gap-2">
              <h3 className="flex-1 text-[15px] font-bold">{title}</h3>
              {active.length > 0 && (
                <button type="button" onClick={onClear} className="cursor-pointer px-2 text-xs font-semibold text-slate-600">
                  {isEn ? "Turn off all" : "Tümünü Kapat"}
                </button>
              )}
              {onReload && (
                <button
                  type="button"
                  onClick={onReload}
                  aria-label={isEn ? "Reload script list" : "Script listesini yenile"}
                  className="flex w-10 cursor-pointer items-center justify-center text-slate-500"
                >
                  <RefreshCw aria-hidden="true" className={`size-4 ${reloading ? "animate-spin" : ""}`} />
                </button>
              )}
              <button
                type="button"
                onClick={close}
                aria-label={isEn ? "Close" : "Kapat"}
                className="flex w-10 cursor-pointer items-center justify-center text-slate-600"
              >
                <X aria-hidden="true" className="size-4" />
              </button>
            </div>
          </div>
          <div className="min-h-0 overflow-y-auto overscroll-contain px-3 pb-3">
            {pending ? (
              <p className="py-4 text-sm text-slate-500">{isEn ? "Loading scripts..." : "Scriptler yükleniyor..."}</p>
            ) : (
              <>
                {group(
                  isEn ? "Technical analysis" : "Teknik analiz",
                  technical,
                  locked.filter((g) => g.slug !== "macro-accumulation-zones")
                )}
                {group("On-chain", onchain, locked.filter((g) => g.slug === "macro-accumulation-zones"))}
              </>
            )}
          </div>
        </div>
      )}
    </>
  );
}
