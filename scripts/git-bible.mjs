#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";
import process from "node:process";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const DEFAULT_CONFIG = {
  protectedBranches: ["main", "master", "dev", "develop", "release", "production"],
  branchTypes: ["feat", "fix", "docs", "test", "refactor", "chore", "perf", "ci", "revert"],
  defaultBranch: null,
  requireUpstream: true,
  requireCleanForPush: false,
  requireCleanForMerge: true,
  commitMessagePattern: "^(feat|fix|docs|test|refactor|chore|perf|ci|revert)(\\([a-z0-9._-]+\\))?!?: .{1,72}$"
};

const HELP = `Git Bible

Usage:
  node scripts/git-bible.mjs session-start [--github] [--repo owner/name] [--dry-run] [--cwd <path>]
  node scripts/git-bible.mjs doctor [--json] [--cwd <path>]
  node scripts/git-bible.mjs repo-check [--json] [--strict] [--cwd <path>]
  node scripts/git-bible.mjs branch-plan "<task>" [--type feat] [--issue 123] [--json]
  node scripts/git-bible.mjs push-check [--json] [--strict] [--cwd <path>]
  node scripts/git-bible.mjs merge-check [target] [--json] [--strict] [--cwd <path>]
  node scripts/git-bible.mjs conflicts [--json] [--cwd <path>]
  node scripts/git-bible.mjs commit-msg <message-file> [--strict] [--json]
  node scripts/git-bible.mjs install-hooks [--force] [--json] [--cwd <path>]
  node scripts/git-bible.mjs publish-github [--repo owner/name] [--license MIT] [--copyright name] [--visibility public|private] [--dry-run] [--no-push] [--cwd <path>]

Default checks are inspect-only. install-hooks, session-start, and publish-github
write only when called explicitly; use --dry-run to inspect publish/startup plans.
`;

function parseArgs(rawArgs) {
  const positionals = [];
  const flags = new Set();
  const values = {};
  const valueKeys = new Set(["cwd", "type", "issue", "repo", "license", "copyright", "visibility", "remote", "name"]);

  for (let index = 0; index < rawArgs.length; index += 1) {
    const arg = rawArgs[index];
    if (!arg.startsWith("--")) {
      positionals.push(arg);
      continue;
    }

    const [key, inlineValue] = arg.slice(2).split("=", 2);
    if (inlineValue !== undefined) {
      values[key] = inlineValue;
      continue;
    }

    const next = rawArgs[index + 1];
    if (valueKeys.has(key) && next && !next.startsWith("--")) {
      values[key] = next;
      index += 1;
      continue;
    }

    flags.add(key);
  }

  return { positionals, flags, values };
}

function runGit(args, cwd) {
  const result = spawnSync("git", args, {
    cwd,
    encoding: "utf8",
    shell: false,
    windowsHide: true
  });

  return {
    ok: result.status === 0,
    status: result.status ?? 1,
    stdout: (result.stdout ?? "").trim(),
    stderr: (result.stderr ?? "").trim(),
    args
  };
}

function unique(values) {
  return [...new Set(values.filter(Boolean))];
}

function hasHead(root) {
  return runGit(["rev-parse", "--verify", "HEAD"], root).ok;
}

function gitConfig(root, key) {
  const result = runGit(["config", "--get", key], root);
  return result.ok && result.stdout ? result.stdout : null;
}

function splitLines(text) {
  return text ? text.split(/\r?\n/).filter(Boolean) : [];
}

function listUntracked(root) {
  const result = runGit(["ls-files", "--others", "--exclude-standard"], root);
  return result.ok ? splitLines(result.stdout) : [];
}

function readJsonFile(file) {
  if (!fs.existsSync(file)) {
    return null;
  }

  return JSON.parse(fs.readFileSync(file, "utf8"));
}

function findLicenseFile(root) {
  for (const name of ["LICENSE", "LICENSE.md", "LICENSE.txt", "COPYING"]) {
    if (fs.existsSync(path.join(root, name))) {
      return name;
    }
  }

  return null;
}

function normalizeLicenseId(value) {
  if (!value) {
    return null;
  }

  const normalized = String(value).trim();
  if (/^(none|unlicensed)$/i.test(normalized)) {
    return "UNLICENSED";
  }

  if (/^mit$/i.test(normalized)) {
    return "MIT";
  }

  return normalized;
}

function licenseText(licenseId, holder) {
  const year = new Date().getFullYear();

  if (licenseId === "MIT") {
    return `MIT License

Copyright (c) ${year} ${holder}

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
`;
  }

  return null;
}

function packageName(root) {
  try {
    const parsed = readJsonFile(path.join(root, "package.json"));
    return typeof parsed?.name === "string" ? parsed.name : null;
  } catch {
    return null;
  }
}

function repoNameFromRoot(root, opts) {
  const explicit = opts.values.name;
  if (explicit) {
    return slugify(explicit);
  }

  const pkgName = packageName(root);
  if (pkgName) {
    const lastSegment = pkgName.split("/").pop();
    return slugify(lastSegment);
  }

  return slugify(path.basename(root));
}

function normalizeGithubRepo(value) {
  if (!value) {
    return null;
  }

  const trimmed = String(value).trim();
  const https = trimmed.match(/^https:\/\/github\.com\/([^/\s]+)\/([^/\s]+?)(?:\.git)?\/?$/i);
  if (https) {
    return `${https[1]}/${https[2]}`;
  }

  const ssh = trimmed.match(/^git@github\.com:([^/\s]+)\/([^/\s]+?)(?:\.git)?$/i);
  if (ssh) {
    return `${ssh[1]}/${ssh[2]}`;
  }

  const slug = trimmed.match(/^([^/\s]+)\/([^/\s]+)$/);
  return slug ? `${slug[1]}/${slug[2].replace(/\.git$/i, "")}` : null;
}

function githubRepoFromRemote(remoteUrl) {
  return normalizeGithubRepo(remoteUrl);
}

function githubRemoteUrl(repoSlug) {
  return `https://github.com/${repoSlug}.git`;
}

