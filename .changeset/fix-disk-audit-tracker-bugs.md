---
"claude-rules": patch
---

Four bugs in the `disk-audit` and `github-tracker` scripts are fixed.

- `worktree-audit.mjs` lists each worktree once.
  - Old: every folder with a `.git` entry counted as a main checkout. A linked worktree has a `.git` file, so its repo's
    worktrees were listed a second time.
  - New: the script keeps the first folder it finds of each repo, picked by `git rev-parse --git-common-dir`. Codex's
    worktrees folder is searched the same way.
  - Rejected: taking only folders whose `.git` is a folder. Codex's worktrees and repos made with
    `git init --separate-git-dir` have a `.git` file, so the audit would skip them.
- `disk-audit.mjs` works only on macOS, and the skill now says so.
  - Old: on another system it stopped with a stack trace at its first macOS command, `df` on `/System/Volumes/Data`.
  - New: it prints one line saying it needs macOS, and exits 1.
  - `worktree-audit.mjs` keeps running on every system. Each command it runs that fails gives an empty answer, not a
    stop.
- `tracker.mjs find` refuses an empty or blank word with the usage line.
  - Old: such a word matched every issue.
- The home folder becomes `~` only at the start of a path.
  - Old: `folder.replace(HOME, "~")` replaced the first match, even in the middle of a path.
  - New: a path changes only when it is the home folder or starts with it and a `/`.
