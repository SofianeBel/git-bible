# Branching Logic

Git Bible treats branch names as work contracts.

## Format

```text
<type>/<issue>-<slug>
<type>/<slug>
```

Examples:

```text
feat/123-review-export
fix/startup-timeout
docs/git-bible
```

## Target selection

- New features usually branch from `dev` or `develop` when present.
- Hotfixes usually branch from the production branch, but only after confirming release policy.
- Documentation-only changes can branch from the current integration branch.

## Protection

Protected branches should not receive direct commits or direct pushes unless the user explicitly asks and the repo policy allows it.
