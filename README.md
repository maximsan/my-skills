# Claude rules and skills

Rules and skills for AI coding agents, such as Claude Code, that fix five specific things:

- **It describes code it never opened.** Now every claim comes with the file and line, so guessing is visible.
- **It assumes instead of asking.** Now questions get written down and sorted before any get answered.
- **It leaves a mess when it changes approach.** Now every pivot gets a written checkpoint — what still holds, what
  to delete, where to restart — and the diff gets checked both ways before anything is called done.
- **It loses the thread while debugging.** Now every hypothesis, check, and log excerpt goes in `debug.md`, which it
  re-reads before answering each follow-up.
- **It learns nothing between tasks.** Now what it worked out goes in a file the next session reads.

The setup tool, `claude-rules`, has three parts:

- **the core**, which runs every command on Mac, Windows and Linux;
- **machine setup**: `setup` and `doctor`. On a Mac, `setup` gives Claude Code, Codex and OpenCode the same rules and
  skills;
- **the [task flow](docs/GLOSSARY.md#the-task-flow)**, in `task-flow/`: one folder per ticket, filled by five skills in
  order. It is optional, and `setup` asks every time whether to turn it on.

The task flow was written for Windows, so some commands in its guides are for PowerShell. Nothing in its rules or
skills is tied to one system.

**Cost of the task flow:** a few minutes to install. Then roughly 10–15 extra minutes on a ticket, most of it you
reading two files. Worth it on anything non-trivial, not worth it on a typo.
[The loop](task-flow/docs/HOW-IT-WORKS.md#the-loop) says what to skip.

## Start here

1. **See what the task flow does:** [the worked example](task-flow/docs/EXAMPLE.md), one real bug, start to finish.
2. **Set it up, and run your first task:** [Getting started](task-flow/docs/SETUP.md), five steps, about fifteen
   minutes.

Later, when you need them:
- [How it works](task-flow/docs/HOW-IT-WORKS.md): how a task flows through the skills, and where the files live.
- [When something doesn't work](task-flow/docs/TROUBLESHOOTING.md): what to do when something doesn't work.
- [docs/GLOSSARY.md](docs/GLOSSARY.md): the terms this project uses in its own sense, in plain words.

## Install

With this repo in the folder that holds your apps, run these in its folder:

```bash
npm install -g .
claude-rules
```

The menu walks you through `setup`, once per computer. It shows every change first, and asks before making any. On a
Mac it needs git 2.54 or newer, and `gh` signed in. Run it again after you change a rule.

With the task flow on, `add-app` follows, once per app. Then `claude-rules new-task` starts each ticket. At any time,
`claude-rules doctor` checks the tools and the task flow. The [user guide](task-flow/docs/user-guide.md) describes each
command.

## What's where

| Folder | What's in it |
|---|---|
| `docs/` | The glossary, the decision record, and the setup tool's developer guide |
| `rules/` | `common.md` for every task in every app, `workflows/` for how each machine runs a task, `guides/` for setup guides, such as switching on stricter TypeScript settings, plus one file per kind of app: React, TypeScript, microfrontends |
| `skills/` | The skills every machine can use, one folder each |
| `task-flow/` | The task flow: its part of the setup tool, its rules, its skills, the templates copied into each app, and its guides |
| `cli/` | The `claude-rules` setup tool: the core and machine setup |
| `agents/hooks/` | The [agent hooks](agents/hooks/README.md): scripts an agent runs before or after one of its actions |
| `devkit/` | devkit, the command-line tool for the folder that holds your repos: [its README](devkit/README.md) |
| `dotfiles/` | The shell and git settings for a Mac, and the list of its programs: [its README](dotfiles/README.md) |
| `tools/` | The repo's own tools, such as the checks that run before each push |
| `scripts/` | `zip.mjs`, which `pnpm zip` runs to pack this repo for a computer that can't clone it |

## Changing this repo

```
pnpm install
pnpm check
```

```
pnpm changeset
```

`pnpm install` sets up the development tools, once. `pnpm check` lints and type-checks the setup tool, the skills'
scripts, the agent hooks, devkit, the dotfiles' git hooks and the repo's tools in `tools/`, and runs their tests. A
change made for a reason you'd want back later gets a changeset: `pnpm changeset` writes one.
[`CHANGELOG.md`](CHANGELOG.md) holds the whole history. Changesets and commit messages follow [CONTRIBUTING.md](CONTRIBUTING.md).
