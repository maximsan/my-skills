# Getting started

This guide sets up the [task flow](../../docs/GLOSSARY.md#the-task-flow). Five steps, about fifteen minutes, then your
first task. Commands work in Git Bash and in PowerShell. Any word you don't know is in the
[glossary](../../docs/GLOSSARY.md). If something goes wrong, see
[When something doesn't work](TROUBLESHOOTING.md).

---

## 1. Put this repo next to your apps

You need Node 26 or newer, and git: `node --version` and `git --version` print them. A Mac needs git 2.54 or newer. It
also needs `gh`, GitHub's command-line tool, signed in: `gh auth status` says whether it is.

This repo goes in the **projects folder**: the folder that holds your apps. In that folder, clone it, or copy this
repo's folder there if you can't clone:

```bash
git clone <this-repo-url>
```

No git access there, as on a managed Windows environment? On a computer that has the repo, run `pnpm zip`. It writes
`prompts-<commit>.zip` to Downloads, with `prompts/BUILT-FROM.txt` inside naming the commit. Unpack it into the
projects folder, replacing the old copy of this repo. The zip's folder is still named `prompts`.

Afterwards the projects folder looks like this. Only your apps, and `docs/` if you keep one, are yours:

```
projects/
  .claude/skills/    one link per skill in this repo, for Claude started here
  investigations/    one folder per ticket, under its app: investigations/web-shop/ORD-123/
  docs/              your book of knowledge shared across the apps, if you keep one
  <this repo>/       this repo
  web-shop/          an app
    CLAUDE.local.md  your notes about this app             ┐
    docs/ai/         lasting notes Claude builds up        ├ git ignores them, in your copy only
    .claude/skills/  one link per skill                    ┘
```

The rules load from `~/.claude/CLAUDE.md`, in your home folder. Nothing is added to any app's commits. Why, and how: [Nothing gets committed](HOW-IT-WORKS.md#nothing-gets-committed).

## 2. Install the tool

In this repo's folder:

```bash
npm install -g .
```

This installs the `claude-rules` command from your copy. Nothing is downloaded. If `claude-rules` isn't found
afterwards, open a new terminal. Or run it from this repo's folder as `node cli/main.mjs`.

## 3. Set up this computer, and add your apps

```bash
claude-rules
```

A menu opens on **Set up this computer**. Press Enter. Answer `y` to "Turn on the task flow?". Press Enter at "Your apps
live in …?" if it names the right folder. Then press Enter at "Go ahead?". When it offers to add an app, say yes, and
pick one. Then keep saying yes to "Add another app?" for the rest. Adding an app changes nothing in
its repo, so adding all of them is safe.

What each command asks, and what its output means, is in the [user guide](user-guide.md).

## 4. Check it works

```bash
claude-rules doctor
```

It changes nothing. A ✔ line is fine. A – line was skipped, and says why. Any other line has a `Fix:` line under it,
saying what to run.

Then start Claude in the projects folder, or in an app, and ask it anything. **The first time in an app with stack
rules, Claude asks whether to allow imports from the skills repo's `rules/…`. Choose Yes**: those imports are the app's
stack rules, such as `react.md`.

**It works** if the reply starts with three lines like these:

```
Skills:  ...
Rules:   ...
Context: ...
```

## 5. Your first task

Try one real task in one app before you rely on this everywhere. Start the ticket's folder:

```bash
claude-rules new-task web-shop ORD-123
```

It creates `investigations/web-shop/ORD-123/task.md`. Write the task in it: what's wrong, how to see it, and how
you'll know it's done. It's the only file you write. Then, in Claude:

1. `/task-investigate investigations/web-shop/ORD-123/task.md`. Read `findings.md`, then answer its questions, like
   `1b, 2a`.
2. `/task-plan investigations/web-shop/ORD-123/task.md`. Read `plan.md`, and approve it.
3. `/task-implement investigations/web-shop/ORD-123/plan.md`.
4. `/task-review investigations/web-shop/ORD-123/`, **in a new chat**. Decide what to do with each finding.
5. `/task-learn investigations/web-shop/ORD-123/`.

Run steps 1 to 3 in one chat. Started inside the app instead of the projects folder, put `../` in front of each path.

On the first task in an app, Claude also fills in that app's notes, `CLAUDE.local.md`. It works out the commands,
where things are, and which files to copy for new ones. It shows you what it wrote, and waits for your approval.

What each step does, when to skip one, and how the files fit together: [How it works](HOW-IT-WORKS.md). A whole task,
start to finish: [the worked example](EXAMPLE.md).

---

## Updating

With a clone, run `git pull` in this repo's folder, then `claude-rules setup`. **Answer `y` to "Turn on the task flow?"
again.** Claude reads a copy of the rules, and `setup` builds that copy. What a no does:

- **On Windows and Linux,** the copy isn't built again, so Claude keeps the old rules.
- **On a Mac,** the copy is built with the GitHub workflow's rules in place of the task flow's.

With a copied folder, replace it whole. Copying over the old folder never deletes a file the repo removed.

1. Rename this repo's folder, e.g. from `<this repo>` to `<this repo>-old`.
2. Copy the new folder in, under the old name.
3. Bring your own rule changes over from `<this repo>-old`. They are nowhere else:
   - Changes you made to files in `rules/` or `task-flow/rules/`: make them again in the new folder's files.
   - Text you added to `generated/AGENTS.md`, also in a `.bak` file beside it: move what you want to keep into the new
     folder's `rules/common.md`.
4. Run `claude-rules setup`, and answer `y` to "Turn on the task flow?". It builds the instruction file in the new
   folder.
5. Run `claude-rules doctor`.
6. Delete `<this repo>-old` once doctor passes.

The path stays the same, so the `claude-rules` command keeps working without reinstalling. Keep your own skills in
`~/.claude/skills`, not in this repo's skill folders, so an update never touches them.

## Optional: stricter TypeScript

The TypeScript rules are deliberately thin: the real enforcement is `tsconfig` and eslint, which can't be skimmed
past. [rules/guides/typescript-setup.md](../../rules/guides/typescript-setup.md) has one profile for a new app, and one
for an app that already exists.
