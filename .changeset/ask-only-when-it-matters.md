---
"claude-rules": patch
---

The common rules say when to ask before a choice and when to just proceed.

- Old: the agent had to ask whenever a step could go more than one way. Read literally, that covered routine steps
  too.
- New: the agent asks when a request is unclear, or when a choice changes the result or is hard to undo. Otherwise,
  it takes the usual option without asking.
