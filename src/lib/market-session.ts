/** US-157: Yahoo seans bilgisine göre kapalı piyasadaki seri için sonraki istek zamanı. */
export interface MarketSession {
  start: number;
  end: number;
  /** Yahoo'nun son fiyat zamanı. */
  quoteAt: number;
}

const DAY_MS = 86400000;
const HOUR_MS = 3600000;
/** Gecikmeli kaynağın kapanış fiyatı için kapanıştan sonra beklenen pay. */
const GRACE_MS = 20 * 60000;

/** 0 = sonraki turda yine çek; aksi halde bu zamana kadar istek atma. */
export function nextFetchAfter(now: number, s: MarketSession): number {
  if (now < s.start) return s.start;
  if (now >= s.end + GRACE_MS) {
    let t = s.start + DAY_MS;
    while (t <= now) t += DAY_MS;
    return t;
  }
  // Seans saati içinde ama fiyat eski: tatil / hafta sonu
  if (now - s.start > 30 * 60000 && now - s.quoteAt > 2 * HOUR_MS) return now + HOUR_MS;
  return 0;
}

const g = globalThis as unknown as { __vsfSessions?: Map<string, MarketSession> };
export const marketSessions: Map<string, MarketSession> = (g.__vsfSessions ??= new Map());
