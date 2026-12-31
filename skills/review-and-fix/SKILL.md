---
name: review-and-fix
description: Review a branch's changes with adversarial code reviewers, a spec check and a prose check, decide which findings are true, fix them in the branch, and record the review. Use before `gh pr create`, before pushing to a branch with an open PR, when a hook says a review is needed, or when the user asks to review and fix a branch. For a report without changes, use code-review instead.
---

# Review and fix

Unlike a review that only reports, this one **changes the branch**: it ends
with the confirmed findings fixed, committed and recorded. You are the
orchestrator. The reviewers report; you decide what is true, fix it, and
record that the commit was reviewed.

The reviewers are sub-agents. An agent that can't start sub-agents stops here
and tells the user so.

## 1. Pin what is reviewed

- **Default branch:** `origin/<default>`, found with
  `git symbolic-ref --short refs/remotes/origin/HEAD`.
- **Up to date.** Run `git fetch origin <default>`. When
  `git rev-list --count HEAD..origin/<default>` is above zero, merge
  `origin/<default>` into the branch, resolve its conflicts, and commit the
  merge, so the review and its checks see the code that will land.
- **Fixed point.** The branch's base, `origin/<default>`, unless the user
  names another.
- **After an earlier run,** `<git dir>/claude-reviewed` holds the last
  reviewed commit. It becomes the fixed point when
  `git merge-base --is-ancestor <saved commit> HEAD` passes. When it fails,
  keep the branch's base: the file is kept per worktree, so after a branch
  switch it can name another branch's commit.
- **Commits:** `git log <fixed point>..HEAD --oneline --no-merges ^origin/<default>`,
  so the default branch's own commits are left out.
- **Diff:** `git diff <fixed point>...HEAD`. When a merge of the default
  branch came in after the fixed point, that diff holds other people's
  changes: review the listed commits one by one with `git show` instead.
- Confirm the fixed point resolves and the diff is not empty before going on.

## 2. Gather what the reviewers need

- **The spec:** the issue named in the commit messages or the branch, fetched
  the way the repo's docs say (for example `docs/agents/issue-tracker.md`), or
  a path the user gives. If none exists, the spec reviewer still checks the
  claims, and reports no requirements.
- **The PR body:** when the run ends in a new PR, draft its body to a file
  now, following the `pr-description` skill. The spec and prose reviewers
  check it. When the branch already has a PR, use that PR's body.
- **The code rules:** the section "Write code a reader understands on the
  first read" of the global instructions you have loaded, pasted into the
  brief. Then every
  file in the repo that says how code is written, such as `CLAUDE.md`, `AGENTS.md`,
  `CODING_STANDARDS.md`, `CONTRIBUTING.md`, and the lint config. A documented
  standard beats the five lenses in the code reviewers' brief, in step 3.
- **The writing rules:** the section "Write so I understand on the first
  read" of the global instructions you have loaded, pasted into the brief,
  and the repo's
  glossary where there is one.
- **The prose:** every comment, test name and Markdown line the diff adds.
- **The branch's text in full:** every changelog entry and doc the branch
  adds or changes, listed with
  `git diff --name-only origin/<default>...HEAD -- changelog docs '*.md'`.
  This list starts at the branch's base, not at the fixed point: a fact can
  change after an earlier run reviewed the text. Add the PR body and the
  ticket bodies the branch will close.
- **The checks:** the commands the repo uses to verify a change (its README,
  its CI workflow, its package scripts or check script). Run them now, before
  starting the reviewers, and give each reviewer the output: a rule a tool
  checks is never left to a reader. Run them again in step 5.
  For a docs-only change, run only the light check: formatting, or the checks
  that run on push.
- **No checks:** changed code in a language the repo doesn't lint is a
  finding. Run the fallback for that language and give reviewers its output
  too:
  - JavaScript: the `my-skills` config, from the folder that holds the files,
    since ESLint skips files outside the folder it runs in:
    `npx --prefix ~/projects/my/skills eslint --config ~/projects/my/skills/eslint.config.mjs <files>`.
    Run `pnpm install` in `~/projects/my/skills` first if it has no `node_modules`.
  - TypeScript: `npx tsc --noEmit` where there's a `tsconfig.json`.
  - Dart: `flutter analyze` in a Flutter project, `dart analyze` otherwise.
  - Any other language: no fallback. Say in the report that no tool checked
    it, so its rules rest on the reviewers' reading alone.
- **The capture rule:** whether the repo requires a change a user can see to
  be captured on a device or simulator before it is done (a rule in its
  `CLAUDE.md`, or a screenshot skill). You apply it in step 5.

## 3. Start the reviewers

Each is a sub-agent with its own context, so none sees another's findings.
Run no more than three at once: start the code and spec reviewers first, and
the prose reviewer as soon as one of them reports.

Who reviews depends on the change. The first row that matches wins. Docs
are files people read about the project, such as a README; a repo whose
Markdown is its product, such as a skills repo, says so in its standards.

| Change | Code reviewers | Spec | Prose |
|---|---|---|---|
| Wording only: string or content files, plus the files generated from them | 1, checking that each generated file matches its source and no file still holds the old wording | no | yes |
| Docs only: renames or edits to docs | 1 | yes | yes |
| Small follow-up fix after an earlier review: under about 50 changed lines | 1 | yes | yes |
| First review of the branch, or any larger change | 2 | yes | yes |

