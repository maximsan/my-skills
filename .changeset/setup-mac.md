---
"claude-rules": minor
---

`claude-rules setup` gives Claude Code, Codex and OpenCode the same rules and skills on a Mac.

`setup` joins the common rules and one workflow file into `generated/AGENTS.md`, links it into all three agents, links
this repo's skills, and installs the missing package skills. Before, `setup` did nothing on any
computer unless you turned the task flow on. So Claude Code and Codex read two hand-written files that differed, and most
of the skills weren't installed.

With the task flow on, on any computer:

- **Old:** `setup` put two import lines in the projects folder's `CLAUDE.md`, and the rules loaded only there.
- **New:** Claude Code reads the joined file from `~/.claude/CLAUDE.md`, in every folder. `setup` removes the two old
  lines, because Claude Code reads both files and would load the rules twice.

On a Mac, `doctor` checks all of this too.

The joined file is a copy, so run `setup` again after you change a rule. `tdd` and `writing-for-agents`, which some of the
skills load, are now installed too.

See [Using `claude-rules`](task-flow/docs/user-guide.md#setup-once-per-computer).
