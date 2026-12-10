## 2026-12-10 — One debug skill on the Macs

Two skills answered "debug this": the repo's `debug` and the package skill `diagnosing-bugs`. A package skill is
never edited, so the Macs get a new `debug` that combines both. Once `setup` writes the typed-only list,
`diagnosing-bugs` loads only when typed as `/diagnosing-bugs`; today it also loads by itself.

From `diagnosing-bugs`:

- hide secrets;
- build a check that fails on this exact bug before forming any cause;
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
- New: `<git dir>/debug/<short-name>/` on the Macs, so git never commits it and each worktree has its own. The task
  flow keeps the task folder.

The old `debug` stays with the task flow, in `task-flow/skills/debug/`.
