import { constants } from "fs";
import { open, realpath, type FileHandle } from "fs/promises";
import path from "path";
import type { NextRequest } from "next/server";

/**
 * US-205: `next start`, `public/` klasörünü yalnızca açılışta tarar. Açılışta bilinen dosyaları yine
 * Next sunar; bu rota yalnızca sonradan yazılan `/uploads/...` dosyalarını diskten okur.
 */

// Listede olmayan her tür (html, svg, js, ts, pine...) indirilir, aynı kökende çalıştırılmaz
const TYPES: Record<string, string> = {
  png: "image/png",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  webp: "image/webp",
  gif: "image/gif",
  avif: "image/avif",
  bmp: "image/bmp",
  ico: "image/x-icon",
  pdf: "application/pdf",
  mp4: "video/mp4",
  m4v: "video/x-m4v",
  webm: "video/webm",
  mov: "video/quicktime",
  mkv: "video/x-matroska",
  avi: "video/x-msvideo",
  mp3: "audio/mpeg",
  m4a: "audio/mp4",
  wav: "audio/wav",
  txt: "text/plain; charset=utf-8",
  csv: "text/csv; charset=utf-8",
  zip: "application/zip",
  doc: "application/msword",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  xls: "application/vnd.ms-excel",
  xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  ppt: "application/vnd.ms-powerpoint",
  pptx: "application/vnd.openxmlformats-officedocument.presentationml.presentation",
};

const CHUNK = 64 * 1024;

const notFound = () =>
  new Response("Not Found", {
    status: 404,
    headers: { "Content-Type": "text/plain; charset=utf-8", "X-Content-Type-Options": "nosniff" },
  });

/** `public/uploads` içindeki normal dosyayı açar; yol kaçışı, gizli dosya ve klasör için `null`. */
async function openUpload(pathname: string) {
  try {
    const segments = pathname.split("/").slice(2).map(decodeURIComponent);
    if (!segments.length || segments.some((s) => !s || s.startsWith(".") || /[/\\\0]/.test(s))) return null;

    const root = await realpath(path.join(/*turbopackIgnore: true*/ process.cwd(), "public", "uploads"));
    const file = await realpath(path.join(root, ...segments));
    if (!file.startsWith(root + path.sep)) return null;

    const handle = await open(file, constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK);
    const stat = await handle.stat();
    if (!stat.isFile()) {
      await handle.close();
      return null;
    }
    return { handle, stat, ext: path.extname(file).slice(1).toLowerCase() };
  } catch {
    return null;
  }
}

/** Tek aralık; geçersiz veya çoklu aralıkta `null` (tam dosya), karşılanamazsa `"unsatisfiable"`. */
function parseRange(header: string | null, size: number) {
  const match = header?.match(/^bytes=(\d*)-(\d*)$/);
  if (!match || (!match[1] && !match[2])) return null;
  const start = match[1] ? Number(match[1]) : Math.max(size - Number(match[2]), 0);
  const end = match[1] && match[2] ? Math.min(Number(match[2]), size - 1) : size - 1;
  if (match[1] && match[2] && Number(match[2]) < start) return null;
  return start > end ? ("unsatisfiable" as const) : { start, end };
}

/** Dosyayı parça parça akıtır; büyük dosya belleğe tümden alınmaz. */
function fileStream(handle: FileHandle, start: number, end: number) {
  let position = start;
  return new ReadableStream<Uint8Array>({
    async pull(controller) {
      try {
        const buffer = new Uint8Array(Math.min(CHUNK, end - position + 1));
        const { bytesRead } = await handle.read(buffer, 0, buffer.length, position);
        if (bytesRead) controller.enqueue(buffer.subarray(0, bytesRead));
        position += bytesRead;
        if (!bytesRead || position > end) {
          await handle.close();
          controller.close();
        }
      } catch (error) {
        await handle.close().catch(() => {});
        controller.error(error);
      }
    },
    async cancel() {
      await handle.close().catch(() => {});
    },
  });
}

async function serve(request: NextRequest, withBody: boolean) {
  const { pathname } = request.nextUrl;
  const found = await openUpload(pathname);
  if (!found) return notFound();

  const { handle, stat, ext } = found;
  const { size } = stat;
  const etag = `W/"${size.toString(16)}-${stat.mtime.getTime().toString(16)}"`;
  const modified = stat.mtime.toUTCString();
  const headers = new Headers({
    "Content-Type": TYPES[ext] ?? "application/octet-stream",
    "X-Content-Type-Options": "nosniff",
    "Cache-Control": "public, max-age=0",
    "Accept-Ranges": "bytes",
    "Last-Modified": modified,
    ETag: etag,
  });
  if (!TYPES[ext]) headers.set("Content-Disposition", "attachment");

  const noneMatch = request.headers.get("if-none-match");
  const since = request.headers.get("if-modified-since");
  const fresh = noneMatch
    ? noneMatch.split(",").some((tag) => tag.trim() === etag || tag.trim() === "*")
    : since !== null && Date.parse(modified) <= Date.parse(since);
  if (fresh) {
    await handle.close();
    return new Response(null, { status: 304, headers });
  }

  const ifRange = request.headers.get("if-range");
  const range = !ifRange || ifRange === etag || ifRange === modified
    ? parseRange(request.headers.get("range"), size)
    : null;
  if (range === "unsatisfiable") {
    await handle.close();
    headers.set("Content-Range", `bytes */${size}`);
    return new Response(null, { status: 416, headers });
  }

  const start = range?.start ?? 0;
  const end = range?.end ?? size - 1;
  if (range) headers.set("Content-Range", `bytes ${start}-${end}/${size}`);
  headers.set("Content-Length", String(end - start + 1));

  const status = range ? 206 : 200;
  if (!withBody || size === 0) {
    await handle.close();
    return new Response(null, { status, headers });
  }
  return new Response(fileStream(handle, start, end), { status, headers });
}

export async function GET(request: NextRequest) {
  return serve(request, true);
}

export async function HEAD(request: NextRequest) {
  return serve(request, false);
}
