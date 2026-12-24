// @ts-check
// The state of the task flow's once-per-computer setup in the projects folder, read and described the same way by
// `setup` (to decide what to do) and `doctor` (to report it). One reading and one description, so the two commands
// can never disagree about what "set up" means, or give different fixes for the same problem.

import { join } from "node:path";
import { COMMAND_NAME } from "../../../cli/lib/constants.mjs";
import { displayPath, toImportLine } from "../../../cli/lib/layout.mjs";
import { isSameLine, plural } from "../../../cli/lib/text.mjs";
import { listAppFolders } from "./apps.mjs";
import { listSkillFolders, readSkillLinks, removeLinkCommand, skillFolderPath } from "./skill-links.mjs";

/** A line break, with or without the carriage return Windows adds. */
const LINE_BREAK = /\r?\n/;

/**
 * Whether the text has this line, ignoring spaces around it.
 * @param {string | null} text the file's text, or null when there is no file
 * @param {string} line the line to look for
 * @param {NodeJS.Platform} platform on Windows, a path in the line matches whatever its case
 * @returns {boolean} true when one of the lines matches
 */
export const hasLine = (text, line, platform) =>
  Boolean(text?.split(LINE_BREAK).some((existing) => isSameLine(existing.trim(), line, platform)));

/**
 * @typedef {{ kind: "source-missing", file: string }
 *   | { kind: "missing" }
 *   | { kind: "without-line", text: string, missingLines: string[] }
 *   | { kind: "present", text: string }} SharedRulesState
 */

/**
 * The rule files projects/CLAUDE.md loads on every task.
 * @param {import("./layout.mjs").TaskFlowLayout} layout where the rule files are
 * @returns {string[]} their paths, common rules first
 */
const importedRuleFiles = (layout) => [layout.commonRulesFile, layout.taskFlowRulesFile];

/**
 * The `@` lines projects/CLAUDE.md needs.
 * @param {import("./layout.mjs").TaskFlowLayout} layout where the rule files are
 * @returns {string[]} one line per rule file, common rules first
 */
export const importedRuleLines = (layout) => importedRuleFiles(layout).map(toImportLine);

/**
 * The file's text with its missing `@` lines added: below the common rules line when it has one, so the common rules
 * always load first, or else at the top.
 * @param {string} text the file's text
 * @param {string[]} missingLines the lines to add
 * @param {import("./layout.mjs").TaskFlowLayout} layout where the common rules file is
 * @param {NodeJS.Platform} platform the operating system, which decides whether a path's case matters
 * @returns {string} the new text
 */
export const withImportedRuleLines = (text, missingLines, layout, platform) => {
  const lines = text.split("\n");
  const commonLine = toImportLine(layout.commonRulesFile);
  const insertAt = lines.findIndex((line) => hasLine(line, commonLine, platform)) + 1;

  lines.splice(insertAt, 0, ...missingLines);

  return lines.join("\n");
};

/**
 * Reads projects/CLAUDE.md: whether it exists, and whether it has the lines that load the shared rules.
 * @param {import("./layout.mjs").TaskFlowLayout} layout where the shared rules file and the rule files are
 * @param {import("../../../cli/lib/files.mjs").Files} files reads the disk
 * @param {NodeJS.Platform} platform the operating system, which decides whether a path's case matters
 * @returns {SharedRulesState} one of this repo's rule files missing, or projects/CLAUDE.md missing, without some
 *   of the lines, or with them all; with the file's text when it exists
 */
export const readSharedRulesState = (layout, files, platform) => {
  const missingSource = importedRuleFiles(layout).find((file) => !files.exists(file));

  if (missingSource) {
    return { kind: "source-missing", file: missingSource };
  }

  const text = files.readText(layout.sharedRulesFile);

  if (text === null) {
    return { kind: "missing" };
  }

  const missingLines = importedRuleLines(layout).filter((line) => !hasLine(text, line, platform));

  return missingLines.length === 0 ? { kind: "present", text } : { kind: "without-line", text, missingLines };
};

/**
 * What the shared rules state means, as a check result. `todo` is what `setup` does.
 * @param {SharedRulesState} state what readSharedRulesState found
 * @returns {import("../../../cli/lib/contract.mjs").CheckResult} done, todo or blocked, with the reason and any fix
 */
export const describeSharedRules = (state) => {
  switch (state.kind) {
    case "source-missing":
      return {
        status: "blocked",
        reason: `${displayPath(state.file)} is missing from this repo`,
        fix: "Run git pull in this repo, or clone it again.",
      };
    case "missing":
      return { status: "todo", reason: "the file doesn't exist yet", action: "create it, with the lines" };
    case "without-line":
      return {
        status: "todo",
        reason: `the file doesn't have ${state.missingLines.join(" or ")} yet`,
        action: "add what's missing, after a backup beside it",
      };
    case "present":
      return { status: "done", reason: "the lines are there" };
  }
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
    return { status: "todo", reason: `link ${plural(countSkills(layout, files, links.toLink), "skill")}${own}` };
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
 * Whether the task flow is on: projects/CLAUDE.md loads the task flow's rules file. Nothing else records it.
 * @param {import("./layout.mjs").TaskFlowLayout} layout where the shared rules file and the task flow's rules are
 * @param {import("../../../cli/lib/files.mjs").Files} files reads the disk
 * @param {NodeJS.Platform} platform the operating system, which decides whether a path's case matters
 * @returns {boolean} true when the shared rules file has the line that loads the task flow's rules
 */
export const isTaskFlowOn = (layout, files, platform) =>
  hasLine(files.readText(layout.sharedRulesFile), toImportLine(layout.taskFlowRulesFile), platform);

/**
 * Whether `setup` has nothing left to do for the task flow on this computer.
 * @param {import("./layout.mjs").TaskFlowLayout} layout where the shared rules file, the skills link and this repo are
 * @param {import("../../../cli/lib/files.mjs").Files} files reads the disk
 * @param {NodeJS.Platform} platform the operating system, which decides whether a path's case matters
 * @returns {boolean} true when the shared rules lines and every skill link are in place
 */
export const isComputerSetUp = (layout, files, platform) => {
  const links = readProjectsSkillLinks(layout, files);

  return readSharedRulesState(layout, files, platform).kind === "present"
    && links.kind === "folder"
    && links.toLink.length === 0
    && links.stray.length === 0;
};

/**
 * How far this computer has got with the task flow.
 * @typedef {{ isOn: boolean, isSetUp: boolean, appCount: number, addedAppCount: number }} SetupProgress
 *   isOn: the task flow is on; isSetUp: setup has nothing left to do; appCount: app folders found; addedAppCount:
 *   those add-app has prepared
 */

/**
 * How far this computer has got, for the menu's status line and its suggested next command.
 * @param {import("./layout.mjs").TaskFlowLayout} layout where the shared files and the app folders are
 * @param {import("../../../cli/lib/files.mjs").Files} files reads the disk
 * @param {NodeJS.Platform} platform the operating system, which decides whether a path's case matters
 * @returns {SetupProgress} whether the task flow is on and set up, and how many apps there are and have been added
 */
export const readSetupProgress = (layout, files, platform) => {
  const apps = listAppFolders(layout, files);

  return {
    isOn: isTaskFlowOn(layout, files, platform),
    isSetUp: isComputerSetUp(layout, files, platform),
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
