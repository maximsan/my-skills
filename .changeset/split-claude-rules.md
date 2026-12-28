---
"claude-rules": major
---

The tool is split into three parts: the core, machine setup and the task flow, which now lives in `task-flow/`.

The task flow is the optional way of working with one folder per ticket. Before, its code, rules, skills, templates
and guides sat among the parts every machine uses, so a Mac that never runs it still carried its paths. Now
`claude-rules setup` asks on every run "Turn on the task flow?", with no default. If you answer no, `setup`
makes no links and writes no files.

- `setup` no longer takes `--yes`, because its question has no default.
- `doctor` checks Node, git and the `claude-rules` command on every machine, and the task flow only while it's on.
- The projects folder's `.claude/skills` now holds one link per skill, as each app does, because the skills come from
  two folders: `task-flow/skills/` and `skills/`. `setup` replaces its own old single link. A real folder there is
  kept, with the links added beside your own skills.
- The guide to stricter TypeScript settings moved from `templates/` to `rules/guides/typescript-setup.md`. It
  covers every TypeScript app, so it stays outside the task flow.
- The task flow's guides moved to `task-flow/docs/`: [Getting started](task-flow/docs/SETUP.md) and the
  [user guide](task-flow/docs/user-guide.md).
