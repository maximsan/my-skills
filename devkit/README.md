# devkit

Node.js commands for the folder that holds your git repos. They run on macOS, Linux and Windows. They were first built for a Windows 365 Cloud PC. They need Node 26 or later and git on PATH, and nothing else: no dependencies. The terms they use are in the repo's [glossary](../docs/GLOSSARY.md#devkit).

| Command | What it does | Default |
|---|---|---|
| `pull` (alias `gpall`) | `git pull --ff-only --prune` in every repo, in parallel; a branch without an upstream branch is skipped | runs immediately (a refused pull changes nothing) |
| `nmclean` | deletes `node_modules` in every repo, including workspace packages | plan, pick, confirm |
| `install` (alias `nminstall`) | lockfile-exact install: `npm ci`, `yarn install --frozen-lockfile` (Yarn 1), `yarn install --immutable` (Yarn 2+), `pnpm install --frozen-lockfile` or `bun install --frozen-lockfile` | plan, pick, confirm; one repo at a time |
| `devclean` | periodic cleanup: stale `node_modules`, old build outputs, old temp-folder entries, the npm and Yarn 1 caches, the pnpm store and the bun cache; review-only report of agent files | plan, pick, confirm |
| `token` (alias `npmrctoken`) | puts a new registry token into the `_authToken=` line of every `.npmrc`, in repos and their package folders | plan, pick, confirm |
| `disk-audit` | where disk space went and what changed recently, on macOS only; takes minutes | reads only |
| `worktree-audit` | every git worktree below the current folder, or the folders named, at any depth, with whether its folder could go | reads only |
| `check-machine` | free disk and processor load before a long run; exits 1 under 4 GB free (`--floor-gb`) | reads only |

The `disk-audit` skill runs the last three.

The folder holds:

- `index.mjs`: the one entry point. It starts a command by name: `node index.mjs nmclean`.
- `lib/`: all code.
  - `lib/commands/`: one file per command; `devclean` has a folder with one file per section. `lib/commands/index.mjs` lists the commands; a new command is one new file plus one line there.
  - `lib/shared/`: the shared code, one file per area. It holds the safety checks and the plan → confirm → run flow of `nmclean`, `install`, `devclean` and `token`, which import it only through `lib/shared/index.mjs`. The three commands that only read import it the same way. `pull` (`gpall.mjs`) is standalone: it deletes nothing, so it needs none of those checks, and it imports nothing from `lib/shared/`.
- `docs/safety-model.md`: the [safety model](docs/safety-model.md). The terms are in the repo's [glossary](../docs/GLOSSARY.md#devkit), and the decisions in the repo's [decision folder](../docs/adr/), in the files named `devkit-…`.
- `CHANGELOG.md`: the [changes in each version](CHANGELOG.md).
- `AGENTS.md`: working rules for coding agents; `CLAUDE.md` loads it.
- `scripts/screen.mjs`: runs a command on a sample repos folder in a fake terminal and prints the final screen.
- `tools/`: one-off diagnostics, run by hand. `tools/nmclean-timing.mjs` times each step of an `nmclean` dry run. They are not in the package and not linted.
- `tests/`: the tests, in `tests/commands/` and `tests/shared/` like the code they test. `tests/setup.mjs` prepares a test run; `tests/utils.mjs` builds files, repos and links for tests.

All the commands share these conventions:

- an optional bare number sets the number of parallel jobs;
- an `ok`/`FAIL` line is printed per item as it finishes;
- while a command plans or runs, a status line at the bottom shows what it is doing, how far it got and how long it has taken. It goes to stderr, so output sent to a file stays clean. Where the terminal can't redraw a line, a plain status line is printed every few seconds instead;
- failures are listed with details at the end;
- every item is attempted even after a failure;
- exit codes: `0` all ok, `1` some items failed, `2` refused before changing anything (including a mistyped option).

## Setup

