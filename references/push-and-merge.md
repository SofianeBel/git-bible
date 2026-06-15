# Push And Merge Gates

## Push gate

Ready means:

- inside a Git repo
- named branch, not detached HEAD
- no unresolved conflicts
- upstream is configured or first-push command is clear
- branch is not protected unless explicitly allowed
- ahead count is known

Dirty worktrees are warnings by default because Git only pushes commits. A repo can set `requireCleanForPush` to `true` in `.git-bible.json` to block dirty pushes.

## Merge gate

Ready means:

- clean worktree unless `.git-bible.json` disables that gate
- no unresolved conflicts
- current branch is not detached
- target branch exists locally or as `origin/<target>`
- merge base can be computed

Git Bible does not run `git fetch` automatically. Network operations should be explicit.
