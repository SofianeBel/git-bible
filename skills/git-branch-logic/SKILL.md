---
name: git-branch-logic
description: Use when naming branches, choosing a base branch, checking protected branches, or planning feature, fix, hotfix, release, or docs Git work.
---

# Git Branch Logic

## Procedure

1. Run `git-bible.mjs repo-check`.
2. Identify the current branch, upstream, and protected branch status.
3. Choose the base branch from repo convention: usually `dev`, `develop`, `main`, or the current integration branch.
4. Generate a branch name with `git-bible.mjs branch-plan`.

## Defaults

- Feature: `feat/<issue>-<slug>`
- Bug fix: `fix/<issue>-<slug>`
- Docs: `docs/<slug>`
- Refactor: `refactor/<slug>`
- Chore: `chore/<slug>`

## Protected branches

Do not commit directly on `main`, `master`, `dev`, `develop`, `release`, or `production` unless the user explicitly confirms that this repo allows it.
