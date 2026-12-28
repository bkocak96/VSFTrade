import { z } from "zod";

export const TechAnalysisSchema = z.object({
  ticker: z
    .string()
    .trim()
    .min(1, "Ticker alanı zorunludur (örn. BTC, ETH, ARB)"),
  date: z.string().min(1, "Tarih seçimi zorunludur"),
  status: z.enum(["Active", "Pending", "Canceled", "Final"], {
    message: "Geçerli bir durum seçiniz",
  }),
  note: z
    .string()
    .trim()
    .min(5, "Analiz notu en az 5 karakter olmalıdır"),
  attachments: z.any().optional(),
});

export type TechAnalysisFormValues = z.infer<typeof TechAnalysisSchema>;

export const FundamentalSchema = z.object({
  asset: z
    .string()
    .trim()
    .min(1, "Asset alanı zorunludur (örn. ARB, ZRO)"),
  date: z.string().min(1, "Tarih seçimi zorunludur"),
  note: z
    .string()
    .trim()
    .min(5, "On-Chain / Haber notu en az 5 karakter olmalıdır"),
  attachments: z.any().optional(),
});

export type FundamentalFormValues = z.infer<typeof FundamentalSchema>;

export const TopicSchema = z.object({
  title: z
    .string()
    .trim()
    .min(2, "Konu başlığı en az 2 karakter olmalıdır"),
});

export type TopicFormValues = z.infer<typeof TopicSchema>;

export const MaterialSchema = z.object({
  title: z
    .string()
    .trim()
    .min(2, "Materyal başlığı en az 2 karakter olmalıdır"),
  type: z.enum(["LESSON", "IMG", "VIDEO", "PDF", "DOCX"], {
    message: "Materyal türü seçiniz",
  }),
  content: z.string().optional(),
  fileUrl: z.string().optional(),
  file: z.any().optional(),
});

export type MaterialFormValues = z.infer<typeof MaterialSchema>;
