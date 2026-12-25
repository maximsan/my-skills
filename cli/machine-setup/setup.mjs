// @ts-check
// `claude-rules setup`: once per computer.
//
// It checks the tools, then asks every time whether to turn on the task flow. It never assumes the answer, so it has
// no --yes. "Yes" runs the task flow's own step; "no" changes nothing, and nothing is ever removed.

import { COMMAND_NAME } from "../lib/constants.mjs";
import { homePath, installCommand, spaceInPathWarning } from "../lib/layout.mjs";
import { checkTools, readCommandState } from "../lib/tools.mjs";
import {
  addAppQuestion,
  askTaskFlowQuestions,
  taskFlowFindings,
  taskFlowMayChange,
  taskFlowSteps,
  TASK_FLOW_NEXT_STEP,
} from "../../task-flow/cli/commands/setup-steps.mjs";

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
 * The setup command: once per computer.
 * @type {import("../lib/contract.mjs").Command<Record<string, never>, SetupAnswers>}
 */
export const setup = {
  name: "setup",
  title: "Set up this computer",
  summary:
    "Do this first, once. Asks whether to turn on the task flow. If you do, it links the rules and skills into your "
    + "projects folder, and adds the bug-fix reminder to your Claude settings. Doesn't touch any repo or your git "
    + "settings.",
  flags: ["dry-run"],
  mayChange: taskFlowMayChange,

  lookAround: async (context) => {
    const { layout, nodeVersion, homeDirectory } = context;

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

  steps: (context, _survey, answers) => (answers.taskFlow ? taskFlowSteps(context, answers) : [TASK_FLOW_OFF]),

  afterwards: ({ layout, files, env, platform, homeDirectory }) =>
    readCommandState(layout, files, { env, platform }).kind === "missing"
      ? [`Tip: to use the ${COMMAND_NAME} command from any folder, ${installCommand(layout, homeDirectory)}.`]
      : [],

  nextStep: (_context, _survey, answers) =>
    (answers.taskFlow ? TASK_FLOW_NEXT_STEP : `check this computer: ${COMMAND_NAME} doctor`),

  followUp: {
    question: (context, answers) => (answers?.taskFlow ? addAppQuestion(context) : null),
    command: "add-app",
  },
};
