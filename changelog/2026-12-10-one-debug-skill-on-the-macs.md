## 2026-12-10 — One debug skill on the Macs

Two skills answered "debug this": the repo's `debug` and the package skill `diagnosing-bugs`. A package skill is
never edited, so the Macs get a new `debug` that combines both, and `diagnosing-bugs` becomes typed-only.

- From `diagnosing-bugs`: hide secrets, build a check that fails on this exact bug first, raise the rate of a flaky
  bug, shrink the reproduction, rank 3 to 5 possible causes and show them before checking, prefer a debugger, and
  measure a slowdown before bisecting.
- From the old `debug`: the ledger re-read before every reply, a prediction written before each check, one log
  file per run checked to come from this run, and a change of approach after three checks that rule nothing out.
- The ledger moves from the task folder to `<git dir>/debug/<short-name>/`, so git never commits it and each
  worktree has its own.

The old `debug` stays with the task flow, in `task-flow/skills/debug/`.
