---
"claude-rules": minor
---

`rules/common.md` and `rules/workflows/github-flow.md` now hold every agent's global rules.

Before, each agent read its own instructions, and they disagreed. Codex allowed comments on pull requests, while
Claude Code posted none. Some rulings sat in one agent's private memory notes, which only one project folder's
sessions saw. Now the two files hold the rules from both agents' instructions, each stated once. They also hold the
rulings from the memory notes. A rule every workflow needs is in `rules/common.md`. A rule about git, pull requests
and the tracker is in `rules/workflows/github-flow.md`.
