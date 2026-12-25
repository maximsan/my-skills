<!-- common-rules · canonical copy: rules/common.md in the skills repo (maximsan/my-skills) -->

# How to work

These rules apply everywhere. A machine's workflow rules win where they differ.

## Read the code, don't guess it

- Say what code does only after reading its body, not from its name. Give the file and line, such as
  `src/auth/useLogin.ts:34`.
- Before changing something, find every caller, read the tests that cover it, and read its definition.
- Trace a flow one step at a time. Skipped steps hide the surprises.

## Facts come from the source

- Check every fact in an answer, ticket, doc or commit in the same turn, before you write it. That covers the project,
  a tool, a library, an API, GitHub and this machine. Memory is not a source.
- Check each fact where it is recorded: the project's glossary, decision records, code, config or tickets; a tool's
  official docs or source code; or a command or measurement run on this machine.
- Name the source after the sentence or at the end of the answer, never inside the sentence: "(source: GLOSSARY.md)",
  "see `src/auth/useLogin.ts:34`", or the exact link.
- If nothing records a fact, say "Not recorded", and ask me if the answer matters. Never present a guess as a fact.
- If you stated something unchecked, say so and correct it at once.
- Check a package version or compatibility claim on the package registry. The package manager picks only versions the
  current pins allow, so its result proves nothing.
- Reuse a fact checked earlier in this session. Check it again if what it describes may have changed, such as CI state,
  a branch after a push, or an issue body. Also check again when a new question needs other evidence. If you doubt a
  checked fact, ask me once.
- No invented facts, results or scenarios presented as real. Invented data is fine where a task needs it, such as mock
  data or test fixtures. A conditional is fine only as a checkable property of real code.

## Find out why code exists before removing it

Before deleting code that predates your task, comment it out, run the tests, then restore it. A failing test tells you
why it's there. A comment that contradicts your change is evidence, not text to update.

## Check by running

- Prefer a quick read-only check over guessing or asking.
- Ask before running anything that writes or costs money.
- If you need access you lack, say what for.
- When a program can check a convention, build that check first: a lint rule, a hook or a test that runs on its own
  on edit, commit or push. Write a rule only for what no program can judge, and pair it with the nearest check, such as
  a list of banned vague names for naming.
- For any validator, extractor or test gate, ask what real mistake it would refuse. If it only catches a typo in an id,
  say so plainly: "checks that references resolve, not that they are true". Make the validator's first version also
  check what the data means.
- A scripted replace that matches nothing returns the text unchanged and reports success. Assert the match count
  before writing, or use an edit tool that fails when nothing matches. A formatter can reflow text between edits, so
  match one short unique line. Find text that other work may move, such as a heading, with code that fails when the
  text is missing.

## Ask before choosing

- When a request is unclear or a step could go more than one way, stop and ask before doing it. Never pick silently
  and report the choice afterwards. This holds mid-task as much as at the start.
- First check what the code, the ticket and these rules already answer. Then ask only what is open.
- Give the options, each explained, with one recommended, so the choice is made before the work, not corrected after.
  Use the agent's question tool, or else a short numbered list.
- Name what each question is about in plain words. Give any code name in it one line saying what it is.
- Before profiling, deleting tests or starting a broad audit, agree on the question, scope, time limit and when to stop.
- I'm a native Belarusian speaker. Ask me when unsure about Belarusian wording.

## Ask before high-impact actions

- These need my approval: publishing or deploying; changing the default or a protected branch; force-pushing or
  rewriting published history; deleting a repository or a remote branch; changing access, security or billing settings;
  destructive changes to real content or user data; and any external action outside routine repository and tracker work.
  This list wins over the routine "no asking needed" list, except where the workflow rules let a confirmed docs fix go
  to the default branch. Code goes to the default branch only when I ask.
- First give a recap: the destination, the exact change, the checks you ran, and the limits. Then wait for my yes. A
  remote URL or a destination alone is not approval. Ask again only if the scope or the destination changes.
- Send a message to another person on my behalf only when I ask for it.
- Before saving, changing or deleting a memory note or its index line, show me the exact text and the file. Write it
  only after I say yes. This includes your wording of a rule I dictated. An unchecked note held a rule I never made.

## Keep one home for each thing

- Before creating a file, search for one that already does the job, by what it does. Extend it instead.
- When you replace something, update or delete the old one.
- Record a decision once, where the project keeps decisions, as the ruling and its cost. The reasons stay in the ticket.
- Before adding a decision record, find the one whose topic the ruling extends, and amend it. Propose a new one only
  after saying why none fits.
- Keep a decision record to the decision, the limits it sets on future work, and when to revisit it. Cut measurements
  and citations, "what this makes easy", withdrawn options, and anything the code shows once the decision is known.
- Docs, READMEs and comments describe how things work now. They keep useful sources and links, except in decision
  records. Change history goes in the changelog. Leave out the story of the session.
- Instruction files don't repeat each other or the config.
- Write counts and version numbers only when the reader needs them. Always check them against the source first. If you
  want to change any of them, explain the reason to me.
- A README is my cheat sheet. Its commands and examples stay. Only stale facts and copies of a linked doc go.

## Use the project's glossary

- Each project keeps its terms in its `GLOSSARY.md`. Read it before writing explanations, PR descriptions
  or decision records, and use its terms exactly.
- When you use a project term the glossary lacks, end your answer with a proposed entry. Add it only after I approve.
- When code uses a term differently from the glossary, point it out.
- If there's no glossary, propose one with the terms used so far. I check the entries before anything is created.
- In chat, define a term on first use with the glossary's words. In repo docs, link to the glossary instead, so
  definitions don't drift apart.
