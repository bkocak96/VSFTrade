#!/usr/bin/env node
/**
 * VSFTrade — Antigravity Language Server Config Sync Helper
 *
 * Syncs the official Antigravity environment variables (ANTIGRAVITY_LS_ADDRESS,
 * ANTIGRAVITY_CSRF_TOKEN, ANTIGRAVITY_PROJECT_ID) into data/antigravity-ls-config.json
 * so the local Next.js web app can connect to the active Language Server session
 * after an Antigravity IDE restart.
 */

const fs = require("fs");
const path = require("path");

const PROJECT_ROOT = path.resolve(__dirname, "..");
const CFG_PATH = path.join(PROJECT_ROOT, "data", "antigravity-ls-config.json");

const address = (process.env.ANTIGRAVITY_LS_ADDRESS || "").trim();
const csrfToken = (process.env.ANTIGRAVITY_CSRF_TOKEN || "").trim();
const projectId = (process.env.ANTIGRAVITY_PROJECT_ID || "").trim();

if (!address || !csrfToken) {
  console.error(
    "[sync-ls-config] ANTIGRAVITY_LS_ADDRESS veya ANTIGRAVITY_CSRF_TOKEN bulunamadı. Bu script bir Antigravity ajan terminalinden çalıştırılmalıdır."
  );
  process.exit(1);
}

let prev = {};
try {
  if (fs.existsSync(CFG_PATH)) {
    prev = JSON.parse(fs.readFileSync(CFG_PATH, "utf8"));
  }
} catch {
  prev = {};
}

const next = {
  ...prev,
  address,
  csrfToken,
  ...(projectId ? { projectId } : {}),
  updatedAt: new Date().toISOString(),
};

fs.mkdirSync(path.dirname(CFG_PATH), { recursive: true });
fs.writeFileSync(CFG_PATH, JSON.stringify(next, null, 2), "utf8");
console.log(
  `[sync-ls-config] Synced data/antigravity-ls-config.json -> ${address} (updatedAt: ${next.updatedAt})`
);