function commandAvailable(command) {
  return spawnSync(command, ["--version"], {
    encoding: "utf8",
    shell: false,
    windowsHide: true
  }).status === 0;
}

function ghUser(root) {
  const result = spawnSync("gh", ["api", "user", "--jq", ".login"], {
    cwd: root,
    encoding: "utf8",
    shell: false,
    windowsHide: true
  });

  return result.status === 0 && result.stdout.trim() ? result.stdout.trim() : null;
}

function remoteUrl(root, remoteName) {
  const result = runGit(["remote", "get-url", remoteName], root);
  return result.ok && result.stdout ? result.stdout : null;
}

function visibilityFromOpts(opts) {
  if (opts.values.visibility) {
    return opts.values.visibility === "private" ? "private" : "public";
  }

  if (opts.flags.has("private")) {
    return "private";
  }

  return "public";
}

function appendMissingLines(existing, requiredLines) {
  const currentLines = existing ? existing.replace(/\r\n/g, "\n").split("\n") : [];
  const present = new Set(currentLines.map((line) => line.trim()));
  const missing = requiredLines.filter((line) => !present.has(line));
  if (missing.length === 0) {
    return null;
  }

  const prefix = existing && !existing.endsWith("\n") ? "\n" : "";
  return `${existing ?? ""}${prefix}${missing.join("\n")}\n`;
}

function plannedWrite(file, content, group) {
  return { file, content, group };
}

function publishPrepPlan(root, opts) {
  const blockers = [];
  const warnings = [];
  const writes = [];
  const plannedFiles = [];
  const commitMap = new Map();
  const packagePath = path.join(root, "package.json");
  let packageData = null;

  try {
    packageData = readJsonFile(packagePath);
  } catch (error) {
    blockers.push(`Could not parse package.json: ${error.message}`);
  }

  const licenseFile = findLicenseFile(root);
  const requestedLicense = normalizeLicenseId(opts.values.license);
  const detectedLicense = normalizeLicenseId(packageData?.license);
  const licenseId = requestedLicense ?? detectedLicense ?? (licenseFile ? null : "MIT");
  const holder = opts.values.copyright
    ?? (typeof packageData?.author === "string" ? packageData.author : packageData?.author?.name)
    ?? gitConfig(root, "user.name")
    ?? "Project maintainers";

  if (!licenseFile && licenseId && licenseId !== "UNLICENSED") {
    const text = licenseText(licenseId, holder);
    if (!text) {
      blockers.push(`Unsupported license "${licenseId}". Use MIT or add a LICENSE file manually.`);
    } else {
      writes.push(plannedWrite("LICENSE", text, "license"));
      plannedFiles.push("LICENSE");
    }
  }

  if (packageData && licenseId && licenseId !== "UNLICENSED" && !packageData.license) {
    packageData.license = licenseId;
    writes.push(plannedWrite("package.json", `${JSON.stringify(packageData, null, 2)}\n`, "license"));
    plannedFiles.push("package.json");
  }

  const gitignorePath = path.join(root, ".gitignore");
  const gitignoreText = fs.existsSync(gitignorePath) ? fs.readFileSync(gitignorePath, "utf8") : "";
  const nextGitignore = appendMissingLines(gitignoreText, [
    "node_modules/",
    "*.log",
    ".env",
    ".env.*",
    "!.env.example",
    "coverage/",
    "dist/",
    "build/"
  ]);
  if (nextGitignore !== null) {
    writes.push(plannedWrite(".gitignore", nextGitignore, "hygiene"));
    plannedFiles.push(".gitignore");
  }

  const attributesPath = path.join(root, ".gitattributes");
  const attributesText = fs.existsSync(attributesPath) ? fs.readFileSync(attributesPath, "utf8") : "";
  const nextAttributes = appendMissingLines(attributesText, [
    "* text=auto",
    "*.mjs text eol=lf",
    "*.md text eol=lf",
    "*.json text eol=lf"
  ]);
  if (nextAttributes !== null) {
    writes.push(plannedWrite(".gitattributes", nextAttributes, "hygiene"));
    plannedFiles.push(".gitattributes");
  }

  for (const write of writes) {
    if (!commitMap.has(write.group)) {
      commitMap.set(write.group, []);
    }
    commitMap.get(write.group).push(write.file);
  }

  const commitPlan = [];
  if (commitMap.has("license")) {
    commitPlan.push({
      message: "docs: add license",
      files: unique(commitMap.get("license"))
    });
  }
  if (commitMap.has("hygiene")) {
    commitPlan.push({
      message: "chore: add publish hygiene files",
      files: unique(commitMap.get("hygiene"))
    });
  }

  if (!requestedLicense && !detectedLicense && !licenseFile) {
    warnings.push("No license was detected. Defaulting to MIT for autonomous GitHub publishing.");
  }

  return {
    ok: blockers.length === 0,
    blockers,
    warnings,
    license: licenseId ?? detectedLicense ?? (licenseFile ? "detected-file" : null),
    licenseFile: licenseFile ?? (writes.some((write) => write.file === "LICENSE") ? "LICENSE" : null),
    plannedFiles: unique(plannedFiles),
    writes,
    commitPlan
  };
}

function writePublishPrep(root, prep) {
  for (const write of prep.writes) {
    fs.writeFileSync(path.join(root, write.file), write.content, "utf8");
  }
}

function commitExactFiles(root, message, files) {
  if (files.length === 0) {
    return { message, files, skipped: true, reason: "no files" };
  }

  const add = runGit(["add", "--", ...files], root);
  if (!add.ok) {
    return { message, files, ok: false, error: add.stderr || add.stdout };
  }

  const diff = runGit(["diff", "--cached", "--quiet", "--", ...files], root);
  if (diff.status === 0) {
    return { message, files, skipped: true, reason: "no staged changes" };
  }

  const commit = runGit(["commit", "-m", message], root);
  return {
    message,
    files,
    ok: commit.ok,
    hash: commit.ok ? runGit(["rev-parse", "--short", "HEAD"], root).stdout : null,
    error: commit.ok ? null : commit.stderr || commit.stdout
  };
}

