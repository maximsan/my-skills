---
"claude-rules": minor
---

The repo uses pnpm, Vitest and Changesets, as the decision record picks.

- Old: npm installed the tools. Node's built-in test runner ran the tests, started by `cli/test/run-tests.mjs`. Each
  changelog entry was a dated file in `changelog/`, which `scripts/changelog.mjs` checked and joined into an
  untracked `CHANGELOG.md`.
- New: pnpm installs the tools, and `pnpm-workspace.yaml` lists the root package only. Vitest runs the tests.
  `CHANGELOG.md` is tracked: Changesets adds each version's entries there, each starting with its commit's date, and
  the 60 old entries sit under 1.0.0.
- Every development package is at its latest version, written exactly. `eslint-plugin-jsdoc` stays at 65.9.3 until
  65.10.0 is a day old, because pnpm waits a day before installing a new version.
- CI runs the tests on macOS too.
