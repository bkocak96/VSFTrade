"use client";

import * as React from "react";
import {
  deriveEthBtc,
  foldTwoWeek,
  HEARTBEAT_STREAM,
  LIVE_WS_URL,
  liveInterval,
  liveLegs,
  liveSeedUrl,
  liveStreams,
  parseKlineEvent,
  parseSeedKline,
  type LiveCandle,
} from "@/lib/live-candle";

/** Nabız yayını dahil bağlantının tamamı bu kadar susarsa ölü sayılır */
const SILENCE_MS = 60_000;
const MAX_RETRY_MS = 60_000;
/** Canlı bu sürede kurulamazsa/geri gelmezse bağlantı yok sayılır */
const LATE_MS = 5_000;
/** Binance saniyede 5 mesaj kabul eder; bir gönderim en fazla 2 mesajdır */
const SEND_GAP_MS = 600;
/** 429/418 sonrası `Retry-After` okunamazsa beklenen süre */
const DEFAULT_BLOCK_SEC = 120;

/** Sayfa açık kaldığı sürece geçerli */
let restBlockedUntil = 0;

interface LiveCandleCallbacks {
  /** true = çizildi, false = çizilemedi (ör. DB'de eksik mum), null = eski mum, durum değişmez */
  onCandle: (key: string, candle: LiveCandle) => boolean | null;
  onDisconnect: () => void;
  /** Sekme yeniden görününce, bağlanmadan önce */
  onResume: () => Promise<unknown>;
}

interface Target {
  key: string;
  symbol: string;
  timeframe: string;
}