function baselineCommitPlan(root) {
  if (hasHead(root)) {
    return null;
  }

  const files = listUntracked(root);
  if (files.length === 0) {
    return null;
  }

  return {
    message: "chore: import project",
    files
  };
}

function resolveGithub(root, opts, dryRun) {
  const remoteName = opts.values.remote ?? "origin";
  const existingRemote = remoteUrl(root, remoteName);
  let repoSlug = normalizeGithubRepo(opts.values.repo) ?? githubRepoFromRemote(existingRemote);
  const blockers = [];
  const warnings = [];

  if (!repoSlug) {
    const owner = dryRun ? "example" : commandAvailable("gh") ? ghUser(root) : null;
    if (owner) {
      repoSlug = `${owner}/${repoNameFromRoot(root, opts)}`;
    } else {
      blockers.push("Could not resolve GitHub owner. Pass --repo owner/name or authenticate the gh CLI.");
    }
  }

  const resolvedRemoteUrl = existingRemote ?? (repoSlug ? githubRemoteUrl(repoSlug) : null);
  if (!existingRemote && !dryRun && !commandAvailable("gh")) {
    blockers.push("gh CLI is required to create or attach the GitHub repository automatically.");
  }

  return {
    ok: blockers.length === 0,
    blockers,
    warnings,
    repo: repoSlug,
    remoteName,
    remoteUrl: resolvedRemoteUrl,
    existingRemote,
    visibility: visibilityFromOpts(opts),
    createCommand: existingRemote || !repoSlug
      ? null
      : `gh repo create ${repoSlug} --${visibilityFromOpts(opts)} --source ${shQuote(root)} --remote ${remoteName}`
  };
}

function ensureGithubRemote(root, github) {
  if (github.existingRemote) {
    return { ok: true, action: "existing", remoteUrl: github.existingRemote };
  }

  const view = spawnSync("gh", ["repo", "view", github.repo], {
    cwd: root,
    encoding: "utf8",
    shell: false,
    windowsHide: true
  });

  if (view.status === 0) {
    const add = runGit(["remote", "add", github.remoteName, github.remoteUrl], root);
    return {
      ok: add.ok,
      action: "added-existing",
      remoteUrl: github.remoteUrl,
      error: add.ok ? null : add.stderr || add.stdout
    };
  }

  const create = spawnSync("gh", [
    "repo",
    "create",
    github.repo,
    `--${github.visibility}`,
    "--source",
    root,
    "--remote",
    github.remoteName
  ], {
    cwd: root,
    encoding: "utf8",
    shell: false,
    windowsHide: true
  });

  return {
    ok: create.status === 0,
    action: "created",
    remoteUrl: github.remoteUrl,
    error: create.status === 0 ? null : create.stderr || create.stdout
  };
}

function resolveCwd(opts) {
  return path.resolve(opts.values.cwd ?? process.cwd());
}

function getRepo(cwd) {
  const rootResult = runGit(["rev-parse", "--show-toplevel"], cwd);
  if (!rootResult.ok) {
    return {
      inside: false,
      cwd,
      error: rootResult.stderr || rootResult.stdout || "not a Git repository"
    };
  }

  const root = path.resolve(rootResult.stdout);
  const gitDirResult = runGit(["rev-parse", "--git-dir"], root);
  const commonDirResult = runGit(["rev-parse", "--git-common-dir"], root);
  const bareResult = runGit(["rev-parse", "--is-bare-repository"], root);
  const shallowResult = runGit(["rev-parse", "--is-shallow-repository"], root);

  return {
    inside: true,
    cwd,
    root,
    gitDir: gitDirResult.ok ? path.resolve(root, gitDirResult.stdout) : null,
    gitCommonDir: commonDirResult.ok ? path.resolve(root, commonDirResult.stdout) : null,
    isBare: bareResult.ok ? bareResult.stdout === "true" : null,
    isShallow: shallowResult.ok ? shallowResult.stdout === "true" : null
  };
}

function loadConfig(root) {
  const configPath = path.join(root, ".git-bible.json");
  if (!fs.existsSync(configPath)) {
    return {
      config: { ...DEFAULT_CONFIG },
      configPath: null,
      warnings: []
    };
  }

  try {
    const parsed = JSON.parse(fs.readFileSync(configPath, "utf8"));
    return {
      config: {
        ...DEFAULT_CONFIG,
        ...parsed,
        protectedBranches: Array.isArray(parsed.protectedBranches)
          ? parsed.protectedBranches
          : DEFAULT_CONFIG.protectedBranches,
        branchTypes: Array.isArray(parsed.branchTypes) ? parsed.branchTypes : DEFAULT_CONFIG.branchTypes
      },
      configPath,
      warnings: []
    };
  } catch (error) {
    return {
      config: { ...DEFAULT_CONFIG },
      configPath,
      warnings: [`Could not parse .git-bible.json: ${error.message}`]
    };
  }
}

function getBranch(root) {
  const branch = runGit(["branch", "--show-current"], root);
  if (branch.ok && branch.stdout) {
    return {
      name: branch.stdout,
      detached: false
    };
  }

  const head = runGit(["rev-parse", "--short", "HEAD"], root);
  return {
    name: head.ok ? head.stdout : null,
    detached: true
  };
}

function getUpstream(root) {
  const upstream = runGit(["rev-parse", "--abbrev-ref", "--symbolic-full-name", "@{upstream}"], root);
  return upstream.ok && upstream.stdout ? upstream.stdout : null;
}

function getAheadBehind(root, upstream) {
  if (!upstream) {
    return { ahead: null, behind: null };
  }

  const result = runGit(["rev-list", "--left-right", "--count", `HEAD...${upstream}`], root);
  if (!result.ok || !result.stdout) {
    return { ahead: null, behind: null };
  }

  const [aheadRaw, behindRaw] = result.stdout.split(/\s+/);
  return {
    ahead: Number.parseInt(aheadRaw, 10),
    behind: Number.parseInt(behindRaw, 10)
  };
}

