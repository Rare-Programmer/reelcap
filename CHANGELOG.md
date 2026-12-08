# Changelog

All notable changes to this project are documented here. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and the project uses [Semantic Versioning](https://semver.org/).

## Unreleased

- Not published to npm. Install and run straight from GitHub: `npx -y github:Rare-Programmer/reelcap` or `npm i -g github:Rare-Programmer/reelcap`.
- 4K output: `--4k` / `--resolution 4k` on the CLI and a `resolution` option on every MCP tool. Pages are captured at 2x pixel density and rendered at 3840x2160 @ 60 fps.
- `reelcap demo --no-intro` and an `intro` option on `run_builtin_demo`.

## [0.2.0] - 2026-12-08

### Added
- Wallpaper themes: `aurora`, `midnight`, `sunset`, `graphite`, plus a custom `accent` color.
- Step captions with a `1/N` counter, composited outside the zoom so they are never cropped.
- Keycap overlay for `press` steps.
- Intro and outro title cards with crossfades.
- Slider-wipe `before-after.mp4` with a divider handle and labels.
- `reelcap sample` command to serve the bundled sample app.
- `--theme`, `--no-intro`, `--no-cursor`, `--no-captions`, `--no-watermark`, `--keep`, `--version` CLI flags.
- `REELCAP_BROWSER_PATH` and `REELCAP_NO_SANDBOX` env vars.
- Unit tests and GitHub Actions CI.

### Changed
- Output is 1920x1080 at 60 fps, H.264 High, CRF 14.
- macOS-style cursor with curved trackpad travel and a press animation; hides while typing.
- Smoother auto-zoom that blends between nearby targets instead of bouncing.
- MCP tools return `isError` results instead of crashing the server.

## [0.1.0] - 2026-12-08

### Added
- First version: MCP server and CLI, `record_flow`, `before_after`, `snapshot_ui`, `run_builtin_demo`.
