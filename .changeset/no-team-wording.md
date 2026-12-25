---
"claude-rules": patch
---

`add-app` and `doctor` messages no longer assume an app has a team. A folder or `CLAUDE.local.md` committed in an
app's repo is now called the app's. The fix for a committed `CLAUDE.local.md` is now
`git log -- CLAUDE.local.md`, which shows why it was committed.
