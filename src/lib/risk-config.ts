/**
 * US-218: Trading Master King 2 eşik, senaryo ve simülasyon ayarlarının tek yeri.
 * Eşikler genel kabul değil, uygulamanın seçtiği sınırlardır.
 */
export const RISK_THRESHOLDS = {
  /** Nakit dışı en büyük varlık payı */
  single: { warn: 0.25, high: 0.4 },
  /** Nakit dışı ilk üç varlık payı */
  top3: { warn: 0.7, high: 0.85 },
  volatility: { warn: 0.5, high: 0.8 },
  drawdown: { warn: 0.4, high: 0.6 },
  correlation: { warn: 0.6, high: 0.8 },
  /** Geçmişi 1 yıldan kısa varlıkların payı */
  shortHistory: { warn: 0.1 },
} as const;

export const RISK_WINDOWS = {
  volatilityDays: 365,
  drawdownDays: 3 * 365,
  betaDays: 3 * 365,
  correlationDays: 365,
  /** Beta ve korelasyon için gereken en az ortak hafta */
  minWeeks: 26,
  /** Yalnız BTC'nin düştüğü haftalardan beta için en az hafta */
  minDownWeeks: 15,
  shortHistoryDays: 365,
  correlationAssets: 8,
} as const;

/** Uyarı cümlesindeki örnek düşüş */
export const ILLUSTRATIVE_DROP = 0.5;

/** Tarihler yerel BTCUSDT günlük serisindeki tepe ve dip kapanışlarından doğrulandı. */
export const SHOCK_SCENARIOS = [
  { id: "2020-03", tr: "Mart 2020", en: "March 2020", start: "2020-02-14", end: "2020-03-12" },
  { id: "2021-05", tr: "Mayıs–Haziran 2021", en: "May–June 2021", start: "2021-05-08", end: "2021-06-25" },
  { id: "2022-05", tr: "Mayıs–Haziran 2022", en: "May–June 2022", start: "2022-05-04", end: "2022-06-18" },
  { id: "2022-11", tr: "Kasım 2022", en: "November 2022", start: "2022-11-05", end: "2022-11-21" },
  { id: "2026-10", tr: "Ekim–Aralık 2026", en: "October–December 2026", start: "2026-10-06", end: "2026-12-05" },
] as const;

export const BOOTSTRAP = {
  blockDays: 20,
  trials: 2000,
  seed: 218,
  minCommonDays: 365,
  /** Geçmiş penceresi en çok son 5 yıl (iki modda da) */
  maxHistoryDays: 5 * 365,
  maxYears: 10,
} as const;

export const MAX_SCENARIOS = 3;
