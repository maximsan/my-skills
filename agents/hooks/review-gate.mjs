#!/usr/bin/env node
// @ts-check
// The review gate. An agent runs it before each shell command, with the command as JSON on stdin. It blocks
// `gh pr create` until the review-and-fix skill has reviewed the commit the pull request would be opened from. It
// also blocks a `git push` of an unreviewed commit to a branch that already has an open PR.
//
// The skill's last step writes that commit to `<git dir>/claude-reviewed`. Every agent reads that same file, so a
// review recorded in one agent counts in the others.

import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { homedir } from "node:os";
import { resolve } from "node:path";
import { answerShellCall, isRunDirectly } from "./lib/agent-event.mjs";
import { gitSubcommand, HOME_START, shellCommands } from "./lib/shell-commands.mjs";

export const REVIEWED_COMMIT_FILE = "claude-reviewed";

const FORCE_MARK = /^\+/;
const BRANCH_PREFIX = /^refs\/heads\//;
const HEAD_EQUALS = "--head=";
const HEAD_OPTIONS = new Set(["--head", "-H"]);
const SHORT_COMMIT_LENGTH = 8;

/** The `git push` options that take the next word as their value. */
const PUSH_OPTIONS_WITH_VALUE = new Set(["-o", "--push-option", "--repo", "--receive-pack", "--exec"]);

/**
 * Whether a command is `gh pr create`.
 * @param {string[]} words one command's words
 * @returns {boolean} true for `gh pr create`
 */
const isPrCreate = ([program, group, action]) => program === "gh" && group === "pr" && action === "create";

/**
 * A command's `git push`, read after git's own options.
 * @param {string[]} words one command's words
 * @returns {ReturnType<typeof gitSubcommand>} the push, or null when the command isn't `git push`
 */
function pushCommand(words) {
  const git = gitSubcommand(words);

  return git?.subcommand === "push" ? git : null;
}

/**
 * Whether a command is `git push`.
 * @param {string[]} words one command's words
 * @returns {boolean} true for `git push`
 */
const isPush = (words) => pushCommand(words) !== null;

/**
 * Runs git in a folder.
 * @param {string} folder the folder git runs in
 * @param {...string} args git's arguments
 * @returns {string | null} git's trimmed output, or null when it fails
 */
export function runGit(folder, ...args) {
  try {
    return execFileSync("git", ["-C", folder, ...args], {
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
    }).trim();
  } catch {
    return null;
  }
}

/**
 * Whether a shell command opens a pull request.
 * @param {string} command the shell command
 * @returns {boolean} true when one of its commands is `gh pr create`
 */
export function opensPullRequest(command) {
  return shellCommands(command).some(isPrCreate);
}

/**
 * The words of a `git push` that are neither options nor option values: the remote, then the refspecs.
 * @param {string[]} args the words after `push`
 * @returns {string[]} the remote and the refspecs
 */
function pushOperands(args) {
  /** @type {string[]} */
  const operands = [];
  let skipNext = false;

  for (const word of args) {
    if (skipNext) {
      skipNext = false;
    } else if (PUSH_OPTIONS_WITH_VALUE.has(word)) {
      skipNext = true;
    } else if (!word.startsWith("-")) {
      operands.push(word);
    }
  }

  return operands;
}

/**
 * What a `git push` sends: the local commit, the remote branch it lands on, and the folder `git -C` names. Reads the
 * first refspec; without one, `branch` is null and git pushes the current branch.
 * @param {string} command the shell command
 * @returns {{ source: string, branch: string | null, folder: string | null } | null} null when the command pushes
 *   nothing or deletes a branch
 */
export function pushTarget(command) {
  const push = shellCommands(command).map(pushCommand).find((git) => git !== null);

  if (!push) {
    return null;
  }

  if (push.args.includes("--delete") || push.args.includes("-d")) {
    return null;
  }

  const [, refspec] = pushOperands(push.args);

  if (!refspec) {
    return { source: "HEAD", branch: null, folder: push.folder };
  }

  if (refspec.startsWith(":")) {
    return null;
  }

  const [source, destination = source] = refspec.replace(FORCE_MARK, "").split(":");

  return { source, branch: destination.replace(BRANCH_PREFIX, ""), folder: push.folder };
}

/**
 * Whether GitHub has an open pull request from a branch.
 * @param {string} folder a folder in the repo
 * @param {string} branch the branch the pull request would come from
 * @returns {boolean} true when there is one; false when there is none or gh fails
 */
