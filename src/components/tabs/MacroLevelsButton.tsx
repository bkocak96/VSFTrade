"use client";

import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import { Layers, Loader2 } from "lucide-react";

interface Item {
  timeframe: string;
  status: "unchanged" | "running" | "completed" | "failed";
  zonesCount?: number;
  levelsCount?: number;
  error?: string;
  errorEn?: string;
}

interface Run {
  ticker: string;
  category: string;
  startedAt: number;
  items: Item[];
}

const STATUS_TEXT: Record<Item["status"], { tr: string; en: string }> = {
  unchanged: { tr: "değişmedi", en: "unchanged" },
  running: { tr: "çalışıyor", en: "running" },
  completed: { tr: "tamamlandı", en: "completed" },
  failed: { tr: "başarısız", en: "failed" },
};

const TIMEFRAMES = ["1D", "3D", "1W"];

/** US-152: Rapor üretmeden seçilen dilimlerin (US-165) makro seviyelerini üretir. */
export function MacroLevelsButton({
  isEn,
  hidden,
  categories,
  defaultCategory,
}: {
  isEn: boolean;
  hidden: boolean;
  categories: readonly string[];
  defaultCategory: string;
}) {
  const [open, setOpen] = useState(false);
  const [ticker, setTicker] = useState("");
  const [category, setCategory] = useState(defaultCategory);
  const [note, setNote] = useState("");
  const [timeframes, setTimeframes] = useState<string[]>(["1D"]);
  const [submitting, setSubmitting] = useState(false);
  const [run, setRun] = useState<Run | null>(null);
  const [error, setError] = useState<string | null>(null);

  const running = Boolean(run?.items.some((i) => i.status === "running"));
  const busy = submitting || running;

  useEffect(() => {
    if (!run || !running) return;
    const params = new URLSearchParams({
      ticker: run.ticker,
      category: run.category,
      startedAt: String(run.startedAt),
      timeframes: run.items.map((i) => i.timeframe).join(","),
    });
    const timer = setInterval(async () => {
      try {
        const res = await fetch(`/api/ta-levels/generate?${params}`, {
          cache: "no-store",
        });
        if (!res.ok) return;
        const data = await res.json();
        if (Array.isArray(data.items)) {
          setRun((prev) =>
            prev?.startedAt === run.startedAt
              ? { ...prev, items: data.items }
              : prev
          );
        }
      } catch {
        // sonraki turda yeniden denenir
      }
    }, 5000);
    return () => clearInterval(timer);
  }, [run, running]);

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (busy || !ticker.trim() || timeframes.length === 0) return;
    setSubmitting(true);
    setError(null);
    setRun(null);
    try {
      const res = await fetch("/api/ta-levels/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ticker,
          category,
          timeframes,
          customNote: note.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error((isEn && data.errorEn) || data.error || "");
      }
      setRun({
        ticker: data.ticker,
        category: data.category,
        startedAt: data.startedAt,
        items: data.items,
      });
    } catch (err) {
      setError(
        (err instanceof Error && err.message) ||
          (isEn
            ? "Could not start the macro levels job."
            : "Makro seviye işi başlatılamadı.")
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <>
      {!hidden && (
        <Button
          type="button"
          size="sm"
          onClick={() => {
            setError(null);
            if (!busy) setTimeframes(["1D"]);
            setOpen(true);
          }}
          className="h-8 gap-1.5 rounded-[2px] bg-[#1ECB85] hover:bg-[#1ECB85]/90 text-[#0C0F16] font-semibold text-xs px-3.5 cursor-pointer"
        >
          {busy ? (
            <Loader2 className="size-3.5 animate-spin" />
          ) : (
            <Layers className="size-3.5" />
          )}
          <span>
            {busy
              ? isEn
                ? `${run?.ticker ?? ticker} Levels running...`
                : `${run?.ticker ?? ticker} Seviyeler çalışıyor...`
              : isEn
              ? "Generate Macro Levels"
              : "Makro Seviyeleri Üret"}
          </span>
        </Button>
      )}

      <Dialog open={open && !hidden} onOpenChange={setOpen}>
        <DialogContent className="sm:max-w-[520px] max-h-[92vh] overflow-y-auto bg-[#0e1117] border border-zinc-800 text-zinc-100">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-lg font-bold text-white">
              <Layers className="size-5 text-emerald-400" />
              <span>
                {isEn ? "Generate Macro Levels" : "Makro Seviyeleri Üret"}
              </span>
            </DialogTitle>
            <DialogDescription className="text-xs text-zinc-400">
              {isEn
                ? "TA Bot updates the “VSF — TA Agent Levels (1D)” indicator levels for the selected timeframes only. No report is generated."
                : "TA Bot, “VSF — TA Agent Levels (1D)” indikatöründe yalnızca seçilen zaman dilimlerinin seviyelerini günceller. Rapor üretilmez."}
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={submit} className="space-y-4">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {categories.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  disabled={busy}
                  onClick={() => setCategory(cat)}
                  className={`rounded-lg border px-3 py-2 font-mono text-xs font-bold transition-all cursor-pointer ${
                    category === cat
                      ? "border-emerald-500/70 bg-emerald-500/15 text-emerald-200"
                      : "border-zinc-800 bg-[#090b10] text-zinc-400 hover:border-zinc-700 hover:text-zinc-200"
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>
            <div
              role="group"
              aria-label={isEn ? "Timeframes" : "Zaman dilimleri"}
              className="grid grid-cols-3 gap-2"
            >
              {TIMEFRAMES.map((tf) => {
                const selected = timeframes.includes(tf);
                return (
                  <button
                    key={tf}
                    type="button"
                    disabled={busy}
                    aria-pressed={selected}
                    onClick={() =>
                      setTimeframes((prev) =>
                        TIMEFRAMES.filter((t) =>
                          t === tf ? !prev.includes(t) : prev.includes(t)
                        )
                      )
                    }
                    className={`rounded-lg border px-3 py-2 font-mono text-xs font-bold transition-all cursor-pointer ${
                      selected
                        ? "border-emerald-500/70 bg-emerald-500/15 text-emerald-200"
                        : "border-zinc-800 bg-[#090b10] text-zinc-400 hover:border-zinc-700 hover:text-zinc-200"
                    }`}
                  >
                    {tf}
                  </button>
                );
              })}
            </div>
            <Input
              value={ticker}
              disabled={busy}
              onChange={(e) => setTicker(e.target.value.toUpperCase())}
              placeholder={isEn ? "Asset symbol, e.g. BTC" : "Varlık sembolü, örn. BTC"}
              className="h-10 bg-[#090b10] border-zinc-800 font-mono text-base font-bold uppercase text-zinc-100 placeholder:text-zinc-600 focus-visible:border-emerald-500"
              autoFocus
              required
            />
            <Textarea
              value={note}
              disabled={busy}
              onChange={(e) => setNote(e.target.value)}
              placeholder={
                isEn
                  ? "Optional note for TA Bot (e.g. 0'dan analiz yap)"
                  : "TA Bot için isteğe bağlı not (örn. 0'dan analiz yap)"
              }
              className="bg-[#090b10] border-zinc-800 text-sm text-zinc-100 placeholder:text-zinc-600"
            />

            {error && <div className="text-xs text-red-400">{error}</div>}
            {run && (
              <div className="space-y-1 font-mono text-[11px] text-zinc-300">
                {run.items.map((item) => (
                  <div key={item.timeframe}>
                    {run.ticker} {item.timeframe}:{" "}
                    {STATUS_TEXT[item.status][isEn ? "en" : "tr"]}
                    {item.status === "failed" && (
                      <span className="text-red-400">
                        {" — "}
                        {isEn ? item.errorEn : item.error}
                      </span>
                    )}
                  </div>
                ))}
              </div>
            )}

            <DialogFooter className="pt-2 border-t border-zinc-800 gap-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => setOpen(false)}
                className="border-zinc-700 bg-zinc-900 text-zinc-300 hover:bg-zinc-800 cursor-pointer"
              >
                {isEn ? "Close" : "Kapat"}
              </Button>
              <Button
                type="submit"
                disabled={busy || !ticker.trim() || timeframes.length === 0}
                className="font-semibold gap-1.5 cursor-pointer bg-emerald-500 hover:bg-emerald-400 text-zinc-950"
              >
                {busy && <Loader2 className="size-4 animate-spin" />}
                <span>
                  {busy
                    ? isEn
                      ? "Running..."
                      : "Çalışıyor..."
                    : isEn
                    ? "Generate"
                    : "Üret"}
                </span>
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}
