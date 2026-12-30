// @ts-check
// The tools every machine needs, checked the same way by `setup` and `doctor`: a new enough Node, git, and the
// `claude-rules` command on PATH. Also what only `setup` stops for: a Mac's git version and `gh` sign-in, and a copy of
// this repo that is a git worktree.

import { dirname, join } from "node:path";
import { COMMAND_NAME, MINIMUM_NODE_MAJOR } from "./constants.mjs";
import { StepFailure, StoppedError } from "./errors.mjs";
import { findExecutable, runProcess } from "./exec.mjs";
import { GIT_MISSING } from "./git.mjs";
import { relativeInside } from "./layout.mjs";

/** The "v" in front of a Node version string, e.g. "v20.11.0". */
const VERSION_PREFIX = /^v/;

/**
 * The major version number from a Node version string.
 * @param {string} version e.g. "v20.11.0"
 * @returns {number} the major version, e.g. 20
 */
const nodeMajorVersion = (version) => {
  const [major] = version.replace(VERSION_PREFIX, "").split(".");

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

/** The oldest Git a Mac may have: the first that runs git hooks set in the global git config. */
const MINIMUM_MAC_GIT = { major: 2, minor: 54 };

/** Long enough for GitHub to answer on a slow connection. */
const GH_TIMEOUT_MS = 30_000;

/** The `gitdir:` line in the `.git` file of a git worktree. The main clone has a `.git` folder instead. */
const WORKTREE_GIT_FILE = /^gitdir: .*[\\/]worktrees[\\/][^\\/]+\s*$/;

/**
 * Stops unless Git is new enough for a Mac, whose global git hooks need it.
 * @param {string} version the installed Git's version, e.g. "2.44.0"
 */
export const assertMacGitVersion = (version) => {
  const [major, minor] = version.split(".").map(Number);
  const { major: neededMajor, minor: neededMinor } = MINIMUM_MAC_GIT;

  if (major < neededMajor || (major === neededMajor && minor < neededMinor)) {
    throw new StepFailure(
      `git ${version} is too old. The global git hooks need git ${neededMajor}.${neededMinor} or newer, and don't run `
      + "on an older one.",
      "Update git with  brew upgrade git , open a new terminal, then run setup again.",
    );
  }
};

/**
 * Stops unless GitHub's command-line tool, `gh`, is installed and signed in, because this repo's skills run it.
 * @param {import("./contract.mjs").Context} context the run's environment, folder and stop signal
 * @returns {Promise<void>} resolves when gh is ready
 */
export const assertGitHubSignIn = async ({ env, signal, homeDirectory }) => {
  const result = await runProcess("gh", ["auth", "status", "--active", "--hostname", "github.com"], {
    cwd: homeDirectory,
    env,
    signal,
    timeoutMs: GH_TIMEOUT_MS,
  });

  if (result.aborted) {
    throw new StoppedError();
  }

  if (result.failedToStart) {
    throw new StepFailure(
      "gh, GitHub's command-line tool, isn't installed or isn't on PATH. The skills need it.",
      "Run  brew install gh , then  gh auth login , then run setup again.",
    );
  }

  if (result.code !== 0) {
    throw new StepFailure(
      "gh, GitHub's command-line tool, isn't signed in, or couldn't reach GitHub. The skills need it.",
      "Run  gh auth status  to see which. If it isn't signed in, run  gh auth login . Then run setup again.",
    );
  }
};

/**
 * Stops when this copy of the repo is a git worktree. Every agent would be linked to it, and deleting the worktree
 * would break them all.
 * @param {import("./layout.mjs").Layout} layout where this repo is
 * @param {import("./files.mjs").Files} files reads the disk
 */
export const assertNotWorktree = (layout, files) => {
  if (WORKTREE_GIT_FILE.test(files.readText(join(layout.repoRoot, ".git")) ?? "")) {
    throw new StepFailure(
      "This copy of the repo is a git worktree. Agents linked to it lose their rules and skills once it's deleted.",
      "Run setup from the main clone. To only see the plan here, add --dry-run.",
    );
  }
};
