# When something doesn't work

This page is for the [task flow](../../docs/GLOSSARY.md#the-task-flow). Start with `claude-rules doctor`. It checks the
tools and the task flow, changes nothing, and says what to run for anything that's wrong. It doesn't yet check the
rules, skills and settings that `setup` puts on a Mac: run `claude-rules setup --dry-run` for those. This page covers
what it can't fix for you, what its messages mean, and the rarer jobs: removing the setup, or doing it without the tool.

## `claude-rules` shows a ✖ line or an error

A ✖ line always has a `Fix:` line under it. After a failure, the last line says "Fix the ✖ lines above, then run the
same command again." The messages you're most likely to see:

| You see | What it means | What to do |
|---|---|---|
| `.claude/skills is one link to …, but each skill needs its own` | The app's `.claude/skills` is one junction to all the skills, from the manual setup | Run the command its `Fix:` line shows. It removes only the link. Then run `add-app` again |
| `your skill links are committed to this repo` | A commit in the app took in the skill links | Run the `git rm` command its `Fix:` line shows, in the app. It takes only your links out of the repo and leaves them on disk. Your next commit records the removal |
| `links not to this repo's skills` | A skill link points at an old copy of this repo, or at a skill that's gone | Run the commands its `Fix:` line shows. They remove only the links. Then run `add-app` again |
| `is un-ignored by .gitignore:…` | The app's `.gitignore` deliberately un-ignores your notes file | Remove that line. The tool never changes an ignore line it didn't add |
| `detected dubious ownership` | The app's folder belongs to another Windows user, and git refuses to work there | If the folder is yours, run the `git config --global --add safe.directory "…"` command the message shows, then run `add-app` again |
| `is committed to this repo, so it's the app's file` | A commit in the app took in `CLAUDE.local.md` | In the app, stop tracking it and keep the file: `git rm --cached CLAUDE.local.md`. Commit that, then run `add-app` again. The tool won't change it |
| `is inside the repo at …, not its top folder` | You pointed `add-app` at a sub-folder | Run `add-app` on the top folder it names |
| `This repo's path has a space in it` | Claude may not load the rules from a path with a space | If the rules don't load, move the projects folder to a path without spaces |
| `… not installed: npx …` | `setup` couldn't install a package skill, which is a skill from someone else's repo. The other steps ran | Run the `npx skills add` command its `Fix:` line shows, to see why. With no network access, copy the skill's folder into `~/.agents/skills/` and `~/.claude/skills/` from a computer that has it. Then run `setup` again |
| `This copy of the repo is a git worktree` | The rules and skills would stop loading once the worktree is deleted | Run `setup` from the main clone |
| `This needs answers. Run it in a terminal, or add --yes if the command takes it.` | It was run without a terminal to ask in, e.g. from a script | Run it in PowerShell. `add-app` and `new-task` also take `--yes`; `setup` doesn't, because its task flow question has no default |
| `Something unexpected went wrong` | A bug in the tool | Run the same command with `--debug`, and share the output |

## The rules don't load

**If only an app's stack rules are missing, did you choose No when Claude asked about imports?** `claude-rules doctor`
reads that answer, and shows "Rules allowed in Claude Code" as ✖ in that case. Claude remembers the answer per folder, and never asks again. To
get the question back, close Claude and open `.claude.json` in your home folder, `~/.claude.json`, in an
editor. Under `"projects"`, find your app's folder, and set both of these to `false`:

```json
"hasClaudeMdExternalIncludesApproved": false,
"hasClaudeMdExternalIncludesWarningShown": false
```

The next chat in that app asks again. Choose Yes.

**On Mac and Linux, if no rules load,** run `claude-rules setup` again, and answer `y` if you use the
task flow. Skip the test below: `~/.claude/CLAUDE.md` is a
link there, and the test would overwrite the file it leads to.

**On Windows, if that wasn't it,** find out whether `@` pointers work at all, with a sentinel:

```powershell
Set-Content "C:\Users\<you>\projects\rules-test.md" 'Always start your first reply with BANANA-7.'
```

Back up `~/.claude/CLAUDE.md`. Then put **only** a pointer to the test file in it, and say `hi` in a new chat:

```powershell
Set-Content "C:\Users\<you>\.claude\CLAUDE.md" '@C:/Users/<you>/projects/rules-test.md'
```

- **BANANA-7 appears** → pointers work, so the problem is in the rules themselves.
- **Nothing** → pointers aren't supported. Paste the contents of this repo's `generated/AGENTS.md` into
  `~/.claude/CLAUDE.md` instead. Paste it again each time `setup` builds that file again.

Restore your file afterwards, and delete `rules-test.md`.

## The skills don't load

Claude Code reads skills from the folder it starts in, and from `~/.claude/skills`. It reads them from a
folder above only when the folder it started in isn't a git repo. So each starting point has its own links:

- **Started in `projects/`:** the skills come from the links in `projects/.claude/skills`, which `setup` makes.
- **Started inside an app:** the app is a git repo, so the skills come from its own links, which `add-app` makes.

Run `claude-rules doctor`. It checks the projects folder's links, and each app's line says whether its skill links
are in place. Each gives the fix when something's missing. A skill added to this repo later reaches the projects
folder's links only after you run `setup` again, and an app's links only after you run `add-app` for it again.

## A repo already has its own `CLAUDE.md`, or an `AGENTS.md`

Nothing to do. Your notes go in `CLAUDE.local.md` next to it, and the project's file is never touched.

An `AGENTS.md` is left alone too. By default, Claude doesn't read one beside a `CLAUDE.local.md`, and every app you add
has that file. On a Mac, `setup` makes Claude read both. `add-app` says which applies when it finds one.

## One of these files ends up committed

Replace its `@` lines with the full text first. An `@` pointing at your folders finds nothing on another
machine, and it fails silently.

## You want it gone

Nothing here touches your repos' tracked files, or your git settings, so removing it leaves no trace.

In each app, remove the skill links. This removes only the links. The skills in this repo stay where they are, and
so do any skills of the app's own:

```powershell
Get-ChildItem .claude\skills | Where-Object LinkType | ForEach-Object { cmd /c rmdir $_.FullName }
```

Remove the projects folder's links the same way, from inside `projects/`. An older `setup` made one link for the
whole folder instead; remove it with `cmd /c rmdir "C:\Users\<you>\projects\.claude\skills"`.

In `~/.claude/CLAUDE.md`, delete only the `@…/generated/AGENTS.md` line. Anything else in that file is yours. On Mac and
Linux the whole file is a link, so delete the link. If `setup` found a file there, it kept your original as
`CLAUDE.md.bak` next to it, and you can restore that. A `projects/CLAUDE.md.bak` is the file an older `setup` had added
its lines to.

On Windows and Linux, `setup` also installed two package skills, `tdd` and `writing-for-agents`, if you didn't have them.
To remove them, run `npx skills remove -g tdd writing-for-agents`.

On a Mac, `setup` put more in your home folder:

- **Rules:** delete the links `~/.codex/AGENTS.md` and `~/.config/opencode/AGENTS.md`. A file that was there is beside
  each one, as `AGENTS.md.bak`.
- **Skill links:** delete the links in `~/.agents/skills/` and `~/.claude/skills/` that lead to this repo.
- **Package skills:** run `npx skills remove -g` and pick them. The list is in
  [`package-skills.mjs`](../../cli/machine-setup/package-skills.mjs).
- **Claude Code's settings:** in `~/.claude/settings.json`, delete `cc-plugin-agents-md@builtin` from `pluginConfigs`.
- **Codex's settings:** in `~/.codex/config.toml`, delete the `[[skills.config]]` entry for `skill-creator`.

In `~/.claude/settings.json`, delete the bug-fix reminder's entry: the one whose `command` names
`bug-fix-reminder.mjs`. Keep the rest of the file. To switch every hook off at once instead, set
`"disableAllHooks": true` in that file.

```powershell
npm uninstall -g claude-rules
```

Each app's `CLAUDE.local.md` and `docs/ai/`, and `projects/investigations/`, are yours: delete them or keep them. The
lines `add-app` put in each app's `.git/info/exclude` are harmless, and can stay. So can any backups in
`.git/claude-rules-backups/`.

---

## Without the CLI

If you can't install it, the same setup by hand. Replace `<you>` throughout, and `<this repo>` with this repo's
folder name. The commands are for PowerShell, so their paths keep Windows' backslashes.

**1. The shared rules and skills.** Put these lines at the top of `C:/Users/<you>/.claude/CLAUDE.md`. Create the file
if it doesn't exist:

```markdown
@C:/Users/<you>/projects/<this repo>/rules/common.md
@C:/Users/<you>/projects/<this repo>/task-flow/rules/task-flow.md
```

Some of the skills load `tdd` or `writing-for-agents`, which come from someone else's repo. Install them:

```powershell
npx skills add mattpocock/skills -g --skill tdd writing-for-agents --agent claude-code codex opencode -y
```

Then link each skill for Claude started in `projects/`, from both of this repo's skill folders, and make the folder for
tickets:

```powershell
New-Item -ItemType Directory -Force "C:\Users\<you>\projects\.claude\skills", "C:\Users\<you>\projects\investigations" | Out-Null
$repo = "C:\Users\<you>\projects\<this repo>"
Get-ChildItem "$repo\task-flow\skills", "$repo\skills" -Directory | ForEach-Object { cmd /c mklink /J "C:\Users\<you>\projects\.claude\skills\$($_.Name)" $_.FullName }
```

**2. Each app**, from inside its folder:

```powershell
New-Item -ItemType Directory -Force docs\ai
```

```powershell
Copy-Item "C:\Users\<you>\projects\<this repo>\task-flow\templates\CLAUDE.local.md.template" ".\CLAUDE.local.md"
```

In `CLAUDE.local.md`, replace `<stack rules>` with a line for each stack the app uses, e.g.
`@C:/Users/<you>/projects/<this repo>/rules/react.md`. The choices are every file directly in `rules/` except
`common.md`. Link each skill into the app, from both of this repo's skill folders. Skip any skill the app already has
a folder for: that one is the app's own.

```powershell
$repo = "C:\Users\<you>\projects\<this repo>"
$skills = Get-ChildItem "$repo\task-flow\skills", "$repo\skills" -Directory | Where-Object { -not (Test-Path ".claude\skills\$($_.Name)") }
New-Item -ItemType Directory -Force .claude\skills | Out-Null
$skills | ForEach-Object { cmd /c mklink /J ".claude\skills\$($_.Name)" $_.FullName }
```

Then keep all of it out of git, and check it took. A skill line has no slash at the end, because git sees a link as a
file:

```powershell
Add-Content (git rev-parse --git-path info/exclude) "CLAUDE.local.md","docs/ai/"
Add-Content (git rev-parse --git-path info/exclude) ($skills | ForEach-Object { ".claude/skills/$($_.Name)" })
```

```powershell
git check-ignore -v CLAUDE.local.md
```
