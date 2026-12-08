import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";

const projectRoot = path.resolve(import.meta.dirname, "..");
const outDir = path.join(projectRoot, "captures", "smoke-test");
fs.rmSync(outDir, { recursive: true, force: true });

const transport = new StdioClientTransport({
  command: "node",
  args: [path.join(projectRoot, "bin", "reelcap.js"), "mcp"],
  cwd: projectRoot,
});

const client = new Client({ name: "smoke-test-client", version: "1.0.0" });
await client.connect(transport);

try {
  const { tools } = await client.listTools();
  const names = tools.map((t) => t.name).sort();
  assert.deepEqual(names, ["before_after", "record_flow", "run_builtin_demo", "snapshot_ui"]);
  console.log("MCP tools verified:", names.join(", "));

  let progressEvents = 0;
  const res = await client.callTool(
    { name: "run_builtin_demo", arguments: { outDir } },
    undefined,
    {
      timeout: 60_000,
      resetTimeoutOnProgress: true,
      maxTotalTimeout: 600_000,
      onprogress: () => {
        progressEvents += 1;
      },
    },
  );
  assert.ok(progressEvents > 0, "expected progress heartbeats during the render");

  assert.ok(!res.isError, `MCP tool failed: ${res.content?.[0]?.text}`);
  const payload = JSON.parse(res.content[0].text);
  for (const key of ["mp4Path", "gifPath", "wipeMp4Path", "comparisonPath", "posterPath", "eventsPath", "previewPath"]) {
    assert.ok(payload[key] && fs.existsSync(payload[key]), `Missing artifact ${key}: ${payload[key]}`);
    assert.ok(fs.statSync(payload[key]).size > 0, `Empty artifact ${key}`);
  }

  // Verify 1080p60 H.264 MP4 stream dimensions via ffprobe.
  const probeRaw = execFileSync("ffprobe", [
    "-v", "error",
    "-select_streams", "v:0",
    "-show_entries", "stream=codec_name,width,height,r_frame_rate",
    "-of", "json",
    payload.mp4Path,
  ], { encoding: "utf8" });
  const probe = JSON.parse(probeRaw);
  assert.equal(probe.streams[0].codec_name, "h264");
  assert.equal(probe.streams[0].width, 1920);
  assert.equal(probe.streams[0].height, 1080);
  assert.equal(probe.streams[0].r_frame_rate, "60/1");

  // Intermediates are cleaned up unless explicitly kept.
  assert.ok(!fs.existsSync(path.join(outDir, ".work")), "work directory should be removed");

  console.log("Smoke test passed:", {
    durationMs: payload.durationMs,
    eventCount: payload.eventCount,
    zoomWindows: payload.zoomWindows,
    mp4Bytes: fs.statSync(payload.mp4Path).size,
    wipeBytes: fs.statSync(payload.wipeMp4Path).size,
  });
} finally {
  await client.close();
}