export function hasOpenPullRequest(folder, branch) {
  try {
    const openCount = execFileSync(
      "gh",
      ["pr", "list", "--head", branch, "--state", "open", "--json", "number", "--jq", "length"],
      { cwd: folder, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] },
    ).trim();

    return Number(openCount) > 0;
  } catch {
    return false;
  }
}

/**
 * A commit's short form.
 * @param {string} commit a full commit hash
 * @returns {string} the hash's first characters, as git shows them
 */
function shortCommit(commit) {
  return commit.slice(0, SHORT_COMMIT_LENGTH);
}

/**
 * Turns a `cd` target into an absolute path, as the shell would.
 * @param {string} target the folder `cd` was given
 * @param {string} baseFolder the folder the command starts in
 * @returns {string} the absolute folder
 */
function absoluteFolder(target, baseFolder) {
  return resolve(baseFolder, target.replace(HOME_START, homedir()));
}

/**
 * The folder of the last `cd` before `gh pr create`, or before another gated command.
 * @param {string} command the shell command
 * @param {string} sessionFolder the folder the command starts in
 * @param {(words: string[]) => boolean} isGated tells the command whose folder is wanted
 * @returns {string | null} the folder, or null when the command never moves
 */
export function lastCdFolder(command, sessionFolder, isGated = isPrCreate) {
  const commands = shellCommands(command);
  const gatedAt = commands.findIndex(isGated);
  const lastCd = commands
    .slice(0, gatedAt === -1 ? commands.length : gatedAt)
    .filter(([program, folder]) => program === "cd" && folder !== undefined)
    .at(-1);

  if (!lastCd) {
    return null;
  }

  const [, folder] = lastCd;

  return absoluteFolder(folder, sessionFolder);
}

/**
 * The branch `gh pr create` names with `--head` or `-H`.
 * @param {string} command the shell command
 * @returns {string | null} the branch, or null without a head option
 */
export function headBranch(command) {
  const words = shellCommands(command).find(isPrCreate) ?? [];

  for (const [index, word] of words.entries()) {
    if (word.startsWith(HEAD_EQUALS)) {
      return word.slice(HEAD_EQUALS.length);
    }

    if (HEAD_OPTIONS.has(word) && index + 1 < words.length) {
      return words[index + 1];
    }
  }

  return null;
}

/**
 * The folder of the worktree that has a branch checked out.
 * @param {string} worktreeList the output of `git worktree list --porcelain`
 * @param {string} branch the branch
 * @returns {string | null} the folder, or null when no worktree holds the branch
 */
export function worktreeFolder(worktreeList, branch) {
  let folder = null;

  for (const line of worktreeList.split("\n")) {
    if (line.startsWith("worktree ")) {
      folder = line.slice("worktree ".length);
    }

    if (line === `branch refs/heads/${branch}`) {
      return folder;
    }
  }

  return null;
}

/**
 * The folder a PR is opened from: a `cd` in the command, else the worktree holding the `--head` branch, else the
 * session's folder.
 * @param {string} command the shell command
 * @param {string} sessionFolder the folder the command starts in
 * @param {typeof runGit} git runs git
 * @returns {string} the folder
 */
export function prFolder(command, sessionFolder, git = runGit) {
  const cdFolder = lastCdFolder(command, sessionFolder);

  if (cdFolder) {
    return cdFolder;
  }

  const branch = headBranch(command);

  if (branch) {
    const worktreeList = git(sessionFolder, "worktree", "list", "--porcelain");
    const branchFolder = worktreeList && worktreeFolder(worktreeList, branch);

    if (branchFolder) {
      return branchFolder;
    }
  }

  return sessionFolder;
}

/**
 * Why the folder's latest commit is not ready for a PR.
 * @param {{ folder: string, headCommit: string, reviewedCommit: string | null, action?: string }}
 *   folderState the folder, its latest commit, the last reviewed commit, and what is blocked
 * @returns {string | null} the reason, or null once the commit is reviewed
 */
export function unreviewedReason({ folder, headCommit, reviewedCommit, action = "Opening a PR" }) {
  if (reviewedCommit === headCommit) {
    return null;
  }

  const lastReviewed = reviewedCommit ? shortCommit(reviewedCommit) : "none";

  return (
    `${action} needs a review of ${shortCommit(headCommit)} in ${folder} first. `
    + "Run the review-and-fix skill on this branch, then run the command again. "
    + `Last reviewed commit: ${lastReviewed}.`
  );
}

