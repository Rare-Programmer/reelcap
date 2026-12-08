#!/usr/bin/env node
import { runCli } from "../src/cli.js";

runCli().catch((err) => {
  console.error(process.env.DEBUG ? err?.stack || String(err) : `reelcap: ${err?.message || err}`);
  process.exit(1);
});
