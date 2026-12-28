"use client";

import * as React from "react";
import { AuthCorner } from "@/components/AuthCorner";
import { useLanguage } from "@/lib/i18n";
import type { LevelPermissions, MemberAccount, MemberLevel, OwnerAccount } from "@/lib/member-data";
import { useGateAccess } from "@/lib/use-gate-access";

/** US-174: Administer › Üyeler. Yalnızca hesap bilgisi ve seviye izinleri; üye içeriği gösterilmez. */

interface Script {
  id: string;
  title: string;
  scriptTag?: string;
}

const TIMEFRAMES = ["1d", "3d", "1w", "2w", "1M"];
const FLAGS: Array<[keyof LevelPermissions, string, string]> = [
  ["proScripts", "Pro scripts", "Pro scriptleri"],
  ["onchain", "On-chain data", "On-chain verisi"],
  ["taLevels", "TA levels", "TA seviyeleri"],
  ["taReports", "TA reports", "TA raporları"],
  ["taReportsTeaser", "Reports preview (locked)", "Rapor tanıtımı (kilitli)"],
  ["course", "Course: Basic lessons", "Eğitim: Basic dersler"],
  ["courseAdvanced", "Course: Advanced lessons", "Eğitim: Advanced dersler"],
  ["journal", "Trading journal", "İşlem günlüğü"],
  ["portfolio", "Portfolio", "Portföy"],
  ["imageUpload", "Image upload", "Görsel yükleme"],
  ["pageTeasers", "Locked page previews (Visitor)", "Kilitli sayfa tanıtımları (Visitor)"],
];

const INPUT = "rounded-lg border border-[#1E293B] bg-[#04060B] px-2 py-1 text-xs text-slate-200";
const BUTTON =
  "rounded-lg border border-[#1E293B] bg-[#0B101D] px-3 py-1.5 text-xs font-semibold text-slate-300 hover:text-white cursor-pointer";

const isOnchain = (s: Script) => String(s.scriptTag || "").toUpperCase().startsWith("ONCHAIN");
/** US-252: hiçbir seviyeye verilemez (kapı `scriptAllowed`). */
const isOwnerOnly = (s: Script) => String(s.scriptTag || "").toUpperCase() === "OWNER_SCRIPT";

/** US-255: tek tek değil, "Pro scripts" izniyle açılır. */
const isProScript = (s: Script) => String(s.scriptTag || "").toUpperCase() === "PRO_SCRIPT";

