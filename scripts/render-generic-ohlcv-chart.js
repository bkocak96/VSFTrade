#!/usr/bin/env node
/**
 * VSF Trade — Native VSF Vector Engine OHLCV & Spec Chart Renderer (Method B — Zero Copy-Paste)
 *
 * Syncs incremental candles into PostgreSQL via `scripts/sync-market-candles.js`,
 * loads the series from PostgreSQL, and renders an institutional VSF Trade
 * white-ground vector candlestick chart (optionally with zones/lines from `--spec <spec.json>`)
 * via headless Edge/Chrome.
 *
 * Usage:
 *   node scripts/render-generic-ohlcv-chart.js --symbol ETHUSDT --tf 1d --out out.png [--spec spec.json] [--bars 220]
 */

const fs = require("fs");
const os = require("os");
const path = require("path");
const crypto = require("crypto");
const { execFileSync } = require("child_process");
const { getBrandFontsStyleTag } = require(path.join(__dirname, "lib", "brand-fonts-css.js"));
const { syncMarketCandles, getCandlesFromDb } = require("./sync-market-candles");

function parseCliArgs(argv) {
  const args = {};
  for (let i = 0; i < argv.length; i++) {
    const token = argv[i];
    if (token.startsWith("--")) {
      const key = token.slice(2);
      const next = argv[i + 1];
      if (next && !next.startsWith("--")) {
        args[key] = next;
        i++;
      } else {
        args[key] = true;
      }
    }
  }
  return args;
}

function splitSymbolPair(symbol) {
  const s = symbol.toUpperCase();
  const quotes = ["USDT", "USDC", "FDUSD", "USD", "EUR", "BTC", "ETH", "TRY"];
  for (const q of quotes) {
    if (s.endsWith(q) && s.length > q.length) {
      return { base: s.slice(0, -q.length), quote: q };
    }
  }
  return { base: s, quote: "USD" };
}

function escapeXml(str) {
  return String(str || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function formatPrice(v) {
  if (!Number.isFinite(v)) return "0.00";
  const abs = Math.abs(v);
  if (abs >= 1000) {
    return v.toLocaleString("en-US", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    });
  }
  if (abs >= 1) {
    return v.toLocaleString("en-US", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 3,
    });
  }
  return v.toLocaleString("en-US", {
    minimumFractionDigits: 4,
    maximumFractionDigits: 6,
  });
}

function formatTick(v) {
  const abs = Math.abs(v);
  if (abs >= 100) return Math.round(v).toLocaleString("en-US");
  if (abs >= 10) return Number(v.toFixed(1)).toLocaleString("en-US");
  if (abs >= 1) return Number(v.toFixed(2)).toString();
  return Number(v.toFixed(4)).toString();
}

function generateTicks(minPrice, maxPrice, isLog, targetCount = 14) {
  const ticks = [];
  if (isLog) {
    const logMin = Math.log10(Math.max(minPrice, 1e-8));
    const logMax = Math.log10(Math.max(maxPrice, minPrice * 1.01));
    const step = (logMax - logMin) / Math.max(4, targetCount);
    for (let i = 1; i < targetCount; i++) {
      const raw = Math.pow(10, logMin + step * i);
      const mag = Math.pow(10, Math.floor(Math.log10(raw)) - 1);
      const nice = Math.round(raw / mag) * mag;
      if (nice > minPrice && nice < maxPrice) {
        if (ticks.length === 0 || Math.abs(nice - ticks[ticks.length - 1]) / nice > 0.025) {
          ticks.push(nice);
        }
      }
    }
  } else {
    const step = (maxPrice - minPrice) / Math.max(4, targetCount);
    const mag = Math.pow(10, Math.floor(Math.log10(step)));
    const niceStep = Math.max(mag, Math.round(step / mag) * mag);
    const start = Math.ceil(minPrice / niceStep) * niceStep;
    for (let v = start; v < maxPrice; v += niceStep) {
      ticks.push(v);
    }
  }
  return ticks;
}

