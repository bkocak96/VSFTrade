import fs from "fs";
import path from "path";

export function getPublicScriptsDir(): string {
  return path.join(process.cwd(), "public", "uploads", "scripts");
}

export function getPineRefsDir(): string {
  return path.join(
    process.cwd(),
    ".agents",
    "skills",
    "role-pinescript",
    "references"
  );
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

/**
 * Builds a clean, deterministic, filesystem-safe `.pine` filename from a script title.
 * Examples:
 * - "VSF — All-in-One Price Action Suite" -> "VSF_All-in-One_Price_Action_Suite.pine"
 * - "VSF — Master Support & Resistance Zones" -> "VSF_Master_Support_Resistance_Zones.pine"
 * - "VSF — HTF Key Zones [OB · IC · S/R]" -> "VSF_HTF_Key_Zones_OB_IC_SR.pine"
 */
export function buildSafePineFilename(
  title: string,
  id?: string,
  usedFilenames?: Set<string>
): string {
  let cleaned = transliterateTurkish(String(title || "").trim()).replace(
    /\.pine$/i,
    ""
  );

  // Remove slashes directly so "S/R" becomes "SR" while "YO / PYO" keeps spaces -> "YO_PYO"
  cleaned = cleaned.replace(/\//g, "");

  // Replace unicode dashes and non-alphanumeric chars (keeping intra-word hyphens) with "_"
  cleaned = cleaned
    .replace(/[—–]/g, "_")
    .replace(/\s+-\s+/g, "_")
    .replace(/[^a-zA-Z0-9-]+/g, "_")
    .replace(/_+-+|-+_+/g, "_")
    .replace(/_+/g, "_")
    .replace(/^[_-]+|[_-]+$/g, "");

  if (!cleaned) {
    cleaned = "VSF_Script";
  }

  // Normalize leading "vsf_" / "vsf" casing to "VSF_"
  if (/^vsf_/i.test(cleaned)) {
    cleaned = `VSF_${cleaned.slice(4)}`;
  } else if (/^vsf$/i.test(cleaned)) {
    cleaned = "VSF_Script";
  }

  let candidate = `${cleaned}.pine`;

  if (usedFilenames && usedFilenames.has(candidate.toLowerCase())) {
    const rawId = String(id || "")
      .replace(/[^a-zA-Z0-9]/g, "")
      .slice(0, 4);
    const suffix = rawId || Math.random().toString(36).slice(2, 6);
    candidate = `${cleaned}_${suffix}.pine`;

    let counter = 2;
    while (usedFilenames.has(candidate.toLowerCase())) {
      candidate = `${cleaned}_${suffix}_${counter}.pine`;
      counter += 1;
    }
  }

  return candidate;
}

function ensureDir(dirPath: string): void {
  if (!fs.existsSync(dirPath)) {
    fs.mkdirSync(dirPath, { recursive: true });
  }
}

/**
 * Writes the `.pine` script content (UTF-8) to both `public/uploads/scripts/`
 * and `.agents/skills/role-pinescript/references/`, returning the public `fileUrl`.
 */
export function writePineToDiskAndRefs(filename: string, code: string): string {
  const safeBase = path.basename(filename);
  if (!safeBase.toLowerCase().endsWith(".pine")) {
    throw new Error(`Invalid .pine filename: ${filename}`);
  }

  const publicDir = getPublicScriptsDir();
  const refsDir = getPineRefsDir();
  ensureDir(publicDir);
  ensureDir(refsDir);

  const buf = Buffer.from(code, "utf8");
  fs.writeFileSync(path.join(publicDir, safeBase), buf);
  fs.writeFileSync(path.join(refsDir, safeBase), buf);

  return `/uploads/scripts/${safeBase}`;
}

/**
 * Removes a `.pine` file from both `public/uploads/scripts/` and
 * `.agents/skills/role-pinescript/references/`. Never touches image attachments.
 */
export function removePineFromDiskAndRefs(
  fileUrl: string | null | undefined
): void {
  if (!fileUrl) return;
  const safeBase = path.basename(String(fileUrl).trim());
  if (!safeBase || !safeBase.toLowerCase().endsWith(".pine")) return;

  const targets = [
    path.join(getPublicScriptsDir(), safeBase),
    path.join(getPineRefsDir(), safeBase),
  ];

  for (const targetPath of targets) {
    try {
      if (fs.existsSync(targetPath)) {
        fs.unlinkSync(targetPath);
      }
    } catch (err) {
      console.warn(`removePineFromDiskAndRefs warning (${targetPath}):`, err);
    }
  }
}
