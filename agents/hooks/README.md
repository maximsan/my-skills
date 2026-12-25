# Agent hooks

Each file here is an [agent hook](../../docs/GLOSSARY.md): a script an agent runs before or after one of its actions.
The agent sends the action as JSON on stdin. A hook that blocks the action answers in that agent's format.

No agent runs these copies yet. `claude-rules setup`, the command that sets up a computer, will register each hook
in the agents named below. Until then, a hook is turned on by hand: add its entry to the agent's hook settings, such
as `~/.claude/settings.json` for Claude Code.

| Hook | What it does | Reads the input of |
|---|---|---|
| `review-gate.mjs` | Blocks opening a PR, or pushing to a branch with an open PR, until the `review-and-fix` skill has reviewed the commit | Claude Code, Codex, Cursor, OpenCode |
| `git-add-gate.mjs` | Blocks `git add -A`, `--all` and `.` | Claude Code, Codex, Cursor, OpenCode |
| `zsh-equals-gate.mjs` | Blocks a bare word starting with `=`, which zsh turns into a program's path | Claude Code, Codex, Cursor, OpenCode |
| `worktree-location-gate.mjs` | Blocks a `git worktree add` that aims outside the agent's own worktree folder. The agent's name is its one argument: `claude`, `codex`, `cursor` or `opencode` | Claude Code, Codex, Cursor, OpenCode |
| `empty-body-gate.mjs` | Blocks a `gh` issue or PR command whose body file is empty, which would delete the description | Claude Code, Codex, Cursor, OpenCode |
| `prose-gate.mjs` | Blocks an issue or PR body with an aside between two em dashes. Claude Code doesn't run it | Codex, Cursor, OpenCode |
| `unpushed-temp-clones.mjs` | Warns about temp-folder clones with commits on no remote | Claude Code, Codex, Cursor, OpenCode |
| `log-tool.mjs` | After a skill load, a helper-agent start or an outside tool call, tells the agent to announce it in one line | Claude Code; Codex for outside tools |
| `skill-home-gate.mjs` | Blocks a file write into a skill folder under `~/.agents/skills` or `~/.claude/skills` that lands outside this repo's `skills/` | Claude Code |

## How the agents differ

- Claude Code and Codex send a shell command as a `Bash` tool call. They block it on exit code 2 and show the agent
  the text on stderr.
- OpenCode runs the hooks through a plugin that sends the same tool call.
- Cursor sends `beforeShellExecution` and needs a JSON answer, `allow` or `deny`, every time.
- Cursor isn't installed on the owner's Mac, so its hooks are untested.

`lib/agent-event.mjs` reads a shell command from any of these events and answers in the agent's format.
`lib/shell-commands.mjs` splits a command line into the commands a shell would run, so text inside quotes or a
heredoc never counts as a command. `zsh-equals-gate.mjs` reads words itself, because it must know whether a word
was quoted.

`prose-gate.mjs` keeps the texts it already reported in `state/`, which git ignores.

## Tests

Each hook's tests sit beside it, in `<hook>.test.mjs`. `pnpm test` runs them with the rest of the repo's tests.
