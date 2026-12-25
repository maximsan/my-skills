---
"claude-rules": patch
---

Four bugs in the `disk-audit` and `github-tracker` scripts are fixed.

- `worktree-audit.mjs` lists each worktree once.
  - Old: the script took every folder holding `.git` as a repo's own folder. A worktree holds `.git` too, as a file, so
    the repo's worktrees were listed twice.
  - New: the script asks git which repo each folder belongs to, with `git rev-parse --git-common-dir`, and keeps the
    first folder of each repo.
  - Codex's worktrees folder is searched the same way.
  - Rejected: taking only folders that hold a `.git` folder. Codex's worktrees and repos made with
    `git init --separate-git-dir` hold a `.git` file, so the audit would skip them.
- `disk-audit.mjs` works only on macOS, and the skill now says so.
  - Old: on another system it stopped with a stack trace at its first macOS command, `df` on `/System/Volumes/Data`.
  - New: it prints one line saying it needs macOS, and exits 1.
- `worktree-audit.mjs` runs on every system, and the skill's description says so.
  - Old: it found the folder each running process works in with `lsof` alone. Without `lsof`, every worktree looked
    free, and a missing `sqlite3` left the Codex chat column empty, both without a word.
  - New: without `lsof`, it reads Linux's `/proc/<pid>/cwd` links, as `proc_pid_cwd(5)` describes, and skips a link it
    may not read. When neither names a folder, as on Windows, it prints one warning line: a worktree in use may look
    free.
  - New: when `sqlite3` can't read Codex's conversations, it prints one warning line: the Codex chat column is empty.
- `tracker.mjs find` refuses an empty or blank word.
  - Old: such a word matched every issue.
  - New: it stops with the usage line.
- The home folder becomes `~` only at the start of a path.
  - Old: `folder.replace(HOME, "~")` replaced the first match, even in the middle of a path.
  - New: a path changes only when it is the home folder or starts with it and a `/`.
