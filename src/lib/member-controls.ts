/** US-187: üçlü menü ile hesap, dil ve tema anahtarlarının ortak görünümü. */
// Kap `div` değildir: tema dosyalarındaki `div.rounded-xl` kuralları zemini değiştirirdi
export const SEGMENT_GROUP = "flex shrink-0 items-center gap-0.5 rounded-xl bg-slate-500/10 p-0.5";

export const SEGMENT =
  "inline-flex h-10 cursor-pointer items-center justify-center gap-1.5 whitespace-nowrap !rounded-[10px] text-xs font-medium transition-colors duration-150 motion-reduce:transition-none focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-emerald-400 sm:text-sm";

export const segmentState = (selected: boolean) =>
  selected ? "bg-slate-500/25 text-white" : "text-slate-400 hover:bg-slate-500/15";
