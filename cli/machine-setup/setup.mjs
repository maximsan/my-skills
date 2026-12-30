// @ts-check
// `claude-rules setup`: once per computer.
//
// It checks the tools, then asks every time whether to turn on the task flow. It never assumes the answer, so it has
// no --yes. Then it gives the agents this repo's rules and skills:
// - on a Mac, always: Claude Code, Codex and OpenCode get the rules, this repo's skills and the package skills;
// - elsewhere, only with the task flow on: Claude Code gets the rules and the two package skills the task flow loads.
// It never uninstalls a skill, and never deletes a file of yours or a folder with anything in it.

import { agentPaths } from "../lib/agent-paths.mjs";
import { COMMAND_NAME } from "../lib/constants.mjs";
import { instructionSteps } from "../lib/instructions.mjs";
import { homePath, installCommand, spaceInPathWarning } from "../lib/layout.mjs";
import {
  assertGitHubSignIn,
  assertMacGitVersion,
  assertNotWorktree,
  checkTools,
  readCommandState,
} from "../lib/tools.mjs";
import {
  addAppQuestion,
  askTaskFlowQuestions,
  removeOldRuleLines,
  taskFlowFindings,
  taskFlowMayChange,
  taskFlowSteps,
  TASK_FLOW_NEXT_STEP,
} from "../../task-flow/cli/commands/setup-steps.mjs";
import { taskFlowLayout } from "../../task-flow/cli/lib/layout.mjs";
import { checkRulesSettings, claudeSettingsFile, withRulesSettings } from "./claude-settings.mjs";
import { turnOffCodexSkill } from "./codex-step.mjs";
import { PACKAGE_SKILLS, TASK_FLOW_PACKAGE_SKILLS } from "./package-skills.mjs";
import { ownerSkillSteps, packageSkillSteps } from "./skill-steps.mjs";

/** The "v" at the start of Node's version, e.g. "v20.11.0", which the findings line leaves out. */
const NODE_VERSION_PREFIX = /^v/;

/** The question setup asks on every run. It has no default answer. */
const TASK_FLOW_QUESTION = "Turn on the task flow?";

/**
 * @typedef {{ taskFlow: false }
 *   | ({ taskFlow: true } & import("../../task-flow/cli/commands/setup-steps.mjs").TaskFlowAnswers)} SetupAnswers
 */

/** The step setup shows when the task flow stays off. */
const TASK_FLOW_OFF = {
  title: "Task flow",
  check: () =>
    /** @type {import("../lib/contract.mjs").CheckResult} */ ({
      status: "skipped",
      reason: "you answered no, so nothing of it is linked or written",
    }),
};

/**
 * Whether this is a Mac, where setup does every step whatever the answer about the task flow.
 * @param {import("../lib/contract.mjs").Context} context the run's operating system
 * @returns {boolean} true on macOS
 */
const isMac = ({ platform }) => platform === "darwin";

/**
 * The files and folders setup may change, for the header's "May change" line.
 * @param {import("../lib/contract.mjs").Context} context the run's layout, operating system and home folder
 * @returns {string[]} the paths, as messages show them
 */
const mayChange = (context) => {
  const { layout, homeDirectory } = context;
  const paths = agentPaths(homeDirectory);
  const everywhere = [
    layout.instructionsFile,
    paths.claudeInstructions.path,
    paths.sharedSkills,
    paths.skillLockFile,
    paths.claudeSkills,
  ];
  const macOnly = [paths.codexInstructions.path, paths.openCodeInstructions.path, paths.codexConfig];

  return [
    ...[...everywhere, ...(isMac(context) ? macOnly : [])].map((path) => homePath(path, homeDirectory)),
    ...taskFlowMayChange(context),
  ];
};

/**
 * Puts the settings that carry the rules into Claude Code's settings. An existing file is backed up first, and every
 * other setting is kept.
 * @param {import("../lib/contract.mjs").Context} context the run's files and home folder
 * @returns {import("../lib/contract.mjs").Step} the step
 */
