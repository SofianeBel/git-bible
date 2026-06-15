---
name: git-danger-zone
description: Use before any destructive or history-rewriting Git action such as reset, clean, force push, branch deletion, tag deletion, checkout/restore discard, rebase on shared branches, stash drop/pop, or global ours/theirs conflict choices.
---

# Git Danger Zone

## Rule

Stop before destructive Git. State the affected refs/files, risk, safer alternative, and recovery path. Ask for explicit approval.

## Always gate

- `git reset --hard`
- `git clean -fd` or `git clean -fdx`
- broad `git restore`, `git checkout`, or `git switch` that discards work
- `git push --force`
- shared-branch rebase
- branch or tag deletion
- `git stash pop`, `git stash drop`, `git stash clear`
- `git filter-repo` or `git filter-branch`
- global `git checkout --ours .` or `git checkout --theirs .`

## Safer alternatives

- inspect with `git status --short --branch`
- capture `git rev-parse HEAD`
- use exact path staging or restore
- prefer `--force-with-lease` only after explicit approval
- use abort commands only after explaining what operation is active
