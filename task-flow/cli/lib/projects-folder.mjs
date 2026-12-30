// @ts-check
// The state of the task flow's once-per-computer setup in the projects folder, read and described the same way by
// `setup` (to decide what to do) and `doctor` (to report it). One reading and one description, so the two commands
// can never disagree about what "set up" means, or give different fixes for the same problem.

import { dirname, join } from "node:path";
import { agentPaths } from "../../../cli/lib/agent-paths.mjs";
import { COMMAND_NAME } from "../../../cli/lib/constants.mjs";
import { checkInstructionPlace, checkJoinedRules, isJoinedWith } from "../../../cli/lib/instructions.mjs";
import { displayPath, homePath, toImportLine } from "../../../cli/lib/layout.mjs";
import { hasLine, isSameLine, plural } from "../../../cli/lib/text.mjs";
import { listAppFolders } from "./apps.mjs";
import { taskFlowLayout } from "./layout.mjs";
import { listSkillFolders, readSkillLinks, removeLinkCommand, skillFolderPath } from "./skill-links.mjs";

/**
 * The part of a run's context that reading this computer's state needs.
 * @typedef {Pick<import("../../../cli/lib/contract.mjs").Context, "layout" | "files" | "platform" | "homeDirectory">}
 *   StateContext
 */

/**
 * The files that load the task flow's rules on their own: today's, and the one setup loaded up to version 1.1.0.
 * @param {import("./layout.mjs").TaskFlowLayout} layout where the rule files are
 * @returns {string[]} their paths
 */
const taskFlowRulePaths = (layout) => [
  layout.taskFlowRulesFile,
  join(dirname(layout.githubFlowRulesFile), "task-flow.md"),
];

/**
 * The `@` lines that load the rules one file at a time, as an older setup wrote them. Claude Code reads the joined
 * file now, so leaving them would load the same rules twice.
 * @param {import("./layout.mjs").TaskFlowLayout} layout where the rule files are
 * @returns {string[]} one line per rule file
 */
const oldRuleLines = (layout) => [layout.commonRulesFile, ...taskFlowRulePaths(layout)].map(toImportLine);

/**
 * The files that may load the rules one file at a time: projects/CLAUDE.md, where an older setup put the lines, and on
 * Windows Claude Code's global file, where they go when set up by hand. Elsewhere that file is a link to the
 * instruction file.
 * @param {StateContext} context the run's layout, operating system and home folder
 * @returns {string[]} the full paths, whether or not the files exist
 */
const filesThatMayLoadRules = ({ layout, platform, homeDirectory }) => [
  taskFlowLayout(layout).projectsClaudeFile,
  ...(platform === "win32" ? [agentPaths(homeDirectory).claudeInstructions.path] : []),
];

/**
 * The files that still have a line loading one rule file.
 * @param {StateContext} context the run's layout, files, operating system and home folder
 * @returns {string[]} the full paths, or none
 */
export const filesWithOldRuleLines = (context) => {
  const { files, platform } = context;
  const lines = oldRuleLines(taskFlowLayout(context.layout));

  return filesThatMayLoadRules(context).filter((path) => {
    const text = files.readText(path);

    return lines.some((line) => hasLine(text, line, platform));
  });
};

/**
 * A file's text without the lines that load one rule file each.
 * @param {string} text the file's text
 * @param {import("./layout.mjs").TaskFlowLayout} layout where the rule files are
 * @param {NodeJS.Platform} platform the operating system, which decides whether a path's case matters
 * @returns {string} the text with every other line kept
 */
export const withoutOldRuleLines = (text, layout, platform) => {
  const oldLines = oldRuleLines(layout);

  return text
    .split("\n")
    .filter((line) => !oldLines.some((oldLine) => isSameLine(line.trim(), oldLine, platform)))
    .join("\n");
};

/**
 * Whether Claude Code reads the task flow's rules, once: the instruction file is up to date, Claude Code's global file
 * leads to it, and no other line loads the same rules again.
 * @param {StateContext} context the run's layout, files, operating system and home folder
 * @returns {import("../../../cli/lib/contract.mjs").CheckResult} the first thing that isn't right, or done
 */
