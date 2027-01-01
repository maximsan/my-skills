// @ts-check
// setup's step for Codex's settings: turn off the shared copy of skill-creator, which Codex also has built in.

import { join } from "node:path";
import { agentPaths } from "../lib/agent-paths.mjs";
import { homePath } from "../lib/layout.mjs";
import { changeSettingsFile } from "../lib/settings-file.mjs";
import { readCodexSkillState, skillOffEntry, withSkillOff } from "./codex-settings.mjs";

/** The skill in the shared skills folder that Codex has its own copy of. */
const BUILT_IN_SKILL = "skill-creator";

/**
 * Turns off the shared skills folder's skill-creator in Codex. An existing settings file is backed up first, and every
 * line in it is kept.
 * @param {import("../lib/contract.mjs").Context} context the run's files and home folder
 * @returns {import("../lib/contract.mjs").Step} the step
 */
export const turnOffCodexSkillCreator = (context) => {
  const { files, homeDirectory } = context;
  const { codexConfig, sharedSkills } = agentPaths(homeDirectory);
  const skillPath = join(sharedSkills, BUILT_IN_SKILL, "SKILL.md");
  const shownSkillPath = homePath(skillPath, homeDirectory);
  const shownConfig = homePath(codexConfig, homeDirectory);
  const entry = skillOffEntry(skillPath).trim().split("\n").join(" , ");

  return {
    title: `Codex's settings in ${shownConfig}`,
    check: () => {
      const state = readCodexSkillState(files.readText(codexConfig), [skillPath, shownSkillPath]);

      switch (state.kind) {
        case "off":
          return { status: "done", reason: `${shownSkillPath} is off, so only Codex's own ${BUILT_IN_SKILL} loads` };
        case "on":
          return {
            status: "blocked",
            reason: `its entry for ${shownSkillPath} doesn't turn the skill off, so it was left as it is`,
            fix: "Set  enabled = false  in that entry, then run setup again.",
          };
        case "unreadable":
          return {
            status: "blocked",
            reason: `${state.reason}, so it was left as it is`,
            fix: `Turn the skill off in ${shownConfig} yourself. As a table of its own, that is: ${entry}`,
          };
        default:
          return { status: "todo", reason: `turn off ${shownSkillPath}, because Codex has its own ${BUILT_IN_SKILL}` };
      }
    },
    apply: () => changeSettingsFile(context, codexConfig, (text) => withSkillOff(text, skillPath)),
  };
};
