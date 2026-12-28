"use client";

import * as React from "react";
import { LegalLinks } from "@/components/LegalLinks";
import { MemberLanguageProvider } from "@/components/MemberLang";
import { MemberNav } from "@/components/MemberNav";
import { MemberThemeProvider } from "@/components/MemberTheme";
import { TaChartsTab } from "@/components/tabs/TaChartsTab";
import { memberFavorites, visitorFavorites } from "@/lib/chart-favorites";
import { memberScriptSelection, visitorScriptSelection } from "@/lib/chart-script-selection";
import { useGateAccess } from "@/lib/use-gate-access";

/** US-172: VSF Charts tek başına. Tema yereldir (ayar ucu admin'e özel). */
export function ChartsOnlyView() {
  return (
    <MemberThemeProvider>
      <ChartsPageBody />
    </MemberThemeProvider>
  );
}

function ChartsPageBody() {
  const access = useGateAccess();
  // Favoriler role göre seçilir; yetki gelmeden grafik çizilmez
  const favorites = React.useMemo(
    () =>
      !access || access.fullApp ? undefined : access.member ? memberFavorites() : visitorFavorites,
    [access]
  );

  // US-197: script seçimi de aynı kurala göre saklanır
  const scriptSelection =
    !access || access.fullApp ? undefined : access.member ? memberScriptSelection : visitorScriptSelection;

  // US-181: ana uygulama görseli ve admin script satır düzeni sahipte de vardır
  const full = Boolean(access && (access.fullApp || access.owner));

  return (
    <main data-vsf-member="charts" className="flex h-screen flex-col gap-2 overflow-hidden bg-[#04060B] p-2 sm:p-4">
      {access && (
        // US-183: ana uygulama görünümünün dili değişmez
        <MemberLanguageProvider english={access.fullApp}>
          <MemberNav access={access} active="charts" />
          <TaChartsTab
            liveCandles
            showRefreshButton={false}
            // US-211: üyeler de görsel alır; ziyaretçide düğme yok
            showScreenshotButton={full || access.member}
            favoritesStore={favorites}
            scriptSelectionStore={scriptSelection}
            singleScriptRow={!full}
            scriptGuide={!access.fullApp}
            visitor={!access.fullApp && !access.member && !access.owner}
          />
        </MemberLanguageProvider>
      )}
      <footer
        data-testid="charts-disclaimer"
        className="shrink-0 text-center text-[11px] leading-snug text-slate-400"
      >
        <p data-l="en" lang="en">
          Data source: Binance Spot; not affiliated with Binance. TA Agent Levels is AI-assisted. Not
          investment advice.
        </p>
        <p data-l="tr" lang="tr">
          Veri kaynağı: Binance Spot; Binance ile bağlantılı değildir. TA Agent Levels yapay zekâ
          desteklidir. Yatırım tavsiyesi değildir.
        </p>
        <LegalLinks />
        {access && !access.fullApp && (
          // US-185: dar ekranda Lightweight Charts atfı burada, scriptlerden uzakta
          <p data-vsf="attribution-mobile">
            <a
              lang="en"
              href="https://www.tradingview.com/"
              target="_blank"
              rel="noopener noreferrer"
              data-testid="chart-attribution-mobile"
              className="underline"
            >
              Charts powered by TradingView Lightweight Charts™ · © 2025 TradingView, Inc.
            </a>
          </p>
        )}
      </footer>
    </main>
  );
}
