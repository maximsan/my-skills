# Working in this repo

- **Macs first, then Linux and Windows,** as the repo's [decision record](../docs/adr/0001-one-repo-sets-up-every-mac-and-project.md) says. devkit was first built for a Windows 365 Cloud PC: there the user has no administrator rights and probably no Developer Mode. A Windows check must hold on that machine.
- **Docs.** Terms: the repo's [glossary](../docs/GLOSSARY.md#devkit). What the scripts refuse, check and keep: [docs/safety-model.md](docs/safety-model.md). Decisions: the repo's [decision folder](../docs/adr/), one file per decision, named `devkit-…`. Changes per version: [CHANGELOG.md](CHANGELOG.md), written by Changesets; a change a user notices gets a changeset, as the repo's [CONTRIBUTING.md](../CONTRIBUTING.md) says. The README is the owner's cheat sheet: commands, setup and links.
- **Done means `pnpm check` passes,** run from the repo's top folder. The house rules, each with its reason, are in the repo's `eslint.config.mjs`.

## Commands

From the repo's top folder:

```bash
pnpm install                                         # once: the lint, type-check and test tools
pnpm check                                           # lint, then type check, then all tests
pnpm format                                          # auto-fix lint findings
pnpm vitest run devkit/tests/shared/run.test.mjs     # one test file
pnpm vitest run devkit/tests/shared/run.test.mjs -t "planAndRun"   # tests by name
pnpm changeset                                       # describe a change for the changelog
```

From this folder:

```bash
node index.mjs nmclean --dry-run               # run a command from a repos folder, plan only
node scripts/screen.mjs nmclean --keys "space enter y enter"   # the final screen of a run on a sample folder
```

The scripts themselves need Node 26 or later and no install.

## Architecture

- **One entry point.** `index.mjs` looks the command up in `lib/commands/index.mjs` (`COMMANDS`, where a command may also have aliases) and starts it through `runCommand` (`lib/shared/cli.mjs`). `runCommand` builds the [run context](../docs/GLOSSARY.md#devkit) from the process and sets the exit code. A thrown `SafetyError` becomes exit code 2.
- **Commands import the shared code only through `lib/shared/index.mjs`.** `disk-audit`, `worktree-audit` and `check-machine` only read: they take their folders and output from the run context, and skip the plan. `pull` (`lib/commands/gpall.mjs`) is the exception: it imports nothing from `lib/shared/` and takes its folder, output and progress line from the run context, so a few helpers are copied there on purpose. Comments that say "keep in sync with gpall.mjs" mark them.
- **Every command except pull and the three that only read has the same shape:**
  1. `parseArgs`;
  2. `findReposHere`, which refuses an unsafe current folder before it finds repos;
  3. build plan sections, whose items are `{ name, skip, run }`;
  4. `planAndRun`, which prints the plan, stops there when the run only looks ([the decision](../docs/adr/0004-devkit-confirm-no-schedule.md)), lets the person pick groups of items (`PlanItem.group`), asks for confirmation, takes the lock, runs the items in a pool and writes the log.
- **Check and remove come in pairs.** The plan calls the check (`checkRepoFolder`, `checkTempEntry`). Each item's `run` calls the matching remove (`removeRepoFolder`, `removeTempEntry`), which runs the check again first. Every folder deletion ends in `safeRemoveTree` (`lib/shared/remove.mjs`): it renames the folder, validates it again, then deletes. Never delete through any other path.
- **Operating-system differences live only in `PLATFORM_RULES`** (`lib/shared/platform.mjs`, [the decision](../docs/adr/0006-devkit-platform-rules-table.md)). How to add one is written above the `PlatformRules` type.
- **Tests mirror `lib/`** in `tests/commands/` and `tests/shared/`, and Vitest runs them. `tests/setup.mjs`:
  - `testContext` calls a command's `main` in the same process, with its own run context;
  - `runCli` starts `index.mjs` as a separate process;
  - `tempWorkspace` gives each test file its own folder.

  `tests/utils.mjs` builds repos, files and links. Folder links are junctions, so the tests need no extra rights on Windows. `tests/terminal.mjs` is a fake terminal: `runOnScreen` runs a command with the real pick list and y/N question, presses keys and returns the final screen.
