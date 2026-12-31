// @ts-check
// setup's steps that link this repo's skills into the home folder.
//
// A real folder where a link belongs is never touched. It gets a row of its own that says what to do, so the other
// skills are still linked.

import { join } from "node:path";
import { listSkillFolders, skillFolderPath } from "../../task-flow/cli/lib/skill-links.mjs";
import { agentPaths } from "../lib/agent-paths.mjs";
import { homePath } from "../lib/layout.mjs";
import { plural } from "../lib/text.mjs";

/** @typedef {import("../lib/contract.mjs").Context} Context */
/** @typedef {import("../lib/contract.mjs").Step} Step */

/**
 * What one home skills folder holds, measured against this repo's skills.
 * @typedef {object} HomeSkillLinks
 * @property {string[]} linked skills whose link leads here, directly or through another link
 * @property {string[]} toLink skills with nothing there yet
 * @property {{ name: string, target: string }[]} toReplace links that lead somewhere else
 * @property {string[]} inTheWay skills with a real folder or file there
 */

/**
 * Reads one home skills folder.
 * @param {Context} context the run's files
 * @param {import("../../task-flow/cli/lib/layout.mjs").TaskFlowLayout} layout where this repo's skill folders are
 * @param {string} folder the skills folder, e.g. ~/.claude/skills
 * @returns {HomeSkillLinks} what's there for each of this repo's skills
 */
const readHomeSkillLinks = ({ files }, layout, folder) => {
  /** @type {HomeSkillLinks} */
  const links = { linked: [], toLink: [], toReplace: [], inTheWay: [] };

  for (const name of listSkillFolders(layout, files)) {
    const path = join(folder, name);
    const found = files.inspectPath(path);
    const leadsTo = files.realPath(path);

    if (found.kind === "missing") {
      links.toLink.push(name);
    } else if (leadsTo !== null && leadsTo === files.realPath(skillFolderPath(layout, files, name))) {
      links.linked.push(name);
    } else if (found.kind === "link") {
      links.toReplace.push({ name, target: found.target });
    } else {
      links.inTheWay.push(name);
    }
  }

  return links;
};

/**
 * The steps for one home skills folder: one for its links, and one for each real folder in a link's place.
 * @param {Context} context the run's files and home folder
 * @param {import("../../task-flow/cli/lib/layout.mjs").TaskFlowLayout} layout where this repo's skill folders are
 * @param {string} folder the skills folder, e.g. ~/.claude/skills
 * @returns {Step[]} the steps
 */
const linkSkillsInto = (context, layout, folder) => {
  const { files, homeDirectory } = context;
  const shownFolder = homePath(folder, homeDirectory);
  const folderInfo = files.inspectPath(folder);
  const realFolder = folderInfo.kind === "link" ? `, a link to ${homePath(folderInfo.target, homeDirectory)}` : "";

  /** @type {Step} */
  const linkStep = {
    title: `Links to this repo's skills in ${shownFolder}/${realFolder}`,
    check: () => {
      const { linked, toLink, toReplace } = readHomeSkillLinks(context, layout, folder);

      if (toLink.length === 0 && toReplace.length === 0) {
        return { status: "done", reason: `${plural(linked.length, "folder")} linked` };
      }

      const replaced = toReplace.map(({ name, target }) =>
        `${name}, which leads to ${homePath(target, homeDirectory)}`);
      const work = [
        ...(toLink.length > 0 ? [`link ${toLink.join(", ")}`] : []),
        ...(replaced.length > 0 ? [`replace the link ${replaced.join("; the link ")}`] : []),
      ];

      return { status: "todo", reason: work.join("; ") };
    },
    apply: () => {
      const { toLink, toReplace } = readHomeSkillLinks(context, layout, folder);
      const replacedNames = toReplace.map(({ name }) => name);

      for (const name of replacedNames) {
        files.removeLink(join(folder, name));
      }

      for (const name of [...toLink, ...replacedNames]) {
        files.createDirectoryLink(skillFolderPath(layout, files, name), join(folder, name));
      }
    },
  };

  return [
    linkStep,
    ...readHomeSkillLinks(context, layout, folder).inTheWay.map((name) => ({
      title: homePath(join(folder, name), homeDirectory),
      check: () =>
        /** @type {import("../lib/contract.mjs").CheckResult} */ ({
          status: "blocked",
          reason: "it's not a link to this repo's skill of that name, so it was left as it is",
          fix: `Compare it with ${homePath(skillFolderPath(layout, files, name), homeDirectory)}. If nothing in it is `
            + "worth keeping, delete it, then run setup again.",
        }),
    })),
  ];
};

/**
 * Links this repo's skills into the folders the agents read: Codex's and OpenCode's, and Claude Code's.
 * @param {Context} context the run's files and home folder
 * @param {import("../../task-flow/cli/lib/layout.mjs").TaskFlowLayout} layout where the skill folders are
 * @param {boolean} hasTaskFlow whether to link the task flow's skills too
 * @returns {Step[]} the steps
 */
export const ownerSkillSteps = (context, layout, hasTaskFlow) => {
  const linkedLayout = hasTaskFlow ? layout : { ...layout, skillSources: [layout.skillsSource] };
  const { sharedSkills, claudeSkills } = agentPaths(context.homeDirectory);

  return [sharedSkills, claudeSkills].flatMap((folder) => linkSkillsInto(context, linkedLayout, folder));
};
