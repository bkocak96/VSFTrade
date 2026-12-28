"use client";

import { useLanguage } from "@/lib/i18n";

export interface CourseProps {
  onOpenCharts: () => void;
  history?: boolean;
}

/** Empty course shell: bring your own curriculum. */
export function PriceActionClass2Tab({ onOpenCharts }: CourseProps) {
  const { isEn } = useLanguage();
  return (
    <section className="flex flex-col items-center gap-3 p-6 text-center">
      <h2 className="text-lg font-bold">{isEn ? "Bring your own curriculum" : "Kendi müfredatını ekle"}</h2>
      <p className="text-sm">{isEn ? "Lessons are not part of this repository." : "Dersler bu depoda yer almaz."}</p>
      <button type="button" onClick={onOpenCharts} className="text-sm underline">
        {isEn ? "Open Charts" : "Grafikleri aç"}
      </button>
    </section>
  );
}
