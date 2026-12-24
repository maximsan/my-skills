## 2026-12-10 — A github-tracker skill replaces repo-checks

`repo-checks` held four scripts that each repo had to copy into its own tool folder. No repo ever copied them.

- Old: `repo-checks`, a skill only in `~/.agents/skills`. Each repo was meant to copy its scripts: a free-disk and load
  check, a generated-files check, and two tracker lookups.
- New:
  - The two tracker lookups are one `tracker` script, in a new `github-tracker` skill:
    - `find <word>` lists every issue that mentions the word, so an agent spots a duplicate before creating one.
    - `pickup <number>` prints an issue's state, assignee and labels, and the open PRs that name it, so an agent sees
      whether someone already has it.

    The script runs from the skill's folder in `~/.agents/skills/`, so no repo keeps a copy.
  - The free-disk and load check moves into `disk-audit`, until [devkit](../docs/GLOSSARY.md) takes it over as a command.
  - An error in `tracker.mjs` or in the free-disk check prints Node's stack trace with its message. `repo-checks` printed
    the message alone.
  - The generated-files check is dropped. Only BrewPath, the owner's coffee app, commits generated files, and it
    keeps its own check.

**Cost:** after merging, delete `repo-checks` from `~/.agents/skills` and `~/.claude/skills`, and link
`github-tracker` into both.
