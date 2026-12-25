---
name: debug
description: "Debugging: something is broken, failing or slow with no known cause, \"debug this\", \"diagnose\", \"why does this happen\", after two failed fixes, or before adding a guard for a case nobody can explain. Finds the cause with evidence kept in a ledger. For the regression test once the cause is known, use failing-test-first."
---

# Debug

Find the cause with evidence before changing any code.

Parts of this skill are adapted from Matt Pocock's `diagnosing-bugs`
(Copyright (c) 2026 Matt Pocock, [MIT licence](https://github.com/mattpocock/skills/blob/main/LICENSE)).

## The ledger

The ledger is one file, `debug.md`, that holds what each check proved, so
nothing is lost between replies. Raw output goes into a logs folder inside
the ledger folder, one file per run. Where they live:

| | Ledger folder, `<ledger>` below | Logs folder, `<logs>` below |
|---|---|---|
| In the task flow | the task folder, `investigations/<app>/<TICKET>/` | `<ledger>/scratch/logs/` |
| Anywhere else | `<git dir>/debug/<short-name>/` | `<ledger>/logs/` |

- The task flow is on when `task-flow/rules/task-flow.md` is loaded.
- `git rev-parse --absolute-git-dir` prints `<git dir>`. Git never commits
  `<git dir>/debug/`. Each worktree has its own `<git dir>`, so it keeps its
  own ledgers.
- In a worktree, `<git dir>` sits inside the main checkout, and Claude's Write
  tool refuses it. Write and update the ledger there with shell commands.
- The short name is the bug's ticket. With no ticket, the task flow picks a
  short name and says which. Anywhere else, ask the user for one.

When `debug.md` already exists, carry on from its `Next:` line instead of
starting a second ledger.

Number each possible cause H1, H2… and each check C1, C2…. An established
fact is one the ledger backs with `file:line` or a check id.

**Before every reply while debugging, re-read the ledger,** even for a
question that seems unrelated. Open the reply with one status line from it:

```
Ledger: H1 ruled out (C1) · H2 confirmed (C3) · H3 open · next: C4
```

Answer from the established facts. Overturn one only with a check, and then
mark every conclusion that rested on it.

In the task flow, the user's question can change which cause you look for.
When it does, write a pivot checkpoint into the task folder's `progress.md`
before the next check. A pivot checkpoint is the three-line note on a change
of direction. `task-flow/rules/task-flow.md` gives its format.

**Hide secrets** in everything you show or write: put `<REDACTED>` in their
place. Build checks that read secrets from environment variables.

## 1. Build a check that fails on this bug

Write the symptom into the ledger first: the exact error, or the wrong output
beside the expected one. Add the branch, the commit and anything else that
could make this run differ.

Then build one command that goes red on this bug: a failing test, a `curl`
against a dev server, a CLI run diffed against a known-good output, a
browser script, or a replay of a captured request.

- Make it faster and steadier: a narrower scope, pinned time, seeded
  randomness.
- For a bug that shows only sometimes, raise how often it happens: loop the
  trigger, add load, narrow the timing.
- When no such check can be built, stop. Say what you tried, and ask the
  user for an environment that shows the bug, or a saved log, request or
  screenshot.

**When it fails in one place and works in another,** such as CI against your
machine, stop after the first timeout or retry and instead:

- list what is the same and what differs;
- read the code of whatever waits or races;
- build the smallest experiment that fails where it "never" does.

Fix the wait or race itself. Label any timeout added meanwhile as a stopgap.

Shrink the reproduction until removing any one part makes the check pass.

**Done when** one command you ran shows the user's exact symptom, gives the
same result every run or at a steady high rate, runs in seconds, and needs no
person to click. Write no possible causes before then.

## 2. Possible causes before checks

Write 3 to 5 possible causes, most likely first. For each, write what it
predicts you would see:

```
H2  retry fires before the token refresh resolves
    predicts: two POSTs in the log, the second before "refresh done"
```

A cause that predicts nothing you can observe can't be tested: sharpen it or
drop it. Show the list to the user before the first check. Re-rank when the
user answers.

## 3. One check at a time

Pick the cheapest check that tells the causes apart. Before running it, write
in the ledger what each result would mean, because a result read afterwards
can be made to fit anything:

```
C3  log request order in apiClient.post() and refreshToken()
    if H2: POST, POST, refresh done · if not: POST, refresh done, POST
```

A result that matches no prediction means the picture of the code is wrong:
say so, and go back to step 2. Change one thing per run: with two changes,
nobody can tell which one moved the result.

**Prefer a debugger to logs.** When you log:

- Tag every line, such as `[DBG C3]`, so one search finds and removes them.
- Log the values the code works with, such as ids, arguments and results.
  A line like `here` only shows that the code reached it.
- Log where data enters and leaves the suspect code. Log which path the code
  takes at each `if`, `switch` or `catch`. Add a timestamp or a counter when the order matters.
- Write each run to its own file:
  `npm test -- src/auth > <logs>/03-order.log 2>&1`.

**For a slowdown,** measure a baseline first, then bisect.

## 4. Believe a log only when it is from this run

1. **Did the code run?** Count the tags:
   `grep -c "\[DBG C3\]" <logs>/03-order.log`. Zero hits is a
   finding: the path never ran, the build is stale, or the wrong target ran.
2. **Is it this run?** Check the timestamps, that the build is fresh, that no
   output came from a cache, and that the right process wrote it. A stale log
   from an earlier run is the most common way a wrong cause looks confirmed.
3. **Does a missing line mean anything?** Only when the log line that should
   come just before it appeared.

Read a log through a filter, such as
`grep -n "\[DBG C3\]\|Error" <logs>/03-order.log | head -40`. Quote
into the ledger only the lines that decide the check, usually under ten, with
the filter command. When you skip unrelated lines, write one line in the
ledger saying what you skipped, so nobody mistakes them for a clue later:
`ignored: 40× "act() warning", unrelated`.

## 5. Update the ledger after every check, before you reply

- The result, with the quoted lines and the filter command.
- Each cause marked `open`, `ruled out` or `confirmed`, with the check that
  decided it. A ruled-out cause shrinks to one line.
- Each new established fact, with its evidence.
- `Next:` the next check, or the fix.

```markdown
# Debug: <ticket or short name>: <symptom in one line>

Symptom: <pasted error or wrong output> · expected: <what should happen>
Check: <the step 1 command>   Env: <branch @ commit, anything else>

## Established
- 401 triggers exactly one refresh: src/auth/refresh.ts:22, C2

## Causes
| id | cause | predicts | status |
|---|---|---|---|
| H1 | stale mock | error goes away with the real client | ruled out, C1 |
| H2 | retry before refresh resolves | POST, POST, refresh done | confirmed, C3 |

## Checks
### C3: request order
If H2: POST, POST, refresh done · if not: POST, refresh done, POST
Filter: grep -n "\[DBG C3\]" <logs>/03-order.log
    12: [DBG C3] post {attempt:1, t:...041}
    15: [DBG C3] post {attempt:2, t:...043}
    19: [DBG C3] refresh done {t:...090}
Result: H2 confirmed. 3 tags, all from this run.

Next: failing test for the retry order, then remove the [DBG] logs
```

## 6. When nothing narrows

After three checks in a row that rule nothing out, change approach:

- **Doubt the weakest established fact.** One of them is probably an
  assumption that only looks proven.
- **Bisect:** `git bisect` from a version that works, or halve the input
  until the symptom goes.
- **Ask for what is out of reach,** such as production logs or real data.
  Say exactly what, and which cause it decides.

Write the approach you chose in the ledger's `Next:` line.

## 7. Confirmed means it explains everything

A cause is confirmed when it explains every observation in the ledger and
points to a line, such as `src/auth/useLogin.ts:48`. While one observation
doesn't fit, it isn't confirmed. Then:

1. Load `failing-test-first` for the regression test. The ledger's check and
   the shrunk reproduction are its inputs. When no test can reach the bug
   the way real callers do, write that down as a finding.
2. After the fix, run the step 1 command on the original, unshrunk case, and
   show it passing.
3. Remove every tagged log and throwaway harness. Show
   `git grep -n --untracked "\[DBG "` printing nothing.
4. Write the confirmed cause into the commit or PR message.
5. Leave the ledger and the logs in place. In the task flow, `task-learn`
   reads the ledger later. Outside the task flow, the ledger and the logs are
   kept in `<git dir>`. Removing the worktree with `git worktree remove` deletes
   them. After that, the commit or PR message from item 4 is the only record
   of the cause.

## Report

When the cause is confirmed, or the search stops:

```markdown
## Cause
<one sentence, file:line>, or "not found" with what is left open

## How we know
<the deciding checks, by id, with the quoted lines>

## Ruled out
<one line each>

## Still open
<anything unexplained; "None" only when every observation fits>

## Checked
<the step 1 command passing on the original case, and the grep for [DBG with its output>
```
