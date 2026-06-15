# Conflict Resolution Playbook

## Triage

1. Run `git status --short --branch`.
2. Run `git diff --name-only --diff-filter=U`.
3. Identify whether the operation is merge, rebase, cherry-pick, or revert.
4. Read both sides before choosing: ours is the current branch, theirs is the incoming change.

## Resolution loop

1. Open one conflicted file.
2. Remove conflict markers only after choosing the final content.
3. Run focused tests or formatters for that file's area when available.
4. Run `git diff --check`.
5. Stage the file with `git add <path>`.
6. Repeat until `git diff --name-only --diff-filter=U` is empty.

## Safe commands

```powershell
git status --short --branch
git diff --name-only --diff-filter=U
git diff --check
git add <path>
git merge --continue
git rebase --continue
```

## Ask before

- `git merge --abort`
- `git rebase --abort`
- `git checkout --ours`
- `git checkout --theirs`
- `git reset`
- any force push
