---
"claude-rules": patch
---

`add-app` and `doctor` messages no longer assume an app has a team. A folder or `CLAUDE.local.md` committed in an
app's repo is now called the app's. Two fix lines changed:

- A committed `CLAUDE.local.md`: run `git log -- CLAUDE.local.md` to see why it was committed.
- An ignore line that un-ignores your notes: remove that line, because the tool never changes an ignore line it
  didn't add.
