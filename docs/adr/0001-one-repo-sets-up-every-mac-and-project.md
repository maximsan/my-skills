# One repo sets up every machine and project

Status: accepted, partly built. The repo needs Node 26 and uses pnpm, Vitest and Changesets.

This repo becomes the one home for the owner's [shared set](../GLOSSARY.md). Each of these choices had a real
alternative:

- **Any machine the owner uses.** Macs are supported first, then Windows and Linux. The old work laptop keeps a
  separate copy of this repo that takes no updates from it. The shared set no longer has to work on Claude Code
  2.1.39. Keep support for Windows, Linux and the task flow, even if dropping one of them would mean less
  maintenance. The owner may need any of them later, on another machine or in another job.
- **Four coding agents:** Claude Code, Codex, Cursor and OpenCode. Each gets every part it supports. A part it can't
  take is listed as a gap, not worked around.
- **Two ways to deliver the shared set:**
  - [Agent-wide items](../GLOSSARY.md) are linked once per machine by `claude-rules setup`: instructions, skills, agent
    hooks, command policies and dotfiles. Skills stay links, not an npm package.
  - [Project items](../GLOSSARY.md) are npm packages under `@maximsan`, published by a GitHub workflow through npm
    trusted publishing, with no token. Shared GitHub workflows are reusable workflows named `reusable-*.yml`.
  - `claude-rules add-project` adds what a project is missing: its packages, files and MCP servers. A project that
    isn't a Node project gets no npm packages.
- **One tool, three parts.** `claude-rules` splits by what each part does:
  - the core: the shared code that runs every command on Mac, Windows and Linux. It also checks that Node, git and
    the `claude-rules` command are installed, because every machine needs those checks;
  - machine setup: `setup`, `doctor`, and later `add-project`;
  - the [task flow](../GLOSSARY.md), in `task-flow/`. It is optional: `setup` asks every time whether to turn it on,
    and it stays off on the Macs. The task flow must keep working even while every machine has it turned off.
    One of its skills may still be shortened or deleted.
- **One global instruction file,** linked into each agent's place for it. Cursor has no such place, so its copy is
  pasted by hand, and `doctor` reports when that copy is out of date. `setup` builds the global instruction file
  from two files: `rules/common.md`, and `rules/workflows/github-flow.md` or, when the task flow is on, the task
  flow's own rules file. A rule both ways of working share is written once, in `common.md`. On Windows,
  `~/.claude/CLAUDE.md` imports the global instruction file instead of being a link to it, because a file link there
  needs administrator rights or Developer Mode.
- **One list of [command policies](../GLOSSARY.md),** such as asking before `git push`. `setup` writes it into each
  agent's own format. Each agent saves its own "always allow" answers in a file it rewrites itself, so that file
  stays outside the repo.
- **`setup` owns only the settings that carry the owner's rules.** In Claude Code that is hooks, command policies,
  the `AGENTS.md` setting, attribution and skill overrides. Plugins, model, effort and other settings stay per machine.
- **`AGENTS.md` is each project's only instruction file.** By default, Claude Code skips `AGENTS.md` when a project has a
  `CLAUDE.md`. `setup` changes that setting, so Claude Code reads both.
- **A project's MCP servers live in the project,** set up for every agent that supports them.
- **The dotfiles live here,** in `dotfiles/`, without the history of the old `my-dotfiles` repo, which is archived. They are linked by the same `setup`.
  Volta is the only Node manager.
- **devkit lives here,** without the history of its old repo, `maximsan/devkit`. The old repo is archived. `setup`
  links the `devkit` command once per machine, like the agent-wide items. No project installs devkit, so it is never
  published to npm. The `disk-audit` skill's scripts become devkit commands.
- **A ruling saved in an agent's private memory moves into the shared instructions or these docs,** so every agent
  sees it.
- **An item is shared when it would work unchanged in any project of its kind,** even before a second project uses
  it.
- **Ask, don't guess.** A skill checks every fact it can check. When a choice is still open, it asks the owner
  before acting.
- **The repo's own tooling:**
  - pnpm workspaces;
  - JavaScript with JSDoc types, checked by `tsc`;
  - Vitest;
  - Changesets for every package's version and changelog;
  - Node 26 or later for the repo's tools, because 26 is the newest long-term-support release. A published package declares the oldest Node it works on;
  - no task runner until the full check gets slow;
  - no branch protection while the owner is the only contributor.

  ESLint stays until the shared lint review picks between it, Biome and Oxlint.

**Cost:**

- Merging, publishing and every machine's setup depend on one repo.
- The task flow is built on the core, and its tests run on Windows, macOS and Linux. A change to the core must keep
  them passing.
- Renaming the repo's folder breaks every link until `setup` runs again.
- Cursor's global rules can drift between `doctor` runs.
- Only the command policies and the instructions stop an agent from pushing to `main`.
