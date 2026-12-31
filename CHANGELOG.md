# Changelog

Decisions and why. Git shows *what* changed; this records *why*, for the reasoning that isn't obvious from a diff.

## 2.0.2

### Patch Changes

- 2026-12-30: The common rules say when to ask before a choice and when to just proceed.

  - Old: the agent had to ask whenever a step could go more than one way. Read literally, that covered routine steps
    too.
  - New: the agent asks when a request is unclear, or when a choice changes the result or is hard to undo. Otherwise,
    it takes the usual option without asking.
- 2026-12-31: The common rules say that a docs-only change gets a light check, not the full checks.

  - Old: the rule's examples of static text were page text and one link. It didn't say whether docs count.
  - New: the rule names docs. It also names the checks that run on push as an example of a light check.

  The `review-and-fix` skill follows the rule too. Before, it ran the repo's check script for every change, docs
  included.
- 2026-12-30: The limit of three subagents at once also holds when a skill asks for more.

  The rule didn't say whether the rule or the skill wins when a skill asks for more. `implement-spec`, a skill from
  Matt Pocock's plugin, asks for "maximum concurrency" and names no limit.

## 2.0.1

### Patch Changes

- 2026-12-30: `main` no longer fails when GitHub has no Mac free for the tests.

  - Old: GitHub cancelled the macOS job after 15 minutes without a machine, and the cancelled job made `main` fail.
  - New: the macOS tests are a separate workflow, `check-mac.yml`, which the check workflow starts.
    - No Mac free: the check workflow deletes the macOS run and says the tests were skipped. `main` can still pass.
    - A Mac free: a failed macOS test fails `main`.

## 2.0.0

### Major Changes

- 2026-12-24: The tool is split into three parts: the core, machine setup and the task flow, which now lives in `task-flow/`.

  The task flow is the optional way of working with one folder per ticket. Before, its code, rules, skills, templates
  and guides sat among the parts every machine uses, so a Mac that never runs it still carried its paths. Now
  `claude-rules setup` asks on every run "Turn on the task flow?", with no default. If you answer no, `setup`
  makes no links and writes no files.

  - `setup` no longer takes `--yes`, because its question has no default.
  - `doctor` checks Node, git and the `claude-rules` command on every machine, and the task flow only while it's on.
  - The projects folder's `.claude/skills` now holds one link per skill, as each app does, because the skills come from
    two folders: `task-flow/skills/` and `skills/`. `setup` replaces its own old single link. A real folder there is
    kept, with the links added beside your own skills.
  - The guide to stricter TypeScript settings moved from `templates/` to `rules/guides/typescript-setup.md`. It
    covers every TypeScript app, so it stays outside the task flow.
  - The task flow's guides moved to `task-flow/docs/`: [Getting started](task-flow/docs/SETUP.md) and the
    [user guide](task-flow/docs/user-guide.md).

### Minor Changes

