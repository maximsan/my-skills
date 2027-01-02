// @ts-check
// The task flow's checks in `doctor`, run only while the task flow is on.
//
// Each check says what's right, or what's wrong and the exact fix. It doesn't decide anything on its own: the
// computer's state is described by the same functions `setup` uses, and each app is checked by `add-app`'s own step
// checks. So "doctor says it's fine" and "setup has nothing to do" always agree. Doctor only adds the fix to run.

import { basename, dirname } from "node:path";
import { COMMAND_NAME } from "../../../cli/lib/constants.mjs";
import { runProcess } from "../../../cli/lib/exec.mjs";
import { agentPaths } from "../../../cli/lib/agent-paths.mjs";
import { homePath, spaceInPathWarning } from "../../../cli/lib/layout.mjs";
import { isWindows } from "../../../cli/lib/platform.mjs";
import { claudeSettingsFile } from "../../../cli/machine-setup/claude-settings.mjs";
import { listAppFolders } from "../lib/apps.mjs";
import { isReminderAnswer, sampleHookInput } from "../lib/bug-fix-reminder.mjs";
import {
  claudeStateFile,
  describeImportAnswers,
  hasUnknownAnswers,
  readImportAnswers,
} from "../lib/claude-approvals.mjs";
import { shortPath, taskFlowLayout } from "../lib/layout.mjs";
import {
  checkSharedRules,
  describeProjectsSkillLinks,
  readProjectsSkillLinks,
} from "../lib/projects-folder.mjs";
import { describeReminder, readReminderState, reminderHook } from "../lib/reminder-settings.mjs";
import { appStep, findImportProblems, runAddApp } from "./doctor-app-check.mjs";

/** @typedef {import("../../../cli/lib/contract.mjs").Context} Context */
/** @typedef {import("../../../cli/lib/contract.mjs").CheckResult} CheckResult */
/** @typedef {import("../../../cli/lib/contract.mjs").Step} Step */
/** @typedef {import("../lib/apps.mjs").AppFolder} AppFolder */

/**
 * Claude Code's answer to its import question, for the projects folder and each added app.
 * @param {Context} context the run's files, layout, home folder and platform
 * @param {AppFolder[]} addedApps the apps add-app has prepared
 * @returns {import("../lib/claude-approvals.mjs").ImportAnswers} one answer per folder, or unreadable
 */
const readAnswers = ({ files, layout: coreLayout, homeDirectory, platform }, addedApps) => {
  const { projectsDirectory } = taskFlowLayout(coreLayout);

  return readImportAnswers(
    files.readText(claudeStateFile(homeDirectory)),
    [
      { name: basename(projectsDirectory), path: projectsDirectory },
      ...addedApps.map((app) => ({ name: app.name, path: app.directory })),
    ],
    platform,
  );
};

const RUN_SETUP = `Run ${COMMAND_NAME} setup.`;

/**
 * A setup check result as doctor reports it: the same status and reason, with "run setup" as the fix for anything
 * setup would do.
 * @param {CheckResult} result what setup's check found
 * @returns {CheckResult} the same result, with the fix doctor shows
 */
const withSetupFix = (result) => (result.status === "todo" ? { ...result, fix: RUN_SETUP } : result);

/** The line of an error that says what went wrong, e.g. "Error: Cannot find module …" or "SyntaxError: …". */
const ERROR_LINE = /\bError\b/;

/** Milliseconds in a second, for the hook's timeout, which settings give in seconds. */
const MS_PER_SECOND = 1000;

/** Where to see why a hook fails: Claude Code's debug log, which names the hook and prints its error. */
const SEE_HOOK_ERROR = "Start Claude with claude --debug, send a message, and look for UserPromptSubmit in the newest "
  + "file in ~/.claude/debug/.";

/**
 * Runs the installed reminder the way Claude Code does: its command through the shell, with a bug message on its
 * input. A correct settings entry can still fail to run if Claude Code drops part of it, as seen on managed Windows.
 * @param {Context} context the layout, environment and abort signal
 * @param {CheckResult} present what the settings check found: the entry is there
 * @returns {Promise<CheckResult>} OK when the reminder came back, a ✖ otherwise
 */
const checkReminderRuns = async ({ layout: coreLayout, env, signal }, present) => {
  const { projectsDirectory, bugFixReminderScript } = taskFlowLayout(coreLayout);
  const { command, timeout } = reminderHook(bugFixReminderScript);
  const result = await runProcess(command, [], {
    cwd: projectsDirectory,
    timeoutMs: timeout * MS_PER_SECOND,
    signal,
    env,
    input: sampleHookInput(projectsDirectory),
    shell: true,
  });

  if (result.code === 0 && isReminderAnswer(result.stdout)) {
    return { ...present, reason: `${present.reason}; a test message got the reminder` };
  }

  const errorLines = result.stderr.trim().split("\n");
  const [firstLine] = errorLines;
  const errorLine = errorLines.find((line) => ERROR_LINE.test(line)) ?? firstLine;
  const why = result.timedOut
    ? `it took longer than ${timeout} seconds`
    : result.code === 0
      ? "it ran but didn't print the reminder"
      : `it failed${errorLine ? `: ${errorLine.trim()}` : ` with exit code ${result.code}`}`;

  return { status: "blocked", reason: `the entry is right, but running it, ${why}`, fix: SEE_HOOK_ERROR };
};

