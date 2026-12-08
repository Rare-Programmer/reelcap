import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { z } from "zod";
import {
  captureBeforeAfterDemo,
  captureSnapshotDemo,
  recordFlowDemo,
  runBuiltInDemo,
} from "./engine.js";
import { RESOLUTIONS } from "./runner.js";
import { THEME_NAMES } from "./themes.js";
import { VERSION } from "./version.js";

const stepSchema = z.object({
  action: z.enum(["goto", "click", "fill", "type", "hover", "press", "scroll", "wait", "assert_text"]),
  selector: z.string().optional().describe("CSS or Playwright selector for the target element"),
  url: z.string().optional().describe("Destination URL for goto"),
  value: z.string().optional().describe("Text value for fill or type"),
  key: z.string().optional().describe("Keyboard key for press, e.g. Enter or Control+K (shown as keycaps)"),
  text: z.string().optional().describe("Expected text substring for assert_text"),
  caption: z.string().optional().describe("Caption shown at the bottom of the video during this step"),
  ms: z.number().optional().describe("Wait duration in ms (wait)"),
  x: z.number().optional().describe("Horizontal scroll offset (scroll)"),
  y: z.number().optional().describe("Vertical scroll offset (scroll)"),
  moveMs: z.number().optional().describe("Cursor travel time in ms"),
  pauseMs: z.number().optional().describe("Pause after the step in ms"),
  delayMs: z.number().optional().describe("Per-keystroke delay for fill/type in ms"),
});

const resolutionSchema = z
  .enum(RESOLUTIONS)
  .optional()
  .describe("Output resolution: 1080p (1920x1080, default) or 4k (3840x2160, slower render, bigger file)");

const themeSchema = z.enum(THEME_NAMES).optional().describe(`Wallpaper theme: ${THEME_NAMES.join(", ")}`);

function asResult(fn) {
  return async (args, extra) => {
    // Renders can take a minute or more. If the client asked for progress, send a
    // heartbeat so clients that reset their timeout on progress keep waiting.
    const progressToken = extra?._meta?.progressToken;
    let tick = 0;
    const heartbeat =
      progressToken !== undefined && extra?.sendNotification
        ? setInterval(() => {
            tick += 1;
            extra
              .sendNotification({
                method: "notifications/progress",
                params: { progressToken, progress: tick, message: "Recording and rendering..." },
              })
              .catch(() => {});
          }, 5000)
        : null;
    try {
      const result = await fn(args);
      return { content: [{ type: "text", text: JSON.stringify(result, null, 2) }] };
    } catch (err) {
      return { isError: true, content: [{ type: "text", text: String(err?.message || err) }] };
    } finally {
      if (heartbeat) clearInterval(heartbeat);
    }
  };
}

export async function startMcpServer() {
  const server = new McpServer({ name: "reelcap", version: VERSION });

  server.tool(
    "record_flow",
    "Drive a running web app through a list of steps and render a polished 1080p60 or 4K60 demo MP4: macOS window frame, smooth cursor, click ripples, auto-zoom, step captions, intro/outro title cards. Returns file paths.",
    {
      url: z.string().describe("Starting URL of the running web app (e.g. http://localhost:3000)"),
      title: z.string().optional().describe("Video title (intro card + window bar)"),
      subtitle: z.string().optional().describe("Intro card subtitle"),
      name: z.string().optional().describe("Short slug for the output folder"),
      steps: z.array(stepSchema).describe("Ordered browser steps to execute and record"),
      theme: themeSchema,
      resolution: resolutionSchema,
      accent: z.string().optional().describe("Accent color (hex) for cursor ripple, focus ring and caption chip"),
      zoom: z.boolean().optional().default(true).describe("Smooth auto-zoom toward the active element"),
      intro: z.boolean().optional().default(true).describe("Add intro and outro title cards"),
      cursor: z.boolean().optional().default(true).describe("Show the animated cursor"),
      captions: z.boolean().optional().default(true).describe("Show step captions"),
      stepNumbers: z.boolean().optional().default(true).describe("Show 1/N step counter in captions"),
      watermark: z.boolean().optional().default(true).describe("Small 'recorded with reelcap' footer"),
      makeGif: z.boolean().optional().default(false).describe("Also export demo.gif"),
      outDir: z.string().optional().describe("Output directory (default: ./captures/<name>-<timestamp>)"),
    },
    asResult((args) => recordFlowDemo(args, args.outDir)),
  );

  server.tool(
    "before_after",
    "Screenshot two URLs (e.g. main vs feature branch) and render comparison.png plus an animated slider-wipe before-after.mp4.",
    {
      beforeUrl: z.string().describe("URL of the before state"),
      afterUrl: z.string().describe("URL of the after state"),
      beforeLabel: z.string().optional().default("Before"),
      afterLabel: z.string().optional().default("After"),
      title: z.string().optional().default("UI Before & After"),
      theme: themeSchema,
      resolution: resolutionSchema,
      watermark: z.boolean().optional().default(true),
      outDir: z.string().optional().describe("Output directory"),
    },
    asResult((args) => captureBeforeAfterDemo(args)),
  );

  server.tool(
    "snapshot_ui",
    "Take a clean 1600x900 screenshot of a running web app URL.",
    {
      url: z.string().describe("URL to capture"),
      outPath: z.string().optional().describe("PNG output path"),
      fullPage: z.boolean().optional().default(false),
    },
    asResult((args) => captureSnapshotDemo(args)),
  );

  server.tool(
    "run_builtin_demo",
    "Boot the bundled sample checkout app and record a full demo (MP4 + GIF + before/after). Useful to verify the install works.",
    {
      outDir: z.string().optional().describe("Output directory"),
      theme: themeSchema,
      resolution: resolutionSchema,
      intro: z.boolean().optional().default(true).describe("Add intro and outro title cards"),
    },
    asResult((args) => runBuiltInDemo(args.outDir, { theme: args.theme, resolution: args.resolution, intro: args.intro })),
  );

  const transport = new StdioServerTransport();
  await server.connect(transport);
}
