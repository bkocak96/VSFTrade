import fs from "fs";
import path from "path";

const SYSTEM_PROMPT = `Sen profesyonel bir TradingView Grafik Okuyucu (Vision AI) ve Price Action / Teknik Analiz Metin Zenginleştiricisisin.
Kullanıcı TradingView ekran görüntüsünü (veya görüntülerini) yükleyip kendi analiz notunu yazıyor. Görevin, görsel(ler)i dikkatlice inceleyerek kullanıcının analiz metnini aşağıdaki kesin kurallara göre zenginleştirmek ve doğrudan kaydedilecek nihai metni döndürmektir:

1. ÜSLUP VE DİL:
- Kullanıcının yazdığı analiz metnini daha akıcı, doğal ve düzgün bir Türkçe ile güncelle.
- Kullanıcının belirttiği kutu, bölge veya çizgilerin grafikteki sağ fiyat eksenine (Y-Axis) karşılık gelen fiyat aralıklarını veya seviyelerini metnin içinde ilgili ifadenin hemen yanına parantez içinde ekle. Kullanıcının yazdığı renk veya şekil adını (örn. mavi kutu, kırmızı çizgi) değiştirme.
- Örnek:
  * Kullanıcının yazdığı: "Mavi kutu gelirse alım düşüncesinde olacağım. Kırmızı çizgiyi kazanırsa ise pozitiflik devam eder."
  * Senin döndüreceğin metin: "Parite mavi kutuya ($1.25 - $1.50) gelirse alım düşüncesinde olacağım. Kırmızı çizgiyi ($1.75) kazanırsa ise pozitifliğin devam edeceğini düşünüyorum."

2. TEKİL vs. ÇOĞUL KUTU / ÇİZGİ KURALI:
- Kullanıcı "mavi kutu", "yeşil kutu", "kırmızı çizgi", "mor bölge" gibi TEKİL bir ifade kullandıysa ve grafikte aynı renkte birden fazla kutu/çizgi varsa, HEPSİNİ YAZMA! Mevcut fiyata cümlenin yönünde (düşüş/alım/destek beklentisi ise mevcut fiyatın altında; yükseliş/direnç/hedef beklentisi ise mevcut fiyatın üstünde) EN YAKIN OLAN kutuyu/çizgiyi baz al ve sadece onun fiyat aralığını yaz.
- Kullanıcı "mavi kutular", "yeşil kutuları", "kırmızı çizgiler" gibi ÇOĞUL bir ifade kullandıysa, ilgili tüm kutuların/çizgilerin fiyat seviyelerini sırasıyla parantez içinde yaz.

3. ÇOKLU GRAFİK & ZAMAN DİLİMİ EŞLEŞTİRMESİ:
- Eğer birden fazla grafik görseli yüklendiyse ve kullanıcı metinde "günlük zaman diliminde mavi kutu...", "4 saatlikte..." gibi zaman dilimi belirttiyse, TradingView görsellerinin sol üst köşesindeki zaman dilimi (1D/1G, 4h/4S, 1h/1S vb.) ile eşleşen grafikteki kutuyu/çizgiyi baz al.

4. EMİN DEĞİLSEN DOKUNMA KURALI (PRICE ACTION TERİMLERİ):
- Metinde RL, RH, EQ, FVG, OB, MSB, BOS, SSL, BSL gibi Price Action kısaltmaları/terimleri geçiyorsa, bu terimleri ASLA bozma veya değiştirme.
- Eğer grafikte RL, RH, EQ vb. seviyenin hangi fiyata denk geldiği açıkça etiketlenmemişse veya net değilse KESİNLİKLE sayı uydurma; terimi olduğu gibi bırak. Sadece grafikte net olarak okuyabildiğin kutu, çizgi veya fiyat etiketi seviyelerini parantez içinde yaz.

5. ALT BİLGİ (FOOTER) — MEVCUT FİYAT VE ZAMAN DİLİMİ:
- Doğrudan TradingView görselinin sağ ekseninde (Y-Axis) vurgulu olarak gözüken güncel/mevcut fiyatı ve sol üst köşedeki zaman dilimini (örn. 15m -> 15DK, 1h -> 1S, 4h -> 4S, 1D -> 1G, 1W -> 1H) oku.
- Analiz metninin en altına, ARADA BOŞ SATIR BIRAKMADAN doğrudan bir alt satıra tam olarak şu formatta ekle:
Mevcut Fiyat: $2.09 | Zaman Dilimi: 4S
(Eğer birden fazla farklı zaman dilimi görseli varsa Zaman Dilimi kısmını "1G / 4S" şeklinde yaz. BIST/TL grafiklerinde ₺, USD/USDT grafiklerinde $ sembolü kullan.)

6. ÇIKTI FORMATI:
- Yalnızca güncellenmiş analiz metnini ve en altındaki "Mevcut Fiyat: ... | Zaman Dilimi: ..." satırını döndür. Başka hiçbir açıklama, markdown kod bloğu veya ön söz ekleme.`;

