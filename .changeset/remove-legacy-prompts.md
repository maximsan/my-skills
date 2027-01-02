---
"claude-rules": patch
---

The `legacy/` folder, with the four original prompts, is deleted.

Nothing used the prompts any more. Four skills replaced them: `task-plan`, `task-implement`, `create` and `write-tests`.
Earlier entries say why `create` and `write-tests` differ from their prompts. The reasons for the other two were only in
the deleted files:

- **An existing plan:** the old prompt asked whether to overwrite `plan.md` or write `plan-v2.md`. `task-plan` updates
  `plan.md` in place, so a ticket never has two plans.
- **Subagents:** the old prompt had a subagent write the plan. `task-plan` uses subagents to read code and to attack the
  finished draft. Writing the plan needs the whole picture.
- **Being unsure:** the old prompt only said to stop and ask when blocked. `task-implement` says when to ask, and when to
  carry on and note it.

The prompts stay in the git history. For example, `git show b1127bc:legacy/task.md` shows one.
