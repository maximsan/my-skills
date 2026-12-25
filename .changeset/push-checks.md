---
"claude-rules": patch
---

Every push runs the checks first, and GitHub runs them only on `main`.

- Old: GitHub ran the checks on Linux, macOS and Windows for every push to a pull request, and for every push to `main`. A Mac job often waited for a free machine or was cancelled, and then tested nothing.
- New: git's `pre-push` hook, `tools/push-checks.mjs`, runs `pnpm check` on your computer, then every test on Linux in a Docker container. A failure stops the push.
- New: when Docker isn't running, the push stops with one line saying to start Docker Desktop. The Linux tests are never skipped.
- New: GitHub runs the checks on Linux, macOS and Windows only after a push to `main`. Windows can't run in a container on a Mac, so a branch is tested on Windows only once it lands on `main`.
- `pnpm install` registers the hook in the repo's git config. It runs beside the hooks of your global git config and replaces none of them.
