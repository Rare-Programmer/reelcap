import fs from "node:fs";
import path from "node:path";
import { launchBrowser } from "./browser.js";
import { overlayInitScript } from "./overlay.js";

export const VIEWPORT = { width: 1600, height: 900 };

/** Output resolutions: layout stays in 1080p CSS pixels, 4k renders everything at 2x device pixels. */
export const RESOLUTIONS = ["1080p", "4k"];

export function resolveScale(resolution) {
  if (resolution === undefined || resolution === null || resolution === "") return 1;
  const r = String(resolution).toLowerCase();
  if (r === "1080p" || r === "1080") return 1;
  if (r === "4k" || r === "2160p" || r === "2160" || r === "uhd") return 2;
  throw new Error(`Unknown resolution "${resolution}". Use one of: ${RESOLUTIONS.join(", ")}`);
}

async function getTargetPoint(locator) {
  await locator.scrollIntoViewIfNeeded();
  const box = await locator.boundingBox();
  if (!box) {
    throw new Error("Target element is not visible on screen");
  }
  return {
    x: box.x + box.width / 2,
    y: box.y + box.height / 2,
    box,
  };
}

async function moveCursorToTarget(page, target, moveMs = 680) {
  await page.evaluate(
    async ({ x, y, box, moveMs: ms }) => {
      if (window.__captureFocusBox) window.__captureFocusBox(box);
      if (window.__captureMoveTo) await window.__captureMoveTo(x, y, ms);
    },
    { x: target.x, y: target.y, box: target.box, moveMs },
  );
}

async function setCaption(page, caption, stepLabel) {
  if (!caption) return;
  await page.evaluate(
    ({ text, label }) => {
      if (window.__captureCaption) window.__captureCaption(text, label);
    },
    { text: caption, label: stepLabel || "" },
  );
}

async function setCursorVisible(page, visible) {
  await page.evaluate((v) => {
    if (window.__captureCursorVisible) window.__captureCursorVisible(v);
  }, visible);
}

async function executeStep(page, step, recordEvent, stepLabel) {
  const caption = step.caption || "";
  if (caption) {
    await setCaption(page, caption, stepLabel);
  }

  switch (step.action) {
    case "goto": {
      await page.goto(step.url, { waitUntil: "networkidle", timeout: 30000 });
      if (caption) await setCaption(page, caption, stepLabel);
      recordEvent({ action: "goto", url: step.url, caption });
      await page.waitForTimeout(step.waitMs ?? 700);
      break;
    }

    case "wait": {
      const ms = step.ms ?? 900;
      recordEvent({ action: "wait", ms, caption });
      await page.waitForTimeout(ms);
      break;
    }

    case "hover": {
      const locator = page.locator(step.selector).first();
      await locator.waitFor({ state: "visible", timeout: 15000 });
      const target = await getTargetPoint(locator);
      await moveCursorToTarget(page, target, step.moveMs ?? 660);
      await locator.hover();
      recordEvent({ action: "hover", selector: step.selector, caption, ...target });
      await page.waitForTimeout(step.pauseMs ?? 650);
      break;
    }

    case "click": {
      const locator = page.locator(step.selector).first();
      await locator.waitFor({ state: "visible", timeout: 15000 });
      const target = await getTargetPoint(locator);
      await moveCursorToTarget(page, target, step.moveMs ?? 680);
      await page.waitForTimeout(90);
      await page.evaluate(({ x, y }) => {
        if (window.__capturePulse) window.__capturePulse(x, y);
      }, target);
      await page.waitForTimeout(140);
      await locator.click();
      recordEvent({ action: "click", selector: step.selector, caption, ...target });
      await page.waitForTimeout(step.pauseMs ?? 850);
      break;
    }

    case "fill":
    case "type": {
      const locator = page.locator(step.selector).first();
      await locator.waitFor({ state: "visible", timeout: 15000 });
      const target = await getTargetPoint(locator);
      await moveCursorToTarget(page, target, step.moveMs ?? 640);
      await page.waitForTimeout(80);
      await page.evaluate(({ x, y }) => {
        if (window.__capturePulse) window.__capturePulse(x, y);
      }, target);
      await locator.click();
      if (step.clear !== false) {
        await locator.fill("");
      }
      await page.waitForTimeout(120);
      await setCursorVisible(page, false);
      await page.keyboard.type(String(step.value ?? ""), { delay: step.delayMs ?? 72 });
      recordEvent({
        action: step.action,
        selector: step.selector,
        value: String(step.value ?? ""),
        caption,
        ...target,
      });
      await page.waitForTimeout(step.pauseMs ?? 750);
      break;
    }

    case "press": {
      await page.evaluate((k) => {
        if (window.__captureKeys) window.__captureKeys(k);
      }, step.key);
      await page.waitForTimeout(180);
      await page.keyboard.press(step.key);
      recordEvent({ action: "press", key: step.key, caption });
      await page.waitForTimeout(step.pauseMs ?? 600);
      break;
    }

    case "scroll": {
      const deltaY = step.y ?? 420;
      const deltaX = step.x ?? 0;
      await page.evaluate(
        ({ dx, dy }) => window.scrollBy({ left: dx, top: dy, behavior: "smooth" }),
        { dx: deltaX, dy: deltaY },
      );
      recordEvent({ action: "scroll", dx: deltaX, dy: deltaY, caption });
      await page.waitForTimeout(step.pauseMs ?? 800);
      break;
    }

    case "assert_text": {
      const locator = page.locator(step.selector).first();
      await locator.waitFor({ state: "visible", timeout: 15000 });
      const actual = (await locator.innerText()).trim();
      if (!actual.toLowerCase().includes(String(step.text).toLowerCase())) {
        throw new Error(`Expected "${step.selector}" to include "${step.text}", got "${actual}"`);
      }
      const target = await getTargetPoint(locator);
      await moveCursorToTarget(page, target, step.moveMs ?? 520);
      recordEvent({ action: "assert_text", selector: step.selector, text: step.text, caption, ...target });
      await page.waitForTimeout(step.pauseMs ?? 1000);
      break;
    }

    default:
      throw new Error(`Unsupported step action: ${step.action}`);
  }
}

