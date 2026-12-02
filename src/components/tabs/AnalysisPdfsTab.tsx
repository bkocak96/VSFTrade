"use client";

import { useState, useEffect, useMemo, useCallback, useRef } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import {
  getLocalTodayInputValue,
  extractClipboardFiles,
  filesToDataUrls,
} from "@/lib/utils";
import { useLanguage } from "@/lib/i18n";
import {
  Folder,
  FolderOpen,
  FileText,
  Search,
  RefreshCw,
  ExternalLink,
  Download,
  Globe,
  Coins,
  TrendingUp,
  Gem,
  Calendar,
  HardDrive,
  Eye,
  Sparkles,
  Loader2,
  CheckCircle2,
  X,
  Image as ImageIcon,
  Plus,
  ChevronLeft,
  ChevronRight,
  ShieldCheck,
  Building2,
  Info,
} from "lucide-react";

interface AnalysisPdfItem {
  id: string;
  name: string;
  title: string;
  ticker: string;
  reportType?: "TA" | "FA";
  category: string;
  language: string;
  relativePath: string;
  size: number;
  modifiedAt: string;
  viewUrl: string;
  downloadUrl: string;
  safetyScore?: number | null;
  taMode?: "trading" | "investing" | null;
}

const JOURNAL_CATEGORIES = [
  "BTC/ETH",
  "ALTCOINS",
  "STOCKS",
  "BIST",
  "COMMODITIES",
] as const;

const TRADE_STATUSES = ["Pending", "Active", "Canceled", "Final"] as const;

const CATEGORY_CONFIG: Record<
  string,
  {
    label: string;
    subtitle: string;
    subtitleEn: string;
    accent: string;
    badgeClass: string;
  }
> = {
  Crypto: {
    label: "Crypto",
    subtitle: "BTC, ETH & Altcoin PDF Raporları",
    subtitleEn: "BTC, ETH & Altcoin PDF Reports",
    accent: "text-emerald-400",
    badgeClass: "border-emerald-500/40 bg-emerald-500/10 text-emerald-300",
  },
  Stocks: {
    label: "Stocks",
    subtitle: "ABD & Küresel Hisse Senedi Raporları",
    subtitleEn: "US & Global Equity PDF Reports",
    accent: "text-cyan-400",
    badgeClass: "border-cyan-500/40 bg-cyan-500/10 text-cyan-300",
  },
  BIST: {
    label: "BIST",
    subtitle: "Borsa İstanbul Şirket & Hisse Raporları",
    subtitleEn: "Borsa Istanbul Equity & Corporate Reports",
    accent: "text-rose-400",
    badgeClass: "border-rose-500/40 bg-rose-500/10 text-rose-300",
  },
  Commodities: {
    label: "Commodities",
    subtitle: "Altın, Gümüş, Parite & Emtia Raporları",
    subtitleEn: "Gold, Silver, FX & Commodity Reports",
    accent: "text-amber-400",
    badgeClass: "border-amber-500/40 bg-amber-500/10 text-amber-300",
  },
};

interface SafetyScoreMethodologyConfig {
  title: string;
  accentColor: string;
  borderColor: string;
  badgeBg: string;
  description: string;
  criteria: {
    weight: string;
    label: string;
    detail: string;
  }[];
  bands: {
    range: string;
    grade: string;
    color: string;
    examples: string;
  }[];
}

const SAFETY_SCORE_METHODOLOGY: Record<string, SafetyScoreMethodologyConfig> = {
  Crypto: {
    title: "🪙 Kripto Varlıklar Güven Skoru Metodolojisi",
    accentColor: "text-emerald-400",
    borderColor: "border-emerald-500/40",
    badgeBg: "bg-emerald-500/15 text-emerald-300 border-emerald-500/35",
    description:
      "Kripto projelerinin kendi ligi içinde (0–100) varoluşsal sağlamlığını, tokenomics kalitesini ve gerçek gelir üretimini ölçer (kısa vadeli fiyat tahmini değildir).",
    criteria: [
      {
        weight: "%25",
        label: "Tokenomics & Arz",
        detail:
          "Dolaşım oranı (Circulating/Total), VC/ekip kilit açılım (Unlock) baskısı ve yakım (Burn / BME / Fee Switch).",
      },
      {
        weight: "%25",
        label: "Gelir & Gerçek Kullanım",
        detail:
          "Protokolün ürettiği gerçek ücret/gelir (Fees/Revenue), aktif TVL ve zincir üstü hacim.",
      },
      {
        weight: "%20",
        label: "Rekabet Hendeği (Moat)",
        detail: "Ağ etkisi, likidite derinliği ve kategori liderliği.",
      },
      {
        weight: "%15",
        label: "Kurumsal Kabul",
        detail:
          "Spot ETF/ETP durumu, Tier-1 kurumsal ortaklıklar (BlackRock, DTCC, Swift, JPMorgan) ve saklama güvenliği.",
      },
      {
        weight: "%15",
        label: "Regülasyon & Güvenlik",
        detail:
          "SEC/MiCA yasal netliği, akıllı kontrat güvenliği ve FDV/MCap dengesi.",
      },
    ],
    bands: [
      {
        range: "90–98",
        grade: "A+",
        color: "text-emerald-400 border-emerald-500/40 bg-emerald-500/10",
        examples: "Kripto Altın Standardı (BTC, ETH, SOL, LINK)",
      },
      {
        range: "80–89",
        grade: "A",
        color: "text-cyan-400 border-cyan-500/40 bg-cyan-500/10",
        examples: "Gelir Üreten & Kurumsal Liderler (AAVE, BNB, HYPE, UNI, CC)",
      },
      {
        range: "70–79",
        grade: "B",
        color: "text-amber-400 border-amber-500/40 bg-amber-500/10",
        examples: "Orta Risk / Unlock veya Regülasyon Kısıtlılar (ADA, LTC, XMR, ZEC)",
      },
      {
        range: "< 70",
        grade: "C",
        color: "text-rose-400 border-rose-500/40 bg-rose-500/10",
        examples: "Erken Aşama / Low-Float / Spekülatif (RAIN, GWEI)",
      },
    ],
  },
  Stocks: {
    title: "🇺🇸 ABD & Küresel Hisse Güven Skoru Metodolojisi",
    accentColor: "text-cyan-400",
    borderColor: "border-cyan-500/40",
    badgeBg: "bg-cyan-500/15 text-cyan-300 border-cyan-500/35",
    description:
      "Küresel borsalardaki (NYSE / NASDAQ) şirketlerin kendi ligi içinde (0–100) bilanço kalesini, serbest nakit akışı (FCF) gücünü ve rekabet hendeğini ölçer.",
    criteria: [
      {
        weight: "%25",
        label: "Bilanço & Likidite",
        detail:
          "Net Nakit/Borç (Net Debt/EBITDA), borç çevirme kapasitesi ve iflas riski.",
      },
      {
        weight: "%25",
        label: "Gelir & Kârlılık Kalitesi",
        detail:
          "Gelir büyümesi, faaliyet marjı (Operating Margin), ROIC / ROE ve FCF üretimi.",
      },
      {
        weight: "%20",
        label: "Rekabet Hendeği (Moat)",
        detail:
          "Tekel/oligopol gücü, fiyatlama gücü ve müşteri geçiş maliyeti (Switching Cost).",
      },
      {
        weight: "%15",
        label: "Kurumsal & Ekosistem Gücü",
        detail:
          "Küresel tedarik zinciri konumu, Ar-Ge liderliği ve hisse geri alım/temettü disiplini.",
      },
      {
        weight: "%15",
        label: "Değerleme & Makro Risk",
        detail:
          "Çarpan (F/K, FD/FAVÖK) şişkinliği ve regülasyon/antitröst riski.",
      },
    ],
    bands: [
      {
        range: "90–98",
        grade: "A+",
        color: "text-emerald-400 border-emerald-500/40 bg-emerald-500/10",
        examples: "Küresel Kale Bilançolar (MSFT, AAPL, BRK-B, NVDA, V)",
      },
      {
        range: "80–89",
        grade: "A",
        color: "text-cyan-400 border-cyan-500/40 bg-cyan-500/10",
        examples: "Güçlü Sektör Liderleri (ABBV, AMD, NFLX, DIS)",
      },
      {
        range: "70–79",
        grade: "B",
        color: "text-amber-400 border-amber-500/40 bg-amber-500/10",
        examples: "Yüksek Çarpanlı Büyüme / Dönüşüm (PLTR, SNOW, PYPL)",
      },
      {
        range: "< 70",
        grade: "C",
        color: "text-rose-400 border-rose-500/40 bg-rose-500/10",
        examples: "Nakit Yakan (Cash Burn) / Turnaround (INTC, RIVN, PLUG)",
      },
    ],
  },
  BIST: {
    title: "🇹🇷 Borsa İstanbul Güven Skoru Metodolojisi",
    accentColor: "text-rose-400",
    borderColor: "border-rose-500/40",
    badgeBg: "bg-rose-500/15 text-rose-300 border-rose-500/35",
    description:
      "BIST şirketlerinin kendi ligi içinde (0–100) enflasyon muhasebesi (TMS 29), yüksek faiz/kur şokları ve döviz borçluluğuna karşı dayanıklılığını ölçer.",
    criteria: [
      {
        weight: "%25",
        label: "Bilanço & Döviz Pozisyonu",
        detail:
          "Net Borç/FAVÖK, yabancı para net pozisyonu ve kısa vadeli borç çevirme rasyosu.",
      },
      {
        weight: "%25",
        label: "Reel Gelir & Nakit Akışı",
        detail:
          "Enflasyon üstü reel büyüme, FAVÖK marjı ve serbest nakit akışı üretimi.",
      },
      {
        weight: "%20",
        label: "İhracat & Sektör Hendeği",
        detail:
          "Döviz bazlı gelir oranı, iç pazar fiyatlama gücü ve tekel/imtiyaz konumu.",
      },
      {
        weight: "%15",
        label: "Ana Ortak & Sipariş Güvencesi",
        detail:
          "Holding/ana ortak desteği, savunma/taahhüt sipariş bakiyesi (Backlog) ve temettü disiplini.",
      },
      {
        weight: "%15",
        label: "Makro & Regülasyon Riski",
        detail:
          "Yurtiçi kredi/faiz duyarlılığı, BDDK/EPDK regülasyonları ve ülke (CDS) riski.",
      },
    ],
    bands: [
      {
        range: "88–93",
        grade: "A+",
        color: "text-emerald-400 border-emerald-500/40 bg-emerald-500/10",
        examples: "BIST Omurgası & Döviz Kaleleri (KCHOL, FROTO, ENKAI, ASELS, BIMAS)",
      },
      {
        range: "80–87",
        grade: "A",
        color: "text-cyan-400 border-cyan-500/40 bg-cyan-500/10",
        examples: "Güçlü Özel Bankalar & Regüle Liderler (THYAO, GARAN, AKBNK, ENJSA, EREGL)",
      },
      {
        range: "70–79",
        grade: "B",
        color: "text-amber-400 border-amber-500/40 bg-amber-500/10",
        examples: "Kamu / Döngüsel Marj Baskısı (HALKB)",
      },
      {
        range: "< 70",
        grade: "C",
        color: "text-rose-400 border-rose-500/40 bg-rose-500/10",
        examples: "Yüksek Finansman Gideri / Zayıf Nakit Akışı",
      },
    ],
  },
  Commodities: {
    title: "🥇 Emtia & Değerli Madenler Güven Skoru Metodolojisi",
    accentColor: "text-amber-400",
    borderColor: "border-amber-500/40",
    badgeBg: "bg-amber-500/15 text-amber-300 border-amber-500/35",
    description:
      "Emtia ve stratejik kaynakların kendi ligi içinde (0–100) küresel arz-talep dengesini, merkez bankası rezerv niteliğini ve üretim maliyeti tabanını ölçer.",
    criteria: [
      {
        weight: "%25",
        label: "Küresel Rezerv & Arz Kıtlığı",
        detail:
          "Fiziksel kıtlık, yıllık yeni maden arzı ve çıkarma maliyeti (AISC) tabanı.",
      },
      {
        weight: "%25",
        label: "Parasal & Endüstriyel Talep",
        detail:
          "Merkez bankası rezerv alımları, enerji dönüşümü, AI veri merkezi ve savunma sanayii talebi.",
      },
      {
        weight: "%20",
        label: "Enflasyon & Kriz Koruması",
        detail:
          "Jeopolitik şoklara ve itibari para (Fiat) değer kaybına karşı güvenli liman (Safe Haven) gücü.",
      },
      {
        weight: "%15",
        label: "Likidite & Kurumsal Erişim",
        detail: "Küresel borsalar (COMEX / LME) ve Spot ETF derinliği.",
      },
      {
        weight: "%15",
        label: "Döngüsellik & İkame Riski",
        detail:
          "Küresel resesyon duyarlılığı ve tedarik zinciri darboğazları.",
      },
    ],
    bands: [
      {
        range: "90–98",
        grade: "A+",
        color: "text-emerald-400 border-emerald-500/40 bg-emerald-500/10",
        examples: "Küresel Parasal Rezerv Varlıklar (XAU / Altın)",
      },
      {
        range: "80–89",
        grade: "A",
        color: "text-cyan-400 border-cyan-500/40 bg-cyan-500/10",
        examples: "Stratejik Endüstriyel & Değerli Metaller (XAG / Gümüş, Bakır)",
      },
      {
        range: "70–79",
        grade: "B",
        color: "text-amber-400 border-amber-500/40 bg-amber-500/10",
        examples: "Döngüsel Enerji & Sanayi Emtiaları (Petrol, Doğalgaz)",
      },
      {
        range: "< 70",
        grade: "C",
        color: "text-rose-400 border-rose-500/40 bg-rose-500/10",
        examples: "Yüksek Volatiliteli Tarımsal / Dar Piyasalı Emtialar",
      },
    ],
  },
};

const SAFETY_SCORE_METHODOLOGY_EN: Record<string, SafetyScoreMethodologyConfig> = {
  Crypto: {
    title: "🪙 Crypto Assets Safety Score Methodology",
    accentColor: "text-emerald-400",
    borderColor: "border-emerald-500/40",
    badgeBg: "bg-emerald-500/15 text-emerald-300 border-emerald-500/35",
    description:
      "Measures the existential resilience, tokenomics quality, and real fee/revenue generation of crypto projects within their own league (0–100) (not a short-term price forecast).",
    criteria: [
      {
        weight: "25%",
        label: "Tokenomics & Supply",
        detail:
          "Circulating/Total ratio, VC/team unlock pressure, and burn mechanisms (Burn / BME / Fee Switch).",
      },
      {
        weight: "25%",
        label: "Revenue & Real Utility",
        detail:
          "Real protocol fees/revenue, active TVL, and on-chain transaction volume.",
      },
      {
        weight: "20%",
        label: "Competitive Moat",
        detail: "Network effect, liquidity depth, and category leadership.",
      },
      {
        weight: "15%",
        label: "Institutional Adoption",
        detail:
          "Spot ETF/ETP status, Tier-1 institutional partnerships (BlackRock, DTCC, Swift, JPMorgan), and custody security.",
      },
      {
        weight: "15%",
        label: "Regulation & Security",
        detail:
          "SEC/MiCA regulatory clarity, smart contract security, and FDV/MCap balance.",
      },
    ],
    bands: [
      {
        range: "90–98",
        grade: "A+",
        color: "text-emerald-400 border-emerald-500/40 bg-emerald-500/10",
        examples: "Crypto Gold Standard (BTC, ETH, SOL, LINK)",
      },
      {
        range: "80–89",
        grade: "A",
        color: "text-cyan-400 border-cyan-500/40 bg-cyan-500/10",
        examples: "Revenue-Generating & Institutional Leaders (AAVE, BNB, HYPE, UNI, CC)",
      },
      {
        range: "70–79",
        grade: "B",
        color: "text-amber-400 border-amber-500/40 bg-amber-500/10",
        examples: "Medium Risk / Unlock or Regulatory Constrained (ADA, LTC, XMR, ZEC)",
      },
      {
        range: "< 70",
        grade: "C",
        color: "text-rose-400 border-rose-500/40 bg-rose-500/10",
        examples: "Early Stage / Low-Float / Speculative (RAIN, GWEI)",
      },
    ],
  },
  Stocks: {
    title: "🇺🇸 US & Global Equities Safety Score Methodology",
    accentColor: "text-cyan-400",
    borderColor: "border-cyan-500/40",
    badgeBg: "bg-cyan-500/15 text-cyan-300 border-cyan-500/35",
    description:
      "Measures the balance sheet fortress, free cash flow (FCF) power, and competitive moat of global equities (NYSE / NASDAQ) within their own league (0–100).",
    criteria: [
      {
        weight: "25%",
        label: "Balance Sheet & Liquidity",
        detail:
          "Net Cash/Debt (Net Debt/EBITDA), debt service capacity, and solvency risk.",
      },
      {
        weight: "25%",
        label: "Earnings & FCF Quality",
        detail:
          "Revenue growth, operating margin, ROIC / ROE, and free cash flow generation.",
      },
      {
        weight: "20%",
        label: "Competitive Moat",
        detail:
          "Monopoly/oligopoly power, pricing power, and customer switching costs.",
      },
      {
        weight: "15%",
        label: "Institutional & Ecosystem Power",
        detail:
          "Global supply chain position, R&D leadership, and share buyback/dividend discipline.",
      },
      {
        weight: "15%",
        label: "Valuation & Macro Risk",
        detail:
          "Valuation multiple (P/E, EV/EBITDA) stretch and regulatory/antitrust risk.",
      },
    ],
    bands: [
      {
        range: "90–98",
        grade: "A+",
        color: "text-emerald-400 border-emerald-500/40 bg-emerald-500/10",
        examples: "Global Fortress Balance Sheets (MSFT, AAPL, BRK-B, NVDA, V)",
      },
      {
        range: "80–89",
        grade: "A",
        color: "text-cyan-400 border-cyan-500/40 bg-cyan-500/10",
        examples: "Strong Sector Leaders (ABBV, AMD, NFLX, DIS)",
      },
      {
        range: "70–79",
        grade: "B",
        color: "text-amber-400 border-amber-500/40 bg-amber-500/10",
        examples: "High-Multiple Growth / Transition (PLTR, SNOW, PYPL)",
      },
      {
        range: "< 70",
        grade: "C",
        color: "text-rose-400 border-rose-500/40 bg-rose-500/10",
        examples: "Cash Burn / Turnaround (INTC, RIVN, PLUG)",
      },
    ],
  },
  BIST: {
    title: "🇹🇷 Borsa Istanbul Safety Score Methodology",
    accentColor: "text-rose-400",
    borderColor: "border-rose-500/40",
    badgeBg: "bg-rose-500/15 text-rose-300 border-rose-500/35",
    description:
      "Measures the resilience of BIST companies within their own league (0–100) against inflation accounting (IAS 29), high interest/FX shocks, and FX debt exposure.",
    criteria: [
      {
        weight: "25%",
        label: "Balance Sheet & FX Position",
        detail:
          "Net Debt/EBITDA, net foreign currency position, and short-term debt coverage ratio.",
      },
      {
        weight: "25%",
        label: "Real Earnings & Cash Flow",
        detail:
          "Real growth above inflation, EBITDA margin, and free cash flow generation.",
      },
      {
        weight: "20%",
        label: "Export & Sector Moat",
        detail:
          "Hard-currency revenue share, domestic pricing power, and monopoly/concession status.",
      },
      {
        weight: "15%",
        label: "Sponsor & Backlog Visibility",
        detail:
          "Parent holding backing, defense/contracting order backlog, and dividend discipline.",
      },
      {
        weight: "15%",
        label: "Macro & Regulatory Risk",
        detail:
          "Domestic credit/interest sensitivity, banking/energy regulations, and sovereign (CDS) risk.",
      },
    ],
    bands: [
      {
        range: "88–93",
        grade: "A+",
        color: "text-emerald-400 border-emerald-500/40 bg-emerald-500/10",
        examples: "BIST Backbone & Hard-Currency Fortresses (KCHOL, FROTO, ENKAI, ASELS, BIMAS)",
      },
      {
        range: "80–87",
        grade: "A",
        color: "text-cyan-400 border-cyan-500/40 bg-cyan-500/10",
        examples: "Strong Private Banks & Regulated Leaders (THYAO, GARAN, AKBNK, ENJSA, EREGL)",
      },
      {
        range: "70–79",
        grade: "B",
        color: "text-amber-400 border-amber-500/40 bg-amber-500/10",
        examples: "State-Owned / Cyclical Margin Pressure (HALKB)",
      },
      {
        range: "< 70",
        grade: "C",
        color: "text-rose-400 border-rose-500/40 bg-rose-500/10",
        examples: "High Financing Expense / Weak Cash Flow",
      },
    ],
  },
  Commodities: {
    title: "🥇 Commodities & Precious Metals Safety Score Methodology",
    accentColor: "text-amber-400",
    borderColor: "border-amber-500/40",
    badgeBg: "bg-amber-500/15 text-amber-300 border-amber-500/35",
    description:
      "Measures global supply-demand balance, central bank reserve status, and production cost floor (AISC) of commodities and strategic resources within their own league (0–100).",
    criteria: [
      {
        weight: "25%",
        label: "Global Reserve & Scarcity",
        detail:
          "Physical scarcity, annual mine supply growth, and All-In Sustaining Cost (AISC) floor.",
      },
      {
        weight: "25%",
        label: "Monetary & Industrial Demand",
        detail:
          "Central bank reserve accumulation, energy transition, AI data centers, and defense demand.",
      },
      {
        weight: "20%",
        label: "Inflation & Crisis Hedge",
        detail:
          "Safe-haven resilience against geopolitical shocks and fiat currency debasement.",
      },
      {
        weight: "15%",
        label: "Liquidity & Institutional Access",
        detail: "Global exchange depth (COMEX / LME) and physical Spot ETF liquidity.",
      },
      {
        weight: "15%",
        label: "Cyclicality & Substitution Risk",
        detail:
          "Global recession sensitivity and supply chain bottlenecks.",
      },
    ],
    bands: [
      {
        range: "90–98",
        grade: "A+",
        color: "text-emerald-400 border-emerald-500/40 bg-emerald-500/10",
        examples: "Global Monetary Reserve Assets (XAU / Gold)",
      },
      {
        range: "80–89",
        grade: "A",
        color: "text-cyan-400 border-cyan-500/40 bg-cyan-500/10",
        examples: "Strategic Industrial & Precious Metals (XAG / Silver, Copper)",
      },
      {
        range: "70–79",
        grade: "B",
        color: "text-amber-400 border-amber-500/40 bg-amber-500/10",
        examples: "Cyclical Energy & Industrial Commodities (Oil, Natural Gas)",
      },
      {
        range: "< 70",
        grade: "C",
        color: "text-rose-400 border-rose-500/40 bg-rose-500/10",
        examples: "High-Volatility Agricultural / Thinly Traded Commodities",
      },
    ],
  },
};

