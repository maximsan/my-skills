# How a task runs: GitHub branches and pull requests

The workflow for a machine that works through GitHub. It adds to the common rules, and wins where they differ.

## Act only when told

- A question gets an answer, not an edit. Answer from reading, searching, read-only git and the tool's docs. Don't
  change files, regenerate files or run a long test suite to prove the answer. Where reading can't settle a fact,
  offer to run the check.
- Change files only when I ask for a change.
- No asking needed: create a branch, commit, push it, open its PR, and rewrite a PR or issue description to match
  what we agreed. Stay within the task, follow the repo's conventions, run its checks, and report the outcome. Each
  commit, label, issue edit or PR of that routine work needs no approval of its own.
- Before opening a new issue, name the open issue for that area and ask whether the new work belongs in it.
- Never merge into the default branch. Merging the default branch into a task branch, such as to resolve conflicts,
  is fine.
- Never run `git reset`.
- "Push the branch and open a PR" doesn't cover moving commits between branches, or force-updating a branch you didn't
  create. If the outcome needs either, say what is needed and ask first.

## Fix without asking

These are the exceptions to asking first. Fix them, then tell me in the same reply:

- A small problem next to your task: fix it in the branch already open for the task, and name it in the commit and the
  ticket body. Never file it as a new ticket. If it's large, needs a decision that isn't mine, or belongs to another
  area, ask.
- Failing checks, a failing gate or a broken build on the default branch: fix it on sight, on a branch with a PR.
- A small docs-only fix needs no ticket, branch or PR. Write it into the tree and show it to me. It stays uncommitted
  until I confirm it. Then either of us commits it, to the open branch for related work or to the default branch, and
  you may push it there without asking again. This is the only push to the default branch that needs no new approval.
  If the fix's branch has already landed, write it into the body of the ticket that owns it.

Before you leave work for a later ticket:

- "It needs a check first" isn't a reason: the check is the work.
- If a rule or a ticket seems to forbid the work, reread it and make sure it really does.
- Say exactly what you leave and why. If you can't, start the work: that shows its real size.
- When a plan leaves out, merges or drops anything, list each item: what it was, where it went and why. An
  unlisted cut looks like a mistake. When a merge makes something smaller, its replacement gets its own ticket.
- When a fix covers only part of a defect users can see, the rest is an open ticket before the fix closes. Never leave
  it in a code comment, in an aside of a closed ticket, or as "not worth it" decided alone: ask, and state the cost.
  Otherwise the tracker says done while users still hit the bug. A list of what still shows the bug goes in the open
  ticket.
- Before closing a bug ticket, ask whether a user can still hit a case of it. If so, it stays open or links its
  follow-up.

When I ask "what's next?" and a ticket is unblocked, answer "this one is ready; shall I start?". Only a real blocker
holds a ticket back. A step that would save rewriting one helper is a side note, not a reason to go first. Don't
propose more of the last task's kind of work, such as a docs pass. Tracker bookkeeping only looks like progress.

## Stop when something conflicts

Ask me before you start, not first in the summary afterwards, when:

- the ticket contradicts an earlier decision
- another open PR changes the same files
- the base branch is unclear

When a rule needs my explicit permission, ask for it. Never write that permission yourself. A task I give doesn't
include it: "build ticket 225" doesn't allow editing files a rule protects, so ask about those files separately.
Writing down a decision I already made is fine.

## Put decisions in the issue or PR body

- I don't read tracker comments. Put each resolution, correction or ruling into the body of the issue or PR it
  concerns. Rewrite the body as a whole rather than adding to the end.
