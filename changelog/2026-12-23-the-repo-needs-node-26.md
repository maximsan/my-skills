## 2026-12-23 — The repo needs Node 26

- Old: the `claude-rules` command and the skill scripts ran on Node 18 or newer.
- New: they need Node 26 or newer. On older Node, `claude-rules` stops with a message saying so.

The decision record, [0001](../docs/adr/0001-one-repo-sets-up-every-mac-and-project.md), picks Node 26 for the repo's
tools, the newest long-term-support release. The move comes now because each skill script ends with
`if (import.meta.main)`, which needs Node 22.18 or newer.

`import.meta.main` is true in the file `node` started, also through a link. It is false in a file a test imports.

**Cost:** every machine that pulls this repo needs Node 26 first.
