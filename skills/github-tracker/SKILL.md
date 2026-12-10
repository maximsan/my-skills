---
name: github-tracker
description: "GitHub issues: before creating an issue, before the first edit on a ticket, when writing or ticking acceptance criteria, when linking a sub-issue, or when rewriting an issue body."
---

# GitHub tracker

## Lookups

Run them inside the repo's checkout. Each needs `gh`, signed in.

- **Before creating an issue,** look for one that already covers it:
  `node ~/.agents/skills/github-tracker/tracker.mjs find <word>`.
  It lists every issue, open or closed, whose title or body mentions the
  word, newest first.
- **Before the first edit on a ticket,** check nobody else has it:
  `node ~/.agents/skills/github-tracker/tracker.mjs pickup <number>`.
  It prints the ticket's state, assignee and labels, and the open pull
  requests that name it.

Both stop with a message when a listing reaches 1,000 rows, because `gh`
cuts a longer list without saying so.

## Few, larger tickets

Before opening a ticket, name the open ticket for that area and ask whether
the new work belongs in it. One ticket per area; a ticket may carry sections.
Fewer means not adding tickets, not merging every existing one.

## Acceptance criteria

- Two to four per ticket. More means the ticket is too big.
- Each one is confirmed by a test or by one look at the running app. "Tapping
  a locked row opens the paywall" is confirmable; "the layout holds at large
  text sizes" is not, so it goes in the description.
- A criterion that really matters becomes a test in the PR.
- Write them from the ticket's requirements, never from what was built.
  Before ticking, check each requirement of the ticket against the code. An
  unmet requirement is a finding and a new ticket, never a criterion reworded
  to fit.
- Leave the criteria of older tickets as they are.

## Ticking

- When the work is done, tick each box it meets, in the PR body and in the
  ticket, with what confirmed it: a test name or a command.
- Leave a box unticked only when it is unmet, and say why on the same line.
- Closing a ticket ticks nothing in another issue. When a tracking issue
  lists the ticket, tick its box when that issue says to, such as on merge.
  Without such a rule, tick it in the same turn the PR merges.
- A box that covers several tickets is ticked when all of them are done.
  Leave it unticked and say so; split another issue's line only when asked.

## Writing to the tracker

- Outside the checkout, pass `-R <owner>/<repo>` to every `gh` call.
- Before every `--body-file`, check the file with `test -s <file>`. A failed
  `gh issue view … > file` still leaves an empty file, and `--body-file`
  then empties the body without an error.
- Link a sub-issue with `gh issue create --parent <parent>` or
  `gh issue edit <parent> --add-sub-issue <child>`. Through the API, send the
  child's database id, from `gh api repos/<owner>/<repo>/issues/<child> --jq .id`,
  with `-F`: `-f` sends text, and the API answers 422.
