---
"claude-rules": minor
---

The `disk-audit` skill runs devkit's commands instead of its own scripts, and keeps its steps, worktree statuses and traps.

- Old: the skill ran `disk-audit.mjs`, `worktree-audit.mjs` and `check-machine.mjs` from its own folder.
- New: it runs `devkit disk-audit`, `devkit worktree-audit` and `devkit check-machine`, as [Review disk-audit and decide whether devkit joins the repo](https://github.com/maximsan/my-skills/issues/10) decided. Where `devkit` isn't linked yet, the skill says how to run it from the repo.
- The description says the worktree audit runs on any system, and the skill says how it finds a worktree in use.
- The worktree statuses lose the Codex chat line, because `devkit worktree-audit` has no Codex chat column.
- A new trap says how to prove a squash-merged pull request landed: compare its files with the default branch. Its commits are not in the default branch, so git calls them unmerged.
- The trap comes from an agent memory note on cleaning up after a squash merge, which only Claude sessions in one project saw. [Merge the global instructions and the memory rulings into one file](https://github.com/maximsan/my-skills/issues/18) decided it belongs in this skill.
