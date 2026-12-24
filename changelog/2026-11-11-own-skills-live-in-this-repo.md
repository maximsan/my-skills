## 2026-11-11 — The owner's skills live in this repo

Old: no rule said which skills were the owner's. Each agent had to work it out, and could create a skill anywhere.

New:

- Every skill in `skills/` is the owner's. In `~/.agents/skills`, `disk-audit`, `github-tracker` and `using-zod` are
  links into `skills/`. `pr-description` and `review-and-fix` stay plain folders there until `setup` links them. The
  owner's other skills aren't in `~/.agents/skills`.
- `rules/workflows/github-flow.md` says to create a new shared skill here and link it, and to leave packaged skills
  unchanged.
- `cli/hooks/skill-home-gate.mjs` refuses a Claude Code file write into a skill folder under `~/.agents/skills` or
  `~/.claude/skills` that lands outside this repo. An entry in `~/.claude/settings.json` turns it on.
  Nothing writes that entry yet.

**Cost:** an agent can edit an owner's skill only after it moves here. Writes through a shell command, and other
agents' file writes, aren't checked.