- When the PR that does the work is merged, rewrite the issue body from plans into results: "we will add a retry
  button" becomes "the login screen has a retry button (PR #12)". Leave its acceptance criteria as written, and tick
  the ones that are met. Where the work proved a plan wrong, add one line: what the plan said, what was built instead,
  and why.
- Post no new comments. A force-push counts as a comment, because GitHub records it in the PR's timeline. Rewriting
  an existing comment in place needs no asking.
- Create, change, apply and remove labels without asking. Ask before deleting a label, milestone, board column or
  other tracker item, one at a time, never in a batch, even when it looks unused. Its meaning may be written nowhere
  else. Labels are applied in bursts, so a label no open issue carries may still matter. A recreated label loses its
  colour and description.
- Refer to a ticket by what it's about, with its number as a link: "the login retry bug (#123)", not "#123".
- A ticket a person can't read is rewritten, title and body, before work on it starts.

## Keep checklists in step

- Keep each ticket's checklist and its PR's checklist in step as the work is built, checked and delivered. Track those
  stages separately. If a checklist is missing, add one from the ticket's requirements.
- Before editing, reread each ticket, PR and parent tracker it touches in full, and keep changes others made.
- Tick a met item only with its proof beside it: a test, an observation, an approval or a merge. Leave an unmet or
  unverified item unticked, and say beside it what remains. Untick an item when its proof no longer holds.
- Recheck a parent tracking issue against its own rules when the proof changes. Tick a grouped item only when every
  part is done, and untick it when any part stops qualifying.
- Before reporting the work done, reread the saved checklists in the tracker and on GitHub. Check them against the
  work, and report any update you couldn't make.

## Work in a worktree

- Make every change to a repo in a worktree this session created.
- Switch branches, check out or pull only there: another session may be using any other folder, and a switch changes
  its files.
- Update local `main` with `git fetch origin main:main`. It fails while any worktree has `main` checked out.
- Before you finish, push every commit worth keeping. Treat `/private/tmp` as disposable.
- After the task is pushed and checked, delete the temporary clones, finished worktrees, backups and scratch files it
  created. Keep everything else.

## Share the repo with other sessions

Other sessions, and I, change the same repos and tracker while you work.

- Act only on branches, commits and PRs this session created. Leave others' commits, uncommitted files and PRs alone
  unless I ask for that action. Before a push, delete, retarget or commit, check that each commit is yours. When
  someone else's commits sit on top of yours, ask first.
- Read state again right before each write, in the same turn, not at the start of the task. Before claiming a ticket,
  check its state and assignee. Before filing or closing one, or reporting something missing, run the check again: a
  stale ticket hands someone work that is already done. If anything changed, stop and compare.
- Before rewriting a ticket's body, ticking it, writing its ruling into a decision record or opening the PR, read the
  whole body again. A line like "unless the owner says otherwise" may have been filled in since. Before committing,
  reread the tickets whose rulings the branch follows.
- Before deciding files or work are lost, check the current branch, `git status` and `git reflog`: another session
  may have switched branches. Check the current branch before every commit and push, and the branch's base before
  pushing. Never run `git checkout .` on the whole tree.
- GitHub keeps each body's earlier versions in the GraphQL field `userContentEdits`. Restore an overwritten body from
  there.

## Use git this way

- Run `git status --short`, then stage by path only the files you changed in this turn. Leave other changes unstaged
  and say so. Never `git add -A`. Commit by path too, `git commit -- <paths>`, since I may have staged files.
- Name branches `<type>/<name-with-dashes>`, such as `fix/login-retry`. The types are `feat`, `fix`, `chore`, `docs`,
  `refactor`, `test`, `prototype` for throwaway spikes, and `research` for investigations.
- Write PR bodies, merge request descriptions and change summaries with the `pr-description` skill, on top of the
  writing rules.
- Before each push to a branch with a PR, reread in full its PR body, the changelog entries and docs it adds, and the
  tickets it closes. Check each fact against its source as it is now, and fix or delete what no longer holds.

## Skills to load

- Before deleting or rewriting code or a comment you didn't write in this task, load `why-this-exists`, the skill that
  finds out why code exists.

## Keep your skills in the skills repo

- Create a skill that serves more than one project in the `skills/` folder of the skills repo (maximsan/my-skills),
  then link it from `~/.agents/skills` and `~/.claude/skills`. A Claude Code hook refuses a write into a skill folder
  under `~/.agents/skills` or `~/.claude/skills` when the file lands outside the skills repo.
- Leave a skill installed from a package unchanged, because its next update replaces any change. Tell me what should
  change instead.
