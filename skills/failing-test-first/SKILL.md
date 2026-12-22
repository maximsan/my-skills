---
name: failing-test-first
description: "Bug fixes: write a test that fails on the bug, then fix it. The test stays to catch the bug if it returns. For new features, use tdd. To find the cause after two failed fixes, use debug."
---

# Write the failing test first

For a bug, the failing test is the reproduction. Until a test fails on the
bug, the cause is a guess. A fix without that test has no proof it did
anything. The test then stays, to catch the bug if it comes back.

Load `tdd` first: it holds the red-then-green loop and what makes a good
test. This skill adds what a bug fix needs on top of it.

## Write the test from the symptom

- Use the inputs from the report, and assert the result the user expected.
  Write it from the symptom, never from a theory about the cause or from
  what the code does now.
- Show the failing output and the passing output. When `debug` handed over
  the bug, put both into its ledger, the `debug.md` file it keeps. In the
  task flow, put them into `progress.md`.
- Change only the code that fixes this bug. Fix anything else you notice
  in a separate commit, after the test passes. Otherwise nobody can tell
  which change fixed the bug.
- After the fix, run the whole test suite.

## Tell a real red from a false one

Read the failure message, not just whether the test is red.

**False reds:** the test failed but proves nothing.

- An import error, a typo or a syntax error in the test itself.
- A missing fixture or mock, so the test never reached the code under test.
- The wrong file ran, or the test name filter matched nothing.
- A snapshot test with no stored snapshot: its first run fails, then writes
  one.
- A timeout caused by the machine, not the code.

**The check:** the failure message describes the symptom. For "duplicate
charge on retry", a real red says `expected 1 charge, got 2`. A message
like `Cannot find module` means the test is broken.

**False greens:** they look like success.

- The test never ran: `npm test -- wrong/path` prints `0 tests` and exits 0.
- An async assertion isn't awaited, so the test ends before it runs.
- The test only checks that a mock was called. It passes even
  when the result the code returns is wrong.
- The test asserts what the code does now, because it was written from the
  code instead of the symptom.

Before trusting a green, confirm the test count rose by the number of tests
added.

## When the test passes before the fix

Stop, and leave the test as it is. One of these is true:

- **The test doesn't reproduce the bug:** wrong inputs, wrong layer, or the
  wrong one of several code paths.
- **The bug needs other conditions:** a certain state, a race, real data, a
  second call.
- **The bug is already fixed,** by someone else or by a dependency update.

Name the likeliest one and the next check. Never edit the assertion until it
goes red. A test edited until it fails proves nothing about the bug.

## Name the test after the behaviour

`retries once on 401` outlasts `fixes ORD-123`. When the fix is subtle, add a
one-line comment saying what the test defends, so nobody deletes it as
redundant.
