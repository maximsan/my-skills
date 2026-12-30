// @ts-check
// The steps only a Mac has, shared by `setup`, which does them, and `doctor`, which only checks them.

import { removeOldRuleLines } from "../../task-flow/cli/commands/setup-steps.mjs";
import { taskFlowLayout } from "../../task-flow/cli/lib/layout.mjs";
import { agentPaths } from "../lib/agent-paths.mjs";
import { instructionPlaceStep, instructionSteps } from "../lib/instructions.mjs";
import { homePath } from "../lib/layout.mjs";
import { checkRulesSettings, claudeSettingsFile, withRulesSettings } from "./claude-settings.mjs";
import { turnOffCodexSkill } from "./codex-step.mjs";
import { PACKAGE_SKILLS } from "./package-skills.mjs";
import { ownerSkillSteps, packageSkillSteps } from "./skill-steps.mjs";

/**
 * Puts the settings that carry the rules into Claude Code's settings. An existing file is backed up first, and every
 * other setting is kept.
 * @param {import("../lib/contract.mjs").Context} context the run's files and home folder
 * @returns {import("../lib/contract.mjs").Step} the step
 */
export const updateClaudeSettings = ({ files, homeDirectory }) => {
  const settingsFile = claudeSettingsFile(homeDirectory);
  const shownPath = homePath(settingsFile, homeDirectory);

  return {
    title: `Claude Code's settings in ${shownPath}`,
    check: () => checkRulesSettings(files.readText(settingsFile), shownPath),
    apply: () => {
      const text = files.readText(settingsFile);
      const backupPath = text === null ? null : files.backUp(settingsFile);

      files.writeTextAtomic(settingsFile, withRulesSettings(text));

      return backupPath
        ? `the other settings are kept; the old file is at ${homePath(backupPath, homeDirectory)}`
        : "created";
    },
  };
};

/**
 * The steps for a Mac's skills: this repo's links, the skill Codex already has, and the package skills. The installs
 * come last, since they are the only steps that need the network.
 * @param {import("../lib/contract.mjs").Context} context everything the steps use
 * @param {boolean} hasTaskFlow whether the task flow's skills are linked too
 * @returns {import("../lib/contract.mjs").Step[]} the steps, in order
 */
export const macSkillSteps = (context, hasTaskFlow) => [
  ...ownerSkillSteps(context, taskFlowLayout(context.layout), hasTaskFlow),
  turnOffCodexSkill(context, "skill-creator"),
  ...packageSkillSteps(context, PACKAGE_SKILLS),
];

/**
 * What `doctor` checks on a Mac. With the task flow on, the task flow's own checks cover the instruction file, Claude
 * Code's place for it and the old rule lines.
 * @param {import("../lib/contract.mjs").Context} context everything the checks use
 * @param {boolean} hasTaskFlow whether the task flow is on
 * @returns {import("../lib/contract.mjs").Step[]} setup's own steps, of which doctor runs only the checks
 */
export const macStepsToCheck = (context, hasTaskFlow) => {
  const { claudeInstructions, codexInstructions, openCodeInstructions } = agentPaths(context.homeDirectory);
  const { githubFlowRulesFile } = context.layout;

  return [
    ...(hasTaskFlow
      ? [codexInstructions, openCodeInstructions].map((place) => instructionPlaceStep(context, place))
      : [
          ...instructionSteps(context, githubFlowRulesFile, [
            claudeInstructions,
            codexInstructions,
            openCodeInstructions,
          ]),
          ...removeOldRuleLines(context, githubFlowRulesFile),
        ]),
    updateClaudeSettings(context),
    ...macSkillSteps(context, hasTaskFlow),
  ];
};