function parseStatus(root) {
  const status = runGit(["status", "--porcelain=v1", "--branch"], root);
  const lines = status.ok && status.stdout ? status.stdout.split(/\r?\n/) : [];
  const entries = lines.filter((line) => line && !line.startsWith("## "));
  const staged = [];
  const unstaged = [];
  const untracked = [];

  for (const line of entries) {
    const indexStatus = line[0];
    const worktreeStatus = line[1];
    const file = line.slice(3).trim();

    if (indexStatus === "?" && worktreeStatus === "?") {
      untracked.push(file);
      continue;
    }

    if (indexStatus && indexStatus !== " ") {
      staged.push(file);
    }

    if (worktreeStatus && worktreeStatus !== " ") {
      unstaged.push(file);
    }
  }

  return {
    raw: lines,
    staged: unique(staged),
    unstaged: unique(unstaged),
    untracked: unique(untracked),
    dirty: entries.length > 0
  };
}

function getConflictFiles(root) {
  const result = runGit(["diff", "--name-only", "--diff-filter=U"], root);
  return result.ok && result.stdout ? result.stdout.split(/\r?\n/).filter(Boolean) : [];
}

function getOperation(root) {
  const checks = [
    ["merge", "MERGE_HEAD"],
    ["cherry-pick", "CHERRY_PICK_HEAD"],
    ["revert", "REVERT_HEAD"],
    ["rebase", "REBASE_HEAD"],
    ["rebase", "rebase-merge"],
    ["rebase", "rebase-apply"]
  ];

  for (const [operation, gitPath] of checks) {
    const result = runGit(["rev-parse", "--git-path", gitPath], root);
    if (!result.ok || !result.stdout) {
      continue;
    }

    const resolved = path.resolve(root, result.stdout);
    if (fs.existsSync(resolved)) {
      return operation;
    }
  }

  return null;
}

function remoteNames(root) {
  const remotes = runGit(["remote"], root);
  return remotes.ok && remotes.stdout ? remotes.stdout.split(/\r?\n/).filter(Boolean) : [];
}

function localBranchExists(root, branch) {
  return runGit(["show-ref", "--verify", "--quiet", `refs/heads/${branch}`], root).ok;
}

function remoteBranchExists(root, remoteBranch) {
  return runGit(["show-ref", "--verify", "--quiet", `refs/remotes/${remoteBranch}`], root).ok;
}

