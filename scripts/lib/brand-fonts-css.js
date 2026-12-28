"use strict";

/**
 * VSF Trade — Offline Brand Fonts CSS Helper (Plus Jakarta Sans & JetBrains Mono)
 *
 * Reads local OFL variable WOFF2 files from public/fonts/ once (module-level cache)
 * and emits base64-embedded @font-face rules with font-display: block so Headless Edge
 * renders authentic VSF Trade v1.3 typography 100% offline with zero fallback.
 */

const fs = require("fs");
const path = require("path");

const FONTS_DIR = path.resolve(__dirname, "..", "..", "public", "fonts");

const FONT_SPECS = [
  {
    family: "Plus Jakarta Sans",
    file: "plus-jakarta-sans-latin-ext.woff2",
    weight: "400 800",
    unicodeRange:
      "U+0100-02BA, U+02BD-02C5, U+02C7-02CC, U+02CE-02D7, U+02DD-02FF, U+0304, U+0308, U+0329, U+1D00-1DBF, U+1E00-1E9F, U+1EF2-1EFF, U+2020, U+20A0-20AB, U+20AD-20C4, U+2113, U+2C60-2C7F, U+A720-A7FF",
  },
  {
    family: "Plus Jakarta Sans",
    file: "plus-jakarta-sans-latin.woff2",
    weight: "400 800",
    unicodeRange:
      "U+0000-00FF, U+0131, U+0152-0153, U+02BB-02BC, U+02C6, U+02DA, U+02DC, U+0304, U+0308, U+0329, U+2000-206F, U+20AC, U+2122, U+2191, U+2193, U+2212, U+2215, U+FEFF, U+FFFD",
  },
  {
    family: "JetBrains Mono",
    file: "jetbrains-mono-latin-ext.woff2",
    weight: "400 800",
    unicodeRange:
      "U+0100-02BA, U+02BD-02C5, U+02C7-02CC, U+02CE-02D7, U+02DD-02FF, U+0304, U+0308, U+0329, U+1D00-1DBF, U+1E00-1E9F, U+1EF2-1EFF, U+2020, U+20A0-20AB, U+20AD-20C4, U+2113, U+2C60-2C7F, U+A720-A7FF",
  },
  {
    family: "JetBrains Mono",
    file: "jetbrains-mono-latin.woff2",
    weight: "400 800",
    unicodeRange:
      "U+0000-00FF, U+0131, U+0152-0153, U+02BB-02BC, U+02C6, U+02DA, U+02DC, U+0304, U+0308, U+0329, U+2000-206F, U+20AC, U+2122, U+2191, U+2193, U+2212, U+2215, U+FEFF, U+FFFD",
  },
];

let cachedCss = null;

function getBrandFontsCss() {
  if (cachedCss !== null) return cachedCss;

  const rules = [];
  for (const spec of FONT_SPECS) {
    const filePath = path.join(FONTS_DIR, spec.file);
    if (!fs.existsSync(filePath)) {
      throw new Error(`Missing offline brand font file: ${filePath}`);
    }
    const buf = fs.readFileSync(filePath);
    const b64 = buf.toString("base64");
    rules.push(
      `@font-face {\n` +
        `  font-family: '${spec.family}';\n` +
        `  font-style: normal;\n` +
        `  font-weight: ${spec.weight};\n` +
        `  font-display: block;\n` +
        `  src: url(data:font/woff2;base64,${b64}) format('woff2');\n` +
        `  unicode-range: ${spec.unicodeRange};\n` +
        `}`
    );
  }

  cachedCss = rules.join("\n");
  return cachedCss;
}

function getBrandFontsStyleTag() {
  return `<style id="vsf-brand-fonts">\n${getBrandFontsCss()}\n</style>`;
}

module.exports = {
  FONTS_DIR,
  FONT_SPECS,
  getBrandFontsCss,
  getBrandFontsStyleTag,
};