function findBrowserExe() {
  const candidates = [
    "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe",
    "C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe",
    "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
    "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
    "/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge",
  ];
  return candidates.find((p) => fs.existsSync(p)) || "msedge";
}

const ZONE_STYLE = {
  supply: {
    fill: "rgba(224, 59, 66, 0.14)",
    stroke: "rgba(224, 59, 66, 0.68)",
    text: "#B4232A",
  },
  fvg: {
    fill: "rgba(37, 99, 235, 0.12)",
    stroke: "rgba(37, 99, 235, 0.62)",
    text: "#1E40AF",
  },
  blue: {
    fill: "rgba(37, 99, 235, 0.12)",
    stroke: "rgba(37, 99, 235, 0.62)",
    text: "#1E40AF",
  },
  violet: {
    fill: "rgba(139, 92, 246, 0.12)",
    stroke: "rgba(124, 58, 237, 0.55)",
    text: "#5b21b6",
  },
  demand: {
    fill: "rgba(30, 203, 133, 0.16)",
    stroke: "rgba(16, 185, 129, 0.72)",
    text: "#066E4B",
  },
  black: {
    fill: "rgba(12, 15, 22, 0.08)",
    stroke: "rgba(12, 15, 22, 0.65)",
    text: "#0C0F16",
  },
  neutral: {
    fill: "rgba(12, 15, 22, 0.08)",
    stroke: "rgba(12, 15, 22, 0.65)",
    text: "#0C0F16",
  },
};

const LINE_STYLE = {
  res: {
    color: "#E03B42",
    pillBg: "rgba(253, 236, 237, 0.96)",
    pillText: "#B4232A",
  },
  sup: {
    color: "#10B981",
    pillBg: "rgba(232, 250, 243, 0.96)",
    pillText: "#066E4B",
  },
  blue: {
    color: "#2563EB",
    pillBg: "rgba(235, 242, 255, 0.96)",
    pillText: "#1E40AF",
  },
  macro: {
    color: "#0C0F16",
    pillBg: "rgba(236, 238, 242, 0.96)",
    pillText: "#0C0F16",
  },
  black: {
    color: "#0C0F16",
    pillBg: "rgba(236, 238, 242, 0.96)",
    pillText: "#0C0F16",
  },
  neutral: {
    color: "#0C0F16",
    pillBg: "rgba(236, 238, 242, 0.96)",
    pillText: "#0C0F16",
  },
  spot: {
    color: "#0C0F16",
    pillBg: "rgba(236, 238, 242, 0.96)",
    pillText: "#0C0F16",
  },
};

// Cohen-Sutherland / Liang-Barsky parametric line clipping to [xmin, xmax] x [ymin, ymax]
// Preserves exact mathematical slope when endpoints extend outside the chart plot frame.
function clipLineToRect(x1, y1, x2, y2, xmin, ymin, xmax, ymax) {
  const dx = x2 - x1;
  const dy = y2 - y1;
  let t0 = 0;
  let t1 = 1;
  const checks = [
    [-dx, x1 - xmin],
    [dx, xmax - x1],
    [-dy, y1 - ymin],
    [dy, ymax - y1],
  ];
  for (const [p, q] of checks) {
    if (Math.abs(p) < 1e-9) {
      if (q < 0) return null;
    } else {
      const r = q / p;
      if (p < 0) {
        if (r > t1) return null;
        if (r > t0) t0 = r;
      } else {
        if (r < t0) return null;
        if (r < t1) t1 = r;
      }
    }
  }
  return {
    x1: x1 + t0 * dx,
    y1: y1 + t0 * dy,
    x2: x1 + t1 * dx,
    y2: y1 + t1 * dy,
  };
}

