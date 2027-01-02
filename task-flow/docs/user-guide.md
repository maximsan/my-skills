# Using `claude-rules`

`claude-rules` sets up the shared rules and skills from this repo, and starts your tasks in the
[task flow](../../docs/GLOSSARY.md#the-task-flow):
- **once per computer** (`setup`): on a Mac, gives Claude Code, Codex and OpenCode the rules and skills. On every
  computer, asks whether to turn on the task flow, and sets it up if you do
- **once per app** (`add-app`): creates your notes file for that app, links the skills into it, and keeps both out of
  the app's git
- **once per ticket** (`new-task`): creates the ticket's folder and its `task.md`

A fourth command, `doctor`, checks the tools and the task flow, and changes nothing.

It always tells you what it's going to change, and asks before changing anything. Any word here you don't know is in
the [glossary](../../docs/GLOSSARY.md).

Contents:
- [Installing](#installing)
- [The menu](#the-menu)
- [`setup`: once per computer](#setup-once-per-computer)
- [`add-app`: once per app](#add-app-once-per-app)
- [`new-task`: once per ticket](#new-task-once-per-ticket)
- [`doctor`: check everything](#doctor-check-everything)
- [How every command works](#how-every-command-works)
- [Flags](#flags)
- [Stopping, and running again](#stopping-and-running-again)
- [What the tool never does](#what-the-tool-never-does)

---

## Installing

- [Getting started](SETUP.md) covers installing and updating the tool.
- [When something doesn't work](TROUBLESHOOTING.md) covers what each error message means, and removing the
  tool.

This guide covers using the tool once it's installed.

---

## The menu

Type `claude-rules` with nothing after it:

```
Claude rules & skills — setup
Status: the task flow is off. claude-rules setup asks whether to turn it on.

What next?
  Up/Down move  Enter choose  Esc stop
> Set up this computer     Do this first, and again after a rule changes. On a Mac, gives Claude
                           Code, Codex and OpenCode the rules and skills. Asks whether to turn on
                           the task flow, which adds its own rules, skills and bug-fix reminder.
                           Doesn't touch your apps or your git settings.
  Check everything works
  Add an app
  Start a task
  Help
  Quit
```

- Move with the Up and Down arrows, and press Enter.
- The status line says whether the task flow is on, and how many apps are added.
- The list opens on the suggested next step, so Enter on its own takes it. Once an app is added, that's **Start a
  task**. While the task flow is off, nothing is suggested, and the list opens on **Set up this computer**.
- The text beside the highlighted entry says what it does. In a narrow terminal, it goes under the list.
- **Help** shows the help and leaves, like `claude-rules --help`. **Quit** or Esc leaves too.

Some terminals can't send single key presses. There, the same list is printed with a number in front of each entry,
and `h` and `q` in front of Help and Quit. Type one and press Enter; Enter on its own takes the number in brackets.

Each menu entry runs a command you could type yourself:

- **Set up this computer** runs `claude-rules setup`.
- **Check everything works** runs `claude-rules doctor`.
- **Add an app** runs `claude-rules add-app`.
- **Start a task** runs `claude-rules new-task`.

---

## `setup`: once per computer

```powershell
claude-rules setup
```

First it asks **"Turn on the task flow?"**, on every run. The question has no default: type `y` or `n`. Run `setup`
again after a rule changes: the agents read a copy of the rules, and `setup` builds it again. If the task flow is on,
answer `y` again. What a no does is under "If you answer no" below.

**On a Mac, whatever you answer,** it:

1. Joins `rules/common.md` with one workflow file into `generated/AGENTS.md` in this repo. The workflow file is
   `rules/workflows/github-flow.md`, or `task-flow/rules/task-flow.md` with the task flow on.
2. Links that file as `~/.claude/CLAUDE.md`, `~/.codex/AGENTS.md` and `~/.config/opencode/AGENTS.md`. Claude Code,
   Codex and OpenCode then follow the same rules.
3. Changes two of Claude Code's settings, in `~/.claude/settings.json`. Claude Code reads a project's `AGENTS.md` beside
   its `CLAUDE.md`, and loads the `frontend-design` skill on its own.
4. Links each skill in `skills/` into `~/.agents/skills/`, which Codex and OpenCode read, and into `~/.claude/skills/`.
   With the task flow on, its skills are linked there too.
5. Turns off the `~/.agents/skills/` copy of `skill-creator` in `~/.codex/config.toml`, because Codex has its own.
6. Installs the missing package skills, which are skills from other people's repos, with `npx skills add`. The list is in
   [`package-skills.mjs`](../../cli/machine-setup/package-skills.mjs). A skill you already have is never updated.

**With the task flow on, on any computer,** it:

1. Joins the common rules and the task flow's rules into `generated/AGENTS.md`, and makes `~/.claude/CLAUDE.md` lead to
   it. On Mac and Linux that's a link. On Windows it's one line at the top of the file, because a file link there needs
   administrator rights or Developer Mode:

   ```
   @C:/Users/me/projects/<this repo>/generated/AGENTS.md
   ```

2. Links each skill into `projects/.claude/skills`, one link per skill, for Claude started in the projects folder.
   The task skills and their shared files come from `task-flow/skills/` in this repo, and the other skills from
   `skills/`. An app that is its own git repo never reads these links, so `add-app` also links each skill into the
   app, for Claude started there.
3. Adds the **bug-fix reminder** to your personal Claude Code settings, `~/.claude/settings.json`.
   When a message you send mentions a bug, the reminder tells Claude to load `failing-test-first` and show the
   failing test before the fix. It only reminds, and never blocks. The words that trigger it are "bug", "bugs",
   "broken", "regression", "crash", "crashes", "doesn't work", "does not work" and "not working". It works when
   Claude starts in the projects folder or in an app, but not in this repo. You don't see the reminder in the chat;
   Claude does.
4. Installs two package skills that the skills here load, `tdd` and `writing-for-agents`, if you don't have them.

**If you answer no:**
- **On Windows or Linux,** nothing changes. A task flow turned on earlier stays on, but a changed rule doesn't reach
  Claude.
- **On a Mac,** the GitHub workflow's rules take the place of the task flow's. `setup` never removes a skill link or the
  bug-fix reminder, so those from an earlier yes stay.

**What stops it, before any question:**
- git is missing, or, on a Mac, older than 2.54;
- on a Mac, `gh`, GitHub's command-line tool, is missing or signed out;
- this copy of the repo is a git worktree. Every agent would lose its rules when the worktree is deleted. `--dry-run`
  still works there.

**What it may change:** the files above, and `~/.agents/.skill-lock.json`, where the installer records what it installed.
`setup` lists them all before the first question. It changes no file that git tracks, and none of your git settings.

**What it asks:**
- **"Turn on the task flow?"**, every time. The other questions come only after a yes.
- **"Your apps live in C:/Users/me/projects?"** This is a last check that the repo is in the right place. If you
  answer no, it stops and explains, and nothing is changed. While the task flow is on, it isn't asked again.
- **"Replace it with a link to this repo's skills?"** This is only asked if `projects/.claude/skills` is already a
  link that points somewhere else. A yes removes that link, then makes one link per skill. The default is no.
- **"Go ahead?"**, after showing the plan.
- **"Add an app now?"**, at the end, if everything worked and an app isn't added yet. After each app, `add-app`
  offers the next one.

**What it's careful about:**
- A file it replaces or changes is copied first, beside itself, such as `~/.claude/CLAUDE.md.bak`. A replaced link isn't
  copied: the plan says where it led, and what it led to stays.
- On Mac and Linux, `~/.claude/CLAUDE.md` is afterwards a link to `generated/AGENTS.md`. The text you had there no longer
  loads; it is in the backup. **Don't write new rules into the linked file.** The next `setup` builds it again, and keeps
  your text only in a backup beside it, which no agent reads. The first backup is `generated/AGENTS.md.bak`. Later ones
  have the date and time in their names. Change the files in `rules/` instead.
- A real folder in `~/.agents/skills/` or `~/.claude/skills/` with the name of one of this repo's skills is left alone.
  The plan names it, and says what to compare it with. The other steps still run.
- The installer deletes a folder that is in a package skill's place. So when you have a folder of your own there,
  `setup` doesn't install that skill. The plan names the folder.
- A link of your own in a package skill's place is replaced. The plan says where it led, and that folder stays.
- A package skill that is installed, but has no link for Claude Code, gets the link. It isn't installed again.
- A settings file that is a link stays a link. The file it leads to gets the change.
- A failed skill install doesn't stop the other steps. Its `Fix:` line gives the command to run yourself.
- An older `setup` loaded the rules with two `@` lines in `projects/CLAUDE.md`. `setup` takes those two lines out, so the
  rules don't load twice, and keeps the rest of that file. On Windows, it takes the same lines out of
  `~/.claude/CLAUDE.md`, where they are when you set up by hand. The lines stay while something blocks the instruction file.
- If `projects/.claude/skills` is a real folder with files in it, `setup` never deletes it, because it may hold your
  own skills. It adds its links beside them, and leaves alone any of yours with the same name as one of ours.
- If `projects/.claude/skills` is one link to this repo's skills folder, as `setup` made it before the skills lived in
  two folders, `setup` replaces that link with one link per skill. Removing a link deletes nothing it points at.

In `settings.json`, only the entries above are added or updated. On a Mac, `frontend-design`'s line is also removed from
`skillOverrides`, which had stopped Claude Code from loading that skill on its own. Your other settings and hooks stay, and so do any
fields you add to the reminder's own entry. If the file isn't valid JSON in the shape Claude Code uses, `setup` leaves
it exactly as it is and tells you. The same goes for Codex's `config.toml`: `setup` only ever adds lines at its end, and
leaves a file it can't read safely.

**A normal run on Linux with the task flow on, shortened:**

```
Set up this computer
  May change: ~/projects/<this repo>/generated/AGENTS.md, ~/.claude/CLAUDE.md, ~/.agents/skills,
  ~/.agents/.skill-lock.json, ~/.claude/skills, projects/CLAUDE.md, projects/.claude/skills,
  ~/.claude/settings.json. Nothing else.

Looking around
  ✔ Node 26.13.1 and git 2.44.0 found
  ✔ This repo is at ~/projects/<this repo>
  · Found 2 app folders next to it: admin, web-shop

Turn on the task flow? [y/n] y
Your apps live in ~/projects? [Y/n]

Plan
  1  Instruction file in ~/projects/<this repo>/generated/AGENTS.md — join rules/common.md and
     task-flow/rules/task-flow.md into it
  2  Claude Code's rules in ~/.claude/CLAUDE.md — link it to ~/projects/<this repo>/generated/AGENTS.md
  3  Skill links in projects/.claude/skills/ — link create, debug, design-preferences, …
  4  Bug-fix reminder in ~/.claude/settings.json — add the reminder, which runs on each message, in the projects
     folder and your apps
  5  Skills from mattpocock/skills for Claude Code, Codex, OpenCode — install tdd, writing-for-agents

Go ahead? [Y/n]

  ✔ Instruction file in ~/projects/<this repo>/generated/AGENTS.md
  ✔ Claude Code's rules in ~/.claude/CLAUDE.md — linked
  ✔ Skill links in projects/.claude/skills/ — linked (18 skills)
  ✔ Bug-fix reminder in ~/.claude/settings.json — created
  ✔ Skills from mattpocock/skills for Claude Code, Codex, OpenCode — 4.0s

All 5 done.

Next: add your first app: claude-rules add-app

Add an app now? [Y/n]
```

Paths in messages start from your home folder, `~`. On Windows that's `C:/Users/<you>`.

---

## `add-app`: once per app

```powershell
claude-rules add-app web-shop
```

**Which app:**
- The name after `add-app`, e.g. `web-shop`. Or a path, e.g. `add-app C:/Users/me/projects/web-shop`.
- With no name: the app whose folder you're in. If you're not in one, you pick it from a list. The list opens on the
  first app not added yet.

**What it does:**
1. Creates `docs/ai/` in the app. Task folders aren't per app: they go in the projects folder, in
   `investigations/<app>/<TICKET>/`.
2. Creates your notes file, `CLAUDE.local.md`, from the template. It fills in:
   - the app's name
   - the rule lines for the stacks it detects, e.g. React from `react` in `package.json`
   - the commands it finds in `package.json`, such as `npm run build` and `npm test`
3. Links each skill into the app, one link per skill: `.claude/skills/debug` points at this repo's `skills/debug`,
   `.claude/skills/task-plan` at `task-flow/skills/task-plan`, and so on. `task-flow/skills/shared` gets a link too,
   because the task skills read their shared files from there. There's still one copy of each skill, in this repo.
4. Keeps all of these out of git: it adds them to the repo's private ignore file, `.git/info/exclude`.
5. Asks git to confirm they really are ignored.

**What it may change:** only the app's `CLAUDE.local.md`, `docs/ai/`, the skill links in
`.claude/skills/`, and `.git/info/exclude`. It may also save backups in `.git/claude-rules-backups/`.

It never changes:
- the app's `CLAUDE.md`
- the rest of `.claude/`, including the app's own skills
- `AGENTS.md`
- `.gitignore`
- any file git tracks

**What it asks:**
- **"Stack rules:"**, a list of every stack with the ones it detected already marked. The lines under the list say
  why a stack was detected. Space marks or unmarks the highlighted stack, `a` marks all or none, and Enter accepts.
  None is a valid answer. For an app that's already added, it isn't asked again: the app keeps the stacks in its
  `CLAUDE.local.md`. To change them, edit that file.
- **"Go ahead?"**, after showing the plan.
- **"Add another app? 9 left."**, at the end, while any app isn't added yet. Yes runs `add-app` again, and you pick
  the next app.

**Why your notes don't show in `git status`:** see
[How it works](HOW-IT-WORKS.md#why-your-notes-dont-show-in-git-status).

**What's left in your notes:** at the end, `add-app` lists the parts of `CLAUDE.local.md` it couldn't fill in:

```
Still empty in CLAUDE.local.md. Claude fills these in on its first task in web-shop, then asks you to check:
  - Commands
  - Where things are (<folder>, <what's in it>)
  - Things people get wrong here
```

You don't write them yourself. On its first task in the app, Claude:
- works each one out from the repo, and runs each command once to check it;
- proposes the Exemplars: which existing file to copy for each kind of new file;
- shows you what it wrote, and waits for your approval before its first edit.

**The first time Claude starts in an app with stack rules, choose Yes when it asks about imports.** Those imports are
the app's stack rules, such as `react.md`.
`doctor` tells you if you chose No.

**Special cases it handles for you:**

| If the app… | `add-app`… |
|---|---|
| already has your `CLAUDE.local.md` | adds only the missing rule lines, and keeps everything you wrote. A backup goes to `.git/claude-rules-backups/` first. |
| has its own `CLAUDE.md` with a Commands section | points your notes at it, instead of copying the commands |
| commits `docs/ai/` itself | treats that folder as the app's, and leaves it alone |
| has its own skill with the same name as one of ours | leaves the app's skill alone, and links the rest |
| has `.claude/skills` as one link to all the skills, from the manual setup | stops, and gives the command that removes only that link |
| has `.claude/skills` as a link of its own, to another folder | leaves it alone, and skips the skill links |
| has a skill link to an old copy of this repo, or to a skill that's gone | stops, and gives the command that removes each such link |
| has `.claude` as a file or a link | stops, and asks you to make it a plain folder |
| has your skill links committed | stops, and gives the command that takes only those links out of the repo and leaves them on disk |
| has `AGENTS.md` | tells you whether Claude reads it with this setup, and leaves it alone |
| isn't a git repo | does everything except the git steps, which it marks "skipped" |
| is a sub-folder of a repo | stops, and tells you the repo's top folder to use instead |

---

## `new-task`: once per ticket

```powershell
claude-rules new-task web-shop ORD-123
```

**Which app and ticket:** the two names after `new-task`. Without them, it asks: the app from a list, unless you're
inside an app's folder, then the ticket's ID. An ID is letters, digits, dots, dashes and underscores.

**What it does:** creates `investigations/web-shop/ORD-123/task.md` in the projects folder, from the template, with
the ticket's ID in its first line. A `task.md` already there is never replaced.

**What's left for you:** write the task in `task.md`, then give Claude the line it prints:

```
Write the task first, in ~/projects/investigations/web-shop/ORD-123/task.md: what's wrong, how to see it, and how you'll know it's done.

Started inside web-shop instead? Put ../ in front: /task-investigate ../investigations/web-shop/ORD-123/task.md

Next: in Claude, started in projects: /task-investigate investigations/web-shop/ORD-123/task.md
```

---

## `doctor`: check everything

```powershell
claude-rules doctor
```

It checks Node, git and the `claude-rules` command. While the task flow is on, it also checks what `setup` and `add-app`
did for it, in every app that has your notes. While the task flow is off, one line says so. It **changes nothing**.

It doesn't yet check the rules, skills and settings that `setup` puts on a Mac. To see whether they are in place, run
`claude-rules setup --dry-run`.

A line with ✔ is fine, and says what was found. A line with – was skipped, and says why. Any other line says what's
wrong, in one of three ways:
- **worth a look**: it works, but could be better.
- **not set up**: this step hasn't been done yet.
- **problem**: something's wrong.

Each of those has a `Fix:` line underneath, saying exactly what to do. When an app has several findings, they're
listed one per line under it.

For the bug-fix reminder, `doctor` also runs the hook with a test message, as Claude Code would. A settings entry can
look right and still fail to run.

On Linux or Windows, with the task flow on:

```
Results
  ✔ Node 26 or newer — v26.13.1
  ✔ git — 2.44.0
  ✔ The claude-rules command — runs this copy
  ✔ Shared rules in ~/.claude/CLAUDE.md — the common rules and the task flow's rules are there
  ✔ Skill links in projects/.claude/skills/ — 18 skills linked
  ✔ Bug-fix reminder in ~/.claude/settings.json — the reminder runs on each message, in the projects folder and your
    apps; a test message got the reminder
  ✔ App web-shop — kept out of git: CLAUDE.local.md, docs/ai/, the skill links in .claude/skills/ (rule in
    .git/info/exclude); Claude fills in the rest of CLAUDE.local.md on its first task here
  ✔ Rules allowed in Claude Code — allowed in 1 folder; not asked in 1 folder
```

**"Rules allowed in Claude Code"** reads your answer to Claude's import question, from Claude Code's own
`~/.claude.json`. If you chose No in a folder, the app's stack rules don't load there, and this line says how to get the
question back. A folder Claude was never started in is never asked, which is normal. If that file can't be read, the
line says "can't tell", and `doctor` ends with a reminder to check it yourself.

---

## How every command works

Every command goes through the same six stages, in the same order:

1. **What it does:** its name, and exactly what it may change. What it's for is in the menu and `--help`.
2. **Looking around:** what it found, and nothing is changed. Each line starts with a symbol: ✔ fine, · information,
   ! worth a look, ✖ a problem.
3. **Questions:** all asked up front. No question ever comes up while the work is running.
4. **The plan:** each step, and what it will do. A step with nothing to do says `already done` or `skipped`. One
   that can't be done safely says `can't do`, with a `Fix:` line.
5. **"Go ahead?"** Only now does anything change. Each step shows a progress line with a turning symbol and the
   time so far. When the step ends, that line is replaced by how it went, e.g.
   `✔ Claude Code's rules in ~/.claude/CLAUDE.md — linked`. A step that took a second or more also shows its time.
   Set `NO_COLOR=1` to turn the colours off.
6. **The recap:** any step that still needs you, listed again with its `Fix:` line. Then a count like `All 2 done`
   or `1 done, 1 failed`, and one `Next:` line with the most useful next step.

`doctor` stops after stage 4, and shows its results instead of a plan.

**The words in a plan or a step's result.** Two cases need no word. In the plan, a step to do says what it will
do. In the results, ✔ says a step is done.

| Word | Means |
|---|---|
| already done | already in place, so nothing happens |
| skipped | doesn't apply here, e.g. the folder isn't a git repo |
| can't do | can't be done safely; the `Fix:` line underneath says what to do |
| failed | was tried, and went wrong; the `Fix:` line says what to do |
| stopped | you pressed Ctrl+C during this step |
| not run | wasn't tried, because an earlier step failed or you stopped |

**The words in doctor's results.** A ✔ line needs no word: it's fine.

| Word | Means |
|---|---|
| worth a look | works, but something could be better, e.g. the `claude-rules` command isn't installed |
| not set up | this hasn't been done yet; the fix says which command does it |
| problem | something's wrong; the fix says what to do |

**The symbols.** The old console is the plain Windows command window, which can't show symbols like ✔.

| Symbol | Old console | Means |
|---|---|---|
| ✔ | OK | fine, or done |
| · | - | information, or already done |
| ! | ! | worth a look |
| – | - | skipped, stopped, or not run |
| ✖ | X | needs your attention; read the `Fix:` line |

**Exit codes**, for scripts that run the tool: 0 all fine, 1 a step failed or can't be done, 2 the command was typed
wrong or needs a terminal, 130 stopped with Ctrl+C.

**Answering questions:** `[Y/n]` means Enter picks yes, and `[y/N]` means Enter picks no. `[y/n]` has no default, so
Enter asks again. Type `y` or `n` to choose.
Esc stops the run, at a question or in a list, as Ctrl+C does. Nothing is changed before the plan's "Go ahead?".

---

## Flags

Flags go after the command's name, e.g. `claude-rules setup --dry-run`.

| Flag | Works with | What it does |
|---|---|---|
| `--dry-run` | `setup`, `add-app`, `new-task` | Shows the plan, then stops. Nothing is written. Good for seeing what would happen. |
| `--yes` | `add-app`, `new-task` | Answers every question with its default, and skips "Go ahead?". `setup` doesn't take it, because its task flow question has no default. It never approves anything risky, so a step that would replace something of yours stays "can't do". `add-app --yes` needs the app's name, unless you run it inside the app's folder. `new-task --yes` needs the app and the ticket. |
| `--debug` | all | Shows extra technical detail when something unexpected goes wrong, and each git command it ran. |
| `--help`, `-h` | all | Lists the commands and flags. After a command's name, it describes just that command. |
| `--version` | all | Shows the tool's version. |

A misspelled flag, or a word the command doesn't take, is an error. The tool never guesses what you meant.

---

## Stopping, and running again

- **Press Ctrl+C at any time.** The tool finishes the file it's writing, so no file of its own is left half
  written. Then it prints what was done and what wasn't.
  - Before anything changed, it says "Stopped by you. Nothing was changed."
  - After some changes, it says "Stopped by you. No file this tool wrote is half-written. Run the same command again to
    continue — it skips what's done."
  - A stopped skill install can leave part of a skill. If its folder has files but no `SKILL.md`, the next `setup` names
    the folder and says what to do. If `SKILL.md` is there, `setup` counts the skill as installed. To be sure the skill
    is complete, delete its folder and run `setup` again.
- **A second Ctrl+C** leaves at once.
- **Running a command again is always safe.** Every step checks what's already done first. A second run of `setup` or
  `add-app` with the same answers changes nothing. It says "Nothing to do — everything is already in place.", or lists
  again what it couldn't do.

---

## When something goes wrong

Every ✖ line has a `Fix:` line under it that says what to do. What each message means is in
[When something doesn't work](TROUBLESHOOTING.md#claude-rules-shows-a--line-or-an-error).

---

## What the tool never does

- It changes nothing before you say "Go ahead", or pass `--yes`.
- It never deletes a folder that has anything in it.
- It never changes a file the app's repo tracks: the app's `CLAUDE.md`, `.gitignore`, or anything else git tracks.
- It never changes your git settings. Where one would help, it shows you the command, and you decide.
- It never leaves a file it writes half written.
- It never replaces an earlier backup.
