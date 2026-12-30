// @ts-check
// Where the task flow's files live, worked out once from the core's paths.
//
// The projects folder is always the folder that contains this repo, the same rule the setup guide has always had.
// Keeping it fixed means nothing has to be remembered between runs: `setup`, `add-app` and `doctor` all derive the
// same paths from the repo's own location, with no state file to go stale.

import { dirname, join } from "node:path";
import { displayPath, relativeInside } from "../../../cli/lib/layout.mjs";
import { INVESTIGATIONS_FOLDER } from "./app-paths.mjs";

/** The task flow's own folder in this repo. */
const TASK_FLOW_FOLDER = "task-flow";

/**
 * @typedef {object} TaskFlowPaths
 * @property {string} projectsDirectory the folder holding this repo and the apps
 * @property {string} projectsClaudeFile projects/CLAUDE.md, where an older setup loaded the rules from
 * @property {string} taskFlowRulesFile the task-folder workflow, joined into the instruction file while the task flow
 *   is on
 * @property {string} skillsLink projects/.claude/skills, for Claude started in the projects folder. It holds one link
 *   per skill, as each app's .claude/skills does
 * @property {string} taskFlowSkillsSource the task flow's own skills: the task skills, their shared files and rework
 * @property {string[]} skillSources the folders whose sub-folders are linked, the task flow's skills first. Each
 *   app and the projects folder get one link per sub-folder
 * @property {string} notesTemplate the template for each app's CLAUDE.local.md
 * @property {string} taskTemplate the template for each ticket's task.md
 * @property {string} investigationsDirectory projects/investigations, which holds one task folder per ticket
 * @property {string} bugFixReminderScript the hook script setup adds to your personal Claude Code settings
 */

/** @typedef {import("../../../cli/lib/layout.mjs").Layout & TaskFlowPaths} TaskFlowLayout */

/**
 * The core's paths, plus every path the task flow uses.
 * @param {import("../../../cli/lib/layout.mjs").Layout} layout this repo's own paths
 * @returns {TaskFlowLayout} the core's paths and the task flow's
 */
export const taskFlowLayout = (layout) => {
  const projectsDirectory = dirname(layout.repoRoot);
  const taskFlowDirectory = join(layout.repoRoot, TASK_FLOW_FOLDER);
  const taskFlowSkillsSource = join(taskFlowDirectory, "skills");

  return {
    ...layout,
    projectsDirectory,
    projectsClaudeFile: join(projectsDirectory, "CLAUDE.md"),
    taskFlowRulesFile: join(taskFlowDirectory, "rules", "task-flow.md"),
    skillsLink: join(projectsDirectory, ".claude", "skills"),
    taskFlowSkillsSource,
    skillSources: [taskFlowSkillsSource, layout.skillsSource],
    notesTemplate: join(taskFlowDirectory, "templates", "CLAUDE.local.md.template"),
    taskTemplate: join(taskFlowDirectory, "templates", "task.md.template"),
    investigationsDirectory: join(projectsDirectory, INVESTIGATIONS_FOLDER),
    bugFixReminderScript: join(taskFlowDirectory, "cli", "hooks", "bug-fix-reminder.mjs"),
  };
};

/**
 * A path as short as it can be while staying unambiguous, for plan and recap titles: relative to the folder that
 * holds the projects folder, so `C:/Users/me/projects/CLAUDE.md` reads as `projects/CLAUDE.md`. Paths elsewhere stay
 * absolute.
 * @param {TaskFlowLayout} layout where the projects folder is
 * @param {string} path the path to show
 * @returns {string} the shortened path, with forward slashes
 */
export const shortPath = (layout, path) =>
  displayPath(relativeInside(dirname(layout.projectsDirectory), path) ?? path);
