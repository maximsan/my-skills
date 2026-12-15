---
name: github-tracker
description: "Keep tracked work current across projects when implementation, verification or delivery changes and before reporting completion. GitHub issues: before creating an issue, before the first edit on one, when writing or ticking acceptance criteria, when linking a sub-issue, or when rewriting an issue body."
---

# GitHub tracker

Use the checklist procedure with any tracker. Use the GitHub commands only for GitHub.

## Lookups

Use the project's equivalent lookups when specified. For GitHub projects
without their own lookups, run these inside the checkout with `gh` signed in.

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

## Writing new acceptance criteria

- Two to four per issue. More means the issue is too big.
- Each one is confirmed by a test or by one look at the running app.
- Confirmable: "Tapping a locked row opens the paywall".
- Not confirmable: "The layout holds at large text sizes". A quality goal
  like this goes in the description.
- A criterion that really matters becomes a test in the PR.
- Write them from the issue's requirements, never from what was built.
  Check each requirement against the code where applicable. Never reword
  a criterion to fit. Record each unmet requirement as a finding and open
  a follow-up issue after the checks above. Reuse an existing issue when
  it already covers the finding.
- Leave the criteria of older issues as they are.

## Keeping checklists current

When implementation, verification or delivery changes, update the ticket
and matching PR checkboxes. Track those stages separately. Before editing,
reread each affected ticket, PR and parent tracker in full. Preserve concurrent
changes. Add missing checklists from the ticket's requirements. Preserve
existing criteria when updating their status.

- Check every met requirement. On the same line record the evidence, such as
  a passing test, command result, observation, approval or merge.
- Leave unmet or unverified items unchecked. State what remains on the
  same line as each item. Uncheck stale items when their evidence no longer applies.
- Recheck parents against their own criteria whenever evidence changes.
  Closing a child alone proves nothing. If the parent gives no rule, tick
  the child’s box in the same turn its PR merges.
- Check a group only when every part qualifies. Uncheck it if any part
  stops qualifying. List unfinished parts on that line. Split only on request.

Before reporting completion, reread the saved checklists in the tracker
and code host. Verify them against current work. Report any update you
could not make.

## Writing to the tracker

- Outside the checkout, pass `-R <owner>/<repo>` to every `gh` call.
- Before every `--body-file`, check the file with `test -s <file>`. A failed
  `gh issue view … > file` still leaves an empty file, and `--body-file`
  then empties the body without an error.
- Link a sub-issue with `gh issue create --parent <parent>` or
  `gh issue edit <parent> --add-sub-issue <child>`. Through the API, send the
  child's database id, from `gh api repos/<owner>/<repo>/issues/<child> --jq .id`,
  with `-F`. `-f` sends the id as text, and GitHub rejects it with error 422.
