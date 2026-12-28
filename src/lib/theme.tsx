"use client";

import * as React from "react";

export type AppTheme = "dark" | "light" | "classic-dark";

interface ThemeContextValue {
  theme: AppTheme;
  setTheme: (theme: AppTheme) => void;
  isLight: boolean;
  isEditorial: boolean;
  isClassicDark: boolean;
  refreshThemeFromServer: () => Promise<void>;
}

const STORAGE_KEY = "vsftrade_theme";

const ThemeContext = React.createContext<ThemeContextValue>({
  theme: "dark",
  setTheme: () => {},
  isLight: false,
  isEditorial: false,
  isClassicDark: false,
  refreshThemeFromServer: async () => {},
});

export function normalizeTheme(val: unknown): AppTheme | null {
  if (typeof val !== "string") return null;
  const s = val.trim().toLowerCase();
  if (s === "light" || s === "editorial") return "light";
  if (s === "classic-dark") return "classic-dark";
  if (s === "dark" || s === "test") return "dark";
  return null;
}

function applyThemeToDocument(theme: AppTheme) {
  if (typeof document === "undefined") return;
  const root = document.documentElement;
  if (theme === "light") {
    root.classList.remove("dark", "theme-noir", "theme-test", "theme-editorial");
    root.classList.add("theme-light");
    root.setAttribute("data-theme", "light");
  } else if (theme === "classic-dark") {
    root.classList.remove("theme-noir", "theme-test", "theme-light", "theme-editorial");
    root.classList.add("dark");
    root.setAttribute("data-theme", "classic-dark");
  } else {
    // Default "dark" -> VSF Trade v1.2 Midnight Navy & Tech Green
    root.classList.remove("theme-light", "theme-editorial", "theme-test");
    root.classList.add("dark", "theme-noir");
    root.setAttribute("data-theme", "dark");
  }
}

export function ThemeProvider({
  children,
  defaultTheme = "dark",
  localKey,
}: {
  children: React.ReactNode;
  defaultTheme?: AppTheme;
  /** US-177: verilirse tema yalnızca bu anahtarla tarayıcıda tutulur, admin ayar ucu çağrılmaz. */
  localKey?: string;
}) {
  const storageKey = localKey ?? STORAGE_KEY;
  const [theme, setThemeState] = React.useState<AppTheme>(defaultTheme);

  const refreshThemeFromServer = React.useCallback(async () => {
    if (localKey) return;
    try {
      const res = await fetch("/api/admin/settings", { cache: "no-store" });
      if (!res.ok) return;
      const data = await res.json();
      const norm = normalizeTheme(data?.theme);
      if (norm) {
        setThemeState(norm);
        applyThemeToDocument(norm);
        try {
          localStorage.setItem(STORAGE_KEY, norm);
        } catch {
          // Ignore storage errors
        }
      }
    } catch {
      // Ignore network errors
    }
  }, [localKey]);

  React.useEffect(() => {
    try {
      const stored = normalizeTheme(localStorage.getItem(storageKey));
      if (stored) {
        setThemeState(stored);
        applyThemeToDocument(stored);
      } else {
        applyThemeToDocument(defaultTheme);
      }
    } catch {
      applyThemeToDocument(defaultTheme);
    }

    void refreshThemeFromServer();

    const onSyncEvent = () => {
      void refreshThemeFromServer();
    };
    window.addEventListener("vsftrade-theme-sync", onSyncEvent);
    return () => {
      window.removeEventListener("vsftrade-theme-sync", onSyncEvent);
    };
  }, [defaultTheme, refreshThemeFromServer, storageKey]);

  const setTheme = React.useCallback((next: AppTheme) => {
    const norm = normalizeTheme(next) || "dark";
    setThemeState(norm);
    applyThemeToDocument(norm);
    try {
      localStorage.setItem(storageKey, norm);
    } catch {
      // Ignore storage errors
    }
    if (localKey) return;
    void fetch("/api/admin/settings", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ theme: norm }),
    }).catch(() => {
      // Ignore background persistence errors
    });
  }, [localKey, storageKey]);

  const value = React.useMemo<ThemeContextValue>(
    () => ({
      theme,
      setTheme,
      isLight: theme === "light",
      isEditorial: theme === "light",
      isClassicDark: theme === "classic-dark",
      refreshThemeFromServer,
    }),
    [theme, setTheme, refreshThemeFromServer]
  );

  return (
    <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>
  );
}

export function useTheme() {
  return React.useContext(ThemeContext);
}
