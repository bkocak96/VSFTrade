/**
 * US-230: kilitli sekmede gösterilen plan adı. Seviye izinlerinden türetilmez; ürün eşlemesidir ve
 * yalnızca buradadır.
 */
export const PAGE_PLAN = { journal: "Basic", portfolio: "Basic", reports: "Pro", course: "Basic", courseAdvanced: "Pro" } as const;

export type LockablePage = keyof typeof PAGE_PLAN;
