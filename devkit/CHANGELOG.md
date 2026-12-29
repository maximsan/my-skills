# devkit

What changed in each version of devkit. The newest version comes first. Version numbers follow [semantic versioning](https://semver.org/): a new feature raises the middle number, a fix the last one.

Each change waits as a [changeset](../docs/GLOSSARY.md) until the repo's "Version Packages" pull request moves it here, as the repo's [CONTRIBUTING.md](../CONTRIBUTING.md#changesets) says. The versions up to 2.3.0 were written before devkit moved into this repo, in its old repo, `maximsan/devkit`.

## 3.0.0

### Major Changes

- 2026-12-24: devkit moves into this repo, as [Review disk-audit and decide whether devkit joins the repo](https://github.com/maximsan/my-skills/issues/10) decided, and gains three commands that only read: `disk-audit`, `worktree-audit` and `check-machine`.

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

## 2.3.0 (2026-10-23)

### Changed

- The question before acting asks `[y/N]`: type `y` or `yes` to go ahead. Enter alone, or any other answer, changes nothing.
- The key help above the pick list is easier to read: hints are separated by `·`, keys are bold and the rest dim. The `>` pointer has the same pink as the progress line.

## 2.2.0 (2026-10-23)

### Changed

- Result lines show `ok` in green and `FAIL` in red where the terminal shows colors. `skip` in `pull` and `keep` in a plan are dim. Output sent to a pipe or a file, and the log file, stay plain text.

## 2.1.0 (2026-10-23)

### Changed

- `pull` skips a repo whose branch has no upstream branch, such as a read-only clone, or whose HEAD is detached. The repo gets a `skip` line, the summary counts it, and it no longer makes the run fail.

## 2.0.0 (2026-10-21)

A major version, because commands that use `--apply`, `--build-days` or `--temp-days` stop working. Run them without `--apply` in a terminal, or replace `--apply --yes` with `--yes`; leave out the two `devclean` options.

### Changed

- In a terminal, `nmclean`, `install`, `devclean` and `token` no longer stop after the plan: they show the pick list and ask for "yes" right away. Esc or any answer other than "yes" changes nothing. Without a terminal they still only print the plan. See [the decision](../docs/adr/0004-devkit-confirm-no-schedule.md).
- `--yes` alone now takes everything without questions, also without a terminal. It replaces `--apply --yes`.
- In the pick list, the `[x]` of a selected line is green where the terminal shows colors.

### Removed

- `--apply`. Using it stops the run with a message that names `--yes` instead.
- `devclean --build-days` and `--temp-days`. Build outputs and temp-folder entries always count as old after 7 days; `devclean --help` says so.

### Added

- `--dry-run` only prints the plan, also in a terminal.

### Fixed

- Esc at the "Type yes to continue" question cancels, as it does in the pick list. The question says so.

## 1.3.0 (2026-10-21)

### Added

- `nmclean --only` takes repo names or folder paths, so `--apply --yes` can act on some folders without the pick list. Only the named repos are measured. A name that matches no repo and no folder stops the run before anything changes.

## 1.2.0 (2026-10-21)

### Changed

- `nmclean`'s pick list shows each `node_modules` folder on its own line, so you can pick single folders inside a repo, such as only a repo's top-level `node_modules`.
- Enter in the pick list takes the line under the cursor when no line is selected.
- The name column of a plan grows to the longest name, so the sizes line up.
- The first word of the progress line is pink.

### Faster

- Measuring folder sizes reads all entries of a folder at once instead of one file at a time. On a Windows 365 Cloud PC, measuring 223,600 files took about 16 s instead of 42 s.
- The safety check right before each deletion reads only the folder listings, because it needs no sizes. `install`'s check of an existing `node_modules` does the same.

### Added

- `tools/nmclean-timing.mjs` times each step of an `nmclean` dry run. It is not part of the package.

## 1.1.0 (2026-10-21)

### Added

- Short command names: `pull`, `install` and `token`. The old names `gpall`, `nminstall` and `npmrctoken` still work.
- A pick list after `--apply`: choose which folders, repos, `.npmrc` files or `devclean` sections to act on. It uses the arrow keys where the terminal allows, and typed numbers elsewhere. `--yes` skips it and takes everything.
- A progress line while a command plans and runs, in color where the terminal shows colors. Where the terminal can't redraw a line, a plain line appears every few seconds.
- A dry run ends with the full command that applies it.
- Examples in `devclean --help`.

### Changed

- Plan headings no longer count repos.

## 1.0.0 (2026-10-21)

The first package: `gpall`, `nmclean`, `nminstall`, `devclean` and `npmrctoken`, behind the one `devkit` command. The [safety model](docs/safety-model.md) describes what they refuse, check and keep.
