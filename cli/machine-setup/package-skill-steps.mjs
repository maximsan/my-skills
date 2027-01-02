// @ts-check
// setup's steps that install the missing package skills, listed in package-skills.mjs.
//
// The installer deletes a folder that is in a skill's place. So such a folder gets a row of its own that says what to
// do, and that skill isn't installed. The other skills still are.

import { join } from "node:path";
import { agentPaths } from "../lib/agent-paths.mjs";
import { StepFailure, StoppedError } from "../lib/errors.mjs";
import { runProcess, stopWithStartedPrograms } from "../lib/exec.mjs";
import { homePath } from "../lib/layout.mjs";
import { isWindows } from "../lib/platform.mjs";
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
 * Runs `npx skills add` for some skills of one repo.
 * @param {Context} context the run's environment, home folder, operating system and stop signal
 * @param {string[]} args what to pass to npx
 * @returns {Promise<import("../lib/exec.mjs").ProcessResult>} what happened
 */
const runNpx = ({ env, homeDirectory, platform, signal }, args) => {
  // On Windows npx is a .cmd file, which only a shell can start. Every argument comes from package-skills.mjs.
  const needsShell = isWindows(platform);
  const [command, commandArgs] = needsShell ? [["npx", ...args].join(" "), []] : ["npx", args];

  return runProcess(command, commandArgs, {
    cwd: homeDirectory,
    env,
    signal,
    timeoutMs: INSTALL_TIMEOUT_MS,
    shell: needsShell,
    stopMethod: stopWithStartedPrograms(platform),
  });
};

/**
 * What a home folder holds for one group of package skills.
 * @typedef {object} PackageSkillsFound
 * @property {string[]} toInstall skills that aren't in the shared skills folder
 * @property {string[]} toLink installed skills that Claude Code has no working link to yet
 * @property {string[]} inTheWay full paths of the folders and files that installing or linking would replace
 * @property {string[]} missing every skill that isn't there for all its agents yet, whatever stands in its way
 * @property {{ path: string, target: string }[]} toReplace links that installing or linking replaces
 */

/**
 * Reads what's there for one group of package skills. A skill is installed when its SKILL.md is there, since a stopped
 * install can leave a folder without one. The installer replaces a real folder without a backup, so a folder it would
 * replace counts as in the way.
 * @param {Context} context the run's files and home folder
 * @param {PackageSkillGroup} group the skills and their agents
 * @returns {PackageSkillsFound} what's there, and what's missing
 */
const readPackageSkills = ({ files, homeDirectory }, { agents, skills }) => {
  const { sharedSkills, claudeSkills } = agentPaths(homeDirectory);
  const isForClaude = agents.includes("claude-code");

  /** @type {PackageSkillsFound} */
  const found = { toInstall: [], toLink: [], inTheWay: [], missing: [], toReplace: [] };

  /**
   * Whether replacing what's at a path would lose something. A link or an empty folder holds nothing of its own.
   * @param {string} path where the installer or a link would go
   * @returns {boolean} true for a file, or a folder with anything in it
   */
  const holdsSomething = (path) => {
    const info = files.inspectPath(path);

    return info.kind === "file" || (info.kind === "directory" && info.entries.length > 0);
  };

  for (const name of skills) {
    const sharedPath = join(sharedSkills, name);
    const claudePath = join(claudeSkills, name);
    const isInstalled = files.exists(join(sharedPath, "SKILL.md"));
    const isMissingForClaude = isForClaude && !files.exists(join(claudePath, "SKILL.md"));

    if (isInstalled && !isMissingForClaude) {
      continue;
    }

    found.missing.push(name);

    const pathsToFill = [...(isInstalled ? [] : [sharedPath]), ...(isForClaude ? [claudePath] : [])];
    const inTheWay = pathsToFill.filter(holdsSomething);

    if (inTheWay.length > 0) {
      found.inTheWay.push(...inTheWay);
      continue;
    }

    for (const path of pathsToFill) {
      const info = files.inspectPath(path);

      if (info.kind === "link") {
        found.toReplace.push({ path, target: info.target });
      }
    }

    if (!isInstalled) {
      found.toInstall.push(name);
    } else {
      found.toLink.push(name);
    }
  }

  return found;
};

