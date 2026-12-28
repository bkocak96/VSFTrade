"use client";

import * as React from "react";

/** ThemeProvider'sız sayfalar (ayar ucu admin'e özel) varsayılan koyu temayla açılır. */
export function useDarkDocument() {
  React.useEffect(() => {
    const root = document.documentElement;
    root.classList.remove("theme-light", "theme-editorial", "theme-test");
    root.classList.add("dark", "theme-noir");
    root.setAttribute("data-theme", "dark");
  }, []);
}
