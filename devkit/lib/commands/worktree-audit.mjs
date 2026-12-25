// @ts-check
// lib/commands/worktree-audit.mjs - every git worktree below the current folder, or the folders named, with whether
// its folder could go, compared against GitHub itself. Reads only: nothing is fetched, changed or removed.
//
// Local tracking branches can name commits GitHub no longer has, so "pushed" means the commit is a branch tip on
// GitHub, and "merged" means it is in the default branch or in a merged pull request, which also finds a squash
// merge.

import { readdir, readlink, stat } from "node:fs/promises";
import path from "node:path";
import {
  DAY_MS,
  DU_TIMEOUT_MS,
  EXIT_OK,
  exists,
  git,
  GIT_FOLDER,
  HELP_FLAGS,
  HOST_RULES,
  LINE_BREAK,
  NODE_MODULES,
  runProgram,
  SafetyError,
  tildePath,
} from "../shared/index.mjs";

const DEFAULT_BRANCHES = ["origin/HEAD", "origin/main", "origin/master"];

/** A process's folder in `/proc` is named by its id, such as `412`. Other names, such as `self`, are not processes. */
const PROCESS_ID = /^\d+$/;

/** Printed when no source names a running process's folder, so the "in use" status can't be trusted. */
export const IN_USE_WARNING = "Warning: found no folder of a running program, so a worktree in use may look free.";

const RECENT_DAYS = 7;
const KIBIBYTES_PER_GIBIBYTE = 1024 * 1024;

/** The first 10 characters of an ISO timestamp are its date, e.g. `2026-11-05`. */
const ISO_DATE_LENGTH = "YYYY-MM-DD".length;

const HELP = `Every git worktree below the current folder, or the folders named, with whether its folder could go.
Reads only: nothing is fetched, changed or removed.

  devkit worktree-audit [FOLDER ...]

Each folder is searched down to each repo, at any depth. Dot-folders and ${NODE_MODULES} are skipped.
One row per worktree: its status, size in GB, the date its folder last changed, its branch and its folder.
"in use" comes from lsof, or on Linux from /proc. When neither finds a running program's folder, a warning says so.
`;

/** From most to least reason to keep the folder. */
export const STATUS = {
  inUse: "in use",
  changes: "has changes",
  unpushed: "unpushed",
  recent: "recent",
  pushed: "pushed, not merged",
  merged: "merged",
};

const STATUS_ORDER = Object.values(STATUS);

/**
 * The worktrees in `git worktree list --porcelain` output, main checkout first.
 * @param {string} porcelain what `git worktree list --porcelain` printed
 * @returns {{folder: string, branch: string | null, prunable: boolean}[]} each worktree's folder, its branch or
 *   null when detached, and whether git marks its record prunable
 */
export function parseWorktrees(porcelain) {
  return porcelain.split("\n\n").filter((block) => block.startsWith("worktree ")).map((block) => {
    const lines = block.split("\n");
    const [worktreeLine] = lines;
    const branchLine = lines.find((line) => line.startsWith("branch "));

    return {
      folder: worktreeLine.slice("worktree ".length),
      branch: branchLine ? branchLine.slice("branch refs/heads/".length) : null,
      prunable: lines.some((line) => line.startsWith("prunable")),
    };
  });
}

/**
 * The status of one worktree: the strongest reason to keep its folder.
 *
 * A worktree that has just started sits on a commit already in the default
 * branch, so it looks merged. Recent activity therefore outranks merged.
 * @param {{inUse: boolean, changes: number, merged: boolean, onGitHub: boolean, recent: boolean}} facts what is
 *   known about the worktree:
 *   - `inUse`: a running process works in it
 *   - `changes`: its count of changed files
 *   - `merged`: its commit is in the default branch or in a merged pull request
 *   - `onGitHub`: its commit is a branch tip on GitHub
 *   - `recent`: its folder changed in the last `RECENT_DAYS` days
 * @returns {string} one of the `STATUS` values
 */
export function statusOf({ inUse, changes, merged, onGitHub, recent }) {
  if (inUse) {
    return STATUS.inUse;
  }

  if (changes > 0) {
    return STATUS.changes;
  }

  if (!merged && !onGitHub) {
    return STATUS.unpushed;
  }

  if (recent) {
    return STATUS.recent;
  }

  return merged ? STATUS.merged : STATUS.pushed;
}

/**
 * Whether a date falls within the days a worktree still counts as active.
 * @param {string} isoDate the date to test, such as `2026-11-05`
 * @param {number} nowMs the time of the audit, in milliseconds
 * @returns {boolean} true when the date is at most `RECENT_DAYS` before now
 */
export function isRecent(isoDate, nowMs) {
  return nowMs - Date.parse(isoDate) <= RECENT_DAYS * DAY_MS;
}

/**
 * Whether `folder` is, or sits inside, one of `workingFolders`' worktree.
 * @param {string} folder the worktree's folder
 * @param {Set<string>} workingFolders the current folder of each running process
 * @returns {boolean} true when a running process works in the worktree
 */