/**
 * Write an FFmpeg ffconcat manifest from timestamped screencast frames.
 */
function writeConcatManifest(frames, endSec, outDir) {
  const lines = ["ffconcat version 1.0"];
  for (let i = 0; i < frames.length; i += 1) {
    const cur = frames[i];
    const nextT = i + 1 < frames.length ? frames[i + 1].t : endSec;
    const dur = Math.max(0.012, nextT - cur.t);
    const rel = path.relative(outDir, cur.filePath).replaceAll("\\", "/");
    lines.push(`file '${rel}'`);
    lines.push(`duration ${dur.toFixed(4)}`);
  }
  const lastRel = path.relative(outDir, frames[frames.length - 1].filePath).replaceAll("\\", "/");
  lines.push(`file '${lastRel}'`);
  const concatPath = path.join(outDir, "frames.ffconcat");
  fs.writeFileSync(concatPath, lines.join("\n"));
  return concatPath;
}

/**
 * Run a browser flow, capture high-FPS CDP screencast frames + poster + action events.
 */
export async function runFlowCapture(flow, outDir) {
  fs.mkdirSync(outDir, { recursive: true });
  const workDir = path.join(outDir, ".work");
  const framesDir = path.join(workDir, "frames");
  fs.rmSync(framesDir, { recursive: true, force: true });
  fs.mkdirSync(framesDir, { recursive: true });

  const scale = resolveScale(flow.resolution);
  const browser = await launchBrowser();
  const context = await browser.newContext({
    viewport: VIEWPORT,
    deviceScaleFactor: scale,
  });

  await context.addInitScript(overlayInitScript, {
    showCursor: flow.cursor !== false,
    // Captions are composited by the renderer by default so they stay put while the camera zooms.
    showCaptions: flow.captions !== false && flow.captionMode === "page",
    accent: flow.accent,
  });

  const page = await context.newPage();
  const cdp = await context.newCDPSession(page);

  const frames = [];
  let frameSeq = 0;
  let capturing = true;

  cdp.on("Page.screencastFrame", async (ev) => {
    await cdp.send("Page.screencastFrameAck", { sessionId: ev.sessionId }).catch(() => {});
    if (!capturing) return;
    frameSeq += 1;
    const filePath = path.join(framesDir, `f${String(frameSeq).padStart(6, "0")}.jpg`);
    fs.writeFileSync(filePath, Buffer.from(ev.data, "base64"));
    const t = typeof ev.metadata?.timestamp === "number" ? ev.metadata.timestamp : Date.now() / 1000;
    frames.push({ filePath, t });
  });

  const events = [];
  const captions = [];
  let startedAt = Date.now();
  const recordEvent = (ev) => {
    events.push({
      tMs: Date.now() - startedAt,
      ...ev,
    });
  };

  try {
    await page.goto(flow.url, { waitUntil: "networkidle", timeout: 30000 });
    await cdp.send("Page.startScreencast", {
      format: "jpeg",
      quality: 98,
      maxWidth: VIEWPORT.width * scale,
      maxHeight: VIEWPORT.height * scale,
      everyNthFrame: 1,
    });

    // Guarantee frame 0 exists immediately even before the first cursor move.
    const initialFramePath = path.join(framesDir, "f000000.jpg");
    await page.screenshot({ path: initialFramePath, type: "jpeg", quality: 98 });
    frames.push({ filePath: initialFramePath, t: Date.now() / 1000 });
    // Event timestamps are relative to the first video frame so zoom windows line up exactly.
    startedAt = Date.now();

    recordEvent({ action: "start", url: flow.url, caption: flow.title || "" });
    await page.waitForTimeout(750);

    const steps = flow.steps || [];
    const captioned = steps.filter((st) => st.caption).length;
    let captionIndex = 0;
    for (const [stepIndex, step] of steps.entries()) {
      let stepLabel = "";
      if (step.caption && flow.stepNumbers !== false && captioned > 1) {
        captionIndex += 1;
        stepLabel = `${captionIndex}/${captioned}`;
      }
      if (step.caption) {
        const last = captions[captions.length - 1];
        if (!last || last.text !== step.caption) {
          captions.push({ tMs: Date.now() - startedAt, text: step.caption, label: stepLabel });
        }
      }
      try {
        await executeStep(page, step, recordEvent, stepLabel);
      } catch (err) {
        const target = step.selector ? ` "${step.selector}"` : step.url ? ` ${step.url}` : "";
        err.message = `Step ${stepIndex + 1} (${step.action}${target}) failed: ${err.message.split("\n")[0]}`;
        throw err;
      }
    }

    await page.evaluate(() => {
      if (window.__captureFocusBox) window.__captureFocusBox(null);
    });
    await page.waitForTimeout(1600);

    capturing = false;
    await cdp.send("Page.stopScreencast").catch(() => {});

    const endSec = Date.now() / 1000;
    const posterPath = path.join(outDir, "poster.png");
    await page.screenshot({ path: posterPath });
    const finalUrl = page.url();
    const pageTitle = await page.title();

    await page.close();
    await context.close();

    // Sort frames monotonically in case async write completed out of order.
    frames.sort((a, b) => a.t - b.t);
    const concatPath = writeConcatManifest(frames, endSec, workDir);
    const videoDurationSec = Math.max(0.5, endSec - frames[0].t);

    const durationMs = Date.now() - startedAt;
    const eventsPath = path.join(outDir, "events.json");
    fs.writeFileSync(
      eventsPath,
      JSON.stringify({ name: flow.name, url: flow.url, durationMs, frameCount: frames.length, events, captions }, null, 2),
    );

    return {
      concatPath,
      frameCount: frames.length,
      videoDurationSec,
      workDir,
      posterPath,
      eventsPath,
      events,
      captions,
      durationMs,
      finalUrl,
      pageTitle,
    };
  } catch (err) {
    await context.close().catch(() => {});
    throw err;
  } finally {
    await browser.close().catch(() => {});
  }
}