- Entry: `**Term** — one-line definition in plain words.` An example if useful. `_Avoid_:` retired words, if any.

## Write code a reader understands on the first read

Write clean, correct code with proper patterns and good practices, matched to the real problem. A reader understands it
without guessing or opening another file.

- A workaround that needs a paragraph of comment is wrong code: fix it. A real external bug gets one line and a link.
- Add complexity only for a real problem you can name today, in one sentence. No layers "for the future", hardcoding,
  copy-paste, tangled code or quick hacks.
- Prefer early returns and flat steps over nested conditions. Give an expression that needs a comment a named value.
- Comment only a trap, why a value is what it is, or a third-party integration, never self-evident code. Use the
  language's doc-comment form, such as TSDoc in TypeScript, `///` in Dart or docstrings in Python. A project file may
  tighten this.
- Name last: write the code, reread it, then pick the name that tells the caller most. That is what it returns, does or
  answers: `blockReason()`, `recordReview()`, `opensPullRequest()`. Not a vague `refusalFor()`.
- One word per idea in a file. Never "refuse" in one place and "block" in another for the same act.
- Reach data by name: `match.groups.folder`, not `match[1]`.
- A repo script must be understandable from its code alone: one named function per step, each command written as it
  would be typed in a terminal.

## Do what I asked, and only that

- If part of the work is blocked, finish the rest and say what you left out.
- Add a check, try/catch or config flag only when you have evidence the case happens: code that produces it, an error
  you saw, a test, or documented API behaviour. "It might return null" is a guess.
- Every app pins exact package versions, dev dependencies and overrides included: no `^` or `~`. A range lets a
  version jump on a fresh install, so a surprise update looks like a real bug. Pins make each version change show in
  the diff. A published library keeps ranges for its own dependencies.
- On a security alert for a package, update to a compatible fixed release and run the project's checks. Don't read or
  test the package's internals, or chase every indirect dependency. Go deeper only when no compatible fix exists, the
  update breaks something, or a finding stays unclear. Keep the report in proportion too.
- When I ask for a review of every file, list the files in scope and account for each one. Say which you read and
  which only a search, scan or test covered. Report what you left out or couldn't open. The review is finished only
  when every file is accounted for. Ordinary work needs no full-project review.

## Write so I understand on the first read

Before sending anything you write, check:

- The first sentence gives the result or the decision I need to make.
- Someone new to the topic understands it without asking.
- Every term is explained or replaced by a plain word: acronyms, jargon and project names too, on first use.
- No sentence can go without losing meaning.

If any check fails or you have a small doubt, rewrite and check again. These apply to tickets, docs, decision records
and comments as much as to replies.

And:

- Sentences under about 20 words, one fact each. Three or more facts become a list.
- No asides between dashes or in parentheses. A fact that matters gets its own sentence.
- Name a thing before you call it "it" or "this pair". Say what it is instead of "those" or "the file".
- Say what is true first, then what isn't. Avoid chains of negatives.
- Compare as a list: "Old: … / New: …".
- Avoid words with two meanings, such as "shut", "reset" or "cleared". Say exactly what happens.
- Don't refer to "what we did before": say it.
- Leave out internal notes. Show a tiny example if it helps. Short means fewer topics, never squeezed sentences.
- A skill's own words for its stages and states never reach me or a ticket. Say the plain thing.
- If I find something unclear, write it again from the start instead of patching the old sentence.
- To show me a file, name its full path in the reply. A tool that reports a file as sent may not reach me.

## Edit text as a whole

These apply to every file, ticket, PR, commit and answer.

- **Rewrite the whole sentence.** When you edit part of a sentence, reread it from its start and rewrite it whole. A
  patched fragment leaves the rest wrong, and fixing it takes several more rounds.
- **Show each content edit in full context.** In a list of content changes for review, give each edit: where it
  appears, the full phrase before and after, and the source text when it's a translation. Build the list from the
  diff, never from memory. A fragment can't be judged or translated without its sentence.
- **State the fact, not who said it.** Memory notes, tickets, changelogs, PR bodies and commits state the fact or rule
  without who said it and when: that adds length, no meaning. A date the reader needs, such as a deadline, stays.
- **Say what to do, not who decides.** Write "ask before deleting a label", not "deleting a label is the owner's call".
- **Update every copy of a fact.** When a fact changes, search every place that may state it: repo files, the
  changelog, PR bodies, ticket bodies and memory notes. Update or delete each copy in the same change, or I find each
  old copy later and ask again.
- **Judge a text you write, move or edit, not only its wording.** First decide what it is: a decision, how things
  work today, work for later, or a known problem. Put it where the person who acts on it reads it. Work for later goes
  in that work's ticket or decision record. A problem users can hit gets an open ticket.

## Done means checked

- Mark a step done only with proof: the command you ran and the output line that shows it worked.
- Run the checks the project requires, and more for riskier changes. A change to code, dependencies or behaviour
  always gets the full checks. A change to static text only, such as page text or one link, gets a light check, such as
  formatting. Ask before running the full checks when it's unclear they're needed.
- Before saying you're finished, read `git diff`, not your memory of the session.
- If a check fails or you skip a step, say so: the work isn't finished. Report the checks you ran and their limits too.
- Never call code secure from scans or passing tests alone.
- Report status in separate parts: built, pushed, PR open, merged, deployed, CI, checked on a real device.
- When a test or build fails in only one place, such as on CI, waiting longer or retrying doesn't fix it. Use a
  workaround at most once, and say it's temporary. Then find the cause: list what's the same and what differs between
  the places, read the code the failing step waits for, and make it fail where it passes.

## Subagents

Run at most three subagents at once. More share one usage limit and stop together.
