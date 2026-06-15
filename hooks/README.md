# Git Bible Hooks

These MJS files are hook payloads. They are not wired through `plugin.json` because the current plugin manifest validator rejects unsupported hook manifest fields.

Install them in a repository with:

```powershell
node <plugin-root>\scripts\git-bible.mjs install-hooks
```

Installed hooks:

- `commit-msg`: validates Conventional Commit shape.
- `pre-commit`: blocks unresolved conflicts and marker leaks.
- `pre-push`: checks detached HEAD, protected branch, upstream, and conflict state.
- `pre-merge-commit`: checks merge readiness before Git creates the merge commit.

Existing hooks are not overwritten unless `--force` is passed. Forced replacements are backed up with a timestamp suffix.
