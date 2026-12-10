## 2026-12-10 — A github-tracker skill replaces repo-checks

`repo-checks` held four scripts that each repo had to copy into its own tool folder. No repo ever copied them.

- Old: `repo-checks`, copied into each repo: a free-disk and load check, a generated-files check, and two tracker
  lookups.
- New:
  - The two tracker lookups are one `tracker` script with `find` and `pickup`, in a new `github-tracker` skill. It
    runs from the skill's folder in `~/.agents/skills/`, so no repo keeps a copy.
  - The free-disk and load check moves into `disk-audit`, until devkit takes it over as a command.
  - The generated-files check is dropped. Only BrewPath, the owner's coffee app, commits generated files, and it
    keeps its own check.
