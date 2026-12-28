"use client";

import * as React from "react";
import { Pencil, Trash2 } from "lucide-react";
import { JournalSummary } from "@/components/JournalSummary";
import { PhoneHoldingList } from "@/components/PortfolioPhone";
import { AllocationBar } from "@/components/portfolio/AllocationBar";
import { HoldingsTable } from "@/components/portfolio/HoldingsTable";
import { PhoneTradeButtons, ValueHeader } from "@/components/portfolio/ValueHeader";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useLanguage } from "@/lib/i18n";
import { usePhoneLayout } from "@/lib/use-phone-layout";

/**
 * US-230: tanıtım sayfalarının örnek görünümleri. Bütün değerler sabit ve uydurmadır; API, depo
 * veya dosya okunmaz. Kapsayıcı `inert` olduğundan işlevler boştur.
 */
const noop = () => {};

// ---------------------------------------------------------------- portföy

const ASSETS = [
  { ticker: "BTC", color: "#f7931a", quantity: 0.2, price: 50000, avg: 40000 },
  { ticker: "ETH", color: "#627eea", quantity: 2, price: 3000, avg: 2400 },
  { ticker: "SOL", color: "#14f195", quantity: 20, price: 150, avg: 160 },
  { ticker: "USDT", color: "#26a17b", quantity: 1000, price: 1, avg: 1 },
];
const TOTAL = ASSETS.reduce((sum, a) => sum + a.quantity * a.price, 0);
const COST = ASSETS.reduce((sum, a) => sum + a.quantity * a.avg, 0);
/** Örnek değer serisi; son nokta bugünkü toplamdır. */
const SERIES = [18400, 18900, 18600, 19200, 19800, 19300, 19700, TOTAL];
const CHART = SERIES.map(
  (value, i) => `${((i / (SERIES.length - 1)) * 700).toFixed(0)},${(150 - ((value - 18000) / 2200) * 140).toFixed(0)}`
).join(" L");

export function PortfolioSample() {
  const { isEn } = useLanguage();
  const phone = usePhoneLayout();
  const number = (value: number, digits = 2) =>
    value.toLocaleString(isEn ? "en-US" : "tr-TR", { minimumFractionDigits: digits, maximumFractionDigits: digits });
  const money = (value: number) => `${number(value)} USDT`;
  const signed = (value: number) => `${value < 0 ? "-" : "+"}${money(Math.abs(value))}`;
  const percent = (value: number) => (isEn ? `${number(Math.abs(value))}%` : `%${number(Math.abs(value))}`);
  const change = (value: number) => `${value < 0 ? "-" : "+"}${percent(value)}`;
  const amount = (value: number) => value.toLocaleString(isEn ? "en-US" : "tr-TR");

  const rows = ASSETS.map((a) => {
    const value = a.quantity * a.price;
    const gain = a.quantity * (a.price - a.avg);
    const weight = (value / TOTAL) * 100;
    return {
      id: a.ticker,
      ticker: a.ticker,
      color: a.color,
      hint: "",
      lots: 1,
      quantity: amount(a.quantity),
      price: money(a.price),
      avgCost: money(a.avg),
      freeRide: false,
      value: money(value),
      weight: percent(weight),
      pnlPct: change((gain / (a.quantity * a.avg)) * 100),
      pnl: signed(gain),
      positive: gain >= 0,
    };
  });
  const gain = TOTAL - COST;
  const total = { count: rows.length, value: money(TOTAL), pnl: signed(gain), positive: gain >= 0 };
  const period = TOTAL - SERIES[0];
  const list = { isEn, showAll: true, quantityEditor: null, confirmingId: null };
  const actions = { onEditQuantity: noop, onHistory: noop, onEdit: noop, onAskDelete: noop, onDelete: noop };
  const card = "rounded-2xl border border-zinc-800/90 bg-[#0d1017]/95";

  return (
    <>
      <div data-vsf="pf-chart" className={`${card} p-5`}>
        <ValueHeader
          isEn={isEn}
          phone={phone}
          label={isEn ? "Total portfolio value" : "Toplam portföy değeri"}
          cashExcluded={false}
          total={money(TOTAL)}
          change={`${signed(period)} · ${change((period / SERIES[0]) * 100)}`}
          positive={period >= 0}
          period={isEn ? "Jun 1 – Jun 30" : "1 Haz – 30 Haz"}
          currency="USDT"
          unit="USDT"
          hidden={false}
          onToggleHidden={noop}
          onBuy={noop}
          onSell={noop}
          sellDisabled={false}
          onScreenshot={noop}
          screenshotDisabled
          details={[]}
        />
        <svg viewBox="0 0 700 160" preserveAspectRatio="none" aria-hidden="true" className="mt-3 h-40 w-full text-emerald-500">
          <path d={`M${CHART} L700,160 L0,160 Z`} fill="currentColor" opacity="0.12" />
          <path d={`M${CHART}`} fill="none" stroke="currentColor" strokeWidth="2" vectorEffect="non-scaling-stroke" />
        </svg>
        {phone && (
          <div className="mt-2">
            <PhoneTradeButtons isEn={isEn} onBuy={noop} onSell={noop} sellDisabled={false} />
          </div>
        )}
      </div>

      <div data-vsf="pf-allocation" className={`${card} p-5`}>
        <AllocationBar
          isEn={isEn}
          phone={phone}
          parts={ASSETS.map((a) => ({ id: a.ticker, label: a.ticker, color: a.color, pct: ((a.quantity * a.price) / TOTAL) * 100 }))}
        />
      </div>

      <div data-vsf="pf-list" className={`${card} overflow-hidden`}>
        {phone ? (
          <PhoneHoldingList
            {...list}
            {...actions}
            rows={rows.map((r) => ({ ...r, pct: r.pnlPct, pctClass: r.positive ? "text-emerald-400" : "text-rose-400" }))}
            total={{ ...total, pct: change((gain / COST) * 100), pctClass: "text-emerald-400" }}
          />
        ) : (
          <HoldingsTable
            {...list}
            {...actions}
            currency="USDT"
            rows={rows}
            total={{ ...total, pnlPct: change((gain / COST) * 100) }}
            sortByPnl={false}
            onSortPnl={noop}
          />
        )}
      </div>
    </>
  );
}