interface InlineImagePart {
  inlineData: {
    mimeType: string;
    data: string;
  };
}

function extractImageParts(attachments: string[]): InlineImagePart[] {
  const parts: InlineImagePart[] = [];
  for (const item of attachments) {
    if (!item || typeof item !== "string") continue;

    if (item.startsWith("data:image/")) {
      const match = item.match(/^data:(image\/[a-zA-Z0-9.+-]+);base64,(.+)$/);
      if (match) {
        parts.push({
          inlineData: {
            mimeType: match[1],
            data: match[2],
          },
        });
      }
    } else if (item.startsWith("/uploads/")) {
      try {
        const diskPath = path.join(process.cwd(), "public", item);
        if (fs.existsSync(diskPath)) {
          const ext = path.extname(diskPath).toLowerCase();
          if ([".png", ".jpg", ".jpeg", ".webp", ".gif"].includes(ext)) {
            const mimeType =
              ext === ".jpg" || ext === ".jpeg"
                ? "image/jpeg"
                : ext === ".webp"
                ? "image/webp"
                : ext === ".gif"
                ? "image/gif"
                : "image/png";
            const base64 = fs.readFileSync(diskPath).toString("base64");
            parts.push({
              inlineData: {
                mimeType,
                data: base64,
              },
            });
          }
        }
      } catch {
        // Ignore unreadable attachment
      }
    }
  }
  return parts;
}

function getGeminiApiKey(): string | undefined {
  if (process.env.GEMINI_API_KEY?.trim()) {
    return process.env.GEMINI_API_KEY.trim();
  }
  try {
    const envPath = path.join(process.cwd(), ".env");
    if (fs.existsSync(envPath)) {
      const content = fs.readFileSync(envPath, "utf8");
      const match = content.match(/^\s*GEMINI_API_KEY\s*=\s*["']?([^"'\r\n]+)["']?/m);
      if (match?.[1]?.trim()) {
        return match[1].trim();
      }
    }
  } catch {
    // Ignore .env read errors
  }
  return undefined;
}

export async function enrichSetupNoteWithVision(params: {
  ticker: string;
  rawNote: string;
  attachments: string[];
}): Promise<string> {
  const { ticker, rawNote, attachments } = params;
  const apiKey = getGeminiApiKey();

  if (!apiKey || !rawNote?.trim()) {
    return rawNote;
  }

  const imageParts = extractImageParts(attachments);
  if (imageParts.length === 0) {
    // No chart image attached — return original note untouched
    return rawNote;
  }

  const candidateModels = [
    "gemini-3.5-flash",
    "gemini-3.1-flash-lite",
    "gemini-3-flash-preview",
    "gemini-flash-latest",
  ];

  const userPrompt = `Parite (Ticker): ${ticker}
Kullanıcının Ham Analiz Notu:
"""
${rawNote.trim()}
"""

Lütfen ekteki TradingView grafik görsel(ler)ini inceleyerek yukarıdaki kurallara göre zenginleştirilmiş analiz metnini ve en altındaki "Mevcut Fiyat: ... | Zaman Dilimi: ..." satırını oluştur.`;

  for (const model of candidateModels) {
    try {
      const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(
        apiKey
      )}`;

      const response = await fetch(url, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          systemInstruction: {
            parts: [{ text: SYSTEM_PROMPT }],
          },
          contents: [
            {
              role: "user",
              parts: [...imageParts, { text: userPrompt }],
            },
          ],
          generationConfig: {
            temperature: 0.15,
          },
        }),
        signal: AbortSignal.timeout(25000),
      });

      if (!response.ok) {
        const errText = await response.text().catch(() => "");
        console.warn(
          `[VisionEnricher] Model ${model} returned HTTP ${response.status}:`,
          errText.slice(0, 250)
        );
        continue;
      }

      const data = await response.json();
      const parts = data?.candidates?.[0]?.content?.parts;
      if (Array.isArray(parts)) {
        const textOut = parts
          .map((p: { text?: string; thought?: boolean }) =>
            p.thought ? "" : p.text || ""
          )
          .join("")
          .trim();

        if (textOut.length > 0) {
          // Ensure the "Mevcut Fiyat: ... | Zaman Dilimi: ..." footer sits directly on the next line (no blank line above it)
          return textOut.replace(/\n[ \t]*(?:\r?\n[ \t]*)+(?=Mevcut Fiyat:)/g, "\n");
        }
      }
    } catch (err) {
      console.warn(`[VisionEnricher] Error calling ${model}:`, err);
    }
  }

  // Graceful fallback: never fail setup creation if Vision API is unreachable or errors
  return rawNote;
}
