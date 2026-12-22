## 2026-12-23 — Scripts use Node's own start check

A test loads a skill script to check its functions. Loading a file runs its last line too, so each script must run its
work only when Node was started with it. Each script now ends with `if (import.meta.main) main(…)`. Node sets
`import.meta.main` to true only in the file it was started with, including through a link.

- Old: `disk-audit` and `github-tracker` each kept a copy of `runs-as-script.mjs`, a helper that made this check by
  comparing paths. A test kept the two copies identical.
- New: no helper and no copies. Each skill folder needs nothing from another, so a skill copied alone, as
  `npx skills add` does, still runs.

The repo now needs Node 22.18 or a later 22, or Node 24.2 or later. Those versions added `import.meta.main`.