/**
 * Links installed skills into Claude Code's skills folder. Running the installer again would replace the installed
 * folder, and any change made in it.
 * @param {Context} context the run's files and home folder
 * @param {string[]} names the skills
 */
const linkInstalledForClaude = ({ files, homeDirectory }, names) => {
  const { sharedSkills, claudeSkills } = agentPaths(homeDirectory);

  for (const name of names) {
    const path = join(claudeSkills, name);
    const { kind } = files.inspectPath(path);

    if (kind === "link") {
      files.removeLink(path);
    } else if (kind === "directory") {
      files.removeEmptyDirectory(path);
    }

    files.createDirectoryLink(join(sharedSkills, name), path);
  }
};

/**
 * Installs the skills of one group that are missing. One already there is left as it is, whatever its version.
 * @param {Context} context everything the step uses
 * @param {PackageSkillGroup} group the skills, their repo and their agents
 * @returns {Step} the step
 */
const installGroup = (context, group) => {
  const { repo, agents, skills } = group;
  const { homeDirectory } = context;
  const agentNames = agents.map((agent) => AGENT_NAMES.get(agent)).join(", ");

  return {
    title: `Skills from ${repo} for ${agentNames}`,
    canFailAlone: true,
    check: () => {
      const { toInstall, toLink, inTheWay, toReplace } = readPackageSkills(context, group);

      if (toInstall.length === 0 && toLink.length === 0) {
        return inTheWay.length > 0
          ? { status: "skipped", reason: "the skills still missing have a folder in their place" }
          : { status: "done", reason: `${plural(skills.length, "skill")} installed` };
      }

      const work = [
        ...(toInstall.length > 0 ? [`install ${toInstall.join(", ")}`] : []),
        ...(toLink.length > 0 ? [`link ${toLink.join(", ")} for Claude Code`] : []),
        ...toReplace.map(({ path, target }) =>
          `replace the link ${homePath(path, homeDirectory)}, which leads to ${homePath(target, homeDirectory)}`),
      ];

      return { status: "todo", reason: work.join("; ") };
    },
    apply: async () => {
      const { toInstall, toLink } = readPackageSkills(context, group);

      linkInstalledForClaude(context, toLink);

      if (toInstall.length === 0) {
        return;
      }

      const args = ["skills", "add", repo, "-g", "--skill", ...toInstall, "--agent", ...agents, "-y"];
      const result = await runNpx(context, ["--yes", ...args]);

      if (result.aborted) {
        throw new StoppedError("the installer may have left part of a skill behind");
      }

      // The installer ends with exit code 0 even when the repo has no skill of that name, so the folders decide.
      const { missing } = readPackageSkills(context, group);
      const notInstalled = toInstall.filter((name) => missing.includes(name));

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
 * A step for one folder or file that installing a skill would replace. It's left alone.
 * @param {Context} context the run's home folder
 * @param {string} path what's in the way
 * @returns {Step} the step
 */
const packageSkillInTheWay = ({ homeDirectory }, path) => {
  const shownPath = homePath(path, homeDirectory);

  return {
    title: shownPath,
    check: () => ({
      status: "blocked",
      reason: "installing the skill of that name would delete what's there, so it wasn't installed",
      fix: `If ${shownPath} is left from an install that stopped, or you don't need it, delete it. Otherwise move it `
        + "somewhere else. Then run setup again.",
    }),
  };
};

/**
 * The steps that install the missing package skills: one per repo and set of agents, and one for each folder in a
 * skill's way.
 * @param {Context} context everything the steps use
 * @param {PackageSkillGroup[]} groups the package skills this computer should have
 * @returns {Step[]} the steps
 */
export const packageSkillSteps = (context, groups) =>
  groups.flatMap((group) => [
    installGroup(context, group),
    ...readPackageSkills(context, group).inTheWay.map((path) => packageSkillInTheWay(context, path)),
  ]);
