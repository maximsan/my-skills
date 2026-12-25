---
"claude-rules": minor
---

The agent hooks live in `agents/hooks/`, and each reads the input of every agent that [Review the agent hooks](https://github.com/maximsan/my-skills/issues/15) names.

- Old:
  - The gates, the temp-clone warning and the tool log sat in `~/.claude/hooks` on one Mac, with their own lint
    config.
  - BrewPath, one of the owner's apps, had its own worktree check in Dart. It allowed worktrees only in
    `.claude/worktrees/`.
  - `skill-home-gate` sat in `cli/hooks/`.
  - `empty-body-gate`, which blocks an empty `gh` body file, ran only in Claude Code.
- New:
  - One copy of each hook, checked by the repo's lint, type check and tests on macOS, Linux and Windows.
  - The hooks that check a shell command answer Cursor in its JSON format.
  - The worktree check knows each agent's own folder.
  - `empty-body-gate` reads all four agents' input.
  - `log-tool` is written in Node, so it no longer needs Bash and `jq`.
- `review-gate` read a `|` inside quotes or a heredoc as the start of a new command. So it blocked a read-only
  `grep` whose pattern held `|gh pr create`. The hooks now split a command line the way bash and zsh do.
- `review-gate`'s message no longer prints the line that records a review, so an agent can't copy it and skip the
  review. It points to `review-and-fix`.
- `prose-gate`:
  - Old: it also checked the text of Claude Code's questions and the Markdown Claude Code wrote to docs.
  - New: it checks only `gh` issue and PR bodies, because Claude Code doesn't run `prose-gate`.
- `lint-on-edit` is dropped: the repo's own lint covers the hooks.
- No agent runs these copies yet. `setup` registers them in
  [Build setup: hooks, command policies, settings, dotfiles and devkit](https://github.com/maximsan/my-skills/issues/41).
