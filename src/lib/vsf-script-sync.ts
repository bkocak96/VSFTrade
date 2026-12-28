import fs from "fs";
import path from "path";

export function getPublicVsfScriptsDir(): string {
  return path.join(process.cwd(), "public", "uploads", "vsf-scripts");
}

const TURKISH_CHAR_MAP: Record<string, string> = {
  ç: "c",
  Ç: "C",
  ğ: "g",
  Ğ: "G",
  ı: "i",
  İ: "I",
  ö: "o",
  Ö: "O",
  ş: "s",
  Ş: "S",
  ü: "u",
  Ü: "U",
};

function transliterateTurkish(input: string): string {
  return input.replace(/[çÇğĞıİöÖşŞüÜ]/g, (ch) => TURKISH_CHAR_MAP[ch] ?? ch);
}

export function getVsfScriptExt(language?: string | null): ".ts" | ".js" {
  const norm = String(language || "typescript").toLowerCase().trim();
  return norm === "javascript" || norm === "js" ? ".js" : ".ts";
}

/**
 * Builds a clean, deterministic, filesystem-safe `.ts` / `.js` filename
 * in the isolated `public/uploads/vsf-scripts/` directory.
 */
export function buildSafeVsfScriptFilename(
  title: string,
  language?: string | null,
  id?: string,
  usedFilenames?: Set<string>
): string {
  const ext = getVsfScriptExt(language);
  let cleaned = transliterateTurkish(String(title || "").trim()).replace(
    /\.(ts|tsx|js|jsx)$/i,
    ""
  );

  cleaned = cleaned.replace(/\//g, "");
  cleaned = cleaned
    .replace(/[—–]/g, "_")
    .replace(/\s+-\s+/g, "_")
    .replace(/[^a-zA-Z0-9-]+/g, "_")
    .replace(/_+-+|-+_+/g, "_")
    .replace(/_+/g, "_")
    .replace(/^[_-]+|[_-]+$/g, "");

  if (!cleaned) {
    cleaned = "VSF_Engine_Script";
  }

  if (/^vsf_/i.test(cleaned)) {
    cleaned = `VSF_${cleaned.slice(4)}`;
  } else if (/^vsf$/i.test(cleaned)) {
    cleaned = "VSF_Engine_Script";
  }

  let candidate = `${cleaned}${ext}`;

  if (usedFilenames && usedFilenames.has(candidate.toLowerCase())) {
    const rawId = String(id || "")
      .replace(/[^a-zA-Z0-9]/g, "")
      .slice(0, 4);
    const suffix = rawId || Math.random().toString(36).slice(2, 6);
    candidate = `${cleaned}_${suffix}${ext}`;

    let counter = 2;
    while (usedFilenames.has(candidate.toLowerCase())) {
      candidate = `${cleaned}_${suffix}_${counter}${ext}`;
      counter += 1;
    }
  }

  return candidate;
}

/**
 * Writes a VSF Engine Script to `public/uploads/vsf-scripts/` (completely
 * isolated from TradingView `.pine` scripts) and returns its public `fileUrl`.
 */
export function writeVsfScriptToDisk(filename: string, code: string): string {
  const safeBase = path.basename(filename);
  if (!/\.(ts|js)$/i.test(safeBase)) {
    throw new Error(`Invalid VSF Engine script filename: ${filename}`);
  }

  const publicDir = getPublicVsfScriptsDir();
  if (!fs.existsSync(publicDir)) {
    fs.mkdirSync(publicDir, { recursive: true });
  }

  fs.writeFileSync(path.join(publicDir, safeBase), Buffer.from(code, "utf8"));
  return `/uploads/vsf-scripts/${safeBase}`;
}

/**
 * Removes a `.ts` / `.js` script file from `public/uploads/vsf-scripts/`.
 * Never touches TradingView scripts or image attachments.
 */
export function removeVsfScriptFromDisk(
  fileUrl: string | null | undefined
): void {
  if (!fileUrl) return;
  const safeBase = path.basename(String(fileUrl).trim());
  if (!safeBase || !/\.(ts|js)$/i.test(safeBase)) return;

  const targetPath = path.join(getPublicVsfScriptsDir(), safeBase);
  try {
    if (fs.existsSync(targetPath)) {
      fs.unlinkSync(targetPath);
    }
  } catch (err) {
    console.warn(`removeVsfScriptFromDisk warning (${targetPath}):`, err);
  }
}
