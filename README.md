# Git Bible

Git Bible is a Codex plugin for repo-aware Git work. It gives Codex a consistent operating model for branch names, commit conventions, push readiness, merge readiness, conflict resolution, and local repo checks.

## Surfaces

- Skills: Git operating rules Codex can load directly.
- MCP server: no-dependency MJS tools in `mcp/server.mjs`.
- CLI: deterministic repo checks in `scripts/git-bible.mjs`.
- Hooks: optional local Git hooks in `hooks/`.
- Agents: reusable prompt files in `agents/`.

## Use

From this plugin directory:

```powershell
node ./scripts/git-bible.mjs session-start --json
node ./scripts/git-bible.mjs doctor
node ./scripts/git-bible.mjs repo-check --json
node ./scripts/git-bible.mjs branch-plan "add oauth callback" --type feat --issue 123
node ./scripts/git-bible.mjs push-check
node ./scripts/git-bible.mjs merge-check dev
node ./scripts/git-bible.mjs conflicts
```

From another Git repository, use the installed `git-bible` binary or call the script with this plugin's absolute path:

```powershell
git-bible doctor
node <plugin-root>\scripts\git-bible.mjs doctor
```

## Session startup

Run `session-start` before making changes in a project:

```powershell
node ./scripts/git-bible.mjs session-start --cwd <project-path> --json
```

It detects an existing Git repository first. If the project is not already under Git, it initializes a standalone repo with `git init -b main`. After that, ask whether the user wants GitHub publishing. If yes, run `publish-github`.

## GitHub publishing

`publish-github` handles the publish sequence end to end:

```powershell
node ./scripts/git-bible.mjs publish-github --repo owner/repo --license MIT
```

The command detects or creates publish hygiene files, adds a missing license, makes scoped commits, creates or attaches the GitHub remote through the `gh` CLI, and pushes the current branch with a normal first push. Use `--dry-run --json` to inspect the exact plan without writing. Use `--no-push` when you want local prep only.

When no license is detected, the autonomous default is MIT. Pass `--license MIT` explicitly or add a `LICENSE` file yourself when the project needs a different legal choice.

## Optional hooks

Install local hooks in the current repo:

```powershell
node ./scripts/git-bible.mjs install-hooks
```

The installer refuses to overwrite existing hooks. Use `--force` only when you intentionally want Git Bible to back up and replace an existing hook.

## Repo config

Copy `templates/git-bible.config.json` to `.git-bible.json` in a repo to override defaults.

The defaults are conservative: no destructive Git commands, no force pushes, no automatic conflict edits, and no branch deletion. Git Bible reports the state and gives the next command candidates for a human or Codex to review.