/** Tek kalıcı bağlantı: ürün/TF değişince yayın SUBSCRIBE/UNSUBSCRIBE ile değiştirilir */
function createLiveFeed(
  callbacks: () => LiveCandleCallbacks,
  onStatus: (liveKey: string | null) => void
) {
  let disposed = false;
  let suspended = false;
  let socket: WebSocket | null = null;
  let attempts = 0;
  let requestId = 0;
  let needsSeed = false;
  let retryTimer: ReturnType<typeof setTimeout> | undefined;
  let silenceTimer: ReturnType<typeof setTimeout> | undefined;
  let sendTimer: ReturnType<typeof setTimeout> | undefined;
  const subscribed = new Set<string>();
  const acked = new Set<string>();
  const pending = new Map<number, string[]>();

  // Açık seçime ait durum
  let target: Target | null = null;
  let abort = new AbortController();
  let latest: LiveCandle | null = null;
  let drawn = false;
  const bases = new Map<string, LiveCandle>();
  const recent = new Map<string, LiveCandle[]>();
  /** Bacak başına yayından gelen son ham mum */
  const streamed = new Map<string, LiveCandle>();

  const report = () => {
    const ready =
      socket?.readyState === WebSocket.OPEN &&
      target &&
      drawn &&
      liveStreams(target.symbol, target.timeframe).every((s) => acked.has(s));
    onStatus(ready && target ? target.key : null);
  };

  const resetData = () => {
    abort.abort();
    abort = new AbortController();
    latest = null;
    drawn = false;
    bases.clear();
    recent.clear();
    streamed.clear();
  };

  const deliver = (candle: LiveCandle) => {
    if (!target) return;
    latest = candle;
    const result = callbacks().onCandle(target.key, candle);
    if (result !== null) drawn = result;
    report();
  };

  /** Bir bacağın ham mumundan grafiğe yazılacak mumu üretir */
  const compose = (leg: string, raw: LiveCandle) => {
    if (!target) return;
    const legs = liveLegs(target.symbol);
    let candle = raw;
    if (target.timeframe === "2w") {
      const folded = foldTwoWeek(bases.get(leg) ?? null, raw);
      if (!folded) return;
      bases.set(leg, folded);
      candle = folded;
    }
    if (legs.length === 2) {
      const [eth, btc] = legs.map((l) =>
        l === leg ? candle : recent.get(l)?.find((c) => c.time === candle.time)
      );
      recent.set(leg, [...(recent.get(leg) ?? []).filter((c) => c.time !== candle.time), candle].slice(-2));
      const derived = eth && btc ? deriveEthBtc(eth, btc) : null;
      if (derived) deliver(derived);
      return;
    }
    deliver(candle);
  };

  /** 2W: kovanın bilinen mumu DB'den okunur */
  const loadBases = async () => {
    const current = target;
    if (current?.timeframe !== "2w") return;
    const { signal } = abort;
    await Promise.all(
      liveLegs(current.symbol).map(async (leg) => {
        try {
          const res = await fetch(
            `/api/crypto-charts/candles?symbol=${encodeURIComponent(leg)}&timeframe=2w`,
            { cache: "no-store", signal }
          );
          if (!res.ok) return;
          const rows = ((await res.json()) as { candles?: LiveCandle[] }).candles;
          const db = rows?.[rows.length - 1];
          if (!db || signal.aborted) return;
          const known = bases.get(leg);
          if (!known || db.time > known.time) {
            bases.set(leg, db);
          } else if (db.time === known.time) {
            bases.set(leg, {
              ...known,
              open: db.open,
              high: Math.max(known.high, db.high),
              low: Math.min(known.low, db.low),
            });
          }
        } catch {
          // DB okunamazsa ikinci haftada canlı çizim yapılmaz
        }
      })
    );
  };

  /** İlk değer: yayın mesajı beklenmeden bir kez REST; yayından gelen değer ezilmez */
  const seed = async () => {
    const current = target;
    if (!current) return;
    const { signal } = abort;
    await loadBases();
    await Promise.all(
      liveLegs(current.symbol).map(async (leg) => {
        if (signal.aborted) return;
        // Yayın REST'ten önce geldiyse o işlenir (2W tabanı yeni yüklenmiş olabilir)
        const early = streamed.get(leg);
        if (early) return compose(leg, early);
        if (Date.now() < restBlockedUntil) return;
        try {
          const res = await fetch(liveSeedUrl(leg, current.timeframe), { signal });
          if (res.status === 429 || res.status === 418) {
            const wait = Number(res.headers.get("Retry-After")) || DEFAULT_BLOCK_SEC;
            restBlockedUntil = Date.now() + wait * 1000;
            return;
          }
          if (!res.ok) return;
          const candle = parseSeedKline(await res.json());
          if (candle && !signal.aborted) compose(leg, streamed.get(leg) ?? candle);
        } catch {
          // Yayın beklenir
        }
      })
    );
  };

  const sync = () => {
    if (socket?.readyState !== WebSocket.OPEN || sendTimer) return;
    const wanted = target ? liveStreams(target.symbol, target.timeframe) : [];
    const remove = [...subscribed].filter((s) => !wanted.includes(s));
    const add = wanted.filter((s) => !subscribed.has(s));
    if (remove.length === 0 && add.length === 0) return;
    if (remove.length > 0) {
      socket.send(JSON.stringify({ method: "UNSUBSCRIBE", params: remove, id: ++requestId }));
      for (const s of remove) {
        subscribed.delete(s);
        acked.delete(s);
      }
    }
    if (add.length > 0) {
      pending.set(++requestId, add);
      socket.send(JSON.stringify({ method: "SUBSCRIBE", params: add, id: requestId }));
      for (const s of add) subscribed.add(s);
    }
    sendTimer = setTimeout(() => {
      sendTimer = undefined;
      sync();
    }, SEND_GAP_MS);
  };

  const receive = (raw: string) => {
    let message: { id?: number; result?: unknown; stream?: string; data?: unknown };
    try {
      message = JSON.parse(raw);
    } catch {
      return;
    }
    if (typeof message.id === "number") {
      if (message.result === null) {
        for (const s of pending.get(message.id) ?? []) if (subscribed.has(s)) acked.add(s);
      }
      pending.delete(message.id);
      report();
      return;
    }
    if (message.stream === HEARTBEAT_STREAM || !target) return;
    const event = parseKlineEvent(message.data);
    // Eski ürünün / zaman diliminin mesajı yeni grafiğe yazılmaz
    if (!event || event.interval !== liveInterval(target.timeframe)) return;
    if (!liveLegs(target.symbol).includes(event.symbol)) return;
    streamed.set(event.symbol, event.candle);
    compose(event.symbol, event.candle);
  };

  const disconnect = () => {
    clearTimeout(retryTimer);
    clearTimeout(silenceTimer);
    clearTimeout(sendTimer);
    sendTimer = undefined;
    if (socket) {
      socket.onopen = null;
      socket.onmessage = null;
      socket.onclose = null;
      socket.close();
      socket = null;
    }
    subscribed.clear();
    acked.clear();
    pending.clear();
    resetData();
    needsSeed = true;
    onStatus(null);
    callbacks().onDisconnect();
  };

  const retry = () => {
    disconnect();
    if (disposed || suspended) return;
    const delay = 1000 * 2 ** attempts * (0.8 + Math.random() * 0.4);
    attempts += 1;
    retryTimer = setTimeout(connect, Math.min(MAX_RETRY_MS, delay));
  };

  const watchSilence = () => {
    clearTimeout(silenceTimer);
    silenceTimer = setTimeout(retry, SILENCE_MS);
  };

  const connect = () => {
    if (disposed || suspended || socket || !target) return;
    try {
      socket = new WebSocket(LIVE_WS_URL);
    } catch {
      retry();
      return;
    }
    socket.onopen = () => {
      sync();
      if (needsSeed) {
        needsSeed = false;
        void seed();
      }
    };
    socket.onmessage = (event) => {
      attempts = 0;
      watchSilence();
      receive(String(event.data));
    };
    // 24 saatlik kopma dahil her kapanışta yeniden bağlanır
    socket.onclose = retry;
    watchSilence();
  };

  return {
    setTarget(next: Target | null) {
      if (next?.key === target?.key) return;
      target = next;
      resetData();
      onStatus(null);
      if (!target || suspended) return;
      if (socket) {
        sync();
        void seed();
      } else {
        clearTimeout(retryTimer);
        needsSeed = false;
        connect();
        void seed();
      }
    },
    suspend() {
      suspended = true;
      disconnect();
    },
    async resume() {
      suspended = false;
      attempts = 0;
      await callbacks().onResume();
      connect();
    },
    /** Grafik DB'den yeniden çizildi: eldeki son canlı mum tekrar işlenir */
    redeliver() {
      if (latest) deliver(latest);
    },
    refreshBase() {
      void loadBases();
    },
    offline: () => {
      if (socket) retry();
    },
    dispose() {
      disposed = true;
      disconnect();
    },
  };
}

