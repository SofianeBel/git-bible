#!/usr/bin/env node
import path from "node:path";
import process from "node:process";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const pluginRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const cliPath = path.join(pluginRoot, "scripts", "git-bible.mjs");

const tools = [
  {
    name: "git_bible_repo_check",
    description: "Inspect repo root, branch, upstream, dirty state, conflicts, and protected branch status.",
    inputSchema: {
      type: "object",
      properties: {
        cwd: { type: "string", description: "Repository path. Defaults to the MCP process cwd." }
      }
    },
    command: "repo-check"
  },
  {
    name: "git_bible_doctor",
    description: "Run repo, push, and merge readiness checks together.",
    inputSchema: {
      type: "object",
      properties: {
        cwd: { type: "string", description: "Repository path. Defaults to the MCP process cwd." }
      }
    },
    command: "doctor"
  },
  {
    name: "git_bible_branch_plan",
    description: "Generate a convention-compliant branch name and creation commands.",
    inputSchema: {
      type: "object",
      required: ["task"],
      properties: {
        task: { type: "string" },
        type: { type: "string", default: "feat" },
        issue: { type: "string" },
        cwd: { type: "string" }
      }
    },
    command: "branch-plan"
  },
  {
    name: "git_bible_push_check",
    description: "Check whether the current branch is safe to push.",
    inputSchema: {
      type: "object",
      properties: {
        cwd: { type: "string" }
      }
    },
    command: "push-check"
  },
  {
    name: "git_bible_merge_check",
    description: "Check whether the current branch is ready to merge with a target branch.",
    inputSchema: {
      type: "object",
      properties: {
        target: { type: "string" },
        cwd: { type: "string" }
      }
    },
    command: "merge-check"
  },
  {
    name: "git_bible_conflicts",
    description: "List unresolved conflict files, marker leaks, active operation, and safe next steps.",
    inputSchema: {
      type: "object",
      properties: {
        cwd: { type: "string" }
      }
    },
    command: "conflicts"
  }
];

function runCli(command, args = {}) {
  const cliArgs = [cliPath, command, "--json"];

  if (command === "branch-plan") {
    cliArgs.push(args.task ?? "work");
    if (args.type) cliArgs.push("--type", args.type);
    if (args.issue) cliArgs.push("--issue", args.issue);
  }

  if (command === "merge-check" && args.target) {
    cliArgs.push(args.target);
  }

  if (args.cwd) {
    cliArgs.push("--cwd", args.cwd);
  }

  const result = spawnSync(process.execPath, cliArgs, {
    cwd: pluginRoot,
    encoding: "utf8",
    shell: false,
    windowsHide: true
  });

  const text = result.stdout || result.stderr || "{}";
  try {
    return JSON.parse(text);
  } catch {
    return {
      schemaVersion: "git-bible/v1",
      command,
      ok: false,
      blocked: true,
      exitCode: result.status ?? 1,
      blockers: ["git-bible CLI returned non-JSON output."],
      raw: text
    };
  }
}

function respond(id, result) {
  if (id === undefined || id === null) return;
  process.stdout.write(`${JSON.stringify({ jsonrpc: "2.0", id, result })}\n`);
}

function respondError(id, code, message) {
  if (id === undefined || id === null) return;
  process.stdout.write(`${JSON.stringify({ jsonrpc: "2.0", id, error: { code, message } })}\n`);
}

function handle(message) {
  const { id, method, params = {} } = message;

  if (method === "initialize") {
    respond(id, {
      protocolVersion: params.protocolVersion ?? "2024-11-05",
      capabilities: { tools: {} },
      serverInfo: { name: "git-bible", version: "0.1.0" }
    });
    return;
  }

  if (method === "notifications/initialized") {
    return;
  }

  if (method === "tools/list") {
    respond(id, {
      tools: tools.map(({ name, description, inputSchema }) => ({ name, description, inputSchema }))
    });
    return;
  }

  if (method === "tools/call") {
    const tool = tools.find((candidate) => candidate.name === params.name);
    if (!tool) {
      respondError(id, -32602, `Unknown tool: ${params.name}`);
      return;
    }

    const report = runCli(tool.command, params.arguments ?? {});
    respond(id, {
      content: [
        {
          type: "text",
          text: JSON.stringify(report, null, 2)
        }
      ],
      isError: Boolean(report.blocked)
    });
    return;
  }

  respondError(id, -32601, `Unknown method: ${method}`);
}

let buffer = "";
process.stdin.setEncoding("utf8");
process.stdin.on("data", (chunk) => {
  buffer += chunk;
  let newline = buffer.indexOf("\n");

  while (newline >= 0) {
    const line = buffer.slice(0, newline).trim();
    buffer = buffer.slice(newline + 1);
    newline = buffer.indexOf("\n");

    if (!line) continue;

    try {
      handle(JSON.parse(line));
    } catch (error) {
      respondError(null, -32700, error.message);
    }
  }
});
