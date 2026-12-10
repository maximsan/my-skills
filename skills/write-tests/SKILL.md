---
name: write-tests
description: "Tests for working code: \"write tests\", or raising coverage for code that already works. Writes tests modelled on the repo's own. For a bug fix, use failing-test-first. For new features, use tdd."
---

# Writing tests

For code that already works and has no tests. The `tdd` skill's `tests.md`
and `mocking.md` say what a good test and a good mock are; this skill adds
what they lack.

## 1. Name the model test file

```
Model: <path to the nearest existing test file>
```

Take from it where the file lives and its name, how setup is shared, where
the mocks live, and how tests are worded. The model decides the runner and
the libraries. In a React project, load the React skill for its examples;
where they disagree with the model, ask the user which to follow.

## 2. Fill the behaviour table

Read the source, then fill this before any test code:

| Behaviour | Input | What the user sees or the caller gets | Covered? |
|---|---|---|---|

List every branch that changes the last-but-one column. The last column is
the point: "not covered: layout only" is a decision, and a behaviour missing
from the table is a gap nobody sees.

## What not to test

- **Styling and classes.** They change for reasons that aren't bugs.
- **That a library works.** Its maintainers test it.
- **`displayName`, refs, and props passed straight through.** There is no
  logic to break.
- **Internal state.** Test what it causes.
- **A snapshot as the only assertion.** It shows that something changed, not
  that anything is wrong, and it gets updated on reflex.

## Finding elements

In any UI test, find an element by role, then label, then text, then test id.
A test id needs a one-line reason why nothing the user sees would do. A test
that finds a button by role fails when the button stops being reachable,
which is a real bug; one that finds it by class fails when a class is
renamed.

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
## Model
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
