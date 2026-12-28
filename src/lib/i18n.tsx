"use client";

import React, { createContext, useContext, useState } from "react";

export type AppLanguage = "ENG" | "TR";

interface LanguageContextValue {
  language: AppLanguage;
  setLanguage: (lang: AppLanguage) => void;
  isEn: boolean;
}

export const LanguageContext = createContext<LanguageContextValue>({
  language: "ENG",
  setLanguage: () => {},
  isEn: true,
});

export function LanguageProvider({
  children,
  defaultLanguage = "ENG",
}: {
  children: React.ReactNode;
  defaultLanguage?: AppLanguage;
}) {
  const [language, setLanguage] = useState<AppLanguage>(defaultLanguage);

  return (
    <LanguageContext.Provider
      value={{
        language,
        setLanguage,
        isEn: language === "ENG",
      }}
    >
      {children}
    </LanguageContext.Provider>
  );
}

export function useLanguage() {
  return useContext(LanguageContext);
}
