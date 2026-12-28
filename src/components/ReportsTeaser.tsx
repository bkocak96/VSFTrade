"use client";

import { useLanguage } from "@/lib/i18n";

/** Placeholder: sample report pages are not part of the public repository. */
export function ReportsTeaser({ plan }: { plan?: string; canSignIn?: boolean }) {
  const { isEn } = useLanguage();
  return (
    <section className="p-6 text-center text-sm text-slate-300">
      <p>{isEn ? "Add your own report preview here." : "Kendi rapor tanıtımını buraya ekle."}</p>
      {plan && <p className="text-xs text-slate-400">{plan}</p>}
    </section>
  );
}