export function isInUse(folder, workingFolders) {
  return [...workingFolders].some((working) => working === folder || working.startsWith(`${folder}/`));
}

/**
 * What a finished command printed, or null when it failed.
 * @param {Promise<import('../shared/index.mjs').CommandResult>} run  the command, started
 * @returns {Promise<string | null>} its standard output, trimmed, or null when it failed
 */
async function printed(run) {
  const result = await run;

  return result.ok ? result.stdout.trim() : null;
}

/**
 * The folders under `root`, at any depth, that hold a `.git` folder or file. The search stops at each one: a
 * repo's own folder holds a `.git` folder, and a worktree, or a repo made with `git init --separate-git-dir`,
 * holds a `.git` file. Dot-folders and node_modules are skipped, and links are never followed.
 * @param {string} root the folder to search
 * @returns {Promise<string[]>} each folder found
 */
async function foldersHoldingGit(root) {
  const entries = await readdir(root, { withFileTypes: true }).catch(() => []);
  const found = await Promise.all(entries
    .filter((entry) => entry.isDirectory() && !entry.name.startsWith(".") && entry.name !== NODE_MODULES)
    .map(async (entry) => {
      const folder = path.join(root, entry.name);

      return (await exists(path.join(folder, GIT_FOLDER))) ? [folder] : foldersHoldingGit(folder);
    }));

  return found.flat();
}

/**
 * One folder of each repo in or under `roots`: the first one found. A root that is a repo's own folder stands for
 * that repo. `git worktree list` run in any folder of a repo prints all its worktrees, so one is enough.
 * @param {string[]} roots the folders to search
 * @returns {Promise<string[]>} one folder per repo, in the order found
 */
async function oneFolderPerRepo(roots) {
  /** @type {Map<string, string>} each repo's shared git folder to the first folder of the repo found */
  const byRepo = new Map();
  const found = await Promise.all(roots.map(async (root) =>
    ((await exists(path.join(root, GIT_FOLDER))) ? [root] : foldersHoldingGit(root))));

  for (const folder of found.flat()) {
    const sharedGitFolder = await printed(
      git(["-C", folder, "rev-parse", "--path-format=absolute", "--git-common-dir"]),
    );

    if (sharedGitFolder !== null && !byRepo.has(sharedGitFolder)) {
      byRepo.set(sharedGitFolder, folder);
    }
  }

  return [...byRepo.values()];
}

/**
 * The current folder of each running process, as `lsof` lists them.
 * @param {string | null} listing  what `lsof -d cwd -Fn` printed, or null when it is missing or failed
 * @returns {string[]} the folders; empty when `lsof` named none
 */
export function foldersFromLsof(listing) {
  return (listing ?? "").split(LINE_BREAK).filter((line) => line.startsWith("n")).map((line) => line.slice(1));
}

/**
 * The current folder of each process `processFolderLinks` lists, from its `<pid>/cwd` link, as the proc_pid_cwd(5)
 * manual page describes. A link this process may not read, such as another user's, is skipped.
 * @param {string} processFolderLinks  where the system keeps its `<pid>/cwd` links, `/proc` on Linux
 * @returns {Promise<string[]>} the folders; empty when the folder can't be read
 */
export async function foldersFromProc(processFolderLinks) {
  const names = await readdir(processFolderLinks).catch(() => []);
  const links = await Promise.all(names.filter((name) => PROCESS_ID.test(name))
    .map((processId) => readlink(path.join(processFolderLinks, processId, "cwd")).catch(() => null)));

  return links.filter((link) => link !== null);
}

/**
 * The current folder of each running process, from `lsof`. When `lsof` names none, it comes from the process links
 * the platform rules name.
 * @param {string | null} processFolderLinks  where the system keeps its `<pid>/cwd` links, or null for none
 * @returns {Promise<Set<string>>} the folders, each once; empty when neither source names one
 */
export async function processFolders(processFolderLinks) {
  const fromLsof = foldersFromLsof(await printed(runProgram("lsof", ["-d", "cwd", "-Fn"])));

  if (fromLsof.length > 0 || processFolderLinks === null) {
    return new Set(fromLsof);
  }

  return new Set(await foldersFromProc(processFolderLinks));
}

/**
 * How much disk the folder takes.
 * @param {string} folder the folder to measure
 * @returns {Promise<string>} the size in gibibytes with one decimal; `0.0` when `du` fails
 */
async function sizeInGibibytes(folder) {
  const listing = await printed(runProgram("du", ["-sk", folder], { timeout: DU_TIMEOUT_MS }));
  const [kibibytes] = (listing ?? "0").split("\t");

  return (Number(kibibytes) / KIBIBYTES_PER_GIBIBYTE).toFixed(1);
}