/**
 * Whether a commit merges the default branch into the reviewed commit exactly as git does on its own: no conflict,
 * nothing edited by hand. The default branch's code was reviewed when it landed, so such a merge needs no review.
 * @param {string} folder a folder in the repo
 * @param {string} commit the commit to check
 * @param {string | null} reviewedCommit the last reviewed commit
 * @param {typeof runGit} git runs git
 * @returns {boolean} true for such a merge
 */
export function isCleanMergeOfDefault(folder, commit, reviewedCommit, git = runGit) {
  const parentList = git(folder, "rev-list", "--parents", "-n", "1", commit) ?? "";
  const [, branchParent, defaultParent, ...otherParents] = parentList.split(" ");

  if (!reviewedCommit || branchParent !== reviewedCommit || !defaultParent || otherParents.length) {
    return false;
  }

  if (git(folder, "merge-base", "--is-ancestor", defaultParent, "origin/HEAD") === null) {
    return false;
  }

  const mergedTree = git(folder, "merge-tree", "--write-tree", branchParent, defaultParent);

  return mergedTree !== null && mergedTree === git(folder, "rev-parse", `${commit}^{tree}`);
}

/**
 * The commit the review-and-fix skill last recorded.
 * @param {string} gitDir the repo's git dir
 * @returns {string | null} the last reviewed commit, or null when none is recorded
 */
function readReviewedCommit(gitDir) {
  try {
    return readFileSync(`${gitDir}/${REVIEWED_COMMIT_FILE}`, "utf8").trim();
  } catch {
    return null;
  }
}

/**
 * Why a push of an unreviewed commit to a branch with an open PR is blocked.
 * @param {string} command the shell command
 * @param {string} sessionFolder the folder the command starts in
 * @param {typeof runGit} git runs git
 * @param {typeof hasOpenPullRequest} openPullRequest asks GitHub for an open PR
 * @returns {string | null} the reason, or null to let the push run
 */
function pushBlockReason(command, sessionFolder, git, openPullRequest) {
  const target = pushTarget(command);

  if (target === null) {
    return null;
  }

  const cdFolder = lastCdFolder(command, sessionFolder, isPush) ?? sessionFolder;
  const folder = target.folder ? absoluteFolder(target.folder, cdFolder) : cdFolder;
  const branch
    = target.branch && target.branch !== "HEAD" ? target.branch : git(folder, "rev-parse", "--abbrev-ref", "HEAD");
  const pushedCommit = git(folder, "rev-parse", target.source);
  const gitDir = git(folder, "rev-parse", "--absolute-git-dir");

  if (!branch || pushedCommit === null || gitDir === null) {
    return null;
  }

  const reviewedCommit = readReviewedCommit(gitDir);

  // The cheap checks come first: asking GitHub for an open PR goes over the network.
  if (reviewedCommit === pushedCommit || !openPullRequest(folder, branch)) {
    return null;
  }

  if (isCleanMergeOfDefault(folder, pushedCommit, reviewedCommit, git)) {
    return null;
  }

  return unreviewedReason({
    folder,
    headCommit: pushedCommit,
    reviewedCommit,
    action: `Pushing to ${branch}, which has an open PR,`,
  });
}

/**
 * Why a shell command is blocked.
 * @param {{ command: string, folder: string }} shell the command and the folder it starts in
 * @param {typeof runGit} git runs git
 * @param {typeof hasOpenPullRequest} openPullRequest asks GitHub for an open PR
 * @returns {string | null} the reason, or null to let the command run
 */
export function blockReason({ command, folder: sessionFolder }, git = runGit, openPullRequest = hasOpenPullRequest) {
  if (!opensPullRequest(command)) {
    return pushBlockReason(command, sessionFolder, git, openPullRequest);
  }

  const folder = prFolder(command, sessionFolder, git);
  const headCommit = git(folder, "rev-parse", "HEAD");
  const gitDir = git(folder, "rev-parse", "--absolute-git-dir");

  if (headCommit === null || gitDir === null) {
    return null;
  }

  const reviewedCommit = readReviewedCommit(gitDir);

  if (reviewedCommit === headCommit || isCleanMergeOfDefault(folder, headCommit, reviewedCommit, git)) {
    return null;
  }

  return unreviewedReason({ folder, headCommit, reviewedCommit });
}

if (isRunDirectly(import.meta.url)) {
  answerShellCall((shell) => blockReason(shell), readFileSync(0, "utf8"));
}