Nothing is published to a registry: `"private": true` in `package.json` makes npm refuse to publish. No project installs devkit as a dependency.

On a machine with this repo, link the command from the repo. `claude-rules setup` will do this; until it does, run this once in this folder:

```bash
npm link
```

`devkit` then runs the code in the repo directly, so a `git pull` of the repo updates it. Check it with `devkit --help`. Without the link, `node devkit/index.mjs <command>` from the repo's top folder runs a command too.

On a machine without the repo, such as the Cloud PC, the commands travel as one package file:

1. In this folder, build the package:

   ```bash
   npm pack    # writes devkit-<version>.tgz with index.mjs, lib/, package.json and this README
   ```

2. Copy the `.tgz` file to the machine where you want the commands.
3. On that machine, install it:

   ```bash
   npm install -g ./devkit-<version>.tgz
   ```

   This adds the command `devkit` for your user, in Git Bash, PowerShell and cmd alike. It needs no administrator rights: on Windows, npm installs into `%AppData%\npm` ([npm folders](https://docs.npmjs.com/cli/v11/configuring-npm/folders)). It downloads nothing, because the package has no dependencies. To update, build the package again and install the new file the same way. It replaces the installed version.

Optional: to see a reminder when a cleanup is due, add this line to your shell's startup file (`~/.bashrc` for Git Bash and most Linux shells, `~/.zshrc` on macOS):

```bash
devkit devclean --due
```

Run the commands from your repos folder, for example `devkit nmclean`. Each command has `--help`. In a terminal, `nmclean`, `install`, `devclean` and `token` print the plan, then show a list to pick from, then ask "[y/N]": type `y` to go ahead.

- the list holds `node_modules` folders for `nmclean`, repos for `install`, `.npmrc` files for `token`, and sections for `devclean`;
- move with the arrow keys and select with Space; Enter with nothing selected takes the line under the cursor; Esc cancels;
- where the terminal does not accept single keypresses, you type the numbers instead, e.g. `1,3,5-7`.

Other ways to run them:

- `--dry-run` only prints the plan. Without a terminal, for example when the output goes to a file, the commands only print the plan too.
- `--yes` takes everything, without the list and without the y/N question. The token command still requires a terminal for hidden token entry.
- `nmclean --only` narrows the plan to repo names or folder paths as the plan shows them (`devkit nmclean --only app-one,app-two/node_modules`); `devclean --only` takes section names.

If a script reports that there is no interactive terminal (Git Bash outside VS Code can do this), use the VS Code terminal or PowerShell, or add `--yes` after reviewing the plan.

### Updating the registry token

Run `devkit token` and paste the token at the hidden terminal prompt. Then review the plan, pick files and confirm. Use `devkit token --dry-run` to see the plan without writing.

The token is not placed in the command line or shell history. A terminal is required even with `--yes`.
Tokens are shown masked in the plan and log. The former `devkit token <token>` interface is no longer accepted.

## Workflow

There is no scheduled task ([the decision](../docs/adr/0004-devkit-confirm-no-schedule.md)). Instead, `--due` reminds you when you open a terminal, and you run the cleanup yourself.

```mermaid
flowchart LR
  A[Open terminal] --> B{devclean --due}
  B -- not due --> Z[Nothing printed]
  B -- due --> C[devclean]
  C --> D[Review plan and agent-files report]
  D --> E[Pick sections]
  E --> F[Typed y]
  F --> G[Lock, run items in a pool, re-check each before deleting]
  G --> H[ok/FAIL per item, failures listed, log written, last-cleanup date saved]
```

## Safety model

What the scripts refuse, check and keep is in [docs/safety-model.md](docs/safety-model.md). The decisions behind the design are in the repo's [decision folder](../docs/adr/), one file per decision, named `devkit-…`.

## One-time check on Windows

On Windows the tests create junctions; on macOS and Linux, which have no junctions, they use folder symlinks. The check below also deletes a junction made by Windows' own `mklink /J`. Run it once in PowerShell before relying on the scripts on Windows:

```powershell
$t = "$env:USERPROFILE\devkit-smoke"
New-Item -ItemType Directory "$t\outside", "$t\work\app\node_modules\pkg" -Force | Out-Null
Set-Content "$t\outside\precious.txt" "keep me"
Set-Content "$t\work\app\node_modules\pkg\a.js" "x"
Set-Content "$t\work\app\package.json" "{}"
cmd /c mklink /J "$t\work\app\node_modules\linked" "$t\outside"
Set-Location "$t\work\app"; git init -q; Set-Content .gitignore "node_modules/"
Set-Location "$t\work"
devkit nmclean --yes
Test-Path "$t\outside\precious.txt"   # must be True
Test-Path "$t\work\app\node_modules"  # must be False
```

If the first `Test-Path` prints `False`, stop using the scripts and report the output.

## Checks

The scripts have no dependencies. The repo's own tools check them, from the repo's top folder:

```bash
pnpm install                            # once, installs the check tools
pnpm check                              # lint, then type check, then every test of the repo
pnpm format                             # fix formatting and other auto-fixable lint findings
pnpm vitest run devkit                  # devkit's tests only
```

The house rules, each with its reason, are in the repo's `eslint.config.mjs`.

Every push runs `pnpm check`, then every test on Linux in Docker, as the repo's [CONTRIBUTING.md](../CONTRIBUTING.md#checks) says. To run both without pushing, on the current commit, from the repo's top folder:

```bash
node tools/push-checks.mjs
```

To run only devkit's tests on Linux, on the working folder as it is, use Docker from the repo's top folder. The command copies the repo into the container without its `node_modules` folders. It installs the repo's dependencies there, with the pnpm version the repo's `package.json` names, and runs the tests as the `node` user. Your own folder stays read-only. Keep `--init`, for the reason CONTRIBUTING.md gives.

```bash
docker build --quiet --pull --provenance=false --tag my-skills-linux-tests --file tools/linux-tests.Dockerfile tools
docker run --rm --init -u node -v "$PWD":/repo:ro my-skills-linux-tests sh -c 'mkdir /tmp/work && tar -C /repo --exclude=node_modules -cf - . | tar -C /tmp/work -xf - && cd /tmp/work && pnpm=$(node -p "require(\"./package.json\").packageManager") && npx --yes "$pnpm" install --frozen-lockfile && npx --yes "$pnpm" vitest run devkit'
```

## Known limits

- **The tests run on Windows only in CI,** never on the Cloud PC. On macOS and Linux the Windows entry of the platform rules is tested too. These Windows behaviours still need a check on the Cloud PC:
  - junction handling (run the check above);
  - the `taskkill` tree kill;
  - whether a file in use always blocks the rename;
  - the arrow-key pick list in PowerShell (it works in Git Bash in the VS Code terminal);
  - the status line in PowerShell and the VS Code terminal.
- **On Windows, `worktree-audit` can't tell a worktree in use.** There `lsof` and `/proc` both list no program. The audit then prints a warning, and a worktree in use may look free.
- The scripts refuse to run inside a OneDrive folder, so keep your repos outside OneDrive. They find OneDrive through the `OneDrive…` environment variables that the OneDrive client sets; a OneDrive folder without them is not recognised.
- Yarn 2+ caches are per project and may be committed to git, so they are never cleaned.

## Sources

- [git pull](https://git-scm.com/docs/git-pull)
- [npm cache](https://docs.npmjs.com/cli/v11/commands/npm-cache), [Yarn cache clean (2+)](https://yarnpkg.com/cli/cache/clean)
- [pnpm install](https://pnpm.io/cli/install), [pnpm store](https://pnpm.io/cli/store), [bun install](https://bun.com/docs/pm/cli/install), [bun pm cache](https://bun.com/docs/pm/cli/pm)
