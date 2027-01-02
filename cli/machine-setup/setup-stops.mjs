// @ts-check
// What stops `setup` before any question: on a Mac, an old git or a `gh` that isn't ready, and on any computer, a copy
// of this repo that is a git worktree.

import { join } from "node:path";
import { StepFailure, StoppedError } from "../lib/errors.mjs";
import { runProcess } from "../lib/exec.mjs";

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
 * @param {import("../lib/contract.mjs").Context} context the run's environment, folder and stop signal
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
 * @param {import("../lib/layout.mjs").Layout} layout where this repo is
 * @param {import("../lib/files.mjs").Files} files reads the disk
 */
export const assertNotWorktree = (layout, files) => {
  if (WORKTREE_GIT_FILE.test(files.readText(join(layout.repoRoot, ".git")) ?? "")) {
    throw new StepFailure(
      "This copy of the repo is a git worktree. Agents linked to it lose their rules and skills once it's deleted.",
      "Run setup from the main clone. To only see the plan here, add --dry-run.",
    );
  }
};
