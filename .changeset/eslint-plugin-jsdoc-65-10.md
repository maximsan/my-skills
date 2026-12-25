---
"claude-rules": patch
---

Updated `eslint-plugin-jsdoc`, the lint plugin that checks doc comments, from 65.9.3 to 65.10.0.

- Old: the update of every package in PR #67 left it at 65.9.3. 65.10.0 was then under a day old.
- New: it is at 65.10.0.

pnpm installs a new version only once it is a day old. Its `minimumReleaseAge` setting is 1440 minutes by default.

65.10.0 brings three fixes and one new option. The repo's lint reports the same findings as with 65.9.3:

- Two fixes and the new option are in lint rules that the repo's rule set leaves off: `check-line-alignment`,
  `sort-tags` and `require-throws`.
- The fix to the `require-returns` and `require-yields` rules applies only to the `flat/recommended-tsdoc` rule set.
  The repo uses `flat/recommended-typescript-flavor-error`.

65.10.1 was under a day old when this update was made, so it is left for a later update.
