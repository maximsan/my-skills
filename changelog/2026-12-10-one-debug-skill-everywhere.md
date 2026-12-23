## 2026-12-10 — One debug skill everywhere

Two skills answered "debug this": the repo's `debug` and the [package skill](../docs/GLOSSARY.md)
`diagnosing-bugs`. A package skill is never edited, so `debug` is rewritten to combine both:

- Old: `debug` was written for the task flow only. On the Macs, `diagnosing-bugs` answered "debug this".
- New: one `debug` serves the task flow and the Macs.

When each skill loads:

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
- a change of approach after three checks that rule nothing out;
- a ledger line naming the log lines skipped as unrelated;
- in the task flow, the pivot checkpoint, written into `progress.md`, where `task-review` looks for it.

Where the ledger lives:

- Old: the task folder.
- New, in the task flow: the task folder, as before. Raw logs go into its `scratch/logs/`. `task-learn` reads the ledger.
- New, anywhere else: `<git dir>/debug/<short-name>/`, where the short name is the bug's ticket or one the user gives.
  Git never commits this folder, and each worktree has its own.
