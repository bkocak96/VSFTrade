"use client";

import * as React from "react";
import { MoreHorizontal } from "lucide-react";

/** US-224: `⋯` menüsü. `fixed` konumlandığı için tablo ve kart kenarında kırpılmaz. */
export function ActionMenu({
  label,
  testId,
  wide = false,
  large = false,
  children,
}: {
  label: string;
  testId?: string;
  wide?: boolean;
  /** telefonda 40 px düğme */
  large?: boolean;
  /** `role="menuitem"` seçilince menü kapanır ve odak düğmeye döner; onay kutulu öğe açık kalır */
  children: React.ReactNode;
}) {
  const [open, setOpen] = React.useState(false);
  const trigger = React.useRef<HTMLButtonElement | null>(null);
  const menu = React.useRef<HTMLDivElement | null>(null);

  const close = React.useCallback(() => {
    setOpen(false);
    trigger.current?.focus({ preventScroll: true });
  }, []);

  const items = () => Array.from(menu.current?.querySelectorAll<HTMLButtonElement>("button:not(:disabled)") ?? []);

  React.useLayoutEffect(() => {
    const el = menu.current;
    const button = trigger.current;
    if (!open || !el || !button) return;
    const rect = button.getBoundingClientRect();
    const below = window.innerHeight - rect.bottom - 8;
    const up = below < el.offsetHeight && rect.top > below;
    el.style.left = `${Math.max(8, rect.right - el.offsetWidth)}px`;
    el.style.top = `${up ? Math.max(8, rect.top - 4 - el.offsetHeight) : rect.bottom + 4}px`;
    el.style.visibility = "visible";
    items()[0]?.focus({ preventScroll: true });
  }, [open]);

  React.useEffect(() => {
    if (!open) return;
    const outside = (event: Event) => {
      const target = event.target as Node;
      if (!menu.current?.contains(target) && !trigger.current?.contains(target)) setOpen(false);
    };
    const dismiss = () => setOpen(false);
    document.addEventListener("pointerdown", outside, true);
    window.addEventListener("scroll", outside, true);
    window.addEventListener("resize", dismiss);
    return () => {
      document.removeEventListener("pointerdown", outside, true);
      window.removeEventListener("scroll", outside, true);
      window.removeEventListener("resize", dismiss);
    };
  }, [open]);

  const keys = (event: React.KeyboardEvent) => {
    if (event.key === "Escape") {
      event.stopPropagation();
      close();
      return;
    }
    if (event.key === "Tab") {
      // odak düğmeye döner, sekme oradan sürer
      close();
      return;
    }
    const list = items();
    const at = list.indexOf(document.activeElement as HTMLButtonElement);
    const next =
      event.key === "ArrowDown" ? at + 1
      : event.key === "ArrowUp" ? at - 1
      : event.key === "Home" ? 0
      : event.key === "End" ? list.length - 1
      : null;
    if (next === null) return;
    event.preventDefault();
    list[(next + list.length) % list.length]?.focus();
  };

  return (
    <>
      <button
        ref={trigger}
        type="button"
        data-testid={testId}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={label}
        title={label}
        onClick={() => setOpen((prev) => !prev)}
        className={`inline-flex ${large ? "size-10" : "size-9"} shrink-0 cursor-pointer items-center justify-center rounded-lg border border-zinc-800 text-zinc-300 hover:border-zinc-700 focus-visible:outline-2 focus-visible:outline-emerald-400`}
      >
        <MoreHorizontal aria-hidden="true" className="size-4" />
      </button>
      {open && (
        <div
          ref={menu}
          role="menu"
          aria-label={label}
          onKeyDown={keys}
          onClick={(event) => {
            // Balonlanma aşamasında: önce öğenin kendi işi çalışır. Yakalama aşamasında kapatmak
            // gerçek tıklamada düğmeyi işi çalışmadan DOM'dan kaldırıyordu (US-225)
            if ((event.target as Element).closest('[role="menuitem"]')) close();
          }}
          style={{ visibility: "hidden", top: 0, left: 0 }}
          className={`fixed z-50 max-h-[80vh] overflow-y-auto rounded-lg border border-zinc-700 bg-popover p-1 text-left font-sans text-xs font-normal normal-case tracking-normal text-zinc-200 shadow-xl ${
            wide ? "w-64" : "w-48"
          }`}
        >
          {children}
        </div>
      )}
    </>
  );
}

export const MENU_ITEM =
  "flex min-h-9 w-full cursor-pointer items-center gap-2 px-2.5 text-left text-xs hover:bg-slate-500/15 focus-visible:bg-slate-500/15 focus-visible:outline-none disabled:cursor-default disabled:opacity-40";
