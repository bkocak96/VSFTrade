"use client";

import * as React from "react";

export interface GateAccess {
  fullApp: boolean;
  member: boolean;
  journal: boolean;
  portfolio: boolean;
  /** US-214: Reports sayfası */
  reports?: boolean;
  /** US-247: eğitim (`/course`) açık */
  course?: boolean;
  /** US-220: Reports sekmesi kilitli, sayfa yalnızca tanıtım (rapor verisi kapalı) */
  reportsTeaser?: boolean;
  /** US-230: girişsiz ziyaretçide kilitli Journal / Portfolio tanıtımı */
  journalTeaser?: boolean;
  portfolioTeaser?: boolean;
  /** US-181: sahip; kendi ana veritabanını üye sayfalarında admin görünümüyle görür */
  owner?: boolean;
  /** US-203: sahip bir üye seviyesini deniyor */
  testLevel?: boolean;
  /** US-174: Google oturumu var / giriş bağlantısı gösterilebilir */
  signedIn?: boolean;
  levelName?: string;
  loginAvailable?: boolean;
}

const DIRECT: GateAccess = { fullApp: true, member: false, journal: false, portfolio: false };
const NONE: GateAccess = { fullApp: false, member: false, journal: false, portfolio: false };

/**
 * US-173: sayfanın neyi göstereceği (yetki kapıda denetlenir). Uç yoksa (404) kapı arkasında
 * değiliz, yani admin; diğer hatalarda en dar yetki. Yüklenirken null.
 */
export function useGateAccess(): GateAccess | null {
  const [access, setAccess] = React.useState<GateAccess | null>(null);
  React.useEffect(() => {
    let cancelled = false;
    fetch("/__gate/me", { cache: "no-store" })
      .then(async (res) => (res.status === 404 ? DIRECT : res.ok ? await res.json() : NONE))
      .catch(() => NONE)
      .then((next: GateAccess) => {
        if (!cancelled) setAccess(next);
      });
    return () => {
      cancelled = true;
    };
  }, []);
  return access;
}
