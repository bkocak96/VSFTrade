"use client";

/** US-224/225: tek yığılmış çubuk ve sınıflar; telefonda sınıflar tek satırda yatay kayar. */

export interface AllocationPart {
  id: string;
  label: string;
  pct: number;
  color: string;
}

export function AllocationBar({
  isEn,
  parts,
  filter,
  phone = false,
}: {
  phone?: boolean;
  isEn: boolean;
  parts: AllocationPart[];
  /** verilirse sınıflar grafiği ve listeyi süzen tek filtredir */
  filter?: { value: string; change: (id: string) => void };
}) {
  const pct = (value: number) =>
    isEn ? `${value.toFixed(1)}%` : `%${value.toFixed(1).replace(".", ",")}`;
  const chip = (selected: boolean) =>
    `inline-flex ${phone ? "h-10 shrink-0 whitespace-nowrap" : "h-8"} cursor-pointer items-center gap-1.5 rounded-lg border px-2.5 focus-visible:outline-2 focus-visible:outline-emerald-400 ${
      selected ? "border-emerald-500/50 bg-emerald-500/15 text-emerald-300" : "border-transparent hover:border-zinc-700"
    }`;
  const content = (part: AllocationPart, selected: boolean) => (
    <>
      <span aria-hidden="true" className="size-2 rounded-full" style={{ backgroundColor: part.color }} />
      <span>{part.label}</span>
      <span className={`font-mono font-bold ${selected ? "" : "text-zinc-200"}`}>{pct(part.pct)}</span>
    </>
  );

  return (
    <div>
      <div aria-hidden="true" className="flex h-2 gap-px overflow-hidden rounded-full bg-zinc-800">
        {parts.map((part) => (
          <div
            key={part.id}
            style={{
              width: `${part.pct}%`,
              backgroundColor: part.color,
              opacity: filter && filter.value !== "ALL" && filter.value !== part.id ? 0.3 : 1,
            }}
          />
        ))}
      </div>
      <div
        role={filter ? "group" : undefined}
        aria-label={filter ? (isEn ? "Filter by asset class" : "Varlık sınıfına göre süz") : undefined}
        className={`mt-2 flex items-center gap-x-1 gap-y-1 text-xs text-zinc-400 ${
          phone ? "overflow-x-auto [scrollbar-width:none]" : "flex-wrap"
        }`}
      >
        {filter && (
          <button
            type="button"
            aria-pressed={filter.value === "ALL"}
            onClick={() => filter.change("ALL")}
            className={chip(filter.value === "ALL")}
          >
            {isEn ? "All" : "Tümü"}
          </button>
        )}
        {parts.map((part) =>
          filter ? (
            <button
              key={part.id}
              type="button"
              aria-pressed={filter.value === part.id}
              onClick={() => filter.change(filter.value === part.id ? "ALL" : part.id)}
              className={chip(filter.value === part.id)}
            >
              {content(part, filter.value === part.id)}
            </button>
          ) : (
            <span key={part.id} className={`inline-flex h-8 items-center gap-1.5 ${phone ? "shrink-0 px-1.5 whitespace-nowrap" : "px-2.5"}`}>
              {content(part, false)}
            </span>
          )
        )}
      </div>
    </div>
  );
}
