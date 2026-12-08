import assert from "node:assert/strict";
import { test } from "node:test";
import { parseFlags } from "../src/cli.js";
import { buildZoomWindows } from "../src/renderer.js";
import { THEME_NAMES, resolveTheme } from "../src/themes.js";

test("parseFlags handles booleans, values and --key=value", () => {
  const { positional, flags } = parseFlags(["run", "flow.json", "--gif", "--theme", "sunset", "--out=dist", "--open"]);
  assert.deepEqual(positional, ["run", "flow.json"]);
  assert.equal(flags.gif, true);
  assert.equal(flags.theme, "sunset");
  assert.equal(flags.out, "dist");
  assert.equal(flags.open, true);
});

test("boolean flags never swallow the next positional", () => {
  const { positional, flags } = parseFlags(["run", "--gif", "flow.json"]);
  assert.deepEqual(positional, ["run", "flow.json"]);
  assert.equal(flags.gif, true);
});

test("zoom windows chain close actions and skip non-spatial ones", () => {
  const events = [
    { action: "start", tMs: 0 },
    { action: "click", tMs: 2000, x: 100, y: 100 },
    { action: "fill", tMs: 3200, x: 400, y: 300 },
    { action: "press", tMs: 3600 },
    { action: "click", tMs: 9000, x: 1200, y: 700 },
  ];
  const w = buildZoomWindows(events, 12);
  assert.equal(w.length, 3);
  // first window is extended to overlap the second, so the camera glides instead of bouncing
  assert.ok(w[0].end > w[1].start);
  // far-apart action gets its own window
  assert.ok(w[2].start > w[1].end);
  for (const win of w) assert.ok(win.end <= 12);
});

test("themes resolve with a safe fallback", () => {
  assert.ok(THEME_NAMES.includes("aurora"));
  for (const name of THEME_NAMES) {
    const t = resolveTheme(name);
    assert.equal(t.base.length, 2);
    assert.equal(t.chrome.length, 2);
  }
  assert.equal(resolveTheme("does-not-exist"), resolveTheme("aurora"));
});
