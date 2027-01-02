# Contributing

## Commit convention

Commits follow [Conventional Commits](https://www.conventionalcommits.org/en/v1.0.0/):

```
type(scope): imperative summary, lower case, no full stop

Body: why the change was needed. Wrap at 72 characters.
```

Keep the subject line under ~60 characters. Example: `feat(skills): add write-tests`.

| Type | For |
| --- | --- |
| `feat` | Something new: a rule, a skill, a stack file, a CLI command |
| `fix` | Something was wrong: a rule that misleads, a skill that misfires, a CLI bug |
| `refactor` | Same behaviour, new shape: splitting a rule, moving text, renaming |
| `docs` | The READMEs, the task flow's guides, the CLI guides, this file and the changelog. Rules and skills are the product, so they are not `docs` |
| `test`, `chore` | Tests; tooling and housekeeping |

The scope is the folder the change lives in: `rules`, `skills`, `task-flow`, `cli`, `agents`, `devkit`, `tools`,
`scripts`, `dotfiles`, `docs`. Use `claude` for this repo's own `CLAUDE.md` and `.claude/`, and `release` for a version bump. A
change across several folders takes the main one, or no scope.

Body: **why**, not what. The diff already says what. Worth answering:

- what problem this solves, or what failure it prevents
- what was considered and rejected, if the choice wasn't obvious
- what it costs, if it costs something

One idea per commit. If the body needs "and also", it's two commits.

## Private details

The skills repo is public. Before you commit a change, read it for private details and leave them out. Examples are
passwords, tokens, email addresses, other people's names, paths in your home folder that name you, and an employer's
code.

## Checks

`pnpm check` lints, type-checks and runs every test.

Every push runs the push checks first, in this order, and a failure stops the push:

1. The push stops at once when Docker isn't running, with one line saying to start Docker Desktop. Every push runs
   the Linux tests.
2. `pnpm check` runs on your computer, on the working folder as it is, uncommitted changes included.
3. Every test of each pushed commit runs on Linux, in a Docker container that `tools/linux-tests.Dockerfile`
   builds:
   - Node 26 on Alpine Linux, with Alpine's git;
   - the repo's git folder, mounted read-only;
   - a user without root.

   The container clones the commit and installs the repo's dependencies with `pnpm install` there.

   Keep `--init` in that container's command. Docker's `--init` flag starts a small helper as the container's first
   program, and the helper cleans up finished child programs. devkit's README, before devkit moved into this repo,
   gave a `docker run` command whose container started `node` first. Without `--init`, devkit's test that stops a
   timed-out command failed there.

A push that only deletes a branch runs no push checks. To run the three steps without pushing, on the current
commit, run `node tools/push-checks.mjs` from the repo's top folder.

The push checks are a `pre-push` git hook, in [`tools/push-checks.mjs`](tools/push-checks.mjs). `pnpm install`
registers it in the repo's git config as a named git hook: one set as `hook.<name>.command`, which git runs beside
every other git hook for the same event. Your global git config's git hooks keep running. When `pnpm install` finds
nothing to do, run `pnpm run prepare` to register it.

GitHub's check workflow runs only after a push to `main`, such as a merged pull request. It runs on Linux, macOS and
Windows. Windows can't run in a container on a Mac, so a branch is tested on Windows only once it lands on `main`.
When GitHub has no Mac free, the macOS tests are skipped, and `main` can still pass. When a Mac is free, a failed macOS
test fails `main`. The push checks already ran every test on your Mac when you pushed the branch.

## Changesets

[`CHANGELOG.md`](CHANGELOG.md) collects the [changesets](docs/GLOSSARY.md) and records why things changed. Git already
shows what changed.

- Add a changeset when you change something for a reason you'd want back later. Skip it for typos and rewording.
- `pnpm changeset` asks whether the change is a patch, minor or major version step, then asks for its text, and
  writes the file. Commit it with the change.
- The text's first line becomes the entry's line in `CHANGELOG.md`, after the date of the commit that added it. Say
  the change there in one line. The lines after it say why, and what was true before.
- Write links from the repo's top folder, such as `docs/GLOSSARY.md`, because the text lands in `CHANGELOG.md` there.

On `main`, a GitHub workflow keeps a "Version Packages" pull request open while changesets are waiting. Merging it
raises the version in `package.json` and moves the changesets into `CHANGELOG.md`.

The repo's `check` workflow doesn't run on that pull request, because it runs only on pushes to `main`. The pull request
changes only the version in `package.json`, `CHANGELOG.md` and the used changesets.

## Changing the rules

Rules load on every turn, so each line costs attention on every task. Before adding one, read this.

### The common rules

`rules/common.md` loads on every turn of every task, so every line in it competes with the actual work.

- **Keep it under 200 lines.** Count words too, with `wc -w`. Lines are easy to game by re-wrapping. Words are what
  the model actually reads.
- **Nothing in it names a specific repo, folder, or framework.** That goes one level down, in a stack file or an
  app's `CLAUDE.local.md`. One exception: the comment on the first line of `common.md` may name the skills
  repo. That comment says where the file's own source lives. Every rule line still names none.
- **Keep one standalone action in every section that points at a skill.** A section that only says "load X" does
  nothing on the days X doesn't load. The procedure lives in the skill. The trigger and the first action stay here.
- **If a topic needs more room, make it a skill** that loads when that work comes up.

### The workflow rules

Each way of running a task has one workflow file. `rules/workflows/` holds `github-flow.md`, and the task flow keeps
its own in its folder, `task-flow/`. Where a workflow file differs from the common rules, it wins. `claude-rules setup`
joins one of them with the common rules into the [instruction file](docs/GLOSSARY.md): the task flow's file when the
task flow is turned on, and `github-flow.md` on a Mac otherwise. A changed rule reaches the agents when `setup` runs
again.

A rule goes here when it's true for one workflow only, or when skills depend on its exact text. Keep each file under
200 lines. A workflow file may name the folders that workflow uses.

### The stack files

`rules/react.md` and `rules/microfrontend.md` load on every turn of every task in a matching app, so what's in
them is competing for attention with the actual work. That makes them the easiest files to ruin by adding to them.

**Could eslint check it instead?** Named exports, no fetching inside `useEffect`, stable list keys, no `any`,
complete dependency arrays, no nested ternaries, no `console.log`, no namespace imports, banned libraries — all of
those are lint rules. A lint rule can't be skimmed past and costs nothing to keep loaded. The stack files are only
for what tooling can't express.

**Readability is more lintable than it looks**, which is worth knowing because it reads like taste and taste is what
gets skimmed. Code written inline that should have been a named value is mostly reachable by `no-magic-numbers` for
inline literals, `sonarjs/cognitive-complexity` and `complexity` for expressions doing too much at once, `max-depth`
and `max-nested-callbacks` for nesting, and `max-len` to force long chains apart. What survives all of those —
whether a particular expression has a concept behind it worth naming — is the only part that needs a written rule,
and it's in `rules/common.md` under "Write code a reader understands on the first read".

Then three rules:

- **Nothing names a specific project, folder, or business term.** The moment it does, it's wrong everywhere else and
  belongs in that app's `docs/ai/NOTES.md`.
- **Keep each one under 50 lines.** If a topic needs more room, make it a skill that loads when that work comes up.
- **Only add things you've had to correct twice.** A rule you don't enforce teaches Claude that rules are optional.

**Worth checking first:** if you can't write ten entries true in **two** of your actual apps, skip the shared file
and keep per-project notes instead. A shared file that's mostly exceptions is worse than no shared file.

An app loads these files through `@` lines in its `CLAUDE.local.md`, which works only while that file stays
uncommitted. An `@` pointing at your folders finds nothing on anyone else's machine. If a `CLAUDE.local.md` ever gets
committed, paste the full text in first.
