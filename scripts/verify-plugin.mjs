#!/usr/bin/env node
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import process from "node:process";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const pluginRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const requiredFiles = [
  ".codex-plugin/plugin.json",
  ".mcp.json",
  "README.md",
  "package.json",
  "scripts/git-bible.mjs",
  "mcp/server.mjs",
  "skills/git-bible/SKILL.md",
  "skills/git-danger-zone/SKILL.md",
  "skills/git-commit-discipline/SKILL.md",
  "hooks/pre-commit.mjs",
  "hooks/pre-push.mjs",
  "hooks/commit-msg.mjs",
  "agents/git-custodian.agent.md"
];

function fail(message) {
  process.stderr.write(`verify-plugin: ${message}\n`);
  process.exitCode = 1;
}

for (const file of requiredFiles) {
  if (!fs.existsSync(path.join(pluginRoot, file))) {
    fail(`missing ${file}`);
  }
}

const manifest = JSON.parse(fs.readFileSync(path.join(pluginRoot, ".codex-plugin", "plugin.json"), "utf8"));
if (manifest.name !== "git-bible") fail("manifest name must be git-bible");
if (manifest.hooks) fail("manifest must not declare hooks");
if (manifest.mcpServers && !fs.existsSync(path.join(pluginRoot, manifest.mcpServers))) {
  fail("manifest mcpServers path does not exist");
}

const cli = path.join(pluginRoot, "scripts", "git-bible.mjs");
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "git-bible-verify-"));
const checks = [
  [process.execPath, [cli, "--help"]],
  [process.execPath, [cli, "branch-plan", "verify plugin", "--json"]],
  [process.execPath, [cli, "repo-check", "--cwd", tmp, "--json"]]
];

for (const [cmd, args] of checks) {
  const result = spawnSync(cmd, args, {
    cwd: pluginRoot,
    encoding: "utf8",
    shell: false,
    windowsHide: true
  });

  if (args.includes("repo-check")) {
    if (result.status !== 1) fail(`expected non-git repo-check to exit 1, got ${result.status}`);
  } else if (result.status !== 0) {
    fail(`${cmd} ${args.join(" ")} exited ${result.status}`);
  }
}

fs.rmSync(tmp, { recursive: true, force: true });

if (!process.exitCode) {
  process.stdout.write("verify-plugin: ok\n");
}
