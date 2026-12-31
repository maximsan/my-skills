---
"claude-rules": patch
---

The limit of three subagents at once also holds when a skill asks for more.

The rule didn't say whether the rule or the skill wins when a skill asks for more. `implement-spec`, a skill from
Matt Pocock's plugin, asks for "maximum concurrency" and names no limit.
