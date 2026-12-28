/**
 * US-169/US-173: Charts yıldızları. Admin ve ziyaretçi tarayıcıda (ayrı anahtarlar),
 * üyeler hesabında (kapıdaki `/api/member/favorites`) saklar.
 */
export interface FavoritesStore {
  subscribe: (listener: () => void) => () => void;
  get: () => string[];
  toggle: (symbol: string) => void;
}

const symbolList = (value: unknown): string[] =>
  Array.isArray(value) ? value.filter((v): v is string => typeof v === "string") : [];

/** Depolama erişilemezse liste yalnızca bellekte kalır. */
function createStore(
  load: (publish: (next: string[]) => void) => string[],
  save: (next: string[], symbol: string, favorite: boolean, publish: (next: string[]) => void) => void
): FavoritesStore {
  const listeners = new Set<() => void>();
  let cache: string[] | null = null;
  const publish = (next: string[]) => {
    cache = next;
    listeners.forEach((listener) => listener());
  };
  const get = () => (cache ??= load(publish));
  return {
    get,
    subscribe: (listener) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    toggle: (symbol) => {
      const current = get();
      const favorite = !current.includes(symbol);
      const next = favorite ? [...current, symbol] : current.filter((s) => s !== symbol);
      publish(next);
      save(next, symbol, favorite, publish);
    },
  };
}

function browserStore(key: string): FavoritesStore {
  return createStore(
    () => {
      try {
        return symbolList(JSON.parse(window.localStorage.getItem(key) ?? "[]"));
      } catch {
        return [];
      }
    },
    (next) => {
      try {
        window.localStorage.setItem(key, JSON.stringify(next));
      } catch {
        // yazılamazsa favori bu oturumda geçerli kalır
      }
    }
  );
}

export const localFavorites = browserStore("vsf-chart-favorites");
export const visitorFavorites = browserStore("vsf-chart-favorites:visitor");

async function syncMember(publish: (next: string[]) => void, init?: RequestInit) {
  try {
    const res = await fetch("/api/member/favorites", { cache: "no-store", ...init });
    if (res.ok) publish(symbolList((await res.json()).favorites));
  } catch {
    // sunucu yoksa ekrandaki liste korunur
  }
}

export function memberFavorites(): FavoritesStore {
  const empty: string[] = [];
  return createStore(
    (publish) => {
      void syncMember(publish);
      return empty;
    },
    (_next, symbol, favorite, publish) => {
      void syncMember(publish, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ symbol, favorite }),
      });
    }
  );
}
