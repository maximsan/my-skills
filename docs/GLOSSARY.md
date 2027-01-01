# Glossary

The terms the rules, the skills, the `claude-rules` tool and these docs use in their own sense, in plain words. Terms
are grouped by where you'll meet them. General terms, such as git, npm or PowerShell, are left to their own docs.
What the tool's output means is in the [user guide](../task-flow/docs/user-guide.md#how-every-command-works).

Jump to:
- [Rules and skills](#rules-and-skills)
- [The skills repo's files](#the-skills-repos-files)
- [Claude Code](#claude-code)
- [Git](#git)
- [The tool's own words](#the-tools-own-words)
- [The task flow](#the-task-flow): its words, its files and folders, and Windows
- [devkit](#devkit)

---

## Rules and skills

**owner** — the person these rules serve.

**shared set** — the instructions, skills, hooks and tooling, which are reused by every project.

**agent-wide item** — a part of the shared set that every agent reads on its own, so a project needs no change. For
example: the instructions, skills and agent hooks.

**project item** — a part of the shared set that a project adds itself, as an npm package, a reusable workflow or a
file. For example: a shared lint config.

**package skill** — a skill from someone else's package, such as Matt Pocock's skills, installed as it is and never
edited. The owner's own skills live in `skills/`.

**devkit** — the owner's command-line tool, run in a folder that holds repos. It pulls every repo, deletes
`node_modules`, frees disk space and updates npm access tokens. It also holds the measurements the `disk-audit` skill runs.
It lives in `devkit/`; its own words are under [devkit](#devkit).

**changeset** — a short Markdown file in `.changeset/` that describes one change. `pnpm changeset` writes it, and it
becomes one dated entry in `CHANGELOG.md`.

**agent hook** — a script an agent runs before or after one of its actions. For example: the review gate before a
push. A git hook is a different thing. See also **hook**, below.

**gate** — an agent hook that blocks a command until a rule is met. For example, review-gate blocks a push until the
branch is reviewed.

**command policy** — a rule for whether an agent may run a command, must ask first, or never runs it. For example: ask
before `git push`.

**agent** — an AI coding tool that loads these rules, such as Claude Code, Codex, OpenCode or Cursor.

**file path and line number** — e.g. `src/auth/useLogin.ts:34`. Points at one exact line in one exact file. Claude
has to give one whenever it says something about your code, so you can click and check instead of taking its word.

**made-up example names** — `useLogin`, `ORD-123`, `my-app`, `src/auth/`. Placeholders, like `foo` in a tutorial.
Replace them with your real names. They're not real things you're supposed to recognize.

**"done when"** — how you'll know a step is finished, written so it can actually be checked. "Done when the endpoint
returns 201 with an order id" — not "done when the endpoint works".

**probe** — running something small to answer a question, instead of guessing or asking. One log line, one query,
one test. Always comes with what each possible result would mean.

**pivot checkpoint** — the three lines Claude writes whenever it changes direction: `↪ Pivot:` from what to what and
why, then what's still true, what's now wrong, and where it starts from. So a change of approach is a written decision
with a restart point, not a drift you notice an hour later.

**ledger** — `debug.md`, kept by the `debug` skill: in the task folder in the task flow, and in
`<git dir>/debug/<short-name>/` everywhere else. The symptom, each suspected cause and whether
it's ruled out, and each check with the few log lines that decided it. Claude re-reads it before every reply while
debugging, which is what stops it forgetting what it found two questions ago.

**debug tag** — a marker like `[DBG C3]` at the start of every temporary log line. It makes the output filterable
with one grep, and proves the logging is all gone afterwards with another.

**model file** — the existing file a new one is copied from. Named before any code gets written, so "match the local
style" becomes something you can check rather than something Claude can claim.

**skill** — instructions for one kind of task, saved as a folder in the skills repo: in `skills/`, or in the
task flow's folder for the task skills. You can type `/debug` to use it, or Claude can pick it itself based on its
description.

**trigger phrase** — a quoted phrase in a skill's description that tells Claude when to load the skill, e.g.
"debug this" in `debug`. One phrase per case the skill covers.

**rule** — an instruction that applies to every task, kept in `CLAUDE.md`, `CLAUDE.local.md` or a file they import.
The difference from a skill: a rule is always loaded, a skill only loads when it's relevant.

**frontmatter** — the block at the very top of a skill file between two `---` lines. Holds the skill's name and the
description that decides when it loads.

**the three lines at the start** — `Skills:` / `Rules:` / `Context:`, which Claude prints before doing any work.
They're a floor, not a fixed set: some skills ask for more lines, never fewer. They're there because a step you have
to report is a step you actually do.

---

## The skills repo's files

**skills repo** — maximsan/my-skills. It holds the shared rules, the skills, the setup for every agent and project,
and the `claude-rules` tool. There's one copy of each rule and skill in it. Every app points at it.
_Avoid_: this repo.

**common rules** — `rules/common.md` in the skills repo. How an agent should work on every task, on every machine: read the code
before describing it, write plainly, and so on.

**workflow rules** — One file per way of running a task. `rules/workflows/github-flow.md` holds branches and pull
requests. The task flow keeps its own file in `task-flow/`; see [The task flow](#the-task-flow). `setup` joins one of
them into the instruction file.

**instruction file** — `generated/AGENTS.md` in the skills repo: the common rules joined with one file of workflow rules.
`claude-rules setup` builds it, and Claude Code's own file for global instructions leads to it. On a Mac, Codex's and
OpenCode's do too. Git ignores it. A rule changed in `rules/` reaches the agents when `setup` runs again.

**stack rules** — Files in `rules/` next to the common rules, one per technology: `react.md`,
`typescript.md`, `microfrontend.md`. They only matter for apps that use that technology, so each app loads only the
ones it needs.

**personal lint config** — Your own ESLint rules, in `eslint.config.mjs` at the top of the skills repo. When
`review-and-fix` reviews a repo that doesn't lint JavaScript, it checks that repo's changed JavaScript files with these
rules. The file mixes general rules with rules for the skills repo alone. The plan is to publish the general rules as a
package that `review-and-fix` suggests to other repos: see
[Publish the shared lint rules as a package](https://github.com/maximsan/my-skills/issues/79).

**dotfiles** — The shell settings, the git settings and the global git hooks in `dotfiles/`. Each is linked into the
home folder, where programs read it. The folder also holds the Brewfile: the programs installed on the Mac, as
`brew bundle dump` lists them. See [its README](../dotfiles/README.md).

**temporary file, `.claude-rules-tmp`** — When the tool writes a file, it writes the new text to a temporary file first,
then swaps it in by renaming it. The real file is always either the old version or the new one, never half written. If
anything fails, the temporary file is deleted. If the run is killed, the file stays until the
next write to the same place.

---

## Claude Code

**`@` import** — A line in a rules file that starts with `@`, followed by a file's path, e.g.
`@<projects folder>/<this repo>/rules/react.md`. It tells Claude to read that file too. This is how one copy of the
rules can be used by every app. The tool always writes these with forward slashes (`/`), which Claude understands on
Windows too.

**import approval question** — The first time you start Claude in an app, Claude asks whether to allow `@` imports that
point outside that app's folder. The imports of an app's stack rules do, since they point into the skills repo. Choose
**Yes**. If you choose No, Claude doesn't read the stack rules in that app, and only `claude-rules doctor` tells you.

**hook** — A command Claude Code runs on its own at a set moment, such as after every file edit. For example,
the **bug-fix reminder** runs on each message you send.

**`.claude.json`** — Claude Code's own settings file, at `~/.claude.json`. Among other things, it remembers
your answer to the import approval question for each folder.

---

## Git

**`.git/info/exclude`, the private ignore file** — A second ignore list, inside the `.git` folder. It works exactly like
`.gitignore`, but it isn't committed, so it only applies to your copy of the repo. `add-app` adds its lines here,
under a comment saying what they're for: `CLAUDE.local.md`, `docs/ai/` and each skill link. That's why `git status`
doesn't show your notes.

**global git config, global ignore file** — Settings that apply to every repository on your computer. They live in your
home folder. The global ignore file is one of them, set with `core.excludesFile`. The tool never changes either. The old
manual setup used them, and `doctor` points out what it left behind.

**`core.excludesFile`** — The global git setting that names the global ignore file. The old manual setup set it and put
`CLAUDE.md` in that file. That hid every committed `CLAUDE.md` from you, in every repo.

**un-ignore rule, `!name`** — A line in an ignore file that starts with `!`, like `!CLAUDE.local.md`. It means "don't
ignore this after all", and it wins over an earlier ignore line. If an app's `.gitignore` has one for your notes,
`add-app` stops and says so.

**worktree** — A second working folder for the same repository, sharing one history. The tool handles them: its lines go
in the private ignore file that every worktree of that repo shares.

**push checks** — What runs before each push, as a `pre-push` git hook: `pnpm check` on this computer, then the tests
of each pushed commit on Linux in Docker. A failure stops the push.

---

## The tool's own words

**`claude-rules`** — This tool. It sets up the rules and skills on your computer and in each app, and checks both.

**core** — The shared code in `cli/` that runs every command on Mac, Windows and Linux.

**machine setup** — The `setup` and `doctor` commands, in `cli/machine-setup/`, which set up and check a computer.

**command** — One job the tool does: `setup`, `add-app`, `new-task` or `doctor`. Type `claude-rules` followed by the command's name.

**`setup`** — The command you run once per computer, and again after a rule changes. On a Mac, it gives Claude Code,
Codex and OpenCode the rules and the skills. On every computer, it asks whether to turn on the task flow. What it does:
[user guide](../task-flow/docs/user-guide.md#setup-once-per-computer).

**`add-app`** — The command you run once per app, with the task flow on. What it does: [user guide](../task-flow/docs/user-guide.md#add-app-once-per-app).

**`doctor`** — The command that checks Node, git and the `claude-rules` command. With the task
flow on, it also checks what `setup` and `add-app` did for it. It changes nothing. What it checks:
[user guide](../task-flow/docs/user-guide.md#doctor-check-everything).

**menu** — What you get when you type `claude-rules` with no command: a list of the commands, picked with the arrow
keys and Enter. The status line at the top says where you are, and the list opens on the suggested next command.

**pick list** — A question answered by moving through a list with the arrow keys, such as the menu or "Stack rules:".
Where the terminal can't send single key presses, it prints numbers to type instead.

**follow-up** — After `setup` turns on the task flow, the tool offers to go straight on to `add-app`.

**stack, detection** — A stack is a technology an app uses, such as React. Detection is the tool working out the stacks
from the app's files: "React — react in package.json".

**step** (setup tool) — One piece of work in a command, like "Keep your notes out of git". Each step first checks whether
it's needed, then does the work if you agree. Not a step of a task's `plan.md`.

**check** — The part of a step that only looks. It never changes anything, and the tool enforces that.

**the six stages** — The order every command follows:

1. what it does and may change
2. looking around
3. questions
4. the plan
5. "Go ahead?", then the work
6. the recap

**Looking around** — The second stage: what the tool found, before asking anything.

**finding** — One line under "Looking around", e.g. `✔ It's a git repository`.

**plan** (setup tool) — The fourth stage. It shows each step, and what it will do, or `already done`, `skipped` or
`can't do`. Not the task's `plan.md`, which `task-plan` writes.

**recap** — The last stage. Each step's line already said how it went, so the recap lists only the steps that still
need you, then a count like "All 2 done" or "1 done, 1 failed", then one `Next:` line.

**Next:** — The single most useful thing to do after this command. After a failure it's replaced by "Fix the ✖ lines
above, then run the same command again."

**"No file this tool wrote is half-written"** — What the tool says when you stop it after the work has started.
You can run the same command again. Each file the tool writes is either the old version or the new one: see
**temporary file**, under [The skills repo's files](#the-skills-repos-files).
A package skill is written by its own installer, which can leave part of a skill when it's stopped. See the
[user guide](../task-flow/docs/user-guide.md#stopping-and-running-again).

---

## The task flow

The words of the optional task flow. Its paths are written with forward slashes, which work on Windows too.

**task flow** — the optional way of working with one task folder per ticket, filled by the five `task-` skills in
order: investigate, plan, implement, review, learn. It is off on the Macs. Its rules, skills, templates, guides and
its part of the `claude-rules` tool live in `task-flow/`. `claude-rules setup` asks on every run whether to turn it
on.
_Avoid_: w365 workflow, ticket-folder workflow.

**task skill** — one of the skills a task goes through in order: `task-investigate`, `task-plan`, `task-implement`,
`task-review`, `task-learn`.
_Avoid_: stage, which means one of the six stages every setup-tool command goes through (see **the six stages**,
under [The tool's own words](#the-tools-own-words)).

**shared skill file** — a file in `task-flow/skills/shared/` that two or more task skills read, e.g. `leftovers.md`. No skill
owns it.

**bug-fix reminder** — a line Claude Code adds to Claude's context when your message mentions a bug, telling it to
load `failing-test-first`. It is a hook in your personal Claude Code settings. `setup` adds it when you turn on the task flow. It works in the
projects folder and in your apps, but not in the skills repo.

**scratch folder** — `investigations/<app>/<TICKET>/scratch/`, in the projects folder. Where throwaway and
experimental work goes. It's outside every repo, so abandoned experiments can't end up in your commits by accident.

### Its files and folders

**projects folder** — The folder that holds all your apps, e.g. `C:/Users/me/projects`. The skills repo must sit inside
it. The tool always treats the folder the skills repo is in as the projects folder.

**app** — One of your work projects inside the projects folder, e.g. `projects/web-shop`. Each app is its own git
repository.

**`projects/CLAUDE.md`** — A file in the projects folder, above every app. Claude reads it whenever you work in any app
below it. An older `setup` loaded the rules from it, with two `@` lines. `setup` now takes those lines out, because
Claude reads the rules from `~/.claude/CLAUDE.md`, the file for every repo on the computer. Anything else in it is yours.

**skill links** — `<app>/.claude/skills/<name>`, one for each skill in each app, e.g. `.claude/skills/debug`. Each
link leads to that skill's folder in the skills repo, in `task-flow/skills/` or `skills/`. So every app uses the same
single copy. On Windows, each link is a junction (see [Windows](#windows)). `task-flow/skills/shared` gets a link too,
because the task skills read their shared files through `../shared/`. Each link is listed in the app's
`.git/info/exclude`, so git never commits it. A skill the app has of its own, with the same name, is left alone. They're for Claude started inside the app. For
Claude started in the projects folder, `setup` makes the same links, one per skill, in `projects/.claude/skills/`.

**the app's `CLAUDE.md`** — An app's own `CLAUDE.md`, if it has one. It's usually committed in the app's repo.
The tool never changes it.
_Avoid_: the team's `CLAUDE.md`.

**`CLAUDE.local.md`, your notes** — Your personal notes about one app, in the app's top folder, next to the app's
`CLAUDE.md`. Claude reads both, this one second. It holds the app's facts: build and test commands, the folder layout,
the traps. It also holds the `@` lines for the stack rules this app needs. Git never commits it, because the tool lists
it in `.git/info/exclude`.

**template, `CLAUDE.local.md.template`** — The starting text for every `CLAUDE.local.md`, in `task-flow/templates/`.
The tool copies it and fills in what it can find.

**placeholder** — A gap in the template, written in angle brackets, like `<build>` or `<folder>`. The tool fills some
from the app's `package.json`. Claude fills the rest from the repo on its first task in the app, and asks you to
check them.

**marker line** — The first line of every notes file the tool writes: `<!-- claude-rules: app-notes -->`. It lets the
tool recognise its own files. Claude ignores it, because it's an HTML comment.

**`docs/ai/`** — A folder in each app for lasting notes that Claude builds up over time, mostly in `NOTES.md`. It's kept
out of git, like your notes.

**`NOTES.md` and Exemplars** — `docs/ai/NOTES.md` holds notes that stop the next session going wrong. Its first table,
**Exemplars**, says which existing file to copy for each kind of new file: "for a new component, copy
`src/components/EmptyState.tsx`". The `create` skill reads it first.

**`investigations/`** — A folder in the projects folder, with one sub-folder per app and one per ticket inside it, e.g.
`investigations/web-shop/ORD-123/`. It holds the task, the plan and the findings. It's outside every repo.

**task folder** — `investigations/<app>/<TICKET>/` in the projects folder, one per ticket. It holds `task.md`,
`findings.md`, `plan.md`, `progress.md`, `debug.md`, `review.md` and `scratch/`. Every skill writes its task files
here, never inside the app.

**`.git/claude-rules-backups/`** — Where the tool puts a copy of a file before it changes it, when that file is inside
an app. It sits in the hidden `.git` folder, so the backup can never be committed. Each backup's name ends with the date
and time it was made, e.g. `CLAUDE.local.md.2026-09-25T21-32-19-382Z.bak` (the date, then the time down to the
thousandth of a second, in UTC), so a backup never replaces an earlier one.

**`.bak` file** — A backup copy, made before a file is changed. Outside a git repo (for `~/.claude/CLAUDE.md`, for
example), it sits next to the file: `CLAUDE.md.bak`.

**`AGENTS.md`** — A rules file several AI coding tools read. By default, Claude Code reads it only when there's no
`CLAUDE.md` or `CLAUDE.local.md` in the folder or any folder above it. An app added with `add-app` has a
`CLAUDE.local.md`, so Claude won't read that app's `AGENTS.md`. On a Mac, `setup` changes a Claude Code setting, so
Claude reads both files. `add-app` says which applies, and leaves the file alone.

**the task flow's workflow rules** — `task-flow/rules/task-flow.md`. They hold task folders and the task skills.
`claude-rules setup` joins them into the instruction file when you turn the task flow on.

### Windows

**Managed Windows environment** — A Windows computer configured by an organization. Its policies and available
tools can differ from those on a personal computer.

**Windows PowerShell 5.1** — The PowerShell version that comes with Windows. It behaves differently from newer versions
in a few places. For example, `Remove-Item` on a junction can delete what's inside the real folder.

**`Remove-Item`** — PowerShell's delete command. Don't use it on a skill link: see `cmd /c rmdir`.

**`cmd /c rmdir "<folder>"`** — Runs one command of the older Windows command language (`cmd`). `rmdir` on a junction
removes only the link, never what it points to. That's the safe way to remove a skill link.

**junction** — A Windows shortcut that makes one folder appear inside another. Each skill link is one. Deleting the
junction the right way leaves the real folder untouched. Unlike other kinds of link, creating one needs no administrator
rights. It's created with `mklink /J`.

**path with a space** — A folder path containing a space, e.g. `C:/Users/First Last/projects`. It isn't yet known
whether Claude loads `@` imports from such a path, so the tool warns when it finds one.

## devkit

The words of [devkit](#rules-and-skills), the command-line tool in `devkit/`.

**repo folder** — a folder inside one of your repos that a devkit command may delete, such as `node_modules` or
`dist`. Temp-folder entries are not repo folders.

**run context** — where a devkit command takes its surroundings from: its command name, the folder it runs in, the
home, state and temp folders, where output and the progress line go, whether a person can answer, and how a
confirmation and a pick from a list are answered. A real run takes them from the process; tests pass their own.

**platform rules** — how paths, protected folders, the temp folder and child environments work on one operating
system. Real runs use the rules of the machine they run on; tests can use another system's rules.

**temp entry** — a file or folder directly inside the temp folder. `devclean` keeps or deletes it as a whole, judged
by the newest file in it. Example: `/tmp/build-123/` is a temp entry, `/tmp/build-123/cache.bin` is not.