/**
 * Capture clean screenshots of two URLs at identical viewport dimensions.
 */
export async function capturePairScreenshots(beforeUrl, afterUrl, outDir, scale = 1) {
  fs.mkdirSync(outDir, { recursive: true });
  const browser = await launchBrowser();
  const context = await browser.newContext({
    viewport: VIEWPORT,
    deviceScaleFactor: scale,
  });

  try {
    const page = await context.newPage();

    await page.goto(beforeUrl, { waitUntil: "networkidle", timeout: 30000 });
    await page.waitForTimeout(350);
    const beforePath = path.join(outDir, "before.png");
    await page.screenshot({ path: beforePath });

    await page.goto(afterUrl, { waitUntil: "networkidle", timeout: 30000 });
    await page.waitForTimeout(350);
    const afterPath = path.join(outDir, "after.png");
    await page.screenshot({ path: afterPath });

    return { beforePath, afterPath };
  } finally {
    await browser.close().catch(() => {});
  }
}

/**
 * Capture a single screenshot of any URL.
 */
export async function captureSingleScreenshot(url, outPath, fullPage = false) {
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  const browser = await launchBrowser();
  const context = await browser.newContext({
    viewport: VIEWPORT,
    deviceScaleFactor: 1,
  });

  try {
    const page = await context.newPage();
    await page.goto(url, { waitUntil: "networkidle", timeout: 30000 });
    await page.waitForTimeout(350);
    await page.screenshot({ path: outPath, fullPage });
    return { screenshotPath: outPath, title: await page.title() };
  } finally {
    await browser.close().catch(() => {});
  }
}
