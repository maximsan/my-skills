## 2026-11-11 — The owner's own skills move into this repo

- Old: the owner's skills lived only in `~/.agents/skills`, with no history or backup.
- New: `disk-audit`, `pr-description`, `review-and-fix` and `using-zod` live in `skills/`.

What changed in them:

- Their scripts now pass this repo's lint. Apart from the symlink fix below, their behaviour is unchanged.
- `npm run typecheck` now covers the scripts at a skill's top level too, not only those in its `scripts/` folder.
- The scripts now run correctly through a symlink. Before, a script started through a link printed nothing.
- `npm test` runs their tests too, from each skill's folder and its `scripts/` folder.
- Lint holds a skill's scripts to the same rules as `cli/run.mjs`: no values written inline, and data reached by name,
  not by position. Their tests are exempt from both rules, so a test can keep its fixture values inline.

**Cost:** after merging:

- Replace the folders of `disk-audit` and `using-zod` in `~/.agents/skills` with symlinks to their folders in
  `skills/`.
- [`setup`](../docs/GLOSSARY.md) links `pr-description` and `review-and-fix`. Both skills name rule sections by their
  headings in `rules/common.md`. The global instructions get those headings only when `setup` builds them.
