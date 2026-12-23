---
name: rule-author
description: "Rules and skills: checking an agent rule (CLAUDE.md, AGENTS.md) or a skill before it goes in, or reviewing one. Adds a checklist to writing-for-agents, which holds the method. Application code is reviewed with review-and-fix."
---

# Writing a rule or a skill

1. **Load `writing-for-agents`.** It holds the method: where each piece of
   text goes, steps that end on something checkable, and what to cut. This
   skill adds the checks it lacks.
2. Write or change the rule or skill with both.
3. Run the checklist below on it, and hand back the result.

## What this skill adds

- **The description names the neighbouring skill** when a similar request
  belongs there: "For the regression test once the cause is known, use
  failing-test-first."
- **Check every trigger phrase against the other skills' descriptions.**
  When two descriptions share a phrase, or one phrase sits inside a longer
  one, the request may load the wrong skill.
- **The body gives orders:** "Read the task file", not "you should read the
  task file". Use "you" only in text the agent writes for someone to read,
  such as a reply or a question to the user.
- **Each rule carries one short reason.** A rule whose reason is visible
  survives the odd case.
- **A skill's body stays at or under 2,000 words.** Past that, move what only
  some runs need into a separate file in the skill's folder.
- **A rule meant for every project names no project's paths.**
- **A skill that needs the user's approval still starts on its own.** Its
  first step looks for the approval in the chat. A skill with
  `disable-model-invocation: true` starts only when the user types its name,
  so no rule or other skill can load it.
- **Every path, file, skill and behaviour the text names exists.**
- **One request that should load the skill, and one close miss that
  shouldn't.**

## Checklist

Run it on every rule or skill you write. To review an existing one, run it on
that file.

- [ ] The description names the neighbouring skill wherever a similar request
  belongs there.
- [ ] No trigger phrase appears in another skill's description. List which
  descriptions were checked.
- [ ] The body gives orders, and uses "you" only in text written for a
  reader.
- [ ] Each rule has one short reason.
- [ ] The body is at or under 2,000 words.
- [ ] A rule meant for every project names no project's paths.
- [ ] A skill that needs the user's approval starts on its own, and its first
  step looks for the approval.
- [ ] Every path, file, skill and behaviour the text names exists.
- [ ] One request that should load the skill, and one close miss that
  shouldn't.

## What to hand back

For a review: each failed check, with its line and the replacement wording.

For a new or changed file: the full file, plus:

```
Replaces:           any rule or skill this changes or supersedes
Why it exists:      the times this actually came up
Should load on:     <request>
Should not load on: <close miss>
Checklist:          the boxes above, ticked
```

Then stop, and let the user approve it before it goes in.
