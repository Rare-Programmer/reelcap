import { execFile } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { promisify } from "node:util";
import { launchBrowser } from "./browser.js";
import { VIEWPORT } from "./runner.js";
import { resolveTheme } from "./themes.js";

const execFileAsync = promisify(execFile);

const CANVAS_W = 1920;
const CANVAS_H = 1080;
const TITLEBAR_H = 44;
const FRAME_X = (CANVAS_W - VIEWPORT.width) / 2; // 160
const FRAME_Y = TITLEBAR_H + (CANVAS_H - VIEWPORT.height - TITLEBAR_H) / 2; // 112
const RADIUS = 16;
const FPS = 60;

function encodeArgs(scale = 1) {
  return [
    "-r", String(FPS),
    "-c:v", "libx264",
    "-profile:v", "high",
    "-preset", "medium",
    // 4k has 4x the pixels; CRF 16 keeps it visually lossless at a sane file size.
    "-crf", scale > 1 ? "16" : "14",
    "-pix_fmt", "yuv420p",
    "-movflags", "+faststart",
  ];
}

function escapeHtml(str) {
  return String(str ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

let ffmpegMajor = null;
async function getFfmpegMajor() {
  if (ffmpegMajor !== null) return ffmpegMajor;
  try {
    const { stdout } = await execFileAsync("ffmpeg", ["-hide_banner", "-version"]);
    const m = /ffmpeg version n?(\d+)/i.exec(stdout);
    ffmpegMajor = m ? Number(m[1]) : 7;
  } catch {
    ffmpegMajor = 7;
  }
  return ffmpegMajor;
}

/** Pass long filter graphs through a file to stay under OS command-line limits. */
async function filterGraphArgs(graph, workDir, name) {
  const file = path.join(workDir, `${name}.ffgraph`);
  fs.writeFileSync(file, graph);
  const major = await getFfmpegMajor();
  return major >= 7 ? ["-/filter_complex", file] : ["-filter_complex_script", file];
}

async function runFfmpeg(args) {
  try {
    await execFileAsync("ffmpeg", ["-y", "-hide_banner", "-loglevel", "error", ...args], {
      maxBuffer: 1024 * 1024 * 16,
    });
  } catch (err) {
    if (err.code === "ENOENT") {
      throw new Error("ffmpeg was not found on PATH. Install FFmpeg 6+ (https://ffmpeg.org/download.html) and try again.");
    }
    throw new Error(`ffmpeg failed: ${(err.stderr || err.message || "").toString().trim().slice(-1200)}`);
  }
}

/* ------------------------------------------------------------------------ */
/* PNG assets rendered with headless Chromium                                */
/* ------------------------------------------------------------------------ */

async function renderPngs(jobs) {
  const browser = await launchBrowser();
  try {
    for (const job of jobs) {
      const page = await browser.newPage({
        viewport: { width: job.width, height: job.height },
        deviceScaleFactor: job.scale || 1,
      });
      await page.setContent(job.html, { waitUntil: "load" });
      if (job.selector) {
        await page.locator(job.selector).first().screenshot({ path: job.outPath, omitBackground: true });
      } else {
        await page.screenshot({ path: job.outPath, omitBackground: Boolean(job.transparent) });
      }
      await page.close();
    }
  } finally {
    await browser.close().catch(() => {});
  }
}

function pageShell(width, height, body, transparent = true) {
  return `<!doctype html><html><head><meta charset="utf-8" /><style>
  * { box-sizing: border-box; margin: 0; padding: 0; }
  html, body {
    width: ${width}px; height: ${height}px; overflow: hidden;
    background: ${transparent ? "transparent" : "#000"};
    font-family: -apple-system, BlinkMacSystemFont, "SF Pro Display", "Segoe UI Variable Display", "Segoe UI", Inter, sans-serif;
    -webkit-font-smoothing: antialiased;
  }
</style></head><body>${body}</body></html>`;
}

/** Wallpaper: base gradient + soft blurred color blobs + fine grain + vignette. */
function backdropSvgDefs(theme) {
  const blobs = theme.blobs
    .map(
      (b, i) =>
        `<circle cx="${b.x * CANVAS_W}" cy="${b.y * CANVAS_H}" r="${b.r * CANVAS_W}" fill="${b.color}" opacity="${b.opacity}" filter="url(#blur${i % 2})" />`,
    )
    .join("");
  const defs = `
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="${theme.base[0]}" />
      <stop offset="100%" stop-color="${theme.base[1]}" />
    </linearGradient>
    <radialGradient id="vignette" cx="0.5" cy="0.5" r="0.75">
      <stop offset="60%" stop-color="#000" stop-opacity="0" />
      <stop offset="100%" stop-color="#000" stop-opacity="0.45" />
    </radialGradient>
    <filter id="blur0" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="120" /></filter>
    <filter id="blur1" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="160" /></filter>
    <filter id="grain">
      <feTurbulence type="fractalNoise" baseFrequency="0.85" numOctaves="2" stitchTiles="stitch" />
      <feColorMatrix type="saturate" values="0" />
    </filter>`;
  const layers = `
    <rect width="${CANVAS_W}" height="${CANVAS_H}" fill="url(#bg)" />
    ${blobs}
    <rect width="${CANVAS_W}" height="${CANVAS_H}" filter="url(#grain)" opacity="0.045" />
    <rect width="${CANVAS_W}" height="${CANVAS_H}" fill="url(#vignette)" />`;
  return { defs, layers };
}

/**
 * Studio overlay (1920x1080 RGBA): wallpaper, macOS window chrome and soft shadow,
 * with a transparent rounded cutout where the recorded video shows through.
 */
function studioTemplateHtml({ title = "", url = "", badge = "", theme, watermark = true }) {
  const { defs, layers } = backdropSvgDefs(theme);
  const winX = FRAME_X;
  const winY = FRAME_Y - TITLEBAR_H;
  const winW = VIEWPORT.width;
  const winH = VIEWPORT.height + TITLEBAR_H;
  const r = RADIUS;
  const vx = FRAME_X;
  const vy = FRAME_Y;
  const vw = VIEWPORT.width;
  const vh = VIEWPORT.height;
  const displayUrl = url.replace(/^https?:\/\//, "").replace(/\/$/, "").slice(0, 64);
  const urlText = displayUrl || title;
  const pillW = 460;
  const pillX = winX + (winW - pillW) / 2;

  const svg = `
  <svg width="${CANVAS_W}" height="${CANVAS_H}" viewBox="0 0 ${CANVAS_W} ${CANVAS_H}" xmlns="http://www.w3.org/2000/svg">
    <defs>
      ${defs}
      <filter id="winShadow" x="-20%" y="-20%" width="140%" height="150%">
        <feDropShadow dx="0" dy="10" stdDeviation="10" flood-color="#000" flood-opacity="0.35" />
        <feDropShadow dx="0" dy="40" stdDeviation="46" flood-color="#000" flood-opacity="0.55" />
      </filter>
      <linearGradient id="titlebar" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color="${theme.chrome[0]}" />
        <stop offset="100%" stop-color="${theme.chrome[1]}" />
      </linearGradient>
      <mask id="cutout">
        <rect x="0" y="0" width="${CANVAS_W}" height="${CANVAS_H}" fill="white" />
        <path d="M ${vx} ${vy} H ${vx + vw} V ${vy + vh - r} Q ${vx + vw} ${vy + vh} ${vx + vw - r} ${vy + vh}
                 H ${vx + r} Q ${vx} ${vy + vh} ${vx} ${vy + vh - r} Z" fill="black" />
      </mask>
    </defs>

    <g mask="url(#cutout)">
      ${layers}
      <rect x="${winX}" y="${winY}" width="${winW}" height="${winH}" rx="${r}" fill="${theme.chrome[1]}" filter="url(#winShadow)" />
      <path d="M ${winX} ${winY + r} Q ${winX} ${winY} ${winX + r} ${winY} H ${winX + winW - r}
               Q ${winX + winW} ${winY} ${winX + winW} ${winY + r} V ${vy} H ${winX} Z" fill="url(#titlebar)" />
      <line x1="${winX}" y1="${vy - 0.5}" x2="${winX + winW}" y2="${vy - 0.5}" stroke="rgba(0,0,0,0.45)" />

      <g stroke="rgba(0,0,0,0.22)" stroke-width="0.8">
        <circle cx="${winX + 24}" cy="${winY + 22}" r="6.5" fill="#ff5f57" />
        <circle cx="${winX + 45}" cy="${winY + 22}" r="6.5" fill="#febc2e" />
        <circle cx="${winX + 66}" cy="${winY + 22}" r="6.5" fill="#28c840" />
      </g>

      <rect x="${pillX}" y="${winY + 8}" width="${pillW}" height="28" rx="8" fill="rgba(255,255,255,0.07)" stroke="rgba(255,255,255,0.09)" />
      ${
        displayUrl
          ? `<g transform="translate(${pillX + pillW / 2 - Math.min(urlText.length, 64) * 3.45 - 18}, ${winY + 15})" fill="none" stroke="rgba(203,213,225,0.75)" stroke-width="1.4">
               <rect x="1" y="6" width="10" height="8" rx="2" fill="rgba(203,213,225,0.75)" stroke="none" />
               <path d="M3.2 6 V4.2 a2.8 2.8 0 0 1 5.6 0 V6" />
             </g>`
          : ""
      }
      <text x="${pillX + pillW / 2}" y="${winY + 27}" text-anchor="middle" fill="#d4d8e1" font-size="13.5" font-weight="500">${escapeHtml(urlText)}</text>
      ${
        badge
          ? `<rect x="${winX + winW - 132}" y="${winY + 9}" width="114" height="26" rx="13" fill="rgba(255,255,255,0.08)" stroke="rgba(255,255,255,0.14)" />
             <text x="${winX + winW - 75}" y="${winY + 26.5}" text-anchor="middle" fill="#e2e8f0" font-size="12" font-weight="600">${escapeHtml(badge)}</text>`
          : ""
      }
    </g>

    <rect x="${winX + 0.5}" y="${winY + 0.5}" width="${winW - 1}" height="${winH - 1}" rx="${r}" fill="none" stroke="rgba(255,255,255,0.16)" />
    <line x1="${winX + r}" y1="${winY + 1.5}" x2="${winX + winW - r}" y2="${winY + 1.5}" stroke="rgba(255,255,255,0.10)" />

    ${
      watermark
        ? `<text x="${CANVAS_W / 2}" y="${CANVAS_H - 24}" text-anchor="middle" fill="rgba(255,255,255,0.42)" font-size="13" font-weight="500" letter-spacing="0.4">recorded with reelcap</text>`
        : ""
    }
  </svg>`;
  return pageShell(CANVAS_W, CANVAS_H, svg);
}

/** Opaque intro / outro title card on the same wallpaper. */
function titleCardHtml({ title, subtitle, kicker, theme }) {
  const { defs, layers } = backdropSvgDefs(theme);
  const body = `
  <svg style="position:absolute;inset:0" width="${CANVAS_W}" height="${CANVAS_H}" xmlns="http://www.w3.org/2000/svg">
    <defs>${defs}</defs>${layers}
  </svg>
  <div style="position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:22px;text-align:center;padding:0 160px;">
    ${
      kicker
        ? `<div style="font-size:18px;font-weight:600;color:${theme.accent};letter-spacing:0.08em;text-transform:uppercase;
              padding:8px 18px;border-radius:999px;background:rgba(255,255,255,0.06);border:1px solid rgba(255,255,255,0.12);">${escapeHtml(kicker)}</div>`
        : ""
    }
    <div style="font-size:76px;font-weight:700;letter-spacing:-0.035em;line-height:1.05;color:#fff;
                text-shadow:0 8px 40px rgba(0,0,0,0.35);max-width:1500px;">${escapeHtml(title)}</div>
    ${
      subtitle
        ? `<div style="font-size:28px;font-weight:450;color:rgba(226,232,240,0.72);letter-spacing:-0.01em;max-width:1300px;">${escapeHtml(subtitle)}</div>`
        : ""
    }
  </div>`;
  return pageShell(CANVAS_W, CANVAS_H, body, false);
}

/** Caption pill (step chip + text) rendered as a transparent PNG and composited over the video. */
function captionPillHtml(text, label, accent) {
  const body = `
  <div id="wrap" style="display:inline-block;padding:34px 40px;">
    <div style="display:flex;align-items:center;gap:14px;padding:11px 26px 11px 11px;border-radius:999px;
                background:rgba(14,16,24,0.86);border:1px solid rgba(255,255,255,0.16);
                box-shadow:0 18px 40px rgba(0,0,0,0.42),inset 0 1px 0 rgba(255,255,255,0.08);
                color:#f8fafc;font-size:22px;font-weight:600;letter-spacing:-0.015em;white-space:nowrap;">
      ${
        label
          ? `<span style="display:inline-flex;align-items:center;justify-content:center;min-width:40px;height:38px;padding:0 12px;border-radius:999px;
                    background:${accent};color:#04121f;font-size:16px;font-weight:800;font-variant-numeric:tabular-nums;
                    box-shadow:0 0 22px ${accent}88;">${escapeHtml(label)}</span>`
          : `<span style="width:12px;height:12px;margin-left:10px;border-radius:999px;background:${accent};box-shadow:0 0 14px ${accent};"></span>`
      }
      <span style="max-width:1200px;overflow:hidden;text-overflow:ellipsis;">${escapeHtml(text)}</span>
    </div>
  </div>`;
  return pageShell(1600, 300, body);
}

/** Vertical divider with a round grab handle for the before/after slider. */
function sliderHandleHtml(accent) {
  const w = 72;
  const h = VIEWPORT.height;
  const body = `
  <div style="position:absolute;left:${w / 2 - 1.5}px;top:0;width:3px;height:${h}px;background:#fff;
              box-shadow:0 0 0 1px rgba(0,0,0,0.12),0 0 24px rgba(255,255,255,0.55),0 0 46px ${accent}66;"></div>
  <div style="position:absolute;left:${w / 2 - 26}px;top:${h / 2 - 26}px;width:52px;height:52px;border-radius:999px;
              background:#fff;box-shadow:0 8px 26px rgba(0,0,0,0.35),0 0 0 4px rgba(255,255,255,0.28);
              display:flex;align-items:center;justify-content:center;gap:6px;">
    <svg width="30" height="16" viewBox="0 0 30 16" fill="#0f172a"><path d="M9 1 L1 8 L9 15 Z" /><path d="M21 1 L29 8 L21 15 Z" /></svg>
  </div>`;
  return { html: pageShell(w, h, body), width: w, height: h };
}

/** Bake a floating label chip onto a screenshot (top-left for Before, top-right for After). */
function labeledShotHtml(imgPath, label, side, tone) {
  const b64 = fs.readFileSync(imgPath).toString("base64");
  const dot = tone === "after" ? "#22c55e" : "#f87171";
  const pos = side === "right" ? "right:28px" : "left:28px";
  const body = `
  <img src="data:image/png;base64,${b64}" style="position:absolute;inset:0;width:${VIEWPORT.width}px;height:${VIEWPORT.height}px;" />
  <div style="position:absolute;top:26px;${pos};display:flex;align-items:center;gap:10px;padding:10px 18px 10px 14px;border-radius:999px;
              background:rgba(12,14,22,0.82);border:1px solid rgba(255,255,255,0.16);color:#fff;font-size:17px;font-weight:650;
              letter-spacing:-0.01em;box-shadow:0 12px 30px rgba(0,0,0,0.32);backdrop-filter:blur(12px);">
    <span style="width:10px;height:10px;border-radius:999px;background:${dot};box-shadow:0 0 12px ${dot};"></span>${escapeHtml(label)}
  </div>`;
  return pageShell(VIEWPORT.width, VIEWPORT.height, body, false);
}

/* ------------------------------------------------------------------------ */
/* Camera: smooth auto-zoom that follows the action                           */
/* ------------------------------------------------------------------------ */

const ZOOM_ACTIONS = new Set(["click", "fill", "type", "hover", "assert_text"]);

/**
 * Turn action events into overlapping zoom windows. Close-together actions
 * are chained so the camera stays zoomed in and glides between targets
 * instead of bouncing in and out.
 */
export function buildZoomWindows(events, durationSec, { lead = 0.9, hold = 1.3, ramp = 0.7, maxWindows = 12 } = {}) {
  const pts = events.filter((ev) => ZOOM_ACTIONS.has(ev.action) && typeof ev.x === "number" && typeof ev.y === "number");
  const windows = [];
  for (const ev of pts) {
    const t = ev.tMs / 1000;
    const start = Math.max(0.15, t - lead);
    const end = Math.min(durationSec - 0.3, t + hold);
    if (end - start < ramp) continue;
    const prev = windows[windows.length - 1];
    // Bridge short gaps: keep zoom up and let the pan blend between targets.
    if (prev && start - prev.end < 1.1) {
      prev.end = Math.max(prev.end, start + ramp);
    }
    windows.push({ start, end, x: ev.x, y: ev.y, ramp });
    if (windows.length >= maxWindows) break;
  }
  return windows;
}

function buildZoomFilter(windows, maxZoom = 1.3, scale = 1) {
  if (!windows.length) return null;
  const T = `(in/${FPS})`;
  // smoothstep(edge0, edge1, T) with clip(), ffmpeg-expression form
  const ss = (a, b) => {
    const u = `clip((${T}-${a.toFixed(3)})/${(b - a).toFixed(3)},0,1)`;
    return `(${u}*${u}*(3-2*${u}))`;
  };
  const weights = windows.map((w) => `(${ss(w.start, w.start + w.ramp)}*(1-${ss(w.end - w.ramp, w.end)}))`);
  const env = `min(1,${weights.join("+")})`;
  const zExpr = `1+${(maxZoom - 1).toFixed(3)}*${env}`;

  const nx = (w) => Math.min(0.78, Math.max(0.22, w.x / VIEWPORT.width)).toFixed(4);
  const ny = (w) => Math.min(0.78, Math.max(0.22, w.y / VIEWPORT.height)).toFixed(4);
  const den = `(0.000001+${weights.join("+")})`;
  const fx = `((${windows.map((w, i) => `${weights[i]}*${nx(w)}`).join("+")})/${den})`;
  const fy = `((${windows.map((w, i) => `${weights[i]}*${ny(w)}`).join("+")})/${den})`;
  const xExpr = `max(0,min(iw-iw/zoom,iw*${fx}-iw/zoom/2))`;
  const yExpr = `max(0,min(ih-ih/zoom,ih*${fy}-ih/zoom/2))`;

  // Supersample before zoompan so sub-pixel pans stay smooth at 60 fps.
  // 4k frames are already captured at 2x, so they only need normalizing.
  const superSample = scale > 1 ? 1 : 2;
  const outW = VIEWPORT.width * scale;
  const outH = VIEWPORT.height * scale;
  return [
    `scale=${outW * superSample}:${outH * superSample}:flags=lanczos`,
    `zoompan=z='${zExpr}':x='${xExpr}':y='${yExpr}':d=1:s=${outW}x${outH}:fps=${FPS}`,
  ].join(",");
}

/* ------------------------------------------------------------------------ */
/* Demo video                                                                 */
/* ------------------------------------------------------------------------ */

/**
 * Render a 1920x1080 (or 3840x2160 with scale 2) 60 fps H.264 MP4 (and optional GIF) from captured frames:
 * intro card -> framed recording with smooth auto-zoom -> outro card.
 */
export async function renderDemoVideo({
  concatPath,
  outDir,
  events = [],
  captions = [],
  accent,
  durationSec,
  title = "Product Demo",
  subtitle = "",
  url = "",
  zoom = true,
  intro = true,
  makeGif = false,
  theme: themeName,
  watermark = true,
  keepIntermediates = false,
  scale = 1,
}) {
  fs.mkdirSync(outDir, { recursive: true });
  const workDir = path.join(outDir, ".work");
  fs.mkdirSync(workDir, { recursive: true });
  const theme = resolveTheme(themeName);
  const S = scale;

  const templatePath = path.join(workDir, "studio-template.png");
  const cardPath = path.join(workDir, "title-card.png");
  let host = "";
  try {
    host = url ? new URL(url).host : "";
  } catch {
    host = "";
  }
  const jobs = [
    { outPath: templatePath, width: CANVAS_W, height: CANVAS_H, scale: S, transparent: true, html: studioTemplateHtml({ title, url, theme, watermark }) },
  ];
  if (intro) {
    jobs.push({
      outPath: cardPath,
      width: CANVAS_W,
      height: CANVAS_H,
      scale: S,
      html: titleCardHtml({ title, subtitle: subtitle || host, kicker: "Demo", theme }),
    });
  }
  const mainDur = Math.max(1, durationSec || 8);
  const capAccent = accent || theme.accent;
  const capSegments = captions
    .map((c, i) => ({
      text: c.text,
      label: c.label,
      a: Math.max(0, c.tMs / 1000),
      b: i + 1 < captions.length ? captions[i + 1].tMs / 1000 : mainDur - 0.15,
      png: path.join(workDir, `caption-${i}.png`),
    }))
    .filter((c) => c.b - c.a > 0.4);
  for (const c of capSegments) {
    jobs.push({ outPath: c.png, width: 1600, height: 300, scale: S, selector: "#wrap", html: captionPillHtml(c.text, c.label, capAccent) });
  }
  await renderPngs(jobs);

  const windows = zoom ? buildZoomWindows(events, mainDur) : [];
  const zoomChain = buildZoomFilter(windows, 1.3, S);

  const INTRO = 1.9;
  const XF_IN = 0.7;
  const OUTRO = 1.6;
  const XF_OUT = 0.8;

  const graph = [
    `[0:v]fps=${FPS},${zoomChain ? `${zoomChain},` : `scale=${VIEWPORT.width * S}:${VIEWPORT.height * S}:flags=lanczos,`}pad=${CANVAS_W * S}:${CANVAS_H * S}:${FRAME_X * S}:${FRAME_Y * S}:color=${theme.chrome[1].replace("#", "0x")}[canvas]`,
    `[canvas][1:v]overlay=0:0:format=auto[cap0]`,
  ];
  const inputs = ["-f", "concat", "-safe", "0", "-i", concatPath, "-i", templatePath];

  // Captions: fade + slide up, pinned to the bottom of the window (unaffected by zoom).
  const capBottom = (FRAME_Y + VIEWPORT.height - 4) * S;
  capSegments.forEach((c, i) => {
    const idx = 2 + i;
    inputs.push("-loop", "1", "-framerate", String(FPS), "-t", mainDur.toFixed(3), "-i", c.png);
    const a = c.a.toFixed(3);
    const b = c.b.toFixed(3);
    const outFade = Math.max(c.a + 0.3, c.b - 0.22).toFixed(3);
    const u = `clip((t-${a})/0.45,0,1)`;
    graph.push(
      `[${idx}:v]format=rgba,fade=t=in:st=${a}:d=0.3:alpha=1,fade=t=out:st=${outFade}:d=0.22:alpha=1[capimg${i}]`,
      `[cap${i}][capimg${i}]overlay=x=(main_w-overlay_w)/2:y='${capBottom}-overlay_h+${18 * S}*(1-${u}*${u}*(3-2*${u}))':eval=frame:enable='between(t,${a},${b})'[cap${i + 1}]`,
    );
  });
  graph.push(`[cap${capSegments.length}]format=yuv420p,setsar=1,settb=AVTB[main]`);
  const cardIdx = 2 + capSegments.length;

  if (intro) {
    inputs.push("-loop", "1", "-framerate", String(FPS), "-t", String(INTRO), "-i", cardPath);
    inputs.push("-loop", "1", "-framerate", String(FPS), "-t", String(OUTRO), "-i", cardPath);
    const off1 = INTRO - XF_IN;
    const off2 = off1 + mainDur - XF_OUT - 0.05;
    graph.push(
      `[${cardIdx}:v]fps=${FPS},format=yuv420p,setsar=1,settb=AVTB[cin]`,
      `[${cardIdx + 1}:v]fps=${FPS},format=yuv420p,setsar=1,settb=AVTB[cout]`,
      `[cin][main]xfade=transition=fade:duration=${XF_IN}:offset=${off1.toFixed(3)}[x1]`,
      `[x1][cout]xfade=transition=fade:duration=${XF_OUT}:offset=${off2.toFixed(3)}[outv]`,
    );
  } else {
    graph.push(`[main]fade=t=in:st=0:d=0.35,fade=t=out:st=${Math.max(0, mainDur - 0.45).toFixed(3)}:d=0.45[outv]`);
  }

  const mp4Path = path.join(outDir, "demo.mp4");
  const graphArgs = await filterGraphArgs(graph.join(";\n"), workDir, "demo");
  await runFfmpeg([...inputs, ...graphArgs, "-map", "[outv]", ...encodeArgs(S), mp4Path]);

  let gifPath = null;
  if (makeGif) {
    gifPath = path.join(outDir, "demo.gif");
    const palettePath = path.join(workDir, "palette.png");
    await runFfmpeg(["-i", mp4Path, "-vf", "fps=20,scale=1080:-1:flags=lanczos,palettegen=stats_mode=diff", palettePath]);
    await runFfmpeg([
      "-i", mp4Path, "-i", palettePath,
      "-lavfi", "fps=20,scale=1080:-1:flags=lanczos[x];[x][1:v]paletteuse=dither=sierra2_4a",
      gifPath,
    ]);
  }

  if (!keepIntermediates) fs.rmSync(workDir, { recursive: true, force: true });
  return { mp4Path, gifPath, zoomWindows: windows.length };
}

/* ------------------------------------------------------------------------ */
/* Before / after                                                             */
/* ------------------------------------------------------------------------ */

/** Piecewise smoothstep keyframe curve as an ffmpeg expression of t. */
function keyframeExpr(keys) {
  let expr = String(keys[keys.length - 1][1]);
  for (let i = keys.length - 2; i >= 0; i -= 1) {
    const [t0, v0] = keys[i];
    const [t1, v1] = keys[i + 1];
    const u = `clip((t-${t0})/${(t1 - t0).toFixed(3)},0,1)`;
    const seg = v0 === v1 ? `${v0}` : `(${v0}+(${v1 - v0})*${u}*${u}*(3-2*${u}))`;
    expr = `if(lt(t,${t1}),${seg},${expr})`;
  }
  return expr;
}

/**
 * Render comparison.png (side by side) and before-after.mp4: an eased slider wipe
 * with a glowing divider handle, labeled Before/After chips, inside the studio frame.
 */
export async function renderBeforeAfter({
  beforePath,
  afterPath,
  outDir,
  beforeLabel = "Before",
  afterLabel = "After",
  title = "UI Before & After",
  theme: themeName,
  watermark = true,
  keepIntermediates = false,
  scale = 1,
}) {
  fs.mkdirSync(outDir, { recursive: true });
  const workDir = path.join(outDir, ".work");
  fs.mkdirSync(workDir, { recursive: true });
  const theme = resolveTheme(themeName);
  const S = scale;
  const comparisonPath = path.join(outDir, "comparison.png");

  const beforeB64 = fs.readFileSync(beforePath).toString("base64");
  const afterB64 = fs.readFileSync(afterPath).toString("base64");
  const { defs, layers } = backdropSvgDefs(theme);
  const compH = 1000;
  const comparisonHtml = pageShell(
    CANVAS_W,
    compH,
    `
  <svg style="position:absolute;inset:0" width="${CANVAS_W}" height="${compH}" xmlns="http://www.w3.org/2000/svg"><defs>${defs}</defs>${layers}</svg>
  <div style="position:absolute;inset:0;padding:56px 64px;display:flex;flex-direction:column;gap:36px;color:#fff;">
    <div style="font-size:38px;font-weight:700;letter-spacing:-0.03em;text-align:center;">${escapeHtml(title)}</div>
    <div style="display:grid;grid-template-columns:1fr 1fr;gap:40px;flex:1;align-items:center;">
      ${[
        [beforeLabel, beforeB64, "#f87171"],
        [afterLabel, afterB64, "#22c55e"],
      ]
        .map(
          ([label, b64, dot]) => `
        <div style="border-radius:16px;overflow:hidden;background:${theme.chrome[1]};border:1px solid rgba(255,255,255,0.16);
                    box-shadow:0 30px 70px rgba(0,0,0,0.5);">
          <div style="height:40px;display:flex;align-items:center;gap:8px;padding:0 16px;background:linear-gradient(${theme.chrome[0]},${theme.chrome[1]});
                      border-bottom:1px solid rgba(0,0,0,0.4);font-size:15px;font-weight:600;">
            <span style="width:11px;height:11px;border-radius:99px;background:#ff5f57"></span>
            <span style="width:11px;height:11px;border-radius:99px;background:#febc2e"></span>
            <span style="width:11px;height:11px;border-radius:99px;background:#28c840"></span>
            <span style="margin-left:auto;display:flex;align-items:center;gap:8px;">
              <span style="width:9px;height:9px;border-radius:99px;background:${dot};box-shadow:0 0 10px ${dot}"></span>${escapeHtml(label)}
            </span>
          </div>
          <img src="data:image/png;base64,${b64}" style="display:block;width:100%;" />
        </div>`,
        )
        .join("")}
    </div>
  </div>`,
    false,
  );

  const beforeLabeled = path.join(workDir, "before-labeled.png");
  const afterLabeled = path.join(workDir, "after-labeled.png");
  const handlePath = path.join(workDir, "slider-handle.png");
  const templatePath = path.join(workDir, "wipe-template.png");
  const handle = sliderHandleHtml(theme.accent);

  await renderPngs([
    { outPath: comparisonPath, width: CANVAS_W, height: compH, scale: S, html: comparisonHtml },
    { outPath: beforeLabeled, width: VIEWPORT.width, height: VIEWPORT.height, scale: S, html: labeledShotHtml(beforePath, beforeLabel, "right", "before") },
    { outPath: afterLabeled, width: VIEWPORT.width, height: VIEWPORT.height, scale: S, html: labeledShotHtml(afterPath, afterLabel, "left", "after") },
    { outPath: handlePath, width: handle.width, height: handle.height, scale: S, transparent: true, html: handle.html },
    { outPath: templatePath, width: CANVAS_W, height: CANVAS_H, scale: S, transparent: true, html: studioTemplateHtml({ title, theme, watermark }) },
  ]);

  // Slider position p(t): 0 = all Before, 1 = all After.
  const D = 10.6;
  const P = keyframeExpr([
    [0, 0],
    [1.1, 0],
    [3.2, 1],
    [4.6, 1],
    [5.9, 0.5],
    [7.9, 0.5],
    [9.1, 1],
    [D, 1],
  ]);
  const W = VIEWPORT.width * S;
  const H = VIEWPORT.height * S;
  const split = `(-${50 * S}+${W + 100 * S}*(${P}))`;

  const graph = [
    `color=c=black:s=${W}x${H}:r=${FPS}:d=${D}[blk]`,
    `color=c=white:s=${W}x${H}:r=${FPS}:d=${D}[wht]`,
    `[blk][wht]overlay=x='${split}-${W}':y=0:eval=frame,format=gray[mask]`,
    `[1:v]fps=${FPS},format=rgba[aft]`,
    `[aft][mask]alphamerge[afta]`,
    `[0:v]fps=${FPS},format=rgba[bef]`,
    `[bef][afta]overlay=0:0:shortest=1[mix]`,
    `[mix][2:v]overlay=x='${split}-overlay_w/2':y=0:eval=frame:shortest=1[wiped]`,
    `[wiped]pad=${CANVAS_W * S}:${CANVAS_H * S}:${FRAME_X * S}:${FRAME_Y * S}:color=${theme.chrome[1].replace("#", "0x")}[canvas]`,
    `[canvas][3:v]overlay=0:0:format=auto,format=yuv420p,setsar=1,fade=t=in:st=0:d=0.4,fade=t=out:st=${(D - 0.5).toFixed(2)}:d=0.5[outv]`,
  ];

  const wipeMp4Path = path.join(outDir, "before-after.mp4");
  const graphArgs = await filterGraphArgs(graph.join(";\n"), workDir, "wipe");
  const loop = (p) => ["-loop", "1", "-framerate", String(FPS), "-t", String(D), "-i", p];
  await runFfmpeg([
    ...loop(beforeLabeled),
    ...loop(afterLabeled),
    ...loop(handlePath),
    "-i", templatePath,
    ...graphArgs,
    "-map", "[outv]",
    "-t", String(D),
    ...encodeArgs(S),
    wipeMp4Path,
  ]);

  if (!keepIntermediates) fs.rmSync(workDir, { recursive: true, force: true });
  return { comparisonPath, wipeMp4Path };
}
