# Git Bible Doctrine

## Core rule

Never mutate Git history, delete branches, overwrite hooks, resolve conflicts, or push to protected branches without an explicit user request and a visible recovery path.

## Branches

- Use short, lower-case branch names: `<type>/<issue>-<slug>` or `<type>/<slug>`.
- Prefer these types: `feat`, `fix`, `docs`, `test`, `refactor`, `chore`, `perf`, `ci`, `revert`.
- Treat `main`, `master`, `dev`, `develop`, `release`, and `production` as protected unless `.git-bible.json` says otherwise.
- Do not create speculative branches. Ask for the intent, issue id, and target branch when unclear.

## Commits

- Use Conventional Commit shape: `type(scope): subject`.
- Keep the subject imperative and under 72 characters.
- Stage only files that trace to the user's requested change.
- Before committing, inspect `git diff --cached` and make sure unrelated edits are not staged.

## Push

- Push only from a named branch.
- Prefer `git push -u origin <branch>` for the first push.
- Never force push by default. If history rewriting was explicitly requested, use `--force-with-lease`, explain the lease, and confirm the remote branch.
- If the branch is protected, push to a feature branch and open/prepare a PR instead.

## Merge

- Before merge: check clean worktree, current branch, target branch, upstream status, and conflicts.
- Prefer merging into an integration branch or PR target, not directly into production branches.
- When a merge produces conflicts, stop and switch to conflict mode. Do not continue with unrelated edits.

## Conflicts

- Start with `git status --short` and `git diff --name-only --diff-filter=U`.
- Resolve one file at a time.
- Use `git diff --check` before staging resolved files.
- Stage resolved files explicitly.
- Continue the merge/rebase only after the user confirms the resolution strategy.

## Recovery

- Before risky operations, record `git status --short --branch`, `git rev-parse HEAD`, and `git reflog -1`.
- Prefer reversible commands and local backups over destructive cleanup.
- If unsure, stop and ask. Silence around Git uncertainty creates data-loss risk.