interface LiveCandleOptions extends LiveCandleCallbacks {
  /** Canlı yayını olan ürün açık; false olunca bağlantı kapanır */
  enabled: boolean;
  /** Seçili zaman dilimi bu üründe var */
  ready: boolean;
  symbol: string;
  timeframe: string;
}

/**
 * US-238: yalnızca açık grafiğin Binance yayınını dinler (tarayıcıdan doğrudan).
 * `live`: bağlı, abonelik onaylı ve son mum canlı değerle işlenmiş.
 * `late`: bağlantı yok (5 sn içinde canlı olunamadı); ikisi de false ise bağlanıyor.
 */
export function useLiveCandle(options: LiveCandleOptions): {
  live: boolean;
  late: boolean;
  redeliver: () => void;
  refreshBase: () => void;
} {
  const { enabled, ready, symbol, timeframe } = options;
  const key = `${symbol}:${timeframe}`;
  const [liveKey, setLiveKey] = React.useState<string | null>(null);
  const callbacks = React.useRef<LiveCandleCallbacks>(options);
  const feedRef = React.useRef<ReturnType<typeof createLiveFeed> | null>(null);
  React.useEffect(() => {
    callbacks.current = options;
  });

  React.useEffect(() => {
    if (!enabled) return;
    const feed = createLiveFeed(() => callbacks.current, setLiveKey);
    feedRef.current = feed;
    const onVisibility = () => {
      if (document.visibilityState === "visible") void feed.resume();
      else feed.suspend();
    };
    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("offline", feed.offline);
    if (document.visibilityState !== "visible") feed.suspend();
    return () => {
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("offline", feed.offline);
      feedRef.current = null;
      feed.dispose();
    };
  }, [enabled]);

  React.useEffect(() => {
    feedRef.current?.setTarget(ready ? { key, symbol, timeframe } : null);
  }, [enabled, ready, key, symbol, timeframe]);

  const live = enabled && liveKey === key;
  const [late, setLate] = React.useState(false);
  // Süre her ürün/TF değişiminde ve sekmeye dönüşte baştan sayılır
  React.useEffect(() => {
    if (!enabled || live) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const start = () => {
      if (document.visibilityState === "visible") timer = setTimeout(() => setLate(true), LATE_MS);
    };
    const restart = () => {
      clearTimeout(timer);
      setLate(false);
      start();
    };
    start();
    document.addEventListener("visibilitychange", restart);
    return () => {
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", restart);
      setLate(false);
    };
  }, [enabled, live, key]);

  const redeliver = React.useCallback(() => feedRef.current?.redeliver(), []);
  const refreshBase = React.useCallback(() => feedRef.current?.refreshBase(), []);
  return { live, late: enabled && !live && late, redeliver, refreshBase };
}
