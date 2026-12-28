"use client";

import * as React from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import {
  TechAnalysisSchema,
  type TechAnalysisFormValues,
} from "@/lib/validations";
import { getLocalTodayInputValue, extractClipboardFiles } from "@/lib/utils";
import { useLanguage } from "@/lib/i18n";
import { usePhoneLayout } from "@/lib/use-phone-layout";
import limits from "../../../scripts/gate/limits.json";
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Button } from "@/components/ui/button";
import {
  ClipboardPaste,
  Upload,
  X,
  FileText,
  Image as ImageIcon,
  Loader2,
} from "lucide-react";

interface TechAnalysisFormProps {
  /** `false` dönerse kayıt yapılmamıştır; form içeriği korunur. */
  onSubmitSuccess: (values: TechAnalysisFormValues) => void | boolean | Promise<void | boolean>;
  onCancel?: () => void;
  /** US-173: üyede yalnızca PNG/JPG/WebP */
  imagesOnly?: boolean;
}

export function TechAnalysisForm({
  onSubmitSuccess,
  onCancel,
  imagesOnly = false,
}: TechAnalysisFormProps) {
  const { isEn } = useLanguage();
  const phone = usePhoneLayout();
  const today = getLocalTodayInputValue();
  const [selectedFiles, setSelectedFiles] = React.useState<File[]>([]);
  const [previews, setPreviews] = React.useState<
    { file: File; url: string; isImage: boolean }[]
  >([]);
  const [isSubmitting, setIsSubmitting] = React.useState(false);
  const fileInputRef = React.useRef<HTMLInputElement | null>(null);

  const form = useForm<TechAnalysisFormValues>({
    resolver: zodResolver(TechAnalysisSchema),
    defaultValues: {
      ticker: "",
      date: today,
      status: "Pending",
      note: "",
      attachments: [],
    },
  });

  // Generate object URLs for image previews and clean up on unmount/change
  React.useEffect(() => {
    const nextPreviews = selectedFiles.map((file) => {
      const isImage = file.type.startsWith("image/");
      return {
        file,
        url: isImage ? URL.createObjectURL(file) : "",
        isImage,
      };
    });
    setPreviews(nextPreviews);
    form.setValue("attachments", selectedFiles, { shouldValidate: true });

    return () => {
      nextPreviews.forEach((p) => {
        if (p.url) URL.revokeObjectURL(p.url);
      });
    };
  }, [selectedFiles, form]);

  const appendFiles = React.useCallback((incoming: File[]) => {
    if (incoming.length === 0) return;
    setSelectedFiles((prev) => [...prev, ...incoming]);
  }, []);

  const removeFileAt = (index: number) => {
    setSelectedFiles((prev) => prev.filter((_, i) => i !== index));
  };

  // Global & form-level Ctrl+V paste listener while modal is open
  React.useEffect(() => {
    const handleGlobalPaste = (e: ClipboardEvent) => {
      if (isSubmitting) return;
      const pasted = extractClipboardFiles(e.clipboardData);
      if (pasted.length > 0) {
        e.preventDefault();
        appendFiles(pasted);
      }
    };

    window.addEventListener("paste", handleGlobalPaste);
    return () => window.removeEventListener("paste", handleGlobalPaste);
  }, [appendFiles, isSubmitting]);

  const handleSubmit = async (values: TechAnalysisFormValues) => {
    setIsSubmitting(true);
    try {
      const payload: TechAnalysisFormValues = {
        ...values,
        attachments: selectedFiles,
      };
      if ((await onSubmitSuccess(payload)) === false) return;
      setSelectedFiles([]);
      form.reset();
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Form {...form}>
      <form
        onSubmit={form.handleSubmit(handleSubmit)}
        className="space-y-4 pt-2"
      >
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <FormField
            control={form.control}
            name="ticker"
            render={({ field }) => (
              <FormItem>
                <FormLabel className="text-zinc-300">
                  {isEn ? "Ticker" : "Parite (Ticker)"}
                </FormLabel>
                <FormControl>
                  <Input
                    disabled={isSubmitting}
                    placeholder={isEn ? "e.g., BTC, ETH, ARB" : "Örn: BTC, ETH, ARB"}
                    className="bg-[#090b10] border-zinc-800 text-zinc-100 placeholder:text-zinc-500 focus-visible:border-emerald-500 font-mono uppercase"
                    {...field}
                  />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />

          <FormField
            control={form.control}
            name="date"
            render={({ field }) => (
              <FormItem>
                <FormLabel className="text-zinc-300">
                  {isEn ? "Date" : "Tarih"}
                </FormLabel>
                <FormControl>
                  <Input
                    disabled={isSubmitting}
                    type="date"
                    className="bg-[#090b10] border-zinc-800 text-zinc-100 focus-visible:border-emerald-500"
                    {...field}
                  />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
        </div>

        <FormField
          control={form.control}
          name="status"
          render={({ field }) => (
            <FormItem>
              <FormLabel className="text-zinc-300">
                {isEn ? "Status" : "Durum"}
              </FormLabel>
              <Select
                disabled={isSubmitting}
                value={field.value}
                onValueChange={(val) => field.onChange(val)}
              >
                <FormControl>
                  <SelectTrigger className="w-full bg-[#090b10] border-zinc-800 text-zinc-100 focus-visible:border-emerald-500">
                    <SelectValue
                      placeholder={
                        isEn ? "Select trade status" : "İşlem durumu seçin"
                      }
                    >
                      {/* US-183: üye ekranında seçili değer de çevrili görünür */}
                      {imagesOnly && !isEn
                        ? { Active: "Aktif", Pending: "Bekleyen", Canceled: "İptal", Final: "Sonuçlandı" }[field.value]
                        : undefined}
                    </SelectValue>
                  </SelectTrigger>
                </FormControl>
                <SelectContent className="bg-[#0e1117] border-zinc-800 text-zinc-100">
                  <SelectItem value="Active">
                    {isEn ? "Active" : "Aktif"}
                  </SelectItem>
                  <SelectItem value="Pending">
                    {isEn ? "Pending" : "Bekleyen"}
                  </SelectItem>
                  <SelectItem value="Canceled">
                    {isEn ? "Canceled" : "İptal"}
                  </SelectItem>
                  <SelectItem value="Final">
                    {isEn ? "Final" : "Sonuçlandı"}
                  </SelectItem>
                </SelectContent>
              </Select>
              <FormMessage />
            </FormItem>
          )}
        />

        <FormField
          control={form.control}
          name="note"
          render={({ field }) => (
            <FormItem>
              <div className="flex items-center justify-between">
                <FormLabel className="text-zinc-300">
                  {isEn ? "Setup & Analysis Note" : "Kurulum & Analiz Notu"}
                </FormLabel>
              </div>
              <FormControl>
                <Textarea
                  disabled={isSubmitting}
                  rows={4}
                  placeholder={
                    phone
                      ? isEn ? "Analysis note..." : "Analiz notunuzu yazın..."
                      : isEn
                      ? "Enter HTF market structure, liquidity targets, FVG/OB triggers... (Tip: You can also press Ctrl+V anywhere to paste a copied chart screenshot)"
                      : "HTF piyasa yapısı, likidite hedefleri, FVG/OB tetikleyicilerini girin... (İpucu: Kopyalanmış grafik ekran görüntüsünü yapıştırmak için Ctrl+V tuşlarına basabilirsiniz)"
                  }
                  className="bg-[#090b10] border-zinc-800 text-zinc-100 placeholder:text-zinc-500 focus-visible:border-emerald-500"
                  {...field}
                />
              </FormControl>
              {imagesOnly && (
                <p
                  className={`text-right font-mono text-[11px] ${
                    field.value.length > limits.noteChars ? "text-rose-400" : "text-zinc-500"
                  }`}
                >
                  {field.value.length} / {limits.noteChars}
                </p>
              )}
              <FormMessage />
            </FormItem>
          )}
        />

        <FormField
          control={form.control}
          name="attachments"
          render={() => (
            <FormItem>
              <div className="flex items-center justify-between">
                <FormLabel className="text-zinc-300">
                  {phone
                    ? isEn ? "Attachments" : "Ekler"
                    : isEn
                    ? "Attachments (Upload or Paste with Ctrl+V)"
                    : "Ekler (Dosya Yükle veya Ctrl+V ile Yapıştır)"}
                </FormLabel>
                {imagesOnly ? (
                  <span
                    className={`text-xs font-mono ${
                      selectedFiles.length > limits.imagesPerRecord ? "text-rose-400" : "text-emerald-400"
                    }`}
                  >
                    {selectedFiles.length} / {limits.imagesPerRecord}
                  </span>
                ) : selectedFiles.length > 0 && (
                  <span className="text-xs font-mono text-emerald-400">
                    {isEn
                      ? `${selectedFiles.length} file(s) attached`
                      : `${selectedFiles.length} dosya eklendi`}
                  </span>
                )}
              </div>

              {/* Hidden file input */}
              <input
                ref={fileInputRef}
                type="file"
                multiple
                disabled={isSubmitting}
                accept={imagesOnly ? "image/png,image/jpeg,image/webp" : "image/*,.pdf,.docx,.doc"}
                className="hidden"
                onChange={(e) => {
                  if (e.target.files) {
                    appendFiles(Array.from(e.target.files));
                    e.target.value = "";
                  }
                }}
              />

              {/* Interactive Upload & Paste Zone */}
              <div
                tabIndex={0}
                onClick={() => !isSubmitting && fileInputRef.current?.click()}
                onKeyDown={(e) => {
                  if (!isSubmitting && (e.key === "Enter" || e.key === " ")) {
                    e.preventDefault();
                    fileInputRef.current?.click();
                  }
                }}
                className={`group relative flex flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-zinc-700 bg-[#090b10]/80 px-4 py-5 text-center transition-colors ${
                  isSubmitting
                    ? "opacity-50 pointer-events-none"
                    : "hover:border-emerald-500/60 hover:bg-[#11151e] focus:border-emerald-500 focus:outline-none cursor-pointer"
                }`}
              >
                <div className="flex items-center gap-2 text-emerald-400">
                  {!phone && <ClipboardPaste className="size-5" />}
                  <Upload className="size-4 text-zinc-400 group-hover:text-emerald-400 transition-colors" />
                </div>
                <div className="space-y-0.5">
                  <p className="text-xs sm:text-sm font-medium text-zinc-200">
                    {phone ? (
                      isEn
                        ? `Tap to choose ${imagesOnly ? "an image (PNG, JPG, WebP)" : "a file (IMG, PDF, DOCX)"}`
                        : `${imagesOnly ? "Görsel" : "Dosya"} seçmek için dokunun (${imagesOnly ? "PNG, JPG, WebP" : "IMG, PDF, DOCX"})`
                    ) : isEn ? (
                      <>
                        Press{" "}
                        <kbd className="rounded bg-zinc-800 px-1.5 py-0.5 font-mono text-xs text-emerald-300 border border-zinc-700">
                          Ctrl + V
                        </kbd>{" "}
                        to paste a copied chart image
                      </>
                    ) : (
                      <>
                        Kopyalanmış grafik görselini yapıştırmak için{" "}
                        <kbd className="rounded bg-zinc-800 px-1.5 py-0.5 font-mono text-xs text-emerald-300 border border-zinc-700">
                          Ctrl + V
                        </kbd>{" "}
                        tuşlarına basın
                      </>
                    )}
                  </p>
                  {!phone && <p className="text-[11px] text-zinc-400">
                    {isEn
                      ? `or click here to select files from your computer (${imagesOnly ? "PNG, JPG, WebP" : "IMG, PDF, DOCX"})`
                      : `veya bilgisayarınızdan dosya seçmek için buraya tıklayın (${imagesOnly ? "PNG, JPG, WebP" : "IMG, PDF, DOCX"})`}
                  </p>}
                </div>
              </div>

              {/* Pasted / Uploaded File Previews */}
              {previews.length > 0 && (
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 pt-2">
                  {previews.map((item, idx) => (
                    <div
                      key={`${item.file.name}-${idx}`}
                      className="group relative flex flex-col overflow-hidden rounded-lg border border-zinc-800 bg-[#090b10] p-1.5"
                    >
                      {item.isImage ? (
                        <div className="relative h-20 w-full overflow-hidden rounded bg-zinc-900">
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img
                            src={item.url}
                            alt={item.file.name}
                            className="h-full w-full object-cover"
                          />
                        </div>
                      ) : (
                        <div className="flex h-20 w-full items-center justify-center rounded bg-zinc-900 text-zinc-400">
                          <FileText className="size-7 text-emerald-400" />
                        </div>
                      )}
                      <div className="mt-1.5 flex items-center gap-1 px-1">
                        <ImageIcon className="size-3 shrink-0 text-emerald-400" />
                        <span className="truncate text-[11px] text-zinc-300">
                          {item.file.name}
                        </span>
                      </div>
                      {!isSubmitting && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            removeFileAt(idx);
                          }}
                          title="Remove attachment"
                          className="absolute top-2 right-2 flex size-6 items-center justify-center rounded-full bg-zinc-950/85 text-rose-400 hover:bg-rose-500 hover:text-white border border-zinc-700 transition-colors cursor-pointer"
                        >
                          <X className="size-3.5" />
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              )}

              <FormMessage />
            </FormItem>
          )}
        />

        {isSubmitting && (
          <div className="flex items-center gap-2.5 rounded-xl border border-emerald-500/40 bg-emerald-500/10 px-3.5 py-2.5 text-xs font-medium text-emerald-300">
            <Loader2 className="size-4 animate-spin shrink-0 text-emerald-400" />
            <span>
              {isEn
                ? "Processing analysis and chart levels..."
                : "Analiz ve grafik seviyeleri işleniyor..."}
            </span>
          </div>
        )}

        <div className="flex items-center justify-end gap-2 pt-3 border-t border-zinc-800/80">
          {onCancel && (
            <Button
              type="button"
              variant="outline"
              disabled={isSubmitting}
              onClick={onCancel}
              className="border-zinc-700 bg-zinc-900 text-zinc-300 hover:bg-zinc-800 cursor-pointer"
            >
              {isEn ? "Cancel" : "İptal"}
            </Button>
          )}
          <Button
            type="submit"
            disabled={isSubmitting}
            className="bg-emerald-500 hover:bg-emerald-400 text-zinc-950 font-semibold cursor-pointer shadow-[0_0_15px_rgba(16,185,129,0.2)]"
          >
            {isSubmitting ? (
              <>
                <Loader2 className="size-4 mr-1.5 animate-spin" />
                {isEn
                  ? "Processing analysis and chart levels..."
                  : "Analiz ve grafik seviyeleri işleniyor..."}
              </>
            ) : isEn ? (
              "Save Setup"
            ) : (
              "Kurulumu Kaydet"
            )}
          </Button>
        </div>
      </form>
    </Form>
  );
}
