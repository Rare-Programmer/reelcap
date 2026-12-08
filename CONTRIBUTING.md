# Contributing

Thanks for helping out. Bug reports, ideas and pull requests are all welcome.

## Setup

```bash
git clone https://github.com/Rare-Programmer/reelcap.git
cd reelcap
npm install
npx playwright install chromium
```

You also need FFmpeg 6+ on your `PATH`.

## Develop

```bash
npm run test:unit        # fast, no browser
npm test                 # unit + end-to-end smoke test (renders real videos)
npm run demo -- --open   # record the sample app and open the preview
node bin/reelcap.js run examples/checkout-flow.json --keep   # keep raw frames in captures/<name>/.work
```

Set `DEBUG=1` to get full stack traces from the CLI.

## Project layout

```
bin/            CLI entry
src/cli.js      argument parsing and commands
src/mcp.js      MCP server (stdio) and tool schemas
src/engine.js   high-level API used by both CLI and MCP
src/runner.js   Playwright capture: steps, overlay control, frame stream
src/overlay.js  in-page cursor, ripple, focus ring, keycaps
src/renderer.js FFmpeg filter graphs, title cards, captions, GIF
src/themes.js   wallpaper themes
src/sample-app.js bundled demo app
examples/       ready-to-run flows
test/           node:test suites
```

See [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) for how a recording becomes a video.

## Pull requests

- Keep PRs focused; one feature or fix per PR.
- Run `npm test` before opening the PR.
- For visual changes, attach a short clip or a frame grab.
- Add a line to `CHANGELOG.md` under an `Unreleased` heading.
- Never commit generated output (`captures/`) or anything machine-specific (absolute paths, env files).

## Adding a theme

Add an entry to `THEMES` in `src/themes.js` (background gradient, blob colors, accent, text colors). The CLI and MCP schema pick it up automatically; add it to the README themes list by hand.

## Code of conduct

Be kind and assume good intent. Harassment of any kind is not tolerated.
