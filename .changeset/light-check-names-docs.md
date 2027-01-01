---
"claude-rules": patch
---

The common rules say that a docs-only change gets a light check, not the full checks.

- Old: the rule's examples of static text were page text and one link. It didn't say whether docs count.
- New: the rule names docs. It also names the checks that run on push as an example of a light check.

The `review-and-fix` skill follows the rule too. Before, it ran the repo's check script for every change, docs
included.
