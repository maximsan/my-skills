// @ts-check
// `claude-rules doctor`: checks everything the other commands set up, and changes nothing.
//
// It checks the tools every machine needs. On a Mac, it checks the rules, skills and settings `setup` puts there. While
// the task flow is on, it adds every task flow check; while it is off, one line says so, since nothing of the task flow
// is expected then.

import { COMMAND_NAME } from "../lib/constants.mjs";
import { installCommand, homePath } from "../lib/layout.mjs";
import { checkTools, readCommandState } from "../lib/tools.mjs";
import { isTaskFlowOnHere } from "../../task-flow/cli/commands/setup-steps.mjs";
import {
  readAddedApps,
  taskFlowDoctorAfterwards,
  taskFlowDoctorFindings,
  taskFlowDoctorSteps,
  withSetupFix,
} from "../../task-flow/cli/commands/doctor-steps.mjs";
import { macStepsToCheck } from "./mac-steps.mjs";

/**
 * @typedef {{ isTaskFlowOn: boolean, addedApps: import("../../task-flow/cli/lib/apps.mjs").AppFolder[] }} DoctorFacts
 */

/**
 * Whether the `claude-rules` command runs this copy of the repo.
 * @param {import("../lib/contract.mjs").Context} context the run's layout, files, environment and home folder
 * @returns {import("../lib/contract.mjs").Step} the check
 */
const checkCommand = ({ layout, files, env, platform, homeDirectory }) => ({
  title: `The ${COMMAND_NAME} command`,
  check: () => {
    const state = readCommandState(layout, files, { env, platform });
    const command = installCommand(layout, homeDirectory);
    const fix = `${command.charAt(0).toUpperCase()}${command.slice(1)}.`;

    if (state.kind === "ours") {
      return { status: "done", reason: "runs this copy" };
    }

    if (state.kind === "missing") {
      return { status: "warn", reason: "not installed, so it only runs by path", fix };
    }

    const shownPath = homePath(state.path, homeDirectory);

    return { status: "warn", reason: `${shownPath} runs a different copy of this repo`, fix };
  },
});

/** The step doctor shows while the task flow is off. */
const TASK_FLOW_OFF = {
  title: "Task flow",
  check: () =>
    /** @type {import("../lib/contract.mjs").CheckResult} */ ({
      status: "skipped",
      reason: `it's off, so nothing of it is checked; ${COMMAND_NAME} setup asks whether to turn it on`,
    }),
};

/**
 * One of setup's steps as doctor runs it: only the check, with "run setup" as the fix for anything setup would do.
 * @param {import("../lib/contract.mjs").Step} step the step
 * @returns {import("../lib/contract.mjs").Step} its title and its check
 */
const checkOnly = ({ title, check }) => ({ title, check: async () => withSetupFix(await check()) });

/**
 * The doctor command: checks everything, changes nothing.
 * @type {import("../lib/contract.mjs").Command<DoctorFacts, Record<string, never>>}
 */
export const doctor = {
  name: "doctor",
  title: "Check everything works",
  summary: "Changes nothing. Lists what's right, what's wrong, and how to fix each one.",
  flags: [],
  isReadOnly: true,
  mayChange: () => [],

  lookAround: async (context) => {
    const isTaskFlowOn = isTaskFlowOnHere(context);

    return {
      findings: isTaskFlowOn
        ? taskFlowDoctorFindings(context)
        : [{ tone: "info", text: "The task flow is off." }],
      facts: { isTaskFlowOn, addedApps: isTaskFlowOn ? readAddedApps(context) : [] },
    };
  },

  steps: (context, survey) => {
    const tools = checkTools(context);
    const { isTaskFlowOn, addedApps } = survey.facts;

    return [
      tools.node,
      tools.git,
      checkCommand(context),
      ...(context.platform === "darwin" ? macStepsToCheck(context, isTaskFlowOn).map(checkOnly) : []),
      ...(isTaskFlowOn ? taskFlowDoctorSteps(context, addedApps) : [TASK_FLOW_OFF]),
    ];
  },

  afterwards: (context, survey) =>
    survey.facts.isTaskFlowOn ? taskFlowDoctorAfterwards(context, survey.facts.addedApps) : [],
};