/**
 * Whether the commit in `folder` reached the default branch.
 * @param {string} folder the worktree's folder
 * @param {string} commit the worktree's commit hash
 * @returns {Promise<boolean>} true when the commit is in the default branch or in a merged pull request
 */
async function isMerged(folder, commit) {
  for (const branch of DEFAULT_BRANCHES) {
    if ((await printed(git(["-C", folder, "merge-base", "--is-ancestor", commit, branch]))) !== null) {
      return true;
    }
  }

  const pullRequests = await printed(runProgram(
    "gh",
    ["pr", "list", "--search", commit, "--state", "merged", "--limit", "1", "--json", "number", "--jq", "length"],
    { cwd: folder },
  ));

  return Number(pullRequests) > 0;
}

/**
 * Every fact the report shows about one worktree.
 * @param {{folder: string, branch: string | null}} worktree the worktree's folder and branch
 * @param {{ tipsOnGitHub: Set<string>, workingFolders: Set<string>, home: string }} known the commit at the tip of
 *   each branch on GitHub, the current folder of each running process, and the home folder
 * @returns {Promise<{status: string, size: string, touched: string, branch: string, folder: string}>} one report
 *   row: the status, size in gibibytes, the date the folder last changed, the branch and the folder with the home
 *   folder as `~`
 */
async function audited({ folder, branch }, { tipsOnGitHub, workingFolders, home }) {
  const commit = await printed(git(["-C", folder, "rev-parse", "HEAD"]));
  const changedFiles = (await printed(git(["-C", folder, "status", "--porcelain"]))) ?? "";
  const touched = (await stat(folder)).mtime.toISOString().slice(0, ISO_DATE_LENGTH);

  return {
    status: statusOf({
      inUse: isInUse(folder, workingFolders),
      changes: changedFiles.split(LINE_BREAK).filter(Boolean).length,
      merged: commit !== null && (await isMerged(folder, commit)),
      onGitHub: commit !== null && tipsOnGitHub.has(commit),
      recent: isRecent(touched, Date.now()),
    }),
    size: await sizeInGibibytes(folder),
    touched,
    branch: branch ?? "detached",
    folder: tildePath(folder, home),
  };
}

/**
 * The folders to search: those named, each resolved from the current folder, or the current folder.
 * @param {string[]} argv  command-line arguments after the command name
 * @param {string} cwd  the current folder
 * @returns {string[]} the folders
 */
function rootsFrom(argv, cwd) {
  const flag = argv.find((arg) => arg.startsWith("-"));

  if (flag !== undefined) {
    throw new SafetyError(`Unknown option "${flag}".\n\n${HELP}`);
  }

  return argv.length > 0 ? argv.map((folder) => path.resolve(cwd, folder)) : [cwd];
}

/**
 * Prints one row per worktree, the strongest reason to keep it first.
 * @param {string[]} argv  the folders to search; the current folder when none
 * @param {import('../shared/index.mjs').RunContext} context  the current folder, the home folder and where output goes
 * @returns {Promise<number>} the exit code
 */
export async function main(argv, context) {
  if (argv.some((arg) => HELP_FLAGS.includes(arg))) {
    context.print(HELP);

    return EXIT_OK;
  }

  const roots = rootsFrom(argv, context.cwd);

  context.progress.start("Finding repos");

  const repoFolders = await oneFolderPerRepo(roots);
  const workingFolders = await processFolders(HOST_RULES.processFolderLinks);
  const rows = [];
  const missing = [];

  context.progress.start("Checking worktrees", repoFolders.length);

  for (const repoFolder of repoFolders) {
    const listing = (await printed(git(["-C", repoFolder, "worktree", "list", "--porcelain"]))) ?? "";
    const worktrees = parseWorktrees(listing).slice(1);

    if (worktrees.length > 0) {
      const remote = (await printed(git(["-C", repoFolder, "ls-remote", "origin"]))) ?? "";
      const tipsOnGitHub = new Set(remote.split(LINE_BREAK).map((line) => {
        const [tipCommit] = line.split("\t");

        return tipCommit;
      }));

      for (const worktree of worktrees) {
        if (worktree.prunable || !(await exists(worktree.folder))) {
          missing.push(worktree.folder);
        } else {
          rows.push(await audited(worktree, { tipsOnGitHub, workingFolders, home: context.home }));
        }
      }
    }

    context.progress.advance();
  }

  context.progress.stop();
  rows.sort((left, right) => STATUS_ORDER.indexOf(left.status) - STATUS_ORDER.indexOf(right.status));
  context.print(["STATUS", "GB", "TOUCHED", "BRANCH", "FOLDER"].join("\t"));

  for (const row of rows) {
    context.print([row.status, row.size, row.touched, row.branch, row.folder].join("\t"));
  }

  for (const folder of missing) {
    context.print(`Stale record, folder is gone: ${folder}. git worktree prune clears it.`);
  }

  if (workingFolders.size === 0) {
    context.print(IN_USE_WARNING);
  }

  return EXIT_OK;
}
