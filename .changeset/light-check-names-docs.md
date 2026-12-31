---
"claude-rules": patch
---

The common rules say that a docs-only change gets a light check, not the full checks.

- Old: the rule named page text and one link as examples of static text. It didn't name docs, so an agent ran a
  project's full check after adding three lines to a doc.
- New: the rule names docs. It also names the checks that run on push as an example of a light check.
