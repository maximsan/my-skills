---
name: write-tests
description: "Tests for working code: \"write tests\", or raising coverage for code that already works. Writes tests modelled on the repo's own. For a bug fix, use failing-test-first. For new features, use tdd."
---

# Writing tests

This skill covers what goes inside a test, whichever skill orders the work.
The `tdd` skill's `tests.md` and `mocking.md` say what a good test and a good
mock are; this skill adds what they lack.

## 1. Name the model test file

```
Model: <path to the nearest existing test file>
```

Take from it where the file lives and its name, how setup is shared, where
the mocks live, and how tests are worded. The model file decides the runner
and the libraries. With no test file in the repo yet, recommend a runner and
ask the user.

Find the command that runs one test file in the repo's `CLAUDE.md`,
`AGENTS.md` or `package.json`. Before writing a mock handler or a test data
factory, search for an existing one, and name the file the search found.

In a React project with a React skill installed, load it for its examples.
Where they disagree with the model file, show both, recommend one, and ask
the user.

## 2. Fill the behaviour table

Read the source, then fill this before any test code:

| Behaviour | Input | What the user sees or the caller gets | Covered? |
|---|---|---|---|

List every branch that changes what the user sees or the caller gets,
including the edges the code handles: empty, `null`, an error response,
called twice, loading. The *Covered?* column matters most: "not covered:
layout only" is a decision, and a behaviour missing from the table is a gap
nobody sees.

## What not to test

Test only the rows of the behaviour table. These look like behaviour but
aren't:

- **Styling and classes.** They change for reasons that aren't bugs.
- **That a library works.** Its maintainers test it.
- **`displayName`, refs, and props passed straight through.** There is no
  logic to break.
- **Internal state.** Test what it causes.
- **A snapshot as the only assertion.** It shows that something changed, not
  that anything is wrong, and it gets updated on reflex.

## Finding elements

In any UI test, find an element by role, then label, then text, then test id.
A test id needs a one-line reason why nothing the user sees would do.

- Find a button by role, and the test fails when users can't reach it. That
  is a real bug.
- Find it by class, and the test fails on a rename.

## Shape of a test

Split each test into three parts, with a blank line between them: set up
the data, run the code, check the result. The blank lines are enough, so
leave out comments such as `// arrange`.

Never mock the code under test: the test would then pass with that code
deleted.

Check that a mock was called only when that call is the result itself,
such as a request the code must send.

## Translations

Use the real translations in tests. A faked translation hides a missing key,
which is exactly the bug users see.

## Before saying it is done

1. Run the tests, and show the real output line.
2. Confirm the test count rose by the number you added. A filter that matches
   nothing prints `0 tests` and exits 0.
3. Take the most important assertion, break the line of source it defends,
   run the test, show the failure, then restore the line. This is the only
   proof the test tests anything.

## Report

```markdown
## Model file
<path>, and what was taken from it

## Behaviours covered
<from the table>

## Not covered, on purpose
<each with why, or None>

## Proof
- Test run: <command and output line>
- Count rose by: <n>
- Broke <file:line>, got <the failure>, restored
```