async function call(url: string, method = "GET", body?: unknown) {
  const res = await fetch(url, {
    method,
    cache: "no-store",
    ...(method === "GET" ? {} : { headers: { "Content-Type": "application/json" } }),
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
  return data;
}

function Check({ label, checked, disabled, onChange }: {
  label: string;
  checked: boolean;
  disabled?: boolean;
  onChange: (checked: boolean) => void;
}) {
  return (
    <label className={`inline-flex items-center gap-1.5 text-xs ${disabled ? "text-slate-600" : "text-slate-300"}`}>
      <input type="checkbox" checked={checked} disabled={disabled} onChange={(e) => onChange(e.target.checked)} />
      {label}
    </label>
  );
}

const toggle = (list: string[], value: string, on: boolean) =>
  on ? [...new Set([...list, value])] : list.filter((v) => v !== value);

function LevelCard({ level, coins, scripts, onSave, onDelete }: {
  level: MemberLevel;
  coins: string[];
  scripts: Script[];
  onSave: (name: string, permissions: LevelPermissions) => void;
  onDelete: () => void;
}) {
  const { isEn } = useLanguage();
  const [name, setName] = React.useState(level.name);
  const [p, setP] = React.useState(level.permissions);
  const visitor = level.id === "visitor";
  const set = (patch: Partial<LevelPermissions>) => setP((prev) => ({ ...prev, ...patch }));

  const coinMode =
    p.chartSymbols === "crypto"
      ? "all"
      : p.chartSymbols.join(",") === "BTCUSDT,ETHUSDT"
        ? "majors"
        : "selected";
  const [picking, setPicking] = React.useState(coinMode === "selected");
  const taScripts = scripts.filter((s) => !isOnchain(s) && !isOwnerOnly(s) && !isProScript(s));
  // Listeler script kimliğini veya tam başlığını taşıyabilir
  const has = (list: string[], s: Script) => list.includes(s.id) || list.includes(s.title);
  const without = (list: string[], s: Script) => list.filter((v) => v !== s.id && v !== s.title);
  const taSelected = (s: Script) => p.scripts === "all" || (Array.isArray(p.scripts) && has(p.scripts, s));

  return (
    <div className="space-y-3 rounded-xl border border-[#1E293B] bg-[#070A12] p-4">
      <div className="flex flex-wrap items-center gap-2">
        <input className={`${INPUT} font-semibold`} value={name} maxLength={40} onChange={(e) => setName(e.target.value)} />
        <button type="button" className={BUTTON} onClick={() => onSave(name, p)}>
          {isEn ? "Save" : "Kaydet"}
        </button>
        {!level.fixed && (
          <button type="button" className={`${BUTTON} hover:!text-rose-300`} onClick={onDelete}>
            {isEn ? "Delete" : "Sil"}
          </button>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <span className="text-xs font-semibold text-slate-400">{isEn ? "Coins" : "Coinler"}</span>
        <select
          className={INPUT}
          value={picking ? "selected" : coinMode}
          onChange={(e) => {
            const mode = e.target.value;
            setPicking(mode === "selected");
            if (mode === "all") set({ chartSymbols: "crypto" });
            if (mode === "majors") set({ chartSymbols: ["BTCUSDT", "ETHUSDT"] });
            if (mode === "selected" && p.chartSymbols === "crypto") set({ chartSymbols: coins });
          }}
        >
          <option value="majors">BTC / ETH</option>
          <option value="all">{isEn ? "All crypto" : "Tüm kripto"}</option>
          <option value="selected">{isEn ? "Selected coins" : "Seçili coinler"}</option>
        </select>
      </div>
      {picking && p.chartSymbols !== "crypto" && (
        <div className="flex max-h-32 flex-wrap gap-x-3 gap-y-1 overflow-y-auto">
          {coins.map((coin) => (
            <Check
              key={coin}
              label={coin}
              checked={(p.chartSymbols as string[]).includes(coin)}
              onChange={(on) => set({ chartSymbols: toggle(p.chartSymbols as string[], coin, on) })}
            />
          ))}
        </div>
      )}

      <div className="flex flex-wrap items-center gap-3">
        <span className="text-xs font-semibold text-slate-400">{isEn ? "Timeframes" : "Zaman dilimleri"}</span>
        {TIMEFRAMES.map((tf) => (
          <Check
            key={tf}
            label={tf === "1M" ? tf : tf.toUpperCase()}
            checked={p.timeframes === "all" || p.timeframes.includes(tf)}
            onChange={(on) => {
              const next = toggle(p.timeframes === "all" ? TIMEFRAMES : p.timeframes, tf, on);
              set({ timeframes: next.length === TIMEFRAMES.length ? "all" : next });
            }}
          />
        ))}
      </div>

      <div className="space-y-1.5">
        <div className="flex flex-wrap items-center gap-3">
          <span className="text-xs font-semibold text-slate-400">VSF Scripts</span>
          <Check
            label={isEn ? "All TA scripts (incl. new ones)" : "Tüm TA scriptleri (yeniler dahil)"}
            checked={p.scripts === "all"}
            onChange={(on) => set({ scripts: on ? "all" : taScripts.map((s) => s.id) })}
          />
        </div>
        <div className="flex flex-wrap gap-x-3 gap-y-1">
          {taScripts.map((s) => (
            <Check
              key={s.id}
              label={
                /ta\s*(agent|bot)\s*levels/i.test(s.title)
                  ? `${s.title} (${isEn ? "also needs TA levels" : "TA seviyeleri izni de gerekir"})`
                  : s.title
              }
              disabled={p.scripts === "all"}
              checked={taSelected(s)}
              onChange={(on) => {
                const list = Array.isArray(p.scripts) ? without(p.scripts, s) : [];
                set({ scripts: on ? [...list, s.id] : list });
              }}
            />
          ))}
          {scripts.filter(isProScript).map((s) => (
            <Check
              key={s.id}
              label={`${s.title} (${isEn ? "Pro scripts permission" : "Pro scriptleri izni"})`}
              checked={p.proScripts === true}
              disabled
              onChange={() => undefined}
            />
          ))}
          {scripts.filter(isOwnerOnly).map((s) => (
            <Check
              key={s.id}
              label={`${s.title} (${isEn ? "Owner only" : "yalnız Owner"})`}
              checked={false}
              disabled
              onChange={() => undefined}
            />
          ))}
          {scripts.filter(isOnchain).map((s) => (
            <Check
              key={s.id}
              label={`${s.title} (on-chain)`}
              checked={has(p.onchainScripts, s)}
              onChange={(on) =>
                set({ onchainScripts: on ? [...without(p.onchainScripts, s), s.id] : without(p.onchainScripts, s) })
              }
            />
          ))}
        </div>
      </div>

      <div className="flex flex-wrap gap-4">
        {FLAGS.map(([key, en, tr]) => (
          <Check
            key={key}
            label={isEn ? en : tr}
            disabled={
              key === "pageTeasers"
                ? !visitor
                : visitor && ["journal", "portfolio", "imageUpload", "taReports", "taReportsTeaser", "course", "courseAdvanced", "proScripts"].includes(key)
            }
            checked={p[key] === true}
            onChange={(on) => set({ [key]: on })}
          />
        ))}
      </div>
    </div>
  );
}

export function MembersPanel() {
  const { isEn } = useLanguage();
  const access = useGateAccess();
  const [view, setView] = React.useState<"members" | "levels">("members");
  const [members, setMembers] = React.useState<MemberAccount[]>([]);
  const [owner, setOwner] = React.useState<OwnerAccount | null>(null);
  const [levels, setLevels] = React.useState<MemberLevel[]>([]);
  const [coins, setCoins] = React.useState<string[]>([]);
  const [scripts, setScripts] = React.useState<Script[]>([]);
  const [newName, setNewName] = React.useState("");
  const [message, setMessage] = React.useState("");
  const [version, setVersion] = React.useState(0);

  const load = React.useCallback(async () => {
    const [m, l] = await Promise.all([call("/api/admin/members"), call("/api/admin/levels")]);
    setMembers(m.members);
    setOwner(m.owner ?? null);
    setLevels(l.levels);
    setVersion((v) => v + 1);
  }, []);

  React.useEffect(() => {
    load().catch((e) => setMessage(e.message));
    call("/api/crypto-charts/symbols")
      .then((d) =>
        setCoins(
          (d.symbols as Array<{ symbol: string; category: string }>)
            .filter((s) => s.category === "CRYPTO")
            .map((s) => s.symbol)
        )
      )
      .catch(() => undefined);
    call("/api/vsf-scripts")
      .then((list: Script[]) => setScripts(list.map(({ id, title, scriptTag }) => ({ id, title, scriptTag }))))
      .catch(() => undefined);
  }, [load]);

  const run = async (url: string, method: string, body?: unknown) => {
    setMessage("");
    try {
      await call(url, method, body);
      await load();
      setMessage(isEn ? "Saved" : "Kaydedildi");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Error");
      await load().catch(() => undefined);
    }
  };

  const [recoveryKey, setRecoveryKey] = React.useState("");
  const showRecoveryKey = async () => {
    if (recoveryKey) return setRecoveryKey("");
    const question = isEn
      ? "Show the recovery key? Anyone who has it and a backup can read member data. Make sure nobody else can see your screen."
      : "Kurtarma anahtarı gösterilsin mi? Bu anahtara ve bir yedeğe sahip olan üye verisini okuyabilir. Ekranınızı başkasının görmediğinden emin olun.";
    if (!window.confirm(question)) return;
    setMessage("");
    try {
      setRecoveryKey((await call("/api/admin/members/recovery-key", "POST", { confirm: true })).recoveryKey);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Error");
    }
  };

  const dayTime = (value: string | null) =>
    value
      ? new Date(value)
          .toLocaleString(isEn ? "en-GB" : "tr-TR", {
            day: "2-digit",
            month: "2-digit",
            year: "numeric",
            hour: "2-digit",
            minute: "2-digit",
            hourCycle: "h23",
          })
          .replace(",", "")
      : "—";
  const inputDay = (value: string | null) => {
    if (!value) return "";
    const d = new Date(value);
    return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
  };

  return (
    <div className="mx-auto max-w-6xl space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        {(["members", "levels"] as const).map((id) => (
          <button
            key={id}
            type="button"
            onClick={() => setView(id)}
            className={`${BUTTON} ${view === id ? "!border-emerald-500/50 !text-emerald-300" : ""}`}
          >
            {id === "members" ? (isEn ? "Members" : "Üyeler") : isEn ? "Levels" : "Seviyeler"}
          </button>
        ))}
        <button type="button" className={BUTTON} onClick={() => void showRecoveryKey()}>
          {recoveryKey
            ? isEn ? "Hide recovery key" : "Kurtarma anahtarını gizle"
            : isEn ? "Recovery key" : "Kurtarma anahtarı"}
        </button>
        <span role="status" className="text-xs text-amber-300">{message}</span>
        {access?.signedIn && (
          <span className="ml-auto">
            <AuthCorner access={access} />
          </span>
        )}
      </div>

      {recoveryKey && (
        <div className="space-y-1 rounded-xl border border-amber-500/40 p-3 text-xs text-amber-200">
          <p>
            {isEn
              ? "Save this key in a password manager or on paper, away from this computer. Without it, member data in a backup cannot be opened on another computer."
              : "Bu anahtarı bu bilgisayarın dışında, bir parola yöneticisinde veya kâğıtta saklayın. Anahtar olmadan yedekteki üye verisi başka bilgisayarda açılamaz."}
          </p>
          <code className="block select-all break-all font-mono text-slate-100">{recoveryKey}</code>
        </div>
      )}

      {view === "members" ? (
        <div className="overflow-x-auto rounded-xl border border-[#1E293B]">
          <table className="w-full text-left text-xs text-slate-300">
            <thead className="bg-[#0B101D] text-slate-400">
              <tr>
                {(isEn
                  ? ["E-mail", "Level", "Expires", "Registered", "Last sign-in", ""]
                  : ["E-posta", "Seviye", "Bitiş tarihi", "Kayıt", "Son giriş", ""]
                ).map((head, i) => (
                  <th key={i} className="px-3 py-2">{head}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {owner && (
                <tr className="border-t border-[#1E293B]">
                  <td className="px-3 py-2">
                    {owner.email}
                    <span className="ml-1 text-emerald-300">[{isEn ? "Owner" : "Sahip"}]</span>
                  </td>
                  <td className="px-3 py-2">
                    <select
                      className={INPUT}
                      value={owner.levelId}
                      onChange={(e) => void run("/api/admin/members/owner", "PATCH", { levelId: e.target.value })}
                    >
                      <option value="owner">Owner</option>
                      {levels.map((l) => (
                        <option key={l.id} value={l.id}>{l.name}</option>
                      ))}
                    </select>
                    {owner.levelId !== "owner" && (
                      <span className="ml-1 text-amber-400">{isEn ? "Test mode" : "Test modu"}</span>
                    )}
                  </td>
                  {["expires", "registered", "lastLogin"].map((cell) => (
                    <td key={cell} className="px-3 py-2">—</td>
                  ))}
                  <td className="whitespace-nowrap px-3 py-2 text-right">
                    <button
                      type="button"
                      className={BUTTON}
                      onClick={() => {
                        const question = isEn
                          ? "Reset the test account's portfolio and journal to the sample data? Your Owner records are not touched."
                          : "Test hesabının portföy ve journal kayıtları örnek verilere döndürülsün mü? Owner kayıtlarınıza dokunulmaz.";
                        if (window.confirm(question)) void run("/api/admin/members/owner", "POST");
                      }}
                    >
                      {isEn ? "Reset sample data" : "Örnek verileri sıfırla"}
                    </button>
                  </td>
                </tr>
              )}
              {members.length === 0 && (
                <tr>
                  <td colSpan={6} className="px-3 py-4 text-slate-500">
                    {isEn ? "No members yet." : "Henüz üye yok."}
                  </td>
                </tr>
              )}
              {members.map((m) => (
                <tr key={`${m.id}-${version}`} className="border-t border-[#1E293B]">
                  <td className="px-3 py-2">
                    {m.email}
                    {m.provider !== "google" && <span className="ml-1 text-amber-400">[test]</span>}
                  </td>
                  <td className="px-3 py-2">
                    <select
                      className={INPUT}
                      value={m.levelId}
                      onChange={(e) => void run(`/api/admin/members/${m.id}`, "PATCH", { levelId: e.target.value })}
                    >
                      {levels.filter((l) => l.id !== "visitor").map((l) => (
                        <option key={l.id} value={l.id}>{l.name}</option>
                      ))}
                    </select>
                    {m.effectiveLevelId !== m.levelId && (
                      <span className="ml-1 text-amber-400">{isEn ? "expired: Basic" : "süresi doldu: Basic"}</span>
                    )}
                  </td>
                  <td className="px-3 py-2">
                    <input
                      type="date"
                      className={INPUT}
                      defaultValue={inputDay(m.expiresAt)}
                      onBlur={(e) => {
                        const value = e.target.value;
                        if (value === inputDay(m.expiresAt)) return;
                        void run(`/api/admin/members/${m.id}`, "PATCH", {
                          expiresAt: value ? new Date(`${value}T23:59:59`).toISOString() : null,
                        });
                      }}
                    />
                  </td>
                  <td className="whitespace-nowrap px-3 py-2">{dayTime(m.createdAt)}</td>
                  <td className="whitespace-nowrap px-3 py-2">{dayTime(m.lastLoginAt)}</td>
                  <td className="space-x-1 whitespace-nowrap px-3 py-2 text-right">
                    <button
                      type="button"
                      className={BUTTON}
                      onClick={() => void run(`/api/admin/members/${m.id}`, "PATCH", { blocked: !m.blocked })}
                    >
                      {m.blocked ? (isEn ? "Unblock" : "Engeli kaldır") : isEn ? "Block" : "Engelle"}
                    </button>
                    <button
                      type="button"
                      className={`${BUTTON} hover:!text-rose-300`}
                      onClick={() => {
                        const question = isEn
                          ? `Delete ${m.email} and all of this member's data? This cannot be undone.`
                          : `${m.email} ve bu üyenin tüm verisi silinsin mi? Geri alınamaz.`;
                        if (window.confirm(question)) void run(`/api/admin/members/${m.id}`, "DELETE");
                      }}
                    >
                      {isEn ? "Delete" : "Sil"}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="space-y-4">
          <form
            className="flex gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              const basic = levels.find((l) => l.id === "basic");
              void run("/api/admin/levels", "POST", { name: newName, permissions: basic?.permissions });
              setNewName("");
            }}
          >
            <input
              className={INPUT}
              placeholder={isEn ? "New level name" : "Yeni seviye adı"}
              value={newName}
              maxLength={40}
              onChange={(e) => setNewName(e.target.value)}
            />
            <button type="submit" className={BUTTON} disabled={!newName.trim()}>
              {isEn ? "Add level" : "Seviye ekle"}
            </button>
          </form>
          {levels.map((level) => (
            <LevelCard
              key={`${level.id}-${version}`}
              level={level}
              coins={coins}
              scripts={scripts}
              onSave={(name, permissions) => void run(`/api/admin/levels/${level.id}`, "PATCH", { name, permissions })}
              onDelete={() => {
                const question = isEn ? `Delete level ${level.name}?` : `${level.name} seviyesi silinsin mi?`;
                if (window.confirm(question)) void run(`/api/admin/levels/${level.id}`, "DELETE");
              }}
            />
          ))}
        </div>
      )}
    </div>
  );
}
