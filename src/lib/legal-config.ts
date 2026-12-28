/** Placeholders of the legal pages: fill in your own details. */
export interface LegalValue {
  tr: string;
  en: string;
}

export const LEGAL = {
  version: "0.0",
  effectiveDate: { tr: "[tarih]", en: "[date]" },
  operator: { tr: "[işleten kişi veya kurum]", en: "[operator]" },
  contact: { tr: "[iletişim adresi]", en: "[contact address]" },
} satisfies Record<string, LegalValue | string>;
