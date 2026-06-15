#!/usr/bin/env node
import { fileURLToPath } from "node:url";
import path from "node:path";
import { spawnSync } from "node:child_process";

const hookPath = fileURLToPath(import.meta.url);
const pluginRoot = path.resolve(path.dirname(hookPath), "..");
const cli = path.join(pluginRoot, "scripts", "git-bible.mjs");

const result = spawnSync(process.execPath, [cli, "conflicts", ...process.argv.slice(2)], {
  stdio: "inherit"
});

process.exit(result.status ?? 1);
