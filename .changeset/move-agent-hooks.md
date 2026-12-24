---
"claude-rules": minor
---

The agent hooks live in `agents/hooks/`, and each reads the input of every agent that [Review the agent hooks](https://github.com/maximsan/my-skills/issues/15) names.

- Old: the gates, the temp-clone warning and the tool log sat in `~/.claude/hooks` on one Mac, with their own lint
  config. BrewPath's worktree check was in Dart and knew only Claude's folder. `skill-home-gate` sat in `cli/hooks/`.
- New: one copy of each, checked by the repo's lint, type check and tests on macOS, Linux and Windows. The shell
  gates answer Cursor in its JSON format. The worktree check knows each agent's own folder. `log-tool` is in Node, so
  it no longer needs Bash and `jq`.
- `review-gate` read a `|` inside quotes or a heredoc as the start of a new command. It blocked a read-only `grep`
  whose pattern held `|gh pr create`. The gates now read a command line the way a shell splits it.
- `review-gate`'s message no longer prints the line that records a review, so an agent can't copy it and skip the
  review. It points to `review-and-fix`.
- `lint-on-edit` is dropped: the repo's own lint covers the hooks.
- No agent runs these copies yet. `setup` registers them in
  [Build setup: hooks, command policies, settings, dotfiles and devkit](https://github.com/maximsan/my-skills/issues/41).
