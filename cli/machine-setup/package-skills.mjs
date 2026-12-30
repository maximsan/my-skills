// @ts-check
// The package skills `setup` installs: skills from other people's repos, each with the repo it comes from. Never edited
// here. The choice is recorded in https://github.com/maximsan/my-skills/issues/20. `resolving-merge-conflicts` isn't
// here because its author removed it from the repo on 2026-09-24, so it can't be installed any more.

/** The agents a package skill is installed for, by the names `npx skills` gives them. */
const EVERY_AGENT = ["claude-code", "codex", "opencode"];

/** Claude Code has its own `skill-creator`, and `find-skills` is only for the other two agents. */
const WITHOUT_CLAUDE_CODE = ["codex", "opencode"];

/**
 * Skills that come from one repo and go to the same agents, so one command installs them.
 * @typedef {{ repo: string, agents: string[], skills: string[] }} PackageSkillGroup
 */

/** Matt Pocock's skills repo, which the task flow needs two skills from. */
const MATT_POCOCK_REPO = "mattpocock/skills";

/**
 * The package skills for a Mac.
 * @type {PackageSkillGroup[]}
 */
export const PACKAGE_SKILLS = [
  { repo: "anthropics/skills", agents: EVERY_AGENT, skills: ["frontend-design"] },
  { repo: "anthropics/skills", agents: WITHOUT_CLAUDE_CODE, skills: ["skill-creator"] },
  { repo: "vercel-labs/skills", agents: WITHOUT_CLAUDE_CODE, skills: ["find-skills"] },
  { repo: "shadcn/improve", agents: EVERY_AGENT, skills: ["improve"] },
  {
    repo: MATT_POCOCK_REPO,
    agents: EVERY_AGENT,
    skills: [
      "ask-matt",
      "claude-handoff",
      "code-review",
      "codebase-design",
      "diagnosing-bugs",
      "domain-modeling",
      "grill-me",
      "grill-with-docs",
      "grilling",
      "handoff",
      "implement",
      "implement-spec",
      "improve-codebase-architecture",
      "pr",
      "prototype",
      "research",
      "retro",
      "setup-matt-pocock-skills",
      "tdd",
      "teach",
      "to-questionnaire",
      "to-spec",
      "to-tickets",
      "triage",
      "wait-what",
      "wayfinder",
      "wizard",
      "writing-for-agents",
    ],
  },
];

/**
 * The package skills the task flow's own skills load, for every computer that runs it.
 * @type {PackageSkillGroup[]}
 */
export const TASK_FLOW_PACKAGE_SKILLS = [
  { repo: MATT_POCOCK_REPO, agents: EVERY_AGENT, skills: ["tdd", "writing-for-agents"] },
];
