"use client";

import * as React from "react";

export interface AutoSyncStatus {
  enabled: boolean;
  catchingUp: boolean;
  dataVersion: number;
  onchainVersion: number;
}

/**
 * US-157: görünür sekmede 30 sn'de bir yerel durumu okur; veri değiştiyse `onData`
 * çağrılır (DB'den sessiz yeniden okuma, dış API yok).
 */
export function useAutoSync(
  onData: (changed: { onchain: boolean }) => void
): AutoSyncStatus | null {
  const [status, setStatus] = React.useState<AutoSyncStatus | null>(null);
  const callback = React.useRef(onData);
  const seen = React.useRef<AutoSyncStatus | null>(null);
  React.useEffect(() => {
    callback.current = onData;
  }, [onData]);

  React.useEffect(() => {
    let cancelled = false;
    const poll = async () => {
      if (document.visibilityState !== "visible") return;
      try {
        const res = await fetch("/api/auto-sync/status", { cache: "no-store" });
        if (!res.ok || cancelled) return;
        const next = (await res.json()) as AutoSyncStatus;
        const prev = seen.current;
        seen.current = next;
        setStatus(next);
        if (prev && next.dataVersion !== prev.dataVersion) {
          callback.current({ onchain: next.onchainVersion !== prev.onchainVersion });
        }
      } catch {
        // sunucu yoksa sessiz geç
      }
    };
    void poll();
    const timer = setInterval(poll, 30000);
    document.addEventListener("visibilitychange", poll);
    return () => {
      cancelled = true;
      clearInterval(timer);
      document.removeEventListener("visibilitychange", poll);
    };
  }, []);

  return status;
}

export function autoSyncLabel(status: AutoSyncStatus | null, isEn: boolean): string | null {
  if (!status?.enabled) return null;
  if (status.catchingUp) return isEn ? "Updating…" : "Güncelleniyor…";
  return isEn ? "Auto: 15 min" : "Otomatik: 15 dk";
}
