---
"devkit": major
---

devkit moves into this repo, as [Review disk-audit and decide whether devkit joins the repo](https://github.com/maximsan/my-skills/issues/10) decided, and gains three commands that only read: `disk-audit`, `worktree-audit` and `check-machine`.

A major version, because devkit now needs Node 26 or later. It ran on Node 18.

- Old: devkit lived in its own repo, `maximsan/devkit`, with npm, Node's own test runner and its own release scripts. CI ran it on Windows and Linux, with an extra Node 18 run.
- New: it lives in `devkit/`, a package of this repo's pnpm workspace, without its old history. The repo's lint, type check and Vitest run cover it, and Changesets writes its changelog. Each push runs its tests on Linux in Docker, and GitHub runs them on Linux, macOS and Windows after a push to `main`, with Node 26.
- On a machine with this repo, `npm link` in `devkit/` links the `devkit` command. `claude-rules setup` will link it instead, once [Build setup: hooks, command policies, settings, dotfiles and devkit](https://github.com/maximsan/my-skills/issues/41) is built. `npm pack` still builds one file for a machine without the repo.
- The terms of devkit's glossary joined `docs/GLOSSARY.md`, and its decisions joined `docs/adr/` as the files named `devkit-…`. The repo keeps one glossary and one decision folder.

`install` and `devclean` handle pnpm and bun too.

- Old: `install` skipped a pnpm or bun repo, and `devclean` cleaned only the npm and Yarn 1 caches.
- New: `pnpm-lock.yaml` runs `pnpm install --frozen-lockfile`, and `bun.lock` or `bun.lockb` runs `bun install --frozen-lockfile`. A repo with lockfiles of more than one manager is skipped with the reason.
- For a pnpm repo, `install` asks pnpm for the workspace folders, with `pnpm ls --recursive --depth -1 --json`, and checks each `node_modules` as for npm. pnpm lists its workspaces in `pnpm-workspace.yaml`, which devkit doesn't read itself.
- `devclean`'s cache section adds the pnpm store, cleaned with `pnpm store prune`, and the bun cache, cleaned with `bun pm cache rm`. `pnpm store prune` removes only packages no project uses.

The `disk-audit` skill's three scripts became the three new commands, with fixes:

- `worktree-audit` searches the current folder, or the folders named, down to each repo at any depth.
  - Old: it searched `~/projects`, exactly 3 levels deep.
  - It still lists each worktree once, picking one folder per repo by `git rev-parse --git-common-dir`.
- `worktree-audit` drops the Codex chat column, which it read from Codex's private database.
- `worktree-audit` drops its search of `~/.codex/worktrees`.
- `worktree-audit` works on every system, as in [Fix four bugs in the disk-audit and github-tracker scripts](https://github.com/maximsan/my-skills/pull/70).
  - Old: it found the folder each running program works in only with `lsof`, a tool that lists open files. Without `lsof`, every worktree looked free, with no warning.
  - New: on Linux, each running program has a folder in `/proc`, which holds a `cwd` link to the folder the program works in. Without `lsof`, the audit reads those links, as the `proc_pid_cwd(5)` manual page describes. It skips a link it may not read.
  - New: when `lsof` and `/proc` both name no folder, as on Windows, it prints one warning line: a worktree in use may look free.
- A worktree whose top folder changed in the last 7 days still counts as recent.
- `disk-audit` reads the Homebrew folder from `brew --prefix`, and leaves it out when Homebrew isn't installed.
  - Old: it read `/opt/homebrew`.
- `disk-audit` still prints one line and exits 1 off macOS. The line now goes to standard output, like every devkit message.
- A mistyped option of the three commands is refused with exit code 2, as in every devkit command.

Changes waiting in the old repo for its next release:

- Counts and ages are words: "5 folders", "4 repos", "today", "1 day ago" instead of "item(s)" and "day(s)".
- Paths in your home folder are written with `~`, such as `~/projects`.
- In a plan, sizes are right-aligned, and the `do` word is yellow where the terminal shows colors.
- Before the pick list, a section with more than 10 items to do shows its 10 largest and one `... and N more` line. `--dry-run` still lists every item.
- The pick list closes into one `Picked:` line.
- The end line gives the size freed, such as `Done: 2 folders deleted, 585.9 KB freed.` The log path is on its own dim line.
- `pull` said "all up to date" when it had skipped every repo. It now says "nothing pulled".
- The `~/.claude` note in `devclean` no longer breaks a sentence across two lines.
- `token` asks for the token in a hidden terminal prompt. Token arguments are no longer accepted.
- `install` checks workspace `node_modules` folders before installing. It skips a repo whose workspace path is a link, can't be read, or uses a pattern devkit can't resolve.
