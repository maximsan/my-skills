---
name: why-this-exists
description: "Removing code: before deleting or rewriting code or a comment this task didn't write, when asked \"can I remove this\", or when a reviewed diff does either. Finds out why the code or comment exists before it goes."
---

# Why does this code exist?

Code that looks pointless is often a fix. Someone hit a bug, added a guard,
and moved on. Delete it and the bug comes back, usually silently and usually
not on the machine used for testing. Treat such code as Chesterton's fence:
find out why it was put up before taking it down.

**First, check whose code it is:** compare the diff with the base commit.

- A block that shows as an addition was written in this task. When the
  approach has changed, delete it.
- The steps below are for code that was already in the repo.

Work down the steps, and stop at the first that gives the answer.

## 1. Does a test cover it?

Find every caller of the block. Then comment the block out, run the tests,
and restore it: `git diff -- <file>` then shows none of this step's edits.
This is the cheapest check and the most reliable, whatever the history looks
like.

When a test's assertion fails, read what it asserts: that assertion is the
reason the code exists. A build or lint error, such as an unused import, is
not a covering test.

When nothing fails, the risk is higher, not lower: nothing will flag the
behaviour when it breaks. Go on to step 2.

## 2. Does the code look oddly specific?

General design doesn't produce arbitrary conditions such as:

```js
if (status === 409 && attempt === 0) { ... }
```

That is almost always a response to a real incident. So are a magic number,
a named exception for one case, a retry count, a timeout that isn't a round
number, and an `if` that excludes one value. Read any nearby comment, and the
function's other branches: a lone special case among general ones is a
patch. Step 2 only flags a patch; go on to step 3 for its reason.

## 3. What does the history say?

```
git log -L 34,48:src/auth/useLogin.ts   history of just those lines
git log -S'attempt === 0' --oneline     every commit that added or removed that string; the oldest is where it arrived
git show <sha>                          the full message; --oneline hides the body
```

Use `git log -S` when `-L` comes back thin. It searches the whole repo for
the string, so it still works after the code moved or the file was renamed.

Signs the code is load-bearing:

- the message mentions a fix, bug, regression, incident, hotfix, or a ticket
  number;
- a test was added or changed in the same commit;
- the lines are newer than the code around them, so they were patched in
  later;
- the commit is small and surgical, not part of a broad change.

## 4. When the trail ends in a squashed commit

A squashed commit usually keeps the original messages in its body and names
the pull request in its subject. `git show <sha>` prints both. When `gh` is
installed, `gh pr view <number>` shows the PR's description and discussion,
where the reason is often written.

When none of that answers it, the reason is unknown, not absent.

## Comments

The same steps apply to a comment, except step 1: no test covers a comment,
and nothing fails when one is lost. Go straight to step 3, with `git log -L`
over its lines or `git log -S` on a distinctive phrase.

**The quiet failure is rewriting, not deleting.** The code changes, the
comment now reads as stale, and it gets updated to describe what the code
does now. That is how a warning disappears. A comment that contradicts the
change is evidence about the change: account for it before overwriting it.
Sometimes it says the change is wrong.

A comment is load-bearing when it says why, not what:

| Safe to update | Load-bearing: find out why first |
|---|---|
| Restates what the line does | Names a bug, ticket, incident or CVE |
| Describes a parameter the signature already shows | Names a browser, version, device or vendor quirk |
| A heading over an obvious block | Says "don't", "must" or "order matters", or explains an ordering |
| | Explains a workaround, or why the obvious approach wasn't used |

Treat a load-bearing comment like load-bearing code. When the change makes
it wrong, say what it warned about and why that can't happen again.
Rewriting a "why" comment into a "what" comment is a deletion.

## What to do with the answer

Say what you found before changing anything: what the code does, when it
arrived, and why.

| Found | Do |
|---|---|
| A test covers it | Keep it, or change the test on purpose and say why |
| The commit mentions a fix, bug or ticket | Keep it, unless you can explain why the original problem can't recur. Write that explanation where the removal is recorded: the commit message or the PR |
| Nothing calls it, nothing tests it, and the history explains nothing | Remove it, and say what you checked |
| Can't tell | Keep it, and ask the user |

Keeping unknown code sometimes leaves dead code in place. That is the right
trade: a stale line costs almost nothing, and a returning bug costs a day.

## When reviewing a diff

Run the same steps on each deleted or rewritten block, reworded comments
included. For a reworded comment, read the old text too.

- A diff that also deletes or weakens a test covering the block is a finding
  on its own: that test is often the only record of why the code existed.
- When the commit that added the block mentions a fix, bug, regression or
  ticket, removing it is a finding, whatever the plan said.
- A removal you can't trace is reported as unverified, not accepted.
