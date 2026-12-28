"use client";

import * as React from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { MaterialSchema, type MaterialFormValues } from "@/lib/validations";
import { extractClipboardFiles } from "@/lib/utils";
import { useLanguage } from "@/lib/i18n";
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
  Video,
} from "lucide-react";

interface MaterialFormProps {
  onSubmitSuccess: (
    values: MaterialFormValues & { files?: File[] }
  ) => void | Promise<void>;
  onCancel?: () => void;
}

export function MaterialForm({ onSubmitSuccess, onCancel }: MaterialFormProps) {
  const { isEn } = useLanguage();
  const [selectedFiles, setSelectedFiles] = React.useState<File[]>([]);
  const fileInputRef = React.useRef<HTMLInputElement | null>(null);

  const form = useForm<MaterialFormValues>({
    resolver: zodResolver(MaterialSchema),
    defaultValues: {
      title: "",
      type: "LESSON",
      content: "",
      fileUrl: "",
      file: undefined,
    },
  });

  const currentType = form.watch("type");

  React.useEffect(() => {
    const handleGlobalPaste = (e: ClipboardEvent) => {
      const pasted = extractClipboardFiles(e.clipboardData);
      if (pasted.length > 0) {
        e.preventDefault();
        setSelectedFiles((prev) => [...prev, ...pasted]);
      }
    };

    window.addEventListener("paste", handleGlobalPaste);
    return () => window.removeEventListener("paste", handleGlobalPaste);
  }, []);

  const handleFileChange = (files: FileList | null) => {
    if (!files || files.length === 0) return;
    const arr = Array.from(files);
    setSelectedFiles((prev) => [...prev, ...arr]);

    const first = arr[0];
    if (!form.getValues("title").trim()) {
      const autoTitle = first.name.replace(/\.[^/.]+$/, "");
      form.setValue("title", autoTitle, { shouldValidate: true });
    }
    if (first.type.startsWith("video/") || /\.(mp4|webm|mkv|mov)$/i.test(first.name)) {
      form.setValue("type", "VIDEO");
    } else if (first.name.toLowerCase().endsWith(".pdf")) {
      form.setValue("type", "PDF");
    } else if (/\.(docx|doc)$/i.test(first.name)) {
      form.setValue("type", "DOCX");
    }
  };

  const removeFile = (index: number) => {
    setSelectedFiles((prev) => prev.filter((_, idx) => idx !== index));
  };

  const handleSubmit = async (values: MaterialFormValues) => {
    await onSubmitSuccess({
      ...values,
      files: selectedFiles,
    });
    setSelectedFiles([]);
    form.reset();
  };

  return (
    <Form {...form}>
      <form
        onSubmit={form.handleSubmit(handleSubmit)}
        className="space-y-4 pt-2"
      >
        <FormField
          control={form.control}
          name="title"
          render={({ field }) => (
            <FormItem>
              <FormLabel className="text-zinc-300">
                {isEn ? "Material / Lesson Title" : "Materyal / Ders Başlığı"}
              </FormLabel>
              <FormControl>
                <Input
                  placeholder={
                    isEn
                      ? "e.g., 15m Breaker Confirmation Rules"
                      : "Örn: 15dk Breaker Onay Kuralları"
                  }
                  className="bg-[#090b0f] border-zinc-800 text-zinc-100 placeholder:text-zinc-600 focus-visible:border-emerald-500"
                  {...field}
                />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />

        <FormField
          control={form.control}
          name="type"
          render={({ field }) => (
            <FormItem>
              <FormLabel className="text-zinc-300">
                {isEn ? "Material Type" : "Materyal Türü"}
              </FormLabel>
              <Select
                value={field.value}
                onValueChange={(val) => field.onChange(val)}
              >
                <FormControl>
                  <SelectTrigger className="w-full bg-[#090b0f] border-zinc-800 text-zinc-100 focus-visible:border-emerald-500">
                    <SelectValue
                      placeholder={
                        isEn ? "Select material type" : "Materyal türü seçin"
                      }
                    />
                  </SelectTrigger>
                </FormControl>
                <SelectContent className="bg-[#11141c] border-zinc-800 text-zinc-100">
                  <SelectItem value="LESSON">
                    {isEn
                      ? "Lesson Note + Charts (LESSON)"
                      : "Ders Notu + Grafikler (LESSON)"}
                  </SelectItem>
                  <SelectItem value="IMG">
                    {isEn
                      ? "Concept / Cheat Sheet Image (IMG)"
                      : "Konsept / Özet Görseli (IMG)"}
                  </SelectItem>
                  <SelectItem value="VIDEO">
                    {isEn
                      ? "Training Video / Drive Link (VIDEO)"
                      : "Eğitim Videosu / Drive Linki (VIDEO)"}
                  </SelectItem>
                  <SelectItem value="PDF">
                    {isEn ? "PDF Document (PDF)" : "PDF Dokümanı (PDF)"}
                  </SelectItem>
                  <SelectItem value="DOCX">
                    {isEn ? "Word Document (DOCX)" : "Word Dokümanı (DOCX)"}
                  </SelectItem>
                </SelectContent>
              </Select>
              <FormMessage />
            </FormItem>
          )}
        />

        <FormField
          control={form.control}
          name="content"
          render={({ field }) => (
            <FormItem>
              <FormLabel className="text-zinc-300">
                {isEn
                  ? "Lesson Note / Explanation (Optional)"
                  : "Ders Notu / Açıklama (Opsiyonel)"}
              </FormLabel>
              <FormControl>
                <Textarea
                  rows={4}
                  placeholder={
                    isEn
                      ? "Lesson notes, trading rules, or explanations..."
                      : "Ders notları, kurallar veya açıklamalar..."
                  }
                  className="bg-[#090b0f] border-zinc-800 text-zinc-100 placeholder:text-zinc-600 focus-visible:border-emerald-500"
                  {...field}
                />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />

        {currentType === "VIDEO" && (
          <FormField
            control={form.control}
            name="fileUrl"
            render={({ field }) => (
              <FormItem>
                <FormLabel className="text-zinc-300">
                  {isEn
                    ? "Google Drive / Video Link (or upload .mp4 / .mkv below)"
                    : "Google Drive / Video Linki (veya aşağıdan .mp4 / .mkv yükleyin)"}
                </FormLabel>
                <FormControl>
                  <Input
                    placeholder="https://drive.google.com/..."
                    className="bg-[#090b0f] border-zinc-800 text-zinc-100 placeholder:text-zinc-600 focus-visible:border-emerald-500"
                    {...field}
                  />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
        )}

        <div className="space-y-2">
          <FormLabel className="text-zinc-300">
            {isEn
              ? "Files / Images / Videos (or Paste with Ctrl+V)"
              : "Dosya / Görsel / Video (veya Ctrl+V ile Yapıştır)"}
          </FormLabel>

          <input
            ref={fileInputRef}
            type="file"
            multiple
            accept="image/*,video/*,.mp4,.webm,.mkv,.pdf,.docx,.doc"
            className="hidden"
            onChange={(e) => {
              handleFileChange(e.target.files);
              e.target.value = "";
            }}
          />

          <div
            tabIndex={0}
            onClick={() => fileInputRef.current?.click()}
            onKeyDown={(e) => {
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                fileInputRef.current?.click();
              }
            }}
            className="group relative flex flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-zinc-700 bg-[#090b0f] px-4 py-4 text-center transition-colors hover:border-emerald-500/60 hover:bg-zinc-900/60 cursor-pointer"
          >
            <div className="flex items-center gap-2 text-emerald-400">
              <ClipboardPaste className="size-5" />
              <Upload className="size-4 text-zinc-400 group-hover:text-emerald-400 transition-colors" />
            </div>
            <div className="space-y-0.5">
              <p className="text-xs sm:text-sm font-medium text-zinc-200">
                {isEn ? (
                  <>
                    Press{" "}
                    <kbd className="rounded bg-zinc-800 px-1.5 py-0.5 font-mono text-xs text-emerald-300 border border-zinc-700">
                      Ctrl + V
                    </kbd>{" "}
                    to paste images or click to select files (.png, .mp4, .mkv,
                    .pdf)
                  </>
                ) : (
                  <>
                    Görsel yapıştırmak için{" "}
                    <kbd className="rounded bg-zinc-800 px-1.5 py-0.5 font-mono text-xs text-emerald-300 border border-zinc-700">
                      Ctrl + V
                    </kbd>{" "}
                    tuşlarına basın veya dosya seçmek için tıklayın (.png, .mp4,
                    .mkv, .pdf)
                  </>
                )}
              </p>
            </div>
          </div>

          {selectedFiles.length > 0 && (
            <div className="space-y-1.5 max-h-36 overflow-y-auto pr-1">
              {selectedFiles.map((file, idx) => (
                <div
                  key={`${file.name}-${idx}`}
                  className="flex items-center justify-between gap-3 rounded-lg border border-zinc-800 bg-[#090b0f] p-2"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    {file.type.startsWith("video/") || /\.(mp4|webm|mkv|mov)$/i.test(file.name) ? (
                      <Video className="size-4 text-blue-400 shrink-0" />
                    ) : file.type.startsWith("image/") ? (
                      <ImageIcon className="size-4 text-emerald-400 shrink-0" />
                    ) : (
                      <FileText className="size-4 text-amber-400 shrink-0" />
                    )}
                    <span className="truncate text-xs text-zinc-200">
                      {file.name}
                    </span>
                    <span className="text-[10px] text-zinc-500 shrink-0">
                      {file.size >= 1024 * 1024
                        ? `(${(file.size / (1024 * 1024)).toFixed(1)} MB)`
                        : `(${(file.size / 1024).toFixed(0)} KB)`}
                    </span>
                  </div>
                  <button
                    type="button"
                    disabled={form.formState.isSubmitting}
                    onClick={() => removeFile(idx)}
                    className="flex size-5 items-center justify-center rounded-full bg-zinc-900 text-rose-400 hover:bg-rose-500 hover:text-white transition-colors cursor-pointer shrink-0 disabled:opacity-50"
                  >
                    <X className="size-3" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="flex items-center justify-end gap-2 pt-3 border-t border-zinc-800/80">
          {onCancel && (
            <Button
              type="button"
              variant="outline"
              disabled={form.formState.isSubmitting}
              onClick={onCancel}
              className="border-zinc-700 bg-zinc-900 text-zinc-300 hover:bg-zinc-800 cursor-pointer"
            >
              {isEn ? "Cancel" : "İptal"}
            </Button>
          )}
          <Button
            type="submit"
            disabled={form.formState.isSubmitting}
            className="bg-emerald-500 hover:bg-emerald-400 text-zinc-950 font-semibold cursor-pointer disabled:opacity-60"
          >
            {form.formState.isSubmitting
              ? isEn
                ? "Uploading..."
                : "Yükleniyor..."
              : isEn
              ? "Save Material"
              : "Materyali Kaydet"}
          </Button>
        </div>
      </form>
    </Form>
  );
}
