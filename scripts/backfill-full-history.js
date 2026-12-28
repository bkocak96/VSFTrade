/**
 * US-160: VSF Charts serilerinin tam geçmiş dolumu (bir kerelik; tekrar çalıştırmak güvenlidir).
 * Yalnızca ekler; mevcut mumlar silinmez. Kullanım: node scripts/backfill-full-history.js [SEMBOL...]
 *           node scripts/backfill-full-history.js --3d   (US-161: ağ isteği olmadan 3D üretir)
 */
const fs = require("fs");
const path = require("path");
const Module = require("module");
const ts = require("typescript");

require("./sync-market-candles"); // ortam değişkenlerini süreç içinde yükler

const SRC = path.join(__dirname, "..", "src");
const resolve = Module._resolveFilename;
Module._resolveFilename = function (request, ...rest) {
  const mapped = request.startsWith("@/") ? path.join(SRC, request.slice(2)) : request;
  return resolve.call(this, mapped, ...rest);
};
require.extensions[".ts"] = (module, filename) => {
  const out = ts.transpileModule(fs.readFileSync(filename, "utf8"), {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
      esModuleInterop: true,
    },
  });
  module._compile(out.outputText, filename);
};

/** BTC (2011) ve ETH (2016) geçmişi başka borsalardan zaten tamamlanmıştır. */
const SKIP = new Set(["BTCUSDT", "ETHUSDT", "PPFB", "PPFD"]);

async function main() {
  const sync = require("../src/lib/portfolio-candle-sync.ts");
  const { prisma } = require("../src/lib/prisma.ts");
  const only = new Set(process.argv.slice(2));
  const { specs } = await sync.buildSeriesList();
  const failed = [];
  if (only.has("--3d")) {
    for (const spec of specs.sort((a, b) => a.symbol.localeCompare(b.symbol))) {
      const made = await sync.deriveMissing3d(spec);
      if (made) console.log(`${spec.symbol}\t3d=${made.total}\tilk=${made.first}\t+${made.inserted}`);
    }
    await prisma.$disconnect();
    process.exit(0);
  }
  for (const spec of specs.sort((a, b) => a.symbol.localeCompare(b.symbol))) {
    if (SKIP.has(spec.symbol) || (only.size && !only.has(spec.symbol))) continue;
    const r = await sync.backfillHistory(spec);
    console.log(
      `${r.symbol}\t${r.source}\tilk=${r.first ?? "-"}\t+${r.added}` +
        (r.error ? `\tHATA: ${r.error}` : "")
    );
    if (r.error) failed.push(r.symbol);
  }
  console.log(failed.length ? `Tamamlanmayan: ${failed.join(", ")}` : "Tüm seriler tamam.");
  await prisma.$disconnect();
  process.exit(failed.length ? 1 : 0);
}

main().catch((error) => {
  console.error(error.message || error);
  process.exit(1);
});
