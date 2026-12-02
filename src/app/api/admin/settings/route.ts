import { NextRequest, NextResponse } from "next/server";
import fs from "fs";
import path from "path";

const ENV_PATH = path.join(process.cwd(), ".env");
const UI_PREFS_PATH = path.join(process.cwd(), "data", "ui-preferences.json");

type UiTheme = "dark" | "light" | "classic-dark";

function normalizeUiTheme(val: unknown): UiTheme | null {
  if (typeof val !== "string") return null;
  const s = val.trim().toLowerCase();
  if (s === "light" || s === "editorial") return "light";
  if (s === "classic-dark") return "classic-dark";
  if (s === "dark" || s === "test") return "dark";
  return null;
}

function readUiPreferences(): { theme: UiTheme } {
  try {
    if (fs.existsSync(UI_PREFS_PATH)) {
      const parsed = JSON.parse(fs.readFileSync(UI_PREFS_PATH, "utf8"));
      const norm = normalizeUiTheme(parsed?.theme);
      if (norm) {
        return { theme: norm };
      }
    }
  } catch {
    // Ignore read/parse errors
  }
  return { theme: "dark" };
}

function writeUiPreferences(theme: UiTheme): void {
  fs.mkdirSync(path.dirname(UI_PREFS_PATH), { recursive: true });
  fs.writeFileSync(
    UI_PREFS_PATH,
    JSON.stringify({ theme }, null, 2) + "\n",
    "utf8"
  );
}

function readGeminiKeyFromEnvFile(): string {
  try {
    if (fs.existsSync(ENV_PATH)) {
      const content = fs.readFileSync(ENV_PATH, "utf8");
      const match = content.match(
        /^\s*GEMINI_API_KEY\s*=\s*(?:"([^"\r\n]*)"|'([^'\r\n]*)'|([^\s#\r\n]*))/m
      );
      if (match) {
        const val = (match[1] ?? match[2] ?? match[3] ?? "").trim();
        return val;
      }
    }
  } catch {
    // Ignore read error
  }
  return (process.env.GEMINI_API_KEY || "").trim();
}

function maskApiKey(key: string): string | null {
  const clean = key.trim();
  if (!clean) return null;
  if (clean.length <= 8) return `${clean.slice(0, 2)}...${clean.slice(-2)}`;
  return `${clean.slice(0, 4)}...${clean.slice(-4)}`;
}

export async function GET() {
  try {
    const key = readGeminiKeyFromEnvFile();
    const prefs = readUiPreferences();
    return NextResponse.json({
      hasGeminiKey: key.length > 0,
      maskedKey: maskApiKey(key),
      theme: prefs.theme,
    });
  } catch (error) {
    console.error("GET /api/admin/settings error:", error);
    return NextResponse.json(
      { error: "Failed to read API settings" },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json().catch(() => ({}));
    const hasGeminiKeyField = Object.prototype.hasOwnProperty.call(
      body || {},
      "geminiApiKey"
    );
    const hasThemeField = typeof body?.theme === "string";

    let currentKey = readGeminiKeyFromEnvFile();

    if (hasGeminiKeyField) {
      const rawKey =
        typeof body?.geminiApiKey === "string" ? body.geminiApiKey.trim() : "";
      const cleanKey = rawKey.replace(/[\r\n"']/g, "");

      let existingContent = "";
      if (fs.existsSync(ENV_PATH)) {
        existingContent = fs.readFileSync(ENV_PATH, "utf8");
      } else {
        existingContent =
          'DATABASE_URL="postgres://postgres:postgres@localhost:54321/template1?sslmode=disable&pgbouncer=true&connection_limit=1"\n';
      }

      const newLine = `GEMINI_API_KEY="${cleanKey}"`;
      let updatedContent: string;
      if (/^\s*GEMINI_API_KEY\s*=/m.test(existingContent)) {
        updatedContent = existingContent.replace(
          /^\s*GEMINI_API_KEY\s*=.*$/m,
          newLine
        );
      } else {
        const needsNewline =
          existingContent.length > 0 && !existingContent.endsWith("\n");
        updatedContent = `${existingContent}${needsNewline ? "\n" : ""}${newLine}\n`;
      }

      fs.writeFileSync(ENV_PATH, updatedContent, "utf8");

      if (cleanKey) {
        process.env.GEMINI_API_KEY = cleanKey;
      } else {
        delete process.env.GEMINI_API_KEY;
      }
      currentKey = cleanKey;
    }

    let currentTheme = readUiPreferences().theme;
    if (hasThemeField) {
      const normalized = normalizeUiTheme(body.theme);
      if (!normalized) {
        return NextResponse.json(
          { error: 'Invalid theme. Expected "dark", "light", or "classic-dark".' },
          { status: 400 }
        );
      }
      currentTheme = normalized;
      writeUiPreferences(currentTheme);
    }

    return NextResponse.json({
      success: true,
      hasGeminiKey: currentKey.length > 0,
      maskedKey: maskApiKey(currentKey),
      theme: currentTheme,
    });
  } catch (error) {
    console.error("POST /api/admin/settings error:", error);
    return NextResponse.json(
      { error: "Failed to save settings" },
      { status: 500 }
    );
  }
}
