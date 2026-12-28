/**
 * US-214: Rapor yayın kaydına uygulama tarafından erişim. Modül kapıyla ortaktır
 * (scripts/gate/reports.js); çalışma anında yüklenir, paketlenmez. Yalnızca sunucuda kullanılır.
 */
import path from "path";

interface ReportsModule {
  publishStatuses(): Map<string, "none" | "published" | "changed">;
  setPublished(relativePath: unknown, publish: unknown): void;
  forget(relativePath: string): void;
}

export function publishedReports(): ReportsModule {
  const { createRequire } = process.getBuiltinModule("module");
  const load = createRequire(path.join(/*turbopackIgnore: true*/ process.cwd(), "package.json"));
  return load("./scripts/gate/reports.js") as ReportsModule;
}
