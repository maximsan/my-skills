---
"claude-rules": patch
---

The `legacy/` folder, with the four original prompts, is deleted.

Nothing used the prompts any more. The skills `task-plan`, `task-implement`, `create` and `write-tests` replaced them, and
this changelog says why. The prompts stay in the git history: `git log -- legacy` lists the commits that hold them.
