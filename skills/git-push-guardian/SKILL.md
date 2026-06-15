---
name: git-push-guardian
description: Use before pushing, force pushing, setting upstream, publishing a branch, or deciding whether a branch is ready for remote.
---

# Git Push Guardian

## Procedure

Run:

```powershell
node <plugin-root>\scripts\git-bible.mjs push-check
```

## Push rules

- Named branch only.
- No unresolved conflicts.
- First push uses `git push -u origin <branch>`.
- Existing upstream uses `git push`.
- Protected branch pushes require explicit user confirmation.
- Force push is blocked by default. If explicitly requested, use `git push --force-with-lease` only after explaining the risk.

## Report

State whether push is ready, what blocks it, and the exact command to run.
