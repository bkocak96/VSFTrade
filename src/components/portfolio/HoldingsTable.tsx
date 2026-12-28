"use client";

import * as React from "react";
import { ArrowUpDown, History, Pencil, SquarePen, Trash2 } from "lucide-react";
import { ActionMenu, MENU_ITEM } from "@/components/portfolio/ActionMenu";

/**
 * US-224: masaüstü varlık listesi — beş sütun. Tutarlar PortfolioManagementTab'da biçimlenip
 * (gizleme dahil) hazır metin olarak gelir; adet girdisi de oradadır.
 */

export interface HoldingRow {
  id: string;
  ticker: string;
  color: string;
  /** ticker üzerinde ipucu: kategori ve fiyat kaynağı */
  hint: string;
  lots: number;
  quantity: string;
  price: string;
  /** kaynak para birimindeki fiyat (ipucu) */
  nativePrice?: string;
  avgCost: string;
  freeRide: boolean;
  value: string;
  weight: string;
  /** null = maliyet yok */
  pnlPct: string | null;
  pnl: string;
  positive: boolean;
}

export interface HoldingTotal {
  count: number;
  value: string;
  pnlPct: string | null;
  pnl: string;
  positive: boolean;
}

const INITIAL_ROWS = 10;

/** İlk 10 satır; arama veya sınıf seçiliyken (`showAll`) hepsi. Masaüstü ve telefon ortaktır. */
export function useRowLimit<T>(rows: T[], showAll: boolean, isEn: boolean) {
  const [expanded, setExpanded] = React.useState(false);
  return {
    shown: showAll || expanded ? rows : rows.slice(0, INITIAL_ROWS),
    toggle: !showAll && rows.length > INITIAL_ROWS && (
      <button
        type="button"
        aria-expanded={expanded}
        onClick={() => setExpanded((prev) => !prev)}
        className="flex min-h-10 w-full cursor-pointer items-center justify-center border-t border-zinc-800/80 text-xs font-semibold text-zinc-300 hover:bg-slate-500/10"
      >
        {expanded
          ? isEn ? "Show less" : "Daha az göster"
          : isEn ? `Show all (${rows.length})` : `Tümünü göster (${rows.length})`}
      </button>
    ),
  };
}
const HEAD = "px-3 py-2.5 text-right";
const CELL = "px-3 py-2.5 text-right align-top font-mono";
const SUB = "mt-0.5 block text-[11px] font-normal text-zinc-500";

