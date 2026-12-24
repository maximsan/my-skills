---
"claude-rules": minor
---

The `disk-audit` skill runs devkit's commands instead of its own scripts, and keeps its steps, worktree statuses and traps.

- Old: the skill ran `disk-audit.mjs`, `worktree-audit.mjs` and `check-machine.mjs` from its own folder.
- New: it runs `devkit disk-audit`, `devkit worktree-audit` and `devkit check-machine`, as [Review disk-audit and decide whether devkit joins the repo](https://github.com/maximsan/my-skills/issues/10) rules. Where `devkit` isn't linked yet, the skill says how to run it from the repo.
- The worktree statuses lose the Codex chat line, because the column is gone.
- A new trap says how to prove a squash-merged pull request landed: compare files with the default branch, not commit ancestry. It comes from the memory note squash-merge-cleanup, as [Merge the global instructions and the memory rulings into one file](https://github.com/maximsan/my-skills/issues/18) rules.
