"use client";

import * as React from "react";
import { ChevronDown, History, Pencil, Trash2 } from "lucide-react";
import { useRowLimit } from "@/components/portfolio/HoldingsTable";

/**
 * US-212/225: Portfolio'nun telefondaki varlık satırları.
 * Tutarlar PortfolioManagementTab'da biçimlenip (gizleme dahil) hazır metin olarak gelir.
 */
export interface PhoneHolding {
  id: string;
  ticker: string;
  color: string;
  quantity: string;
  weight: string;
  value: string;
  pct: string;
  pctClass: string;
  avgCost: string;
  price: string;
  pnl: string;
  lots: number;
}

export function PhoneHoldingList({
  isEn,
  rows,
  total,
  showAll,
  quantityEditor,
  onEditQuantity,
  onHistory,
  onEdit,
  confirmingId,
  onAskDelete,
  onDelete,
}: {
  isEn: boolean;
  rows: PhoneHolding[];
  showAll: boolean;
  total: { count: number; value: string; pct: string; pctClass: string; pnl: string };
  /** Adet düzenleniyorsa o satırın girdisi */
  quantityEditor: { id: string; node: React.ReactNode } | null;
  onEditQuantity: (id: string) => void;
  onHistory: (id: string) => void;
  onEdit: (id: string) => void;
  confirmingId: string | null;
  onAskDelete: (id: string | null) => void;
  onDelete: (id: string) => void;
}) {
  const [openId, setOpenId] = React.useState<string | null>(null);
  const { shown, toggle } = useRowLimit(rows, showAll, isEn);
  const action = "flex size-10 cursor-pointer items-center justify-center border border-zinc-800 text-zinc-300";
  const field = (label: string, value: React.ReactNode) => (
    <div className="min-w-0">
      <dt className="text-[11px] text-zinc-500">{label}</dt>
      <dd className="font-mono text-sm break-words text-zinc-200">{value}</dd>
    </div>
  );

  return (
    <div data-vsf="pf-holdings">
      <ul>
        {shown.map((row) => {
          const open = openId === row.id;
          return (
            <li key={row.id} data-testid={`holding-${row.ticker}`} className="border-b border-zinc-800/80">
              <button
                type="button"
                aria-expanded={open}
                onClick={() => setOpenId(open ? null : row.id)}
                data-vsf="pf-row"
                className="flex w-full cursor-pointer items-center gap-2 px-3 text-left"
              >
                <span className="min-w-0 flex-1">
                  <span className="flex items-center gap-1.5 font-mono text-[15px] font-bold text-zinc-100">
                    <span aria-hidden="true" data-vsf="pf-dot" style={{ backgroundColor: row.color }} />
                    {row.ticker}
                  </span>
                  <span className="block truncate font-mono text-xs text-zinc-400">
                    {row.quantity} · {row.weight}
                  </span>
                </span>
                <span className="shrink-0 text-right font-mono">
                  <span className="block text-[15px] font-bold text-zinc-100">{row.value}</span>
                  <span className={`block text-xs font-bold ${row.pctClass}`}>{row.pct}</span>
                </span>
                <ChevronDown aria-hidden="true" className={`size-4 shrink-0 text-zinc-500 ${open ? "rotate-180" : ""}`} />
              </button>
              {open && (
                <div className="px-3 pt-2 pb-3">
                  <dl className="grid grid-cols-2 gap-x-3 gap-y-2">
                    {field(isEn ? "Avg cost" : "Ort. maliyet", row.avgCost)}
                    {field(isEn ? "Unit price" : "Birim fiyat", row.price)}
                    {field(isEn ? "P&L" : "Kâr / zarar", <span className={row.pctClass}>{row.pnl}</span>)}
                    {field(isEn ? "Weight" : "Ağırlık", row.weight)}
                  </dl>
                  <p className="mt-2 text-[11px] text-zinc-500">{isEn ? "Quantity" : "Adet"}</p>
                  <div className="flex items-center justify-between gap-2">
                    {quantityEditor?.id === row.id ? (
                      quantityEditor.node
                    ) : (
                      <button
                        type="button"
                        onClick={() => onEditQuantity(row.id)}
                        aria-label={isEn ? `Edit quantity: ${row.quantity}` : `Adedi düzenle: ${row.quantity}`}
                        className="flex min-w-0 cursor-pointer items-center gap-1.5 border border-zinc-800 px-2 font-mono text-sm text-zinc-200"
                      >
                        <span className="truncate">{row.quantity}</span>
                        <Pencil aria-hidden="true" className="size-3 shrink-0 text-zinc-500" />
                      </button>
                    )}
                    {confirmingId === row.id ? (
                      <div className="flex shrink-0 gap-1.5">
                        <button
                          type="button"
                          onClick={() => onDelete(row.id)}
                          className="cursor-pointer border border-rose-500/50 bg-rose-500/20 px-3 text-xs font-semibold text-rose-200"
                        >
                          {isEn ? "Delete" : "Sil"}
                        </button>
                        <button
                          type="button"
                          onClick={() => onAskDelete(null)}
                          className="cursor-pointer border border-zinc-700 px-3 text-xs text-zinc-300"
                        >
                          {isEn ? "Cancel" : "İptal"}
                        </button>
                      </div>
                    ) : (
                      quantityEditor?.id !== row.id && (
                        <div className="flex shrink-0 gap-1.5">
                          <button
                            type="button"
                            className={action}
                            onClick={() => onHistory(row.id)}
                            aria-label={`${isEn ? "Purchase history" : "Alım geçmişi"} (${row.lots})`}
                          >
                            <History aria-hidden="true" className="size-4" />
                          </button>
                          <button type="button" className={action} onClick={() => onEdit(row.id)} aria-label={isEn ? "Edit" : "Düzenle"}>
                            <Pencil aria-hidden="true" className="size-4" />
                          </button>
                          <button type="button" className={action} onClick={() => onAskDelete(row.id)} aria-label={isEn ? "Delete" : "Sil"}>
                            <Trash2 aria-hidden="true" className="size-4" />
                          </button>
                        </div>
                      )
                    )}
                  </div>
                </div>
              )}
            </li>
          );
        })}
      </ul>
      {toggle}
      <div data-testid="holdings-total" className="flex items-center gap-2 px-3 py-2">
        <span className="min-w-0 flex-1">
          <span className="block text-[15px] font-bold text-zinc-100">{isEn ? "Total" : "Toplam"}</span>
          <span className="block text-xs text-zinc-400">
            {total.count} {isEn ? "assets" : "varlık"}
          </span>
        </span>
        <span className="shrink-0 text-right font-mono">
          <span className="block text-[15px] font-bold text-zinc-100">{total.value}</span>
          <span className={`block text-xs font-bold ${total.pctClass}`}>
            {total.pct}
            {total.pnl && ` · ${total.pnl}`}
          </span>
        </span>
        <span aria-hidden="true" className="size-4 shrink-0" />
      </div>
    </div>
  );
}
