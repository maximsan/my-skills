## 2026-12-23 — The repo needs Node 26

- Old: the `claude-rules` command and the skill scripts ran on Node 18 or newer.
- New: they need Node 26 or newer. On older Node, `claude-rules` stops with a message saying so.

The decision record, [0001](../docs/adr/0001-one-repo-sets-up-every-mac-and-project.md), picks Node 26 for the repo's
tools. The skill scripts need it now: each one ends with `if (import.meta.main)`, which Node 22.18 and 24.2 added. That
check tells a script started by `node` from one a test imports, also when the script is started through a link.

**Cost:** every machine that pulls this repo needs Node 26 first.
