---
"claude-rules": minor
---

The repo uses pnpm, Vitest and Changesets, as [the decision record](docs/adr/0001-one-repo-sets-up-every-mac-and-project.md) decides.

- Old: npm installed the development tools. Node's built-in test runner ran the tests, started by
  `cli/test/run-tests.mjs`. Each changelog entry was a dated file in `changelog/`. `scripts/changelog.mjs` checked
  those files and joined them into a `CHANGELOG.md` that git ignored.
- New: pnpm installs the tools. `pnpm-workspace.yaml` lists one package, the repo itself. Vitest runs the tests.
  `CHANGELOG.md` is in git. Changesets adds each version's entries to it, each starting with the date of its commit.
  The 60 old entries sit under 1.0.0.

Every development package is at its latest version, pinned to one exact version, with no `^` or `~`.

- Old: CI ran the tests on Linux and Windows.
- New: it runs them on macOS too.