function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${kb.toFixed(0)} KB`;
  return `${(kb / 1024).toFixed(2)} MB`;
}

function formatDate(iso: string, isEn = true): string {
  try {
    return new Date(iso).toLocaleDateString(isEn ? "en-US" : "tr-TR", {
      day: "2-digit",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  } catch {
    return iso;
  }
}

interface PairedReportRow {
  pairKey: string;
  ticker: string;
  category: string;
  dateLabel: string | null;
  tr: AnalysisPdfItem | null;
  en: AnalysisPdfItem | null;
  latestTime: number;
}

interface RankedUniqueAsset {
  ticker: string;
  score: number | null;
  previousScore: number | null;
  previousDateLabel: string | null;
  scoreDelta: number | null;
  latestRow: PairedReportRow | null;
  preferredPdf: AnalysisPdfItem | null;
  dateLabel: string;
  latestTime: number;
  reportCount: number;
}

function getScoreStyle(score: number | null) {
  if (score === null) {
    return {
      badge: "border-zinc-700 bg-zinc-800/80 text-zinc-400",
      bar: "bg-zinc-600",
      text: "text-zinc-400",
    };
  }
  if (score >= 85) {
    return {
      badge: "border-emerald-500/45 bg-emerald-500/15 text-emerald-300",
      bar: "bg-emerald-500",
      text: "text-emerald-400",
    };
  }
  if (score >= 70) {
    return {
      badge: "border-cyan-500/45 bg-cyan-500/15 text-cyan-300",
      bar: "bg-cyan-400",
      text: "text-cyan-400",
    };
  }
  if (score >= 55) {
    return {
      badge: "border-amber-500/45 bg-amber-500/15 text-amber-300",
      bar: "bg-amber-400",
      text: "text-amber-400",
    };
  }
  return {
    badge: "border-rose-500/45 bg-rose-500/15 text-rose-300",
    bar: "bg-rose-500",
    text: "text-rose-400",
  };
}

interface CompletedQueueItem {
  ticker: string;
  trFile: string | null;
  enFile: string | null;
  safetyScore: number | null;
}

interface WaveItemStatus {
  ticker: string;
  status: "running" | "completed";
  trReady: boolean;
  enReady: boolean;
  trFile: string | null;
  enFile: string | null;
  safetyScore: number | null;
}

interface ActiveGenerationJob {
  jobId: string;
  ticker: string;
  reportType: "TA" | "FA";
  category: string;
  customNote?: string;
  scoreOnly?: boolean;
  taMode?: "trading" | "investing";
  batchMode?: boolean;
  waveTickers?: string[];
  waveIndex?: number;
  totalWaves?: number;
  waveItems?: Record<string, WaveItemStatus>;
  targetAgentId: string;
  targetAgentName: string;
  startedAt: number;
  batchStartedAt: number;
  status: "running" | "completed";
  trReady: boolean;
  enReady: boolean;
  trFile: string | null;
  enFile: string | null;
  safetyScore: number | null;
  expectedPaths: {
    tr: string;
    en: string;
  };
  queueTickers: string[];
  currentIndex: number;
  completedItems: CompletedQueueItem[];
}

const MAX_PARALLEL_WAVE_SIZE = 5;

function parseTickerList(input: string): string[] {
  const rawParts = input.toUpperCase().split(/[,;\s]+/);
  const result: string[] = [];
  const seen = new Set<string>();
  for (const part of rawParts) {
    const cleaned = part.replace(/[^A-Z0-9._-]/g, "");
    if (cleaned && !seen.has(cleaned)) {
      seen.add(cleaned);
      result.push(cleaned);
    }
  }
  return result;
}

const QUICK_TICKER_CHIPS: Record<string, string[]> = {
  Stocks: ["NVDA", "MSFT", "AAPL", "GOOG", "AMZN", "META", "TSM", "PLTR"],
  Crypto: ["BTC", "ETH", "SOL", "SUI", "ARB", "LINK", "AAVE", "ENA"],
  BIST: ["THYAO", "TUPRS", "FROTO", "TCELL", "ASELS", "KCHOL", "ISCTR", "BIMAS"],
  Commodities: [
    "GOLD",
    "SILVER",
    "PLATINUM",
    "OIL",
    "COPPER",
    "URANIUM",
    "NATGAS",
    "ALUMINUM",
  ],
};

function formatElapsedSeconds(totalSec: number): string {
  const m = Math.floor(totalSec / 60);
  const s = totalSec % 60;
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

export function AnalysisPdfsTab({
  reportType = "TA",
}: {
  reportType?: "TA" | "FA";
}) {
  const { isEn } = useLanguage();
  const isFaMode = reportType === "FA";
  const [items, setItems] = useState<AnalysisPdfItem[]>([]);
  const [scoreHistory, setScoreHistory] = useState<
    Record<string, Array<{ reportDate: string; score: number }>>
  >({});
  const [dbScores, setDbScores] = useState<
    Array<{
      ticker: string;
      category: string;
      reportDate: string;
      score: number;
      updatedAt: string;
    }>
  >([]);
  const [isLoading, setIsLoading] = useState(true);
  const [selectedCategory, setSelectedCategory] = useState<string>(
    reportType === "FA" ? "Stocks" : "Crypto"
  );
  const [searchQuery, setSearchQuery] = useState("");
  const [activePdf, setActivePdf] = useState<AnalysisPdfItem | null>(null);

  // 1-Click Report Generation State (TA Bot / FA Bot)
  const [isGenModalOpen, setIsGenModalOpen] = useState(false);
  const [isScoreOnlyGenMode, setIsScoreOnlyGenMode] = useState(false);
  const [genTaMode, setGenTaMode] = useState<"trading" | "investing">("trading");
  const [genTicker, setGenTicker] = useState("");
  const [genCategory, setGenCategory] = useState<string>(
    reportType === "FA" ? "Stocks" : "Crypto"
  );
  const [genCustomNote, setGenCustomNote] = useState("");
  const [isSubmittingGen, setIsSubmittingGen] = useState(false);
  const [genErrorMsg, setGenErrorMsg] = useState<string | null>(null);
  const [activeGenJob, setActiveGenJob] = useState<ActiveGenerationJob | null>(
    null
  );
  const [elapsedGenSec, setElapsedGenSec] = useState(0);
  const isAdvancingQueueRef = useRef(false);

  const parsedGenTickers = useMemo(() => parseTickerList(genTicker), [genTicker]);

  const handleToggleQuickChip = (chip: string) => {
    const current = parseTickerList(genTicker);
    const next = current.includes(chip)
      ? current.filter((t) => t !== chip)
      : [...current, chip];
    setGenTicker(next.join(", "));
  };

  // Smart Export to Trading Journal / Fundamental State
  const [exportSourcePdf, setExportSourcePdf] =
    useState<AnalysisPdfItem | null>(null);
  const [isExtracting, setIsExtracting] = useState(false);
  const [isSavingJournal, setIsSavingJournal] = useState(false);
  const [exportTicker, setExportTicker] = useState("");
  const [exportCategory, setExportCategory] = useState<string>("ALTCOINS");
  const [exportStatus, setExportStatus] = useState<string>("Pending");
  const [exportDate, setExportDate] = useState<string>(
    getLocalTodayInputValue()
  );
  const [exportNote, setExportNote] = useState("");
  const [exportImages, setExportImages] = useState<string[]>([]);
  const [exportSuccessMsg, setExportSuccessMsg] = useState<string | null>(null);
  const extraFileInputRef = useRef<HTMLInputElement | null>(null);

  const categories = useMemo(
    () =>
      isFaMode
        ? ["Stocks", "Crypto", "BIST", "Commodities"]
        : ["Crypto", "Stocks", "BIST", "Commodities"],
    [isFaMode]
  );

  useEffect(() => {
    setSelectedCategory((prev) =>
      categories.includes(prev) ? prev : isFaMode ? "Stocks" : "Crypto"
    );
  }, [categories, isFaMode]);

  const fetchPdfs = useCallback(async () => {
    setIsLoading(true);
    try {
      const res = await fetch(`/api/analysis-pdfs?type=${reportType}`, {
        cache: "no-store",
      });
      if (res.ok) {
        const data = await res.json();
        const rawItems: AnalysisPdfItem[] = Array.isArray(data.items)
          ? data.items
          : [];
        setItems(
          rawItems.filter((item) => (item.reportType || "TA") === reportType)
        );
        if (data.scoreHistory && typeof data.scoreHistory === "object") {
          setScoreHistory(data.scoreHistory);
        }
        if (Array.isArray(data.dbScores)) {
          setDbScores(data.dbScores);
        }
      }
    } catch (err) {
      console.error("Failed to load Analysis PDFs:", err);
    } finally {
      setIsLoading(false);
    }
  }, [reportType]);

  useEffect(() => {
    fetchPdfs();
  }, [fetchPdfs]);

  // Elapsed timer for active report generation
  useEffect(() => {
    if (!activeGenJob || activeGenJob.status !== "running") return;
    const baseStart = activeGenJob.batchStartedAt || activeGenJob.startedAt;
    const updateElapsed = () => {
      const diff = Math.max(0, Math.floor((Date.now() - baseStart) / 1000));
      setElapsedGenSec(diff);
    };
    updateElapsed();
    const timer = setInterval(updateElapsed, 1000);
    return () => clearInterval(timer);
  }, [activeGenJob]);

  // Background polling every 4s while activeGenJob is running (supports parallel max-5 subagent waves + single mode)
  useEffect(() => {
    if (!activeGenJob || activeGenJob.status !== "running") return;

    let cancelled = false;
    const checkStatus = async () => {
      if (isAdvancingQueueRef.current) return;
      try {
        // Parallel Wave Batch Polling Mode (max 5 concurrent subagents per wave)
        if (
          activeGenJob.batchMode &&
          activeGenJob.waveTickers &&
          activeGenJob.waveTickers.length > 0
        ) {
          const currentWaveIdx = activeGenJob.waveIndex || 0;
          const totalWaves = activeGenJob.totalWaves || 1;
          const hasMoreWaves = currentWaveIdx + 1 < totalWaves;
          const params = new URLSearchParams({
            tickers: activeGenJob.waveTickers.join(","),
            reportType: activeGenJob.reportType,
            category: activeGenJob.category,
            startedAt: String(activeGenJob.startedAt),
            ...(activeGenJob.scoreOnly ? { scoreOnly: "1" } : {}),
            ...(activeGenJob.reportType === "TA" && activeGenJob.taMode
              ? { taMode: activeGenJob.taMode }
              : {}),
            ...(hasMoreWaves ? { skipAutoReset: "1" } : {}),
          });
          const res = await fetch(
            `/api/analysis-pdfs/generate?${params.toString()}`,
            { cache: "no-store" }
          );
          if (!res.ok || cancelled || isAdvancingQueueRef.current) return;
          const data = await res.json();
          if (cancelled || isAdvancingQueueRef.current) return;

          const itemsArr: WaveItemStatus[] = Array.isArray(data.items)
            ? data.items
            : [];
          const nextWaveMap: Record<string, WaveItemStatus> = {
            ...(activeGenJob.waveItems || {}),
          };
          let newlyCompletedAny = false;
          const updatedCompletedItems = [...(activeGenJob.completedItems || [])];

          for (const it of itemsArr) {
            const prevIt = nextWaveMap[it.ticker];
            if (
              (it.trReady && !prevIt?.trReady) ||
              (it.enReady && !prevIt?.enReady) ||
              (it.status === "completed" && prevIt?.status !== "completed")
            ) {
              newlyCompletedAny = true;
            }
            nextWaveMap[it.ticker] = it;
            if (it.status === "completed") {
              const existingIdx = updatedCompletedItems.findIndex(
                (c) => c.ticker === it.ticker
              );
              const entry: CompletedQueueItem = {
                ticker: it.ticker,
                trFile: it.trFile,
                enFile: it.enFile,
                safetyScore: it.safetyScore,
              };
              if (existingIdx >= 0) {
                updatedCompletedItems[existingIdx] = entry;
              } else {
                updatedCompletedItems.push(entry);
              }
            }
          }

          if (data.status !== "completed") {
            setActiveGenJob((prev) =>
              prev
                ? {
                    ...prev,
                    waveItems: nextWaveMap,
                    completedItems: updatedCompletedItems,
                  }
                : null
            );
            if (newlyCompletedAny) {
              fetchPdfs();
            }
            return;
          }

          // Current parallel wave completed!
          isAdvancingQueueRef.current = true;
          setSelectedCategory(activeGenJob.category);
          await fetchPdfs();

          if (hasMoreWaves) {
            const nextWaveIdx = currentWaveIdx + 1;
            const nextWaveTickers = activeGenJob.queueTickers.slice(
              nextWaveIdx * MAX_PARALLEL_WAVE_SIZE,
              (nextWaveIdx + 1) * MAX_PARALLEL_WAVE_SIZE
            );
            if (nextWaveTickers.length > 0) {
              try {
                const nextRes = await fetch("/api/analysis-pdfs/generate", {
                  method: "POST",
                  headers: { "Content-Type": "application/json" },
                  body: JSON.stringify({
                    tickers: nextWaveTickers,
                    reportType: activeGenJob.reportType,
                    category: activeGenJob.category,
                    customNote: activeGenJob.customNote || "",
                    scoreOnly: Boolean(activeGenJob.scoreOnly),
                    ...(activeGenJob.reportType === "TA"
                      ? { taMode: activeGenJob.taMode || "trading" }
                      : {}),
                  }),
                });
                const nextData = await nextRes.json().catch(() => ({}));
                if (nextRes.ok && Array.isArray(nextData.tickers)) {
                  const nextInitMap: Record<string, WaveItemStatus> = {
                    ...nextWaveMap,
                  };
                  for (const nt of nextWaveTickers) {
                    nextInitMap[nt] = {
                      ticker: nt,
                      status: "running",
                      trReady: false,
                      enReady: false,
                      trFile: null,
                      enFile: null,
                      safetyScore: null,
                    };
                  }
                  setActiveGenJob((prev) =>
                    prev
                      ? {
                          ...prev,
                          jobId: nextData.jobId,
                          ticker: nextWaveTickers[0],
                          startedAt: nextData.startedAt || Date.now(),
                          status: "running",
                          waveTickers: nextWaveTickers,
                          waveIndex: nextWaveIdx,
                          waveItems: nextInitMap,
                          currentIndex: nextWaveIdx * MAX_PARALLEL_WAVE_SIZE,
                          completedItems: updatedCompletedItems,
                        }
                      : null
                  );
                  isAdvancingQueueRef.current = false;
                  return;
                }
              } catch (nextErr) {
                console.error("Failed to start next parallel wave:", nextErr);
              }
            }
          }

          // All waves completed!
          setActiveGenJob((prev) =>
            prev
              ? {
                  ...prev,
                  status: "completed",
                  trReady: true,
                  enReady: true,
                  waveItems: nextWaveMap,
                  completedItems: updatedCompletedItems,
                }
              : null
          );
          isAdvancingQueueRef.current = false;

          if (activeGenJob.scoreOnly) {
            const summaryStr = updatedCompletedItems
              .map((c) => `${c.ticker} (${c.safetyScore ?? "—"}/100)`)
              .join(", ");
            setExportSuccessMsg(
              isEn
                ? `🛡️ ${updatedCompletedItems.length} assets (${summaryStr}) Safety Scores calculated in parallel and saved to FaSafetyScoreHistory DB!`
                : `🛡️ ${updatedCompletedItems.length} varlık (${summaryStr}) Yatırım Güven Skoru paralel hesaplandı ve FaSafetyScoreHistory DB'ye işlendi!`
            );
          } else {
            const summaryStr = updatedCompletedItems
              .map((c) =>
                activeGenJob.reportType === "FA" &&
                typeof c.safetyScore === "number"
                  ? `${c.ticker} (${c.safetyScore}/100)`
                  : c.ticker
              )
              .join(", ");
            const totalPdfs = updatedCompletedItems.length * 2;
            setExportSuccessMsg(
              isEn
                ? `⚡ ${updatedCompletedItems.length} assets (${summaryStr}) • Total ${totalPdfs} bilingual (TR + EN) ${activeGenJob.reportType} PDF reports generated in parallel!`
                : `⚡ ${updatedCompletedItems.length} varlık (${summaryStr}) • Toplam ${totalPdfs} adet çift dilli (TR + EN) ${activeGenJob.reportType} PDF raporu paralel olarak başarıyla üretildi!`
            );
          }
          setTimeout(() => setExportSuccessMsg(null), 10000);
          return;
        }

        const params = new URLSearchParams({
          ticker: activeGenJob.ticker,
          reportType: activeGenJob.reportType,
          category: activeGenJob.category,
          startedAt: String(activeGenJob.startedAt),
          ...(activeGenJob.scoreOnly ? { scoreOnly: "1" } : {}),
          ...(activeGenJob.reportType === "TA" && activeGenJob.taMode
            ? { taMode: activeGenJob.taMode }
            : {}),
        });
        const res = await fetch(
          `/api/analysis-pdfs/generate?${params.toString()}`,
          { cache: "no-store" }
        );
        if (!res.ok || cancelled || isAdvancingQueueRef.current) return;
        const data = await res.json();
        if (cancelled || isAdvancingQueueRef.current) return;

        const itemCompleted = data.status === "completed";
        const newlyReady =
          (data.trReady && !activeGenJob.trReady) ||
          (data.enReady && !activeGenJob.enReady);

        if (!itemCompleted) {
          setActiveGenJob((prev) =>
            prev
              ? {
                  ...prev,
                  trReady: Boolean(data.trReady),
                  enReady: Boolean(data.enReady),
                  trFile: data.trFile || prev.trFile,
                  enFile: data.enFile || prev.enFile,
                  safetyScore:
                    typeof data.safetyScore === "number"
                      ? data.safetyScore
                      : prev.safetyScore,
                }
              : null
          );
          if (newlyReady) {
            fetchPdfs();
          }
          return;
        }

        // Current ticker finished!
        isAdvancingQueueRef.current = true;
        const finishedItem: CompletedQueueItem = {
          ticker: activeGenJob.ticker,
          trFile: data.trFile || activeGenJob.trFile,
          enFile: data.enFile || activeGenJob.enFile,
          safetyScore:
            typeof data.safetyScore === "number"
              ? data.safetyScore
              : activeGenJob.safetyScore,
        };
        const updatedCompletedItems = [
          ...(activeGenJob.completedItems || []).filter(
            (c) => c.ticker !== finishedItem.ticker
          ),
          finishedItem,
        ];

        setSelectedCategory(activeGenJob.category);
        await fetchPdfs();

        const nextIdx = (activeGenJob.currentIndex || 0) + 1;
        const queue = activeGenJob.queueTickers || [activeGenJob.ticker];

        if (nextIdx < queue.length) {
          const nextTicker = queue[nextIdx];
          try {
            const nextRes = await fetch("/api/analysis-pdfs/generate", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                ticker: nextTicker,
                reportType: activeGenJob.reportType,
                category: activeGenJob.category,
                customNote: activeGenJob.customNote || "",
                scoreOnly: Boolean(activeGenJob.scoreOnly),
                ...(activeGenJob.reportType === "TA"
                  ? { taMode: activeGenJob.taMode || "trading" }
                  : {}),
              }),
            });
            const nextData = await nextRes.json().catch(() => ({}));
            if (nextRes.ok && nextData.ticker) {
              setActiveGenJob((prev) =>
                prev
                  ? {
                      ...prev,
                      jobId: nextData.jobId,
                      ticker: nextData.ticker,
                      startedAt: nextData.startedAt || Date.now(),
                      status: "running",
                      trReady: false,
                      enReady: false,
                      trFile: null,
                      enFile: null,
                      safetyScore: null,
                      expectedPaths: nextData.expectedPaths || prev.expectedPaths,
                      currentIndex: nextIdx,
                      completedItems: updatedCompletedItems,
                    }
                  : null
              );
              isAdvancingQueueRef.current = false;
              return;
            }
          } catch (nextErr) {
            console.error("Failed to start next ticker in queue:", nextErr);
          }
        }

        // Entire queue completed!
        setActiveGenJob((prev) =>
          prev
            ? {
                ...prev,
                status: "completed",
                trReady: Boolean(data.trReady),
                enReady: Boolean(data.enReady),
                trFile: finishedItem.trFile,
                enFile: finishedItem.enFile,
                safetyScore: finishedItem.safetyScore,
                completedItems: updatedCompletedItems,
              }
            : null
        );
        isAdvancingQueueRef.current = false;

        if (updatedCompletedItems.length > 1) {
          if (activeGenJob.scoreOnly) {
            const summaryStr = updatedCompletedItems
              .map((c) => `${c.ticker} (${c.safetyScore ?? "—"}/100)`)
              .join(", ");
            setExportSuccessMsg(
              isEn
                ? `🛡️ ${updatedCompletedItems.length} assets (${summaryStr}) Safety Scores calculated and saved to FaSafetyScoreHistory DB!`
                : `🛡️ ${updatedCompletedItems.length} varlık (${summaryStr}) Yatırım Güven Skoru hesaplandı ve FaSafetyScoreHistory DB'ye işlendi!`
            );
          } else {
            const summaryStr = updatedCompletedItems
              .map((c) =>
                activeGenJob.reportType === "FA" &&
                typeof c.safetyScore === "number"
                  ? `${c.ticker} (${c.safetyScore}/100)`
                  : c.ticker
              )
              .join(", ");
            const totalPdfs = updatedCompletedItems.length * 2;
            setExportSuccessMsg(
              isEn
                ? `⚡ ${updatedCompletedItems.length} assets (${summaryStr}) • Total ${totalPdfs} bilingual (TR + EN) ${activeGenJob.reportType} PDF reports generated!`
                : `⚡ ${updatedCompletedItems.length} varlık (${summaryStr}) • Toplam ${totalPdfs} adet çift dilli (TR + EN) ${activeGenJob.reportType} PDF raporu başarıyla üretildi!`
            );
          }
        } else if (activeGenJob.scoreOnly) {
          setExportSuccessMsg(
            isEn
              ? `🛡️ ${activeGenJob.ticker} (${activeGenJob.category}) Investment Safety Score calculated: ${finishedItem.safetyScore ?? "—"}/100 (Saved directly to FaSafetyScoreHistory DB without PDF)!`
              : `🛡️ ${activeGenJob.ticker} (${activeGenJob.category}) Yatırım Güven Skoru hesaplandı: ${finishedItem.safetyScore ?? "—"}/100 (PDF üretilmeden doğrudan FaSafetyScoreHistory DB'ye işlendi)!`
          );
        } else {
          const scoreText =
            activeGenJob.reportType === "FA" &&
            typeof finishedItem.safetyScore === "number"
              ? isEn
                ? ` • Safety Score: ${finishedItem.safetyScore}/100 (Saved to FaSafetyScoreHistory DB)`
                : ` • Güven Skoru: ${finishedItem.safetyScore}/100 (FaSafetyScoreHistory DB'ye işlendi)`
              : "";
          setExportSuccessMsg(
            isEn
              ? `⚡ ${activeGenJob.ticker} (${activeGenJob.category}) bilingual (TR + EN) ${activeGenJob.reportType} report generated successfully${scoreText}!`
              : `⚡ ${activeGenJob.ticker} (${activeGenJob.category}) çift dilli (TR + EN) ${activeGenJob.reportType} raporu başarıyla üretildi${scoreText}!`
          );
        }
        setTimeout(() => setExportSuccessMsg(null), 10000);
      } catch (err) {
        isAdvancingQueueRef.current = false;
        console.error("Failed to poll report generation status:", err);
      }
    };

    const interval = setInterval(checkStatus, 4000);
    return () => {
      cancelled = true;
      clearInterval(interval);
    };
  }, [activeGenJob, fetchPdfs, isEn]);

  const handleOpenGenerateModal = (scoreOnlyMode = false) => {
    setGenErrorMsg(null);
    if (!activeGenJob || activeGenJob.status === "completed") {
      setActiveGenJob(null);
      setIsScoreOnlyGenMode(isFaMode && scoreOnlyMode);
      if (!isFaMode) {
        setGenTaMode("trading");
      }
      setGenCategory(
        categories.includes(selectedCategory)
          ? selectedCategory
          : isFaMode
          ? "Stocks"
          : "Crypto"
      );
    }
    setIsGenModalOpen(true);
  };

  const handleStartGeneration = async (e: React.FormEvent) => {
    e.preventDefault();
    const tickers = parseTickerList(genTicker);
    if (tickers.length === 0) {
      setGenErrorMsg(
        isEn
          ? "Please enter at least one valid asset symbol (e.g., BTC or BTC, ETH)."
          : "Lütfen en az bir geçerli varlık sembolü girin (Örn: BTC veya BTC, ETH)."
      );
      return;
    }

    const isBatch = tickers.length > 1;
    const firstWave = tickers.slice(0, MAX_PARALLEL_WAVE_SIZE);
    const totalWaves = Math.ceil(tickers.length / MAX_PARALLEL_WAVE_SIZE);
    const firstTicker = firstWave[0];
    setIsSubmittingGen(true);
    setGenErrorMsg(null);
    isAdvancingQueueRef.current = false;
    try {
      const res = await fetch("/api/analysis-pdfs/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...(isBatch ? { tickers: firstWave } : { ticker: firstTicker }),
          reportType,
          category: genCategory,
          customNote: genCustomNote.trim(),
          scoreOnly: isFaMode && isScoreOnlyGenMode,
          ...(!isFaMode ? { taMode: genTaMode } : {}),
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(
          data.error ||
            (isEn
              ? "An error occurred while starting agent report generation."
              : "Ajan rapor üretimi başlatılırken bir hata oluştu.")
        );
      }

      const nowMs = data.startedAt || Date.now();
      const initialWaveItems: Record<string, WaveItemStatus> = {};
      if (isBatch) {
        for (const wt of firstWave) {
          initialWaveItems[wt] = {
            ticker: wt,
            status: "running",
            trReady: false,
            enReady: false,
            trFile: null,
            enFile: null,
            safetyScore: null,
          };
        }
      }
      setElapsedGenSec(0);
      setActiveGenJob({
        jobId: data.jobId,
        ticker: data.ticker || firstTicker,
        reportType: data.reportType,
        category: data.category,
        customNote: genCustomNote.trim(),
        scoreOnly: Boolean(data.scoreOnly),
        taMode: !isFaMode ? (data.taMode || genTaMode) : undefined,
        batchMode: isBatch,
        waveTickers: isBatch ? firstWave : undefined,
        waveIndex: isBatch ? 0 : undefined,
        totalWaves: isBatch ? totalWaves : undefined,
        waveItems: isBatch ? initialWaveItems : undefined,
        targetAgentId: data.targetAgentId,
        targetAgentName: data.targetAgentName,
        startedAt: nowMs,
        batchStartedAt: nowMs,
        status: "running",
        trReady: false,
        enReady: false,
        trFile: null,
        enFile: null,
        safetyScore: null,
        expectedPaths: data.expectedPaths || { tr: "", en: "" },
        queueTickers: tickers,
        currentIndex: 0,
        completedItems: [],
      });
    } catch (err) {
      setGenErrorMsg(
        err instanceof Error
          ? err.message
          : isEn
          ? "An error occurred while starting report generation."
          : "Rapor üretimi başlatılırken hata oluştu."
      );
    } finally {
      setIsSubmittingGen(false);
    }
  };

  // Support Ctrl+V image pasting inside the Export modal
  useEffect(() => {
    if (!exportSourcePdf) return;
    const handlePaste = async (e: ClipboardEvent) => {
      const pasted = extractClipboardFiles(e.clipboardData);
      if (pasted.length > 0) {
        e.preventDefault();
        const urls = await filesToDataUrls(pasted);
        setExportImages((prev) => [...prev, ...urls]);
      }
    };
    window.addEventListener("paste", handlePaste);
    return () => window.removeEventListener("paste", handlePaste);
  }, [exportSourcePdf]);

  const handleOpenJournalExport = async (pdf: AnalysisPdfItem) => {
    setExportSourcePdf(pdf);
    setIsExtracting(true);
    setExportTicker(pdf.ticker);
    setExportDate(getLocalTodayInputValue());
    setExportStatus("Pending");
    setExportNote("");
    setExportImages([]);

    try {
      const res = await fetch(
        `/api/analysis-pdfs/extract?path=${encodeURIComponent(
          pdf.relativePath
        )}`,
        { cache: "no-store" }
      );
      if (res.ok) {
        const data = await res.json();
        setExportTicker(data.ticker || pdf.ticker);
        setExportCategory(data.suggestedCategory || "ALTCOINS");
        setExportNote(data.scenarioText || "");
        setExportImages(Array.isArray(data.images) ? data.images : []);
      }
    } catch (err) {
      console.error("Failed to extract PDF content:", err);
    } finally {
      setIsExtracting(false);
    }
  };

  const handleConfirmJournalExport = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!exportTicker.trim() || !exportNote.trim()) return;

    setIsSavingJournal(true);
    try {
      const savedTicker = exportTicker.trim().toUpperCase();
      const imgCount = exportImages.length;

      if (isFaMode) {
        const res = await fetch("/api/fundamentals", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            asset: savedTicker,
            date: exportDate,
            note: exportNote.trim(),
            attachments: exportImages,
          }),
        });

        if (!res.ok) throw new Error("Failed to save to Fundamental & On-Chain");

        setExportSourcePdf(null);
        setExportSuccessMsg(
          isEn
            ? `${savedTicker} fundamental analysis report and ${imgCount} image(s) exported to Fundamental & On-Chain!`
            : `${savedTicker} temel analiz raporu ve ${imgCount} görsel Fundamental & On-Chain sekmesine başarıyla aktarıldı!`
        );
      } else {
        const res = await fetch("/api/tech-analysis", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            ticker: savedTicker,
            category: exportCategory,
            date: exportDate,
            status: exportStatus,
            note: exportNote.trim(),
            attachments: exportImages,
          }),
        });

        if (!res.ok) throw new Error("Failed to save to Trading Journal");

        setExportSourcePdf(null);
        setExportSuccessMsg(
          isEn
            ? `${savedTicker} setup scenarios and ${imgCount} chart image(s) exported to Trading Journal (${exportCategory})!`
            : `${savedTicker} kurulum senaryoları ve ${imgCount} grafik görseli Trading Journal (${exportCategory}) sekmesine aktarıldı!`
        );
      }
      setTimeout(() => setExportSuccessMsg(null), 5000);
    } catch (err) {
      console.error("Failed to export report:", err);
      alert(
        isFaMode
          ? isEn
            ? "An error occurred while saving to Fundamental & On-Chain."
            : "Fundamental & On-Chain tablosuna kaydedilirken bir hata oluştu."
          : isEn
          ? "An error occurred while saving to Trading Journal."
          : "Trading Journal'a kaydedilirken bir hata oluştu."
      );
    } finally {
      setIsSavingJournal(false);
    }
  };

  const categoryCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const cat of categories) counts[cat] = 0;
    for (const item of items) {
      counts[item.category] = (counts[item.category] || 0) + 1;
    }
    return counts;
  }, [items, categories]);

  const filteredItems = useMemo(() => {
    return items.filter((item) => {
      if (item.category !== selectedCategory) {
        return false;
      }
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        return (
          item.ticker.toLowerCase().includes(q) ||
          item.title.toLowerCase().includes(q) ||
          item.name.toLowerCase().includes(q) ||
          item.category.toLowerCase().includes(q) ||
          item.language.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [items, selectedCategory, searchQuery]);

  // Pair Turkish (left) and English (right) versions of the same report row, sorted newest-first
  const pairedRows = useMemo<PairedReportRow[]>(() => {
    const sorted = [...filteredItems].sort(
      (a, b) =>
        new Date(b.modifiedAt).getTime() - new Date(a.modifiedAt).getTime()
    );

    const rowMap = new Map<string, PairedReportRow>();
    const legacyRankCounters = new Map<string, number>();

    for (const item of sorted) {
      const ticker = item.ticker.toUpperCase();
      const isTr = item.language === "Turkish";
      const dateMatch = item.name.match(/(\d{4}-\d{2}-\d{2})/);
      const itemTime = new Date(item.modifiedAt).getTime();

      let baseKey: string;
      const modeSuffix = item.taMode ? `__${item.taMode}` : "";
      if (dateMatch) {
        baseKey = `${ticker}__${dateMatch[1]}${modeSuffix}`;
      } else {
        const rankKey = `${ticker}__${isTr ? "TR" : "EN"}${modeSuffix}`;
        const rank = legacyRankCounters.get(rankKey) || 0;
        legacyRankCounters.set(rankKey, rank + 1);
        baseKey = `${ticker}__LEGACY_${rank}${modeSuffix}`;
      }

      // Ensure we don't overwrite if multiple same-day reports exist in the same language
      let finalKey = baseKey;
      let collisionIdx = 1;
      while (rowMap.has(finalKey)) {
        const existing = rowMap.get(finalKey)!;
        if ((isTr && !existing.tr) || (!isTr && !existing.en)) {
          break;
        }
        collisionIdx++;
        finalKey = `${baseKey}_${collisionIdx}`;
      }

      let row = rowMap.get(finalKey);
      if (!row) {
        row = {
          pairKey: finalKey,
          ticker,
          category: item.category,
          dateLabel: dateMatch ? dateMatch[1] : null,
          tr: null,
          en: null,
          latestTime: itemTime,
        };
        rowMap.set(finalKey, row);
      }

      if (isTr) {
        row.tr = item;
      } else {
        row.en = item;
      }
      if (itemTime > row.latestTime) {
        row.latestTime = itemTime;
      }
    }

    return Array.from(rowMap.values()).sort(
      (a, b) => b.latestTime - a.latestTime
    );
  }, [filteredItems]);

  // 3rd Column (FA Mode): Unique assets deduplicated by latest FA report or score-only DB record, sorted by safetyScore DESC
  const rankedUniqueAssets = useMemo<RankedUniqueAsset[]>(() => {
    if (!isFaMode) return [];

    const rowsByTicker = new Map<string, PairedReportRow[]>();
    for (const row of pairedRows) {
      const t = row.ticker.toUpperCase();
      const arr = rowsByTicker.get(t) || [];
      arr.push(row);
      rowsByTicker.set(t, arr);
    }

    const seenTickers = new Set<string>();
    const uniqueList: RankedUniqueAsset[] = [];

    // pairedRows is already sorted newest-first (b.latestTime - a.latestTime),
    // so the first row encountered per ticker is strictly the latest FA analysis on disk.
    for (const row of pairedRows) {
      const ticker = row.ticker.toUpperCase();
      if (seenTickers.has(ticker)) continue;

      const preferredPdf = isEn ? row.en || row.tr : row.tr || row.en;
      if (!preferredPdf) continue;

      seenTickers.add(ticker);
      let score = row.tr?.safetyScore ?? row.en?.safetyScore ?? null;
      let dateLabel =
        row.dateLabel ||
        new Date(row.latestTime).toISOString().slice(0, 10);

      const dbHistory =
        scoreHistory[`${row.category}__${ticker}`] ||
        scoreHistory[ticker] ||
        [];

      // If a newer (or same-day updated) score-only calculation exists in DB, prefer its score & date
      if (dbHistory.length > 0 && dbHistory[0].reportDate >= dateLabel) {
        score = dbHistory[0].score;
        dateLabel = dbHistory[0].reportDate;
      }

      // Determine previousScore & previousDateLabel (strictly null if only 1 report exists)
      let previousScore: number | null = null;
      let previousDateLabel: string | null = null;

      // 1) Check if an older report row exists on disk for this ticker
      const tickerRows = rowsByTicker.get(ticker) || [];
      if (tickerRows.length > 1) {
        for (let i = 1; i < tickerRows.length; i++) {
          const olderRow = tickerRows[i];
          const olderScore =
            olderRow.tr?.safetyScore ?? olderRow.en?.safetyScore ?? null;
          const olderDate =
            olderRow.dateLabel ||
            new Date(olderRow.latestTime).toISOString().slice(0, 10);
          if (typeof olderScore === "number" && olderDate < dateLabel) {
            previousScore = olderScore;
            previousDateLabel = olderDate;
            break;
          }
        }
      }

      // 2) Fallback to PostgreSQL FaSafetyScoreHistory if disk only has 1 report row
      if (previousScore === null && dbHistory.length > 1) {
        const olderDbEntry = dbHistory.find(
          (entry) => entry.reportDate < dateLabel
        );
        if (olderDbEntry && typeof olderDbEntry.score === "number") {
          previousScore = olderDbEntry.score;
          previousDateLabel = olderDbEntry.reportDate;
        }
      }

      const scoreDelta =
        typeof score === "number" && typeof previousScore === "number"
          ? score - previousScore
          : null;

      const totalReportCount = Math.max(
        tickerRows.length,
        dbHistory.length,
        1
      );

      uniqueList.push({
        ticker,
        score,
        previousScore,
        previousDateLabel,
        scoreDelta,
        latestRow: row,
        preferredPdf,
        dateLabel,
        latestTime: row.latestTime,
        reportCount: totalReportCount,
      });
    }

    // Also include score-only assets from PostgreSQL FaSafetyScoreHistory that do not have PDFs on disk
    const q = searchQuery.trim().toLowerCase();
    for (const dbRow of dbScores) {
      if (dbRow.category !== selectedCategory) continue;
      const ticker = String(dbRow.ticker || "").toUpperCase().trim();
      if (!ticker || seenTickers.has(ticker)) continue;
      if (
        q &&
        !ticker.toLowerCase().includes(q) &&
        !dbRow.category.toLowerCase().includes(q)
      ) {
        continue;
      }

      seenTickers.add(ticker);
      const dbHistory =
        scoreHistory[`${dbRow.category}__${ticker}`] ||
        scoreHistory[ticker] ||
        [];
      const score = typeof dbRow.score === "number" ? dbRow.score : null;
      const dateLabel = dbRow.reportDate;

      let previousScore: number | null = null;
      let previousDateLabel: string | null = null;
      if (dbHistory.length > 1) {
        const olderDbEntry = dbHistory.find(
          (entry) => entry.reportDate < dateLabel
        );
        if (olderDbEntry && typeof olderDbEntry.score === "number") {
          previousScore = olderDbEntry.score;
          previousDateLabel = olderDbEntry.reportDate;
        }
      }

      const scoreDelta =
        typeof score === "number" && typeof previousScore === "number"
          ? score - previousScore
          : null;

      uniqueList.push({
        ticker,
        score,
        previousScore,
        previousDateLabel,
        scoreDelta,
        latestRow: null,
        preferredPdf: null,
        dateLabel,
        latestTime: new Date(dbRow.updatedAt || dbRow.reportDate).getTime(),
        reportCount: Math.max(dbHistory.length, 1),
      });
    }

    return uniqueList.sort((a, b) => {
      const scoreDiff = (b.score ?? -1) - (a.score ?? -1);
      if (scoreDiff !== 0) return scoreDiff;
      const timeDiff = b.latestTime - a.latestTime;
      if (timeDiff !== 0) return timeDiff;
      return a.ticker.localeCompare(b.ticker);
    });
  }, [
    isFaMode,
    pairedRows,
    scoreHistory,
    dbScores,
    selectedCategory,
    searchQuery,
    isEn,
  ]);

  const averageSafetyScore = useMemo(() => {
    const scored = rankedUniqueAssets.filter(
      (a) => typeof a.score === "number"
    );
    if (scored.length === 0) return null;
    const sum = scored.reduce((acc, a) => acc + (a.score || 0), 0);
    return Math.round(sum / scored.length);
  }, [rankedUniqueAssets]);

  const trCount = useMemo(
    () => pairedRows.reduce((acc, r) => acc + (r.tr ? 1 : 0), 0),
    [pairedRows]
  );
  const enCount = useMemo(
    () => pairedRows.reduce((acc, r) => acc + (r.en ? 1 : 0), 0),
    [pairedRows]
  );

  // TA Mode: Split pairedRows into Spot (Investing) on the left and Trading (including legacy TA reports) on the right
  const spotRows = useMemo(
    () =>
      isFaMode
        ? []
        : pairedRows.filter(
            (r) => (r.tr?.taMode ?? r.en?.taMode) === "investing"
          ),
    [isFaMode, pairedRows]
  );

  const tradingRows = useMemo(
    () =>
      isFaMode
        ? []
        : pairedRows.filter(
            (r) => (r.tr?.taMode ?? r.en?.taMode) !== "investing"
          ),
    [isFaMode, pairedRows]
  );

  const spotCount = useMemo(
    () =>
      spotRows.reduce((acc, r) => acc + ((isEn ? r.en : r.tr) ? 1 : 0), 0),
    [spotRows, isEn]
  );

  const tradingCount = useMemo(
    () =>
      tradingRows.reduce((acc, r) => acc + ((isEn ? r.en : r.tr) ? 1 : 0), 0),
    [tradingRows, isEn]
  );

  // Ordered flat list for modal Prev/Next navigation matching active language column order
  const orderedModalPdfs = useMemo(() => {
    const list: AnalysisPdfItem[] = [];
    const sourceRows = isFaMode ? pairedRows : [...spotRows, ...tradingRows];
    for (const r of sourceRows) {
      const activeLangPdf = isEn ? r.en : r.tr;
      if (activeLangPdf) list.push(activeLangPdf);
    }
    return list;
  }, [isFaMode, pairedRows, spotRows, tradingRows, isEn]);

  const currentPdfIdx = useMemo(() => {
    if (!activePdf) return -1;
    return orderedModalPdfs.findIndex((p) => p.id === activePdf.id);
  }, [activePdf, orderedModalPdfs]);

  const prevPdf =
    currentPdfIdx > 0 ? orderedModalPdfs[currentPdfIdx - 1] : null;
  const nextPdf =
    currentPdfIdx !== -1 && currentPdfIdx < orderedModalPdfs.length - 1
      ? orderedModalPdfs[currentPdfIdx + 1]
      : null;

  const renderCategoryIcon = (cat: string, isOpen: boolean) => {
    if (cat === "Crypto") return <Coins className="size-4 text-emerald-400" />;
    if (cat === "Stocks")
      return <TrendingUp className="size-4 text-cyan-400" />;
    if (cat === "BIST")
      return <Building2 className="size-4 text-rose-400" />;
    if (cat === "Commodities") return <Gem className="size-4 text-amber-400" />;
    return isOpen ? (
      <FolderOpen className="size-4 text-emerald-400" />
    ) : (
      <Folder className="size-4 text-zinc-400" />
    );
  };

  const renderPdfCard = (pdf: AnalysisPdfItem) => (
    <div
      key={pdf.id}
      onClick={() => setActivePdf(pdf)}
      className={`group flex h-full items-center justify-between gap-2 rounded-lg border border-zinc-800/90 bg-[#090b10] px-3 py-2.5 transition-all cursor-pointer ${
        isFaMode
          ? "hover:border-cyan-500/50 hover:bg-[#0d1118] hover:shadow-[0_0_16px_rgba(6,182,212,0.1)]"
          : "hover:border-emerald-500/50 hover:bg-[#0d1118] hover:shadow-[0_0_16px_rgba(16,185,129,0.1)]"
      }`}
    >
      {/* Left: Ticker + TR/EN Badge + Report File Name */}
      <div className="flex min-w-0 flex-1 items-center gap-1.5">
        <span
          className={`inline-flex shrink-0 items-center rounded border px-1.5 py-0.5 font-mono text-[11px] font-bold ${
            isFaMode
              ? "border-cyan-500/40 bg-cyan-500/10 text-cyan-300"
              : "border-emerald-500/40 bg-emerald-500/10 text-emerald-300"
          }`}
        >
          {pdf.ticker}
        </span>
        <span
          className={`inline-flex shrink-0 items-center rounded border px-1.5 py-0.5 font-mono text-[10px] font-semibold ${
            pdf.language === "Turkish"
              ? "border-rose-500/40 bg-rose-500/10 text-rose-300"
              : "border-blue-500/40 bg-blue-500/10 text-blue-300"
          }`}
        >
          {pdf.language === "Turkish" ? "TR" : "EN"}
        </span>
        {!isFaMode && pdf.taMode === "investing" && (
          <span className="inline-flex shrink-0 items-center rounded border border-amber-500/45 bg-amber-500/12 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-amber-300">
            Spot
          </span>
        )}
        {!isFaMode && pdf.taMode === "trading" && (
          <span className="inline-flex shrink-0 items-center rounded border border-cyan-500/40 bg-cyan-500/10 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-cyan-300">
            Trading
          </span>
        )}
        <span
          title={pdf.name}
          className={`truncate font-mono text-xs font-medium text-zinc-100 transition-colors ${
            isFaMode
              ? "group-hover:text-cyan-300"
              : "group-hover:text-emerald-300"
          }`}
        >
          {pdf.name}
        </span>
      </div>

      {/* Right: Compact Aç + Yeni Sekme + İndir Actions */}
      <div
        className="flex shrink-0 items-center gap-1"
        onClick={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          onClick={() => setActivePdf(pdf)}
          className={`inline-flex h-7 items-center gap-1 rounded-md border px-2 text-xs font-medium transition-colors cursor-pointer ${
            isFaMode
              ? "border-cyan-500/40 bg-cyan-500/12 text-cyan-300 hover:bg-cyan-500/25"
              : "border-emerald-500/40 bg-emerald-500/12 text-emerald-300 hover:bg-emerald-500/25"
          }`}
          title={isEn ? "Open Report in App" : "Raporu Uygulama İçinde Aç"}
        >
          <span>{isEn ? "Open" : "Aç"}</span>
        </button>
        <a
          href={pdf.viewUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex h-7 items-center justify-center rounded-md border border-zinc-800 bg-[#141821] px-1.5 text-xs text-zinc-300 hover:border-zinc-700 hover:text-white transition-colors"
          title={isEn ? "Open in New Tab" : "Yeni Sekmede Aç"}
        >
          <ExternalLink className="size-3.5" />
        </a>
        <a
          href={pdf.downloadUrl}
          download={pdf.name}
          className="inline-flex h-7 items-center gap-1 rounded-md border border-zinc-800 bg-[#141821] px-1.5 text-xs text-zinc-300 hover:border-zinc-700 hover:text-white transition-colors"
          title={
            isEn
              ? `Download PDF (${formatFileSize(pdf.size)})`
              : `PDF İndir (${formatFileSize(pdf.size)})`
          }
        >
          <Download className="size-3.5" />
        </a>
      </div>
    </div>
  );

  return (
    <div className="space-y-6">
      {/* Success Notification Banner */}
      {exportSuccessMsg && (
        <div className="flex items-center justify-between gap-3 rounded-xl border border-emerald-500/50 bg-emerald-500/15 px-4 py-3 text-xs sm:text-sm font-medium text-emerald-200 shadow-[0_0_25px_rgba(16,185,129,0.2)]">
          <div className="flex items-center gap-2.5">
            <CheckCircle2 className="size-4 text-emerald-400 shrink-0" />
            <span>{exportSuccessMsg}</span>
          </div>
          <button
            type="button"
            onClick={() => setExportSuccessMsg(null)}
            className="text-emerald-300 hover:text-white cursor-pointer"
          >
            <X className="size-4" />
          </button>
        </div>
      )}

      {/* Active Background Generation Banner */}
      {activeGenJob && activeGenJob.status === "running" && (
        <div
          onClick={() => setIsGenModalOpen(true)}
          className={`flex flex-wrap items-center justify-between gap-3 rounded-xl border px-4 py-3 text-xs sm:text-sm font-medium transition-all cursor-pointer ${
            isFaMode
              ? "border-cyan-500/50 bg-cyan-500/12 text-cyan-200 hover:bg-cyan-500/18 shadow-[0_0_22px_rgba(6,182,212,0.16)]"
              : "border-emerald-500/50 bg-emerald-500/12 text-emerald-200 hover:bg-emerald-500/18 shadow-[0_0_22px_rgba(16,185,129,0.16)]"
          }`}
        >
          <div className="flex items-center gap-2.5">
            <Loader2
              className={`size-4 animate-spin shrink-0 ${
                isFaMode ? "text-cyan-400" : "text-emerald-400"
              }`}
            />
            <span>
              {activeGenJob.queueTickers &&
                activeGenJob.queueTickers.length > 1 && (
                  <span className="mr-1.5 inline-flex items-center rounded border border-white/20 bg-black/30 px-1.5 py-0.5 font-mono text-[11px] font-bold">
                    [{activeGenJob.currentIndex + 1}/
                    {activeGenJob.queueTickers.length}]
                  </span>
                )}
              {activeGenJob.scoreOnly ? (
                <>
                  🛡️ <strong>{activeGenJob.ticker}</strong> (
                  {activeGenJob.category}){" "}
                  {isEn
                    ? "Safety Score Calculating (No PDF) • Live 3D Web Research & DB Upsert"
                    : "Güven Skoru Hesaplanıyor (PDF'siz) • Canlı 3-Boyutlu Araştırma & DB Kaydı"}{" "}
                  ({formatElapsedSeconds(elapsedGenSec)})
                </>
              ) : (
                <>
                  🔄 <strong>{activeGenJob.ticker}</strong> (
                  {activeGenJob.category}) {activeGenJob.reportType}{" "}
                  {isEn ? "Report Generating" : "Raporu Üretiliyor"} •{" "}
                  {activeGenJob.trReady
                    ? isEn
                      ? "✅ TR Ready"
                      : "✅ TR Hazır"
                    : isEn
                    ? "⏳ TR Pending"
                    : "⏳ TR Bekleniyor"}{" "}
                  /{" "}
                  {activeGenJob.enReady
                    ? isEn
                      ? "✅ EN Ready"
                      : "✅ EN Hazır"
                    : isEn
                    ? "⏳ EN Pending"
                    : "⏳ EN Bekleniyor"}{" "}
                  ({formatElapsedSeconds(elapsedGenSec)})
                </>
              )}
              {activeGenJob.queueTickers &&
                activeGenJob.currentIndex + 1 <
                  activeGenJob.queueTickers.length && (
                  <span className="ml-2 font-mono text-[11px] opacity-80">
                    • {isEn ? "Next:" : "Sırada:"}{" "}
                    {activeGenJob.queueTickers
                      .slice(activeGenJob.currentIndex + 1)
                      .join(", ")}
                  </span>
                )}
            </span>
          </div>
          <span className="inline-flex items-center gap-1 rounded-md border border-white/15 bg-black/30 px-2.5 py-1 font-mono text-[11px] font-semibold">
            {isEn ? "Open Live Tracker →" : "Canlı Takip Panelini Aç →"}
          </span>
        </div>
      )}

      {/* Top Category Folder Cards */}
      <div
        className={`grid grid-cols-1 gap-3.5 ${
          categories.length === 4
            ? "sm:grid-cols-2 lg:grid-cols-4"
            : "sm:grid-cols-3"
        }`}
      >
        {categories.map((cat) => {
          const cfg = CATEGORY_CONFIG[cat] || CATEGORY_CONFIG.Crypto;
          const isSelected = selectedCategory === cat;
          return (
            <button
              key={cat}
              type="button"
              onClick={() => setSelectedCategory(cat)}
              className={`group flex flex-col justify-between rounded-xl border p-4 text-left transition-all cursor-pointer ${
                isSelected
                  ? isFaMode
                    ? "border-cyan-500/60 bg-cyan-500/10 shadow-[0_0_25px_rgba(6,182,212,0.12)]"
                    : "border-emerald-500/60 bg-emerald-500/10 shadow-[0_0_25px_rgba(16,185,129,0.12)]"
                  : "border-zinc-800/90 bg-[#0d1017]/90 hover:border-zinc-700 hover:bg-[#11151f]"
              }`}
            >
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2.5">
                  <div className="flex size-9 items-center justify-center rounded-lg border border-zinc-800 bg-[#141821]">
                    {renderCategoryIcon(cat, isSelected)}
                  </div>
                  <div>
                    <div className="font-mono text-sm font-bold text-zinc-100">
                      {cfg.label}
                    </div>
                    <div className="text-[11px] text-zinc-400">
                      {isEn ? cfg.subtitleEn : cfg.subtitle}
                    </div>
                  </div>
                </div>
                <Badge
                  variant="outline"
                  className={`font-mono text-xs ${cfg.badgeClass}`}
                >
                  {categoryCounts[cat] || 0} PDF
                </Badge>
              </div>
            </button>
          );
        })}
      </div>

      {/* Active Category Info + Search + Refresh Bar */}
      <div className="flex flex-col gap-3 rounded-xl border border-zinc-800/90 bg-[#0d1017]/90 p-3.5 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap items-center gap-2.5">
          <FolderOpen
            className={`size-4 ${
              isFaMode ? "text-cyan-400" : "text-emerald-400"
            }`}
          />
          <span className="font-mono text-xs sm:text-sm font-semibold text-zinc-100">
            {CATEGORY_CONFIG[selectedCategory]?.label || selectedCategory}
          </span>
          <Badge
            variant="outline"
            className="border-zinc-700 bg-zinc-800/80 font-mono text-[11px] text-zinc-300"
          >
            {pairedRows.length}{" "}
            {isEn ? "Analysis Rows" : "Analiz Satırı"} ({isEn ? enCount : trCount} PDF)
          </Badge>
          {isFaMode && (
            <Badge
              variant="outline"
              className="border-emerald-500/40 bg-emerald-500/10 font-mono text-[11px] text-emerald-300"
            >
              {rankedUniqueAssets.length} Unique Asset
            </Badge>
          )}
          <span className="text-[11px] text-zinc-500">
            {isFaMode
              ? isEn
                ? "• Left: English Reports (EN) | Right: Unique Asset Safety Score Ranking"
                : "• Sol: Türkçe Raporlar (TR) | Sağ: Tekil Varlık Güven Skoru Sıralaması"
              : isEn
              ? "• Left: Spot Reports (Investing) | Right: Trading Reports (EN)"
              : "• Sol: Spot Raporlar (Yatırım) | Sağ: Trading Raporlar (TR)"}
          </span>
        </div>

        {/* Search, Generate & Refresh Controls */}
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative flex-1 sm:w-64">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-3.5 -translate-y-1/2 text-zinc-500" />
            <Input
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={
                isEn
                  ? "Search ticker or PDF (MSFT, BTC, THYAO...)"
                  : "Ticker veya PDF ara (MSFT, BTC, THYAO...)"
              }
              className="h-8 border-zinc-800 bg-[#090b10] pl-8 text-xs text-zinc-100 placeholder:text-zinc-500"
            />
          </div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => handleOpenGenerateModal(false)}
            className={`h-8 gap-1.5 font-semibold text-xs cursor-pointer ${
              isFaMode
                ? "border-cyan-500/60 bg-cyan-500/15 text-cyan-200 hover:bg-cyan-500/25 hover:border-cyan-400 shadow-[0_0_18px_rgba(6,182,212,0.18)]"
                : "border-emerald-500/60 bg-emerald-500/15 text-emerald-200 hover:bg-emerald-500/25 hover:border-emerald-400 shadow-[0_0_18px_rgba(16,185,129,0.18)]"
            }`}
          >
            {activeGenJob &&
            activeGenJob.status === "running" &&
            !activeGenJob.scoreOnly ? (
              <Loader2 className="size-3.5 animate-spin" />
            ) : (
              <Sparkles className="size-3.5" />
            )}
            <span>
              {activeGenJob &&
              activeGenJob.status === "running" &&
              !activeGenJob.scoreOnly
                ? activeGenJob.queueTickers?.length > 1
                  ? isEn
                    ? `🔄 [${activeGenJob.currentIndex + 1}/${activeGenJob.queueTickers.length}] ${activeGenJob.ticker}...`
                    : `🔄 [${activeGenJob.currentIndex + 1}/${activeGenJob.queueTickers.length}] ${activeGenJob.ticker}...`
                  : isEn
                  ? `🔄 ${activeGenJob.ticker} Generating...`
                  : `🔄 ${activeGenJob.ticker} Üretiliyor...`
                : isFaMode
                ? isEn
                  ? "⚡ Generate FA Report"
                  : "⚡ FA Analiz Üret"
                : isEn
                ? "⚡ Generate TA Report"
                : "⚡ TA Analiz Üret"}
            </span>
          </Button>
          {isFaMode && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => handleOpenGenerateModal(true)}
              className="h-8 gap-1.5 font-semibold text-xs cursor-pointer border-emerald-500/60 bg-emerald-500/15 text-emerald-200 hover:bg-emerald-500/25 hover:border-emerald-400 shadow-[0_0_18px_rgba(16,185,129,0.18)]"
            >
              {activeGenJob &&
              activeGenJob.status === "running" &&
              activeGenJob.scoreOnly ? (
                <Loader2 className="size-3.5 animate-spin" />
              ) : (
                <ShieldCheck className="size-3.5" />
              )}
              <span>
                {activeGenJob &&
                activeGenJob.status === "running" &&
                activeGenJob.scoreOnly
                  ? activeGenJob.queueTickers?.length > 1
                    ? `🔄 [${activeGenJob.currentIndex + 1}/${activeGenJob.queueTickers.length}] ${activeGenJob.ticker}...`
                    : isEn
                    ? `🔄 ${activeGenJob.ticker} Scoring...`
                    : `🔄 ${activeGenJob.ticker} Hesaplanıyor...`
                  : isEn
                  ? "🛡️ Calculate Safety Score"
                  : "🛡️ Güven Skoru Hesapla"}
              </span>
            </Button>
          )}
          <Button
            variant="outline"
            size="sm"
            onClick={fetchPdfs}
            disabled={isLoading}
            className="h-8 gap-1.5 border-zinc-800 bg-[#12161f] text-xs text-zinc-300 hover:border-emerald-500/40 hover:text-emerald-300 cursor-pointer"
          >
            <RefreshCw
              className={`size-3.5 ${isLoading ? "animate-spin" : ""}`}
            />
            {isEn ? "Refresh" : "Yenile"}
          </Button>
        </div>
      </div>

      {/* Main Content Area: 2 Columns for FA Mode (Active Lang PDFs | Safety Score Ranking), 2 Columns for TA Mode (Spot Left | Trading Right) */}
      {isLoading ? (
        <div className="flex h-64 items-center justify-center rounded-xl border border-zinc-800/80 bg-[#0d1017]/60">
          <div className="flex items-center gap-2.5 text-sm text-zinc-400">
            <RefreshCw className="size-4 animate-spin text-emerald-400" />
            <span>
              {isEn
                ? `Loading PDF reports from Analysis/${reportType}/${selectedCategory}...`
                : `Analysis/${reportType}/${selectedCategory} klasöründeki PDF raporları yükleniyor...`}
            </span>
          </div>
        </div>
      ) : isFaMode ? (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-12 items-start">
          {/* Left Column: Active Language PDF Column (ENG when isEn=true, TR when isEn=false) */}
          <div className="lg:col-span-7 space-y-3">
            {isEn ? (
              <div className="flex items-center justify-between rounded-lg border border-blue-500/35 bg-[#11151f]/95 px-3.5 py-2.5 shadow-sm">
                <div className="flex items-center gap-2">
                  <Globe className="size-3.5 text-blue-400" />
                  <span className="font-mono text-xs sm:text-sm font-bold text-zinc-100">
                    🇬🇧 English Reports (EN)
                  </span>
                  <span className="hidden sm:inline font-mono text-[11px] text-zinc-400">
                    — {selectedCategory}/English
                  </span>
                </div>
                <Badge
                  variant="outline"
                  className="border-blue-500/40 bg-blue-500/10 font-mono text-xs text-blue-300"
                >
                  {enCount} PDF
                </Badge>
              </div>
            ) : (
              <div className="flex items-center justify-between rounded-lg border border-rose-500/35 bg-[#11151f]/95 px-3.5 py-2.5 shadow-sm">
                <div className="flex items-center gap-2">
                  <Globe className="size-3.5 text-rose-400" />
                  <span className="font-mono text-xs sm:text-sm font-bold text-zinc-100">
                    🇹🇷 Türkçe Raporlar (Turkish)
                  </span>
                  <span className="hidden sm:inline font-mono text-[11px] text-zinc-400">
                    — {selectedCategory}/Turkish
                  </span>
                </div>
                <Badge
                  variant="outline"
                  className="border-rose-500/40 bg-rose-500/10 font-mono text-xs text-rose-300"
                >
                  {trCount} PDF
                </Badge>
              </div>
            )}

            {pairedRows.length === 0 ? (
              <div className="flex h-64 flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-zinc-800/80 bg-[#0d1017]/60 px-6 text-center">
                <FileText className="size-8 text-zinc-600" />
                <p className="text-sm font-medium text-zinc-300">
                  {isEn
                    ? `No Fundamental Analysis (FA) PDF reports in ${selectedCategory} folder yet.`
                    : `${selectedCategory} klasöründe henüz Temel Analiz (FA) PDF raporu bulunmuyor.`}
                </p>
                <p className="text-xs text-zinc-500 max-w-lg">
                  {isEn
                    ? `When Fundamental Analyst (FA Bot) generates a new bilingual (TR + EN) fundamental analysis PDF report in ${selectedCategory}, it will be listed here and ranked by Safety Score on the right.`
                    : `Fundamental Analyst (FA Bot) ${selectedCategory} kategorisinde yeni temel analiz PDF raporu (TR + EN) ürettiğinde burada listelenecek ve sağdaki sütunda Güven Skoruna göre sıralanacaktır.`}
                </p>
              </div>
            ) : (
              <div className="space-y-2">
                {pairedRows.map((row) => {
                  const activePdfItem = isEn ? row.en : row.tr;
                  return (
                    <div key={row.pairKey}>
                      {activePdfItem ? (
                        renderPdfCard(activePdfItem)
                      ) : (
                        <div className="flex h-full items-center justify-between rounded-lg border border-dashed border-zinc-800/70 bg-[#090b10]/40 px-3 py-2.5">
                          <div className="flex items-center gap-2">
                            <span className="inline-flex items-center rounded border border-zinc-700/70 bg-zinc-800/40 px-2 py-0.5 font-mono text-[11px] font-bold text-zinc-400">
                              {row.ticker}
                            </span>
                            <span className="font-mono text-xs text-zinc-500">
                              {isEn
                                ? "English (EN) version not available"
                                : "Türkçe (TR) versiyonu bulunmuyor"}
                            </span>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Right Column: Unique Asset Safety Score Ranking (0-100) */}
          <div className="lg:col-span-5 space-y-3">
            {(() => {
              const methodologyDict = isEn
                ? SAFETY_SCORE_METHODOLOGY_EN
                : SAFETY_SCORE_METHODOLOGY;
              const methodology =
                methodologyDict[selectedCategory] || methodologyDict.Crypto;
              return (
                <div className="relative flex items-center justify-between rounded-lg border border-emerald-500/40 bg-[#11151f]/95 px-3.5 py-2.5 shadow-sm">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <ShieldCheck className="size-4 text-emerald-400 shrink-0" />
                    <span className="font-mono text-xs sm:text-sm font-bold text-zinc-100 truncate">
                      {isEn
                        ? "🛡️ Safety Score Ranking"
                        : "🛡️ Güven Skoru Sıralaması"}
                    </span>
                    <div className="group/info inline-flex items-center shrink-0">
                      <span
                        tabIndex={0}
                        aria-label={
                          isEn
                            ? `${selectedCategory} Safety Score Methodology`
                            : `${selectedCategory} Güven Skoru Metodolojisi`
                        }
                        className="inline-flex items-center gap-1 rounded-full border border-emerald-500/40 bg-emerald-500/10 px-1.5 py-0.5 text-[10px] font-mono font-semibold text-emerald-300 transition-all hover:border-emerald-400 hover:bg-emerald-500/20 hover:text-emerald-200 cursor-help focus:outline-none"
                      >
                        <Info className="size-3" />
                      </span>

                      {/* Sector-Specific Hover Methodology Popover (4 Distinct Categories) */}
                      <div className="pointer-events-none invisible opacity-0 translate-y-1 transition-all duration-200 group-hover/info:pointer-events-auto group-hover/info:visible group-hover/info:opacity-100 group-hover/info:translate-y-0 group-focus-within/info:pointer-events-auto group-focus-within/info:visible group-focus-within/info:opacity-100 group-focus-within/info:translate-y-0 absolute left-0 right-0 sm:right-auto top-full z-50 mt-2 w-[340px] sm:w-[400px] rounded-xl border border-zinc-700/90 bg-[#0b0f19]/98 p-4 shadow-2xl backdrop-blur-md before:absolute before:-top-3 before:inset-x-0 before:h-3">
                        <div className="space-y-3">
                          <div className="flex items-start justify-between gap-2 border-b border-zinc-800/90 pb-2.5">
                            <h4
                              className={`font-mono text-xs sm:text-[13px] font-bold leading-snug ${methodology.accentColor}`}
                            >
                              {methodology.title}
                            </h4>
                            <span
                              className={`shrink-0 rounded border px-1.5 py-0.5 font-mono text-[10px] font-bold ${methodology.badgeBg}`}
                            >
                              {isEn ? "0–100 League" : "0–100 Lig"}
                            </span>
                          </div>

                          <p className="text-[11px] leading-relaxed text-zinc-300">
                            {methodology.description}
                          </p>

                          <div className="space-y-1.5">
                            <div className="font-mono text-[10px] font-bold uppercase tracking-wider text-zinc-400">
                              {isEn
                                ? "5 Weighted Evaluation Criteria"
                                : "5 Ağırlıklı Değerlendirme Kriteri"}
                            </div>
                            <div className="space-y-1.5 rounded-lg border border-zinc-800/80 bg-[#070a12]/90 p-2.5">
                              {methodology.criteria.map((c) => (
                                <div
                                  key={c.label}
                                  className="text-[11px] leading-snug text-zinc-300"
                                >
                                  <span
                                    className={`font-mono font-bold ${methodology.accentColor}`}
                                  >
                                    {c.weight}
                                  </span>{" "}
                                  <span className="font-semibold text-zinc-100">
                                    {c.label}:
                                  </span>{" "}
                                  <span className="text-zinc-400">
                                    {c.detail}
                                  </span>
                                </div>
                              ))}
                            </div>
                          </div>

                          <div className="space-y-1.5">
                            <div className="font-mono text-[10px] font-bold uppercase tracking-wider text-zinc-400">
                              {isEn
                                ? `Score Bands (${selectedCategory})`
                                : `Skor Bantları (${selectedCategory})`}
                            </div>
                            <div className="grid grid-cols-1 gap-1">
                              {methodology.bands.map((b) => (
                                <div
                                  key={b.range}
                                  className="flex items-center gap-2 rounded border border-zinc-800/70 bg-[#090d16]/80 px-2 py-1 text-[11px]"
                                >
                                  <span
                                    className={`shrink-0 rounded border px-1.5 py-0.5 font-mono text-[10px] font-bold ${b.color}`}
                                  >
                                    {b.range} ({b.grade})
                                  </span>
                                  <span className="truncate text-zinc-300">
                                    {b.examples}
                                  </span>
                                </div>
                              ))}
                            </div>
                          </div>

                          <div className="rounded-lg border border-amber-500/25 bg-amber-500/5 px-2.5 py-2 text-[10.5px] leading-relaxed text-amber-200/90">
                            <span className="font-semibold text-amber-300">
                              {isEn ? "Note:" : "Not:"}
                            </span>{" "}
                            {isEn
                              ? "Safety scores are calibrated within each asset class's own league (0–100); crypto and equity scores should not be compared 1-to-1 as absolute risk. When a new report is generated in a subsequent quarter/date, the score delta (▲ +X / ▼ -X) vs. the previous report is displayed automatically."
                              : "Güven skorları her varlık sınıfının kendi ligi içinde (0–100) kalibre edilmiştir; kripto ve hisse skorları doğrudan 1'e 1 mutlak risk olarak karşılaştırılmamalıdır. Aynı varlık için yeni çeyrekte/tarihte rapor üretildiğinde önceki rapora göre puan değişimi (▲ +X / ▼ -X) otomatik gösterilir."}
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    {averageSafetyScore !== null && (
                      <Badge
                        variant="outline"
                        className="border-cyan-500/40 bg-cyan-500/10 font-mono text-[11px] text-cyan-300"
                        title={
                          isEn
                            ? "Average safety score of unique assets in selected category"
                            : "Seçili kategorideki tekil varlıkların ortalama güven skoru"
                        }
                      >
                        {isEn ? "Avg:" : "Ort:"} {averageSafetyScore}
                      </Badge>
                    )}
                    <Badge
                      variant="outline"
                      className="border-emerald-500/40 bg-emerald-500/10 font-mono text-xs text-emerald-300"
                    >
                      {rankedUniqueAssets.length} Asset
                    </Badge>
                  </div>
                </div>
              );
            })()}

            {rankedUniqueAssets.length === 0 ? (
              <div className="flex h-64 flex-col items-center justify-center gap-2.5 rounded-xl border border-dashed border-zinc-800/80 bg-[#0d1017]/60 px-5 text-center">
                <ShieldCheck className="size-8 text-emerald-500/40" />
                <p className="text-xs sm:text-sm font-semibold text-zinc-300">
                  {isEn
                    ? `${selectedCategory} Safety Score Ranking Ready`
                    : `${selectedCategory} Güven Skoru Sıralaması Hazır`}
                </p>
                <p className="text-xs text-zinc-500 leading-relaxed">
                  {isEn ? (
                    <>
                      No FA reports in this category yet. Once added, each unique
                      asset will be automatically ranked from highest to lowest
                      based on its latest{" "}
                      <span className="text-emerald-400 font-medium">
                        Fundamental Investment Safety Score (0–100)
                      </span>
                      .
                    </>
                  ) : (
                    <>
                      Henüz bu kategoride FA raporu bulunmuyor. Rapor eklendiğinde
                      her unique varlık en güncel FA analizindeki{" "}
                      <span className="text-emerald-400 font-medium">
                        Temel Yatırım Güven Skoruna (0–100)
                      </span>{" "}
                      göre burada büyükten küçüğe otomatik sıralanacaktır.
                    </>
                  )}
                </p>
              </div>
            ) : (
              <div className="space-y-2">
                {rankedUniqueAssets.map((item, idx) => {
                  const rank = idx + 1;
                  const style = getScoreStyle(item.score);
                  const pct = Math.max(
                    0,
                    Math.min(100, item.score !== null ? item.score : 0)
                  );
                  return (
                    <div
                      key={item.ticker}
                      onClick={() =>
                        item.preferredPdf && setActivePdf(item.preferredPdf)
                      }
                      className={`group flex items-center justify-between gap-2.5 rounded-lg border border-zinc-800/90 bg-[#090b10] px-3 py-2.5 transition-all ${
                        item.preferredPdf
                          ? "cursor-pointer hover:border-emerald-500/50 hover:bg-[#0d1118] hover:shadow-[0_0_16px_rgba(16,185,129,0.1)]"
                          : "cursor-default hover:border-cyan-500/35 hover:bg-[#0c1017]"
                      }`}
                      title={
                        isEn
                          ? `${item.ticker} — Latest FA Score (${item.dateLabel}) • Safety Score: ${
                              item.score ?? "N/A"
                            } / 100${
                              !item.preferredPdf ? " (Score-Only DB Record)" : ""
                            }`
                          : `${item.ticker} — En güncel FA Skoru (${item.dateLabel}) • Güven Skoru: ${
                              item.score ?? "N/A"
                            } / 100${
                              !item.preferredPdf ? " (Sadece Skor DB Kaydı)" : ""
                            }`
                      }
                    >
                      {/* Left: Rank + Ticker + Latest Report Date */}
                      <div className="flex min-w-0 items-center gap-2">
                        <span
                          className={`inline-flex w-7 shrink-0 items-center justify-center rounded border py-0.5 font-mono text-[11px] font-bold ${
                            rank <= 3
                              ? "border-amber-500/45 bg-amber-500/15 text-amber-300"
                              : "border-zinc-800 bg-zinc-900/90 text-zinc-400"
                          }`}
                        >
                          #{rank}
                        </span>
                        <span className="inline-flex shrink-0 items-center rounded border border-cyan-500/40 bg-cyan-500/10 px-2 py-0.5 font-mono text-xs font-bold text-cyan-300 group-hover:border-emerald-500/50 group-hover:text-emerald-300">
                          {item.ticker}
                        </span>
                        <span className="truncate font-mono text-[11px] text-zinc-400">
                          {item.dateLabel}
                          {item.reportCount > 1 ? ` (Total ${item.reportCount})` : ""}
                        </span>
                        {!item.preferredPdf && (
                          <span className="inline-flex shrink-0 items-center rounded border border-emerald-500/35 bg-emerald-500/10 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-emerald-300">
                            {isEn ? "Score Only" : "Sadece Skor"}
                          </span>
                        )}
                      </div>

                      {/* Right: Optional Historical Score Delta + Progress Bar + Score Badge */}
                      <div className="flex shrink-0 items-center gap-2">
                        {item.previousScore !== null &&
                          item.scoreDelta !== null && (
                            <span
                              title={
                                isEn
                                  ? `Previous Analysis (${item.previousDateLabel}): ${item.previousScore} / 100 → Latest (${item.dateLabel}): ${item.score} / 100`
                                  : `Önceki Analiz (${item.previousDateLabel}): ${item.previousScore} / 100 → Güncel (${item.dateLabel}): ${item.score} / 100`
                              }
                              className={`inline-flex items-center justify-center rounded border px-1.5 py-0.5 font-mono text-[10px] font-bold ${
                                item.scoreDelta > 0
                                  ? "border-emerald-500/40 bg-emerald-500/15 text-emerald-300"
                                  : item.scoreDelta < 0
                                  ? "border-rose-500/40 bg-rose-500/15 text-rose-300"
                                  : "border-zinc-700 bg-zinc-800/80 text-zinc-400"
                              }`}
                            >
                              {item.scoreDelta > 0
                                ? `▲ +${item.scoreDelta}`
                                : item.scoreDelta < 0
                                ? `▼ ${item.scoreDelta}`
                                : "━ 0"}
                            </span>
                          )}
                        <div className="hidden sm:block h-1.5 w-16 overflow-hidden rounded-full bg-zinc-800/90">
                          <div
                            className={`h-full rounded-full ${style.bar}`}
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                        <span
                          className={`inline-flex min-w-[64px] items-center justify-center rounded-md border px-2 py-0.5 font-mono text-xs font-bold ${style.badge}`}
                        >
                          {item.score !== null ? `${item.score} / 100` : "N/A"}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2 items-start">
          {/* Left Column: Spot Reports (Investing) */}
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2 rounded-lg border border-amber-500/35 bg-[#11151f]/95 px-3.5 py-2.5 shadow-sm">
              <div className="flex min-w-0 items-center gap-2">
                <Gem className="size-3.5 text-amber-400 shrink-0" />
                <span className="font-mono text-xs sm:text-sm font-bold text-zinc-100 truncate">
                  {isEn
                    ? "Spot Reports (Investing)"
                    : "Spot Raporlar (Yatırım)"}
                </span>
                <span className="inline-flex shrink-0 items-center rounded border border-amber-500/35 bg-amber-500/10 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-amber-300">
                  {isEn ? "EN" : "TR"}
                </span>
              </div>
              <Badge
                variant="outline"
                className="border-amber-500/40 bg-amber-500/10 font-mono text-xs text-amber-300 shrink-0"
              >
                {spotCount} PDF
              </Badge>
            </div>

            {spotRows.length === 0 ? (
              <div className="flex h-56 flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-zinc-800/80 bg-[#0d1017]/60 px-6 text-center">
                <Gem className="size-7 text-amber-500/40" />
                <p className="text-sm font-medium text-zinc-300">
                  {isEn
                    ? "No Spot (Investing) TA reports found in this category yet."
                    : "Bu kategoride henüz Spot (Yatırım) TA raporu bulunmuyor."}
                </p>
              </div>
            ) : (
              <div className="space-y-2">
                {spotRows.map((row) => {
                  const activePdfItem = isEn ? row.en : row.tr;
                  return (
                    <div key={row.pairKey}>
                      {activePdfItem ? (
                        renderPdfCard(activePdfItem)
                      ) : (
                        <div className="flex h-full items-center justify-between rounded-lg border border-dashed border-zinc-800/70 bg-[#090b10]/40 px-3.5 py-2.5">
                          <div className="flex items-center gap-2">
                            <span className="inline-flex items-center rounded border border-zinc-700/70 bg-zinc-800/40 px-2 py-0.5 font-mono text-[11px] font-bold text-zinc-400">
                              {row.ticker}
                            </span>
                            <span className="font-mono text-xs text-zinc-500">
                              {isEn
                                ? "English (EN) version not available"
                                : "Türkçe (TR) versiyonu bulunmuyor"}
                            </span>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Right Column: Trading Reports (including legacy TA reports) */}
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2 rounded-lg border border-cyan-500/35 bg-[#11151f]/95 px-3.5 py-2.5 shadow-sm">
              <div className="flex min-w-0 items-center gap-2">
                <TrendingUp className="size-3.5 text-cyan-400 shrink-0" />
                <span className="font-mono text-xs sm:text-sm font-bold text-zinc-100 truncate">
                  {isEn ? "Trading Reports" : "Trading Raporlar"}
                </span>
                <span className="inline-flex shrink-0 items-center rounded border border-cyan-500/35 bg-cyan-500/10 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-cyan-300">
                  {isEn ? "EN" : "TR"}
                </span>
              </div>
              <Badge
                variant="outline"
                className="border-cyan-500/40 bg-cyan-500/10 font-mono text-xs text-cyan-300 shrink-0"
              >
                {tradingCount} PDF
              </Badge>
            </div>

            {tradingRows.length === 0 ? (
              <div className="flex h-56 flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-zinc-800/80 bg-[#0d1017]/60 px-6 text-center">
                <TrendingUp className="size-7 text-cyan-500/40" />
                <p className="text-sm font-medium text-zinc-300">
                  {isEn
                    ? "No Trading TA reports found in this category yet."
                    : "Bu kategoride henüz Trading TA raporu bulunmuyor."}
                </p>
              </div>
            ) : (
              <div className="space-y-2">
                {tradingRows.map((row) => {
                  const activePdfItem = isEn ? row.en : row.tr;
                  return (
                    <div key={row.pairKey}>
                      {activePdfItem ? (
                        renderPdfCard(activePdfItem)
                      ) : (
                        <div className="flex h-full items-center justify-between rounded-lg border border-dashed border-zinc-800/70 bg-[#090b10]/40 px-3.5 py-2.5">
                          <div className="flex items-center gap-2">
                            <span className="inline-flex items-center rounded border border-zinc-700/70 bg-zinc-800/40 px-2 py-0.5 font-mono text-[11px] font-bold text-zinc-400">
                              {row.ticker}
                            </span>
                            <span className="font-mono text-xs text-zinc-500">
                              {isEn
                                ? "English (EN) version not available"
                                : "Türkçe (TR) versiyonu bulunmuyor"}
                            </span>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Built-in Fullscreen/Modal PDF Viewer */}
      <Dialog
        open={!!activePdf}
        onOpenChange={(open) => !open && setActivePdf(null)}
      >
        <DialogContent className="sm:max-w-[92vw] max-w-6xl h-[92vh] flex flex-col bg-[#0e1117] border border-zinc-800 text-zinc-100 p-4">
          {activePdf && (
            <>
              <DialogHeader className="shrink-0 pb-2 border-b border-zinc-800">
                <div className="flex flex-wrap items-center justify-between gap-2 pr-6">
                  <div className="flex items-center gap-2.5">
                    <span className="inline-flex items-center rounded-md border border-emerald-500/40 bg-emerald-500/10 px-2.5 py-0.5 font-mono text-xs font-bold text-emerald-300">
                      {activePdf.ticker}
                    </span>
                    <Badge
                      variant="outline"
                      className="border-zinc-700 bg-zinc-800/80 font-mono text-xs text-zinc-300"
                    >
                      {activePdf.category} / {activePdf.language}
                    </Badge>
                    {typeof activePdf.safetyScore === "number" && (
                      <Badge
                        variant="outline"
                        className="border-emerald-500/40 bg-emerald-500/15 font-mono text-xs font-bold text-emerald-300"
                      >
                        {isEn
                          ? `🛡️ Safety Score: ${activePdf.safetyScore} / 100`
                          : `🛡️ Güven Skoru: ${activePdf.safetyScore} / 100`}
                      </Badge>
                    )}
                    <DialogTitle className="text-sm sm:text-base font-bold text-white">
                      {activePdf.name}
                    </DialogTitle>
                  </div>

                  <Button
                    type="button"
                    size="sm"
                    onClick={() => {
                      const pdf = activePdf;
                      setActivePdf(null);
                      handleOpenJournalExport(pdf);
                    }}
                    className={`h-8 gap-1.5 font-semibold text-xs cursor-pointer ${
                      isFaMode
                        ? "bg-cyan-500 hover:bg-cyan-400 text-zinc-950 shadow-[0_0_15px_rgba(6,182,212,0.25)]"
                        : "bg-emerald-500 hover:bg-emerald-400 text-zinc-950 shadow-[0_0_15px_rgba(16,185,129,0.25)]"
                    }`}
                  >
                    <Sparkles className="size-3.5" />
                    {isFaMode
                      ? isEn
                        ? "+ Export to Fundamental & On-Chain"
                        : "+ Fundamental & On-Chain'e Aktar"
                      : isEn
                      ? "+ Export to Trading Journal"
                      : "+ Trading Journal'a Aktar"}
                  </Button>
                </div>
              </DialogHeader>

              <div className="flex-1 min-h-0 w-full overflow-hidden rounded-lg border border-zinc-800 bg-[#07090d]">
                <iframe
                  src={activePdf.viewUrl}
                  title={activePdf.name}
                  className="h-full w-full border-0"
                />
              </div>

              <DialogFooter className="shrink-0 pt-2 bg-[#0e1117] border-t border-zinc-800/80 sm:justify-between items-center gap-3">
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={!prevPdf}
                  onClick={() => prevPdf && setActivePdf(prevPdf)}
                  className="h-8 rounded-lg border-zinc-700 bg-[#161b26] px-3 text-xs font-medium text-zinc-100 hover:border-emerald-500/50 hover:bg-emerald-500/15 hover:text-emerald-300 disabled:opacity-40 cursor-pointer"
                >
                  <ChevronLeft className="size-4 mr-1" />
                  <span>{isEn ? "Previous Report" : "Önceki Rapor"}</span>
                  {prevPdf && (
                    <span className="ml-1.5 rounded bg-black/40 px-1.5 py-0.5 font-mono text-[11px] font-bold text-emerald-300">
                      {prevPdf.ticker}
                    </span>
                  )}
                </Button>

                <div className="flex flex-wrap items-center justify-center gap-2">
                  {currentPdfIdx !== -1 && (
                    <span className="rounded-full border border-zinc-700/80 bg-[#090b0f] px-3 py-0.5 font-mono text-xs font-semibold text-zinc-200">
                      {isEn ? "Report" : "Rapor"} {currentPdfIdx + 1} /{" "}
                      {orderedModalPdfs.length}
                    </span>
                  )}
                  <a
                    href={activePdf.viewUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-500/15 border border-emerald-500/40 px-3 py-1.5 text-xs font-medium text-emerald-300 hover:bg-emerald-500/25 transition-colors"
                  >
                    <ExternalLink className="size-3.5" />
                    {isEn ? "Open in New Tab" : "Yeni Sekmede Aç"}
                  </a>
                  <a
                    href={activePdf.downloadUrl}
                    download={activePdf.name}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-700 bg-zinc-800/80 px-3 py-1.5 text-xs font-medium text-zinc-200 hover:bg-zinc-700 transition-colors"
                  >
                    <Download className="size-3.5" />
                    {isEn
                      ? `Download PDF (${formatFileSize(activePdf.size)})`
                      : `PDF İndir (${formatFileSize(activePdf.size)})`}
                  </a>
                </div>

                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={!nextPdf}
                  onClick={() => nextPdf && setActivePdf(nextPdf)}
                  className="h-8 rounded-lg border-zinc-700 bg-[#161b26] px-3 text-xs font-medium text-zinc-100 hover:border-emerald-500/50 hover:bg-emerald-500/15 hover:text-emerald-300 disabled:opacity-40 cursor-pointer"
                >
                  {nextPdf && (
                    <span className="mr-1.5 rounded bg-black/40 px-1.5 py-0.5 font-mono text-[11px] font-bold text-emerald-300">
                      {nextPdf.ticker}
                    </span>
                  )}
                  <span>{isEn ? "Next Report" : "Sonraki Rapor"}</span>
                  <ChevronRight className="size-4 ml-1" />
                </Button>
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>

      {/* Smart Export Modal (TA -> Trading Journal | FA -> Fundamental & On-Chain) */}
      <Dialog
        open={!!exportSourcePdf}
        onOpenChange={(open) =>
          !open && !isSavingJournal && setExportSourcePdf(null)
        }
      >
        <DialogContent className="sm:max-w-[800px] max-h-[92vh] overflow-y-auto bg-[#0e1117] border border-zinc-800 text-zinc-100">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-lg font-bold text-white">
              <Sparkles
                className={`size-5 ${
                  isFaMode ? "text-cyan-400" : "text-emerald-400"
                }`}
              />
              <span>
                {isFaMode
                  ? isEn
                    ? "Export FA Report to Fundamental & On-Chain"
                    : "FA Raporunu Fundamental & On-Chain'e Aktar"
                  : isEn
                  ? "Export TA Report to Trading Journal"
                  : "TA Raporunu Trading Journal'a Aktar"}
              </span>
            </DialogTitle>
            <DialogDescription className="text-xs text-zinc-400">
              {isFaMode
                ? isEn
                  ? "Company/project valuation, tokenomics, growth catalysts, investment safety score, and visuals were automatically extracted from the PDF. You can review and edit before saving."
                  : "PDF içerisindeki şirket/proje değerlemesi, tokenomics, büyüme beklentileri, yatırım güvenliği skoru ve görseller otomatik ayıklandı. Kaydetmeden önce düzenleyebilirsiniz."
                : isEn
                ? "High-resolution TradingView charts and Setup Scenarios at the end of the document were automatically extracted from the PDF. You can review and edit before saving."
                : "PDF içerisindeki yüksek çözünürlüklü TradingView grafikleri ve döküman sonundaki Setup Senaryoları otomatik olarak ayıklandı. Kaydetmeden önce inceleyip düzenleyebilirsiniz."}
            </DialogDescription>
          </DialogHeader>

          {isExtracting ? (
            <div className="flex flex-col items-center justify-center gap-3 py-14">
              <Loader2
                className={`size-7 animate-spin ${
                  isFaMode ? "text-cyan-400" : "text-emerald-400"
                }`}
              />
              <p className="text-sm font-medium text-zinc-200">
                {isFaMode
                  ? isEn
                    ? "Extracting fundamental summary, investment safety score, and visuals from PDF..."
                    : "PDF içindeki temel analiz özeti, yatırım güvenliği skoru ve görseller çıkarılıyor..."
                  : isEn
                  ? "Extracting chart images and setup scenarios from PDF..."
                  : "PDF içindeki grafik görselleri ve setup senaryoları çıkarılıyor..."}
              </p>
            </div>
          ) : (
            <form onSubmit={handleConfirmJournalExport} className="space-y-4 pt-2">
              <div
                className={`grid grid-cols-1 gap-3 ${
                  isFaMode ? "sm:grid-cols-2" : "sm:grid-cols-4"
                }`}
              >
                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-zinc-300">
                    {isFaMode
                      ? isEn
                        ? "Asset / Symbol"
                        : "Varlık / Sembol (Asset)"
                      : "Ticker"}
                  </label>
                  <Input
                    value={exportTicker}
                    onChange={(e) => setExportTicker(e.target.value)}
                    className="bg-[#090b10] border-zinc-800 text-zinc-100 font-mono font-bold uppercase focus-visible:border-emerald-500"
                    required
                  />
                </div>

                {!isFaMode && (
                  <>
                    <div className="space-y-1.5">
                      <label className="text-xs font-medium text-zinc-300">
                        {isEn ? "Journal Category" : "Journal Kategorisi"}
                      </label>
                      <select
                        value={exportCategory}
                        onChange={(e) => setExportCategory(e.target.value)}
                        className="h-9 w-full rounded-md border border-zinc-800 bg-[#090b10] px-3 text-xs font-semibold text-zinc-100 outline-none focus:border-emerald-500"
                      >
                        {JOURNAL_CATEGORIES.map((cat) => (
                          <option
                            key={cat}
                            value={cat}
                            className="bg-[#0e1117]"
                          >
                            {cat}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="space-y-1.5">
                      <label className="text-xs font-medium text-zinc-300">
                        Status
                      </label>
                      <select
                        value={exportStatus}
                        onChange={(e) => setExportStatus(e.target.value)}
                        className="h-9 w-full rounded-md border border-zinc-800 bg-[#090b10] px-3 text-xs font-semibold text-zinc-100 outline-none focus:border-emerald-500"
                      >
                        {TRADE_STATUSES.map((st) => (
                          <option key={st} value={st} className="bg-[#0e1117]">
                            {st}
                          </option>
                        ))}
                      </select>
                    </div>
                  </>
                )}

                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-zinc-300">
                    {isEn ? "Date" : "Tarih"}
                  </label>
                  <Input
                    type="date"
                    value={exportDate}
                    onChange={(e) => setExportDate(e.target.value)}
                    className="bg-[#090b10] border-zinc-800 text-zinc-100 focus-visible:border-emerald-500"
                    required
                  />
                </div>
              </div>

              {/* Extracted Note Textarea */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-medium text-zinc-300">
                    {isFaMode
                      ? isEn
                        ? "Fundamental Analysis, Valuation & Investment Safety Note (Auto-Extracted from PDF)"
                        : "Temel Analiz, Değerleme & Yatırım Güvenliği Notu (PDF İçinden Otomatik Ayıklandı)"
                      : isEn
                      ? "Setup Scenarios & Analysis Note (Auto-Extracted from End of PDF)"
                      : "Setup Senaryoları & Analiz Notu (PDF Sonundan Otomatik Ayıklandı)"}
                  </label>
                  <span className="font-mono text-[11px] text-emerald-400">
                    {isEn ? "Editable" : "Düzenlenebilir"}
                  </span>
                </div>
                <Textarea
                  rows={isFaMode ? 12 : 10}
                  value={exportNote}
                  onChange={(e) => setExportNote(e.target.value)}
                  placeholder={
                    isFaMode
                      ? isEn
                        ? "Company/project valuation, tokenomics, growth catalysts, partnerships, and investment safety analysis..."
                        : "Şirket/proje değerlemesi, tokenomics, büyüme katalizörleri, partnerlikler ve yatırım güvenliği analizi..."
                      : isEn
                      ? "Setup scenarios and triggers..."
                      : "Kurulum senaryoları ve tetikleyiciler..."
                  }
                  className="bg-[#090b10] border-zinc-800 text-xs sm:text-sm leading-relaxed text-zinc-100 focus-visible:border-emerald-500"
                  required
                />
              </div>

              {/* Extracted Images from inside the PDF */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-medium text-zinc-300 flex items-center gap-1.5">
                    <ImageIcon className="size-3.5 text-emerald-400" />
                    <span>
                      {isFaMode
                        ? isEn
                          ? `Visuals / Tables Extracted from PDF (${exportImages.length})`
                          : `PDF İçinden Çıkarılan Görseller / Tablolar (${exportImages.length})`
                        : isEn
                        ? `Chart Images Extracted from PDF (${exportImages.length})`
                        : `PDF İçinden Çıkarılan Grafik Görselleri (${exportImages.length})`}
                    </span>
                  </label>

                  <input
                    ref={extraFileInputRef}
                    type="file"
                    accept="image/*"
                    multiple
                    className="hidden"
                    onChange={async (e) => {
                      if (e.target.files && e.target.files.length > 0) {
                        const urls = await filesToDataUrls(
                          Array.from(e.target.files)
                        );
                        setExportImages((prev) => [...prev, ...urls]);
                        e.target.value = "";
                      }
                    }}
                  />
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => extraFileInputRef.current?.click()}
                    className="h-7 gap-1 border-zinc-800 bg-[#141821] text-[11px] text-zinc-300 hover:border-emerald-500/40 hover:text-emerald-300 cursor-pointer"
                  >
                    <Plus className="size-3" />
                    {isEn
                      ? "Add Extra Image (or Ctrl+V)"
                      : "Ek Görsel Ekle (veya Ctrl+V)"}
                  </Button>
                </div>

                {exportImages.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-zinc-800 bg-[#090b10] p-4 text-center text-xs text-zinc-500">
                    {isEn
                      ? "No images found. You can paste a screenshot with Ctrl+V."
                      : "Görsel bulunamadı. İsterseniz Ctrl+V ile ekran görüntüsü yapıştırabilirsiniz."}
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
                    {exportImages.map((imgUrl, idx) => (
                      <div
                        key={`${imgUrl}-${idx}`}
                        className="group relative overflow-hidden rounded-xl border border-zinc-800 bg-[#090b10] p-1.5"
                      >
                        <div className="relative h-28 w-full overflow-hidden rounded-lg bg-black">
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img
                            src={imgUrl}
                            alt={`Extracted Image ${idx + 1}`}
                            className="h-full w-full object-cover"
                          />
                        </div>
                        <div className="mt-1.5 flex items-center justify-between px-1">
                          <span className="font-mono text-[11px] text-emerald-300">
                            {isEn ? `Image #${idx + 1}` : `Görsel #${idx + 1}`}
                          </span>
                          <button
                            type="button"
                            onClick={() =>
                              setExportImages((prev) =>
                                prev.filter((_, i) => i !== idx)
                              )
                            }
                            className="inline-flex items-center gap-0.5 text-[11px] text-rose-400 hover:text-rose-300 cursor-pointer"
                            title={
                              isEn ? "Remove this image" : "Bu görseli kaldır"
                            }
                          >
                            <X className="size-3.5" />
                            {isEn ? "Remove" : "Kaldır"}
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-zinc-800">
                <Button
                  type="button"
                  variant="outline"
                  disabled={isSavingJournal}
                  onClick={() => setExportSourcePdf(null)}
                  className="border-zinc-700 bg-zinc-900 text-zinc-300 hover:bg-zinc-800 cursor-pointer"
                >
                  {isEn ? "Cancel" : "İptal"}
                </Button>
                <Button
                  type="submit"
                  disabled={isSavingJournal}
                  className={`font-semibold gap-1.5 cursor-pointer ${
                    isFaMode
                      ? "bg-cyan-500 hover:bg-cyan-400 text-zinc-950 shadow-[0_0_20px_rgba(6,182,212,0.25)]"
                      : "bg-emerald-500 hover:bg-emerald-400 text-zinc-950 shadow-[0_0_20px_rgba(16,185,129,0.25)]"
                  }`}
                >
                  {isSavingJournal ? (
                    <Loader2 className="size-4 animate-spin" />
                  ) : (
                    <Sparkles className="size-4" />
                  )}
                  {isSavingJournal
                    ? isEn
                      ? "Exporting..."
                      : "Aktarılıyor..."
                    : isFaMode
                    ? isEn
                      ? "Save to Fundamental & On-Chain"
                      : "Fundamental & On-Chain'e Kaydet"
                    : isEn
                    ? "Save to Trading Journal"
                    : "Trading Journal'a Kaydet"}
                </Button>
              </div>
            </form>
          )}
        </DialogContent>
      </Dialog>

      {/* 1-Click Agent Report Generation Modal (FA Bot / TA Bot) */}
      <Dialog
        open={isGenModalOpen}
        onOpenChange={(open) => !isSubmittingGen && setIsGenModalOpen(open)}
      >
        <DialogContent className="sm:max-w-[650px] max-h-[92vh] overflow-y-auto bg-[#0e1117] border border-zinc-800 text-zinc-100">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-lg font-bold text-white">
              {isFaMode &&
              (activeGenJob ? activeGenJob.scoreOnly : isScoreOnlyGenMode) ? (
                <ShieldCheck className="size-5 text-emerald-400" />
              ) : (
                <Sparkles
                  className={`size-5 ${
                    isFaMode ? "text-cyan-400" : "text-emerald-400"
                  }`}
                />
              )}
              <span>
                {isFaMode
                  ? activeGenJob
                    ? activeGenJob.scoreOnly
                      ? isEn
                        ? "🛡️ Calculate Investment Safety Score (No PDF)"
                        : "🛡️ Sadece Yatırım Güven Skoru Hesapla (PDF'siz)"
                      : isEn
                      ? "⚡ Generate New Fundamental Analysis (FA) Report"
                      : "⚡ Yeni Temel Analiz (FA) Raporu Üret"
                    : isScoreOnlyGenMode
                    ? isEn
                      ? "🛡️ Calculate Investment Safety Score (No PDF)"
                      : "🛡️ Sadece Yatırım Güven Skoru Hesapla (PDF'siz)"
                    : isEn
                    ? "⚡ Generate New Fundamental Analysis (FA) Report"
                    : "⚡ Yeni Temel Analiz (FA) Raporu Üret"
                  : isEn
                  ? "⚡ Generate New Technical Analysis (TA) Report"
                  : "⚡ Yeni Teknik Analiz (TA) Raporu Üret"}
              </span>
            </DialogTitle>
            <DialogDescription className="text-xs leading-relaxed text-zinc-400">
              {isFaMode
                ? (activeGenJob ? activeGenJob.scoreOnly : isScoreOnlyGenMode)
                  ? isEn
                    ? "FA Bot (ba93ff42) conducts 3-dimensional live web research (Financials/Tokenomics + Tech/Product Launches + Institutional Partnerships/News) with live exchange prices, calculates the calibrated 0–100 Investment Safety Score, and records it directly into PostgreSQL FaSafetyScoreHistory without generating any PDF files."
                    : "FA Bot (ba93ff42) canlı borsa fiyatı ve 3-boyutlu güncel web araştırması (Finansallar/Tokenomics + Ürün/Teknoloji + Kurumsal Ortaklıklar/Haberler) yaparak PDF üretmeden yalnızca kalibre edilmiş 0–100 Yatırım Güven Skorunu hesaplar ve doğrudan PostgreSQL FaSafetyScoreHistory veritabanına kaydeder."
                  : isEn
                  ? "FA Bot (ba93ff42) conducts live web research (search_web) to generate institutional Turkish (TR) and English (EN) PDF reports for the selected asset and records its 0–100 Investment Safety Score into PostgreSQL FaSafetyScoreHistory."
                  : "FA Bot (ba93ff42) canlı web araştırması (search_web) ile seçtiğiniz varlığın Türkçe (TR) ve İngilizce (EN) kurumsal PDF raporlarını üretir ve 0–100 Yatırım Güven Skorunu PostgreSQL FaSafetyScoreHistory veritabanına işler."
                : isEn
                ? "TA Bot (3088f360) generates institutional Turkish (TR) and English (EN) PDF reports for the selected asset using 100% Pure Price Action methodology (MSB/BOS, Range, Order Block, FVG, Liquidity & OTE)."
                : "TA Bot (3088f360) %100 Saf Price Action metodolojisi (MSB/BOS, Range, Order Block, FVG, Likidite & OTE) ile seçtiğiniz varlığın Türkçe (TR) ve İngilizce (EN) kurumsal PDF raporlarını üretir."}
            </DialogDescription>
          </DialogHeader>

          {!activeGenJob ? (
            <form onSubmit={handleStartGeneration} className="space-y-4 pt-2">
              {genErrorMsg && (
                <div className="rounded-lg border border-rose-500/50 bg-rose-500/15 px-3.5 py-2.5 text-xs font-medium text-rose-200">
                  {genErrorMsg}
                </div>
              )}

              {/* Mode Switcher for FA Mode: Full Report + Score vs Score-Only */}
              {isFaMode && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 rounded-xl border border-zinc-800/90 bg-[#090b10] p-1.5">
                  <button
                    type="button"
                    onClick={() => setIsScoreOnlyGenMode(false)}
                    className={`flex items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-xs font-bold transition-all cursor-pointer ${
                      !isScoreOnlyGenMode
                        ? "border border-cyan-500/60 bg-cyan-500/15 text-cyan-200 shadow-[0_0_14px_rgba(6,182,212,0.16)]"
                        : "border border-transparent text-zinc-400 hover:text-zinc-200"
                    }`}
                  >
                    <Sparkles className="size-3.5" />
                    <span>
                      {isEn
                        ? "⚡ Full Report + Score (TR & EN PDF)"
                        : "⚡ Tam Rapor + Skor (TR & EN PDF)"}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setIsScoreOnlyGenMode(true)}
                    className={`flex items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-xs font-bold transition-all cursor-pointer ${
                      isScoreOnlyGenMode
                        ? "border border-emerald-500/60 bg-emerald-500/15 text-emerald-200 shadow-[0_0_14px_rgba(16,185,129,0.16)]"
                        : "border border-transparent text-zinc-400 hover:text-zinc-200"
                    }`}
                  >
                    <ShieldCheck className="size-3.5" />
                    <span>
                      {isEn
                        ? "🛡️ Safety Score Only (No PDF)"
                        : "🛡️ Sadece Güven Skoru (PDF'siz)"}
                    </span>
                  </button>
                </div>
              )}

              {/* Mode Switcher for TA Mode: Trading (Default) vs Investing (Spot) */}
              {!isFaMode && (
                <div className="space-y-1.5">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 rounded-xl border border-zinc-800/90 bg-[#090b10] p-1.5">
                    <button
                      type="button"
                      onClick={() => setGenTaMode("trading")}
                      className={`flex flex-col items-center justify-center gap-0.5 rounded-lg px-3 py-2 text-center transition-all cursor-pointer ${
                        genTaMode === "trading"
                          ? "border border-emerald-500/60 bg-emerald-500/15 text-emerald-200 shadow-[0_0_14px_rgba(16,185,129,0.16)]"
                          : "border border-transparent text-zinc-400 hover:text-zinc-200"
                      }`}
                    >
                      <span className="inline-flex items-center gap-1.5 text-xs font-bold">
                        <TrendingUp className="size-3.5" />
                        <span>Trading</span>
                      </span>
                      <span className="text-[10px] opacity-80">
                        {isEn
                          ? "Execution Setups, SL, TP1–3 & R-Multiple"
                          : "İşlem Kurulumları, SL, TP1–3 & R-Multiple"}
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setGenTaMode("investing")}
                      className={`flex flex-col items-center justify-center gap-0.5 rounded-lg px-3 py-2 text-center transition-all cursor-pointer ${
                        genTaMode === "investing"
                          ? "border border-amber-500/60 bg-amber-500/15 text-amber-200 shadow-[0_0_14px_rgba(245,158,11,0.16)]"
                          : "border border-transparent text-zinc-400 hover:text-zinc-200"
                      }`}
                    >
                      <span className="inline-flex items-center gap-1.5 text-xs font-bold">
                        <Gem className="size-3.5" />
                        <span>Investing (Spot)</span>
                      </span>
                      <span className="text-[10px] opacity-80">
                        {isEn
                          ? "Macro Demand (Buy) & Supply (Sell) Zones"
                          : "Makro Talep (Alım) & Arz (Satış) Bölgeleri"}
                      </span>
                    </button>
                  </div>
                </div>
              )}

              {/* 1. Category Segmented Pills */}
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-zinc-300">
                  {isEn
                    ? `1. Asset Category (${reportType})`
                    : `1. Varlık Kategorisi (${reportType})`}
                </label>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {categories.map((cat) => {
                    const active = genCategory === cat;
                    return (
                      <button
                        key={cat}
                        type="button"
                        onClick={() => setGenCategory(cat)}
                        className={`flex items-center justify-center gap-1.5 rounded-lg border px-3 py-2 font-mono text-xs font-bold transition-all cursor-pointer ${
                          active
                            ? isFaMode && !isScoreOnlyGenMode
                              ? "border-cyan-500/70 bg-cyan-500/15 text-cyan-200 shadow-[0_0_15px_rgba(6,182,212,0.18)]"
                              : "border-emerald-500/70 bg-emerald-500/15 text-emerald-200 shadow-[0_0_15px_rgba(16,185,129,0.18)]"
                            : "border-zinc-800 bg-[#090b10] text-zinc-400 hover:border-zinc-700 hover:text-zinc-200"
                        }`}
                      >
                        {renderCategoryIcon(cat, active)}
                        <span>{cat}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* 2. Ticker Input + Quick Chips (Supports Single or Multi-Ticker Queue) */}
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <label className="text-xs font-semibold text-zinc-300">
                    {isEn
                      ? "2. Asset Symbol(s) (Single or Comma-Separated Multi-Ticker)"
                      : "2. Varlık Sembolü (Tekli veya Virgülle Çoklu Giriş: Örn. BTC, ETH)"}
                  </label>
                  {parsedGenTickers.length > 1 && (
                    <Badge
                      variant="outline"
                      className="border-emerald-500/40 bg-emerald-500/10 font-mono text-[10px] text-emerald-300"
                    >
                      {parsedGenTickers.length}{" "}
                      {isEn ? "Assets Selected" : "Varlık Seçildi"}
                    </Badge>
                  )}
                </div>
                <Input
                  value={genTicker}
                  onChange={(e) => setGenTicker(e.target.value.toUpperCase())}
                  placeholder={
                    isEn
                      ? "e.g., BTC, ETH or NVDA, MSFT (Multiple tickers supported)"
                      : "Örn: BTC, ETH veya NVDA, MSFT (Virgülle birden fazla yazabilirsiniz)"
                  }
                  className={`h-10 bg-[#090b10] border-zinc-800 font-mono text-base font-bold uppercase text-zinc-100 placeholder:text-zinc-600 ${
                    isFaMode && !isScoreOnlyGenMode
                      ? "focus-visible:border-cyan-500"
                      : "focus-visible:border-emerald-500"
                  }`}
                  autoFocus
                  required
                />
                <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                  <span className="text-[11px] text-zinc-500 mr-1">
                    {isEn
                      ? `Quick Select / Toggle (${genCategory}):`
                      : `Hızlı Seçim / Çoklu Ekle (${genCategory}):`}
                  </span>
                  {(QUICK_TICKER_CHIPS[genCategory] || QUICK_TICKER_CHIPS.Stocks).map(
                    (chip) => {
                      const isChipSelected = parsedGenTickers.includes(chip);
                      return (
                        <button
                          key={chip}
                          type="button"
                          onClick={() => handleToggleQuickChip(chip)}
                          className={`rounded border px-2 py-0.5 font-mono text-[11px] font-semibold transition-colors cursor-pointer ${
                            isChipSelected
                              ? isFaMode && !isScoreOnlyGenMode
                                ? "border-cyan-500/60 bg-cyan-500/20 text-cyan-200"
                                : "border-emerald-500/60 bg-emerald-500/20 text-emerald-200"
                              : "border-zinc-800 bg-[#12161f] text-zinc-400 hover:border-zinc-700 hover:text-zinc-200"
                          }`}
                        >
                          {isChipSelected ? `✓ ${chip}` : chip}
                        </button>
                      );
                    }
                  )}
                </div>
              </div>

              {/* 3. Optional Custom Note */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-semibold text-zinc-300">
                    {isEn
                      ? "3. Custom Focus / Extra Note (Optional)"
                      : "3. Özel Odak / Ek Not (Opsiyonel)"}
                  </label>
                  <span className="font-mono text-[10px] text-zinc-500">
                    {isEn ? "Optional" : "Zorunlu Değil"}
                  </span>
                </div>
                <Textarea
                  rows={2}
                  value={genCustomNote}
                  onChange={(e) => setGenCustomNote(e.target.value)}
                  placeholder={
                    isFaMode
                      ? isEn
                        ? "Optional: Specific balance sheet item, partnership, or risk factor you want examined..."
                        : "Opsiyonel: Özellikle incelenmesini istediğiniz bilanço kalemi, ortaklık veya risk faktörü..."
                      : isEn
                      ? "Optional: Specific timeframe (4H/1D/1W) or price zone you want examined..."
                      : "Opsiyonel: Özellikle incelenmesini istediğiniz zaman dilimi (4H/1D/1W) veya fiyat bölgesi..."
                  }
                  className="bg-[#090b10] border-zinc-800 text-xs text-zinc-100 placeholder:text-zinc-600"
                />
              </div>

              {/* Expected Output Preview Box */}
              <div className="rounded-lg border border-zinc-800/90 bg-[#090b10] p-3 space-y-1.5 text-[11px] text-zinc-400">
                <div className="font-semibold text-zinc-200 flex items-center justify-between">
                  <span>
                    {isFaMode && isScoreOnlyGenMode
                      ? isEn
                        ? "🎯 Fast Score-Only Pipeline (Zero PDF Generation):"
                        : "🎯 Hızlı Skor Hesaplama Hattı (Sıfır PDF Üretimi):"
                      : isEn
                      ? "🎯 Auto-Generated Outputs (TR + EN Bilingual):"
                      : "🎯 Otomatik Üretilecek Çıktılar (TR + EN Çift Dil):"}
                  </span>
                  <span className="font-mono text-[10px] text-emerald-400">
                    {parsedGenTickers.length > 1
                      ? isEn
                        ? `Parallel Subagent Batch (max ${MAX_PARALLEL_WAVE_SIZE} concurrent)`
                        : `Paralel Subagent (maks. ${MAX_PARALLEL_WAVE_SIZE} eşzamanlı)`
                      : isFaMode && isScoreOnlyGenMode
                      ? isEn
                        ? "Live 3D Research + DB Upsert"
                        : "Canlı 3B Araştırma + DB Kaydı"
                      : isEn
                      ? "100% Personal Data Privacy"
                      : "%100 Kişisel Veri Gizliliği"}
                  </span>
                </div>
                {parsedGenTickers.length > 1 && (
                  <div className="rounded border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-1.5 font-mono text-[11px] text-emerald-200">
                    {isFaMode && isScoreOnlyGenMode
                      ? isEn
                        ? `🚀 ${parsedGenTickers.length} Assets (${parsedGenTickers.join(", ")}) → Parallel Subagents (max ${MAX_PARALLEL_WAVE_SIZE}) • ${parsedGenTickers.length} Calibrated Safety Scores in DB`
                        : `🚀 ${parsedGenTickers.length} Varlık (${parsedGenTickers.join(", ")}) → Paralel Subagent (maks. ${MAX_PARALLEL_WAVE_SIZE}) • ${parsedGenTickers.length} Adet DB Güven Skoru`
                      : isEn
                      ? `🚀 ${parsedGenTickers.length} Assets (${parsedGenTickers.join(", ")}) → Parallel Subagents (max ${MAX_PARALLEL_WAVE_SIZE}) • Total ${parsedGenTickers.length * 2} PDF Reports (${parsedGenTickers.length} TR + ${parsedGenTickers.length} EN)${isFaMode ? ` + ${parsedGenTickers.length} DB Safety Scores` : ""}`
                      : `🚀 ${parsedGenTickers.length} Varlık (${parsedGenTickers.join(", ")}) → Paralel Subagent (maks. ${MAX_PARALLEL_WAVE_SIZE}) • Toplam ${parsedGenTickers.length * 2} PDF (${parsedGenTickers.length} TR + ${parsedGenTickers.length} EN)${isFaMode ? ` + ${parsedGenTickers.length} DB Güven Skoru` : ""}`}
                  </div>
                )}
                {isFaMode && isScoreOnlyGenMode ? (
                  <>
                    <div className="font-mono text-[11px] text-emerald-300 truncate">
                      🔍 1) {isEn ? "Live Price + 3D Web Research" : "Canlı Fiyat + 3-Boyutlu Web Araştırması"} ({parsedGenTickers.join(", ") || "<TICKER>"} • {genCategory})
                    </div>
                    <div className="font-mono text-[11px] text-cyan-300 truncate">
                      🛡️ 2) PostgreSQL FaSafetyScoreHistory ({getLocalTodayInputValue()} → 0–100 {isEn ? "Score" : "Skor"})
                    </div>
                    <div className="text-[11px] text-zinc-400 pt-0.5">
                      {isEn
                        ? "⚡ No HTML or PDF files are generated. The calculated 0–100 Safety Score for each asset is written directly to the database and immediately ranked in the right-hand Safety Score Leaderboard."
                        : "⚡ Hiçbir HTML veya PDF dosyası üretilmez. Her varlık için hesaplanan 0–100 Güven Skoru doğrudan veritabanına işlenir ve sağdaki Güven Skoru Sıralaması tablosuna anında yansır."}
                    </div>
                  </>
                ) : (
                  <>
                    <div className="font-mono text-[11px] text-zinc-400 truncate">
                      🇹🇷 Analysis/{reportType}/{genCategory}/Turkish/
                      {parsedGenTickers.length > 1
                        ? `{${parsedGenTickers.join(",")}}`
                        : parsedGenTickers[0] || "<TICKER>"}
                      _
                      {isFaMode
                        ? "Temel_Analiz_Raporu"
                        : genTaMode === "investing"
                        ? "Teknik_Analiz_Spot_Raporu"
                        : "Teknik_Analiz_Trading_Raporu"}
                      _{getLocalTodayInputValue()}.pdf
                    </div>
                    <div className="font-mono text-[11px] text-zinc-400 truncate">
                      🇬🇧 Analysis/{reportType}/{genCategory}/English/
                      {parsedGenTickers.length > 1
                        ? `{${parsedGenTickers.join(",")}}`
                        : parsedGenTickers[0] || "<TICKER>"}
                      _
                      {isFaMode
                        ? "Fundamental_Analysis_Report"
                        : genTaMode === "investing"
                        ? "Technical_Analysis_Spot_Report"
                        : "Technical_Analysis_Trading_Report"}
                      _{getLocalTodayInputValue()}.pdf
                    </div>
                    {isFaMode && (
                      <div className="text-[11px] text-cyan-300/90 pt-0.5">
                        {isEn ? (
                          <>
                            🛡️ Once completed, each 0–100 Investment Safety Score is
                            automatically recorded into PostgreSQL{" "}
                            <strong>FaSafetyScoreHistory</strong> and the right-hand
                            leaderboard.
                          </>
                        ) : (
                          <>
                            🛡️ Rapor tamamlandığında her varlığın 0–100 Yatırım Güven Skoru otomatik
                            olarak PostgreSQL <strong>FaSafetyScoreHistory</strong>{" "}
                            veritabanına ve sağdaki liderlik tablosuna işlenir.
                          </>
                        )}
                      </div>
                    )}
                  </>
                )}
              </div>

              <DialogFooter className="pt-2 border-t border-zinc-800 gap-2">
                <Button
                  type="button"
                  variant="outline"
                  disabled={isSubmittingGen}
                  onClick={() => setIsGenModalOpen(false)}
                  className="border-zinc-700 bg-zinc-900 text-zinc-300 hover:bg-zinc-800 cursor-pointer"
                >
                  {isEn ? "Cancel" : "İptal"}
                </Button>
                <Button
                  type="submit"
                  disabled={isSubmittingGen || parsedGenTickers.length === 0}
                  className={`font-semibold gap-1.5 cursor-pointer ${
                    isFaMode && !isScoreOnlyGenMode
                      ? "bg-cyan-500 hover:bg-cyan-400 text-zinc-950 shadow-[0_0_20px_rgba(6,182,212,0.25)]"
                      : "bg-emerald-500 hover:bg-emerald-400 text-zinc-950 shadow-[0_0_20px_rgba(16,185,129,0.25)]"
                  }`}
                >
                  {isSubmittingGen ? (
                    <Loader2 className="size-4 animate-spin" />
                  ) : isFaMode && isScoreOnlyGenMode ? (
                    <ShieldCheck className="size-4" />
                  ) : (
                    <Sparkles className="size-4" />
                  )}
                  <span>
                    {isSubmittingGen
                      ? isEn
                        ? "Waking Agent..."
                        : "Ajan Uyandırılıyor..."
                      : isFaMode && isScoreOnlyGenMode
                      ? parsedGenTickers.length > 1
                        ? isEn
                          ? `🛡️ Calculate ${parsedGenTickers.length} Scores (${parsedGenTickers.join(", ")})`
                          : `🛡️ ${parsedGenTickers.length} Varlık İçin Skor Hesapla (${parsedGenTickers.join(", ")})`
                        : isEn
                        ? "🛡️ Calculate Safety Score (No PDF)"
                        : "🛡️ Güven Skorunu Hesapla (PDF'siz)"
                      : parsedGenTickers.length > 1
                      ? isEn
                        ? `🚀 Generate ${parsedGenTickers.length * 2} Reports (${parsedGenTickers.join(", ")})`
                        : `🚀 ${parsedGenTickers.length} Varlık (${parsedGenTickers.length * 2} PDF) Üretimini Başlat`
                      : isEn
                      ? "🚀 Start Report Generation (TR + EN)"
                      : "🚀 Rapor Üretimini Başlat (TR + EN)"}
                  </span>
                </Button>
              </DialogFooter>
            </form>
          ) : (
            <div className="space-y-4 pt-2">
              {/* Header Status Box */}
              <div
                className={`flex items-center justify-between rounded-xl border p-3.5 ${
                  activeGenJob.status === "completed"
                    ? "border-emerald-500/50 bg-emerald-500/12"
                    : isFaMode && !activeGenJob.scoreOnly
                    ? "border-cyan-500/45 bg-cyan-500/10"
                    : "border-emerald-500/45 bg-emerald-500/10"
                }`}
              >
                <div className="flex items-center gap-3">
                  {activeGenJob.status === "completed" ? (
                    <CheckCircle2 className="size-6 text-emerald-400 shrink-0" />
                  ) : (
                    <Loader2
                      className={`size-6 animate-spin shrink-0 ${
                        isFaMode && !activeGenJob.scoreOnly
                          ? "text-cyan-400"
                          : "text-emerald-400"
                      }`}
                    />
                  )}
                  <div>
                    <div className="font-mono text-sm font-bold text-white flex flex-wrap items-center gap-1.5">
                      {activeGenJob.queueTickers &&
                        activeGenJob.queueTickers.length > 1 && (
                          <span className="rounded border border-white/20 bg-black/30 px-1.5 py-0.5 text-xs">
                            [
                            {activeGenJob.status === "completed"
                              ? activeGenJob.queueTickers.length
                              : activeGenJob.currentIndex + 1}
                            /{activeGenJob.queueTickers.length}]
                          </span>
                        )}
                      <span>
                        {activeGenJob.ticker} ({activeGenJob.category}) —{" "}
                        {activeGenJob.scoreOnly
                          ? isEn
                            ? "Safety Score Calculation (No PDF)"
                            : "Güven Skoru Hesaplama (PDF'siz)"
                          : `${activeGenJob.reportType} ${
                              isEn ? "Report Generation" : "Rapor Üretimi"
                            }`}
                      </span>
                    </div>
                    <div className="text-xs text-zinc-300">
                      {isEn ? "Target Agent:" : "Hedef Ajan:"}{" "}
                      <span className="font-mono font-semibold text-white">
                        {activeGenJob.targetAgentName}
                      </span>
                    </div>
                  </div>
                </div>
                <Badge
                  variant="outline"
                  className="border-zinc-700 bg-black/40 font-mono text-xs text-zinc-200"
                >
                  ⏱️ {formatElapsedSeconds(elapsedGenSec)}
                </Badge>
              </div>

              {/* Parallel Subagent Batch / Multi-Ticker Status Bar */}
              {activeGenJob.queueTickers &&
                activeGenJob.queueTickers.length > 1 && (
                  <div className="space-y-2 rounded-xl border border-zinc-800 bg-[#090b10] p-3 text-xs">
                    <div className="flex items-center justify-between font-mono text-[11px] text-zinc-300">
                      <span className="font-semibold">
                        {activeGenJob.batchMode
                          ? isEn
                            ? `🚀 Parallel Subagent Batch (${activeGenJob.queueTickers.length} Assets${(activeGenJob.totalWaves || 1) > 1 ? ` • Wave ${(activeGenJob.waveIndex || 0) + 1}/${activeGenJob.totalWaves}` : ""})`
                            : `🚀 Paralel Subagent Grubu (${activeGenJob.queueTickers.length} Varlık${(activeGenJob.totalWaves || 1) > 1 ? ` • Dalga ${(activeGenJob.waveIndex || 0) + 1}/${activeGenJob.totalWaves}` : ""})`
                          : isEn
                          ? `📦 Multi-Asset Queue (${activeGenJob.queueTickers.length} Assets)`
                          : `📦 Çoklu Varlık Kuyruğu (${activeGenJob.queueTickers.length} Varlık)`}
                      </span>
                      <span className="text-emerald-400">
                        {activeGenJob.completedItems?.length || 0} /{" "}
                        {activeGenJob.queueTickers.length}{" "}
                        {isEn ? "Completed" : "Tamamlandı"}
                      </span>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {activeGenJob.queueTickers.map((qTicker, idx) => {
                        const completedObj = activeGenJob.completedItems?.find(
                          (c) => c.ticker === qTicker
                        );
                        const waveItem = activeGenJob.waveItems?.[qTicker];
                        const isInActiveWave = activeGenJob.batchMode
                          ? Boolean(
                              activeGenJob.waveTickers?.includes(qTicker) &&
                                activeGenJob.status === "running" &&
                                !completedObj
                            )
                          : idx === activeGenJob.currentIndex &&
                            activeGenJob.status === "running";
                        return (
                          <span
                            key={qTicker}
                            className={`inline-flex items-center gap-1 rounded-md border px-2 py-1 font-mono text-[11px] font-semibold ${
                              completedObj
                                ? "border-emerald-500/45 bg-emerald-500/15 text-emerald-300"
                                : isInActiveWave
                                ? "border-cyan-500/60 bg-cyan-500/15 text-cyan-200"
                                : "border-zinc-800 bg-zinc-900/80 text-zinc-500"
                            }`}
                          >
                            {completedObj ? (
                              <>
                                ✅ {qTicker}
                                {typeof completedObj.safetyScore === "number"
                                  ? ` (${completedObj.safetyScore}/100)`
                                  : !activeGenJob.scoreOnly
                                  ? " (TR✓ EN✓)"
                                  : ""}
                              </>
                            ) : isInActiveWave ? (
                              <>
                                🔄 {qTicker}
                                {!activeGenJob.scoreOnly && waveItem
                                  ? ` (TR${waveItem.trReady ? "✓" : "⏳"} EN${waveItem.enReady ? "✓" : "⏳"})`
                                  : ""}
                              </>
                            ) : (
                              <>⏳ {qTicker}</>
                            )}
                          </span>
                        );
                      })}
                    </div>
                  </div>
                )}

              {/* Stepper */}
              <div className="space-y-2.5 rounded-xl border border-zinc-800 bg-[#090b10] p-3.5 text-xs">
                {/* Step 1 */}
                <div className="flex items-start justify-between gap-2 pb-2 border-b border-zinc-800/70">
                  <div className="flex items-center gap-2">
                    <CheckCircle2 className="size-4 text-emerald-400 shrink-0" />
                    <span className="font-semibold text-zinc-100">
                      {isEn
                        ? "Step 1: Agent Triggered (LoadTrajectory + SendUserCascadeMessage)"
                        : "Adım 1: Ajan Tetiklendi (LoadTrajectory + SendUserCascadeMessage)"}
                    </span>
                  </div>
                  <span className="font-mono text-[11px] text-emerald-400">
                    {isEn ? "Completed" : "Tamamlandı"}
                  </span>
                </div>

                {/* Step 2 */}
                <div className="flex items-start justify-between gap-2 pb-2 border-b border-zinc-800/70">
                  <div className="flex items-center gap-2">
                    {activeGenJob.status === "completed" ? (
                      <CheckCircle2 className="size-4 text-emerald-400 shrink-0" />
                    ) : (
                      <Loader2 className="size-4 animate-spin text-amber-400 shrink-0" />
                    )}
                    <span className="font-semibold text-zinc-100">
                      {activeGenJob.reportType === "FA"
                        ? isEn
                          ? "Step 2: Live 3D Web Research (search_web) & 0–100 Safety Score Calibration"
                          : "Adım 2: Canlı 3-Boyutlu Web Araştırması (search_web) & 0–100 Güven Skoru Kalibrasyonu"
                        : activeGenJob.taMode === "investing"
                        ? isEn
                          ? "Step 2: Pure Price Action Macro Demand & Supply Spot Analysis"
                          : "Adım 2: Saf Price Action Makro Talep & Arz Spot Yatırım Analizi"
                        : isEn
                        ? "Step 2: Pure Price Action Analysis & Setup Scenarios"
                        : "Adım 2: Saf Price Action Analizi & Kurulum Senaryoları"}
                    </span>
                  </div>
                  <span
                    className={`font-mono text-[11px] ${
                      activeGenJob.status === "completed"
                        ? "text-emerald-400"
                        : "text-amber-300"
                    }`}
                  >
                    {activeGenJob.status === "completed"
                      ? isEn
                        ? "Completed"
                        : "Tamamlandı"
                      : isEn
                      ? "Analyzing..."
                      : "Analiz Ediliyor..."}
                  </span>
                </div>

                {/* Step 3: Bilingual PDF Check (Skipped when scoreOnly is true) */}
                {!activeGenJob.scoreOnly && (
                  <div className="space-y-2 pb-2 border-b border-zinc-800/70">
                    <div className="flex items-center justify-between">
                      <span className="font-semibold text-zinc-100">
                        {isEn
                          ? "Step 3: Bilingual PDF Generation Check (TR & EN)"
                          : "Adım 3: Çift Dil PDF Üretim Kontrolü (TR & EN)"}
                      </span>
                      <span className="font-mono text-[11px] text-zinc-400">
                        {(activeGenJob.trReady ? 1 : 0) +
                          (activeGenJob.enReady ? 1 : 0)}{" "}
                        / 2 {isEn ? "PDF Ready" : "PDF Hazır"}
                      </span>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pl-1">
                      <div
                        className={`flex items-center justify-between rounded-lg border px-2.5 py-2 ${
                          activeGenJob.trReady
                            ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-200"
                            : "border-zinc-800 bg-[#0d1017] text-zinc-400"
                        }`}
                      >
                        <span className="font-mono text-[11px] font-semibold">
                          {isEn ? "🇹🇷 Turkish PDF" : "🇹🇷 Türkçe PDF"}
                        </span>
                        <span className="font-mono text-[11px]">
                          {activeGenJob.trReady
                            ? isEn
                              ? "✅ Ready"
                              : "✅ Hazır"
                            : isEn
                            ? "⏳ Pending..."
                            : "⏳ Bekleniyor..."}
                        </span>
                      </div>
                      <div
                        className={`flex items-center justify-between rounded-lg border px-2.5 py-2 ${
                          activeGenJob.enReady
                            ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-200"
                            : "border-zinc-800 bg-[#0d1017] text-zinc-400"
                        }`}
                      >
                        <span className="font-mono text-[11px] font-semibold">
                          {isEn ? "🇬🇧 English PDF" : "🇬🇧 İngilizce PDF"}
                        </span>
                        <span className="font-mono text-[11px]">
                          {activeGenJob.enReady
                            ? isEn
                              ? "✅ Ready"
                              : "✅ Hazır"
                            : isEn
                            ? "⏳ Pending..."
                            : "⏳ Bekleniyor..."}
                        </span>
                      </div>
                    </div>
                  </div>
                )}

                {/* Final Step: DB & Leaderboard Sync */}
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    {activeGenJob.status === "completed" ? (
                      <CheckCircle2 className="size-4 text-emerald-400 shrink-0" />
                    ) : (
                      <ShieldCheck className="size-4 text-zinc-500 shrink-0" />
                    )}
                    <span className="font-semibold text-zinc-100">
                      {activeGenJob.reportType === "FA"
                        ? activeGenJob.scoreOnly
                          ? isEn
                            ? "Step 3: Direct FaSafetyScoreHistory DB Upsert & Leaderboard Sync"
                            : "Adım 3: Doğrudan FaSafetyScoreHistory DB Kaydı & Liderlik Tablosu Senkronizasyonu"
                          : isEn
                          ? "Step 4: FaSafetyScoreHistory DB & Col 3 Safety Score Sync"
                          : "Adım 4: FaSafetyScoreHistory DB & 3. Sütun Güven Skoru Senkronizasyonu"
                        : isEn
                        ? "Step 4: TA Agent Reports Table Synchronization"
                        : "Adım 4: TA Agent Reports Tablo Senkronizasyonu"}
                    </span>
                  </div>
                  {activeGenJob.status === "completed" ? (
                    <span className="inline-flex items-center gap-1 rounded border border-emerald-500/40 bg-emerald-500/15 px-2 py-0.5 font-mono text-[11px] font-bold text-emerald-300">
                      {activeGenJob.reportType === "FA" &&
                      typeof activeGenJob.safetyScore === "number"
                        ? isEn
                          ? `🛡️ Safety Score: ${activeGenJob.safetyScore} / 100`
                          : `🛡️ Güven Skoru: ${activeGenJob.safetyScore} / 100`
                        : isEn
                        ? "✅ Synchronized"
                        : "✅ Senkronize Edildi"}
                    </span>
                  ) : (
                    <span className="font-mono text-[11px] text-zinc-500">
                      {activeGenJob.scoreOnly
                        ? isEn
                          ? "Waiting for DB Upsert..."
                          : "DB Kaydı Bekleniyor..."
                        : isEn
                        ? "Waiting for PDFs"
                        : "PDF'ler Bekleniyor"}
                    </span>
                  )}
                </div>
              </div>

              <DialogFooter className="pt-2 border-t border-zinc-800 sm:justify-between items-center gap-2">
                {activeGenJob.status === "running" ? (
                  <>
                    <span className="text-[11px] text-zinc-400">
                      {isEn
                        ? "💡 Even if you close this modal, background tracking continues and the table refreshes automatically when done."
                        : "💡 Modalı kapatsanız bile arka planda takip devam eder ve rapor bittiğinde tablo otomatik yenilenir."}
                    </span>
                    <Button
                      type="button"
                      variant="outline"
                      onClick={() => setIsGenModalOpen(false)}
                      className="border-zinc-700 bg-zinc-900 text-xs text-zinc-200 hover:bg-zinc-800 cursor-pointer shrink-0"
                    >
                      {isEn
                        ? "Continue in Background (Close)"
                        : "Arka Planda Devam Et (Kapat)"}
                    </Button>
                  </>
                ) : (
                  <>
                    <Button
                      type="button"
                      variant="outline"
                      onClick={() => {
                        setActiveGenJob(null);
                        setGenTicker("");
                        setGenCustomNote("");
                      }}
                      className="border-zinc-700 bg-zinc-900 text-xs text-zinc-200 hover:bg-zinc-800 cursor-pointer"
                    >
                      {isEn ? "+ Generate New Analysis" : "+ Yeni Analiz Üret"}
                    </Button>
                    <div className="flex items-center gap-2">
                      {activeGenJob.trFile && (
                        <Button
                          type="button"
                          onClick={() => {
                            const found = items.find(
                              (i) =>
                                i.relativePath ===
                                (isEn && activeGenJob.enFile
                                  ? activeGenJob.enFile
                                  : activeGenJob.trFile)
                            );
                            setIsGenModalOpen(false);
                            if (found) setActivePdf(found);
                          }}
                          className={`text-xs font-semibold cursor-pointer ${
                            isFaMode
                              ? "bg-cyan-500 hover:bg-cyan-400 text-zinc-950"
                              : "bg-emerald-500 hover:bg-emerald-400 text-zinc-950"
                          }`}
                        >
                          <Eye className="size-3.5 mr-1.5" />
                          {isEn ? "Open Generated Report" : "Üretilen Raporu Aç"}
                        </Button>
                      )}
                      <Button
                        type="button"
                        variant="outline"
                        onClick={() => setIsGenModalOpen(false)}
                        className="border-zinc-700 bg-zinc-900 text-xs text-zinc-300 hover:bg-zinc-800 cursor-pointer"
                      >
                        {isEn ? "Close" : "Kapat"}
                      </Button>
                    </div>
                  </>
                )}
              </DialogFooter>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
