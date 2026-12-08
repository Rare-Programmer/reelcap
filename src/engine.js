import path from "node:path";
import { writePreviewPage } from "./preview.js";
import { renderBeforeAfter, renderDemoVideo } from "./renderer.js";
import { capturePairScreenshots, captureSingleScreenshot, resolveScale, runFlowCapture } from "./runner.js";
import { getDefaultDemoFlow, startSampleApp } from "./sample-app.js";

export function defaultOutDir(name = "demo") {
  const safe = String(name)
    .toLowerCase()
    .replace(/[^a-z0-9-_]+/g, "-")
    .replace(/^-+|-+$/g, "") || "demo";
  return path.resolve(process.cwd(), "captures", `${safe}-${Date.now()}`);
}

export async function recordFlowDemo(flow, outDir = defaultOutDir(flow.name || "flow")) {
  const capture = await runFlowCapture(flow, outDir);
  const rendered = await renderDemoVideo({
    concatPath: capture.concatPath,
    outDir,
    events: capture.events,
    captions: flow.captions !== false && flow.captionMode !== "page" ? capture.captions : [],
    accent: flow.accent,
    durationSec: capture.videoDurationSec,
    title: flow.title || flow.name || "Product Demo",
    subtitle: flow.subtitle,
    url: flow.url,
    zoom: flow.zoom !== false,
    intro: flow.intro !== false,
    makeGif: Boolean(flow.makeGif),
    theme: flow.theme,
    watermark: flow.watermark !== false,
    keepIntermediates: Boolean(flow.keepIntermediates),
    scale: resolveScale(flow.resolution),
  });

  const previewPath = writePreviewPage({
    outDir,
    title: flow.title || flow.name || "reelcap Demo",
    mp4Path: rendered.mp4Path,
    gifPath: rendered.gifPath,
    events: capture.events,
  });

  return {
    outDir,
    mp4Path: rendered.mp4Path,
    gifPath: rendered.gifPath,
    posterPath: capture.posterPath,
    eventsPath: capture.eventsPath,
    previewPath,
    durationMs: capture.durationMs,
    zoomWindows: rendered.zoomWindows,
    eventCount: capture.events.length,
  };
}

export async function captureBeforeAfterDemo({
  beforeUrl,
  afterUrl,
  outDir = defaultOutDir("before-after"),
  beforeLabel = "Before",
  afterLabel = "After",
  title = "UI Before & After",
  theme,
  watermark = true,
  resolution,
}) {
  const scale = resolveScale(resolution);
  const shots = await capturePairScreenshots(beforeUrl, afterUrl, outDir, scale);
  const rendered = await renderBeforeAfter({
    beforePath: shots.beforePath,
    afterPath: shots.afterPath,
    outDir,
    beforeLabel,
    afterLabel,
    title,
    theme,
    watermark,
    scale,
  });

  const previewPath = writePreviewPage({
    outDir,
    title,
    wipeMp4Path: rendered.wipeMp4Path,
    comparisonPath: rendered.comparisonPath,
  });

  return {
    outDir,
    beforePath: shots.beforePath,
    afterPath: shots.afterPath,
    comparisonPath: rendered.comparisonPath,
    wipeMp4Path: rendered.wipeMp4Path,
    previewPath,
  };
}

export async function captureSnapshotDemo({ url, outPath, fullPage = false }) {
  const targetPath = outPath || path.join(defaultOutDir("snapshot"), "snapshot.png");
  return captureSingleScreenshot(url, targetPath, fullPage);
}

/**
 * Self-contained demo: boots the built-in sample app, records both the checkout flow
 * and the v1-vs-v2 before/after comparison, and writes a unified preview.html.
 */
export async function runBuiltInDemo(outDir = path.resolve(process.cwd(), "captures", "latest-demo"), options = {}) {
  const app = await startSampleApp(0);
  try {
    const scale = resolveScale(options.resolution);
    const flow = { ...getDefaultDemoFlow(app.url), resolution: options.resolution };
    const capture = await runFlowCapture(flow, outDir);
    const rendered = await renderDemoVideo({
      concatPath: capture.concatPath,
      outDir,
      events: capture.events,
      captions: capture.captions,
      durationSec: capture.videoDurationSec,
      title: flow.title,
      subtitle: flow.subtitle,
      url: flow.url,
      zoom: true,
      intro: options.intro !== false,
      makeGif: true,
      theme: options.theme,
      scale,
    });

    const shots = await capturePairScreenshots(`${app.url}/v1`, `${app.url}/`, outDir, scale);
    const ba = await renderBeforeAfter({
      beforePath: shots.beforePath,
      afterPath: shots.afterPath,
      outDir,
      beforeLabel: "Legacy v1",
      afterLabel: "Polished v2",
      title: "PulsePay Checkout Redesign",
      theme: options.theme,
      scale,
    });

    const previewPath = writePreviewPage({
      outDir,
      title: "PulsePay Checkout · Demo & Before/After",
      mp4Path: rendered.mp4Path,
      gifPath: rendered.gifPath,
      wipeMp4Path: ba.wipeMp4Path,
      comparisonPath: ba.comparisonPath,
      events: capture.events,
    });

    return {
      outDir,
      mp4Path: rendered.mp4Path,
      gifPath: rendered.gifPath,
      wipeMp4Path: ba.wipeMp4Path,
      comparisonPath: ba.comparisonPath,
      posterPath: capture.posterPath,
      eventsPath: capture.eventsPath,
      previewPath,
      durationMs: capture.durationMs,
      zoomWindows: rendered.zoomWindows,
      eventCount: capture.events.length,
    };
  } finally {
    await app.close();
  }
}
