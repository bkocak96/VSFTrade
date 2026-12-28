"use client";

import * as React from "react";
import { Check, Lock } from "lucide-react";
import { signIn } from "@/components/AuthCorner";
import { JournalSample, PortfolioSample } from "@/components/TeaserSamples";
import { useLanguage } from "@/lib/i18n";
import { PAGE_PLAN } from "@/lib/page-plans";
import { SEGMENT } from "@/lib/member-controls";

/**
 * US-230: ziyaretçinin kilitli Journal / Portfolio sayfası. Üye verisi okunmaz, istek atılmaz;
 * örnek görünüm sabit ve uydurmadır.
 */
const TEXT = {
  journal: {
    title: ["Trading Journal", "İşlem Günlüğü"],
    intro: ["Keep your trade setups with notes and charts in one place.", "İşlem kurulumlarını notu ve grafiğiyle tek yerde tut."],
    points: [
      ["Ticker, date and status for each setup", "Her kurulum için parite, tarih ve durum"],
      ["Notes and chart images", "Not ve grafik görseli"],
      ["Technical and fundamental tabs", "Teknik ve temel analiz sekmeleri"],
    ],
    Sample: JournalSample,
  },
  portfolio: {
    title: ["Crypto Portfolio", "Kripto Portföy"],
    intro: ["See the value and allocation of your crypto portfolio on one screen.", "Kripto portföyünün değerini ve dağılımını tek ekranda gör."],
    points: [
      ["Total value and its change over time", "Toplam değer ve zaman içindeki değişimi"],
      ["Allocation by asset", "Varlık dağılımı"],
      ["Average cost and profit/loss per asset", "Varlık başına ortalama maliyet ve kâr/zarar"],
    ],
    Sample: PortfolioSample,
  },
};

export function PageTeaser({ page, canSignIn }: { page: "journal" | "portfolio"; canSignIn: boolean }) {
  const { isEn } = useLanguage();
  const lang = isEn ? 0 : 1;
  const { title, intro, points, Sample } = TEXT[page];

  return (
    <section data-testid={`${page}-teaser`} className="mx-auto flex w-full max-w-5xl flex-col gap-3">
      <header className="flex flex-col items-center gap-1 text-center">
        <h1 className="flex items-center gap-2 text-lg font-bold text-slate-200">
          <Lock aria-hidden="true" className="size-4 text-slate-400" />
          {title[lang]}
        </h1>
        <p className="text-sm text-slate-400">{intro[lang]}</p>
      </header>

      <ul className="flex flex-col items-center gap-1">
        {points.map((point) => (
          <li key={point[0]} className="flex items-start gap-2 text-sm text-slate-300">
            <Check aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-emerald-300" />
            <span className="min-w-0">{point[lang]}</span>
          </li>
        ))}
      </ul>

      <p className="text-center text-sm font-semibold text-emerald-300">
        {PAGE_PLAN[page]} · {isEn ? "Free with Google sign-in" : "Ücretsiz, Google ile giriş"}
      </p>
      {canSignIn && (
        <button
          type="button"
          data-testid="teaser-sign-in"
          onClick={signIn}
          className={`${SEGMENT} mx-auto border border-emerald-600 bg-emerald-600 px-5 text-white hover:bg-emerald-500`}
        >
          {isEn ? "Sign in with Google" : "Google ile giriş yap"}
        </button>
      )}
      <p className="text-center text-[11px] text-slate-400">{isEn ? "Not investment advice." : "Yatırım tavsiyesi değildir."}</p>

      <p className="self-start rounded border border-dashed border-zinc-600 px-2 text-xs font-semibold text-zinc-400">
        {isEn ? "Example" : "Örnek"}
      </p>
      {/* etkileşimsiz: tıklanmaz, odak almaz, ekran okuyucuya kapalıdır */}
      <div inert data-testid="teaser-sample" className="flex min-w-0 flex-col gap-2.5 select-none">
        <Sample />
      </div>
    </section>
  );
}
