#!/usr/bin/env node
import { fileURLToPath } from "node:url";
import path from "node:path";
import { spawnSync } from "node:child_process";

const hookPath = fileURLToPath(import.meta.url);
const pluginRoot = path.resolve(path.dirname(hookPath), "..");
const cli = path.join(pluginRoot, "scripts", "git-bible.mjs");
const messageFile = process.argv[2];

const result = spawnSync(process.execPath, [cli, "commit-msg", messageFile ?? "", "--strict"], {
  stdio: "inherit"
});

process.exit(result.status ?? 1);
