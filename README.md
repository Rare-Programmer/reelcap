<div align="center">

# reelcap

**Turn any web app into a polished demo video, from your terminal or straight from your coding agent.**

[![GitHub stars](https://img.shields.io/github/stars/Rare-Programmer/reelcap?style=social)](https://github.com/Rare-Programmer/reelcap)
[![Follow @aka_govind on X](https://img.shields.io/badge/follow-%40aka__govind-000000?logo=x&logoColor=white)](https://x.com/aka_govind)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)

![reelcap demo](docs/media/demo.gif)

</div>

reelcap drives a real browser through your app, then renders a 1080p60 (or 4K60) MP4 with a macOS-style window, a smooth trackpad cursor, click ripples, a camera that zooms toward the action, step captions, and intro/outro title cards. It also renders before/after slider videos for UI changes.

It ships as an **MCP server** (Claude Code, Codex, Cursor, Antigravity, Windsurf, any MCP client) and a **CLI** (anything that can run a shell command).

> If reelcap saves you time, please **[star the repo](https://github.com/Rare-Programmer/reelcap)** and **[follow me on X @aka_govind](https://x.com/aka_govind)** for updates and new builds.

## Example output

Both videos below were recorded by reelcap from the bundled sample app with `npx -y github:Rare-Programmer/reelcap demo`.

**Demo video** (17 s, 1080p60): [watch demo.mp4](docs/media/demo.mp4)

[![Demo video poster](docs/media/poster.png)](docs/media/demo.mp4)

**Before / after** (10 s, 1080p60): [watch before-after.mp4](docs/media/before-after.mp4)

![Before/after slider preview](docs/media/before-after.gif)

**Side-by-side still**

![Side-by-side comparison](docs/media/comparison.png)

## Features

- **Agent-native**: one MCP config line and your agent can record its own work after shipping a UI change.
- **Looks good by default**: 1920x1080 @ 60 fps H.264 (or 3840x2160 with `--4k`), macOS window chrome, blurred-gradient wallpaper themes, soft shadows.
- **Real cursor feel**: macOS arrow, curved trackpad-style travel, press animation, hides while typing (like macOS does).
- **Smart camera**: smooth eased auto-zoom that glides between nearby targets instead of bouncing in and out.
- **Captions**: step captions with a `1/N` counter, composited outside the zoom so they never get cropped.
- **Keycaps**: `press` steps show the keys on screen (`⌘ K`, `⏎ Return`).
- **Before/after**: animated slider wipe with a divider handle and labels, plus a side-by-side PNG.
- **Extras**: optional GIF, poster frame, `events.json` timeline, and a local `preview.html`.

## Requirements

| Tool | Version | Notes |
| --- | --- | --- |
| Node.js | 20.11+ | |
| FFmpeg | 6+ (7+ recommended) | must be on `PATH` (`ffmpeg -version`) |
| Chromium | any recent | `npx playwright install chromium`, or point `REELCAP_BROWSER_PATH` at Chrome/Edge |

Install FFmpeg: `brew install ffmpeg` (macOS), `winget install Gyan.FFmpeg` (Windows), `sudo apt install ffmpeg` (Debian/Ubuntu).

## Quick start

reelcap is not on npm. It runs straight from this GitHub repo with `npx` (npm fetches it from GitHub), or from a local clone.

```bash
# 1. one-time browser download (skip if you set REELCAP_BROWSER_PATH)
npx playwright install chromium

# 2. record the bundled sample app and open the preview page
npx -y github:Rare-Programmer/reelcap demo --open
```

Output lands in `./captures/latest-demo/`:

```
demo.mp4            1080p60 demo with intro/outro, zoom and captions
demo.gif            GIF version
before-after.mp4    slider wipe between two versions
comparison.png      side-by-side still
poster.png          last frame, handy as a thumbnail
events.json         timestamped action log
preview.html        local page with everything above
```

### From source

```bash
git clone https://github.com/Rare-Programmer/reelcap.git
cd reelcap
npm install
npx playwright install chromium
npm run demo -- --open
```

## Use it from your coding agent (MCP)

Add the server to your client's MCP config. The same block works for Claude Code, Cursor, Codex, Antigravity, Windsurf and others:

```json
{
  "mcpServers": {
    "reelcap": {
      "command": "npx",
      "args": ["-y", "github:Rare-Programmer/reelcap", "mcp"]
    }
  }
}
```

Running from a local clone instead? Use `"command": "node"` and `"args": ["/absolute/path/to/reelcap/bin/reelcap.js", "mcp"]`.

Claude Code one-liner:

```bash
claude mcp add reelcap -- npx -y github:Rare-Programmer/reelcap mcp
```

Codex (`~/.codex/config.toml`):

```toml
[mcp_servers.reelcap]
command = "npx"
args = ["-y", "github:Rare-Programmer/reelcap", "mcp"]
```

Then ask your agent something like:

> Start the dev server, then use reelcap's `record_flow` to record signing up, creating a project and inviting a teammate. Use the sunset theme.

### MCP tools

| Tool | What it does | Key inputs |
| --- | --- | --- |
| `record_flow` | Runs steps against a URL and renders `demo.mp4` (+ optional GIF) | `url`, `steps`, `title`, `subtitle`, `theme`, `resolution`, `accent`, `zoom`, `intro`, `makeGif`, `outDir` |
| `before_after` | Screenshots two URLs, renders `before-after.mp4` + `comparison.png` | `beforeUrl`, `afterUrl`, `beforeLabel`, `afterLabel`, `title`, `theme`, `resolution` |
| `snapshot_ui` | Clean 1600x900 screenshot | `url`, `outPath`, `fullPage` |
| `run_builtin_demo` | Records the bundled sample app; good install check | `outDir`, `theme`, `resolution`, `intro` |

Every tool returns JSON with absolute paths to the files it wrote.

There is also a [`SKILL.md`](SKILL.md) for agents that load skills (Claude Code, Codex) so they know when and how to call it.

## Use it from the CLI

```bash
reelcap demo [--theme sunset] [--4k] [--no-intro] [--open]
reelcap run examples/checkout-flow.json --gif --4k --open
reelcap diff http://localhost:3000 http://localhost:3001 --title "New pricing page" --before-label main --after-label feature
reelcap snapshot http://localhost:3000 --out shot.png --full
reelcap sample --port 4173          # serve the bundled sample app
reelcap mcp                         # start the MCP server on stdio
reelcap --help
```

reelcap is installed straight from GitHub (it is not published on npm). Either prefix commands with `npx -y github:Rare-Programmer/reelcap`, or install it once globally:

```bash
npm i -g github:Rare-Programmer/reelcap
```

`run` options: `--out <dir>`, `--theme <name>`, `--4k` (or `--resolution 4k`), `--gif`, `--no-zoom`, `--no-intro`, `--no-cursor`, `--no-captions`, `--no-watermark`, `--keep` (keep intermediate frames), `--open`.

Try the bundled example end to end:

```bash
reelcap sample &                    # serves http://127.0.0.1:4173
reelcap run examples/checkout-flow.json --open
```

## Flow format

A flow is a JSON file (or the `record_flow` arguments) describing where to start and what to do:

```json
{
  "name": "signup",
  "title": "Sign up in 10 seconds",
  "subtitle": "acme.dev",
  "url": "http://localhost:3000",
  "theme": "aurora",
  "accent": "#38bdf8",
  "makeGif": true,
  "steps": [
    { "action": "click", "selector": "text=Get started", "caption": "Open sign up" },
    { "action": "fill", "selector": "#email", "value": "ada@example.com", "caption": "Enter your email" },
    { "action": "press", "key": "Enter", "caption": "Submit" },
    { "action": "assert_text", "selector": "h1", "text": "Welcome", "caption": "You're in" }
  ]
}
```

**Top-level options**

| Field | Default | Description |
| --- | --- | --- |
| `url` | required | Starting URL |
| `title` / `subtitle` | name / URL host | Text on the intro card and window bar |
| `name` | `flow` | Output folder slug |
| `theme` | `aurora` | `aurora`, `midnight`, `sunset`, `graphite` |
| `resolution` | `1080p` | `1080p` (1920x1080) or `4k` (3840x2160). 4K captures the page at 2x pixel density, so text stays sharp; renders take longer and files are bigger |
| `accent` | theme accent | Hex color for ripples, focus ring, caption chip |
| `zoom` | `true` | Smooth auto-zoom toward the active element |
| `intro` | `true` | Intro and outro title cards |
| `cursor` | `true` | Show the animated cursor |
| `captions` | `true` | Show step captions |
| `stepNumbers` | `true` | `1/N` counter in captions |
| `captionMode` | `video` | `video` (composited, zoom-proof) or `page` (inside the page) |
| `watermark` | `true` | Small "recorded with reelcap" footer |
| `makeGif` | `false` | Also export `demo.gif` |
| `keepIntermediates` | `false` | Keep raw frames in `<out>/.work` |

**Steps**

| Action | Fields | Notes |
| --- | --- | --- |
| `goto` | `url` | Navigate |
| `click` | `selector` | Cursor glides over, ripple, click |
| `hover` | `selector` | Cursor glides over, no click |
| `fill` / `type` | `selector`, `value`, `delayMs`, `clear` | Types character by character |
| `press` | `key` | e.g. `Enter`, `Escape`, `Control+K`; shown as keycaps |
| `scroll` | `x`, `y` | Smooth scroll by offset |
| `wait` | `ms` | Hold the frame |
| `assert_text` | `selector`, `text` | Fails the run if the text is missing |

All steps accept `caption`, `moveMs` (cursor travel time) and `pauseMs` (pause afterwards). Selectors are [Playwright selectors](https://playwright.dev/docs/other-locators), so CSS, `text=...` and `role=button[name="Save"]` all work.

## Use it as a library

```js
// npm i github:Rare-Programmer/reelcap
import { recordFlowDemo, captureBeforeAfterDemo } from "reelcap";

const result = await recordFlowDemo({
  url: "http://localhost:3000",
  title: "New dashboard",
  steps: [{ action: "click", selector: "#reports", caption: "Open reports" }],
});
console.log(result.mp4Path);
```

## Configuration

| Env var | Purpose |
| --- | --- |
| `REELCAP_BROWSER_PATH` | Use a specific Chrome / Edge / Chromium executable |
| `REELCAP_NO_SANDBOX=1` | Launch Chromium with `--no-sandbox` (auto-enabled when running as root on Linux) |
| `DEBUG=1` | Print full stack traces on CLI errors |

## How it works

1. **Capture**: Playwright opens a 1600x900 page, injects a Shadow DOM overlay (cursor, ripple, focus ring, keycaps) and streams compositor frames over CDP while the steps run. Every action is logged with its timestamp and screen position.
2. **Assets**: headless Chromium renders the wallpaper, window chrome, title cards and caption pills as PNGs.
3. **Render**: FFmpeg supersamples the frames, applies an eased zoom/pan driven by the action log, composites the window and captions, cross-fades the intro/outro, and encodes H.264 High at CRF 14.

See [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) for details.

## Troubleshooting

- **`ffmpeg was not found on PATH`**: install FFmpeg and open a new terminal.
- **`Could not launch Chromium`**: run `npx playwright install chromium`, or set `REELCAP_BROWSER_PATH`.
- **Selector timeouts**: the element must be visible within 15 s. Check the selector in your browser's devtools with `document.querySelector(...)`.
- **MCP call times out**: a full render can take a minute or more. The server sends progress heartbeats; if your client still gives up, raise its tool timeout (Claude Code: `MCP_TOOL_TIMEOUT=300000`).
- **Videos of `localhost` apps from an agent**: start the dev server first; the recorder does not start your app.

## Contributing

Issues and PRs are welcome. See [CONTRIBUTING.md](CONTRIBUTING.md).

## Support

If you find reelcap useful:

- Star the repo: [github.com/Rare-Programmer/reelcap](https://github.com/Rare-Programmer/reelcap)
- Follow me on X for updates: [@aka_govind](https://x.com/aka_govind)

## License

[MIT](LICENSE) © Govind ([@aka_govind](https://x.com/aka_govind))
