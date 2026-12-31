// @ts-check
// The tools every machine needs, checked the same way by `setup` and `doctor`: a new enough Node, git, and the
// `claude-rules` command on PATH.

import { dirname, join } from "node:path";
import { COMMAND_NAME, MINIMUM_NODE_MAJOR } from "./constants.mjs";
import { findExecutable } from "./exec.mjs";
import { GIT_MISSING } from "./git.mjs";
import { relativeInside } from "./layout.mjs";

/** The "v" in front of a Node version string, e.g. "v20.11.0". */
export const NODE_VERSION_PREFIX = /^v/;

/**
 * The major version number from a Node version string.
 * @param {string} version e.g. "v20.11.0"
 * @returns {number} the major version, e.g. 20
 */
const nodeMajorVersion = (version) => {
  const [major] = version.replace(NODE_VERSION_PREFIX, "").split(".");

  return Number(major);
};

/**
 * The checks for the tools this CLI needs: a new enough Node, and git on PATH. doctor shows both. setup only needs
 * git's, since main.mjs has already checked Node before setup can start. When a check is done, its reason is the
 * version found.
 * @param {import("./contract.mjs").Context} context the run's Node version, git and paths
 * @returns {{ node: import("./contract.mjs").Step, git: import("./contract.mjs").Step }} one check for each tool
 */
export const checkTools = ({ nodeVersion, git, layout }) => ({
  node: {
    title: `Node ${MINIMUM_NODE_MAJOR} or newer`,
    check: () =>
      nodeMajorVersion(nodeVersion) >= MINIMUM_NODE_MAJOR
        ? { status: "done", reason: nodeVersion }
        : { status: "blocked", reason: `found ${nodeVersion}`, fix: "Install a current Node from https://nodejs.org." },
  },
  git: {
    title: "git",
    check: async () => {
      const version = await git.version(layout.repoRoot);

      return version ? { status: "done", reason: version } : { status: "blocked", ...GIT_MISSING };
    },
  },
});

/**
 * @typedef {{ kind: "missing" } | { kind: "ours", path: string } | { kind: "elsewhere", path: string }} CommandState
 */

/**
 * Whether `claude-rules` is on PATH, and whether it runs this copy of the repo. npm links the command back to the
 * clone it was installed from: through a symlink on macOS and Linux, and through
 * `<npm folder>/node_modules/claude-rules` (a junction) next to the `.cmd` launcher on Windows.
 * @param {import("./layout.mjs").Layout} layout where this repo is
 * @param {import("./files.mjs").Files} files follows links to where they lead
 * @param {{ env: NodeJS.ProcessEnv, platform: NodeJS.Platform }} environment the PATH to search, and the operating
 *   system
 * @returns {CommandState} whether the command was found, and whether it runs this repo
 */
export const readCommandState = (layout, files, { env, platform }) => {
  const path = findExecutable(COMMAND_NAME, { env, platform });

  if (!path) {
    return { kind: "missing" };
  }

  const repoRoot = files.realPath(layout.repoRoot) ?? layout.repoRoot;
  const candidates = [files.realPath(path), files.realPath(join(dirname(path), "node_modules", COMMAND_NAME))];
  const isInsideRepo = (/** @type {string | null} */ candidate) =>
    candidate !== null && relativeInside(repoRoot, candidate) !== null;

  return candidates.some(isInsideRepo) ? { kind: "ours", path } : { kind: "elsewhere", path };
};
