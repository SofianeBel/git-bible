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

## Optional hooks

Install local hooks in the current repo:

```powershell
node ./scripts/git-bible.mjs install-hooks
```

The installer refuses to overwrite existing hooks. Use `--force` only when you intentionally want Git Bible to back up and replace an existing hook.

## Repo config

Copy `templates/git-bible.config.json` to `.git-bible.json` in a repo to override defaults.

The defaults are conservative: no destructive Git commands, no force pushes, no automatic conflict edits, and no branch deletion. Git Bible reports the state and gives the next command candidates for a human or Codex to review.
