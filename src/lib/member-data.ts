/**
 * US-174: Üye deposuna uygulama tarafından erişim. Depo kapıyla ortak CommonJS modülüdür
 * (scripts/gate/accounts.js); çalışma anında yüklenir, paketlenmez. Yalnızca sunucuda kullanılır.
 */
import { NextResponse } from "next/server";
import path from "path";

export interface LevelPermissions {
  chartSymbols: "crypto" | string[];
  timeframes: "all" | string[];
  scripts: "all" | "none" | string[];
  /** US-255: PRO_SCRIPT etiketli scriptler (`scripts` bunları açmaz) */
  proScripts: boolean;
  onchainScripts: string[];
  onchain: boolean;
  taLevels: boolean;
  taReports: boolean;
  taReportsTeaser: boolean;
  /** US-247: eğitim; US-251: yalnızca Basic dersler */
  course: boolean;
  /** US-251: Advanced dersler (`course` ile birlikte) */
  courseAdvanced: boolean;
  journal: boolean;
  portfolio: boolean;
  imageUpload: boolean;
  /** US-230: yalnızca Visitor */
  pageTeasers: boolean;
}

export interface MemberLevel {
  id: string;
  name: string;
  fixed: boolean;
  permissions: LevelPermissions;
}

/** Hesap bilgisi; üyenin içeriği bu tipte yoktur. */
export interface MemberAccount {
  id: string;
  email: string | null;
  provider: string;
  levelId: string;
  effectiveLevelId: string;
  expiresAt: string | null;
  blocked: boolean;
  createdAt: string;
  lastLoginAt: string | null;
}

/** US-203: sabit sahip satırı; `levelId` "owner" veya denenen seviye. */
export interface OwnerAccount {
  email: string;
  levelId: string;
}

interface AccountsModule {
  listLevels(): MemberLevel[];
  createLevel(input: unknown): MemberLevel;
  updateLevel(id: string, input: unknown): MemberLevel;
  deleteLevel(id: string): void;
  ownerAccount(): OwnerAccount | null;
  setOwnerLevel(input: unknown): void;
  resetOwnerSamples(): void;
  listMembers(): MemberAccount[];
  updateMember(id: string, input: unknown): void;
  removeMember(id: string): void;
  exportData(): unknown;
  exportToDirectory(dir: string): void;
  validateData(data: unknown): unknown;
  checkRestore(data: unknown, recoveryKey?: string): void;
  importData(data: unknown, sourceDir?: string, recoveryKey?: string): { skipped: boolean; members: number };
  recoveryKey(): string;
}

export function memberAccounts(): AccountsModule {
  const { createRequire } = process.getBuiltinModule("module");
  const load = createRequire(path.join(/*turbopackIgnore: true*/ process.cwd(), "package.json"));
  return load("./scripts/gate/accounts.js") as AccountsModule;
}

/** Depo hatalarını yanıta çevirir; beklenmeyen hatada içerik loglanmaz. */
export function memberErrorResponse(error: unknown): NextResponse {
  const known = error as { status?: unknown; message?: string; code?: string; name?: string };
  if (typeof known?.status === "number") {
    return NextResponse.json({ error: known.message }, { status: known.status });
  }
  console.error("Member admin request failed:", known?.code || known?.name);
  return NextResponse.json({ error: "İşlem başarısız / Request failed" }, { status: 500 });
}
