---
name: reelcap
description: Record polished demo MP4s, GIFs and before/after UI comparisons of a running web app. Use after shipping a UI change, fixing a visual bug, or when the user wants a video or screenshot for a PR, changelog or social post.
---

# reelcap

Turns a running web app into a 1080p60 demo video with a macOS window frame, smooth cursor, auto-zoom, step captions and title cards.

## Before you record

1. Make sure the app is running and reachable (start the dev server yourself if needed).
2. Pick selectors you have verified exist on the page. Prefer stable ones: `#id`, `[data-testid=...]`, `role=button[name="Save"]`, `text=Sign up`.
3. Keep flows short: 4 to 10 steps, one caption per meaningful step.

## Option 1: MCP tools (preferred)

Server config:

```json
{
  "mcpServers": {
    "reelcap": { "command": "npx", "args": ["-y", "github:Rare-Programmer/reelcap", "mcp"] }
  }
}
```

Tools:
- `record_flow`: `url`, `title`, `steps`, optional `subtitle`, `theme` (`aurora`, `midnight`, `sunset`, `graphite`), `accent`, `zoom`, `intro`, `makeGif`, `outDir`. Writes `demo.mp4`, optional `demo.gif`, `poster.png`, `events.json`, `preview.html`.
- `before_after`: `beforeUrl`, `afterUrl`, optional labels and `title`. Writes `comparison.png` and a slider-wipe `before-after.mp4`.
- `snapshot_ui`: `url`, optional `outPath`, `fullPage`. Clean 1600x900 PNG.
- `run_builtin_demo`: no input needed. Records the bundled sample app; use it to check the install.

Step actions: `goto`, `click`, `hover`, `fill`, `type`, `press`, `scroll`, `wait`, `assert_text`. Every step accepts `caption`, `moveMs`, `pauseMs`.

Example `record_flow` call:

```json
{
  "url": "http://localhost:3000",
  "title": "Invite a teammate",
  "steps": [
    { "action": "click", "selector": "text=Settings", "caption": "Open settings" },
    { "action": "click", "selector": "text=Members", "caption": "Go to members" },
    { "action": "fill", "selector": "input[type=email]", "value": "sam@example.com", "caption": "Enter their email" },
    { "action": "click", "selector": "role=button[name=\"Send invite\"]", "caption": "Send the invite" },
    { "action": "assert_text", "selector": "body", "text": "Invite sent", "caption": "Done" }
  ]
}
```

## Option 2: CLI

```bash
npx -y github:Rare-Programmer/reelcap demo --open
npx -y github:Rare-Programmer/reelcap run flow.json --gif --theme midnight
npx -y github:Rare-Programmer/reelcap diff http://localhost:3000 http://localhost:3001 --title "New pricing page"
npx -y github:Rare-Programmer/reelcap snapshot http://localhost:3000 --out shot.png
```

## After recording

- Report the returned `mp4Path` (and `gifPath` if made) to the user.
- If a step fails, the error names the step and selector. Fix the selector and re-run rather than dropping the step.
- Do not put real credentials or personal data into `fill` values; recordings show everything typed.

## Requirements

Node 20.11+, FFmpeg 6+ on PATH, and Chromium (`npx playwright install chromium`) or `REELCAP_BROWSER_PATH` pointing at Chrome/Edge.
