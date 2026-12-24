---
"claude-rules": patch
---

Four bugs in the `disk-audit` and `github-tracker` scripts are fixed.

- `worktree-audit.mjs` lists each worktree once.
  - Old: every folder with a `.git` entry counted as a main checkout. A linked worktree has a `.git` file, so its repo's
    worktrees were listed a second time.
  - New: the script keeps one folder per repo, picked by `git rev-parse --git-common-dir`. Taking only folders whose
    `.git` is a folder would skip submodules and repos made with `git init --separate-git-dir`, which have a `.git`
    file too.
- `disk-audit.mjs` and `worktree-audit.mjs` work only on macOS, and the skill now says so. On another system each
  prints one line and exits 1, instead of failing with a stack trace at its first macOS tool.
- `tracker.mjs find` refuses an empty or blank word with the usage line. Such a word matched every issue.
- The home folder becomes `~` only at the start of a path.
  - Old: `folder.replace(HOME, "~")` replaced the first match, even in the middle of a path.
  - New: a path changes only when it is the home folder or starts with it and a `/`.