async function main() {
  const args = parseCliArgs(process.argv.slice(2));
  const symbol = String(args.symbol || "BTCUSDT").toUpperCase().trim();
  const tf = String(args.tf || "1d").toLowerCase().trim();
  const tfLabel = tf.toUpperCase();
  const outPng = path.resolve(
    args.out ||
      path.join(
        __dirname,
        "..",
        "exports",
        "Branded_Charts",
        `VSFTrade_${symbol}_${tfLabel}_${new Date().toISOString().slice(0, 10)}.png`
      )
  );
  const maxBars = Math.max(40, Math.min(800, Number(args.bars || 220)));

  // Optional structured chart spec (--spec path/to/spec.json)
  let spec = null;
  if (args.spec) {
    const specPath = path.resolve(args.spec);
    if (!fs.existsSync(specPath)) {
      throw new Error(`Spec JSON file not found: ${specPath}`);
    }
    spec = JSON.parse(fs.readFileSync(specPath, "utf8").replace(/^\uFEFF/, ""));
  }

  // 1. Incremental PostgreSQL delta-sync
  await syncMarketCandles({ symbol, timeframe: tf });

  // 2. Load candles from PostgreSQL
  const allCandles = await getCandlesFromDb({ symbol, timeframe: tf });
  if (!allCandles || allCandles.length < 5) {
    throw new Error(`Insufficient candles in PostgreSQL for ${symbol} ${tf}`);
  }

  let candles = allCandles.slice(-maxBars);
  if (spec && spec.startDate) {
    const startMs = Date.parse(`${spec.startDate}T00:00:00Z`);
    if (Number.isFinite(startMs)) {
      const fromStart = allCandles.filter((c) => c.t >= startMs);
      if (fromStart.length >= 10) {
        candles = fromStart;
      }
    }
  }

  const L = candles[candles.length - 1];
  const { base, quote: defaultQuote } = splitSymbolPair(symbol);
  const quote = (spec && spec.quoteUnit ? String(spec.quoteUnit).toUpperCase() : defaultQuote) || "USDT";
  const isLog = !(spec && spec.scale === "linear");

  // 3. Layout (exact VSF Trade Native Vector Engine geometry)
  const W = 1800;
  const H = 1120;
  const box = { x: 28, y: 102, w: W - 56, h: 956 };
  const P = { x: 46, y: 168, w: 1622, h: 848 };

  const n = candles.length;
  const hasDrawings = Boolean(
    spec &&
      ((Array.isArray(spec.zones) && spec.zones.length > 0) ||
        (Array.isArray(spec.lines) && spec.lines.length > 0))
  );
  const rightPadBars = hasDrawings ? Math.max(18, Math.round(n * 0.16)) : Math.max(8, Math.round(n * 0.08));
  const totalSlots = n + rightPadBars;
  const Xidx = (i) => P.x + ((i + 0.5) / totalSlots) * P.w;
  const tFirst = candles[0].t;
  const tLast = candles[n - 1].t;
  const avgBarMs = n > 1 ? (tLast - tFirst) / (n - 1) : 86400000;
  const tRightEdge = tLast + rightPadBars * avgBarMs;
  const XtimeRaw = (ms) => P.x + ((ms - tFirst) / (tRightEdge - tFirst)) * P.w;
  const Xtime = (ms) => {
    if (ms <= tFirst) return P.x;
    if (ms >= tRightEdge) return P.x + P.w;
    return XtimeRaw(ms);
  };
  const xZoneEnd = (Xidx(n - 1) + (P.x + P.w)) / 2;

  // Compute Y-axis bounds (incorporating spec yMin/yMax, zones, lines, and candles)
  let loMin = Infinity;
  let hiMax = -Infinity;
  let maxVol = 0;
  for (const c of candles) {
    if (c.l > 0 && c.l < loMin) loMin = c.l;
    if (c.h > hiMax) hiMax = c.h;
    if (c.v && c.v > maxVol) maxVol = c.v;
  }

  const zones = Array.isArray(spec?.zones) ? spec.zones : [];
  const specLines = Array.isArray(spec?.lines) ? spec.lines : [];
  // Diagonal trendlines disabled (US-114): never render even if present in legacy cached specs
  const trendlines = [];

  for (const z of zones) {
    if (Number.isFinite(z.lo) && z.lo > 0) loMin = Math.min(loMin, z.lo);
    if (Number.isFinite(z.hi) && z.hi > 0) hiMax = Math.max(hiMax, z.hi);
  }
  for (const ln of specLines) {
    if (Number.isFinite(ln.price) && ln.price > 0) {
      loMin = Math.min(loMin, ln.price);
      hiMax = Math.max(hiMax, ln.price);
    }
  }

  let padLo = loMin * 0.93;
  let padHi = hiMax * 1.07;
  if (spec && Number.isFinite(spec.yMin) && spec.yMin > 0) {
    padLo = Math.min(spec.yMin, L.c * 0.94);
  }
  if (spec && Number.isFinite(spec.yMax) && spec.yMax > padLo) {
    padHi = Math.max(spec.yMax, L.c * 1.06);
  }

  const yMinVal = isLog ? Math.log10(Math.max(padLo, 1e-8)) : padLo;
  const yMaxVal = isLog ? Math.log10(Math.max(padHi, padLo * 1.05)) : Math.max(padHi, padLo * 1.05);
  const Y = (v) => {
    const val = isLog ? Math.log10(Math.max(v, 1e-8)) : v;
    return P.y + P.h - ((val - yMinVal) / (yMaxVal - yMinVal)) * P.h;
  };

  const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  const nowD = new Date();
  const dateLabel = `${MON[nowD.getUTCMonth()]} ${String(nowD.getUTCDate()).padStart(2, "0")}, ${nowD.getUTCFullYear()}`;

  let svg = "";

  // X-axis vertical grid & date labels
  const labelStep = Math.max(1, Math.floor(n / 10));
  const spanDays = (tLast - tFirst) / 86400000;
  for (let i = 0; i < n; i += labelStep) {
    const x = Xidx(i);
    const d = new Date(candles[i].t);
    let label = "";
    if (spanDays > 400) {
      label = `${MON[d.getUTCMonth()]} '${String(d.getUTCFullYear()).slice(2)}`;
    } else if (spanDays > 25) {
      label = `${MON[d.getUTCMonth()]} ${String(d.getUTCDate()).padStart(2, "0")}`;
    } else {
      label = `${MON[d.getUTCMonth()]} ${String(d.getUTCDate()).padStart(2, "0")} ${String(d.getUTCHours()).padStart(2, "0")}:00`;
    }
    svg += `<line x1="${x.toFixed(1)}" x2="${x.toFixed(1)}" y1="${P.y}" y2="${P.y + P.h}" stroke="#f1f5f9" stroke-width="1"/>`;
    svg += `<text x="${x.toFixed(1)}" y="${P.y + P.h + 20}" class="ax" text-anchor="middle">${label}</text>`;
  }

  // Y-axis grid & deferred ticks
  const yTicks = generateTicks(padLo, padHi, isLog, 15);
  const deferredTicks = [];
  for (const v of yTicks) {
    const y = Y(v);
    if (y < P.y + 8 || y > P.y + P.h - 8) continue;
    svg += `<line x1="${P.x}" x2="${P.x + P.w}" y1="${y.toFixed(1)}" y2="${y.toFixed(1)}" stroke="#f1f5f9" stroke-width="1"/>`;
    deferredTicks.push({ y, text: formatTick(v) });
  }

  // Diagonal Watermark
  svg += `<g transform="translate(${P.x + P.w / 2 - 40},${P.y + P.h / 2 + 40}) rotate(-26)" opacity="0.036" text-anchor="middle">
    <text font-size="112" font-weight="800" fill="#0C0F16" letter-spacing="10">VSF TRADE</text>
  </g>`;

  // Draw Zones (full-width from left plot edge P.x -> xZoneEnd, dashed borders, labels strictly inside)
  for (const z of zones) {
    const st = ZONE_STYLE[z.kind] || ZONE_STYLE.fvg;
    const x1 = P.x;
    const x2 = xZoneEnd;
    const y1 = Math.max(P.y, Math.min(P.y + P.h, Y(z.hi)));
    const y2 = Math.max(P.y, Math.min(P.y + P.h, Y(z.lo)));
    const topY = Math.min(y1, y2);
    const h = Math.max(3, Math.abs(y2 - y1));
    svg += `<rect x="${x1.toFixed(1)}" y="${topY.toFixed(1)}" width="${(x2 - x1).toFixed(1)}" height="${h.toFixed(1)}" fill="${st.fill}" stroke="${st.stroke}" stroke-width="1.15" stroke-dasharray="4,3"/>`;
    if (z.label && h >= 7.5) {
      const fontSize = Math.min(10.5, Math.max(7.2, h - 2.5));
      svg += `<text x="${(x2 - 8).toFixed(1)}" y="${(topY + h / 2).toFixed(1)}" font-size="${fontSize.toFixed(1)}" font-weight="700" fill="${st.text}" text-anchor="end" dominant-baseline="central">${escapeXml(z.label)}</text>`;
    }
  }

  // Diagonal trendlines intentionally disabled (US-114)
  const renderedTrendlines = [];

  // Subtle volume bars along bottom 12% of plot (only when no heavy drawings crowd the bottom, or very light)
  const cw = Math.max(1.8, Math.min(11, (P.w / totalSlots) * 0.66));
  if (maxVol > 0 && !hasDrawings) {
    const volMaxH = P.h * 0.14;
    for (let i = 0; i < n; i++) {
      const c = candles[i];
      if (!c.v || c.v <= 0) continue;
      const x = Xidx(i);
      const vh = Math.max(1, (c.v / maxVol) * volMaxH);
      const up = c.c >= c.o;
      svg += `<rect x="${(x - cw / 2).toFixed(1)}" y="${(P.y + P.h - vh).toFixed(1)}" width="${cw.toFixed(1)}" height="${vh.toFixed(1)}" fill="${up ? "rgba(30,203,133,0.16)" : "rgba(12,15,22,0.12)"}"/>`;
    }
  }

  // Candlesticks (VSF institutional hollow-white up / obsidian-navy down)
  for (let i = 0; i < n; i++) {
    const c = candles[i];
    const x = Xidx(i);
    const yh = Y(c.h);
    const yl = Y(c.l);
    const yo = Y(c.o);
    const yc = Y(c.c);
    const up = c.c >= c.o;
    svg += `<line x1="${x.toFixed(1)}" x2="${x.toFixed(1)}" y1="${yh.toFixed(1)}" y2="${yl.toFixed(1)}" stroke="#0C0F16" stroke-width="1"/>`;
    svg += `<rect x="${(x - cw / 2).toFixed(1)}" y="${Math.min(yo, yc).toFixed(1)}" width="${cw.toFixed(1)}" height="${Math.max(1.1, Math.abs(yo - yc)).toFixed(1)}" fill="${up ? "#ffffff" : "#0C0F16"}" stroke="#0C0F16" stroke-width="0.78"/>`;
  }

  // Horizontal S&R lines + live spot line & right-axis collision-free badges
  const allLines = [
    ...specLines.map((ln) => ({
      price: ln.price,
      kind: LINE_STYLE[ln.kind] ? ln.kind : "macro",
      startDate: ln.startDate,
      label: ln.label,
    })),
    { price: L.c, kind: "spot", startDate: null, label: null },
  ];

  const badges = [];
  for (const ln of allLines) {
    const st = LINE_STYLE[ln.kind] || LINE_STYLE.macro;
    const y = Y(ln.price);
    if (y < P.y || y > P.y + P.h) continue;
    // All horizontal S&R lines span full width from left plot edge P.x -> P.x + P.w (US-114)
    const x1 = P.x;
    const x2 = P.x + P.w;
    const dash = ln.kind === "spot" ? `stroke-dasharray="1.5,2.5"` : "";
    svg += `<line x1="${x1.toFixed(1)}" x2="${x2.toFixed(1)}" y1="${y.toFixed(1)}" y2="${y.toFixed(1)}" stroke="${st.color}" stroke-width="${ln.kind === "spot" ? "0.85" : "1.15"}" ${dash}/>`;

    if (ln.label) {
      const cleanLbl = String(ln.label).trim();
      const tw = cleanLbl.length * 6.3 + 16;
      const bx = x2 - 10 - tw;
      svg += `<rect x="${bx.toFixed(1)}" y="${(y - 21).toFixed(1)}" width="${tw.toFixed(1)}" height="18" rx="3" fill="${st.pillBg}" stroke="${st.color}" stroke-width="0.6" stroke-opacity="0.5"/>`;
      svg += `<text x="${(bx + tw / 2).toFixed(1)}" y="${(y - 8.5).toFixed(1)}" font-size="10" font-weight="700" fill="${st.pillText}" text-anchor="middle">${escapeXml(cleanLbl)}</text>`;
    }

    badges.push({ yRaw: y, y, price: ln.price, color: st.color, kind: ln.kind });
  }

  // De-overlap right-axis price badges
  badges.sort((a, b) => a.y - b.y);
  for (let i = 1; i < badges.length; i++) {
    if (badges[i].y < badges[i - 1].y + 22) {
      badges[i].y = badges[i - 1].y + 22;
    }
  }
  // Keep within bottom plot edge
  for (let i = badges.length - 1; i >= 0; i--) {
    const maxY = P.y + P.h - 10;
    if (badges[i].y > maxY) {
      badges[i].y = maxY;
      if (i > 0 && badges[i - 1].y > badges[i].y - 22) {
        badges[i - 1].y = badges[i].y - 22;
      }
    }
  }

  // Render non-overlapping Y-axis ticks
  for (const tk of deferredTicks) {
    if (badges.some((b) => Math.abs(b.y - tk.y) < 15)) continue;
    svg += `<text x="${P.x + P.w + 10}" y="${(tk.y + 3.5).toFixed(1)}" class="ax">${tk.text}</text>`;
  }

  // Render right-axis price capsules
  const rx = P.x + P.w + 6;
  const pillW = 92;
  for (const b of badges) {
    if (Math.abs(b.y - b.yRaw) > 2) {
      svg += `<line x1="${P.x + P.w}" x2="${rx}" y1="${b.yRaw.toFixed(1)}" y2="${b.y.toFixed(1)}" stroke="${b.color}" stroke-width="0.9" stroke-dasharray="2,2"/>`;
    }
    svg += `<rect x="${rx}" y="${(b.y - 10).toFixed(1)}" width="${pillW}" height="20" rx="3" fill="${b.color}"/>`;
    svg += `<text x="${rx + pillW / 2}" y="${(b.y + 3.8).toFixed(1)}" class="bv" text-anchor="middle">${formatPrice(b.price)}</text>`;
  }

  // Plot border & quote unit
  svg += `<rect x="${P.x}" y="${P.y}" width="${P.w}" height="${P.h}" fill="none" stroke="#e2e8f0" stroke-width="1"/>`;
  svg += `<text x="${rx + pillW / 2}" y="${P.y - 12}" font-size="11.5" font-weight="800" fill="#0C0F16" text-anchor="middle">${escapeXml(quote)}</text>`;

  const logoPath = path.join(__dirname, "..", "public", "vsf-app-icon.svg");
  const logo = fs.existsSync(logoPath)
    ? fs.readFileSync(logoPath, "utf8").replace(/<\?xml[^>]*>/, "")
    : "";

  const spotPrefix = quote === "USD" || quote === "USDT" || quote === "USDC" ? "$" : "";
  const scaleText = isLog ? "Logarithmic" : "Linear";
  const subtitleText = hasDrawings
    ? "Market Structure &amp; Key S/R Levels (Native VSF Vector Engine)"
    : "PostgreSQL Incremental Market Structure (Native VSF Vector Engine)";

  const html = `<!doctype html><html><head><meta charset="utf-8">${getBrandFontsStyleTag()}<style>
html,body{margin:0;background:#fff;font-family:'Plus Jakarta Sans','Segoe UI',Inter,Arial,sans-serif}
.ax{font-family:'JetBrains Mono',Consolas,monospace;font-size:10.5px;fill:#64748b}
.axb{font-family:'JetBrains Mono',Consolas,monospace;font-size:10.5px;font-weight:700;fill:#0C0F16}
.bv{font-family:'JetBrains Mono',Consolas,monospace;font-size:11px;font-weight:700;fill:#ffffff}
</style></head><body>
<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">
<rect width="${W}" height="${H}" fill="#ffffff"/>
<rect x="0" y="0" width="${W}" height="82" fill="#0C0F16"/>
<g transform="translate(22,19.25) scale(0.084)">${logo.replace(/<svg[^>]*>/, "").replace("</svg>", "").replace(/<rect[^>]*\/>/g, "")}</g>
<text x="70" y="52.5" font-size="32.5" font-weight="800" letter-spacing="-0.9" fill="#ffffff">VSF Trade</text>
<line x1="245" x2="245" y1="23" y2="59" stroke="#334155"/>
<text x="263" y="38.5" font-size="14.5" font-weight="800" fill="#ffffff" letter-spacing="1.2">TECHNICAL ANALYSIS RESEARCH</text>
<text x="263" y="55.5" font-size="12.5" fill="#94a3b8">Price Action Desk</text>
<rect x="0" y="82" width="${W}" height="2.5" fill="#1ECB85"/>

<rect x="${box.x}" y="${box.y}" width="${box.w}" height="${box.h}" rx="6" fill="#ffffff" stroke="#e2e8f0"/>
<text x="46" y="128" font-size="15.5" font-weight="800" fill="#0C0F16">${escapeXml(base)} / ${escapeXml(quote)} • ${escapeXml(tfLabel)} (${scaleText}) <tspan font-size="12.5" font-weight="400" fill="#64748b">${subtitleText}</tspan></text>
<text x="${box.x + box.w - 18}" y="128" font-size="13" text-anchor="end" fill="#0C0F16"><tspan font-weight="800">Spot: ${spotPrefix}${formatPrice(L.c)}</tspan> <tspan fill="#64748b">| ${dateLabel}</tspan></text>

${svg}

<rect y="${H - 46}" width="${W}" height="43" fill="#f8fafc"/><line x1="0" x2="${W}" y1="${H - 46}" y2="${H - 46}" stroke="#e2e8f0"/>
<text x="${W - 28}" y="${H - 20}" text-anchor="end" font-size="13" fill="#0C0F16"><tspan font-weight="700">© ${nowD.getUTCFullYear()} VSF Trade</tspan><tspan fill="#64748b"> · Technical Analysis Research</tspan></text>
<rect y="${H - 3}" width="${W}" height="3" fill="#0C0F16"/>
</svg></body></html>`;

  fs.mkdirSync(path.dirname(outPng), { recursive: true });
  const runUid = crypto.randomBytes(6).toString("hex");
  const tmpHtml = path.join(os.tmpdir(), `vsf-generic-${symbol}-${tf}-${runUid}.html`);
  const tmpProfile = path.join(os.tmpdir(), `vsf-edge-shot-${runUid}`);
  fs.writeFileSync(tmpHtml, html, "utf8");

  if (args["dump-svg"]) {
    fs.writeFileSync(path.resolve(args["dump-svg"]), html, "utf8");
  }

  try {
    const exe = findBrowserExe();
    execFileSync(
      exe,
      [
        "--headless=new",
        "--disable-gpu",
        "--hide-scrollbars",
        `--user-data-dir=${tmpProfile}`,
        "--force-device-scale-factor=2",
        `--window-size=${W},${H}`,
        `--screenshot=${outPng}`,
        "file:///" + tmpHtml.replace(/\\/g, "/"),
      ],
      { stdio: "pipe", timeout: 45000, windowsHide: true }
    );
  } finally {
    fs.rmSync(tmpHtml, { force: true });
    fs.rmSync(tmpProfile, { recursive: true, force: true });
  }

  console.log(
    JSON.stringify({
      ok: true,
      symbol,
      timeframe: tfLabel,
      candles: candles.length,
      lastCandleDate: new Date(L.t).toISOString().slice(0, 10),
      zones: zones.length,
      lines: specLines.length,
      trendlines: trendlines.length,
      renderedTrendlines,
      spot: L.c,
      outPng,
    })
  );
}

main().catch((err) => {
  console.error("❌ render-generic-ohlcv-chart error:", err);
  process.exit(1);
});
