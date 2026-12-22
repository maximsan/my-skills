---
name: github-tracker
description: "GitHub issues: when implementation, verification or delivery changes, before reporting completion of tracked work, before creating an issue, before the first edit on one, when writing or ticking acceptance criteria, when linking a sub-issue, or when rewriting an issue body."
---

# GitHub tracker

## Lookups

Run them inside the repo's checkout. Each needs `gh`, signed in.

- **Before creating an issue,** look for one that already covers it:
  `node ~/.agents/skills/github-tracker/tracker.mjs find <word>`.
  It lists every issue, open or closed, whose title or body mentions the
  word, newest first.
- **Before the first edit on an issue,** check nobody else has it:
  `node ~/.agents/skills/github-tracker/tracker.mjs pickup <number>`.
  It prints the issue's state, assignee and labels, and the open pull
  requests that name it.

Both stop with a message when a listing reaches 1,000 rows, because `gh`
cuts a longer list without saying so.

## Few, larger issues

Before opening an issue, name the open issue for that area and ask whether
the new work belongs in it. Keep one issue per area; an issue may carry
sections. Open fewer new issues, and leave the existing ones as they are.

## Acceptance criteria

- Two to four per issue. More means the issue is too big.
- Each one is confirmed by a test or by one look at the running app.
- Confirmable: "Tapping a locked row opens the paywall".
- Not confirmable: "The layout holds at large text sizes". A quality goal
  like this goes in the description.
- A criterion that really matters becomes a test in the PR.
- Write them from the issue's requirements, never from what was built.
  Before ticking, check each requirement against the code. An unmet
  requirement becomes a finding and a new issue. Never reword a criterion to
  fit.
- Leave the criteria of older issues as they are.

## Ticking

Update the issue and matching PR checklists whenever implementation,
verification or delivery changes. Track these stages separately. Before
editing, reread every affected issue, PR and tracking issue in full.
Preserve concurrent edits. Build missing checklists from the issue's
requirements.

- Tick every met requirement. Record the evidence on the same line, such
  as a test name, command result, observation, approval or merge.
- Leave unmet or unverified items unticked. Say what remains on each line.
  Untick items when their evidence no longer applies.
- A tracking issue lists other issues as checkboxes. Closing an issue ticks
  nothing there. Recheck it whenever evidence changes.
  Tick its box when the tracking issue's own rule says to,
  such as on merge. Without a rule, tick it in the same turn the PR merges.
- A box that covers several issues stays unticked until all of them are
  done. Untick it if any part stops qualifying. Note on that line which
  are left. Split the line only when asked.

Before reporting completion, reread the saved checklists in the tracker
and code host. Verify them against the current work and report any update
you could not make.

## Writing to the tracker

- Outside the checkout, pass `-R <owner>/<repo>` to every `gh` call.
- Before every `--body-file`, check the file with `test -s <file>`. A failed
  `gh issue view … > file` still leaves an empty file, and `--body-file`
  then empties the body without an error.
- Link a sub-issue with `gh issue create --parent <parent>` or
  `gh issue edit <parent> --add-sub-issue <child>`. Through the API, send the
  child's database id, from `gh api repos/<owner>/<repo>/issues/<child> --jq .id`,
  with `-F`. `-f` sends the id as text, and GitHub rejects it with error 422.
