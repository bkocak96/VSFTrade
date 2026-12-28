import { NextRequest, NextResponse } from "next/server";
import fs from "fs";
import path from "path";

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

export async function GET() {
  return NextResponse.json({ theme: readUiPreferences().theme });
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json().catch(() => ({}));
    let currentTheme = readUiPreferences().theme;
    if (typeof body?.theme === "string") {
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
    return NextResponse.json({ success: true, theme: currentTheme });
  } catch (error) {
    console.error("POST /api/admin/settings error:", error);
    return NextResponse.json(
      { error: "Failed to save settings" },
      { status: 500 }
    );
  }
}
