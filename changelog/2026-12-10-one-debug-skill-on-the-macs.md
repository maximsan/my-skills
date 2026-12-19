## 2026-12-10 — One debug skill on the Macs

Two skills answered "debug this": the repo's `debug` and the [package skill](../docs/GLOSSARY.md)
`diagnosing-bugs`. A package skill is never edited, so the Macs get a new `debug` that combines both.

- Until [`setup`](../docs/GLOSSARY.md) runs: either skill can load on "debug this".
- After `setup`: `diagnosing-bugs` loads only when typed as `/diagnosing-bugs`.

From `diagnosing-bugs`:

- hide secrets;
- build a check that fails on this exact bug before guessing a cause;
- raise how often a flaky bug happens;
- shrink the reproduction;
- rank 3 to 5 possible causes and show them;
- prefer a debugger to logs;
- measure a slowdown before bisecting.

From the old `debug`:

- the ledger, re-read before every reply;
- a prediction written before each check;
- one log file per run, checked to come from this run;
- a change of approach after three checks that rule nothing out.

Where the ledger lives:

- Old: the task folder.
- New, on the Macs: `<git dir>/debug/<short-name>/`, where the short name is the bug's ticket or one the user gives.
  Git never commits this folder, and each worktree has its own.
- The task flow keeps the task folder.

The old `debug` stays with the task flow, in `task-flow/skills/debug/`.
