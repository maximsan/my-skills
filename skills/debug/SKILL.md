---
name: debug
description: "Debugging: \"debug this\", after two failed fixes, a failure or slowdown with no known cause, or before adding a guard for a case nobody can explain. Finds the cause with evidence kept in a ledger. For the regression test once the cause is known, use failing-test-first."
---

# Debug

Find the cause with evidence. The fix comes after, and it is small.

Parts of this skill are adapted from Matt Pocock's `diagnosing-bugs`, under
the MIT licence.

## The ledger

The ledger is one file that holds what each check proved, so nothing is lost
between replies. It lives in the repo's git folder, so git never commits it
and each worktree has its own:

```
<git dir>/debug/<short-name>/debug.md   the ledger: short, re-read every reply
<git dir>/debug/<short-name>/logs/      raw output, one file per run
```

Find `<git dir>` with `git rev-parse --absolute-git-dir`. Ask the user for
the short name when the bug has no ticket. When `debug.md` already exists,
carry on from its `Next:` line instead of starting a second ledger.

**Before every reply while debugging, re-read the ledger,** even for a
question that seems unrelated. Open the reply with one status line from it:

```
Ledger: H1 ruled out (C1) · H2 confirmed (C3) · H3 open · next: C4
```

Answer from what the ledger has established. Overturn an established fact
only with a check, and then mark every conclusion that rested on it.

**Hide secrets** in everything you show or write: put `<REDACTED>` in their
place.

## 1. Build a check that fails on this bug

Write the symptom into the ledger first: the exact error, or the wrong output
beside the expected one, plus the branch, commit and anything else that could
make this run differ.

Then build one command that goes red on this exact bug: a failing test, a
`curl` against a dev server, a CLI run diffed against a known-good output, a
browser script, or a replay of a captured request. Run it and show its
output.

- Make it faster and steadier once it works: narrower scope, pinned time,
  seeded randomness.
- For a bug that shows only sometimes, raise how often it happens until it
  can be studied: loop the trigger, add load, narrow the timing.
- When no such check can be built, stop. Say what you tried, and ask the
  user for an environment that shows the bug or a captured artifact.

**When it fails in one place and works in another,** such as CI against your
machine, list what is the same and what differs, read the code of whatever
waits or races, and build the smallest experiment that makes it fail where it
"never" does. A timeout or retry is a named stopgap, never the fix.

Shrink the reproduction until removing any one part makes the check pass.

## 2. Possible causes before checks

Write 3 to 5 possible causes, most likely first. For each, write what it
predicts you would see:

```
H2  retry fires before the token refresh resolves
    predicts: two POSTs in the log, the second before "refresh done"
```

A cause that predicts nothing observable can't be tested: sharpen it or drop
it. Show the list to the user before checking; they may rule one out at once.

## 3. One check at a time

Pick the cheapest check that tells the causes apart. Before running it, write
in the ledger what each result would mean:

```
C3  log request order in apiClient.post() and refreshToken()
    if H2: POST, POST, refresh done · if not: POST, refresh done, POST
```

A result that matches no prediction means the picture of the code is wrong:
say so and go back to step 2. Change one thing per run.

**Prefer a debugger to logs.** When you log:

- Tag every line, such as `[DBG C3]`, so one `grep` finds and removes them.
- Log values at the boundaries of the suspect code, with an order key when
  sequence matters.
- Write each run to its own file in `logs/`.

**For a slowdown,** measure a baseline first, then bisect.

## 4. Believe a log only when it is from this run

1. **Did the code run?** Count the tags: `grep -c "\[DBG C3\]" logs/03.log`.
   Zero hits is a finding: the path never ran, or the build is stale.
2. **Is it this run?** Check timestamps and that the build is fresh.
3. **Does an absence mean anything?** Only when the line before it appeared.

Quote into the ledger only the lines that decide the check, usually under
ten, with the filter command that produced them.

## 5. Update the ledger after every check

- The result, with the quoted lines and the filter command.
- Each cause marked `open`, `ruled out` or `confirmed`, with the check that
  decided it. A ruled-out cause shrinks to one line.
- Anything now established, with its evidence: `file:line` or a check id.
- `Next:` the next check, or the fix.

## 6. When nothing narrows

After three checks in a row that rule nothing out, change approach:

- **Doubt the weakest established fact.** One of them is probably an
  assumption with a citation.
- **Bisect:** `git bisect` from a version that works, or halve the input
  until the symptom goes.
- **Ask for what is out of reach,** such as production logs or real data.
  Say exactly what, and which cause it decides.

## 7. Confirmed means it explains everything

A cause is confirmed when it explains every observation in the ledger and
points to a line, such as `src/auth/useLogin.ts:48`. Then:

1. Load `failing-test-first` for the regression test. The ledger's check and
   the shrunk reproduction are its inputs.
2. Remove every tagged log, and show `grep -rn "\[DBG " src/` printing
   nothing.
3. Write the confirmed cause into the commit or PR message.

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

## Cleanup
<the grep for [DBG and its output>
```