// ---------------------------------------------------------------- journal

const BADGE = {
  Active: "bg-emerald-500/15 text-emerald-400 border-emerald-500/50",
  Pending: "bg-amber-500/15 text-amber-400 border-amber-500/50",
  Final: "bg-zinc-800/80 text-zinc-300 border-zinc-600/60",
};

const SETUPS = [
  {
    ticker: "BTC",
    date: ["2025-06-24", "24.06.2025"],
    status: "Active" as const,
    statusText: ["Active", "Aktif"],
    note: ["Weekly demand zone retested; watching the daily close.", "Haftalık talep bölgesi yeniden test edildi; günlük kapanış izleniyor."],
    chart: true,
  },
  {
    ticker: "ETH",
    date: ["2025-06-18", "18.06.2025"],
    status: "Pending" as const,
    statusText: ["Pending", "Bekleyen"],
    note: ["Waiting for a break above the range high.", "Aralık tepesinin üzerinde kırılım bekleniyor."],
    chart: true,
  },
  {
    ticker: "SOL",
    date: ["2025-06-09", "09.06.2025"],
    status: "Final" as const,
    statusText: ["Final", "Sonuçlandı"],
    note: ["Range completed; notes kept for review.", "Aralık tamamlandı; notlar gözden geçirme için saklandı."],
    chart: false,
  },
];

/** [x, fitil üstü, gövde üstü, gövde altı, fitil altı] */
const CANDLES = [
  [8, 14, 18, 30, 34],
  [20, 10, 14, 24, 28],
  [32, 16, 20, 28, 33],
  [44, 6, 10, 22, 26],
  [56, 4, 7, 16, 20],
];

/** Üye journal'ının satır düzeni; aynı `data-vsf` adlarıyla telefonda karta döner. */
export function JournalSample() {
  const { isEn } = useLanguage();
  const lang = isEn ? 0 : 1;
  const head = isEn ? ["Ticker", "Date", "Status", "Note", "Chart", "Actions"] : ["Parite", "Tarih", "Durum", "Not", "Grafik", "İşlemler"];

  return (
    <div data-vsf="journal-root" className="flex flex-col gap-4">
      <JournalSummary
        items={[
          { label: isEn ? "Active" : "Aktif", value: 1 },
          { label: isEn ? "Pending" : "Bekleyen", value: 1 },
          { label: isEn ? "Tickers" : "Parite", value: 3 },
          { label: isEn ? "Charts" : "Grafik", value: 2 },
        ]}
      />
      <div data-vsf="journal-table" className="overflow-hidden rounded-2xl border border-[#1E293B] bg-[#070B14]/95">
        <Table>
          {/* telefonda kartların üstünde başlık satırı yoktur */}
          <TableHeader className="max-md:!hidden">
            <TableRow className="border-b border-[#1E293B] bg-[#0B101E]">
              {head.map((name) => (
                <TableHead key={name} className="px-4 py-3 text-xs font-medium text-slate-400">
                  {name}
                </TableHead>
              ))}
            </TableRow>
          </TableHeader>
          <TableBody>
            {SETUPS.map((setup) => (
              <TableRow key={setup.ticker} className="border-b border-[#1E293B]/60">
                <TableCell className="py-3.5 pl-5">
                  <span className="font-mono text-sm font-bold text-slate-100">{setup.ticker}</span>
                </TableCell>
                <TableCell className="px-4 py-3.5 font-mono text-xs text-slate-100">{setup.date[lang]}</TableCell>
                <TableCell className="px-4 py-3.5">
                  <span className={`rounded-full border px-3 py-0.5 font-mono text-[11px] font-bold uppercase ${BADGE[setup.status]}`}>
                    {setup.statusText[lang]}
                  </span>
                </TableCell>
                <TableCell className="min-w-[260px] px-4 py-3.5 text-sm whitespace-pre-wrap text-slate-200">
                  {setup.note[lang]}
                </TableCell>
                <TableCell data-empty={!setup.chart || undefined} className="px-4 py-3.5">
                  {setup.chart ? (
                    <svg viewBox="0 0 64 40" aria-hidden="true" className="h-10 w-16 rounded-lg border border-[#26334D] text-emerald-500">
                      {CANDLES.map(([x, high, top, bottom, low]) => (
                        <g key={x} stroke="currentColor">
                          <line x1={x} x2={x} y1={high} y2={low} />
                          <rect x={x - 3} y={top} width="6" height={bottom - top} fill="currentColor" />
                        </g>
                      ))}
                    </svg>
                  ) : (
                    <span data-vsf="long" className="text-xs text-slate-500">—</span>
                  )}
                </TableCell>
                <TableCell className="py-3.5 pr-5">
                  <span className="inline-flex gap-2 text-zinc-400">
                    <Pencil aria-hidden="true" className="size-4" />
                    <Trash2 aria-hidden="true" className="size-4" />
                  </span>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
    </div>
  );
}