With one code reviewer, decide each finding as in step 4, item 3: open the
code, then keep or reject it with a one-line reason.

Every reviewer's prompt ends with this line, because a reviewer that ran the
tests with `GIT_DIR` set once wrote commits into the branch under review:

> Read only: change no file, and run only git commands that read. Run the
> repo's tests as they are, with no `GIT_*` variable set.

**Code reviewers**, given the same prompt: the diff command, the commit list,
the code rules from step 2, and this brief:

> You are an adversarial reviewer. Assume this change has problems and find
> them; another reviewer may be reviewing the same diff without you. Read
> every hunk against the code rules you were given, and through five lenses:
> 1. Code smells: Mysterious Name, Duplicated Code, Feature Envy, Data Clumps,
>    Primitive Obsession, Repeated Switches, Shotgun Surgery, Divergent Change,
>    Speculative Generality, Message Chains, Middle Man, Refused Bequest.
> 2. Clean code: names that say what a value means, not what it looks like;
>    test values that stand for real things copied from the repo or a real
>    run; where code moved, each doc comment still describes the
>    declaration directly under it.
> 3. Redundancy: duplicated logic, dead code, a second way to do what the
>    repo already does.
> 4. Efficiency: needless work, repeated I/O, slow paths in hot code.
> 5. Architecture: code in the wrong layer or file, a pattern the repo uses
>    elsewhere that this change ignores.
>
> Run each claim the change makes about how a tool behaves, such as a lint
> rule, a library call or a CSS class, and show the output. A claim can sit in
> code, a comment or a commit message. Report each claim the run contradicts.
>
> For each finding give: file:line, the quoted code, the lens, why it is a
> problem, the fix, and whether it breaks a documented standard (cite the file
> and rule) or is a judgement call. Skip anything the repo's tooling already
> enforces. Under 500 words.

**One spec reviewer**: the diff command, the commit list, the spec, the
branch's text in full from step 2, and this brief: "Report requirements that
are missing or partial, behaviour nobody asked for, and requirements that
look implemented but wrong. Quote the spec line for each. Check every claim
in the PR body, the changelog entries and the docs against its source as it
is now: the code, the tracker, or the files and links on this computer, read
with `ls` or `readlink`. Report each claim the source does not bear out, with
the file and line, or the command and its output. List every change a user
can see, such as layout, copy, colour or motion, with its file and line.
Under 500 words."

**One prose reviewer**: the prose and the branch's text in full from step 2,
the writing rules, the glossary, and this brief:

> You are reading this text cold, as someone who has never seen the code or
> the conversation behind it. Report every place you would have to stop and
> ask, and every place the writing rules you were given are broken. That
> includes a word the text never explains, such as a project name, a code
> name or a coined shorthand; a word the glossary retires or defines
> differently; and a claim of a change that never says what was true
> before. For each, quote the text, give the file and line (or "PR
> body", "ticket #N"), say what a reader would not understand, and give the
> rewrite. Under 500 words.

## 4. Decide what is true

A finding is not true because a reviewer wrote it; the code decides.

1. With two code reviewers, pair up their findings that name the same place
   and the same problem.
2. **Both found it:** confirmed, unless reading the code shows otherwise.
3. **Only one found it, or they disagree:** open the code and decide. Keep or
   reject it, with a one-line reason.
4. Reject anything the tooling enforces or a documented standard allows.
5. Check each spec finding against the spec line it quotes.
6. Keep each prose finding a reader would trip on. Before using its rewrite,
   check every fact in it against the code: a clear sentence can still be
   wrong.

## 5. Fix, check, commit

- Fix every confirmed finding in the branch. A fix that needs a decision only
  the user can make is asked about, not guessed.
- Run the repo's checks from step 2; every one must pass.
- Where the repo has a capture rule, every change on the spec reviewer's list
  of visible changes has a capture the user has been shown. Capture each
  missing one before recording the review.
- Commit the fixes.
- Rewrite the PR body file as a whole, so it says what the review changed.

## 6. Record the review

When nothing confirmed is left unfixed, get the full HEAD commit and the git
dir with two plain commands: `git rev-parse HEAD` and
`git rev-parse --absolute-git-dir`. Then write the commit into the file with
both values typed out:

```bash
echo <commit> > <git dir>/claude-reviewed
```

A worktree session refuses a `$(…)` path here. It also refuses the Write
tool, because a worktree's git dir sits inside the main checkout.

A hook blocks two commands until this file names the current HEAD:
`gh pr create`, and a `git push` to a branch with an open PR. The hook's
message names the commit and the folder, and points to this skill. It never
gives the line that records the review, so that line comes only from this
step. The hook reads the file before the shell command runs, so record the
review in one call, then run the blocked command in the next. A commit made
after the review needs this skill again, for what it added.

## 7. Publish

- A new PR: `gh pr create --body-file <file>`.
- An open PR: push the branch, then `gh pr edit --body-file <file>`.

## 8. Report

Under these headings, short:
- **Fixed:** each confirmed finding, marked "both reviewers" or "one, checked".
- **Rejected:** each finding dropped, which reviewer raised it, and why.
- **Waiting on you:** fixes that need the user's decision.
- **Spec:** what the spec reviewer found, and what was done about it.
- **Captures:** each visible change and the capture that shows it, where the
  repo has a capture rule.
- **Prose:** what the prose reviewer found, and what was rewritten.
