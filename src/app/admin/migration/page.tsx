"use client";

import * as React from "react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Upload,
  Play,
  CheckCircle2,
  AlertTriangle,
  FileJson,
  ArrowLeft,
  Loader2,
  Image as ImageIcon,
  Database,
  Trash2,
  FolderOpen,
} from "lucide-react";

type TechnicalCategory =
  | "BTC/ETH"
  | "ALTCOINS"
  | "STOCKS"
  | "BIST"
  | "COMMODITIES";

const CATEGORIES: TechnicalCategory[] = [
  "BTC/ETH",
  "ALTCOINS",
  "STOCKS",
  "BIST",
  "COMMODITIES",
];

const CATEGORY_LABELS: Record<TechnicalCategory, string> = {
  "BTC/ETH": "BTC/ETH",
  ALTCOINS: "Altcoin",
  STOCKS: "Stocks",
  BIST: "BIST",
  COMMODITIES: "Commodities",
};

interface DiscordMessageRaw {
  id?: string;
  timestamp?: string;
  content?: string;
  attachments?: unknown[];
}

interface ParsedFileQueueItem {
  id: string;
  fileName: string;
  channelName?: string;
  category: TechnicalCategory;
  messages: DiscordMessageRaw[];
  attachmentCount: number;
  error?: string;
}

interface ImportedLogItem {
  id: string;
  ticker: string;
  category: string;
  date: string;
  attachmentsCount: number;
  sourceFile: string;
}

function detectCategoryFromFile(
  fileName: string,
  channelName?: string
): TechnicalCategory {
  const combined = `${fileName} ${channelName ?? ""}`
    .toLowerCase()
    .replace(/ı/g, "i")
    .replace(/ğ/g, "g")
    .replace(/ü/g, "u")
    .replace(/ş/g, "s")
    .replace(/ö/g, "o")
    .replace(/ç/g, "c");

  if (
    combined.includes("btc") ||
    combined.includes("eth") ||
    combined.includes("bitcoin") ||
    combined.includes("ethereum") ||
    combined.includes("major")
  ) {
    return "BTC/ETH";
  }

  if (
    combined.includes("bist") ||
    combined.includes("borsa") ||
    combined.includes("xu100") ||
    combined.includes("viop") ||
    combined.includes("turk")
  ) {
    return "BIST";
  }

  if (
    combined.includes("stock") ||
    combined.includes("nasdaq") ||
    combined.includes("sp500") ||
    combined.includes("spx") ||
    combined.includes("nyse") ||
    combined.includes("abd") ||
    combined.includes("equit") ||
    combined.includes("hisse")
  ) {
    return "STOCKS";
  }

  if (
    combined.includes("commodit") ||
    combined.includes("emtia") ||
    combined.includes("gold") ||
    combined.includes("silver") ||
    combined.includes("xau") ||
    combined.includes("xag") ||
    combined.includes("oil") ||
    combined.includes("brent") ||
    combined.includes("altin") ||
    combined.includes("gumus") ||
    combined.includes("forex") ||
    combined.includes("fx")
  ) {
    return "COMMODITIES";
  }

  return "ALTCOINS";
}