export const checkSharedRules = (context) => {
  const { files, homeDirectory } = context;
  const layout = taskFlowLayout(context.layout);
  const checks = [
    checkJoinedRules(layout, files, layout.taskFlowRulesFile),
    checkInstructionPlace(context, agentPaths(homeDirectory).claudeInstructions),
  ];
  const problem = checks.find(({ status }) => status !== "done");

  if (problem) {
    return problem;
  }

  const [secondSource] = filesWithOldRuleLines(context);

  return secondSource
    ? { status: "todo", reason: `${homePath(secondSource, homeDirectory)} loads the same rules a second time` }
    : { status: "done", reason: "the common rules and the task flow's rules are there" };
};

/**
 * Reads what's at projects/.claude/skills, measured against this repo's skills, the same way as an app's skills folder.
 * @param {import("./layout.mjs").TaskFlowLayout} layout where the skills link and the skill folders are
 * @param {import("../../../cli/lib/files.mjs").Files} files reads the disk without following links
 * @returns {import("./skill-links.mjs").SkillLinks} what the projects folder's .claude/skills holds
 */
export const readProjectsSkillLinks = (layout, files) => readSkillLinks(layout, files, layout.projectsDirectory);

/**
 * What the projects folder's skill links mean, as a check result. `todo` is what `setup` does. A real folder there is
 * never deleted: it may hold someone's own skills, so the links go in beside them.
 * @param {import("./skill-links.mjs").SkillLinks} links what readProjectsSkillLinks found
 * @param {import("./layout.mjs").TaskFlowLayout} layout where the skills link and the skill folders are
 * @param {import("../../../cli/lib/files.mjs").Files} files counts the skills
 * @param {{ mayReplaceOtherLink: boolean, platform: NodeJS.Platform }} options what the user agreed to, and the
 *   operating system, which decides the command that removes a link
 *   mayReplaceOtherLink: the user agreed to replace a link that points somewhere else
 * @returns {import("../../../cli/lib/contract.mjs").CheckResult} done, todo or blocked, with the reason and any fix
 */
export const describeProjectsSkillLinks = (links, layout, files, { mayReplaceOtherLink, platform }) => {
  if (links.kind === "in-the-way") {
    const path = join(layout.projectsDirectory, ...links.path.split("/"));

    return {
      status: "blocked",
      reason: `a file is in the way at ${displayPath(path)}`,
      fix: `Move or delete ${displayPath(path)}, then run ${COMMAND_NAME} setup.`,
    };
  }

  if (links.kind === "folder-link" && links.ours) {
    return {
      status: "todo",
      reason: `it's one link to ${displayPath(links.target)}, and each skill now needs its own`,
      action: "replace the one link with one link per skill",
    };
  }

  if (links.kind === "folder-link") {
    return mayReplaceOtherLink
      ? {
          status: "todo",
          reason: `it's a link to ${displayPath(links.target)}`,
          action: `replace the link, which points to ${displayPath(links.target)}, with one link per skill`,
        }
      : {
          status: "blocked",
          reason: `it's a link to ${displayPath(links.target)}, not to this repo's skills`,
          fix: `Run ${COMMAND_NAME} setup and answer yes to replacing it, or change the link yourself.`,
        };
  }

  const own = links.appOwn.length > 0 ? `; left alone, as your own: ${links.appOwn.join(", ")}` : "";

  if (links.toLink.length > 0) {
    return {
      status: "todo",
      reason: `${plural(countSkills(layout, files, links.toLink), "skill")} not linked yet${own}`,
      action: `link ${links.toLink.join(", ")}${own}`,
    };
  }

  if (links.stray.length > 0) {
    const stray = links.stray.map(({ name, target }) => `${name} → ${displayPath(target)}`).join(", ");
    const remove = links.stray
      .map(({ name }) => removeLinkCommand(join(layout.skillsLink, name), platform))
      .join("; ");

    return {
      status: "blocked",
      reason: `${plural(links.stray.length, "link")} not to this repo's skills: ${stray}`,
      fix: `If they're left from a moved repo folder, or a removed skill, remove them, then run ${COMMAND_NAME} setup: `
        + remove,
    };
  }

  return { status: "done", reason: `${plural(countSkills(layout, files, links.linked), "skill")} linked${own}` };
};

