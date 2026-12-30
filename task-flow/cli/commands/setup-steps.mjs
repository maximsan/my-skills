// @ts-check
// The task flow's optional step in `setup`, asked every time: what turning it on finds, asks and does.
//
// It links the skills into the projects folder, and adds the bug-fix reminder hook to your personal Claude Code
// settings. The task flow's rules reach Claude Code through the joined instruction file, which machine setup builds. No
// repo is touched, and neither are your git settings. Keeping each app's notes out of git happens per app, in
// `add-app`.

import { dirname, join } from "node:path";
import { agentPaths } from "../../../cli/lib/agent-paths.mjs";
import { COMMAND_NAME } from "../../../cli/lib/constants.mjs";
import { checkInstructionPlace, checkJoinedRules } from "../../../cli/lib/instructions.mjs";
import { displayPath, homePath } from "../../../cli/lib/layout.mjs";
import { plural } from "../../../cli/lib/text.mjs";
import {
  claudeSettingsFile,
  describeReminder,
  readReminderState,
  withReminderHook,
} from "../../../cli/machine-setup/claude-settings.mjs";
import { listAppFolders } from "../lib/apps.mjs";
import { shortPath, taskFlowLayout } from "../lib/layout.mjs";
import {
  countSkills,
  describeProjectsSkillLinks,
  filesWithOldRuleLines,
  isTaskFlowOn,
  readProjectsSkillLinks,
  withoutOldRuleLines,
} from "../lib/projects-folder.mjs";
import { skillFolderPath } from "../lib/skill-links.mjs";

/** @typedef {import("../../../cli/lib/contract.mjs").Context} Context */
/** @typedef {import("../../../cli/lib/contract.mjs").Step} Step */

/**
 * @typedef {{ mayReplaceOtherLink: boolean }} TaskFlowAnswers
 *   mayReplaceOtherLink: the user agreed to replace a link at the projects folder's skills folder that points
 *   somewhere else
 */

/**
 * Takes out the lines that load one rule file each, since the joined instruction file carries the same rules. They stay
 * while Claude Code can't be given the joined file, because they are then the only rules it has.
 * @param {Context} context the run's layout, files, operating system and home folder
 * @param {string} workflowFile the workflow file joined into the instruction file
 * @returns {Step[]} one step per file with such a line
 */
export const removeOldRuleLines = (context, workflowFile) => {
  const { files, platform, homeDirectory } = context;
  const layout = taskFlowLayout(context.layout);

  return filesWithOldRuleLines(context).map((path) => ({
    title: `Old rule lines in ${homePath(path, homeDirectory)}`,
    check: () => {
      const isNewFileBlocked = [
        checkJoinedRules(context.layout, files, workflowFile),
        checkInstructionPlace(context, agentPaths(homeDirectory).claudeInstructions),
      ].some(({ status }) => status === "blocked");

      return isNewFileBlocked
        ? { status: "skipped", reason: "Claude Code can't be given the joined rules yet, so these lines stay" }
        : {
            status: "todo",
            reason: "remove the @ lines that load the rules one file at a time, so they don't load twice, after a "
              + "backup beside it",
          };
    },
    apply: () => {
      const backupPath = files.backUp(path);

      files.writeTextAtomic(path, withoutOldRuleLines(files.readText(path) ?? "", layout, platform));

      return `your own lines are kept; the old file is at ${homePath(backupPath, homeDirectory)}`;
    },
  }));
};

/**
 * Links each of this repo's skills into projects/.claude/skills, one link per skill, as in each app. A real folder
 * there is never deleted: it may hold someone's own skills, which stay beside the links. A link for the whole folder,
 * as setup made it before the skills lived in two folders, is replaced: it is our own, and removing a link deletes
 * nothing it points at.
 * @param {Context} context the run's layout, files and platform
 * @param {boolean} mayReplaceOtherLink the user agreed to replace a link that points somewhere else
 * @returns {Step} the step that makes the links
 */
const linkProjectsSkills = ({ layout: coreLayout, files, platform }, mayReplaceOtherLink) => {
  const layout = taskFlowLayout(coreLayout);

  return {
    title: `Skill links in ${shortPath(layout, layout.skillsLink)}/`,
    check: () =>
      describeProjectsSkillLinks(readProjectsSkillLinks(layout, files), layout, files, {
        mayReplaceOtherLink,
        platform,
      }),
    apply: () => {
      if (readProjectsSkillLinks(layout, files).kind === "folder-link") {
        files.removeLink(layout.skillsLink);
      }

      const links = readProjectsSkillLinks(layout, files);

      if (links.kind !== "folder") {
        return undefined;
      }

      for (const name of links.toLink) {
        files.createDirectoryLink(skillFolderPath(layout, files, name), join(layout.skillsLink, name));
      }

      return `linked (${plural(countSkills(layout, files, links.toLink), "skill")})`;
    },
  };
};

/**
 * Adds the bug-fix reminder hook to your personal Claude Code settings, or brings an old entry up to date. An existing
 * settings file is backed up first, and everything else in it is kept.
 * @param {Context} context the run's layout, files and home folder
 * @returns {Step} the step that adds the hook
 */
