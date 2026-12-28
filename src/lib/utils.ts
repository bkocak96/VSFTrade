export { cn } from "cn";

export type AttachmentType = "IMG" | "PDF" | "DOCX" | "TXT";

export interface ParsedAttachment {
  id: string;
  title: string;
  type: AttachmentType;
  url: string;
}

/**
 * Returns today's local date in "YYYY-MM-DD" format without UTC shift.
 */
export function getLocalTodayInputValue(): string {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

/**
 * Parses a date string ("YYYY-MM-DD", ISO string, or "DD.MM.YYYY") in local time without timezone shift
 * and returns a formatted "DD.MM.YYYY" string.
 */
export function formatLocalDate(dateStr: string | Date): string {
  if (!dateStr) return "";

  if (dateStr instanceof Date) {
    const dd = String(dateStr.getDate()).padStart(2, "0");
    const mm = String(dateStr.getMonth() + 1).padStart(2, "0");
    const yyyy = dateStr.getFullYear();
    return `${dd}.${mm}.${yyyy}`;
  }

  if (/^\d{2}\.\d{2}\.\d{4}$/.test(dateStr)) {
    return dateStr;
  }

  if (/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) {
    const [year, month, day] = dateStr.split("-").map(Number);
    const localDate = new Date(year, month - 1, day);
    const dd = String(localDate.getDate()).padStart(2, "0");
    const mm = String(localDate.getMonth() + 1).padStart(2, "0");
    const yyyy = localDate.getFullYear();
    return `${dd}.${mm}.${yyyy}`;
  }

  // If ISO string like "2026-10-15T..." extract YYYY-MM-DD part to avoid timezone shift
  const isoMatch = dateStr.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (isoMatch) {
    const [, yyyy, mm, dd] = isoMatch;
    return `${dd}.${mm}.${yyyy}`;
  }

  const parsed = new Date(dateStr);
  if (!Number.isNaN(parsed.getTime())) {
    const dd = String(parsed.getDate()).padStart(2, "0");
    const mm = String(parsed.getMonth() + 1).padStart(2, "0");
    const yyyy = parsed.getFullYear();
    return `${dd}.${mm}.${yyyy}`;
  }

  return dateStr;
}

/**
 * Converts a FileList, File[], or single File to an array of data URLs (base64)
 * so files (uploaded or pasted from clipboard) can be stored in Prisma String[] or String fields.
 */
export async function filesToDataUrls(files: unknown): Promise<string[]> {
  if (!files) return [];

  let fileArray: File[] = [];

  if (typeof File !== "undefined" && files instanceof File) {
    fileArray = [files];
  } else if (Array.isArray(files)) {
    fileArray = files.filter(
      (item): item is File => typeof File !== "undefined" && item instanceof File
    );
  } else if (typeof FileList !== "undefined" && files instanceof FileList) {
    fileArray = Array.from(files);
  }

  if (fileArray.length === 0) return [];

  const promises = fileArray.map(
    (file) =>
      new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => {
          resolve(typeof reader.result === "string" ? reader.result : "");
        };
        reader.onerror = (err) => reject(err);
        reader.readAsDataURL(file);
      })
  );

  return Promise.all(promises);
}

/**
 * Extracts image/file objects from a ClipboardEvent's clipboardData.
 */
export function extractClipboardFiles(
  clipboardData: DataTransfer | null
): File[] {
  if (!clipboardData) return [];

  const extracted: File[] = [];
  const items = clipboardData.items;

  if (items && items.length > 0) {
    for (let i = 0; i < items.length; i++) {
      const item = items[i];
      if (item.kind === "file") {
        const blob = item.getAsFile();
        if (blob) {
          const ext = blob.type.split("/")[1] || "png";
          const timestamp = new Date()
            .toTimeString()
            .slice(0, 8)
            .replace(/:/g, "-");
          const fileName =
            blob.name && blob.name !== "image.png"
              ? blob.name
              : `pasted-chart-${timestamp}-${i + 1}.${ext}`;
          const namedFile = new File([blob], fileName, { type: blob.type });
          extracted.push(namedFile);
        }
      }
    }
  } else if (clipboardData.files && clipboardData.files.length > 0) {
    return Array.from(clipboardData.files);
  }

  return extracted;
}

/**
 * Infers attachment metadata (type, title, url) from a URL or Data URL string stored in Prisma `String[]`.
 */
export function parseAttachmentUrl(
  rawUrl: string,
  index: number
): ParsedAttachment {
  const lower = rawUrl.toLowerCase();
  let type: AttachmentType = "IMG";
  let title = `Attachment #${index + 1}`;

  if (lower.startsWith("data:application/pdf") || lower.includes(".pdf")) {
    type = "PDF";
    title = `Document_${index + 1}.pdf`;
  } else if (
    lower.startsWith(
      "data:application/vnd.openxmlformats-officedocument.wordprocessingml.document"
    ) ||
    lower.startsWith("data:application/msword") ||
    lower.includes(".docx") ||
    lower.includes(".doc")
  ) {
    type = "DOCX";
    title = `Notes_${index + 1}.docx`;
  } else {
    type = "IMG";
    title = `Chart_${index + 1}.png`;
  }

  if (!rawUrl.startsWith("data:")) {
    try {
      const urlObj = new URL(rawUrl, "http://localhost");
      const base = urlObj.pathname.split("/").pop();
      if (base && base.length > 2) {
        title = decodeURIComponent(base);
      }
    } catch {
      // keep default title
    }
  }

  return {
    id: `att-${index}`,
    title,
    type,
    url: rawUrl,
  };
}
