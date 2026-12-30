---
"claude-rules": patch
---

`main` no longer fails when GitHub has no Mac free for the tests.

- Old: GitHub cancelled the macOS job after 15 minutes without a machine, and the cancelled job made `main` fail.
- New: the macOS tests are a separate workflow, `check-mac.yml`, which the check workflow starts.
  - No Mac free: the check workflow deletes the macOS run and says the tests were skipped. `main` can still pass.
  - A Mac free: a failed macOS test fails `main`.
