# Safe Workflows

## Start any Git task

```powershell
node <plugin-root>\scripts\git-bible.mjs doctor
```

## New feature branch

```powershell
node <plugin-root>\scripts\git-bible.mjs branch-plan "add billing export" --type feat --issue 482
git switch dev
git switch -c feat/482-add-billing-export
```

## First push

```powershell
node <plugin-root>\scripts\git-bible.mjs push-check
git push -u origin feat/482-add-billing-export
```

## Conflict triage

```powershell
node <plugin-root>\scripts\git-bible.mjs conflicts
git diff --name-only --diff-filter=U
git diff --check
```
