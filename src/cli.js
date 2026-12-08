import { spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import {
  captureBeforeAfterDemo,
  captureSnapshotDemo,
  recordFlowDemo,
  runBuiltInDemo,
} from "./engine.js";
import { startMcpServer } from "./mcp.js";
import { startSampleApp } from "./sample-app.js";
import { THEME_NAMES } from "./themes.js";
import { VERSION } from "./version.js";

const BOOLEAN_FLAGS = new Set(["open", "gif", "no-zoom", "no-intro", "no-watermark", "no-cursor", "no-captions", "full", "keep", "help", "version", "4k"]);

export function parseFlags(argv) {
  const positional = [];
  const flags = {};
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === "-h") {
      flags.help = true;
    } else if (arg === "-v") {
      flags.version = true;
    } else if (arg.startsWith("--")) {
      const [key, inline] = arg.slice(2).split("=", 2);
      if (inline !== undefined) {
        flags[key] = inline;
      } else if (BOOLEAN_FLAGS.has(key)) {
        flags[key] = true;
      } else {
        const next = argv[i + 1];
        if (next === undefined || next.startsWith("--")) {
          flags[key] = true;
        } else {
          flags[key] = next;
          i += 1;
        }
      }
    } else {
      positional.push(arg);
    }
  }
  return { positional, flags };
}

function openFile(filePath) {
  const opts = { detached: true, stdio: "ignore" };
  if (process.platform === "win32") spawn("cmd", ["/c", "start", "", filePath], opts).unref();
  else if (process.platform === "darwin") spawn("open", [filePath], opts).unref();
  else spawn("xdg-open", [filePath], opts).unref();
}

function theme(flags) {
  if (typeof flags.theme !== "string") return undefined;
  if (!THEME_NAMES.includes(flags.theme)) {
    throw new Error(`Unknown theme "${flags.theme}". Available: ${THEME_NAMES.join(", ")}`);
  }
  return flags.theme;
}

function resolution(flags) {
  if (flags["4k"]) return "4k";
  return typeof flags.resolution === "string" ? flags.resolution : undefined;
}

function outDir(flags) {
  return typeof flags.out === "string" ? path.resolve(flags.out) : undefined;
}

const USAGE = `reelcap v${VERSION}
Record polished demo videos of web apps, from your terminal or any MCP-capable coding agent.

Usage:
  reelcap demo [--out <dir>] [--theme <name>] [--4k] [--no-intro] [--open]
      Record the bundled sample app (checkout flow + before/after). Good first run.

  reelcap run <flow.json> [options]
      Run a JSON flow against any URL and render demo.mp4.
        --out <dir>        output directory (default ./captures/<name>-<timestamp>)
        --theme <name>     ${THEME_NAMES.join(" | ")}
        --gif              also export demo.gif
        --4k               render 3840x2160 instead of 1920x1080 (same as --resolution 4k)
        --resolution <r>   1080p (default) | 4k
        --no-zoom          disable auto-zoom
        --no-intro         skip intro/outro title cards
        --no-cursor        hide the cursor
        --no-captions      hide step captions
        --no-watermark     hide the "recorded with reelcap" footer
        --keep             keep intermediate frames in <out>/.work
        --open             open preview.html when done

  reelcap diff <before-url> <after-url> [--title "..."] [--before-label "..."] [--after-label "..."] [--theme <name>] [--4k] [--out <dir>] [--open]
      Screenshot two URLs and render comparison.png + before-after.mp4.

  reelcap snapshot <url> [--out <file.png>] [--full]
      Save a clean 1600x900 screenshot.

  reelcap sample [--port 4173]
      Serve the bundled sample app (/ = polished, /v1 = legacy) to try flows against.

  reelcap mcp
      Start the MCP server on stdio (tools: record_flow, before_after, snapshot_ui, run_builtin_demo).

Env:
  REELCAP_BROWSER_PATH   use a specific Chrome/Edge/Chromium executable
  REELCAP_NO_SANDBOX=1   launch Chromium with --no-sandbox (containers)`;

function print(result) {
  console.log(JSON.stringify(result, null, 2));
}

export async function runCli(argv = process.argv.slice(2)) {
  const { positional, flags } = parseFlags(argv);
  const cmd = positional[0];

  if (flags.version) {
    console.log(VERSION);
    return;
  }
  if (!cmd || cmd === "help" || flags.help) {
    console.log(USAGE);
    return;
  }

  switch (cmd) {
    case "mcp":
      await startMcpServer();
      return;

    case "demo": {
      const result = await runBuiltInDemo(outDir(flags), { theme: theme(flags), resolution: resolution(flags), intro: !flags["no-intro"] });
      print(result);
      if (flags.open) openFile(result.previewPath);
      return;
    }

    case "run": {
      const flowPath = positional[1];
      if (!flowPath) throw new Error("Usage: reelcap run <flow.json>");
      const flow = JSON.parse(fs.readFileSync(path.resolve(flowPath), "utf8"));
      if (!flow.url) throw new Error(`${flowPath}: "url" is required`);
      if (flags["no-zoom"]) flow.zoom = false;
      if (flags["no-intro"]) flow.intro = false;
      if (flags["no-cursor"]) flow.cursor = false;
      if (flags["no-captions"]) flow.captions = false;
      if (flags["no-watermark"]) flow.watermark = false;
      if (flags.keep) flow.keepIntermediates = true;
      if (flags.gif) flow.makeGif = true;
      if (theme(flags)) flow.theme = theme(flags);
      if (resolution(flags)) flow.resolution = resolution(flags);
      const result = await recordFlowDemo(flow, outDir(flags));
      print(result);
      if (flags.open) openFile(result.previewPath);
      return;
    }

    case "diff": {
      const [, beforeUrl, afterUrl] = positional;
      if (!beforeUrl || !afterUrl) throw new Error("Usage: reelcap diff <before-url> <after-url>");
      const result = await captureBeforeAfterDemo({
        beforeUrl,
        afterUrl,
        outDir: outDir(flags),
        title: typeof flags.title === "string" ? flags.title : undefined,
        beforeLabel: typeof flags["before-label"] === "string" ? flags["before-label"] : undefined,
        afterLabel: typeof flags["after-label"] === "string" ? flags["after-label"] : undefined,
        theme: theme(flags),
        watermark: !flags["no-watermark"],
        resolution: resolution(flags),
      });
      print(result);
      if (flags.open) openFile(result.previewPath);
      return;
    }

    case "snapshot": {
      const url = positional[1];
      if (!url) throw new Error("Usage: reelcap snapshot <url>");
      print(await captureSnapshotDemo({ url, outPath: typeof flags.out === "string" ? path.resolve(flags.out) : undefined, fullPage: Boolean(flags.full) }));
      return;
    }

    case "sample": {
      const port = Number(flags.port || 4173);
      const app = await startSampleApp(port);
      console.log(`Sample app running at ${app.url}  (legacy version: ${app.url}/v1). Ctrl+C to stop.`);
      await new Promise(() => {});
      return;
    }

    default:
      throw new Error(`Unknown command "${cmd}". Run "reelcap --help".`);
  }
}
