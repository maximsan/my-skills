---
"claude-rules": minor
---

`claude-rules setup` gives Claude Code, Codex and OpenCode the same rules and skills on a Mac.

`setup` joins the common rules and one file of workflow rules into the [instruction file](docs/GLOSSARY.md),
`generated/AGENTS.md`. It links that file into all three agents, links the skills repo's skills, and installs the missing
package skills, which are skills from other people's repos.

Before, `setup` did nothing on any computer unless you turned the task flow on. So Claude Code and Codex read two
hand-written files that differed, and most of the skills weren't installed.

With the task flow on, on any computer:

- **Old:** `setup` put two import lines in the projects folder's `CLAUDE.md`, and the rules loaded only there.
- **New:** Claude Code reads the instruction file from `~/.claude/CLAUDE.md`, in every folder. `setup` removes the two
  old lines, because Claude Code reads both files and would load the rules twice.

`setup` then also installs `tdd` and `writing-for-agents`, which some of the skills load.

The instruction file is a copy of the rules, so run `setup` again after you change a rule. On Mac and Linux, text written
to `~/.claude/CLAUDE.md` lands in that copy. `setup` backs the copy up before it builds it again, when someone edited it.

See [Using `claude-rules`](task-flow/docs/user-guide.md#setup-once-per-computer).