function detectDefaultBranch(root, config) {
  if (config.defaultBranch) {
    return config.defaultBranch;
  }

  const originHead = runGit(["symbolic-ref", "--quiet", "--short", "refs/remotes/origin/HEAD"], root);
  if (originHead.ok && originHead.stdout.includes("/")) {
    return originHead.stdout.replace(/^origin\//, "");
  }

  for (const candidate of ["main", "master", "dev", "develop"]) {
    if (localBranchExists(root, candidate) || remoteBranchExists(root, `origin/${candidate}`)) {
      return candidate;
    }
  }

  return null;
}

function candidateFilesForMarkerScan(root, status) {
  const modified = runGit(["diff", "--name-only"], root);
  const cached = runGit(["diff", "--cached", "--name-only"], root);
  const files = [
    ...(modified.ok && modified.stdout ? modified.stdout.split(/\r?\n/) : []),
    ...(cached.ok && cached.stdout ? cached.stdout.split(/\r?\n/) : []),
    ...status.untracked
  ];
  return unique(files).slice(0, 250);
}

function scanConflictMarkers(root, files) {
  const markers = [];

  for (const file of files) {
    const absolute = path.resolve(root, file);
    const relative = path.relative(root, absolute);
    if (relative.startsWith("..") || path.isAbsolute(relative)) {
      continue;
    }

    let stat;
    try {
      stat = fs.statSync(absolute);
    } catch {
      continue;
    }

    if (!stat.isFile() || stat.size > 1024 * 1024) {
      continue;
    }

    let text;
    try {
      text = fs.readFileSync(absolute, "utf8");
    } catch {
      continue;
    }

    if (text.includes("\0")) {
      continue;
    }

    const lines = text.split(/\r?\n/);
    const hits = [];
    lines.forEach((line, index) => {
      if (line.startsWith("<<<<<<<") || line.startsWith("=======") || line.startsWith(">>>>>>>")) {
        hits.push(index + 1);
      }
    });

    if (hits.length > 0) {
      markers.push({ file, lines: hits.slice(0, 10), count: hits.length });
    }
  }

  return markers;
}

function repoCheck(opts) {
  const cwd = resolveCwd(opts);
  const repo = getRepo(cwd);
  if (!repo.inside) {
    return {
      command: "repo-check",
      ok: false,
      blocked: true,
      cwd,
      blockers: [repo.error],
      warnings: [],
      next: ["Run from a Git repository or pass --cwd <repo-path>."]
    };
  }

  const { config, configPath, warnings } = loadConfig(repo.root);
  const branch = getBranch(repo.root);
  const upstream = getUpstream(repo.root);
  const aheadBehind = getAheadBehind(repo.root, upstream);
  const status = parseStatus(repo.root);
  const conflictFiles = getConflictFiles(repo.root);
  const markerFiles = scanConflictMarkers(repo.root, candidateFilesForMarkerScan(repo.root, status));
  const protectedBranch = Boolean(branch.name && config.protectedBranches.includes(branch.name));
  const blockers = [];

  if (conflictFiles.length > 0) {
    blockers.push(`${conflictFiles.length} unresolved conflict file(s).`);
  }

  if (markerFiles.length > 0) {
    blockers.push(`${markerFiles.length} file(s) contain conflict markers.`);
  }

  return {
    command: "repo-check",
    ok: blockers.length === 0,
    blocked: blockers.length > 0,
    cwd,
    root: repo.root,
    branch: branch.name,
    detached: branch.detached,
    protectedBranch,
    upstream,
    ...aheadBehind,
    defaultBranch: detectDefaultBranch(repo.root, config),
    remotes: remoteNames(repo.root),
    configPath,
    dirty: status.dirty,
    staged: status.staged,
    unstaged: status.unstaged,
    untracked: status.untracked,
    conflicts: {
      count: conflictFiles.length,
      files: conflictFiles
    },
    markerLeaks: markerFiles,
    operation: getOperation(repo.root),
    blockers,
    warnings,
    next: blockers.length > 0
      ? ["Run git-bible conflicts and resolve one file at a time."]
      : ["Use branch-plan, push-check, merge-check, or conflicts for the next Git gate."]
  };
}

function slugify(input) {
  const slug = input
    .normalize("NFKD")
    .replace(/[^\w\s.-]/g, " ")
    .replace(/[_\s.]+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "")
    .toLowerCase();

  return slug || "work";
}

function branchPlan(opts) {
  const cwd = resolveCwd(opts);
  const repo = getRepo(cwd);
  const configData = repo.inside ? loadConfig(repo.root) : { config: { ...DEFAULT_CONFIG }, warnings: [] };
  const { config, warnings } = configData;
  const requestedType = opts.values.type ?? "feat";
  const type = config.branchTypes.includes(requestedType) ? requestedType : "feat";
  const issue = opts.values.issue ? `${slugify(opts.values.issue)}-` : "";
  const task = opts.positionals.join(" ") || "work";
  const branch = `${type}/${issue}${slugify(task)}`.slice(0, 96);
  const target = repo.inside ? detectDefaultBranch(repo.root, config) : config.defaultBranch;
  const planWarnings = [...warnings];

  if (requestedType !== type) {
    planWarnings.push(`Unknown branch type "${requestedType}". Using "${type}".`);
  }

  return {
    command: "branch-plan",
    ok: true,
    blocked: false,
    branch,
    type,
    task,
    base: target,
    warnings: planWarnings,
    next: [
      target ? `git switch ${target}` : "Confirm the base branch.",
      `git switch -c ${branch}`
    ]
  };
}

function pushCheck(opts) {
  const report = repoCheck(opts);
  if (!report.root) {
    return { ...report, command: "push-check" };
  }

  const { config, warnings } = loadConfig(report.root);
  const blockers = [...report.blockers];
  const pushWarnings = [...report.warnings, ...warnings];

  if (report.detached) {
    blockers.push("Detached HEAD cannot be pushed as a named branch.");
  }

  if (report.protectedBranch) {
    blockers.push(`Current branch "${report.branch}" is protected by Git Bible config.`);
  }

  if (config.requireCleanForPush && report.dirty) {
    blockers.push("Dirty worktree blocks push because requireCleanForPush is true.");
  } else if (report.dirty) {
    pushWarnings.push("Worktree is dirty. Git will push commits only, but inspect local edits before claiming the repo is fully clean.");
  }

  if (!report.upstream && config.requireUpstream) {
    pushWarnings.push("No upstream is configured. First publish should use -u.");
  }

  if (report.upstream && report.ahead === 0) {
    pushWarnings.push("Branch is not ahead of upstream; there may be nothing to push.");
  }

  if (report.upstream && Number.isInteger(report.behind) && report.behind > 0) {
    blockers.push("Branch is behind upstream. Inspect remote changes before pushing.");
  }

  const publish = report.branch ? `git push -u origin ${report.branch}` : "git push -u origin HEAD";
  const normalPush = "git push";

  return {
    ...report,
    command: "push-check",
    ok: blockers.length === 0,
    blocked: blockers.length > 0,
    blockers,
    warnings: pushWarnings,
    next: blockers.length > 0
      ? ["Resolve blockers before pushing."]
      : [report.upstream ? normalPush : publish]
  };
}

function resolveTargetRef(root, target) {
  if (!target) {
    return null;
  }

  const local = runGit(["rev-parse", "--verify", `${target}^{commit}`], root);
  if (local.ok) {
    return target;
  }

  const remote = runGit(["rev-parse", "--verify", `origin/${target}^{commit}`], root);
  if (remote.ok) {
    return `origin/${target}`;
  }

  return null;
}

function mergeCheck(opts) {
  const report = repoCheck(opts);
  if (!report.root) {
    return { ...report, command: "merge-check" };
  }

  const { config, warnings } = loadConfig(report.root);
  const target = opts.positionals[0] ?? report.defaultBranch;
  const targetRef = resolveTargetRef(report.root, target);
  const blockers = [...report.blockers];
  const mergeWarnings = [...report.warnings, ...warnings];
  let targetAheadBehind = { aheadOfTarget: null, behindTarget: null };

  if (report.detached) {
    blockers.push("Detached HEAD cannot safely receive a merge.");
  }

  if (report.protectedBranch) {
    blockers.push(`Current branch "${report.branch}" is protected; prefer a PR or feature branch flow.`);
  }

  if (config.requireCleanForMerge && report.dirty) {
    blockers.push("Dirty worktree blocks merge because requireCleanForMerge is true.");
  }

  if (!target) {
    blockers.push("No merge target was provided or detected.");
  } else if (!targetRef) {
    blockers.push(`Target "${target}" was not found locally or as origin/${target}.`);
  } else {
    const base = runGit(["merge-base", "HEAD", targetRef], report.root);
    if (!base.ok) {
      blockers.push(`No merge base found with ${targetRef}.`);
    }

    const divergence = runGit(["rev-list", "--left-right", "--count", `HEAD...${targetRef}`], report.root);
    if (divergence.ok && divergence.stdout) {
      const [aheadRaw, behindRaw] = divergence.stdout.split(/\s+/);
      targetAheadBehind = {
        aheadOfTarget: Number.parseInt(aheadRaw, 10),
        behindTarget: Number.parseInt(behindRaw, 10)
      };
    }
  }

  return {
    ...report,
    command: "merge-check",
    ok: blockers.length === 0,
    blocked: blockers.length > 0,
    target,
    targetRef,
    ...targetAheadBehind,
    blockers,
    warnings: mergeWarnings,
    next: blockers.length > 0
      ? ["Resolve blockers before merging."]
      : [`git merge --no-ff ${targetRef}`]
  };
}

function conflictReport(opts) {
  const report = repoCheck(opts);
  if (!report.root) {
    return { ...report, command: "conflicts" };
  }

  const status = parseStatus(report.root);
  const conflictFiles = getConflictFiles(report.root);
  const scanTargets = unique([...conflictFiles, ...candidateFilesForMarkerScan(report.root, status)]);
  const markerFiles = scanConflictMarkers(report.root, scanTargets);
  const blockers = [];

  if (conflictFiles.length > 0) {
    blockers.push(`${conflictFiles.length} unresolved conflict file(s).`);
  }

  if (markerFiles.length > 0) {
    blockers.push(`${markerFiles.length} file(s) still contain conflict markers.`);
  }

  return {
    ...report,
    command: "conflicts",
    ok: blockers.length === 0,
    blocked: blockers.length > 0,
    conflicts: {
      count: conflictFiles.length,
      files: conflictFiles
    },
    markerLeaks: markerFiles,
    operation: getOperation(report.root),
    blockers,
    next: blockers.length > 0
      ? [
          "Resolve one file at a time.",
          "Run git diff --check.",
          "Stage exact resolved files with git add -- <path>.",
          "Continue the active merge/rebase/cherry-pick only after conflicts are gone."
        ]
      : ["No unresolved conflict files or conflict markers were found."]
  };
}

function commitMsg(opts) {
  const messageFile = opts.positionals[0];
  if (!messageFile) {
    return {
      command: "commit-msg",
      ok: false,
      blocked: true,
      blockers: ["No commit message file was provided."],
      warnings: [],
      next: ["Pass the Git commit message file path."]
    };
  }

  let message;
  try {
    message = fs.readFileSync(path.resolve(messageFile), "utf8");
  } catch (error) {
    return {
      command: "commit-msg",
      ok: false,
      blocked: true,
      blockers: [`Could not read commit message file: ${error.message}`],
      warnings: [],
      next: ["Check the commit-msg hook argument."]
    };
  }

  const subject = message
    .split(/\r?\n/)
    .map((line) => line.trim())
    .find((line) => line && !line.startsWith("#")) ?? "";

  const repo = getRepo(process.cwd());
  const { config, warnings } = repo.inside ? loadConfig(repo.root) : { config: DEFAULT_CONFIG, warnings: [] };
  const pattern = new RegExp(config.commitMessagePattern);
  const allowedSpecial = /^(Merge |Revert |fixup! |squash! )/.test(subject);
  const valid = allowedSpecial || pattern.test(subject);
  const blockers = valid ? [] : [`Commit subject does not match convention: "${subject || "(empty)"}"`];

  return {
    command: "commit-msg",
    ok: blockers.length === 0,
    blocked: blockers.length > 0,
    subject,
    blockers,
    warnings,
    next: blockers.length > 0
      ? ['Use "type(scope): subject" or "type: subject", for example "fix(auth): handle expired token".']
      : ["Commit message convention passed."]
  };
}

function shQuote(value) {
  return `'${String(value).replace(/'/g, "'\\''")}'`;
}

function toPosixPath(value) {
  return path.resolve(value).replace(/\\/g, "/");
}

function installHooks(opts) {
  const cwd = resolveCwd(opts);
  const repo = getRepo(cwd);
  if (!repo.inside) {
    return {
      command: "install-hooks",
      ok: false,
      blocked: true,
      cwd,
      blockers: [repo.error],
      warnings: [],
      next: ["Run from a Git repository or pass --cwd <repo-path>."]
    };
  }

  const hooksPath = runGit(["rev-parse", "--git-path", "hooks"], repo.root);
  if (!hooksPath.ok || !hooksPath.stdout) {
    return {
      command: "install-hooks",
      ok: false,
      blocked: true,
      blockers: ["Could not locate .git/hooks."],
      warnings: [],
      next: ["Check whether this is a normal Git worktree."]
    };
  }

  const pluginRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
  const hookDir = path.resolve(repo.root, hooksPath.stdout);
  fs.mkdirSync(hookDir, { recursive: true });

  const hookMap = {
    "commit-msg": path.join(pluginRoot, "hooks", "commit-msg.mjs"),
    "pre-commit": path.join(pluginRoot, "hooks", "pre-commit.mjs"),
    "pre-push": path.join(pluginRoot, "hooks", "pre-push.mjs"),
    "pre-merge-commit": path.join(pluginRoot, "hooks", "pre-merge-commit.mjs")
  };

  const installed = [];
  const backups = [];
  const blockers = [];

  for (const [name, source] of Object.entries(hookMap)) {
    const target = path.join(hookDir, name);
    const existing = fs.existsSync(target) ? fs.readFileSync(target, "utf8") : null;
    const generated = existing?.includes("Git Bible generated hook");

    if (existing && !generated && !opts.flags.has("force")) {
      blockers.push(`${name} already exists. Re-run with --force to back it up and replace it.`);
      continue;
    }

    if (existing && !generated && opts.flags.has("force")) {
      const backup = `${target}.backup-${new Date().toISOString().replace(/[:.]/g, "-")}`;
      fs.copyFileSync(target, backup);
      backups.push(backup);
    }

    const nodePath = toPosixPath(process.execPath);
    const sourcePath = toPosixPath(source);
    const shim = `#!/bin/sh
# Git Bible generated hook. Re-run git-bible install-hooks to update.
exec ${shQuote(nodePath)} ${shQuote(sourcePath)} "$@"
`;
    fs.writeFileSync(target, shim, "utf8");
    fs.chmodSync(target, 0o755);
    installed.push(target);
  }

  return {
    command: "install-hooks",
    ok: blockers.length === 0,
    blocked: blockers.length > 0,
    root: repo.root,
    hookDir,
    installed,
    backups,
    blockers,
    warnings: [],
    next: blockers.length > 0
      ? ["Review existing hooks before replacing them."]
      : ["Hooks installed. Run git-bible repo-check to verify current repo state."]
  };
}

function sessionStart(opts) {
  const cwd = resolveCwd(opts);
  const dryRun = opts.flags.has("dry-run");
  let repo = getRepo(cwd);
  const next = [];

  if (!repo.inside) {
    const initCommand = "git init -b main";
    if (!dryRun) {
      if (!fs.existsSync(cwd)) {
        return {
          command: "session-start",
          ok: false,
          blocked: true,
          dryRun,
          cwd,
          repo: { inside: false, cwd },
          init: { planned: false },
          blockers: [`Path does not exist: ${cwd}`],
          warnings: [],
          next: ["Create the project directory first."]
        };
      }

      const init = runGit(["init", "-b", "main"], cwd);
      if (!init.ok) {
        return {
          command: "session-start",
          ok: false,
          blocked: true,
          dryRun,
          cwd,
          repo: { inside: false, cwd },
          init: { planned: true, command: initCommand },
          blockers: [init.stderr || init.stdout || "git init failed"],
          warnings: [],
          next: ["Fix the Git initialization error before continuing."]
        };
      }

      repo = getRepo(cwd);
    }

    next.push(initCommand);
  }

  if (opts.flags.has("github")) {
    const publish = publishGithub(opts);
    return {
      command: "session-start",
      ok: publish.ok,
      blocked: publish.blocked,
      dryRun,
      cwd,
      repo: repo.inside
        ? { inside: true, root: repo.root }
        : { inside: false, cwd },
      init: {
        planned: !repo.inside || next.includes("git init -b main"),
        command: next.includes("git init -b main") ? "git init -b main" : null
      },
      github: publish,
      blockers: publish.blockers,
      warnings: publish.warnings,
      next: publish.next
    };
  }

  if (repo.inside) {
    const report = repoCheck(opts);
    return {
      command: "session-start",
      ok: report.ok,
      blocked: report.blocked,
      dryRun,
      cwd,
      repo: {
        inside: true,
        root: report.root,
        branch: report.branch,
        dirty: report.dirty,
        upstream: report.upstream,
        conflicts: report.conflicts
      },
      init: { planned: false },
      blockers: report.blockers,
      warnings: report.warnings,
      next: [
        ...next,
        "Ask whether the user wants GitHub publishing.",
        "If yes, run git-bible publish-github."
      ]
    };
  }

  return {
    command: "session-start",
    ok: true,
    blocked: false,
    dryRun,
    cwd,
    repo: { inside: false, cwd },
    init: { planned: true, command: "git init -b main" },
    blockers: [],
    warnings: [],
    next: [
      ...next,
      "Ask whether the user wants GitHub publishing.",
      "If yes, run git-bible publish-github."
    ]
  };
}

function publishGithub(opts) {
  const dryRun = opts.flags.has("dry-run");
  const cwd = resolveCwd(opts);
  const repo = getRepo(cwd);

  if (!repo.inside) {
    return {
      command: "publish-github",
      ok: false,
      blocked: true,
      dryRun,
      cwd,
      blockers: ["This path is not a Git repository. Run session-start first."],
      warnings: [],
      next: ["git-bible session-start"]
    };
  }

  const report = repoCheck(opts);
  if (report.blockers.length > 0) {
    return {
      ...report,
      command: "publish-github",
      dryRun,
      ok: false,
      blocked: true,
      next: ["Resolve repo blockers before publishing."]
    };
  }

  const headExists = hasHead(repo.root);
  if (headExists && report.dirty) {
    return {
      command: "publish-github",
      ok: false,
      blocked: true,
      dryRun,
      cwd,
      root: repo.root,
      branch: report.branch,
      blockers: ["Existing uncommitted work is present. Commit or stash it before publish-github."],
      warnings: [],
      next: ["Run git status --short and commit unrelated work first."]
    };
  }

  const baseline = baselineCommitPlan(repo.root);
  const prep = publishPrepPlan(repo.root, opts);
  const github = resolveGithub(repo.root, opts, dryRun);
  const blockers = [...prep.blockers, ...github.blockers];
  const warnings = [...prep.warnings, ...github.warnings];
  const commits = [];
  const next = [];

  if (baseline) {
    commits.push(baseline);
  }

  commits.push(...prep.commitPlan);

  if (blockers.length > 0) {
    return {
      command: "publish-github",
      ok: false,
      blocked: true,
      dryRun,
      cwd,
      root: repo.root,
      branch: report.branch,
      prep: {
        ...prep,
        writes: undefined
      },
      github,
      blockers,
      warnings,
      next: ["Resolve blockers before publishing."]
    };
  }

  let baselineResult = null;
  const commitResults = [];
  let remoteResult = null;
  let pushResult = null;

  if (dryRun) {
    if (!github.existingRemote && github.createCommand) {
      next.push(github.createCommand);
    }
  } else {
    if (baseline) {
      baselineResult = commitExactFiles(repo.root, baseline.message, baseline.files);
      if (!baselineResult.ok && !baselineResult.skipped) {
        blockers.push(baselineResult.error || "Baseline commit failed.");
      }
    }

    if (blockers.length === 0) {
      writePublishPrep(repo.root, prep);
      for (const commit of prep.commitPlan) {
        const result = commitExactFiles(repo.root, commit.message, commit.files);
        commitResults.push(result);
        if (!result.ok && !result.skipped) {
          blockers.push(result.error || `Commit failed: ${commit.message}`);
          break;
        }
      }
    }

    if (blockers.length === 0) {
      remoteResult = ensureGithubRemote(repo.root, github);
      if (!remoteResult.ok) {
        blockers.push(remoteResult.error || "Could not create or attach the GitHub remote.");
      }
    }
  }

  const branch = getBranch(repo.root);
  const upstream = getUpstream(repo.root);
  const pushCommand = upstream ? "git push" : `git push -u ${github.remoteName} ${branch.name ?? "HEAD"}`;

  if (!opts.flags.has("no-push")) {
    next.push(pushCommand);
    if (!dryRun && blockers.length === 0) {
      const pushArgs = upstream ? ["push"] : ["push", "-u", github.remoteName, branch.name ?? "HEAD"];
      const pushed = runGit(pushArgs, repo.root);
      pushResult = {
        ok: pushed.ok,
        command: pushCommand,
        error: pushed.ok ? null : pushed.stderr || pushed.stdout
      };
      if (!pushed.ok) {
        blockers.push(pushResult.error || "git push failed.");
      }
    }
  }

  const cleanReport = dryRun ? report : repoCheck(opts);
  return {
    command: "publish-github",
    ok: blockers.length === 0,
    blocked: blockers.length > 0,
    dryRun,
    cwd,
    root: repo.root,
    branch: branch.name,
    prep: {
      license: prep.license,
      licenseFile: prep.licenseFile,
      plannedFiles: prep.plannedFiles,
      baselineCommit: baseline,
      commitPlan: commits
    },
    github: {
      repo: github.repo,
      remoteName: github.remoteName,
      remoteUrl: github.remoteUrl,
      visibility: github.visibility,
      createCommand: github.createCommand,
      remoteResult
    },
    commits: {
      baseline: baselineResult,
      prep: commitResults
    },
    push: pushResult,
    dirty: cleanReport.dirty,
    blockers,
    warnings,
    next: blockers.length > 0 ? ["Resolve blockers before publishing."] : next
  };
}

function doctor(opts) {
  const repo = repoCheck(opts);
  if (!repo.root) {
    return { ...repo, command: "doctor" };
  }

  const push = pushCheck(opts);
  const merge = mergeCheck({ ...opts, positionals: [] });
  const blockers = unique([...repo.blockers, ...push.blockers, ...merge.blockers]);
  const warnings = unique([...repo.warnings, ...push.warnings, ...merge.warnings]);

  return {
    command: "doctor",
    ok: blockers.length === 0,
    blocked: blockers.length > 0,
    repo,
    gates: {
      push: {
        ok: push.ok,
        blockers: push.blockers,
        next: push.next
      },
      merge: {
        ok: merge.ok,
        target: merge.target,
        blockers: merge.blockers,
        next: merge.next
      }
    },
    blockers,
    warnings,
    next: blockers.length > 0
      ? ["Clear blockers before push or merge."]
      : ["Repo passes Git Bible checks. Use the specific gate command before mutating Git state."]
  };
}

function renderList(title, values) {
  if (!values || values.length === 0) {
    return [];
  }

  return [title, ...values.map((value) => `  - ${typeof value === "string" ? value : JSON.stringify(value)}`)];
}

function renderHuman(report) {
  const lines = [`Git Bible: ${report.command}`];
  const state = report.blocked ? "blocked" : report.ok ? "ok" : "warning";
  lines.push(`status: ${state}`);

  if (report.root) lines.push(`root: ${report.root}`);
  if (report.branch) lines.push(`branch: ${report.branch}${report.detached ? " (detached)" : ""}`);
  if (report.upstream) lines.push(`upstream: ${report.upstream}`);
  if (Number.isInteger(report.ahead) || Number.isInteger(report.behind)) {
    lines.push(`ahead/behind: ${report.ahead ?? "?"}/${report.behind ?? "?"}`);
  }
  if (report.defaultBranch) lines.push(`default branch: ${report.defaultBranch}`);
  if (report.target) lines.push(`target: ${report.targetRef ?? report.target}`);
  if (typeof report.dirty === "boolean") lines.push(`dirty: ${report.dirty ? "yes" : "no"}`);
  if (report.protectedBranch) lines.push("protected branch: yes");

  if (report.staged) lines.push(`staged/unstaged/untracked: ${report.staged.length}/${report.unstaged.length}/${report.untracked.length}`);
  if (report.conflicts) lines.push(`conflicts: ${report.conflicts.count}`);
  if (report.operation) lines.push(`active operation: ${report.operation}`);

  lines.push(...renderList("blockers:", report.blockers));
  lines.push(...renderList("warnings:", report.warnings));

  if (report.conflicts?.files?.length) {
    lines.push(...renderList("conflict files:", report.conflicts.files));
  }

  if (report.markerLeaks?.length) {
    lines.push("conflict markers:");
    for (const marker of report.markerLeaks) {
      lines.push(`  - ${marker.file}: lines ${marker.lines.join(", ")}${marker.count > marker.lines.length ? "..." : ""}`);
    }
  }

  if (report.gates) {
    lines.push("gates:");
    lines.push(`  - push: ${report.gates.push.ok ? "ok" : "blocked"}`);
    lines.push(`  - merge: ${report.gates.merge.ok ? "ok" : "blocked"}`);
  }

  lines.push(...renderList("next:", report.next));
  return `${lines.join("\n")}\n`;
}

function exitCode(report, opts) {
  if (report.blocked) {
    return opts.flags.has("strict") ? 2 : 1;
  }

  return report.ok ? 0 : 1;
}

function main() {
  const [commandRaw, ...rawArgs] = process.argv.slice(2);
  const command = commandRaw ?? "help";
  const opts = parseArgs(rawArgs);

  let report;
  switch (command) {
    case "help":
    case "--help":
    case "-h":
      process.stdout.write(HELP);
      return 0;
    case "session-start":
      report = sessionStart(opts);
      break;
    case "doctor":
      report = doctor(opts);
      break;
    case "repo-check":
      report = repoCheck(opts);
      break;
    case "branch-plan":
      report = branchPlan(opts);
      break;
    case "push-check":
      report = pushCheck(opts);
      break;
    case "merge-check":
      report = mergeCheck(opts);
      break;
    case "conflicts":
      report = conflictReport(opts);
      break;
    case "commit-msg":
      report = commitMsg(opts);
      break;
    case "install-hooks":
      report = installHooks(opts);
      break;
    case "publish-github":
      report = publishGithub(opts);
      break;
    default:
      report = {
        command,
        ok: false,
        blocked: true,
        blockers: [`Unknown command: ${command}`],
        warnings: [],
        next: ["Run git-bible --help."]
      };
  }

  const code = exitCode(report, opts);
  report.schemaVersion = "git-bible/v1";
  report.timestamp = new Date().toISOString();
  report.exitCode = code;

  if (opts.flags.has("json")) {
    process.stdout.write(`${JSON.stringify(report, null, 2)}\n`);
  } else {
    process.stdout.write(renderHuman(report));
  }

  return code;
}

process.exitCode = main();
