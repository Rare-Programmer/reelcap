# Architecture

A recording goes through three stages: **capture**, **assets**, **render**.

```
flow.json / MCP args
        │
        ▼
 engine.js ── runner.js ──► Playwright page (1600x900)
                 │            ├─ overlay.js (Shadow DOM: cursor, ripple, focus ring, keycaps)
                 │            └─ CDP Page.startScreencast ─► JPEG frames + frames.ffconcat
                 │
                 └─ events.json (timestamped actions with screen boxes, captions)
        │
        ▼
 renderer.js
   ├─ renderPngs(): headless Chromium renders wallpaper, window chrome,
   │                title cards, caption pills, slider handle
   └─ FFmpeg filter graph (written to a .ffgraph file)
        ├─ scale 2x → zoompan (eased, driven by events) → scale back
        ├─ overlay into the rounded window on the wallpaper
        ├─ caption pills overlaid outside the zoom, faded in/out
        ├─ xfade intro / outro cards
        └─ libx264 High, CRF 14, 1920x1080 @ 60 fps → demo.mp4 (+ GIF)
```

## Capture

- `runner.js` launches Chromium through `browser.js`, injects `overlayInitScript()` and starts a CDP screencast. Each frame is saved as a JPEG and appended to an ffconcat manifest with its real duration, so playback timing matches wall-clock time even when frames arrive unevenly.
- Each step calls into the overlay (`__captureMoveTo`, `__capturePulse`, `__captureFocusBox`, `__captureKeys`) before Playwright performs the real action, so the cursor arrives before the click lands.
- Every action is logged with `tMs` and the target's bounding box. That log drives the camera.

## Camera

`buildZoomWindows()` turns the action log into zoom windows: each starts a little before the action (`lead`), holds after it (`hold`) and eases in/out (`ramp`). Windows closer than ~1.1 s are merged so the camera glides from one target to the next instead of zooming out and back in. `buildZoomFilter()` turns the windows into a single smoothstep-weighted `zoompan` expression. Frames are upscaled 2x before `zoompan` to avoid integer-pixel jitter.

## Assets

All static art is HTML/SVG rendered to transparent PNGs in one headless browser session. That keeps fonts, shadows and gradients consistent with what designers expect, and means FFmpeg only has to composite.

## Before / after

Two screenshots are placed in the same window frame. An animated alpha mask (`alphamerge`) wipes between them while a handle PNG tracks the divider; both follow the same keyframe expression.

## FFmpeg compatibility

Filter graphs are long, so they are written to a file. FFmpeg 7+ reads it with `-/filter_complex <file>`, older versions with `-filter_complex_script <file>`; the version is detected at runtime.
