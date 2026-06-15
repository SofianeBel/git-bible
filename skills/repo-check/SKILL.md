---
name: repo-check
description: Use when checking whether a folder is a Git repo, auditing dirty state, finding upstream/ahead/behind status, locating unresolved conflicts, or preparing a concise repo status report.
---

# Repo Check

## Command

```powershell
node <plugin-root>\scripts\git-bible.mjs repo-check --json
```

## Interpret

- `ok: false` means do not run Git mutations yet.
- `conflicts.count > 0` means switch to conflict-resolution mode.
- `protectedBranch: true` means avoid direct commits and direct pushes.
- `dirty: true` means inspect exact staged and unstaged paths before changing anything.

## User-facing summary

Report branch, upstream, dirty state, conflicts, and the safest next action.
