# Git Bible MCP

`server.mjs` exposes the same read-only Git checks as MCP tools. It uses no runtime dependencies and calls `scripts/git-bible.mjs` with `--json`.

Tools:

- `git_bible_repo_check`
- `git_bible_doctor`
- `git_bible_branch_plan`
- `git_bible_push_check`
- `git_bible_merge_check`
- `git_bible_conflicts`

The server does not push, merge, stage, reset, clean, fetch, or resolve conflicts.
