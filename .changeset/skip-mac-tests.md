---
"claude-rules": patch
---

`main` no longer fails when GitHub has no Mac free for the tests.

- Old: GitHub cancelled the macOS job after 15 minutes without a machine, and the cancelled job made `main` fail.
- New: the macOS tests are a separate run, in `check-mac.yml`. When no Mac took the run, the check workflow deletes it and says the macOS tests were skipped. When a Mac is free, a failed test there fails `main`.
