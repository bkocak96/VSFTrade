/**
 * US-157: Dış kaynak koruması. Sağlayıcı başına aynı anda 1 istek, istekler arasında
 * kısa rastgele bekleme, 429/418/403'te yalnızca o sağlayıcı bekler.
 * Ayrıca sembol kilidi ve "elle yenileme çalışıyor" sayacı. Durum globalThis'tedir
 * (instrumentation ve route paketleri ayrı modül kopyası kullanır).
 */
export type Provider =
  | "BINANCE"
  | "OKX"
  | "BYBIT"
  | "GATE"
  | "YAHOO"
  | "COINMETRICS"
  | "BLOCKCHAIN"
  | "OTHER";

const COOLDOWN_MIN = [15, 30, 60, 120];
const LIMIT_STATUS = new Set([429, 418, 403]);

export class RateLimitedError extends Error {
  constructor(public provider: Provider, public until: number) {
    const minutes = Math.max(1, Math.ceil((until - Date.now()) / 60000));
    super(
      `Kaynak geçici olarak sınırladı, ${minutes} dk sonra yeniden denenecek / Source is rate-limiting, retrying in ${minutes} min`
    );
    this.name = "RateLimitedError";
  }
}

interface ProviderState {
  chain: Promise<unknown>;
  until: number;
  strikes: number;
  requests: number;
  inFlight: number;
  maxInFlight: number;
}

interface GuardState {
  providers: Map<Provider, ProviderState>;
  locks: Map<string, Promise<unknown>>;
  manual: number;
}

const g = globalThis as unknown as { __vsfGuard?: GuardState };
const state: GuardState = (g.__vsfGuard ??= {
  providers: new Map(),
  locks: new Map(),
  manual: 0,
});

function providerState(p: Provider): ProviderState {
  let s = state.providers.get(p);
  if (!s) {
    s = { chain: Promise.resolve(), until: 0, strikes: 0, requests: 0, inFlight: 0, maxInFlight: 0 };
    state.providers.set(p, s);
  }
  return s;
}

export function providerOf(url: string): Provider {
  const host = new URL(url).hostname;
  if (host.includes("binance")) return "BINANCE";
  if (host.includes("okx")) return "OKX";
  if (host.includes("bybit")) return "BYBIT";
  if (host.includes("gateio")) return "GATE";
  if (host.includes("yahoo")) return "YAHOO";
  if (host.includes("coinmetrics")) return "COINMETRICS";
  if (host.includes("blockchain")) return "BLOCKCHAIN";
  return "OTHER";
}

export function isCooling(p: Provider): boolean {
  return providerState(p).until > Date.now();
}

/** Aynı sağlayıcıya istekler sıraya girer. Gövde de kilit içinde okunur. */
export function guardedRequest(
  url: string,
  headers: Record<string, string>,
  timeoutMs = 10000
): Promise<{ status: number; text: string }> {
  const provider = providerOf(url);
  const s = providerState(provider);
  const run = async () => {
    if (s.until > Date.now()) throw new RateLimitedError(provider, s.until);
    await new Promise((r) => setTimeout(r, 100 + Math.random() * 150));
    s.requests++;
    s.inFlight++;
    s.maxInFlight = Math.max(s.maxInFlight, s.inFlight);
    try {
      const res = await fetch(url, {
        headers,
        cache: "no-store",
        signal: AbortSignal.timeout(timeoutMs),
      });
      if (LIMIT_STATUS.has(res.status)) {
        const retryAfter = Number(res.headers.get("retry-after"));
        const ms =
          retryAfter > 0
            ? retryAfter * 1000
            : COOLDOWN_MIN[Math.min(s.strikes, COOLDOWN_MIN.length - 1)] * 60000;
        s.strikes++;
        s.until = Date.now() + ms;
        throw new RateLimitedError(provider, s.until);
      }
      s.strikes = 0;
      return { status: res.status, text: await res.text() };
    } finally {
      s.inFlight--;
    }
  };
  const next = s.chain.then(run, run);
  s.chain = next.catch(() => {});
  return next;
}

export function providerSnapshot() {
  return Array.from(state.providers.entries()).map(([provider, s]) => ({
    provider,
    requests: s.requests,
    maxInFlight: s.maxInFlight,
    cooldownUntil: s.until > Date.now() ? new Date(s.until).toISOString() : null,
  }));
}

/** Aynı seri aynı anda iki kez çekilmez: ikinci istek birincinin bitmesini bekler. */
export function withSeriesLock<T>(key: string, fn: () => Promise<T>): Promise<T> {
  const prev = state.locks.get(key) ?? Promise.resolve();
  const next = prev.then(fn, fn);
  state.locks.set(key, next.catch(() => {}));
  return next;
}

/** Elle yenileme sürerken otomatik tur bekler. */
export async function runManual<T>(fn: () => Promise<T>): Promise<T> {
  state.manual++;
  try {
    return await fn();
  } finally {
    state.manual--;
  }
}

export function isManualRunning(): boolean {
  return state.manual > 0;
}
