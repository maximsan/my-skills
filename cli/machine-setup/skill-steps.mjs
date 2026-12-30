// @ts-check
// setup's steps for skills: link this repo's skills into the home folder, and install the missing package skills.
//
// A real folder where a link belongs is never touched. It gets a row of its own that says what to do, so the other
// skills are still linked.

import { join } from "node:path";
import { listSkillFolders, skillFolderPath } from "../../task-flow/cli/lib/skill-links.mjs";
import { agentPaths } from "../lib/agent-paths.mjs";
import { StepFailure, StoppedError } from "../lib/errors.mjs";
import { runProcess } from "../lib/exec.mjs";
import { homePath } from "../lib/layout.mjs";
import { plural } from "../lib/text.mjs";

/** @typedef {import("../lib/contract.mjs").Context} Context */
/** @typedef {import("../lib/contract.mjs").Step} Step */
/** @typedef {import("./package-skills.mjs").PackageSkillGroup} PackageSkillGroup */

/** Long enough to download the installer and a repo on a slow connection. */
const INSTALL_TIMEOUT_MS = 300_000;

const MS_PER_MINUTE = 60_000;

/** The names `npx skills` gives the agents, as messages show them. */
const AGENT_NAMES = new Map([["claude-code", "Claude Code"], ["codex", "Codex"], ["opencode", "OpenCode"]]);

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

  /** @type {Step} */
  const linkStep = {
    title: `Links to this repo's skills in ${shownFolder}/`,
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

/**
 * Runs `npx skills add` for some skills of one repo.
 * @param {Context} context the run's environment, home folder, operating system and stop signal
 * @param {string[]} args what to pass to npx
 * @returns {Promise<import("../lib/exec.mjs").ProcessResult>} what happened
 */
const runNpx = ({ env, homeDirectory, platform, signal }, args) => {
  // On Windows npx is a .cmd file, which only a shell can start. Every argument comes from package-skills.mjs.
  const isWindows = platform === "win32";
  const [command, commandArgs] = isWindows ? [["npx", ...args].join(" "), []] : ["npx", args];

  return runProcess(command, commandArgs, {
    cwd: homeDirectory,
    env,
    signal,
    timeoutMs: INSTALL_TIMEOUT_MS,
    shell: isWindows,
  });
};

/**
 * Installs the skills of one group that aren't in the shared skills folder yet. One already there is left as it is,
 * whatever its version.
 * @param {Context} context everything the step uses
 * @param {PackageSkillGroup} group the skills, their repo and their agents
 * @returns {Step} the step
 */
const installGroup = (context, { repo, agents, skills }) => {
  const { files, homeDirectory } = context;
  const { sharedSkills } = agentPaths(homeDirectory);
  const missingSkills = () => skills.filter((name) => !files.isDirectory(join(sharedSkills, name)));
  const agentNames = agents.map((agent) => AGENT_NAMES.get(agent)).join(", ");

  return {
    title: `Skills from ${repo} for ${agentNames}`,
    canFailAlone: true,
    check: () => {
      const missing = missingSkills();

      return missing.length === 0
        ? { status: "done", reason: `${plural(skills.length, "skill")} installed` }
        : { status: "todo", reason: `install ${missing.join(", ")}` };
    },
    apply: async () => {
      const args = ["skills", "add", repo, "-g", "--skill", ...missingSkills(), "--agent", ...agents, "-y"];
      const result = await runNpx(context, ["--yes", ...args]);

      if (result.aborted) {
        throw new StoppedError();
      }

      // The installer ends with exit code 0 even when the repo has no skill of that name, so the folders decide.
      const notInstalled = missingSkills();

      if (notInstalled.length === 0) {
        return;
      }

      const why = result.failedToStart
        ? "npx couldn't be started"
        : result.timedOut
          ? `npx took longer than ${INSTALL_TIMEOUT_MS / MS_PER_MINUTE} minutes`
          : `npx ended with exit code ${result.code}`;

      throw new StepFailure(
        `${notInstalled.join(", ")} not installed: ${why}`,
        result.failedToStart
          ? "Install a current Node from https://nodejs.org, which brings npx, then run setup again."
          : `To see why, run  npx ${args.join(" ")}  yourself. Then run setup again.`,
      );
    },
  };
};

/**
 * The steps that install the missing package skills, one per repo and set of agents.
 * @param {Context} context everything the steps use
 * @param {PackageSkillGroup[]} groups the package skills this computer should have
 * @returns {Step[]} the steps
 */
export const packageSkillSteps = (context, groups) => groups.map((group) => installGroup(context, group));