export function HoldingsTable({
  isEn,
  currency,
  rows,
  total,
  showAll,
  sortByPnl,
  onSortPnl,
  quantityEditor,
  onEditQuantity,
  onHistory,
  onEdit,
  confirmingId,
  onAskDelete,
  onDelete,
}: {
  isEn: boolean;
  currency: string;
  rows: HoldingRow[];
  total: HoldingTotal;
  /** arama veya sınıf seçiliyken bütün eşleşenler görünür */
  showAll: boolean;
  sortByPnl: boolean;
  onSortPnl: () => void;
  quantityEditor: { id: string; node: React.ReactNode } | null;
  onEditQuantity: (id: string) => void;
  onHistory: (id: string) => void;
  onEdit: (id: string) => void;
  confirmingId: string | null;
  onAskDelete: (id: string | null) => void;
  onDelete: (id: string) => void;
}) {
  const { shown, toggle } = useRowLimit(rows, showAll, isEn);
  const tone = (positive: boolean) => (positive ? "text-emerald-400" : "text-rose-400");
  const freeRide = (
    <span className="inline-flex rounded border border-emerald-500/40 px-1 text-[10px] font-bold text-emerald-300">
      {isEn ? "FREE RIDE" : "0 MALİYET"}
    </span>
  );

  return (
    <div data-vsf="holdings-table" className="overflow-x-auto">
      <table className="w-full border-collapse text-left">
        <thead>
          <tr className="border-b border-zinc-800/80 text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
            <th className="py-2.5 pl-5 pr-3">{isEn ? "Asset" : "Varlık"}</th>
            <th className={HEAD}>{isEn ? `Price (${currency})` : `Fiyat (${currency})`}</th>
            <th className={HEAD}>{isEn ? "Value" : "Değer"}</th>
            <th className={HEAD} aria-sort={sortByPnl ? "descending" : undefined}>
              <button
                type="button"
                onClick={onSortPnl}
                title={isEn ? "Sort by P&L (%)" : "Kâr/Zarar (%) sırala"}
                className="inline-flex cursor-pointer items-center gap-1 font-semibold uppercase tracking-wider"
              >
                {isEn ? "P&L" : "Kâr / Zarar"}
                <ArrowUpDown aria-hidden="true" className="size-3 opacity-70" />
              </button>
            </th>
            <th className="w-14 py-2.5 pl-2 pr-4">
              <span className="sr-only">{isEn ? "Actions" : "İşlemler"}</span>
            </th>
          </tr>
        </thead>
        <tbody className="divide-y divide-zinc-800/60 text-sm">
          {shown.map((row) => (
            <tr key={row.id} data-testid={`holding-${row.ticker}`} className="hover:bg-slate-500/5">
              <td className="py-2.5 pl-5 pr-3 align-top">
                <button
                  type="button"
                  onClick={() => onHistory(row.id)}
                  title={`${row.hint} · ${isEn ? "Purchase history" : "Alım geçmişi"}`}
                  className="inline-flex cursor-pointer items-center gap-2 font-mono font-bold text-zinc-100 hover:text-emerald-300"
                >
                  <span aria-hidden="true" className="size-2 rounded-full" style={{ backgroundColor: row.color }} />
                  {row.ticker}
                </button>
                <div className="pl-4 font-mono text-[11px] text-zinc-400">
                  {quantityEditor?.id === row.id ? (
                    quantityEditor.node
                  ) : (
                    <button
                      type="button"
                      onClick={() => onEditQuantity(row.id)}
                      title={isEn ? "Click to quick-edit quantity" : "Adedi hızlı düzenlemek için tıklayın"}
                      className="cursor-pointer hover:text-zinc-200 hover:underline"
                    >
                      {row.quantity}
                    </button>
                  )}
                </div>
              </td>
              <td className={`${CELL} text-zinc-200`} title={row.nativePrice}>
                {row.price}
                <span className={SUB}>
                  {row.freeRide ? freeRide : `${isEn ? "avg" : "ort."} ${row.avgCost}`}
                </span>
              </td>
              <td className={`${CELL} font-bold text-zinc-100`}>
                {row.value}
                <span className={SUB}>{row.weight}</span>
              </td>
              <td className={CELL}>
                {row.pnlPct === null ? (
                  <span className="text-xs text-zinc-500">—</span>
                ) : (
                  <>
                    {row.freeRide ? freeRide : <span className={`font-bold ${tone(row.positive)}`}>{row.pnlPct}</span>}
                    <span className={`mt-0.5 block text-[11px] ${tone(row.positive)}`}>{row.pnl}</span>
                  </>
                )}
              </td>
              <td className="py-2 pl-2 pr-4 text-right align-middle">
                {confirmingId === row.id ? (
                  <span className="inline-flex gap-1.5">
                    <button
                      type="button"
                      autoFocus
                      onClick={() => onDelete(row.id)}
                      className="cursor-pointer rounded-lg border border-rose-500/50 bg-rose-500/20 px-2.5 py-1 text-xs font-semibold text-rose-200"
                    >
                      {isEn ? "Delete" : "Sil"}
                    </button>
                    <button
                      type="button"
                      onClick={() => onAskDelete(null)}
                      className="cursor-pointer rounded-lg border border-zinc-700 px-2 py-1 text-xs text-zinc-300"
                    >
                      {isEn ? "Cancel" : "İptal"}
                    </button>
                  </span>
                ) : (
                  <ActionMenu label={`${row.ticker}: ${isEn ? "actions" : "işlemler"}`}>
                    {(
                      [
                        [History, `${isEn ? "Purchase history" : "Alım geçmişi"} (${row.lots})`, onHistory],
                        [Pencil, isEn ? "Edit" : "Düzenle", onEdit],
                        [SquarePen, isEn ? "Edit quantity" : "Adedi düzenle", onEditQuantity],
                        [Trash2, isEn ? "Delete" : "Sil", onAskDelete],
                      ] as const
                    ).map(([Icon, text, run]) => (
                      <button
                        key={text}
                        type="button"
                        role="menuitem"
                        tabIndex={-1}
                        className={MENU_ITEM}
                        onClick={() => run(row.id)}
                      >
                        <Icon aria-hidden="true" className="size-3.5 text-zinc-400" />
                        {text}
                      </button>
                    ))}
                  </ActionMenu>
                )}
              </td>
            </tr>
          ))}
        </tbody>
        <tfoot data-testid="holdings-total">
          <tr className="border-t border-zinc-700/80 text-sm font-bold">
            <td colSpan={2} className="py-3 pl-5 pr-3 text-xs uppercase tracking-wider text-zinc-300">
              {isEn ? `Total (${total.count} assets)` : `Toplam (${total.count} varlık)`}
            </td>
            <td className={`${CELL} text-zinc-100`}>{total.value}</td>
            <td className={CELL}>
              {total.pnlPct === null ? (
                <span className="text-xs text-zinc-500">{total.pnl || "—"}</span>
              ) : (
                <>
                  <span className={tone(total.positive)}>{total.pnlPct}</span>
                  <span className={`mt-0.5 block text-[11px] font-normal ${tone(total.positive)}`}>{total.pnl}</span>
                </>
              )}
            </td>
            <td />
          </tr>
        </tfoot>
      </table>
      {toggle}
    </div>
  );
}
