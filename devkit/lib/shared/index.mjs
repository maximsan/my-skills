// @ts-check
// lib/shared/index.mjs - the shared code's interface for the commands in lib/commands/ (all except pull).
// Commands import from here only; the implementation lives in the other files of lib/shared/, one file per area.
// The safety model this code implements is described once, in devkit/docs/safety-model.md.

export {
  DAY_MS,
  DEFAULT_JOBS,
  DU_TIMEOUT_MS,
  EXIT_FAILED,
  EXIT_OK,
  EXIT_REFUSED,
  GIT_FOLDER,
  HELP_FLAGS,
  LINE_BREAK,
  NODE_MODULES,
  NUL,
  PACKAGE_JSON,
  TEXT_ENCODING,
  YARN_BERRY_MAJOR,
} from "./constants.mjs";
export { SafetyError, errorText, isNotFound, isNotPermitted } from "./errors.mjs";
export { exists, isAtOrInside, samePath, toPosix } from "./paths.mjs";
export { HOST_RULES } from "./platform.mjs";
export { assertSafeRoot, resolveTempDir } from "./safe-root.mjs";
export { git, lastLine, runProgram, runShell, yarnMajor } from "./processes.mjs";
export { findPackageFiles, findRepos, findReposHere, measure } from "./discovery.mjs";
export { checkRepoFolder, planFolders, removeRepoFolder } from "./repo-folder.mjs";
export { checkTempEntry, removeTempEntry } from "./temp-entry.mjs";
export { ageInDays, daysAgo, formatBytes, plural, tildePath } from "./format.mjs";
export { mapPool, planAndRun, skippedItem } from "./run.mjs";
export { readState, writeState } from "./state.mjs";
export { PICK_AND_CONFIRM_HELP, parseArgs, runCommand } from "./cli.mjs";

/** @typedef {import('./run.mjs').BaseOptions} BaseOptions */
/** @typedef {import('./processes.mjs').CommandResult} CommandResult */
/** @typedef {import('./repo-folder.mjs').KeepRule} KeepRule */
/** @typedef {import('./run.mjs').PlanItem} PlanItem */
/** @typedef {import('./run.mjs').PlanSection} PlanSection */
/** @typedef {import('./discovery.mjs').Repo} Repo */
/** @typedef {import('./state.mjs').RunContext} RunContext */
/** @typedef {import('./run.mjs').RunResult} RunResult */
