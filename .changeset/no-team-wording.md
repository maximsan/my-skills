---
"claude-rules": patch
---

`add-app` and `doctor` messages no longer assume an app has a team. A folder or `CLAUDE.local.md` committed in an
app's repo is now called the app's. Two fix lines changed:

- A committed `CLAUDE.local.md`: stop tracking it and keep the file with `git rm --cached CLAUDE.local.md`, commit
  that, then run `add-app` again. `add-app` and `doctor` give the same line.
- An ignore line that un-ignores your notes: remove that line, because the tool never changes an ignore line it
  didn't add.
