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

const publishRepo = fs.mkdtempSync(path.join(os.tmpdir(), "git-bible-publish-"));
spawnSync("git", ["init", "-b", "main"], { cwd: publishRepo, encoding: "utf8", shell: false, windowsHide: true });
spawnSync("git", ["config", "user.name", "Example Maintainer"], { cwd: publishRepo, encoding: "utf8", shell: false, windowsHide: true });
spawnSync("git", ["config", "user.email", "maintainer@example.com"], { cwd: publishRepo, encoding: "utf8", shell: false, windowsHide: true });
fs.writeFileSync(path.join(publishRepo, "README.md"), "# Demo Package\n", "utf8");
fs.writeFileSync(path.join(publishRepo, "package.json"), `${JSON.stringify({ name: "demo-package", version: "0.1.0" }, null, 2)}\n`, "utf8");

const publishResult = spawnSync(process.execPath, [
  cli,
  "publish-github",
  "--cwd",
  publishRepo,
  "--repo",
  "example/demo-package",
  "--license",
  "MIT",
  "--copyright",
  "Example Maintainer",
  "--dry-run",
  "--json"
], {
  cwd: pluginRoot,
  encoding: "utf8",
  shell: false,
  windowsHide: true
});

if (publishResult.status !== 0) {
  fail(`publish-github dry run exited ${publishResult.status}`);
} else {
  try {
    const report = JSON.parse(publishResult.stdout);
    if (report.command !== "publish-github") fail("publish-github report has wrong command");
    if (!report.dryRun) fail("publish-github report must mark dry-run");
    if (!report.prep?.plannedFiles?.includes("LICENSE")) fail("publish-github must plan LICENSE creation");
    if (!report.prep?.commitPlan?.some((commit) => commit.message === "docs: add license")) {
      fail("publish-github must plan an atomic license commit");
    }
    if (!report.github?.remoteUrl?.includes("github.com/example/demo-package.git")) {
      fail("publish-github must plan the GitHub remote URL");
    }
    if (!report.next?.some((step) => step.includes("git push -u origin main"))) {
      fail("publish-github must plan the first push command");
    }
  } catch (error) {
    fail(`could not parse publish-github JSON: ${error.message}`);
  }
}

fs.rmSync(tmp, { recursive: true, force: true });
fs.rmSync(publishRepo, { recursive: true, force: true });

if (!process.exitCode) {
  process.stdout.write("verify-plugin: ok\n");
}
