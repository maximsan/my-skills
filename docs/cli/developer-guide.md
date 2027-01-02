# Developer guide

For people changing `claude-rules`. To *use* it, see the [user guide](../../task-flow/docs/user-guide.md). Words you don't know are in the
[glossary](../GLOSSARY.md).

The tool is plain JavaScript for Node 26 or newer. Using it needs no packages. Changing it needs the linter and the
type checker, installed once with `pnpm install`. The tool has three parts:

- **the core**, in `cli/`: the runner, the menu, the command line and every side effect;
- **machine setup**, in `cli/machine-setup/`: the `setup` and `doctor` commands;
- **the [task flow](../GLOSSARY.md#the-task-flow)**, in `task-flow/cli/`: `add-app`, `new-task`, the bug-fix reminder,
  and the steps the task flow adds to `setup` and `doctor`.

Run these from the repo's top folder:

```
pnpm install                   once: the development tools; on a Node older than 26, pnpm warns
pnpm check                     lint, then type check, then every test
pnpm format                    fix what the linter can fix by itself
pnpm test                      every test, each in a throwaway folder
node cli/main.mjs              run the tool from this copy without installing it
```

Contents:
- [How the code is organised](#how-the-code-is-organised)
- [The six stages](#the-six-stages)
- [Commands and steps](#commands-and-steps)
- [Recipes: adding things](#recipes-adding-things)
- [Why the safety guards exist](#why-the-safety-guards-exist)
- [Tests and checks](#tests-and-checks)

---

## How the code is organised

### Three layers

```
main.mjs        starts the tool: checks the Node version, then loads run.mjs
run.mjs         reads the command line, opens the menu or runs one command, and sets the exit code
   │
commands/       WHAT to do: each command is a plain object listing its steps. No printing, no terminal code
   │
lib/            HOW to do it: the only code that prints, asks, writes files, runs git, or touches the process
```

Each part has its own commands. Machine setup keeps them in `cli/machine-setup/`, and the task flow in
`task-flow/cli/commands/`, with its own `lib/`, `hooks/` and `test/` beside them.

### Parts

A **part** is a group of commands with an optional status line for the menu. Its shape is `Part` in
`lib/contract.mjs`. Each part exports one from its `part.mjs`, and `commands/index.mjs` joins them, in menu order:
machine setup, then the task flow.

Three rules keep the parts apart:

1. The core uses no part's code, except `commands/index.mjs`, which lists the parts.
2. Machine setup may use the task flow's code. It runs the task flow's steps only while the task flow is on.
3. The task flow imports one file from machine setup: `claude-settings.mjs`, which parses the text of
   your Claude Code settings file and builds its new text.

`test/layers.test.mjs` checks rules 1 and 3.

The task flow's paths, such as the projects folder and its own rules file, are named only in `task-flow/`. The core's
`Layout` holds only this repo's own paths; the task flow works out the rest with `taskFlowLayout()` in
`task-flow/cli/lib/layout.mjs`. `test/task-flow-paths.test.mjs` checks that no file outside `task-flow/` names one,
apart from the few it lists with their reasons.

`task-flow/cli/hooks/` holds a second kind of entry point: scripts Claude Code runs itself, not the tool. Each one is
a few lines that read the hook's input, call the task flow's `lib/`, and write the answer. They sit in the task flow's
top layer, beside its `commands/`. The hooks every agent shares are outside the tool, in
[`agents/hooks/`](../../agents/hooks/README.md).

The arrows only go down. No `lib/` uses anything in a `commands/` folder or in machine setup's commands, and no
command uses `main.mjs` or `run.mjs`. So you can read a command without reading how printing or git work, and you can test `lib/` without any
command.

### One home for each side effect

A side effect is anything that touches the outside world: printing, reading the keyboard, writing a file, starting
another program, or ending the process. Each kind lives in exactly one file. So there's one place to look for anything
that touches someone's computer, and one place a test swaps for a fake. `test/layers.test.mjs` fails if a rule is
broken.

| Only this file… | …may do this |
|---|---|
| `lib/ui.mjs` | print to the terminal (the one exception: `main.mjs` prints its "Node is too old" line itself, before anything else can load) |
| `lib/ask.mjs` | read answers from the keyboard, as typed lines or as key presses in a pick list |
| `lib/exec.mjs` | start another program, such as git |
| `lib/files.mjs` | write, rename or delete a file or folder |
| `main.mjs`, `run.mjs` | end the process, and react to Ctrl+C |
| `task-flow/cli/hooks/*.mjs` | read the hook's input from stdin, and write its answer for Claude Code rather than a person: to stdout, or to stderr with exit code 2 to refuse a tool call |

### The files

| File | What it holds |
|---|---|
| `main.mjs` | Checks the Node version before anything else loads, then loads `run.mjs` |
| `run.mjs` | The menu loop, the follow-up offer (setup → add-app), and the safety net for errors and Ctrl+C |
| `commands/index.mjs` | The parts, and the one ordered list of commands built from them. The menu, the command-line reader and `--help` all read it |
| `machine-setup/setup.mjs` | Once per computer: checks the tools, asks whether to turn on the task flow, then lists the steps for a Mac or for another system |
| `machine-setup/setup-stops.mjs` | What stops setup before any question: on a Mac, an old git or a `gh` that isn't ready; on any computer, a copy of this repo that is a git worktree |
| `machine-setup/owner-skill-steps.mjs` | setup's steps that link this repo's skills into the home folder |
| `machine-setup/package-skill-steps.mjs` | setup's steps that install the missing package skills |
| `machine-setup/package-skills.mjs` | The list of package skills, each with its source repo and its agents |
| `machine-setup/codex-step.mjs`, `machine-setup/codex-settings.mjs` | setup's step for Codex's settings, and the pure functions that read them and add its one entry |
| `machine-setup/doctor.mjs` | Checks Node, git and the `claude-rules` command, then the task flow's checks while it's on. Changes nothing |
| `machine-setup/claude-settings.mjs` | Parses your Claude settings file's text and builds its new text. Holds the two settings `setup` changes on a Mac |
| `task-flow/cli/lib/reminder-settings.mjs` | The bug-fix reminder's hook entry in your Claude settings, for `setup` and `doctor` |
| `machine-setup/part.mjs`, `task-flow/cli/part.mjs` | Each part's commands, and the task flow's status line for the menu |
| `task-flow/cli/commands/setup-steps.mjs` | The task flow's setup: the skill links in the projects folder, the bug-fix reminder in your Claude settings, and taking out the rule lines an older setup wrote |
| `task-flow/cli/commands/doctor-steps.mjs` | The task flow's checks for doctor. They reuse setup's descriptions and add-app's step checks. Its check for one app is in `doctor-app-check.mjs` |
| `task-flow/cli/hooks/bug-fix-reminder.mjs` | The hook Claude Code runs on each message. Its logic is in `task-flow/cli/lib/bug-fix-reminder.mjs`; the settings entry `setup` writes is built by `task-flow/cli/lib/reminder-settings.mjs` |
| `task-flow/cli/commands/add-app.mjs` | Once per app. Its questions are in `add-app-questions.mjs`, its steps in `add-app-steps.mjs` |
| `task-flow/cli/commands/new-task.mjs` | Once per ticket: the ticket's folder and its `task.md` |
| `lib/contract.mjs` | **Read this first.** The shapes of `Command`, `Step`, `CheckResult`, `Context` and `Part`. Types only, no code |
| `lib/runner.mjs` | The runner that takes every command through the six stages |
| `lib/recap.mjs` | How the runner words its results: the plan labels, the recap and report rows, and the closing lines |
| `lib/layout.mjs` | Where this repo's own files live, worked out from its location |
| `lib/agent-paths.mjs` | Where each agent reads its instructions, skills and settings in the home folder |
| `lib/instructions.mjs` | The one instruction file: joining it from the rules, and pointing each agent at it. `setup` and `doctor` share its checks |
| `lib/settings-file.mjs` | The one way a step changes a settings file of yours: a backup beside it, then the new text |
| `lib/tools.mjs` | Whether Node and git are there, and which copy the `claude-rules` command runs |
| `task-flow/cli/lib/layout.mjs` | Where the task flow's files live, worked out from the core's layout; how paths are shown |
| `task-flow/cli/lib/projects-folder.mjs` | The once-per-computer state of the projects folder, read and described the same way for `setup` and `doctor`; whether the task flow is on, and the menu's status line |
| `task-flow/cli/lib/app-paths.mjs` | The one list of what `add-app` creates in an app. Its ignore lines, its summary and doctor's checks come from it |
| `lib/git.mjs` | The questions the tool asks git: is this a repo, where's its private ignore file, is this path ignored. Never changes anything |
| `lib/platform.mjs` | Which operating system this is, asked by name: `isWindows()`, `isMac()`. Also the form two paths are compared in, since Windows ignores case. Lint refuses `=== "win32"` elsewhere. Pure functions |
| `lib/constants.mjs` | The command name and the minimum Node version. It uses nothing else, so `main.mjs` can load it on any Node |
| `task-flow/cli/lib/apps.mjs` | Finds the app folders, and reads one app's facts |
| `task-flow/cli/lib/stacks.mjs` | Which stack rule files exist, and which ones an app uses |
| `task-flow/cli/lib/app-notes.mjs` | Builds and updates `CLAUDE.local.md`. Pure functions |
| `task-flow/cli/lib/exclude-lines.mjs` | The lines for a repo's private ignore file. Pure functions |
| `task-flow/cli/lib/skill-links.mjs` | This repo's skills, from both skill folders, and what a `.claude/skills` folder holds: our links, ones still to make, and the folder's own |
| `task-flow/cli/lib/claude-approvals.mjs` | Your answer to Claude's import approval question, read from `.claude.json` |
| `lib/arguments.mjs`, `lib/menu.mjs` | The command line, `--help`, and the menu's items. Pure functions |
| `lib/picker.mjs` | The pick list: what each key does, and the lines it shows. Pure functions |
| `lib/text.mjs` | Wrapping text, plurals, comparing lines. Pure functions |
| `lib/errors.mjs` | The exit codes; `StepFailure` for a problem we understand; and the three errors that end a run |

A **pure function** takes plain data and returns an answer: it reads nothing and changes nothing. Everything that
*decides* is one, such as which stacks an app has, what the notes say, or whether a line is missing. Only thin wrappers
in `lib/` act on those decisions. That's why most tests need no folders at all.

---

## The six stages

Every command goes through the same stages. They're run by `lib/runner.mjs`, and nothing is written before stage 5.

1. **What it does:** the command's `title` and its `mayChange` list, or "Changes nothing." when that's empty. The
   `summary` is shown in the menu and `--help` instead.
2. **Looking around:** `lookAround()` returns findings, and changes nothing. It may ask one question: which app to
   work on.
3. **Questions:** `askQuestions()`. They're all asked up front, and no question ever comes up while the work runs.
4. **The plan:** every step's `check()`, run while **writes are locked**. Locked means any attempt to write a file
   throws an error, so a `check()` can't change anything, even by mistake.
5. **Go ahead?**, then every step whose check said `todo` runs its `apply()`, with a progress line each. When the step
   ends, its result row replaces the progress line, so each step is reported once.
6. **Recap:** the steps that still need attention (`can't do`, `not run`), one count line, the command's
   `afterwards()` lines, then one `Next:` line. After a failure, only "Fix the ✖ lines above", since the extra lines
   and `Next:` describe a finished run. A command's `followUp` is offered after that, e.g. add-app → the next app.

A command never prints a plan, asks "Go ahead?", or handles Ctrl+C itself. The runner does it, the same way for every
command. `--dry-run` stops after stage 4. `doctor` sets `isReadOnly`, so its stage 4 is the report, and nothing is
applied.

---

## Commands and steps

A **command** is a plain object: its name, what it says about itself, and a function that returns its steps. The full
shape is `Command` in `lib/contract.mjs`.

A **step** is one piece of work with two parts:

```js
{
  title: "Keep your notes out of git",                  // shown in the plan, the progress line and the recap
  check: async () => ({ status: "todo", reason: "…" }),  // only looks; writes are locked while it runs
  apply: async () => { /* makes the change */ return "optional detail for the recap"; },
}
```

What `check()` can answer:

| Status | Means | Shown in the plan | Shown by doctor |
|---|---|---|---|
| `todo` | needs doing, and `apply()` will do it. Give the `reason`, and the `action` the plan shows | the action | ✖ not set up |
| `done` | already in place | already done | ✔ |
| `blocked` | can't be done safely. Give a `reason` and a `fix` | can't do (the recap too) | ✖ problem |
| `skipped` | doesn't apply here | skipped | – skipped |
| `warn` | works, but worth a look (doctor only) | — | ! worth a look |

A check with several findings returns them as `points`, which are listed one per line under its row, instead of
joining them into one `reason`.

**Expected problems are results, not crashes:**
- In `check()`, return `blocked` with a `fix`.
- In `apply()`, throw `StepFailure(reason, fix)`. The steps after it are then "not run", because they may need it. A step
  no later one needs, such as a skill install, sets `canFailAlone`, and the run carries on.
- A `StepFailure` from `lookAround()` or `askQuestions()`, such as git refusing to read a repo, ends the run before
  anything changes.
- Anything else that's thrown is treated as a bug. It's shown as "Something unexpected went wrong", with the details
  under `--debug`.

**Running again must be safe.** `check()` sees what's already done and answers `done`. That's what makes a second run
change nothing, and a stopped run carry on where it left off.

---

## Recipes: adding things

### Add a stack

1. Add the rule file, e.g. `rules/java.md`, starting with a `# Java conventions` heading.
2. That's enough for `add-app` to offer it, unticked. "Without the CLI" in TROUBLESHOOTING.md says "every file directly in
   `rules/` except `common.md`", so it needs no change. A file in a sub-folder of `rules/`, such as
   `workflows/` or `guides/`, is never offered.
3. To detect it, add one entry to `STACK_DETECTORS` in [stacks.mjs](../../task-flow/cli/lib/stacks.mjs). The entry
   returns why the stack applies (`"pom.xml found"`), or `null`. Copy the `typescript` entry.
4. If detection needs a file's contents, not just its name, read it once in `readAppFacts` in
   [apps.mjs](../../task-flow/cli/lib/apps.mjs), the way `webpackConfigs` is. The detectors stay pure.
5. Add the stack to the `STACKS` list in `task-flow/cli/test/pure.test.mjs`, and a case to its "stack detection"
   tests.

### Add a step to a command

1. Write a function that returns a `Step`. Copy `createFolders` in
   [add-app-steps.mjs](../../task-flow/cli/commands/add-app-steps.mjs).
2. Put it in the command's `steps()` list, where it should run.
3. Update the command's `mayChange` and `summary` if the step changes something new. For add-app, add the path to
   [app-paths.mjs](../../task-flow/cli/lib/app-paths.mjs): both are built from it, and so are the ignore lines.
4. Give doctor the matching check:
   - For an app step, add it to `appSafetySteps`, which doctor runs for every app. Then read its result in
     `collectAppResults`, in [doctor-app-check.mjs](../../task-flow/cli/commands/doctor-app-check.mjs).
   - For a task flow step on the computer, describe its state in
     [projects-folder.mjs](../../task-flow/cli/lib/projects-folder.mjs), the way `describeProjectsSkillLinks` does, and
     call that from `setup-steps.mjs` and `doctor-steps.mjs`.
5. Add a test in the command's test file, with an expected plan and recap. Copy the first test in
   `task-flow/cli/test/add-app.test.mjs`.

### Add a command

1. Create `<name>.mjs` in its part's commands folder, exporting a `Command`.
   - Copy [doctor.mjs](../../cli/machine-setup/doctor.mjs) for one that only checks.
   - Copy [new-task.mjs](../../task-flow/cli/commands/new-task.mjs) for one that changes things.
   - Keep it in one file. Once it passes about 250 lines, split it into `<name>-questions.mjs` and `<name>-steps.mjs`,
     as add-app does.
2. Add it to its part's `commands` in `part.mjs`. [commands/index.mjs](../../cli/commands/index.mjs) joins them into
   `COMMANDS`, so it then appears in the menu, `--help` and the command-line reader, described by its own `title` and
   `summary`. Its place in the menu comes from its part's place in `PARTS`, then its place in the part.
3. If it takes `--yes` or `--dry-run`, list them in its `flags`. That's the only place it's said: `--help` and the
   argument checks read it from there. If it takes an extra word, like add-app's app name, describe it in `usage`.
4. Add `<name>.test.mjs` to its part's tests. Copy `task-flow/cli/test/new-task.test.mjs`.
5. Add a section for it to the [user guide](../../task-flow/docs/user-guide.md), and add it to the menu sample there.

---

## Why the safety guards exist

A short-lived tool like this one "leaks" by **not ending**. Something forgotten keeps it alive, such as a timer, an
open question, a running program or a listener, and it looks frozen for no reason. Each guard below closes one way
that can happen, or one way a file could be damaged. Please don't remove one as pointless.

| Guard | Where | What it prevents |
|---|---|---|
| Every question listens to the run's "stop now" signal | `lib/ask.mjs` | Ctrl+C leaving a question waiting forever |
| Esc stops a typed question, as it stops a list | `lib/ask.mjs` | Esc doing nothing at "Go ahead?" right after it stopped the list above it |
| The keyboard reader's own Ctrl+C is passed on | `lib/ask.mjs` | In a real terminal, Node's keyboard reader (readline) catches Ctrl+C itself, so the tool would never hear it |
| Closing the input counts as stopping | `lib/ask.mjs` | Ctrl+D, or the end of piped input, leaving a question with no way to be answered |
| The keyboard reader is only created for the first question | `lib/ask.mjs` | `doctor` and `--yes` runs holding the keyboard open, which keeps the process alive |
| No terminal, but a question to ask → exit 2 at once | `lib/ask.mjs` | Waiting forever in an automated run, where no person can answer |
| A pick list passes Ctrl+C on as a stop | `lib/ask.mjs` | In raw mode, explained under this table, Ctrl+C arrives as a key. The tool's own Ctrl+C handler would never hear it |
| Raw mode is switched off however a list ends, `close()` included | `lib/ask.mjs` | A terminal left sending single keys after the tool exits: typing shows nothing, and Enter does nothing |
| A list's lines are cut to the terminal's width | `lib/picker.mjs` | A wrapped line taking two rows, so each redraw leaves part of the old list behind |
| Programs it starts get no keyboard, a time limit that ends the wait, and the stop signal | `lib/exec.mjs` | git waiting for a password nobody will type, or running forever |
| `GIT_TERMINAL_PROMPT=0` | `lib/git.mjs` | The same, from inside git: it fails at once instead of asking for a password |
| git runs in English (`LC_ALL=C`) | `lib/git.mjs` | git's "not a git repository" message being in another language, and so not recognised |
| Output from a program is capped at 1 MB | `lib/exec.mjs` | A runaway program filling the memory |
| Writes go through a temporary file and a rename | `lib/files.mjs` | A half-written file after Ctrl+C or a crash |
| The temporary file is deleted if a write fails | `lib/files.mjs` | A stray `.claude-rules-tmp` file showing up in `git status` |
| A settings file that is a link is written where it leads | `lib/files.mjs` | The link becoming a plain file, and the copy in a dotfiles folder going stale |
| A folder the skill installer would replace blocks that skill | `machine-setup/package-skill-steps.mjs` | `npx skills add` deleting your own skill, which it does without a backup |
| A rewritten file keeps its permissions | `lib/files.mjs` | A settings file only you could read becoming readable by everyone on the computer |
| A leftover temporary file is deleted before each write | `lib/files.mjs` | A private settings file taking the leftover's permissions, and becoming readable by everyone |
| A file link is made beside the old file, then renamed over it | `lib/files.mjs` | An agent left with no instructions if the run is killed in between |
| setup stops in a git worktree, except with `--dry-run` | `machine-setup/setup-stops.mjs` | Every agent losing its rules and skills when the worktree is deleted |
| Writes are locked during `check()` | `lib/files.mjs` | A check changing something before you said "Go ahead" |
| Backups inside an app go in `.git/claude-rules-backups/` | `task-flow/cli/commands/add-app-steps.mjs` | A copy of your notes showing up in `git status`, and being committed by `git add .` |
| The progress timer never keeps the process alive, and is always stopped | `lib/ui.mjs` | A progress line's timer keeping a finished process running |
| The progress line is cut to the terminal's width | `lib/ui.mjs` | A long step title wrapping, so each redraw adds a line instead of replacing one |
| A second Ctrl+C leaves at once | `run.mjs` | Being unable to leave if the first stop is slow to finish |
| A half-second timer after the recap ends the process | `run.mjs` | Anything we didn't foresee keeping the process alive. It never delays a normal exit |
| Last-resort handlers for unexpected errors | `run.mjs` | A bug printing a raw technical dump instead of a message |
| The Node version is checked before anything else loads | `main.mjs` | An old Node failing on newer code, with an error nobody can read |

The menu, the app list and the stack rules are pick lists, moved through with arrow keys. Arrow keys need the
terminal in "raw mode", which sends every key press straight to the program. That mode is where "Ctrl+C doesn't work"
and "my terminal is broken after it exited" bugs come from, so the three guards above handle both. Where the terminal
refuses raw mode, or the input is a pipe, the list prints numbers to type instead. The tests in `test/cli.test.mjs`
answer the lists that way.

---

## Tests and checks

`pnpm test`, run from the repo's top folder, runs every test with Vitest. `vitest.config.mjs` lists the folders that hold tests.

- **The sandbox.** Every test that touches the disk gets its own throwaway projects folder, a copy of this repo's
  rules, skills and task flow, a fake home folder, and an empty global git config (via `GIT_CONFIG_GLOBAL`). No test can read or change
  your real setup.
- **Fakes.** Commands take a `Context` (see `lib/contract.mjs`). Tests pass a scripted question-asker and a UI that
  records what would be printed (both in `test/helpers.mjs`), plus the real file and git code.
  - Each scripted answer names part of its question, e.g. `{ "Go ahead?": true }`.
  - The scripted asker fails the test if a question comes up that isn't expected, in that order.
  - It also fails the test if a scripted answer is never asked for, so a removed question can't leave a stale
    answer behind.
  - `task-flow/cli/test/answers.mjs` holds the answers that turn the task flow on, for tests that need setup run.
  - Tests of `--yes` use the real asker in `--yes` mode, so they see what `--yes` really picks.
- **Stand-ins for `gh` and `npx`.** Small programs at the front of the sandbox's `PATH`, which record how they were
  called. No test needs the network or a GitHub login.
- **The Mac's steps** (`test/setup.test.mjs`) run with the operating system set to macOS, so Linux tests them too. Every
  other in-process test runs as Linux on a Mac.
- **Whole-program tests** (`test/cli.test.mjs`) start a sandbox copy of `main.mjs`. They check exit codes, Ctrl+C, and
  that the program always ends. They set `CLAUDE_RULES_ASSUME_TERMINAL=1` so questions can be answered through a
  pipe. That setting is for tests only. Without a terminal, use `--yes`.
- **Links in the docs** (`test/docs-links.test.mjs`): every relative link in a tracked `.md` file reaches its file,
  and its `#heading` part reaches a heading there.
- **Structure tests** (`test/layers.test.mjs`) check the layer rules, the rules between the parts, that every file starts with `// @ts-check` and a
  header comment, and that every shared name has a doc comment.
- **The task flow's paths** (`test/task-flow-paths.test.mjs`): no file outside `task-flow/` names one, apart from the
  files it lists, and the glossary names them only in its task flow section.
- **Types.** `pnpm check` runs `tsc` over every file `tsconfig.json` includes: `cli/`, `task-flow/`, `agents/hooks/`,
  `devkit/`, `tools/`, the dotfiles' git hooks and their tests, and the scripts skills run, in `skills/<skill>/` and
  `skills/<skill>/scripts/`. `vitest.config.mjs` says where each part keeps its tests. `tsconfig.json` sets strict
  checking. So a type in a doc comment that doesn't match the code fails the check, not
  only a squiggle in the editor.

- **Lint.** `pnpm check` runs eslint first. The house rules are in `eslint.config.mjs`, each with its reason. They
  cover the layout too, so eslint is the only formatter: `pnpm format` fixes what it can.

Every push runs `pnpm check`, then every test on Linux in Docker, as
[CONTRIBUTING.md](../../CONTRIBUTING.md#checks) says. GitHub's check workflow runs only after a push to `main`. It runs
`pnpm check` on Linux, and the tests on Windows and macOS: see `.github/workflows/check.yml`. The macOS tests are in
`.github/workflows/check-mac.yml`, and are skipped when GitHub has no Mac free.

A change made for a reason you'd want back later gets a changeset, as
[CONTRIBUTING.md](../../CONTRIBUTING.md#changesets) says.

Before calling a change ready, review it with [review.md](review.md): the calls no check can make.
