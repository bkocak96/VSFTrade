#!/usr/bin/env node
/**
 * macOS-only helper to set the VSF // custom icon (public/icon.png)
 * on Mac Desktop shortcuts (~/Desktop/VSFTrade.command, ~/Desktop/Personal Trading Assistant.command)
 * and project launcher files (start-assistant.command, setup-on-mac.command).
 *
 * Strictly no-op on Windows / Linux (process.platform !== "darwin").
 */

const fs = require("fs");
const path = require("path");
const os = require("os");
const { execFileSync } = require("child_process");

if (process.platform !== "darwin") {
  process.exit(0);
}

const projectRoot = path.resolve(__dirname, "..");
const iconPath = path.join(projectRoot, "public", "icon.png");

if (!fs.existsSync(iconPath)) {
  process.exit(0);
}

const homeDir = os.homedir();
const desktopDir = path.join(homeDir, "Desktop");

const candidateTargets = [
  path.join(desktopDir, "VSFTrade.command"),
  path.join(desktopDir, "Personal Trading Assistant.command"),
  path.join(projectRoot, "start-assistant.command"),
  path.join(projectRoot, "setup-on-mac.command"),
];

const existingTargets = candidateTargets.filter((p) => {
  try {
    return fs.existsSync(p) && fs.statSync(p).isFile();
  } catch {
    return false;
  }
});

if (existingTargets.length === 0) {
  process.exit(0);
}

const jxaScript = `
ObjC.import('AppKit');
ObjC.import('Foundation');

function run(argv) {
  var iconPath = argv[0];
  var image = $.NSImage.alloc.initWithContentsOfFile(iconPath);
  if (!image || image.isNil()) {
    return "ICON_LOAD_FAILED";
  }
  var ws = $.NSWorkspace.sharedWorkspace;
  for (var i = 1; i < argv.length; i++) {
    var target = argv[i];
    ws.setIconForFileOptions(image, target, 0);
  }
  return "OK";
}
`;

try {
  execFileSync("osascript", ["-l", "JavaScript", "-e", jxaScript, iconPath, ...existingTargets], {
    stdio: "ignore",
    timeout: 10000,
  });
} catch {
  // Ignore non-fatal icon setting errors
}
