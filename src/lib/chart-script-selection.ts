/**
 * US-197: Charts script seçimi. Admin ve ziyaretçi tarayıcıda (ayrı anahtarlar), üyeler hesabında
 * (kapıdaki `/api/member/chart-scripts`) saklar. `null`: hiç seçim yapılmamış (varsayılanlar geçerli);
 * boş liste: kullanıcı hepsini kapatmış.
 */
export interface ScriptSelectionStore {
  load: () => Promise<string[] | null>;
  save: (ids: string[]) => void;
}

const idList = (value: unknown): string[] | null =>
  Array.isArray(value) ? value.filter((v): v is string => typeof v === "string") : null;

/** Depolama erişilemezse seçim yalnızca bellekte kalır. */
function browserStore(key: string): ScriptSelectionStore {
  let memory: string[] | null = null;
  return {
    load: async () => {
      try {
        return idList(JSON.parse(window.localStorage.getItem(key) ?? "null"));
      } catch {
        return memory;
      }
    },
    save: (ids) => {
      memory = ids;
      try {
        window.localStorage.setItem(key, JSON.stringify(ids));
      } catch {
        // yazılamazsa seçim bu oturumda geçerli kalır
      }
    },
  };
}

const ENDPOINT = "/api/member/chart-scripts";
const SAVE_DELAY_MS = 300;

/** Ardışık tıklamalar birleştirilir; aynı anda tek istek gider, en son durum yazılır. */
function memberStore(): ScriptSelectionStore {
  let pending: string[] | null = null;
  let sending: string[] | null = null;
  let timer: number | undefined;
  let listening = false;

  const put = (ids: string[]) =>
    fetch(ENDPOINT, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ scripts: ids }),
      // sayfa kapanırken de tamamlanır
      keepalive: true,
    }).catch(() => {
      // sunucu yoksa ekrandaki seçim sürer
    });

  const flush = async () => {
    window.clearTimeout(timer);
    if (sending || !pending) return;
    sending = pending;
    pending = null;
    await put(sending);
    sending = null;
    void flush();
  };

  return {
    load: async () => {
      // henüz yazılmamış seçim sunucudakinden yenidir
      const unsaved = pending ?? sending;
      if (unsaved) return unsaved;
      try {
        const res = await fetch(ENDPOINT, { cache: "no-store", signal: AbortSignal.timeout?.(8000) });
        return res.ok ? idList((await res.json()).scripts) : null;
      } catch {
        return null;
      }
    },
    save: (ids) => {
      if (!listening) {
        listening = true;
        window.addEventListener("pagehide", () => {
          if (pending) void put(pending);
          pending = null;
        });
      }
      pending = ids;
      window.clearTimeout(timer);
      timer = window.setTimeout(() => void flush(), SAVE_DELAY_MS);
    },
  };
}

export const localScriptSelection = browserStore("vsf-chart-scripts");
export const visitorScriptSelection = browserStore("vsf-chart-scripts:visitor");
export const memberScriptSelection = memberStore();
