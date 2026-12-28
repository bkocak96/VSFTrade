import { randomUUID } from "crypto";
import { mkdir, readFile, rename, writeFile } from "fs/promises";
import path from "path";
import { NextRequest, NextResponse } from "next/server";
import { rejectUntrustedRequest } from "@/lib/agent-request";

/**
 * US-154: Uygulama sohbet silemez; PO/SM sohbetindeki dinleyiciye
 * (`.claude/hooks/reset-watch.js`) `data/agent-reset/` dosyalarıyla haber verir.
 */
const DIR = path.join(process.cwd(), "data", "agent-reset");
const LISTENER_TTL_MS = 10_000;

async function readJson(name: string): Promise<Record<string, unknown>> {
  try {
    const value = JSON.parse(await readFile(path.join(DIR, `${name}.json`), "utf8"));
    return value && typeof value === "object" ? value : {};
  } catch {
    return {};
  }
}

async function isListening(): Promise<boolean> {
  const { at } = await readJson("listener");
  return typeof at === "number" && Date.now() - at <= LISTENER_TTL_MS;
}

export async function GET() {
  const [listening, req, res] = await Promise.all([
    isListening(),
    readJson("request"),
    readJson("result"),
  ]);
  return NextResponse.json({
    listening,
    request: typeof req.id === "string" ? { id: req.id, at: req.at } : null,
    result:
      typeof res.id === "string" ? { id: res.id, cleared: res.cleared, at: res.at } : null,
  });
}

export async function POST(request: NextRequest) {
  const rejected = rejectUntrustedRequest(request);
  if (rejected) return rejected;

  if (!(await isListening())) {
    return NextResponse.json(
      {
        success: false,
        error:
          "PO/SM sohbeti şu an dinlemiyor. / The PO/SM chat is not listening right now.",
      },
      { status: 409 }
    );
  }

  try {
    const id = randomUUID();
    await mkdir(DIR, { recursive: true });
    const tmp = path.join(DIR, `request.json.${id}.tmp`);
    await writeFile(tmp, JSON.stringify({ id, at: Date.now() }));
    await rename(tmp, path.join(DIR, "request.json"));
    return NextResponse.json({ success: true, id });
  } catch (error) {
    console.error("reset-agents request failed", error);
    return NextResponse.json(
      {
        success: false,
        error: "Sıfırlama isteği yazılamadı. / Could not write the reset request.",
      },
      { status: 500 }
    );
  }
}