export default function DiscordMigrationPage() {
  const fileInputRef = React.useRef<HTMLInputElement | null>(null);
  const [queuedFiles, setQueuedFiles] = React.useState<ParsedFileQueueItem[]>(
    []
  );
  const [isMigrating, setIsMigrating] = React.useState(false);
  const [isCompleted, setIsCompleted] = React.useState(false);

  // Progress states
  const [statusText, setStatusText] = React.useState<string>("");
  const [currentFileProgress, setCurrentFileProgress] = React.useState<{
    fileName: string;
    categoryLabel: string;
    current: number;
    total: number;
  } | null>(null);
  const [overallCurrent, setOverallCurrent] = React.useState(0);
  const [overallTotal, setOverallTotal] = React.useState(0);

  // Summary counters
  const [importedCount, setImportedCount] = React.useState(0);
  const [downloadedImagesCount, setDownloadedImagesCount] = React.useState(0);
  const [skippedEmptyCount, setSkippedEmptyCount] = React.useState(0);
  const [failedImagesCount, setFailedImagesCount] = React.useState(0);
  const [warnings, setWarnings] = React.useState<string[]>([]);
  const [importedLogs, setImportedLogs] = React.useState<ImportedLogItem[]>([]);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const fileList = e.target.files;
    if (!fileList || fileList.length === 0) return;

    const newItems: ParsedFileQueueItem[] = [];

    for (let i = 0; i < fileList.length; i++) {
      const file = fileList[i];
      try {
        const text = await file.text();
        const parsed = JSON.parse(text);
        const messages: DiscordMessageRaw[] = Array.isArray(parsed)
          ? parsed
          : Array.isArray(parsed?.messages)
          ? parsed.messages
          : [];

        const channelName =
          typeof parsed?.channel?.name === "string"
            ? parsed.channel.name
            : undefined;

        const category = detectCategoryFromFile(file.name, channelName);

        let attachmentCount = 0;
        for (const msg of messages) {
          if (Array.isArray(msg?.attachments)) {
            attachmentCount += msg.attachments.length;
          }
        }

        newItems.push({
          id: `${file.name}-${Date.now()}-${i}`,
          fileName: file.name,
          channelName,
          category,
          messages,
          attachmentCount,
        });
      } catch (err) {
        newItems.push({
          id: `${file.name}-${Date.now()}-${i}`,
          fileName: file.name,
          category: "ALTCOINS",
          messages: [],
          attachmentCount: 0,
          error:
            err instanceof Error
              ? `JSON okunamadı: ${err.message}`
              : "Geçersiz JSON formatı",
        });
      }
    }

    setQueuedFiles((prev) => [...prev, ...newItems]);
    setIsCompleted(false);
    e.target.value = "";
  };

  const handleCategoryChange = (
    itemId: string,
    newCategory: TechnicalCategory
  ) => {
    setQueuedFiles((prev) =>
      prev.map((item) =>
        item.id === itemId ? { ...item, category: newCategory } : item
      )
    );
  };

  const handleRemoveFile = (itemId: string) => {
    setQueuedFiles((prev) => prev.filter((item) => item.id !== itemId));
  };

  const handleStartMigration = async () => {
    const validFiles = queuedFiles.filter(
      (f) => !f.error && f.messages.length > 0
    );
    if (validFiles.length === 0) return;

    const totalMessagesAcrossAll = validFiles.reduce(
      (acc, f) => acc + f.messages.length,
      0
    );

    setIsMigrating(true);
    setIsCompleted(false);
    setOverallCurrent(0);
    setOverallTotal(totalMessagesAcrossAll);
    setImportedCount(0);
    setDownloadedImagesCount(0);
    setSkippedEmptyCount(0);
    setFailedImagesCount(0);
    setWarnings([]);
    setImportedLogs([]);

    let processedSoFar = 0;

    for (const fileItem of validFiles) {
      const catLabel = CATEGORY_LABELS[fileItem.category] || fileItem.category;
      const totalInFile = fileItem.messages.length;

      for (let idx = 0; idx < totalInFile; idx++) {
        const msg = fileItem.messages[idx];
        const currentMsgNum = idx + 1;

        setCurrentFileProgress({
          fileName: fileItem.fileName,
          categoryLabel: catLabel,
          current: currentMsgNum,
          total: totalInFile,
        });
        setStatusText(
          `${catLabel} (${fileItem.fileName}) verileri işleniyor... ${currentMsgNum}/${totalInFile} mesaj`
        );

        try {
          const response = await fetch("/api/migration", {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
            },
            body: JSON.stringify({
              fileName: fileItem.fileName,
              category: fileItem.category,
              channelName: fileItem.channelName,
              messages: [msg],
            }),
          });

          const result = await response.json();

          if (!response.ok) {
            setWarnings((prev) => [
              ...prev,
              `[${fileItem.fileName} #${currentMsgNum}] Hata: ${
                result?.error || "Sunucu hatası"
              }`,
            ]);
          } else {
            setImportedCount((prev) => prev + (result.importedCount || 0));
            setDownloadedImagesCount(
              (prev) => prev + (result.downloadedImagesCount || 0)
            );
            setSkippedEmptyCount(
              (prev) => prev + (result.skippedEmptyCount || 0)
            );
            setFailedImagesCount(
              (prev) => prev + (result.failedImagesCount || 0)
            );

            if (Array.isArray(result.warnings) && result.warnings.length > 0) {
              setWarnings((prev) => [...prev, ...result.warnings]);
            }

            if (
              Array.isArray(result.importedItems) &&
              result.importedItems.length > 0
            ) {
              const newLogEntries: ImportedLogItem[] = result.importedItems.map(
                (it: {
                  id: string;
                  ticker: string;
                  category: string;
                  date: string;
                  attachmentsCount: number;
                }) => ({
                  ...it,
                  sourceFile: fileItem.fileName,
                })
              );
              setImportedLogs((prev) => [...newLogEntries, ...prev]);
            }
          }
        } catch (err) {
          setWarnings((prev) => [
            ...prev,
            `[${fileItem.fileName} #${currentMsgNum}] Bağlantı hatası: ${
              err instanceof Error ? err.message : "Bilinmeyen hata"
            }`,
          ]);
        }

        processedSoFar++;
        setOverallCurrent(processedSoFar);
      }
    }

    setStatusText("Tüm Discord JSON dosyaları başarıyla içe aktarıldı!");
    setIsMigrating(false);
    setIsCompleted(true);
  };

  const overallPercent =
    overallTotal > 0 ? Math.round((overallCurrent / overallTotal) * 100) : 0;

  const currentFilePercent =
    currentFileProgress && currentFileProgress.total > 0
      ? Math.round(
          (currentFileProgress.current / currentFileProgress.total) * 100
        )
      : 0;

  const validFilesCount = queuedFiles.filter(
    (f) => !f.error && f.messages.length > 0
  ).length;

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100">
      {/* Top Header */}
      <header className="border-b border-slate-800/80 bg-slate-950/90 backdrop-blur">
        <div className="mx-auto flex max-w-5xl items-center justify-between px-6 py-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-lg border border-emerald-500/30 bg-emerald-500/10 text-emerald-400">
              <Database className="h-5 w-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-lg font-bold tracking-tight text-slate-100">
                  Discord Data Migration
                </h1>
                <Badge
                  variant="outline"
                  className="border-emerald-500/30 bg-emerald-500/10 text-[10px] text-emerald-300"
                >
                  ADMIN TOOL
                </Badge>
              </div>
              <p className="text-xs text-slate-400">
                HTF-analysis Discord kanallarından dışa aktarılan JSON
                kayıtlarını ve görselleri yerel veritabanına aktarır.
              </p>
            </div>
          </div>

          <Link href="/">
            <Button
              variant="outline"
              size="sm"
              className="gap-1.5 border-slate-700 bg-slate-900 text-slate-200 hover:bg-slate-800 hover:text-white"
            >
              <ArrowLeft className="h-4 w-4" />
              Ana Panele Dön
            </Button>
          </Link>
        </div>
      </header>

      <main className="mx-auto max-w-5xl space-y-6 px-6 py-8">
        {/* Step 1: File Upload Card */}
        <section className="rounded-xl border border-slate-800/90 bg-slate-900/50 p-6 shadow-lg">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="text-base font-semibold text-slate-100">
                1. Discord JSON Dosyalarını Seçin
              </h2>
              <p className="mt-1 text-xs text-slate-400">
                Birden fazla <code className="text-emerald-300">.json</code>{" "}
                dosyası seçebilirsiniz (Örn:{" "}
                <code className="text-slate-300">altcoin.json</code>,{" "}
                <code className="text-slate-300">btc-eth.json</code>,{" "}
                <code className="text-slate-300">bist.json</code>). Mesajlar{" "}
                <code className="text-emerald-300">TICKER - Analiz Metni</code>{" "}
                kuralına göre ayrıştırılır ve görseller{" "}
                <code className="text-emerald-300">
                  /public/uploads/discord/
                </code>{" "}
                klasörüne indirilir.
              </p>
            </div>

            <div className="flex shrink-0 items-center gap-2">
              <input
                ref={fileInputRef}
                type="file"
                multiple
                accept=".json,application/json"
                onChange={handleFileChange}
                className="hidden"
                disabled={isMigrating}
              />
              <Button
                type="button"
                variant="outline"
                disabled={isMigrating}
                onClick={() => fileInputRef.current?.click()}
                className="gap-2 border-emerald-500/40 bg-emerald-500/10 text-emerald-300 hover:bg-emerald-500/20 hover:text-emerald-200"
              >
                <FolderOpen className="h-4 w-4" />
                JSON Dosyaları Seç
              </Button>
            </div>
          </div>

          {/* Dropzone / Empty State */}
          {queuedFiles.length === 0 ? (
            <div
              onClick={() => !isMigrating && fileInputRef.current?.click()}
              className="mt-5 flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed border-slate-800 bg-slate-950/50 px-6 py-10 text-center transition hover:border-emerald-500/40 hover:bg-slate-900/40"
            >
              <Upload className="h-9 w-9 text-slate-500" />
              <p className="mt-3 text-sm font-medium text-slate-300">
                JSON dosyalarını seçmek için tıklayın (Çoklu seçim desteklenir)
              </p>
              <p className="mt-1 text-xs text-slate-500">
                DiscordChatExporter veya standart Discord mesaj dizisi içeren
                .json dosyaları
              </p>
            </div>
          ) : (
            <div className="mt-5 space-y-3">
              <div className="flex items-center justify-between text-xs text-slate-400">
                <span>Seçilen Dosyalar ({queuedFiles.length})</span>
                {!isMigrating && (
                  <button
                    type="button"
                    onClick={() => setQueuedFiles([])}
                    className="text-rose-400 hover:underline"
                  >
                    Listeyi Temizle
                  </button>
                )}
              </div>

              <div className="divide-y divide-slate-800/80 rounded-lg border border-slate-800 bg-slate-950/60">
                {queuedFiles.map((item) => (
                  <div
                    key={item.id}
                    className="flex flex-col gap-3 px-4 py-3 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="flex items-center gap-3">
                      <FileJson className="h-5 w-5 shrink-0 text-emerald-400" />
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="text-sm font-medium text-slate-200">
                            {item.fileName}
                          </span>
                          {item.channelName && (
                            <Badge
                              variant="outline"
                              className="border-slate-700 bg-slate-900 text-[10px] text-slate-400"
                            >
                              #{item.channelName}
                            </Badge>
                          )}
                        </div>
                        {item.error ? (
                          <p className="text-xs text-rose-400">{item.error}</p>
                        ) : (
                          <p className="text-xs text-slate-400">
                            <span className="font-semibold text-slate-200">
                              {item.messages.length}
                            </span>{" "}
                            mesaj •{" "}
                            <span className="font-semibold text-emerald-300">
                              {item.attachmentCount}
                            </span>{" "}
                            ek/görsel
                          </p>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center gap-3">
                      {!item.error && (
                        <div className="flex items-center gap-2">
                          <span className="text-xs text-slate-400">
                            Sekme Kategorisi:
                          </span>
                          <Select
                            disabled={isMigrating}
                            value={item.category}
                            onValueChange={(val) =>
                              handleCategoryChange(
                                item.id,
                                val as TechnicalCategory
                              )
                            }
                          >
                            <SelectTrigger className="h-8 w-36 border-slate-700 bg-slate-900 text-xs text-slate-200">
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent className="border-slate-800 bg-slate-900 text-slate-100">
                              {CATEGORIES.map((cat) => (
                                <SelectItem
                                  key={cat}
                                  value={cat}
                                  className="text-xs"
                                >
                                  {cat}
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                        </div>
                      )}

                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        disabled={isMigrating}
                        onClick={() => handleRemoveFile(item.id)}
                        className="h-8 w-8 text-slate-400 hover:bg-rose-500/10 hover:text-rose-400"
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </div>
                  </div>
                ))}
              </div>

              {/* Action Button */}
              <div className="flex items-center justify-end pt-2">
                <Button
                  type="button"
                  disabled={isMigrating || validFilesCount === 0}
                  onClick={handleStartMigration}
                  className="gap-2 bg-emerald-600 px-6 text-white hover:bg-emerald-500 disabled:opacity-50"
                >
                  {isMigrating ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      Migration Devam Ediyor...
                    </>
                  ) : (
                    <>
                      <Play className="h-4 w-4" />
                      Start Migration
                    </>
                  )}
                </Button>
              </div>
            </div>
          )}
        </section>

        {/* Step 2: Live Progress & Status Section */}
        {(isMigrating || isCompleted) && (
          <section className="space-y-5 rounded-xl border border-slate-800/90 bg-slate-900/50 p-6 shadow-lg">
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-center gap-2.5">
                {isMigrating ? (
                  <Loader2 className="h-5 w-5 animate-spin text-emerald-400" />
                ) : (
                  <CheckCircle2 className="h-5 w-5 text-emerald-400" />
                )}
                <h2 className="text-base font-semibold text-slate-100">
                  {statusText}
                </h2>
              </div>
              <span className="font-mono text-sm font-semibold text-emerald-300">
                {overallCurrent} / {overallTotal} Mesaj (%{overallPercent})
              </span>
            </div>

            {/* Primary Progress Bar */}
            <div className="space-y-1.5">
              <div className="h-3 w-full overflow-hidden rounded-full bg-slate-950 p-0.5 ring-1 ring-slate-800">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-emerald-500 to-emerald-500 transition-all duration-200"
                  style={{ width: `${overallPercent}%` }}
                />
              </div>

              {currentFileProgress && isMigrating && (
                <div className="flex items-center justify-between text-xs text-slate-400">
                  <span>
                    Aktif Dosya:{" "}
                    <strong className="text-slate-200">
                      {currentFileProgress.fileName}
                    </strong>{" "}
                    ({currentFileProgress.categoryLabel})
                  </span>
                  <span>
                    {currentFileProgress.current}/{currentFileProgress.total} (%
                    {currentFilePercent})
                  </span>
                </div>
              )}
            </div>

            {/* Live Counters Grid */}
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <div className="rounded-lg border border-slate-800 bg-slate-950/70 p-3.5">
                <span className="text-xs text-slate-400">
                  Kaydedilen Analiz
                </span>
                <p className="mt-1 font-mono text-xl font-bold text-emerald-400">
                  {importedCount}
                </p>
              </div>
              <div className="rounded-lg border border-slate-800 bg-slate-950/70 p-3.5">
                <span className="text-xs text-slate-400">İndirilen Görsel</span>
                <p className="mt-1 font-mono text-xl font-bold text-emerald-400">
                  {downloadedImagesCount}
                </p>
              </div>
              <div className="rounded-lg border border-slate-800 bg-slate-950/70 p-3.5">
                <span className="text-xs text-slate-400">
                  Atlanan Boş Mesaj
                </span>
                <p className="mt-1 font-mono text-xl font-bold text-slate-300">
                  {skippedEmptyCount}
                </p>
              </div>
              <div className="rounded-lg border border-slate-800 bg-slate-950/70 p-3.5">
                <span className="text-xs text-slate-400">
                  İndirilemeyen Görsel
                </span>
                <p className="mt-1 font-mono text-xl font-bold text-amber-400">
                  {failedImagesCount}
                </p>
              </div>
            </div>

            {/* Warnings if any */}
            {warnings.length > 0 && (
              <div className="rounded-lg border border-amber-500/30 bg-amber-500/10 p-4">
                <div className="flex items-center gap-2 text-xs font-semibold text-amber-300">
                  <AlertTriangle className="h-4 w-4" />
                  Uyarılar ({warnings.length})
                </div>
                <ul className="mt-2 max-h-36 space-y-1 overflow-y-auto font-mono text-xs text-amber-200/90">
                  {warnings.map((w, i) => (
                    <li key={i}>• {w}</li>
                  ))}
                </ul>
              </div>
            )}

            {/* Recently Imported Preview Table */}
            {importedLogs.length > 0 && (
              <div className="space-y-2">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                  Son Aktarılan Kayıtlar ({importedLogs.length})
                </h3>
                <div className="max-h-64 overflow-y-auto rounded-lg border border-slate-800 bg-slate-950/80">
                  <table className="w-full text-left text-xs">
                    <thead className="sticky top-0 border-b border-slate-800 bg-slate-900 text-slate-400">
                      <tr>
                        <th className="px-3 py-2">Ticker</th>
                        <th className="px-3 py-2">Kategori</th>
                        <th className="px-3 py-2">Tarih</th>
                        <th className="px-3 py-2">Görsel</th>
                        <th className="px-3 py-2">Kaynak Dosya</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-800/60">
                      {importedLogs.slice(0, 50).map((log) => (
                        <tr key={log.id} className="hover:bg-slate-900/40">
                          <td className="px-3 py-2 font-mono font-bold text-slate-100">
                            {log.ticker}
                          </td>
                          <td className="px-3 py-2">
                            <Badge
                              variant="outline"
                              className="border-slate-700 bg-slate-900 text-[10px] text-slate-300"
                            >
                              {log.category}
                            </Badge>
                          </td>
                          <td className="px-3 py-2 font-mono text-slate-400">
                            {new Date(log.date).toLocaleDateString("tr-TR")}
                          </td>
                          <td className="px-3 py-2">
                            <span className="inline-flex items-center gap-1 text-emerald-300">
                              <ImageIcon className="h-3.5 w-3.5" />
                              {log.attachmentsCount}
                            </span>
                          </td>
                          <td className="px-3 py-2 text-slate-400">
                            {log.sourceFile}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {isCompleted && (
              <div className="flex items-center justify-end border-t border-slate-800 pt-4">
                <Link href="/">
                  <Button className="gap-2 bg-emerald-600 text-white hover:bg-emerald-500">
                    Tabloda Görüntüle (Ana Sayfa)
                  </Button>
                </Link>
              </div>
            )}
          </section>
        )}
      </main>
    </div>
  );
}