const updateClaudeSettings = ({ files, homeDirectory }) => {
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
 * Every step of a Mac's setup. The installs come last, since they are the only steps that need the network.
 * @param {import("../lib/contract.mjs").Context} context everything the steps use
 * @param {SetupAnswers} answers whether to turn on the task flow, and its own answers
 * @returns {import("../lib/contract.mjs").Step[]} the steps, in order
 */
const macSteps = (context, answers) => {
  const layout = taskFlowLayout(context.layout);
  const { claudeInstructions, codexInstructions, openCodeInstructions } = agentPaths(context.homeDirectory);
  const workflowFile = answers.taskFlow ? layout.taskFlowRulesFile : layout.githubFlowRulesFile;

  return [
    ...instructionSteps(context, workflowFile, [claudeInstructions, codexInstructions, openCodeInstructions]),
    ...removeOldRuleLines(context, workflowFile),
    updateClaudeSettings(context),
    ...(answers.taskFlow ? taskFlowSteps(context, answers) : [TASK_FLOW_OFF]),
    ...ownerSkillSteps(context, layout, answers.taskFlow),
    turnOffCodexSkill(context, "skill-creator"),
    ...packageSkillSteps(context, PACKAGE_SKILLS),
  ];
};

/**
 * The steps on any other system: the task flow's, when it is turned on.
 * @param {import("../lib/contract.mjs").Context} context everything the steps use
 * @param {SetupAnswers} answers whether to turn on the task flow, and its own answers
 * @returns {import("../lib/contract.mjs").Step[]} the steps, in order
 */
const otherSystemSteps = (context, answers) => {
  if (!answers.taskFlow) {
    return [TASK_FLOW_OFF];
  }

  const { taskFlowRulesFile } = taskFlowLayout(context.layout);

  return [
    ...instructionSteps(context, taskFlowRulesFile, [agentPaths(context.homeDirectory).claudeInstructions]),
    ...removeOldRuleLines(context, taskFlowRulesFile),
    ...taskFlowSteps(context, answers),
    ...packageSkillSteps(context, TASK_FLOW_PACKAGE_SKILLS),
  ];
};

/**
 * The setup command: once per computer.
 * @type {import("../lib/contract.mjs").Command<Record<string, never>, SetupAnswers>}
 */
export const setup = {
  name: "setup",
  title: "Set up this computer",
  summary:
    "Do this first, and again after a rule changes. On a Mac, gives Claude Code, Codex and OpenCode the rules and "
    + "skills. Asks whether to turn on the task flow, which adds its own rules, skills and bug-fix reminder. Doesn't "
    + "touch your apps or your git settings.",
  flags: ["dry-run"],
  mayChange,

  lookAround: async (context) => {
    const { layout, files, nodeVersion, homeDirectory, options } = context;

    /** @type {import("../lib/contract.mjs").Finding[]} */
    const findings = [];
    const gitCheck = await checkTools(context).git.check();

    if (gitCheck.status !== "done") {
      findings.push({ tone: "fail", text: gitCheck.reason ?? "" });

      return {
        findings,
        stop: { reason: "Some tools this needs are missing.", fix: `${gitCheck.fix} Then run setup again.` },
      };
    }

    if (!options.dryRun) {
      assertNotWorktree(layout, files);
    }

    if (isMac(context)) {
      assertMacGitVersion(gitCheck.reason ?? "");
      await assertGitHubSignIn(context);
    }

    findings.push({
      tone: "ok",
      text: `Node ${nodeVersion.replace(NODE_VERSION_PREFIX, "")} and git ${gitCheck.reason} found`,
    });
    findings.push({ tone: "ok", text: `This repo is at ${homePath(layout.repoRoot, homeDirectory)}` });

    const spaceWarning = spaceInPathWarning(layout);

    if (spaceWarning) {
      findings.push({ tone: "warn", text: spaceWarning });
    }

    return { findings: [...findings, ...taskFlowFindings(context)], facts: {} };
  },

  askQuestions: async (context) => {
    if (!(await context.ask.confirm(TASK_FLOW_QUESTION, null))) {
      return { taskFlow: false };
    }

    const answers = await askTaskFlowQuestions(context);

    return "stop" in answers ? answers : { taskFlow: true, ...answers };
  },

  steps: (context, _survey, answers) =>
    (isMac(context) ? macSteps(context, answers) : otherSystemSteps(context, answers)),

  afterwards: ({ layout, files, env, platform, homeDirectory }) =>
    readCommandState(layout, files, { env, platform }).kind === "missing"
      ? [`Tip: to use the ${COMMAND_NAME} command from any folder, ${installCommand(layout, homeDirectory)}.`]
      : [],

  nextStep: (context, _survey, answers) => {
    if (answers.taskFlow) {
      return TASK_FLOW_NEXT_STEP;
    }

    return isMac(context)
      ? "start a new session in Claude Code, Codex or OpenCode, so it reads the rules and skills"
      : `check this computer: ${COMMAND_NAME} doctor`;
  },

  followUp: {
    question: (context, answers) => (answers?.taskFlow ? addAppQuestion(context) : null),
    command: "add-app",
  },
};