const addBugFixReminder = ({ layout: coreLayout, files, homeDirectory }) => {
  const { bugFixReminderScript } = taskFlowLayout(coreLayout);
  const settingsFile = claudeSettingsFile(homeDirectory);

  return {
    title: `Bug-fix reminder in ${homePath(settingsFile, homeDirectory)}`,
    check: () =>
      describeReminder(
        readReminderState(files.readText(settingsFile), bugFixReminderScript),
        homePath(settingsFile, homeDirectory),
      ),
    apply: () => {
      const text = files.readText(settingsFile);

      if (text === null) {
        files.createDirectory(dirname(settingsFile));
        files.writeTextAtomic(settingsFile, withReminderHook(null, bugFixReminderScript));

        return "created";
      }

      // The settings file is in your home folder, outside every repo, so the backup can sit beside it.
      const backupPath = files.backUp(settingsFile);

      files.writeTextAtomic(settingsFile, withReminderHook(text, bugFixReminderScript));

      return `the other settings are kept; the old file is at ${displayPath(backupPath)}`;
    },
  };
};

/**
 * The files turning on the task flow may change, for the header's "May change" line.
 * @param {Context} context the run's layout and home folder
 * @returns {string[]} the projects folder's CLAUDE.md and skills folder, and your Claude Code settings
 */
export const taskFlowMayChange = ({ layout: coreLayout, homeDirectory }) => {
  const layout = taskFlowLayout(coreLayout);

  return [
    shortPath(layout, layout.projectsClaudeFile),
    shortPath(layout, layout.skillsLink),
    homePath(claudeSettingsFile(homeDirectory), homeDirectory),
  ];
};

/**
 * What "Looking around" shows about the task flow: the app folders next to this repo, and a skills link that points
 * somewhere else.
 * @param {Context} context the run's layout, files and home folder
 * @returns {import("../../../cli/lib/contract.mjs").Finding[]} the findings
 */
export const taskFlowFindings = ({ layout: coreLayout, files, homeDirectory }) => {
  const layout = taskFlowLayout(coreLayout);
  const apps = listAppFolders(layout, files);
  const links = readProjectsSkillLinks(layout, files);
  const projectsPath = homePath(layout.projectsDirectory, homeDirectory);

  /** @type {import("../../../cli/lib/contract.mjs").Finding[]} */
  const findings = [
    apps.length > 0
      ? {
          tone: "info",
          text: `Found ${plural(apps.length, "app folder")} next to it: ${apps.map((app) => app.name).join(", ")}`,
        }
      : {
          tone: "warn",
          text: `No app folders next to it yet. Clone your apps into ${projectsPath}.`,
        },
  ];

  if (links.kind === "folder-link" && !links.ours) {
    findings.push({
      tone: "warn",
      text: `${displayPath(layout.skillsLink)} already links to ${displayPath(links.target)}`,
    });
  }

  return findings;
};

/**
 * The task flow's own questions, once you have chosen to turn it on: whether the apps live in the projects folder,
 * and whether to replace a skills link that points somewhere else.
 * @param {Context} context the run's layout, files, questions and platform
 * @returns {Promise<TaskFlowAnswers | { stop: import("../../../cli/lib/contract.mjs").Stop }>} the answers, or why
 *   setup stops
 */
export const askTaskFlowQuestions = async ({ layout: coreLayout, files, ask, platform, homeDirectory }) => {
  const layout = taskFlowLayout(coreLayout);
  const projectsFolder = homePath(layout.projectsDirectory, homeDirectory);

  // Once the task flow is on, the projects folder was confirmed on an earlier run.
  const isConfirmed = isTaskFlowOn(layout, files, platform);
  const isRightFolder = isConfirmed || (await ask.confirm(`Your apps live in ${projectsFolder}?`, true));

  if (!isRightFolder) {
    return {
      stop: {
        reason: "The projects folder is always the folder this repo is in, so its skills and task folders sit beside "
          + "every app.",
        fix: `Move this repo into the folder that holds your apps, as ${layout.repoFolderName}, then run setup again.`,
      },
    };
  }

  const links = readProjectsSkillLinks(layout, files);
  const hasOtherLink = links.kind === "folder-link" && !links.ours;
  const mayReplaceOtherLink
    = hasOtherLink && (await ask.confirm("Replace it with a link to this repo's skills?", false));

  return { mayReplaceOtherLink };
};

/**
 * The steps only the task flow needs, in order.
 * @param {Context} context everything the steps use
 * @param {TaskFlowAnswers} answers what the task flow's questions found
 * @returns {Step[]} the skill links and the bug-fix reminder
 */
export const taskFlowSteps = (context, answers) => [
  linkProjectsSkills(context, answers.mayReplaceOtherLink),
  addBugFixReminder(context),
];

/**
 * Whether the task flow is on on this computer, as setup's follow-up and next step need it.
 * @param {Context} context the run's layout, files and platform
 * @returns {boolean} true when the task flow's rules are loaded
 */
export const isTaskFlowOnHere = ({ layout, files, platform }) => isTaskFlowOn(taskFlowLayout(layout), files, platform);

/**
 * The question setup's follow-up asks: add an app now, while the task flow is on and an app isn't added yet.
 * @param {Context} context the run's layout, files and platform
 * @returns {string | null} the question, or null when there's nothing to offer
 */
export const addAppQuestion = (context) => {
  const isAppLeft = listAppFolders(taskFlowLayout(context.layout), context.files).some((app) => !app.hasOurNotes);

  return isTaskFlowOnHere(context) && isAppLeft ? "Add an app now?" : null;
};

/** setup's "Next:" line once the task flow is on. */
export const TASK_FLOW_NEXT_STEP = `add your first app: ${COMMAND_NAME} add-app`;
