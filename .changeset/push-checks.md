---
"claude-rules": patch
---

Every push runs the push checks first, and GitHub runs its check workflow only on `main`.

- Old: GitHub ran the checks on Linux, macOS and Windows for every push to a pull request, and for every push to `main`. A Mac job often waited for a free machine or was cancelled, and then tested nothing.
- New: a `pre-push` git hook, `tools/push-checks.mjs`, runs `pnpm check` on your computer, then every test of each pushed commit on Linux in a Docker container. A failure stops the push.
- New: when Docker isn't running, the push stops with one line saying to start Docker Desktop. Every push runs the Linux tests.
- New: GitHub's check workflow runs on Linux, macOS and Windows only after a push to `main`. Windows can't run in a container on a Mac, so a branch is tested on Windows only once it lands on `main`. The macOS result doesn't decide whether `main` passes, because GitHub often has no free Mac machine.
- New: `pnpm install` registers the git hook in the repo's git config, as a named git hook. The git hooks of your global git config keep running beside it.