- 2026-12-24: The `disk-audit` skill runs devkit's commands instead of its own scripts, and keeps its steps, worktree statuses and traps.

  - Old: the skill ran `disk-audit.mjs`, `worktree-audit.mjs` and `check-machine.mjs` from its own folder.
  - New: it runs `devkit disk-audit`, `devkit worktree-audit` and `devkit check-machine`, as [Review disk-audit and decide whether devkit joins the repo](https://github.com/maximsan/my-skills/issues/10) decided. Where `devkit` isn't linked yet, the skill says how to run it from the repo.
  - The description says the worktree audit runs on any system, and the skill says how it finds a worktree in use.
  - The worktree statuses lose the Codex chat line, because `devkit worktree-audit` has no Codex chat column.
  - A new trap says how to prove a squash-merged pull request landed: compare its files with the default branch. Its commits are not in the default branch, so git calls them unmerged.
  - The trap comes from an agent memory note on cleaning up after a squash merge, which only Claude sessions in one project saw. [Merge the global instructions and the memory rulings into one file](https://github.com/maximsan/my-skills/issues/18) decided it belongs in this skill.
- 2026-12-24: `rules/common.md` and `rules/workflows/github-flow.md` now hold every agent's global rules.

  Before, each agent read its own instructions, and they disagreed. Codex allowed comments on pull requests, while
  Claude Code posted none. Some rulings sat in one agent's private memory notes, which only one project folder's
  sessions saw. Now the two files hold the rules from both agents' instructions, each stated once. They also hold the
  rulings from the memory notes. A rule every workflow needs is in `rules/common.md`. A rule about git, pull requests
  and the tracker is in `rules/workflows/github-flow.md`.
- 2026-12-24: The agent hooks live in `agents/hooks/`, and each reads the input of every agent that [Review the agent hooks](https://github.com/maximsan/my-skills/issues/15) names.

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
- 2026-12-27: The dotfiles moved here from the `my-dotfiles` repo, into `dotfiles/`, as [the decision record](docs/adr/0001-one-repo-sets-up-every-mac-and-project.md) decides.

  - The files came without the old repo's history: `.zshrc`, `.zshenv`, `.gitconfig`, the two global git hooks in
    `.git-hooks/`, the `Brewfile` and the git hooks' tests.
  - The git hooks' tests run in `pnpm test`.
    - Old: they ran with `node --test`, Node's built-in test runner.
  - This repo's lint and type check cover the git hook scripts and their tests.
    - Old: the scripts were linted by pointing ESLint at this repo's config by hand.
  - The `Brewfile` is the unedited output of `brew bundle dump`. One command refreshes it:
    `brew bundle dump --force --file dotfiles/Brewfile`.
    - Old: it listed programs the Mac no longer had, such as `nvm` and `postgresql@14`, and two taps Homebrew retired.
    - Old: it missed programs in use, such as `gh` and `postgresql@18`.
  - `.zshrc` was cleaned up:
    - Old: it added 8 folders to `PATH` that don't exist. New: it adds only folders that exist.
    - Old: it ran `yarn global bin` at every shell start. New: that line is gone.
    - Old: it had an alias for the Intel copy of Homebrew. That copy can't run on an M1 Mac without Rosetta 2, Apple's
      tool that runs Intel programs. New: the alias is gone.
    - Old: it had an alias that opened `.tsx` files in WebStorm, which isn't installed. New: the alias is gone.
    - Old: it had two pnpm blocks. New: one block adds both pnpm folders.
    - Old: it wrote the home folder's full path. New: it writes `$HOME`.

### Patch Changes

- 2026-12-25: Updated `eslint-plugin-jsdoc`, the lint plugin that checks doc comments, from 65.9.3 to 65.10.0.

  - Old: the update of every package in PR #67 left it at 65.9.3. 65.10.0 was then under a day old.
  - New: it is at 65.10.0.

  pnpm installs a new version only once it is a day old. Its `minimumReleaseAge` setting is 1440 minutes by default.

  65.10.0 brings three fixes and one new option. The repo's lint reports the same findings as with 65.9.3:

  - Two fixes and the new option are in lint rules that the repo's rule set leaves off: `check-line-alignment`,
    `sort-tags` and `require-throws`.
  - The fix to the `require-returns` and `require-yields` rules applies only to the `flat/recommended-tsdoc` rule set.
    The repo uses `flat/recommended-typescript-flavor-error`.

  65.10.1 was under a day old when this update was made, so it is left for a later update.
- 2026-12-24: Four bugs in the `disk-audit` and `github-tracker` scripts are fixed.

  - `worktree-audit.mjs` lists each worktree once.
    - Old: the script took every folder holding `.git` as a repo's own folder. A worktree holds `.git` too, as a file, so
      the repo's worktrees were listed twice.
    - New: the script asks git which repo each folder belongs to, with `git rev-parse --git-common-dir`, and keeps the
      first folder of each repo.
    - Codex's worktrees folder is searched the same way.
    - Rejected: taking only folders that hold a `.git` folder. Codex's worktrees and repos made with
      `git init --separate-git-dir` hold a `.git` file, so the audit would skip them.
  - `disk-audit.mjs` works only on macOS, and the skill now says so.
    - Old: on another system it stopped with a stack trace at its first macOS command, `df` on `/System/Volumes/Data`.
    - New: it prints one line saying it needs macOS, and exits 1.
  - `worktree-audit.mjs` runs on every system, and the skill's description says so. The script prints a table of
    worktrees. Its "in use" status marks a worktree a running program works in, and its Codex chat column shows the date
    of an open Codex chat.
    - Old: the script found the folder each running program works in with `lsof`, a tool that lists open files. Without
      `lsof`, every worktree looked free. Without `sqlite3`, the tool that reads Codex's chat database, the Codex chat
      column was empty. Neither printed a warning.
    - New: without `lsof`, the script reads Linux's `/proc` folder, which holds one `cwd` link per running program, as
      the `proc_pid_cwd(5)` manual page describes. It skips a link it may not read.
    - New: when `lsof` and `/proc` both name no folder, as on Windows, it prints one warning line: a worktree in use may
      look free.
    - New: when `sqlite3` can't read Codex's chat database, it prints one warning line: the Codex chat column is empty.
  - `tracker.mjs find` refuses an empty or blank word.
    - Old: such a word matched every issue.
    - New: it stops with the usage line.
  - The home folder becomes `~` only at the start of a path.
    - Old: `folder.replace(HOME, "~")` replaced the first match, even in the middle of a path.
    - New: a path changes only when it is the home folder or starts with it and a `/`.
- 2026-12-25: `add-app` and `doctor` messages no longer assume an app has a team. A folder or `CLAUDE.local.md` committed in an
  app's repo is now called the app's. Two fix lines changed:

  - A committed `CLAUDE.local.md`: stop tracking it and keep the file with `git rm --cached CLAUDE.local.md`, commit
    that, then run `add-app` again. `add-app` and `doctor` give the same line.
  - An ignore line that un-ignores your notes: remove that line, because the tool never changes an ignore line it
    didn't add.
- 2026-12-25: Every push runs the push checks first, and GitHub runs its check workflow only on `main`.

  - Old: GitHub ran the checks on Linux, macOS and Windows for every push to a pull request, and for every push to `main`. A Mac job often waited for a free machine or was cancelled, and then tested nothing.
  - New: a `pre-push` git hook, `tools/push-checks.mjs`, runs `pnpm check` on your computer, then every test of each pushed commit on Linux in a Docker container. A failure stops the push.
  - New: when Docker isn't running, the push stops with one line saying to start Docker Desktop. Every push runs the Linux tests.
  - New: GitHub's check workflow runs on Linux, macOS and Windows only after a push to `main`. Windows can't run in a container on a Mac, so a branch is tested on Windows only once it lands on `main`. The macOS result doesn't decide whether `main` passes, because GitHub often has no free Mac machine.
  - New: `pnpm install` registers the git hook in the repo's git config, as a named git hook. The git hooks of your global git config keep running beside it.

## 1.1.0

### Minor Changes

- 2026-12-24: The repo uses pnpm, Vitest and Changesets, as [the decision record](docs/adr/0001-one-repo-sets-up-every-mac-and-project.md) decides.

  - Old: npm installed the development tools. Node's built-in test runner ran the tests, started by
    `cli/test/run-tests.mjs`. Each changelog entry was a dated file in `changelog/`. `scripts/changelog.mjs` checked
    those files and joined them into a `CHANGELOG.md` that git ignored.
  - New: pnpm installs the tools. `pnpm-workspace.yaml` lists one package, the repo itself. Vitest runs the tests.
    `CHANGELOG.md` is in git. Changesets adds each version's entries to it, each starting with the date of its commit.
    The 60 old entries sit under 1.0.0.

  Every development package is at its latest version, pinned to one exact version, with no `^` or `~`.

  - Old: CI ran the tests on Linux and Windows.
  - New: it runs them on macOS too.

## 1.0.0

Every change before the repo used Changesets, newest first.

### 2026-12-23 — The repo needs Node 26

- Old: the `claude-rules` command and the skill scripts ran on Node 18 or newer.
- New: they need Node 26 or newer. On older Node, `claude-rules` stops with a message saying so.

The decision record, [0001](docs/adr/0001-one-repo-sets-up-every-mac-and-project.md), picks Node 26 for the repo's
tools, the newest long-term-support release. The move comes now because each skill script ends with
`if (import.meta.main)`, which needs Node 22.18 or newer.

`import.meta.main` is true in the file `node` started, also through a link. It is false in a file a test imports.

**Cost:** every machine that pulls this repo needs Node 26 first.

### 2026-12-10 — One debug skill everywhere

Two skills answered "debug this": the repo's `debug` and the [package skill](docs/GLOSSARY.md)
`diagnosing-bugs`. A package skill is never edited, so `debug` is rewritten to combine both:

- Old: `debug` was written for the task flow only. On the Macs, `diagnosing-bugs` answered "debug this".
- New: one `debug` serves the task flow and the Macs.

When each skill loads:

- Until [`setup`](docs/GLOSSARY.md) runs: either skill can load on "debug this".
- After `setup`: `diagnosing-bugs` loads only when typed as `/diagnosing-bugs`.

From `diagnosing-bugs`:

- hide secrets;
- build a check that fails on this exact bug before guessing a cause;
- raise how often a flaky bug happens;
- shrink the reproduction;
- rank 3 to 5 possible causes and show them;
- prefer a debugger to logs;
- measure a slowdown before bisecting.

From the old `debug`:

- the ledger, re-read before every reply;
- a prediction written before each check;
- one log file per run, checked to come from this run;
- a change of approach after three checks that rule nothing out;
- a ledger line naming the log lines skipped as unrelated;
- in the task flow, the pivot checkpoint, written into `progress.md`, where `task-review` looks for it.

Where the ledger lives:

- Old: the task folder.
- New, in the task flow: the task folder, as before. Raw logs go into its `scratch/logs/`. `task-learn` reads the ledger.
- New, anywhere else: `<git dir>/debug/<short-name>/`, where the short name is the bug's ticket or one the user gives.
  Git never commits this folder, and each worktree has its own.

### 2026-12-10 — A github-tracker skill replaces repo-checks

`repo-checks` held four scripts that each repo had to copy into its own tool folder. No repo ever copied them.

- Old: `repo-checks`, a skill only in `~/.agents/skills`. Each repo was meant to copy its scripts: a free-disk and load
  check, a generated-files check, and two tracker lookups.
- New:
  - The two tracker lookups are one `tracker` script, in a new `github-tracker` skill:
    - `find <word>` lists every issue that mentions the word, so an agent spots a duplicate before creating one.
    - `pickup <number>` prints an issue's state, assignee and labels, and the open PRs that name it, so an agent sees
      whether someone already has it.

    The script runs from the skill's folder in `~/.agents/skills/`, so no repo keeps a copy.
  - The free-disk and load check moves into `disk-audit`, until [devkit](docs/GLOSSARY.md) takes it over as a command.
  - An error in `tracker.mjs` or in the free-disk check prints Node's stack trace with its message. `repo-checks` printed
    the message alone.
  - The generated-files check is dropped. Only BrewPath, the owner's coffee app, commits generated files, and it
    keeps its own check.

**Cost:** after merging, delete `repo-checks` from `~/.agents/skills` and `~/.claude/skills`, and link
`github-tracker` into both.

### 2026-12-08 — Counts and version numbers are allowed when a reader needs them

The owner changed a rule in `rules/common.md`. The old rule banned counts and version numbers even when a reader
needed them.

- Old:
  - Prose had no counts or version numbers.
  - One exception: a version held fixed on purpose, written with its reason.
- New:
  - Write a count or version number only when the reader needs it.
  - First check the number against its source, such as the code or a config file.
  - Before changing a written number, tell the owner why.

**Cost:** a number written in a document can go out of date.

### 2026-11-11 — The owner's own skills move into this repo

- Old: the owner's skills lived only in `~/.agents/skills`, with no history or backup.
- New: `disk-audit`, `pr-description`, `review-and-fix` and `using-zod` live in `skills/`.

What changed in them:

- Their scripts now pass this repo's lint. Apart from the symlink fix below, the scripts behave as before.
- `npm run typecheck` now covers the scripts at a skill's top level too, not only those in its `scripts/` folder.
- The scripts now run correctly through a symlink. Before, a script started through a link printed nothing.
- `npm test` runs their tests too, from each skill's folder and its `scripts/` folder.
- Lint holds a skill's scripts to the same rules as `cli/run.mjs`: no values written inline, and data reached by name,
  not by position. Their tests are exempt from both rules, so a test can keep its fixture values inline.

**Cost:** after merging:

- Replace the folders of `disk-audit` and `using-zod` in `~/.agents/skills` with symlinks to their folders in
  `skills/`.
- [`setup`](docs/GLOSSARY.md) links `pr-description` and `review-and-fix`. Both skills name rule sections by their
  headings in `rules/common.md`. The global instructions get those headings only when `setup` builds them.

### 2026-11-11 — The owner's skills live in this repo

Old: no rule said which skills were the owner's. Each agent had to work it out, and could create a skill anywhere.

New:

- Every skill in `skills/` is the owner's. Each owner's skill in `~/.agents/skills` is a link into `skills/`.
- `rules/workflows/github-flow.md` says to create a new shared skill here and link it, and to leave packaged skills
  unchanged.
- `cli/hooks/skill-home-gate.mjs` refuses a Claude Code file write into a skill folder under `~/.agents/skills` or
  `~/.claude/skills` that lands outside this repo. An entry in `~/.claude/settings.json` turns it on.
  Nothing writes that entry yet.

**Cost:** an agent can edit an owner's skill only after it moves here. Writes through a shell command, and other
agents' file writes, aren't checked.

### 2026-11-08 — Rules cut to what changes behaviour

The owner went through `rules/common.md`, both workflow files and `design-preferences` line by line. Most of the text
came from agent drafts and repeated itself or explained its own reasons.

- Each rule is now one short line where it can be. Sentences that only gave a reason or repeated another rule are
  gone, and so are a few rules the owner judged unneeded.
- Three groups of rules moved from the Mac's workflow, `github-flow.md`, into `rules/common.md`: keeping one home for
  each fact, the code style rules, and the limit of three subagents.
  - Old: only the Mac's workflow had them.
  - New: the Windows workflow, `task-flow.md`, follows them too.
- `design-preferences` no longer forbids an uppercase label above a heading.

**Cost:** the rules keep their main ideas but lose most examples. An agent that misreads a rule has less text to
correct it.

### 2026-11-07 — Both machines ask before choosing

Old:
- The Mac asked before any step that could go more than one way.
- Windows took a safe default and marked it `⚠️ Assumed:`, so a wrong guess showed up only in the result.

New: both ask first. The rule moved into `rules/common.md`. This reverses the 2026-11-06 entry's rejection of one
asking rule.

- The task skills sort open questions into three kinds: answered by the code or ticket, a question for the user, and a
  probe. A probe is a small check that answers a question by running something.
- Each answer is an `Answer:` line: under its question in `findings.md`, or in `progress.md` for a question asked
  while building. `rework` and `task-learn` read those instead of the old marker.

**Ruled with it:** Windows keeps working directly in each app's folder. A separate git worktree per change stays a
rule for the Mac only.

**Cost:** Windows stops more often to ask. Old task folders keep their `⚠️ Assumed:` lines, and the skills no longer
read them.

### 2026-11-06 — Common rules split from each machine's workflow

The Mac and Windows follow different workflows, and Codex, OpenCode and Cursor are joining them. `rules/common.md` mixed
what every agent should do with what one workflow needs, so it couldn't be shared.

- `rules/common.md` keeps what holds everywhere, and adds writing and evidence rules from the owner's Mac rules.
- `rules/workflows/task-flow.md` takes the task folders, which skill to load when, the `⚠️ Assumed:` marker and the `Backlog` list.
  Their sentences are kept, because skills search for that text. Two headings are new.
- `rules/workflows/github-flow.md` holds the Mac's rules for asking first, code style, branches, worktrees and pull
  requests. The setup tool doesn't load it yet.
- `design-preferences` holds the visual preferences. The Mac's global file still loads its own copy until that file
  moves over.

**Rejected:** one rule for asking across both machines. The Mac asks first; Windows keeps marked defaults, because
changing them would change how `rework` and `task-learn` behave.

**Cost:** a machine already set up must run `claude-rules setup` again after pulling. Until then it loads the common
rules without its workflow. `doctor` reports the missing line. A machine that loads `task-flow.md` also reads more words each turn, mostly the writing and evidence rules.

### 2026-10-27 — Tests catch broken links and stale answers

- **A new test checks every relative link in the repo's Markdown.** It fails when a link points at a missing file, or
  at a heading the file doesn't have. Moving a section used to break links that only a manual search could find.
- **A test now fails when it scripts an answer that's never asked for.** Before, a question removed from a command
  left its scripted answer behind, and the test still passed.

### 2026-10-27 — task-review takes the fix out with a script

Checking that a bug's test fails without the fix took about ten git commands, run by hand in the right order. A
step skipped or mistyped could leave the fix out, or put it back changed. Now `task-review` runs one script,
`skills/task-review/scripts/take-out-the-fix.mjs`. It takes the fix out, runs the test, puts the fix back, and checks
the files match. Claude only judges whether the failure is a real red. This is the first skill to run a script, as a
pilot for the others.

- **The fix comes back from a copy of each file's bytes, not from a patch.** With git's line-ending conversion on
  Windows, a patch made from the working files may not apply back, or may apply with other line endings.
- **It sits in the skill's folder, and Claude builds its path from the projects folder.** Claude Code 2.1.39, still
  used on a managed Windows environment, doesn't fill in `${CLAUDE_SKILL_DIR}`: that came in 2.1.69.
- **A run that leaves other changes stops.** If `git status` differs afterwards, for example because the test wrote a
  file, the script names the change and Claude stops and tells you.

Rejected: a `claude-rules` command. It runs from any folder, so there's no path to build, but it would mix a review
step into the setup tool.

What it costs: the test command runs in `cmd` on Windows, not Git Bash, so it must not use Bash-only syntax.

### 2026-10-27 — Skill links through the projects folder count as this repo's

The manual setup on a managed Windows environment linked apps to the skills through the projects folder's skills link,
`projects\.claude\skills`, not straight to `prompts\skills`. `add-app` and `doctor` compared only the straight path,
so they misread those links:

- one link for a whole app's `.claude\skills` was called the app's own, and its skills were skipped;
- one link per skill was called a link not to this repo's skills, and `doctor` failed.

Now a link into `projects\.claude\skills` counts as one into `prompts\skills`. `setup` points the first at the second.

- **One link per skill through it is kept as it is.** It works, and nothing is gained by asking you to remake it.
- **One link for the whole folder through it is blocked,** with the command that removes only the link. That's what
  a straight one already got: each skill needs its own link, so a team's own skills can sit beside them.

What it costs: those per-skill links work only while `projects\.claude\skills` points at `prompts\skills`. `doctor`
checks that link.

### 2026-10-27 — One example per file

`create` and `write-tests` split their examples into one file per kind, in an `examples/` folder. Before, creating a
hook loaded the component, the story and the store too, and Claude copies the shape of whatever is in front of it.
Now each skill reads only the example for the file it's making.

- `create`: `component.md`, `story.md`, `hook.md` and `store.md`. A new component also reads `story.md`.
- `write-tests`: `hook-test.md`, `component-test.md` and `store-test.md`. A hook's test now has its own pointer:
  before, the skill said to read the examples only for a component or a store test.

### 2026-10-27 — Examples for `create` and `write-tests`

`create` and `write-tests` each have an `examples.md` now:
- `create`'s shows a component, its Storybook story, a hook that fetches with Apollo, and a Zustand store. A table says when to read a
  store through a selector, and when through `getState()`.
- `write-tests`' tests each of those three. The hook's test fakes Apollo's `useQuery`. The component's test fakes the
  app's own hook, the way the apps' tests do.

The old skill for writing tests had an example, and Claude wrote good tests with it. It was dropped because three of
its tests broke the skill's own rules, and Claude copies an example's shape before it follows written rules. The new
examples follow the patterns of real tests from the apps, with made-up names and data, for a made-up `web-shop` app.
They also follow the React, TypeScript and microfrontend rules where those real tests didn't.

The app's own model file still decides the paths, the imports and the helpers. The example only sets the shape.
**Where the two disagree, the app's file wins.** With no file of that kind in the app yet, the example is the
starting point.

The old example is deleted from `legacy/`. It was copied from work code, and this repo is public. Deleting it removes
it from the current files only: it's still in the git history.

### 2026-10-27 — doctor runs the bug-fix reminder

On a managed Windows environment the reminder failed on every message, and `doctor` still showed it as OK. It checked only that the
settings entry looked right. Claude Code 2.1.39 had dropped part of the entry, and the rest couldn't run.

Now `doctor` also runs the entry's command through the shell, as Claude Code does, with a test message about a bug.
The reminder must come back. If it doesn't, the line is a problem, with the error's own line and where to see more.

What it costs: `doctor` starts `node` once more, and waits up to the hook's 5-second timeout.

### 2026-10-27 — Calmer output from every command

A plain `add-app` printed about 45 lines, and the part to act on was the last five. The same facts were repeated, and
long paths filled whole lines. Now:

- **Each step is reported once.** When a step ends, its progress line turns into its result, so the separate list at
  the end is gone. One line closes the run, e.g. "All 5 done."
- **Locations read from your home folder**, e.g. `~/projects/web-shop` instead of `C:/Users/<you>/projects/web-shop`.
  The install tip is now `npm install -g .`, run in the repo's folder.
- **The header is one line:** the title, then what the command may change. Its description stays in the menu and
  `--help`.
- **The plan says what each step will do, once:** "create the link" instead of "will do: there's no link yet; setup
  creates it".
- **`doctor` lists an app's findings one per line**, under the app, with one fix for the notes file.
- **Skills are counted the same way everywhere.** `add-app` said "13 folders" where `setup` said "12 skills", because
  it counted the folder the skills share.
- **`add-app` offers the next app** when it ends: "Add another app? 9 left."
- **The numbered list wraps each description** in its own column. Terminals that can't send single key presses get
  that list.

What stays the same: the order of the stages, every question, `--yes`, `--dry-run`, the exit codes, every safety
check and every `Fix:` line.

### 2026-10-27 — A shorter start

Getting started meant reading a 497-line `SETUP.md`, and the first task began with two long PowerShell commands.

- **`SETUP.md` is five steps:** put the repo next to your apps, install, set up and add the apps, check it works, and
  run your first task. It says how to update a copied folder, not only a clone.
- **The rest moved where its readers look.** Troubleshooting, removing the setup and setting it up by hand are in
  [`docs/TROUBLESHOOTING.md`](task-flow/docs/TROUBLESHOOTING.md). The lite version of the loop, what to do after five tasks
  and why your notes don't show in `git status` are in [`docs/HOW-IT-WORKS.md`](task-flow/docs/HOW-IT-WORKS.md). Keeping
  the rules short is in [`CONTRIBUTING.md`](CONTRIBUTING.md).
- **`claude-rules new-task <app> <ticket>`** creates the ticket's folder and `task.md`, and prints the
  `/task-investigate` line to give Claude. Once an app is added, the menu suggests it.
- **Claude fills in an app's notes on its first task there:** the commands, run once each to check them, the folder
  layout, and the Exemplars. It waits for your approval before its first edit. `add-app` no longer asks for Exemplars,
  and `doctor` no longer warns about unfilled notes.
- **`doctor` reads your answer to Claude's import question** from Claude Code's `~/.claude.json`. A No fails, with the
  fix. When the file can't be read, it says "can't tell", and keeps its old reminder.
- **`investigations/` and `docs/` in the projects folder no longer count as apps.**
- **Each app's notes no longer copy a table of the `docs/ai/` files**, which went stale in every copy.
- **Running `setup` or `add-app` again asks less.** `setup` asks "Your apps live in …?" only the first time, and
  offers "Add an app now?" only while an app isn't added. `add-app` on an added app keeps the stacks in its
  `CLAUDE.local.md`, instead of asking again with the detected ones marked.
- **The upgrade from the old manual setup is gone**, now that every app has been moved over. Removed:
  - the `migrations/` folder, and the upgrade steps in `TROUBLESHOOTING.md`;
  - `task-learn`'s stop on old notes files;
  - three `doctor` checks: old notes files, a `CLAUDE.md` line in the global git ignore file, and stack lines in
    `projects/CLAUDE.md`.
- **`task.md` follows the shape tickets already have:** Description, Steps to Reproduce, Actual Behavior and Expected
  Behavior. A new "Important" section starts with the reminders most tickets repeat, such as which `docs/` pages to
  read and which app owns the flow.

### 2026-10-26 — The tests run on Windows too

The apps run on a managed Windows environment, but the CLI was only ever tested on macOS and Ubuntu. GitHub now runs `npm test` on
Windows as well, with Git for Windows' default line endings, as a real clone has. Lint, types and the changelog check
run once, on Ubuntu, because they don't depend on the machine.

The first Windows run failed in most tests, all because of the tests themselves, not the CLI:

- The temp folder came back in its short form, `C:/Users/RUNNER~1`, while git reports the long one. So `add-app` saw
  every test app as inside another repo. The test sandbox now uses the long form, as a real projects folder has.
- Tests expected the macOS `rm` command, a backslash path where the CLI prints forward slashes, and `\n` line endings.

What it costs: three Ctrl+C tests are skipped on Windows, so Ctrl+C there is still untested.

- Two fake Ctrl+C with a signal. Windows has no signal to send, so it ends the process outright.
- One was already skipped: it uses a shell script as a stand-in for git.

### 2026-10-26 — Start Claude in the projects folder, with tickets there

Most work starts in the projects folder, where Claude can reach every app at once. The setup assumed Claude starts
inside one app, so from the projects folder three things broke:

- No skills, until Claude opened a file in an app. PR #14 had removed the projects-level skills link.
- The search for past tickets found none, because tickets were already kept as `investigations/<app>/<TICKET>/` in
  the projects folder, and the skills looked inside the app.
- An app's `CLAUDE.local.md`, with its build and test commands, wasn't loaded until a file in the app was opened.

Now:

- `setup` links `projects/.claude/skills` again, and `doctor` checks it. `add-app` still links each skill into each
  app, for starting there: an app that is its own git repo never reads the folder above it.
- The common rules define the projects folder and the task folder, `investigations/<app>/<TICKET>/`, once. The
  skills point at it, and the past-work search covers every app.
- Started in the projects folder, Claude names the app first, then reads its `CLAUDE.local.md` itself.
- `add-app` no longer creates `investigations/` in each app.

Tested with Claude Code 2.1.308 on macOS. Started in the projects folder, Claude loaded an app's `CLAUDE.local.md`
only once it had opened a file in that app.

What it costs: started in the projects folder, every app Claude opens adds a second copy of each skill to the list,
named like `my-app:debug`. Both copies are the same files.

### 2026-10-26 — Proposed rules move into FEEDBACK.md

`task-learn` now keeps proposed rules in `docs/ai/FEEDBACK.md`, under `## Proposed rules`, after the corrections
table. `docs/ai/PROPOSALS.md` is gone.

A rule is proposed because the same correction came up twice. The proposal and the corrections behind it were in two
files, so you had two files to check after every few tasks. Now there's one, with the evidence next to each proposal.

`NOTES.md` stays on its own. It's the only file in `docs/ai/` that Claude reads before every task. A log of
corrections there would make that reading longer without changing what Claude does.

For an app that already has `PROPOSALS.md`, `doctor` points at the new
`migrations/002-proposals-into-feedback.md`. Claude shows what it would
move, and changes nothing until you approve.

### 2026-10-26 — One file per changelog entry

Every branch added its entry at the top of `CHANGELOG.md`, so any two branches open at once conflicted there. It
happened with PR #12 and PR #14, then with PR #15 and PR #17. GitHub skips a pull request's checks while it has a
conflict.

Each entry is now its own file in `changelog/`, named by date. `scripts/changelog.mjs` checks every file, and
`npm run changelog` builds `CHANGELOG.md` from them. Git ignores the built file, so no branch edits it.

Rejected: keeping one file and resolving the conflicts by hand.

What it costs:

- On GitHub, the history is a folder of files, not one page. `npm run changelog` builds the page locally.
- Entries from the same day are ordered by file name, not by when they were written.

### 2026-10-26 — Commands described once, and a review checklist for the CLI

After the skill links moved from `setup` to `add-app`, `docs/SETUP.md` still said `setup` links the skills. Neither
the change nor its review caught it, because five docs each described what the commands do.

- [The user guide](task-flow/docs/user-guide.md) is now the one place that says what each command does. `SETUP.md`,
  the CLI's README and the glossary name the commands and link to it.
- [docs/cli/review.md](docs/cli/review.md) lists what a reviewer checks that no test can: paths inside an app, fix
  commands that touch only our own files, and docs. Each rule comes from a bug the checks missed.

What it costs: a reader of `SETUP.md` follows a link to learn what a command does.

### 2026-10-26 — A hook reminds Claude to test a bug first

A bug fixed without a failing test first was the costliest miss in the skills review. It happens when
`failing-test-first` doesn't load. Now a hook reminds Claude. When a message mentions a bug, Claude Code adds one
line to Claude's context. The line says to load the skill and show the failing test, then the passing one.

- **It reminds, and never blocks.** A wrong match costs one line of context. Blocking would need a detection rule
  proven precise first.
- **It matches a fixed list of words**, such as "bug", "broken" and "not working". "fix" and "error" are left out:
  they also come in "fix the typo" and "add error handling".
- **It lives in `~/.claude/settings.json`, added once by `setup`.** The script checks the folder Claude works in.
  It answers in the projects folder and in every app below it, never in `prompts`. So one entry covers every app,
  including apps set up before it existed. The projects folder counts because Claude is often started there.

- **Its command is one line, `node "<path to the script>"`.** Claude Code can also take the program and its
  arguments as separate fields, `command` and `args`. Claude Code 2.1.39, still used on a managed Windows environment with updates
  turned off, doesn't know `args` and drops it when it rewrites the file. What's left is a bare `node`, which fails
  on every message. `setup` replaces such a bare `node` entry, and an entry in the `args` form, with the one-line
  form.

Rejected:
- `projects\.claude\settings.json`. Claude Code reads settings only from the folder it starts in, so a hook there
  never runs from an app folder. A test on a managed Windows environment confirmed it.
- Each app's `.claude\settings.local.json`, written by `add-app`. It needs `add-app` run again in every app, and one
  more file per app to keep in step. The folder check gives the same scope from one place.

### 2026-10-26 — A clearer menu and pick lists

- **Help in the menu prints the help and exits**, like `claude-rules --help`. Before, it showed the menu again below
  the help. That pushed the help's top off the screen, and each Help added another copy above the menu.
- **The pick lists are easier to read.** The highlighted line is bold cyan, and the keys in the key help are cyan.
  The description of the highlighted entry now sits beside it, in magenta. It used to be dim and under the list, and
  some terminals draw dim text almost invisible. In a terminal too narrow for it, it still goes under the list.
- **`add-app` asks about Exemplars in plain words:** "Name an existing file for Claude to copy for each new
  component, hook, store and test? You can skip this." The old question named the Exemplars table and the `create`
  skill without saying what they are.

### 2026-10-25 — Skills are linked in each app, one link per skill

Claude Code skipped the skills link `setup` made at `projects\.claude\skills` in every app that is a git repo. It
reads skills from a folder above the app only when the app isn't its own git repo. Tests on macOS and Windows showed
it; the macOS tests used Claude Code 2.1.308:

- a skill in `<folder>/.claude/skills`, with Claude started in `<folder>/app`, and the app a git repo: not found;
- the same, with the app not a git repo: found;
- the same skill in `<folder>/app/.claude/skills`: found.

So `add-app` now makes the links, in each app:

- One link per skill, `.claude/skills/<name>` → `prompts/skills/<name>`. A team that commits its own skills in
  `.claude/skills` keeps them; a skill of theirs with the same name as ours is left alone.
- One more link, to `skills/shared/`. Claude Code resolves a skill's `../shared/` from the link's path, not from
  `prompts/skills`, so the shared files need a link beside the skills.
- Each link goes in the app's `.git/info/exclude`. The line has no slash at the end, because git sees a link as a
  file, and a line ending in `/` never matches it.
- Committed skill links, or one link for the whole `.claude/skills` folder from the manual setup, stop `add-app` with
  the command that fixes it. So does a link to an old `prompts` folder, or to a skill that's gone. The tool never
  changes what git tracks, and never removes a link itself.

Rejected:

- One link for the whole folder. New skills would reach every app at once, but it can't sit beside a team's own
  `.claude/skills`.
- A link in `~/.claude/skills`. Claude would see the skills in every repo on the machine, not only the apps.

What it costs: a skill added to `prompts/skills` later reaches an app only when `add-app` runs there again. `doctor`
lists the app as not set up until then.

`setup` no longer makes the projects-level link. If one is left from an older version, `doctor` gives the command that
removes it, and nothing removes it automatically.

### 2026-10-25 — GitHub runs the checks, and every link in the skills is tested

Two mistakes reached a merge because nothing ran the checks for them:

- Four skills read shared files through `../shared/`, and the per-skill links broke that path in every app. A test
  now follows every relative link in every skill file from an app's `.claude/skills`, the way Claude resolves it.
- The changelog check was run by hand. `npm run check` now ends with it.

`.github/workflows/check.yml` runs `npm run check` on every pull request and every push to `main`. A pre-commit hook
was rejected: a global `core.hooksPath` makes git skip a repo's own hooks.

What it costs: a link written as plain text, rather than a Markdown link, isn't checked.

### 2026-10-25 — Claude stops on placeholder commands

Claude can't check a change without an app's build and test commands, and it guessed them when `CLAUDE.local.md`
still held `<placeholders>`. Before its first edit in an app, the common rules now make it name the placeholders and
wait. `doctor` names them too, as a warning.

Rejected: stopping Claude, or blocking `add-app`, when an app has no stack rules. The skills are used on a managed Windows environment
for now, and rules about stacks must never block or stop anything. Warnings about other stacks, such as Vue, were
dropped for the same reason.

### 2026-10-23 — Text two skills share lives in skills/shared/

`task-implement` and `task-review` each kept a leftovers checklist. `task-investigate` and `task-plan` each defined
the open-question kinds, and their BLOCKER definitions disagreed. Each shared text now has one file in
`skills/shared/`, and both skills point at it.

- A link from one skill into another's `SKILL.md` was rejected. It ties one skill's text to another skill's
  headings.
- `skills/shared/` has no `SKILL.md`, so Claude doesn't load it as a skill and the CLI doesn't count it as one. It
  reaches every app through the skills link, like the skills themselves.

The test tools moved the same way: Jest is named in the TypeScript rules, and React Testing Library in the React
rules. `write-tests` named both for every app, React or not.

### 2026-10-22 — The glossary holds only this project's terms

The merged glossary kept every entry from both old glossaries, so most of it defined general terms: git, npm,
PowerShell, and the words used inside the tool's code. A reader looking up a project term had to find it among those,
and the general entries repeated what their own docs say better.

It now holds only terms this project uses in its own sense. The tables that explain the tool's output moved into the
user guide, next to the stages that print them. The developer guide already explains its own words where it uses them.

`v2/cli/review/` held the notes for reviewing the pull request that added the setup tool. That pull request is merged,
and it keeps the record, so the folder is gone.

### 2026-10-22 — The CLI's types are checked by `npm run check`

Every CLI file started with `// @ts-check`, but only an editor ever read it. The types live in doc comments, in the
JSDoc format. When one disagreed with the code, no check failed. `tsconfig.json` now turns on strict checking, and `npm run check` runs `tsc` before the tests.

This reverses the developer guide's "Nothing is installed into the repo" for people changing the CLI: `npm install` fetches TypeScript
once. People using the CLI still install nothing. `npm install -g <clone>` skips development packages, so it still
works behind any proxy. The setup comes from the `common-scripts` repo, where the same check runs.

### 2026-10-22 — The CLI is linted, and eslint replaces prettier

`eslint.config.mjs` holds the CLI's house rules, taken from the `common-scripts` repo. Each rule has its reason
beside it. Two examples:

- A number or a regex inside a function moves to a named constant, so its meaning has a name.
- Every function's doc comment describes each parameter and the return value.

`npm run check` runs eslint before the type check and the tests.

eslint now also sets the layout: blank lines between the parts of a function, braces around every `if` body. The
one-off `npx prettier@3` check is gone. Two formatters on the same files would each undo the other's layout.

Four things differ from `common-scripts`:

- Strings keep this repo's double quotes.
- Only `run.mjs` reads the operating system and the home folder from the process. Every other file gets them from
  `run.mjs`, through the context object each command receives.
- `ui` is allowed as a name, although names must otherwise have at least three letters.
- `scripts/` is not linted: the changelog checker is a repo tool, not part of the CLI.

### 2026-10-22 — Skill descriptions in the third person, one phrase per case

`rule-author` now teaches the skill format from Anthropic's plugin-dev `skill-development` skill:

- **Descriptions** start "This skill should be used when the user asks to…", in the third person.
- **Each case gets one quoted phrase.** Two phrases for one case are the same case written twice. They cost words
  in a description that loads on every turn. A phrase may appear in only one skill's description.
- **Bodies give orders**, with no "you".
- **Bodies stay at or under 2,000 words.** It's a ceiling, not a target: short skills aren't padded.

- Old: descriptions led with the key word ("Debug a failure. Use when…"). That saved the words of the third-person
  opening.
- New: the plugin-dev form. It costs those words. In return, the skills match what plugin-dev's `skill-reviewer`
  checks for.

Who starts a skill now follows one test. The agent starts it when the agent or another skill must reach it on its
own. Otherwise only the user starts it.

### 2026-10-22 — Pick lists with arrow keys

The menu, the app list in `add-app` and the stack rules are now lists moved through with the arrow keys:

- Old: each asked for a number to type. The stack rules asked one yes/no question per stack.
- New: each is a pick list. The stack rules are one list, with the detected stacks already marked. The lines under
  the list say why the highlighted stack was detected.

This reverses the 2026-09-24 choice to leave arrow-key menus for later. The reason given then was raw mode, where
the terminal sends every key straight to the program. Raw mode is where "Ctrl+C doesn't work" and "my terminal is
broken" bugs come from. The list is taken from the `common-scripts` CLI, where it was tried in a real terminal and worked.
Here it has three guards:

- Ctrl+C in a list is passed on as a stop.
- Raw mode is switched off however the list ends, a crash included.
- Every line is cut to the terminal's width, so a redraw never leaves half a line behind.

Where the terminal refuses raw mode, or the input is a pipe, the list prints numbers to type instead. That keeps it
working in old consoles and in the tests.

Esc in a list stops the run, as Ctrl+C does, with exit code 130. Nothing has changed at that point: every list comes
before the plan's "Go ahead?".

### 2026-10-22 — One entrance, and no v2/ folder

The repo had two entrances: the root `README.md` and `v2/README.md`. Everything the tool installs sat one folder
down, in `v2/`, so a new reader had to work out which README to read first.

`README.md` is now the one entrance. It took the list of what these rules fix from `v2/README.md`. The rest of that
file is now `docs/HOW-IT-WORKS.md`. The rules, the skills, the templates, the migrations and the setup tool sit at the
top of the repo:

- `rules/` holds the common rules, as `common.md`, next to the stack rules.
- `per-project/` is now `templates/`.
- `v1/` is now `legacy/`.

This reverses the 2026-10-21 decision to keep these folders in `v2/`. That decision protected installed setups. The
only installed setup was the maintainer's, fixed by hand, and the team installs after this change.

The version labels went too: `common-rules v2`, `stack-rules: react v2` and the notes marker's `app-notes v2`. They
started at v2 and were never raised. `--version` now shows only the tool's version.

### 2026-10-22 — Esc stops a question

Esc at a typed question, such as "Go ahead?", now does what it does in a pick list:

- Old: Esc stopped a list, and did nothing at a typed question.
- New: Esc stops both, as in the `common-scripts` CLI.

The run ends as with Ctrl+C: "Stopped by you", exit code 130.

At "Go ahead?", Esc means the same as no: nothing is changed. It ends the run instead of moving on.

### 2026-10-22 — A livelier progress line

The progress line now looks like the one in the `common-scripts` CLI:

- Old: the line sat still for its first second, then counted seconds.
- New: a symbol turns about eight times a second, the step's first word is pink, and the time so far is dimmed.

A step that waits on git now shows it is alive at once.

Where the output is a pipe or a log file, the line can't be redrawn. There, a plain line every 5 seconds says the
step is still running.

Colours now follow Node's own check, `hasColors()`. It reads `NO_COLOR`, `FORCE_COLOR`, and whether the terminal
shows colour at all.

### 2026-10-21 — The docs live in docs/, with one glossary

`SETUP.md`, `EXAMPLE.md`, the glossary and the setup tool's guides moved into `docs/` at the repo root. Before, they
sat in `v2/` and `v2/cli/docs/`, mixed in with the files the tool installs.

`common/`, `stacks/`, `skills/`, `per-project/` and `migrations/` stay in `v2/`, because the tool and Claude load
them by path. Moving any of them would break setups already installed. The tool itself, `v2/cli/`, and
`v2/README.md` stay too.

There were two glossaries, one for the rules and one for the tool. They defined `skill`, `rule`, `@` import,
junction, `CLAUDE.local.md`, `projects\CLAUDE.md` and `.git\info\exclude` separately, in different words. There is now
one glossary, `docs/GLOSSARY.md`, with the rules' terms as its first section.

The setup tool recognises its comment in `.git/info/exclude` by how the comment starts, not by its full text. The
comment now names `docs/SETUP.md`, and an app set up earlier, whose comment still names `v2/SETUP.md`, isn't given a
second copy.

"Stage" named two things: the task skills, in `v2/README.md` and `task-review`, and the six stages every
setup-tool command goes through, in the glossary. The task skills now have that name, so the setup tool's stages are
the only stages in the glossary.

### 2026-10-09 — Six skill bugs found by the writing-for-agents review

A review of every skill against the `writing-for-agents` guide found six places where a skill made the agent do the
wrong thing. Two fixes carry a reason worth keeping:

- `task-review` takes the fix out with `git diff` and `git apply -R`, not `git stash`. All worktrees share one stash
  list, so a bare `git stash pop` can restore another session's changes. A stash also holds nothing once the fix is
  committed. The patch is made with `--binary`, so a fix that touches a binary file still comes out, and
  `git status` before and after shows that every file is back.
- `rework` writes a triage report and an amended `plan.md`, and no product code. Its steps said "delete it" while its
  report called the same items suggestions. The README already said the user approves the triage, so the report
  wording was right and the steps were wrong.

### 2026-10-09 — Short skill descriptions, and the agent still starts every skill

Every skill description loads into every session. Most of their length retold each skill's method or listed
several phrasings of the same request. Each description now has three parts:

- when to load the skill
- the words the user actually says, quoted, with a second phrasing only when it brings a new key word
- the neighbouring skill to use instead, where two overlap

Example: `Triggers on "investigate", "look into this", "check it out"`. The quoted phrases matter most for the task
stages, because the user asks for them in plain words more often than by typing `/task-investigate`.

The agent can start every skill, including the task stages. Making the stages start only by `/name`
(`disable-model-invocation: true`) was considered and rejected: the agent then couldn't act on "investigate this" or
"review this". The two risks it was meant to cover are handled inside the skills:

- `task-implement` starts only after it finds and quotes the user's go-ahead in the chat.
- `task-review` stops if it wrote the code in the same chat.

The cost: the quoted phrases keep the descriptions longer than one line each, in every session.

### 2026-10-09 — rule-author follows the writing-for-agents guide

`rule-author` is what every new rule and skill is written with, so its advice shows up in all of them. Two parts of
it caused the long descriptions that the `writing-for-agents` review found:

- It said to include the "sloppy versions" of each trigger phrase. That lists one case several times.
- It said "Length isn't the problem." A description loads in every session, so every word costs.

It now asks for steps that end on something checkable, such as a file written or a line printed. When a
description isn't enough to load a skill, the fallback is a one-line "load" trigger in `CLAUDE.md`, as the common
rules already use.

It also asks who starts a skill. The default is the agent. Only a skill that must never start by itself, such as
one that deploys, is set to start only by `/name`.

The guide itself lives outside this repo, so `rule-author` states its points in a short form rather than linking to
it.

### 2026-10-09 — One home per rule

The same rule was often written in `common/CLAUDE.md` and again in one or more skills. Examples: the start-of-task
reading, red-then-green proof, the reasons to keep unexplained code, and the review checks for removed code. The
copies had started to differ. Changing one rule meant finding every copy.

Each rule now lives in one place, and other places point to it in one line:

- A skill is the home for its own method. `common/CLAUDE.md` keeps when to load it, plus anything an agent must know
  even if it never loads the skill. Example: "if nothing fails, the behavior is undefended" stays in the common rules,
  because an agent whose tests pass would otherwise never load `why-this-exists`.
- `common/CLAUDE.md` is the home for rules every task needs: the start-of-task reading, proof before a tick, asking
  before a probe that writes.

Two short copies stay on purpose. `task-plan` keeps its own copy of the question list, and `task-investigate` keeps
its own subagent rule. A pointer between them would make the agent load a second stage whose rules contradict the
first: `task-investigate` opens with "Do not plan".

`task-plan` used to say that a plan removing a fix must say why the original problem can't recur. That sentence
moved into `why-this-exists`, next to the rule that allows the removal, so it covers the plan, the build and the
review. Without it, a plan could remove a fix and give you nothing to check when you approve it.

Each section of the common rules that points at a skill still gives the first action, as `SETUP.md` asks: the red
and the green for a bug, the symptom and causes in `debug.md`, a contradicting comment treated as evidence. Built
work goes to `rework` before anything is deleted, because `rework` only plans its deletions.

This entry also shortens `common/CLAUDE.md` while its trim trial runs, so a diff against the version before the trial
shows these cuts alongside the trial's.

### 2026-10-09 — Investigation tracks its steps in progress.md

`task-investigate` wrote nothing to a file until `findings.md` near the end. A session that ran out of room lost its
place and its notes.

- Not in `findings.md`: that's the result `task-plan` reads, and a working checklist is noise there.
- Implementation keeps `plan.md` as its checklist. Copying it into `progress.md` would give two lists that disagree.
- The checklist items have no step numbers. `progress.md` already holds the plan's numbered steps, and `rework`
  relies on those numbers.

### 2026-10-08 — Commits follow Conventional Commits

Commit subjects here were plain sentences. microfrontend-learn and ai-news-reader use Conventional Commits, and
the same style now applies to all three repos. The types also match the branch prefixes the global rules already
require (`feat/`, `fix/`, …).

Rules and skills count as the product, so they get `feat`, `fix` or `refactor`, never `docs`. Otherwise almost every
commit would be `docs`, and the type would say nothing. Older commits keep their plain subjects.

### 2026-10-05 — The notes cleanup is a migration, not a skill mode

Moving an app's old topic notes files into `NOTES.md` was a "prune" mode inside `task-learn`. That was the wrong
home, for two reasons:

- **It loaded everywhere.** The skill's description carried the prune trigger words in every session, including
  apps that never had the old files.
- **It read as routine.** Sitting next to the normal end-of-task steps, it looked like something to run again. It
  isn't. Each app needs it once, and new apps never do.

It's now a plain instruction file, `v2/migrations/001-notes-into-one-file.md`. A plain file never loads on its
own, so it costs nothing in apps that don't need it. Its first step stops if none of the old files exist.

Later layout changes each get their own numbered file in the same folder. One file per migration means Claude reads
only the job it's running, and `doctor` can point at an exact path. The number shows the order an old app runs them
in. `v2/migrations/README.md` is the index: one row per migration, with what it changes and how to tell an app
needs it. A single `MIGRATIONS.md` was considered and rejected. Claude would read every migration each time, and
`doctor` would have to point at a section heading, which breaks when the heading is renamed.

Remembering which apps are old was the remaining problem, so `claude-rules doctor` now checks it. It warns when an
app's `docs/ai/` still has `PATTERNS.md`, `GOTCHAS.md` or `DECISIONS.md`, and prints the exact line to tell Claude.
The file list and the migration's path are each written once in the CLI, in `app-paths.mjs` and `layout.mjs`.

A routine `task-learn` run on an old app now stops and points at the migration. Otherwise it would add new notes
next to the old files, and repeat what the migration exists to remove.

One behavior change in `doctor` came with it. An app with several things worth a look used to show only the first:
a path with a space hid the "still to fill in" warning. All of them are now listed together.

### 2026-09-24 — task-learn says how docs/ai/ files get created and approved

Four gaps, all in `task-learn`, found by asking what rules the skills follow for `docs/ai/`.

- **Nothing created the note files.** SETUP says to leave `docs/ai/` empty apart from the Exemplars table. Then
  `task-learn` said "Don't create a new file". In a fresh app, the first gotcha had nowhere to go. The rule meant
  "no files beyond the known seven", so it now says that, and creates a missing one with its header.
- **Approval was claimed, not required.** README says you approve what `task-learn` saves. The skill only said to
  show a proposal. It now says to write nothing until you approve, and the proposal includes `PROPOSALS.md` and
  `FEEDBACK.md` rows too.
- **The `checked against` header applied to every file.** That included the two logs, which describe no code. It
  now covers the five note files only.
- **The `FEEDBACK.md` example wasn't a valid table.** It had no separator row, and nothing said how to start the
  file. Both are fixed.

### 2026-09-24 — One notes file, and every note needs a source

In real use, `task-learn` filled every `docs/ai/` file with the same information in different words. GLOSSARY
filled up with terms nobody had discussed. The user saw no value in any of it.

#### The skill was shaped like a form

Step 2 gave five files, each with a category. A model given five labelled slots fills five slots. The categories
also overlap: "code that looks wrong but isn't" and "why it's built this way" are often the same fact. So one
finding got written three ways.

The topic files also contradicted the skill's own best rule, "file notes under when you'd need them, not what
they're about". Five files split by topic are exactly "what they're about". So `PATTERNS.md`, `GOTCHAS.md` and
`DECISIONS.md` are now one `NOTES.md`. Its headings carry the "when", and the Exemplars table sits at the top.

#### Nothing could say no

`common/CLAUDE.md` said "never skip `task-learn`", and the skill opened with "real work, not paperwork". A step that
must run, with no approved empty result, produces something every time. "Nothing to save" is now stated as normal,
in both places.

The old quality filter couldn't be checked either. "Cost real time to find" is self-assessed, and the answer is
always yes. Now every note cites the event in the task that produced it: a `Learned:` line, an assumption that
proved wrong, a quoted correction, a review won't-fix, or a confirmed debug cause. It's the same test as the rule
against unsourced guards, applied to notes. The proposal also has to show a `Dropped:` line, which proves the filter
ran.

A grep of `docs/ai/` for the code a note points at comes before writing it. That's what stops the same fact landing
twice.

#### CONTEXT and GLOSSARY belong to the user

Nothing in a task is a real source for "how the system fits together", or for what a business word means. The
agent was inventing both. They're now written by the user and only read by the agent. A glossary row can be
suggested, but only for a word the user actually used, with the quote.

#### Existing apps get a one-time prune

Changing the skill doesn't clean what it already wrote. Prune mode merges duplicates across the old files, deletes
unsourced and stale notes, moves survivors into `NOTES.md`, and flags glossary terms that no `task.md` mentions.
Nothing is deleted before the user approves the table.

#### This muddies the common-rules trial

`FEEDBACK.md` rows now need the user's words quoted, where before the agent could log its own mistakes. Expect fewer
rows from here on, whatever the rules do. When comparing against the version before the trial, compare the tag
*mix*, not the raw counts.

### 2026-09-24 — A setup CLI, and personal notes that stay personal

SETUP.md asked a newcomer to read about 350 lines and type `<you>` into about ten commands. It also had them choose
branches that often didn't apply. Several steps failed silently, and two could destroy things. `claude-rules` now
does the install: `setup` once per computer, `add-app` once per app, and `doctor` to check both.

#### What the manual steps got wrong

- "If `.claude\skills` exists, delete it first" could delete someone's own skills. The CLI refuses a real folder
  with files in it, and says what to do instead.
- Setting `core.excludesFile` overwrote any ignore setup you already had. It also changed git for every repo on the
  machine.
- Ignoring `CLAUDE.md` everywhere hid any `CLAUDE.md` a team committed later.
- Nothing mentioned the import dialog. Every `@` line points outside the app, so Claude asks once per app to allow
  them. Choosing No turns the rules off until you reset it (see SETUP.md), and nothing says so. That may be what
  the BANANA-7 test has been reporting as "pointers aren't supported".

#### Personal notes moved to CLAUDE.local.md

The project's own `CLAUDE.md` belongs to the team, and is never touched now, committed or not. Your notes and the
stack `@` lines go in `CLAUDE.local.md` next to it. Claude Code loads both, this one second. That also removes the
"is every app React?" branch: stack lines are always per app, picked from what the app contains.

The evidence it works on 2.1.39, before testing: an Anthropic contributor confirmed it on 2025-12-02
(anthropics/claude-code#2394), and 2.1.39 shipped after that without touching it. The Windows check still needs doing.

#### Kept out of git per repo, not globally

`add-app` writes three lines to the repo's `.git/info/exclude`. That's git's private ignore file: never committed,
and only in your copy. Git's own docs name it for exactly this, "auxiliary files … specific to one user's workflow".
The global config is never touched. The manual setup needed a global rule because every per-app step was typed by
hand. Once a tool does the per-app work, that reason goes away, and the costs stay.

Two rules keep that promise. A backup of a file inside an app goes to `.git/claude-rules-backups/`, outside the work
tree, so it never shows in `git status`. And a `docs/ai/` or `investigations/` the team already commits is theirs:
`add-app` adds no ignore line for it and writes nothing into it.

#### How the CLI is built, and what was left out

Plain Node 18+, no dependencies, so `npm install -g <clone>` works behind any proxy. Every command goes through the
same six stages. Nothing is written before "Go ahead?", and checks run with writes locked, so they can't change
anything by mistake. Every way the process could hang has a guard: questions, children, timers and the exit itself.
The developer guide says why each one exists (`docs/cli/developer-guide.md`).

Deliberately left for later: `remove`, arrow-key menus, a headless `claude -p` check, and migrating old setups
automatically. Each one waits until people actually use the rest. Arrow keys also need the terminal in raw mode.
Raw mode is where "Ctrl+C doesn't work" and "my terminal is broken" bugs come from, for a menu people open three
times.

The common-rules trial gains three words: "this app's `CLAUDE.md` and `CLAUDE.local.md`". That's a pointer to where
the facts now live, not a new rule. It shouldn't move the comparison against the version before the trial.

### 2026-09-23 — Trial: a shorter common/CLAUDE.md

This is an experiment. It gets compared against the version before it after a few real tasks.

**Baseline:** the version just before the trial, 199 lines and 1,754 words. **Trial:** 165 lines and 1,458 words,
about 17% fewer words.

What went, and where it still lives:

- **The six debug steps.** They repeat `debug` §1–7. The rule keeps its standalone action: stop patching, load
  `debug`, and write the symptom and causes into `debug.md` before the next change.
- **The false-red detail for bug tests.** It's in `failing-test-first`. The rule keeps "no fix before a red test"
  and "show red and green".
- **Maintainer guidance** (the 200-line cap, no project names). It moved to SETUP's new "Maintaining the common
  rules" section. The agent doesn't need it on every turn.
- **Small sections merged into neighbours.** "Stay in scope" joined "Write only what the task needs", now titled
  "Do what I asked, and only that". "Keep memory in files" joined the pivot checkpoint, as "Keep state in files,
  not in the chat".
- **Repeated sentences.** Two restatements in "One file per purpose" and one in "Ask instead of assuming".

What was deliberately not touched: the `Skills:/Rules:/Context:` header, the file:line example, the pivot
checkpoint, and the unsourced-guard bullet. These fire mid-task, where no skill would reach.

**How to compare:** after about five tasks, count the `docs/ai/FEEDBACK.md` tags against the tasks before. Watch
`missing-rule` and `said-done-but-wasnt` most. Those are the tags a cut trigger would raise. If either goes up, run
this to see which cut is the likely cause, and restore only that one:

```
git diff "$(git log -1 --format=%h --grep='Trim common rules to 165 lines as a trial')^:v2/common/CLAUDE.md" HEAD:rules/common.md
```

### 2026-09-23 — One idea per sentence, for everything written

A sentence in the new debug rule packed four ideas into one line. It said where the loop lives, that it's a file,
why it's a file, and when things get lost. The user couldn't parse it.

This was the second time. `rule-author` already had a "short sentences" bullet. It didn't help, because
`rule-author` wasn't loaded. Editing an existing rule didn't feel like writing a new one.

So it's an always-on rule now, not a skill line. Every task writes prose: replies, `findings.md`, comments. None of
those load `rule-author`. The `rule-author` bullet shrank to a pointer plus its rule-specific reason. The always-on
copy is the one that has to stand alone.

The test is concrete on purpose. Nobody can check "write clearly". Anyone can point at a dash, semicolon, or
"because" that opens a second idea. The rule doesn't ban dashes. The files use them everywhere for short asides.
It bans using one to add a second idea.

The example in the rule is the real sentence that failed, not an invented one. The new section was paid for by
joining paragraphs that belonged together, so `common/CLAUDE.md` stays at 199 lines.

A follow-up pass then rewrote the packed sentences already in the rules, skills, stack files, templates, and these
entries. It changed wording only, never meaning. Frontmatter descriptions were left alone, because their job is
keyword matching.

### 2026-09-23 — Every change of direction gets a written checkpoint

"Clean up after yourself" said what to *delete* when an approach is abandoned. `rework` covered finished work that
turned out wrong. Nothing covered the change of direction itself: what is still true afterwards, and where work
restarts. So the agent would change direction and carry on from its memory of the old one.

The checkpoint has three lines, written before the first action in the new direction:

- `↪ Pivot:` says from what, to what, and why.
- `Still true:` and `Now wrong:` sort the work already done.
- `Start from:` names the first step in the new direction.

`Now wrong:` doubles as the cleanup list. That's why the first paragraph of "Clean up after yourself" moved into the
new section. Its second paragraph, about reading the diff before calling anything finished, moved into "Done means
checked". Both still exist, word for word or close to it. The standalone heading is what went.

The `↪ Pivot:` token is easy to grep on purpose. `task-review` already looks for part-way changes of approach in
`progress.md`. Now it has something concrete to search for.

The new section also absorbed "When something already built turns out wrong". That case is a pivot where the wrong
thing is finished work. It keeps its own trigger to load `rework`. Merging the sections and tightening the probe
paragraphs made room for both new rules. `common/CLAUDE.md` stays at 199 lines without raising the cap.

### 2026-09-23 — A debug skill, with a ledger it has to re-read

Debugging failed in a specific way. The agent would find something, and the user would ask a follow-up. Two or
three questions later, the finding was gone. The agent either worked it out again or contradicted it without a
check. The six-step loop in `common/CLAUDE.md` said *what* to do. It never said *where* to write the results down,
so they stayed in the chat.

#### One file fixes the forgetting

The skill keeps a ledger, `debug.md`, in the ticket folder. It holds the symptom, each hypothesis with its status,
each check with the log lines that decided it, and a `Next:` line.

Keeping a ledger isn't enough on its own. The rule that makes it work is **re-read it before every reply**. The
agent proves it did by opening each reply with a one-line `Ledger:` summary. This is the same trick as the
`Skills:/Rules:/Context:` lines: a step you have to print is a step you do. The re-read rule also went into "Keep
memory in files". Forgetting between follow-ups happens outside debugging too.

I considered using `progress.md` instead, since "one file per purpose" argues against a new file. I rejected it for
three reasons. Debugging often happens without a plan or `task-implement`. The shape is different: a hypothesis
table, not a step log. And `progress.md` still gets the result and a pointer to the ledger.

#### Logs are tagged, written to files, filtered, and checked

Every temporary log line starts with a tag like `[DBG C3]`. One grep filters the output by tag. Another grep proves
the logging is all gone at the end.

Each run writes to its own file in `scratch/logs/`. The raw output survives, so the agent can filter it again
instead of re-running. Only the lines that decide a check go into the ledger, with the command that filtered them.
This is the "trim irrelevant information" part. The ledger is re-read every turn, so it has to stay short.

The validation step exists because stale logs are the most common false confirmation. **Zero tag hits is a
finding.** It means the code path wasn't reached or the build is stale. It is not an empty result to skip past.

#### What was added beyond logging

- The agent writes down what each result would mean before running a check. A result read afterwards can be made
  to fit anything.
- One change per run.
- Three checks in a row that narrow nothing is a stop signal. The agent then questions its weakest "established"
  fact, or bisects.
- A cause counts as confirmed only when it explains every observation. The skill then hands off to
  `failing-test-first`, which still owns the regression test.

The skill is named `debug` rather than `diagnose` because that's the word users type. Some public skill packs ship
a `diagnose` skill with the same triggers. If both are installed, they will compete.

### 2026-09-21 — Changelog reads newest first, and a script keeps it that way

Entries were in chronological order, oldest at the top — backwards from how every changelog is read,
and from what anyone scanning for "what changed recently" expects.

The cause is worth recording, because it's structural rather than careless. The file ends with a
`## Commit convention` section, so the obvious anchor for inserting a new entry is "just above the
footer" — which is the bottom. Every one of the eight entries went in that way, in a single session,
without the mistake ever being visible from the inside.

`scripts/changelog.mjs` (Node, no dependencies, since these are React projects and Node is already
there) checks ordering, heading format, and separators, and `--fix` rewrites. It found two things
beyond the ordering: separators were inconsistent, five between eight entries, and my own first
version of the sort flipped same-date entries on every run — caught by testing that a second `--fix`
changes nothing, not by reading it. Within a date the file's order is now preserved, which is what
makes re-running safe.

Deliberately a checker, not a generator. Generating entries from `git log` would defeat the point of
this file twice over: it would include everything, when the rule above is to skip typos and
rewording, and it would restate commit bodies that already say the same thing.

### 2026-09-16 — Comments get the same treatment as code

Comments were being edited to match changed code without being read first. Extended
`why-this-exists` rather than writing anything new: it already exists to establish why something is
there before you touch it, and a comment is the same problem.

#### Except it's the harder case, because rung 1 doesn't exist

The ladder opens with "comment it out and run the tests", which is both the cheapest check and the
most reliable. **No test covers a comment.** Nothing fails when you destroy one, nothing goes red in
review, and the loss surfaces months later as somebody reintroducing the bug it warned about. So the
safety net has its hole exactly where it's otherwise strongest, and comments go straight to the git
history rung.

#### The failure is quieter than deletion

Nobody deletes a comment on purpose. You change the code, the comment now reads as stale, and you
update it to describe what the code does now. That looks like tidiness, and it's how the warning
disappears.

The reframe that makes it actionable: **a comment contradicting your change is evidence about the
change**, not a stale line to bring into line with it. Sometimes it's telling you the change is
wrong. Read it and account for it before overwriting it.

#### Which comments are load-bearing

The test is whether it says *why* rather than *what*. A comment restating what the line does is
regenerable from the code. One naming a bug, a ticket, a browser quirk, a version, an ordering
constraint, or a rejected approach is not, and gets the same treatment as load-bearing code.

Stated as a rule so it survives the diff looking innocent: **rewriting a `why` comment into a `what`
comment is a deletion**, and `task-review` now treats a reworded comment as a rewritten block —
where nothing in the diff, the tests, or the build will flag it.

#### Paid for within the line budget

`common/CLAUDE.md` was at 199 of its 200-line cap, so the comment clause was funded by merging the
two paragraphs on either side of it rather than by raising the cap. The always-on rule keeps a
standalone action and doesn't decay into a pointer, which is the constraint SETUP's rules for
maintaining the common rules set.

### 2026-09-10 — Make "no `any`" real instead of written down

There was no rule against `any` anywhere in v2. It appeared once, as an *example* inside SETUP.md's
"could eslint check it instead?" list — routed to lint by an earlier change and then never written. Total
TypeScript coverage was two bullets in `react.md`. This closes that.

#### Banning the word isn't banning the unsoundness

`any` mostly doesn't arrive by someone typing it. It arrives from `JSON.parse`, a `catch` clause, an
untyped dependency, an `axios` response — and `no-explicit-any` sees none of that. Catching the rest
needs the type-aware `no-unsafe-*` family, which needs `parserOptions.project` and runs slower. That
cost is the point of the exercise; without it the config looks finished and isn't.

Banning `any` while leaving `as` and `!` open just relocates the hole to `as unknown as Foo`, which
is harder to grep and easier to wave through. The escape hatches are closed in the same block.

#### Two profiles, not one

Turning full strict on in a mature codebase surfaces hundreds of errors at once, which is how this
kind of change gets abandoned; insisting on a gentle ratchet in a greenfield app gives away
something free. So `per-project/typescript-setup.md` has both: everything on from day one for a new
app, and for an existing one a ratchet where new and changed code is clean while existing violations
are baselined and the baseline may only shrink.

There's a deliberate escape hatch. An absolute ban with no valve gets worked around silently and the
workaround is worse — so the rare genuine case goes through a disable line carrying a reason, which
is visible and greppable. A bare disable is a review finding.

#### The written rule is deliberately thin

`stacks/typescript.md` holds only what tooling can't decide: types describing the domain rather than
the payload, parsing at the boundary instead of asserting past it, deriving types rather than
restating them, and **never widening a type to make an error go away** — which is the same failure as
a guard you can't source, wearing type clothing. You didn't understand, so you hedged. The compiler
was right.

Split out of `react.md` rather than added to it: that file was at its 50-line cap, and TypeScript
applies beyond React anyway. Both are now comfortably under.

#### The smallest change here is probably the most useful

`task-implement` Step 8 said to run build, lint and type-check and *"report each"* — which permits
handing over a red type-check with the failure noted politely underneath. For "all changes must be
correctly written" that has to be a gate, so it now says a failing type-check is unfinished work
rather than a finding. The per-project template gained the real commands, because "run whatever this
repo needs" is unactionable without them.

Everything in tiers one to three lives in the app repos. Until someone switches it on there, this is
the same documented-but-inert state it replaced.

### 2026-09-10 — Inline code that should have been a named value

Agent writing dense expressions inline instead of extracting named intermediates. Deliberately not a
new rule, for two reasons.

Most of it is lintable, and the repo's own escalation says to check that first: `no-magic-numbers`
for inline literals, `sonarjs/cognitive-complexity` and `complexity` for expressions doing too much,
`max-depth` and `max-nested-callbacks` for nesting, `max-len` to force long chains apart. Those go in
each app's eslint config, not here — a lint rule can't be skimmed past, and this is exactly the kind
of instruction that gets skimmed because it reads as taste. The rule list is recorded in SETUP.md
beside the "could eslint check it instead?" test, since the surprise is that readability is more
mechanically reachable than it looks.

What survives lint is whether a given expression has a concept behind it worth naming, which is
judgment. That extended the bullet already covering dense one-liners rather than adding a second
taste rule to a file with one line of headroom left. The old wording said such a line "should have
been plainer code" — a prohibition with no action attached. It now says the comment you'd write is
the name: extract it into a named value. Same observation, but it says what to do, and it can be
checked by pointing at an expression and asking what you'd call it.

Not added to `task-review`. It already warns that one real bug beats ten style notes, and a naming
check is the kind that generates volume and teaches people to skim review output. Lint does this job
without the noise.

### 2026-09-01 — Sharpen the unsourced-guard rule

"Write only what the task needs" landed earlier today treating defensive code as over-engineering —
someone being thorough about cases that can't arise. That diagnosis was incomplete. The likelier
mechanism is that the guard is a **substitute for diagnosis**: not knowing why something breaks, then
writing three defensive branches hoping one covers it.

That distinction matters because it changes which rule should catch it, and neither did.

"Debug, don't guess" is the rule for not knowing, and it can't fire here — it triggers after *two
failed attempts*, while the scattergun guard usually happens on the first, appears to work, and never
registers a failed attempt at all. The counter never starts.

And the first version of this rule was too weak to catch it either. "Name the specific input the
code shows can occur" is satisfiable with a plausible guess — *"the API might return null"* names an
input without having seen one. Nameability isn't evidence.

So the test is now the **source**, not the name: the line that produces the case, the error actually
seen, the test covering it, the contract allowing it. And the unsourced guard is reframed as a
signal rather than a safeguard — it means you don't know what's wrong yet, which routes straight
into the diagnosis loop without waiting for two visible failures.

`task-review`'s matching line changed with it. It previously flagged speculative handling as
residue, filed with dead code and unused imports. It now asks where the case came from and says a
guard with no answer is a **correctness** finding, not a tidiness one — because what it's evidence
of is a cause nobody found.

### 2026-09-01 — A consistency pass over v2

Seventeen files written over several sessions, never once read side by side. Six commits, each one
finding below.

#### The three lines were sometimes five, sometimes a different three

`common/CLAUDE.md` and `GLOSSARY.md` fixed the opening block at `Skills:/Rules:/Context:`.
`task-investigate` asked for five lines and dropped `Context:`; `task-plan` asked for three but
also dropped `Context:`. So SETUP.md's install check — *"the rules loaded if it opens with three
lines"* — failed against its own skills if your first command happened to be `/task-investigate`.

Made the three a **floor** rather than a fixed set, since the extra lines the stages ask for are
genuinely useful and the alternative is deleting them. `Context:` is now in all three blocks, and
the two skills say "the three lines, plus" so it reads as an addition rather than a competing spec.

#### One triage, two vocabularies

`task-investigate` sorted open questions into BLOCKER / ASSUMPTION / PROBE. `task-plan` sorted the
same three into "Hard blocker" / "Reasonable default exists" / "Probe" — while reading the
`findings.md` written in the first vocabulary and writing `plan.md` in the second. `task-learn` and
`rework` then read across both files.

Adopted `task-investigate`'s names, because it runs first and owns the file the words land in. Two
names for one bucket reads as two buckets.

#### Two assumption markers, one of them never read

`common/CLAUDE.md` defines `⚠️ Assumed: <what> because <why>`, and `rework` re-checks assumptions by
grepping for exactly that token — the step that catches an assumption which was safe under the old
requirement and isn't under the new one.

`task-plan` invented a second marker, `⚠️ Needs your input:`, for the same job. So every assumption
made at planning time was invisible to the one step that exists to re-examine it. Not a wording
problem: a grep that silently returns nothing.

`task-plan` now leads with `⚠️ Assumed:` and keeps the question as a second line, so one grep finds
every assumption in the ticket folder.

#### Three spellings of the diff base

`task-implement` Step 1 used `<base>..HEAD`, its Step 7 a bare `<base>`, and `task-review`
`<base>...HEAD`. Two dots and three dots are different operations — `...` is merge-base relative, so
on a branch that has had `main` merged into it the reviewer's diff hides changes the implementer's
diff showed. The reviewer is the one person who must see everything. Unified on `..HEAD`.

#### Instructions stated twice, collapsed toward the rules

`task-implement` restated the six-step diagnosis loop, the "one file per purpose" rule, and two
aphorisms about leftover code and reading the diff — all near-verbatim from `common/CLAUDE.md`.
`task-investigate` restated the `docs/ai/` reading list and the closed-question rule.

Cut every copy from the skill, never from the rule. The direction is the point: a skill leaning on
an always-on rule is safe because the rule is already loaded, whereas a rule reduced to a pointer
does nothing on the days the pointer is ignored. What stayed in the skills is what is genuinely
stage-specific — the two-attempts trigger at the point of use, the `Artifacts:` list, `scratch/`,
and where a diagnosis gets recorded.

`task-implement` is 15 lines shorter and `common/CLAUDE.md` unchanged in substance.

#### The inverse of the same problem

Deduplicating surfaced the opposite bug. `task-implement` and `task-review` each *enumerate* what
to read, and neither list included `docs/ai/` — and an enumeration reads as complete, so it
silently overrode the always-on rule that says to read it. Meanwhile `task-implement` Step 2 says
"write code that looks like the code around it", which is exactly what `PATTERNS.md` is for. Both
read lists now name it.

#### Odds and ends

`scope-creep` was in `task-learn`'s tag list and in SETUP.md's table but missing from `task-learn`'s
own explanation table — seven tags, six explained. `per-project/CLAUDE.md.template` told you not to
repeat the shared rules and then repeated one. `README.md` still argued that only some loose skills
need explicit triggers, which stopped being true when `rework` got one.

#### A size cap on the file that most needed one

`stacks/react.md` caps itself at 50 lines and the per-project template at 40, both for the same
stated reason: they load every turn and compete with the real work. `common/CLAUDE.md` loads on
every turn of *every* task, is the longest of the three, and had no cap — the two governed files
were the two small ones. Capped at 200, which is the honest current number rather than an
aspiration the file already breaks.

#### Microfrontend rules got their own stack file

Written for Module Federation, which decides which rules matter: apps share dependencies at runtime,
so a singleton or a global from one app surfaces as a bug in another. Style escape, `window`, test-id
and i18n-namespace collisions, shared-package import direction, and defaults on shared contracts so
whoever deploys last isn't broken by a required new field.

Pointed at from each **app's own** `CLAUDE.md` rather than `projects/CLAUDE.md`, because not every
app there is a microfrontend and these cost attention on the ones that aren't. They're rules and not
a skill because they apply when editing existing code, not only when creating it.

#### `stacks/react.md` filled in — and most of v1/scaffold deliberately left out

The file's own first rule is "could eslint check it instead?", and most of what v1/scaffold listed
can: `no-explicit-any`, `ban-ts-comment`, `no-nested-ternary`, `import/no-namespace`,
`no-restricted-imports` for lodash and moment, `no-console`, `react-hooks/*`, and the
`eslint-plugin-testing-library` rules covering `user-event` and screen queries. Those belong in each
app's lint config, where they can't be skimmed past, and were not copied here.

What landed is what tooling can't express: component vs hook vs plain function, server data kept
apart from UI state, every fetch rendering both a loading and an error state, the store shape, and
"a test must fail when the behavior breaks — if you can't say which line you'd break, it isn't
testing anything."

#### Both stack files now actually obey the 50-line cap they declare

`react.md` declared a 50-line cap and was 103 lines. Two thirds of it wasn't rules at all: 38 lines
of maintenance guidance addressed to me about how to add to the file, and a closing table restating
the layering test — with the same "Named exports only" example README already uses. All of it loading
on every turn of every React task, which is the exact cost the cap exists to prevent.

The guidance moved to SETUP.md under "Maintaining the stack files", where the rest of the
read-it-occasionally material already lives, and now covers both stack files instead of one. The
duplicate table is gone. The empty `<placeholder>` bullets for effects, accessibility and performance
are gone too — an unfilled placeholder that loads every turn is pure cost — replaced by one line
saying what's deliberately absent and why.

`react.md` is 50 lines and `microfrontend.md` 44.

#### `create`, replacing v1/scaffold

The problem with genericizing v1/scaffold is that stripping out the one app's names leaves "match the
local patterns" — which is precisely the instruction `rule-author` says not to write, because you
cannot tell from the result whether it was followed.

So convention discovery became an **output**, using the mechanism this repo already relies on. Before
any code: name the one model file being copied, then a fixed-row table giving the `file:line` each
convention was read from. Fixed rows so it can't be quietly trimmed to the two easy ones. `None` is
allowed only with the search that proved it — `grepped "useTranslation|i18n", 0 hits` can be checked,
"N/A" can't. Afterwards, a deviations list, where `None` is the expected answer.

**One model, never an average of two.** Averaging two patterns invents a third that exists nowhere.

The highest-value row is the one nobody would think to demand: *what else must be edited for this to
be reachable*. A file nothing imports is the most common way creating one goes wrong — the component
never added to `index.ts`, the route never registered, the locale key never added.

**No code templates.** v1/scaffold pasted four skeletons; those go stale and are the app-specific
content being removed in the first place. They become an Exemplars table in each app's
`PATTERNS.md` — kind of file → the real file here to copy — which `create` Step 1 reads. Pointing at
a file that has to keep working beats pasting a copy that doesn't.

Named `create` over `pattern-first` and `scaffold`. "Scaffold" means framework codegen — emit
boilerplate from a template — which is the opposite of the rule this skill enforces. `create`
collides with three siblings on the literal phrase ("create a plan", "create a skill", "create
tests"), handled the two ways `rule-author` prescribes: explicit "not for" clauses naming
`task-plan`, `rule-author` and `write-tests`, and the three-line header that already forces every
task to say which skills it picked *and rejected*.

It earns a file rather than lines inside `task-implement` because it contributes a procedure and a
required output that skill doesn't have, and because it fires on requests that never reach it —
"add a component for X", no ticket, no plan. `task-implement` Step 2's one-line rule stays and gains
a pointer, the same shape `why-this-exists` uses.

`task-plan` now names the model file for each step that creates one, since planning time is where a
wrong model is cheapest to correct. `task-review` gained the matching check, because a new file
matches no surrounding code and a convention breach in one is otherwise invisible.

#### `write-tests`, and the line between it and `failing-test-first`

v1's "identify all branches, conditions, and user-visible outcomes" is a claim, not an output. It
became a behavior table written before any test code, with a column for what is deliberately **not**
covered and why — because a behavior missing from the table entirely is a gap nobody sees, whereas
"not covered — layout only" is a decision someone can disagree with.

The other addition is a mutation check: before calling it done, break the line of source the main
assertion defends, watch it fail, restore it. Nothing else distinguishes a test from a decoration.
That check also exists in `task-review` §7, and **both stay** — same reasoning `task-review` already
uses for re-running the stash check itself: the reviewer must not take the author's word for it.

The boundary sits in `write-tests`'s description only, following the `task-review`/`rule-author`
precedent. `failing-test-first` is untouched, because "write tests for this component" doesn't match
its triggers while a bare "write tests" would otherwise swallow a bug fix. It owns *when* a test is
written and whether a red is real; `write-tests` owns what goes inside it.

#### The v1 example file was dropped, not rewritten

It contradicted three rules of the skill it illustrated: two tests asserting on Tailwind classes
under "don't test CSS", `should render correctly` under a rule demanding user-visible outcome names,
and two tests asserting only that a mock was called. A model copies the shape it sees before it obeys
the prose above it, so 143 lines of implicit instruction outweighed 15 lines of explicit rules.

Rewriting it generically doesn't work either, which was the deciding argument: a generic example has
to invent a fictional component, and a fictional convention is the exact thing both new skills exist
to prevent. `write-tests` Step 1 requires a real model test file from the repo being worked in
instead. Two four-line snippets survive inline, where the exact wording is the lesson — a good/bad
test name, and a mock assertion versus an outcome assertion.

#### One thing worth remembering about v1

The v1 files are CRLF, because this whole system targets a managed Windows environment. Adding the deprecation banners
with a text-mode rewrite silently converted 372 lines to LF and turned a 14-line change into a
whole-file diff. Prepend to those files in binary mode, or check `git diff --stat` against what you
actually changed.

### 2026-08-31 — Write only what the task needs

Two things kept recurring a week apart in the same session: code guarding against inputs that couldn't occur, and
code nested or dense enough to need a comment explaining itself. Checked v1's `scaffold` and `write-tests` first —
neither covers it, correctly, since it isn't an app-specific pattern and those files are project conventions.

Went in `common/CLAUDE.md`, not a new skill: per `rule-author`'s own test, this is something you'd want on *every*
task that writes code, not one task type you could name for it to fire on.

`task-review`'s "Left behind" checklist got a matching line, on the same reasoning `duplicates` is already called
out there instead of left to the generic "check the rules" item: a concrete, checkable line survives being skimmed
in a way a general instruction doesn't.

### 2026-08-31 — Finish the skill-trigger audit

The Aug 11 session started auditing whether each skill's trigger conditions were actually distinct, after getting
two overlaps wrong that day, and got cut off before finishing. Two gaps turned up on completing it.

`rework` never got a standalone trigger in `common/CLAUDE.md`, unlike the other three loose skills —
`why-this-exists`, `failing-test-first`, and `rule-author` all got one once description-matching alone turned out
not to be enough. `rework`'s own description says it can match a request directly, so it needed the same fix.

`task-review` and `rule-author` both claim "review this" — for different targets. `task-review` assumes an
application-code diff with a `task.md`/`plan.md` behind it; asked to review a `SKILL.md` or `CLAUDE.md` entry
instead, it has nothing to read. `task-review`'s description now says which is which.

### 2026-08-10 — v2

The whole of v2 was built in one session, before this repo existed, so its iteration history isn't in git. What
follows is the reasoning behind the decisions that were argued over. Everything from here on gets real commits.

#### Why five stages instead of two

The old flow had no step that read the real code before planning, and no step that captured anything afterwards.
`task-investigate` exists because plans were being written against imagined method behaviour. `task-learn` exists
because every session started from zero.

#### The rule that does the most work

Every claim about existing code carries the file and line. Not because citations are nice, but because a claim
read from the code and a claim guessed from a method name look identical without one. This is the only mechanism
that makes shallow reading *visible*.

Everything else follows the same shape: turn an instruction you can't check into an output you can.

#### Rules layered by scope, not by topic

`common/` for how to work anywhere, `stacks/` for one kind of project, per-repo for one repo. The test: if you can't
state it without naming a specific project, it belongs one layer down.

#### Skills vs rules, and the hybrid

A rule loads every turn; a skill loads when the task matches its description. Most things people write as skills
should be rules and vice versa.

`why-this-exists` is a third case: it fires *mid-task*, the moment something is about to be deleted, and nothing in
the original request predicts that. Description-matching has nothing to match on. So the always-on rule carries the
trigger and the cheapest first check, and the skill carries the rest.

That gave a general shape worth reusing: **an always-on rule should never be only a pointer.** Give it an action
that stands alone, then point at the skill for depth. Otherwise it does nothing on the days the pointer is ignored.

#### Default to keep, not delete

When the agent can't work out why code exists, it keeps it and asks. That occasionally leaves genuinely dead code
around — the right trade, because a stale line costs almost nothing and a resurrected bug costs a day and reaches
production first.

The tie-breaker against the cleanup rule: the diff decides. Code added since the plan's base commit is the agent's
own and gets deleted without ceremony. Only pre-existing code gets the benefit of the doubt. Without that split,
the cautious rule would have protected the agent's own abandoned attempts.

#### Files, not conversation — but not per stage

State lives in files so a compaction or crash costs nothing. That was initially mistaken for "one chat per stage",
which is wrong: staying in one session keeps the reasoning behind decisions, which never reaches the files.

`task-review` is the one real exception, and not for context reasons. A model reviewing code it just wrote treats
its own reasoning as evidence. More context makes that worse.

#### Review findings need a decision, not just a fix

Each finding gets marked fix now, backlog, or won't fix — the last one **with a reason**, recorded. Without that
bucket, every disagreement evaporates when the chat closes and the same finding returns next review, which is how
people learn to stop reading review output.

A "won't fix" with a reason is usually a `GOTCHAS.md` entry: a thing that looks wrong and isn't.
