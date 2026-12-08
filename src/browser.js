import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { chromium } from "playwright";

/**
 * Resolve a working Chromium/Chrome executable without forcing a fresh browser download.
 */
export function findBrowserExecutable() {
  if (process.env.REELCAP_BROWSER_PATH && fs.existsSync(process.env.REELCAP_BROWSER_PATH)) {
    return process.env.REELCAP_BROWSER_PATH;
  }

  try {
    const defaultPath = chromium.executablePath();
    if (defaultPath && fs.existsSync(defaultPath)) {
      return defaultPath;
    }
  } catch {
    // Fall back to system browsers or cached Playwright builds.
  }

  const localAppData = process.env.LOCALAPPDATA || path.join(os.homedir(), "AppData", "Local");
  const pwCacheDirs = [
    path.join(localAppData, "ms-playwright"),
    path.join(os.homedir(), ".cache", "ms-playwright"),
  ];

  for (const cacheDir of pwCacheDirs) {
    if (!fs.existsSync(cacheDir)) continue;
    const entries = fs
      .readdirSync(cacheDir)
      .filter((name) => name.startsWith("chromium-"))
      .sort()
      .reverse();
    for (const entry of entries) {
      const candidates = [
        path.join(cacheDir, entry, "chrome-win", "chrome.exe"),
        path.join(cacheDir, entry, "chrome-win64", "chrome.exe"),
        path.join(cacheDir, entry, "chrome-linux", "chrome"),
        path.join(cacheDir, entry, "chrome-mac", "Chromium.app", "Contents", "MacOS", "Chromium"),
      ];
      const found = candidates.find((p) => fs.existsSync(p));
      if (found) return found;
    }
  }

  const systemCandidates = [
    "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
    "C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe",
    path.join(localAppData, "Google", "Chrome", "Application", "chrome.exe"),
    "C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe",
    "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe",
    "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
    "/usr/bin/google-chrome",
    "/usr/bin/chromium",
    "/usr/bin/chromium-browser",
  ];

  return systemCandidates.find((p) => fs.existsSync(p)) || undefined;
}

function needsNoSandbox() {
  if (process.env.REELCAP_NO_SANDBOX === "1") return true;
  // Chromium refuses to start its sandbox as root (common in Docker / CI containers).
  return process.platform === "linux" && typeof process.getuid === "function" && process.getuid() === 0;
}

export async function launchBrowser() {
  const executablePath = findBrowserExecutable();
  const args = ["--disable-dev-shm-usage", "--hide-scrollbars"];
  if (needsNoSandbox()) args.push("--no-sandbox");
  try {
    return await chromium.launch({
      headless: true,
      ...(executablePath ? { executablePath } : {}),
      args,
    });
  } catch (err) {
    throw new Error(
      `Could not launch Chromium. Run "npx playwright install chromium" or set REELCAP_BROWSER_PATH to a Chrome/Edge executable.
${err.message}`,
    );
  }
}