/**
 * How many of these linked folders hold a skill: those with a SKILL.md. A folder the skills share is linked too,
 * without being counted.
 * @param {import("./layout.mjs").TaskFlowLayout} layout where this repo's skill folders are
 * @param {import("../../../cli/lib/files.mjs").Files} files reads the skill folders
 * @param {string[]} [names] the linked folders' names; every folder in this repo's skill folders when left out
 * @returns {number} the number of skills
 */
export const countSkills = (layout, files, names = listSkillFolders(layout, files)) =>
  names.filter((name) => files.exists(join(skillFolderPath(layout, files, name), "SKILL.md"))).length;

/**
 * Whether the task flow is on: the instruction file was built with the task flow's rules. On a computer set up by an
 * older setup, or by hand, a line of its own loads those rules instead. Nothing else records it.
 * @param {StateContext} context the run's layout, files, operating system and home folder
 * @returns {boolean} true when any of those files has the task flow's rules
 */
export const isTaskFlowOn = (context) => {
  const { files, platform } = context;
  const layout = taskFlowLayout(context.layout);
  const lines = taskFlowRulePaths(layout).map(toImportLine);

  return isJoinedWith(layout, files, layout.taskFlowRulesFile)
    || filesThatMayLoadRules(context).some((path) =>
      lines.some((line) => hasLine(files.readText(path), line, platform)));
};

/**
 * Whether `setup` has linked the task flow's rules and skills on this computer. Rules changed since then still load, in
 * their old form, so they count: `doctor` says they are out of date.
 * @param {StateContext} context the run's layout, files, operating system and home folder
 * @returns {boolean} true when the rules and every skill link are in place
 */
export const isComputerSetUp = (context) => {
  const layout = taskFlowLayout(context.layout);
  const links = readProjectsSkillLinks(layout, context.files);

  return isJoinedWith(layout, context.files, layout.taskFlowRulesFile)
    && checkInstructionPlace(context, agentPaths(context.homeDirectory).claudeInstructions).status === "done"
    && links.kind === "folder"
    && links.toLink.length === 0
    && links.stray.length === 0;
};

/**
 * How far this computer has got with the task flow.
 * @typedef {{ isOn: boolean, isSetUp: boolean, appCount: number, addedAppCount: number }} SetupProgress
 *   isOn: the task flow is on; isSetUp: setup has linked the rules and skills; appCount: app folders found;
 *   addedAppCount: those add-app has prepared
 */

/**
 * How far this computer has got, for the menu's status line and its suggested next command.
 * @param {StateContext} context the run's layout, files, operating system and home folder
 * @returns {SetupProgress} whether the task flow is on and set up, and how many apps there are and have been added
 */
export const readSetupProgress = (context) => {
  const { files } = context;
  const layout = taskFlowLayout(context.layout);
  const apps = listAppFolders(layout, files);

  return {
    isOn: isTaskFlowOn(context),
    isSetUp: isComputerSetUp(context),
    appCount: apps.length,
    addedAppCount: apps.filter((app) => app.hasOurNotes).length,
  };
};

/**
 * Where the task flow stands, and the command that comes next. It names the command, not its place in the menu.
 * @param {SetupProgress} progress how far this computer has got with setup and add-app
 * @returns {import("../../../cli/lib/contract.mjs").PartStatus} the status line's text, and the command to suggest
 */
export const describeProgress = ({ isOn, isSetUp, addedAppCount, appCount }) => {
  if (!isOn) {
    return { status: `the task flow is off. ${COMMAND_NAME} setup asks whether to turn it on.` };
  }

  if (!isSetUp) {
    return { status: "the task flow is on, but this computer is not set up yet.", nextCommand: "setup" };
  }

  if (addedAppCount === 0) {
    return { status: "the task flow is on, with no apps added yet.", nextCommand: "add-app" };
  }

  return { status: `the task flow is on, with ${addedAppCount} of ${appCount} apps added.`, nextCommand: "new-task" };
};
