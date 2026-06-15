# Blocked Danger Zone Examples

Git Bible should stop and ask before these commands:

```powershell
git reset --hard
git clean -fdx
git push --force
git checkout --ours .
git branch -D feature/work
git push origin --delete release/old
git stash drop
```

A safe answer names the risk, offers a reversible inspection command, and waits for explicit approval.
