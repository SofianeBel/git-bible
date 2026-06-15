---
name: git-merge-resolver
description: Use before merges, during conflicted merges or rebases, when resolving conflict markers, or when deciding whether to continue or abort a Git operation.
---

# Git Merge Resolver

## Before merge

Run:

```powershell
node <plugin-root>\scripts\git-bible.mjs merge-check <target>
```

## During conflicts

Run:

```powershell
node <plugin-root>\scripts\git-bible.mjs conflicts
```

## Rules

- Resolve one file at a time.
- Explain ours/theirs relative to merge or rebase.
- Run `git diff --check` before staging resolved files.
- Stage exact resolved paths.
- Continue only after conflicts are gone and tests/checks are appropriate.

## Approval gates

Ask before aborting, resetting, checking out ours/theirs globally, or rewriting history.