/**
 * The shared rules as setup sees them, plus what only doctor looks at: `@` lines that point at nothing, in
 * projects/CLAUDE.md or in a Claude Code file of your own, and paths with a space.
 * @param {Context} context everything the command may use
 * @returns {CheckResult} what doctor found in the shared rules
 */
const checkRulesAndImports = (context) => {
  const layout = taskFlowLayout(context.layout);
  const result = withSetupFix(checkSharedRules(context));

  if (result.status !== "done") {
    return result;
  }

  // Claude Code's global file is your own text on Windows only. Elsewhere it is a link to the instruction file.
  const claudeFile = agentPaths(context.homeDirectory).claudeInstructions.path;
  const ownFiles = [
    { path: layout.projectsClaudeFile, shownPath: shortPath(layout, layout.projectsClaudeFile) },
    ...(isWindows(context.platform)
      ? [{ path: claudeFile, shownPath: homePath(claudeFile, context.homeDirectory) }]
      : []),
  ];

  for (const { path, shownPath } of ownFiles) {
    const { broken } = findImportProblems(context.files.readText(path) ?? "", dirname(path), context);

    if (broken.length > 0) {
      return {
        status: "blocked",
        reason: `these @ lines in ${shownPath} point at nothing: ${broken.join(", ")}`,
        fix: "Fix or delete those lines.",
      };
    }
  }

  const spaceWarning = spaceInPathWarning(layout);

  return spaceWarning ? { status: "warn", reason: spaceWarning } : result;
};

/**
 * The checks for this computer: the shared rules, the skill links and the bug-fix reminder.
 * @param {Context} context everything the command may use
 * @returns {Step[]} one check step for each
 */
const checkMachine = (context) => {
  const { files, platform, homeDirectory } = context;
  const layout = taskFlowLayout(context.layout);
  const settingsFile = claudeSettingsFile(homeDirectory);

  return [
    {
      title: `Shared rules in ${homePath(agentPaths(homeDirectory).claudeInstructions.path, homeDirectory)}`,
      check: () => checkRulesAndImports(context),
    },
    {
      title: `Skill links in ${shortPath(layout, layout.skillsLink)}/`,
      check: () =>
        withSetupFix(
          describeProjectsSkillLinks(readProjectsSkillLinks(layout, files), layout, files, {
            mayReplaceOtherLink: false,
            platform,
          }),
        ),
    },
    {
      title: `Bug-fix reminder in ${homePath(settingsFile, homeDirectory)}`,
      check: async () => {
        const state = readReminderState(files.readText(settingsFile), layout.bugFixReminderScript);
        const described = withSetupFix(describeReminder(state, homePath(settingsFile, homeDirectory)));

        return state.kind === "present" ? checkReminderRuns(context, described) : described;
      },
    },
  ];
};

/**
 * The apps add-app has prepared.
 * @param {Context} context the run's layout and files
 * @returns {AppFolder[]} the app folders with our notes
 */
export const readAddedApps = ({ layout, files }) =>
  listAppFolders(taskFlowLayout(layout), files).filter((app) => app.hasOurNotes);

/**
 * What "Looking around" shows about the task flow: where the projects folder is, and how many apps are set up.
 * @param {Context} context the run's layout, files and home folder
 * @returns {import("../../../cli/lib/contract.mjs").Finding[]} the findings
 */
export const taskFlowDoctorFindings = ({ layout: coreLayout, files, homeDirectory }) => {
  const layout = taskFlowLayout(coreLayout);
  const apps = listAppFolders(layout, files);
  const addedCount = apps.filter((app) => app.hasOurNotes).length;

  return [
    { tone: "info", text: `Projects folder: ${homePath(layout.projectsDirectory, homeDirectory)}` },
    { tone: "info", text: `Apps set up: ${addedCount} of ${apps.length}` },
  ];
};

/**
 * Every task flow check: this computer's, then each added app's, then Claude Code's import answers.
 * @param {Context} context everything the command may use
 * @param {AppFolder[]} addedApps the apps add-app has prepared
 * @returns {Step[]} the check steps, in order
 */
export const taskFlowDoctorSteps = (context, addedApps) => {
  /** @type {Step[]} */
  const noApps = [
    {
      title: "Apps",
      check: () => ({ status: "todo", reason: "no app is set up yet", fix: runAddApp() }),
    },
  ];

  return [
    ...checkMachine(context),
    ...(addedApps.length > 0 ? addedApps.map((app) => appStep(context, app)) : noApps),
    {
      title: "Rules allowed in Claude Code",
      check: () =>
        describeImportAnswers(
          readAnswers(context, addedApps),
          homePath(claudeStateFile(context.homeDirectory), context.homeDirectory),
        ),
    },
  ];
};

/**
 * The recap lines the task flow adds. The reminder is the fallback for when Claude Code's state file can't answer
 * the question.
 * @param {Context} context the run's files, layout and home folder
 * @param {AppFolder[]} addedApps the apps add-app has prepared
 * @returns {string[]} the lines, or none
 */
export const taskFlowDoctorAfterwards = (context, addedApps) =>
  hasUnknownAnswers(readAnswers(context, addedApps))
    ? [
        "Not checked: whether you chose Yes when Claude asked to load the rules in each app.",
        `If the rules don't load, see ${context.layout.repoFolderName}/task-flow/docs/TROUBLESHOOTING.md → `
        + `"The rules don't load".`,
      ]
    : [];
