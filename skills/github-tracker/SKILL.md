---
name: github-tracker
description: "GitHub issues: before creating an issue, before the first edit on one, when writing or ticking acceptance criteria, when linking a sub-issue, or when rewriting an issue body."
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

- When the work is done, tick each box it meets, in the PR body and in the
  issue, with what confirmed it: a test name or a command.
- Leave a box unticked only when it is unmet, and say why on the same line.
- A tracking issue lists other issues as checkboxes. Closing an issue ticks
  nothing there. Tick its box when the tracking issue's own rule says to,
  such as on merge. Without a rule, tick it in the same turn the PR merges.
- A box that covers several issues stays unticked until all of them are
  done. Note on that line which are left. Split the line only when asked.

## Writing to the tracker

- Outside the checkout, pass `-R <owner>/<repo>` to every `gh` call.
- Before every `--body-file`, check the file with `test -s <file>`. A failed
  `gh issue view … > file` still leaves an empty file, and `--body-file`
  then empties the body without an error.
- Link a sub-issue with `gh issue create --parent <parent>` or
  `gh issue edit <parent> --add-sub-issue <child>`. Through the API, send the
  child's database id, from `gh api repos/<owner>/<repo>/issues/<child> --jq .id`,
  with `-F`. `-f` sends the id as text, and GitHub rejects it with error 422.
