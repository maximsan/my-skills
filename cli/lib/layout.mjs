// @ts-check
// Where this repo's own files live, worked out once from where this repo is, and the helpers that show and compare
// paths.
//
// Only the repo's own paths are here. Each part works out the paths only it uses from these, so the core names none of
// them. The task flow's paths are in task-flow/cli/lib/layout.mjs.

import { basename, isAbsolute, join, relative, sep } from "node:path";

/** Slashes at the end of a path, which would stop it from comparing equal to the same path without them. */
export const TRAILING_SLASHES = /[\\/]+$/;

/** How a shell writes "the home folder" at the start of a path. */
const HOME_PREFIX = "~/";

/**
 * @typedef {object} Layout
 * @property {string} repoRoot this repo, e.g. C:/Users/me/projects/<this repo>
 * @property {string} repoFolderName the name of this repo's folder, e.g. "<this repo>", which the task flow leaves out
 *   of the app list
 * @property {string} rulesDirectory the common rules and the stack rules, side by side, and the workflows and guides
 *   folders
 * @property {string} commonRulesFile the rules for every machine
 * @property {string} githubFlowRulesFile the rules for working through GitHub, used while the task flow is off
 * @property {string} instructionsFile the one instruction file `setup` joins from the rules, which the agents read.
 *   Git ignores it
 * @property {string} skillsSource this repo's skills folder, for the skills every machine can use
 * @property {string} packageFile this repo's package.json, for --version
 */

/**
 * This repo's own paths, worked out from where it is.
 * @param {string} repoRoot this repo's own top folder, e.g. C:/Users/me/projects/<this repo>
 * @returns {Layout} the repo's own paths
 */
export const resolveLayout = (repoRoot) => {
  const rulesDirectory = join(repoRoot, "rules");

  return {
    repoRoot,
    repoFolderName: basename(repoRoot),
    rulesDirectory,
    commonRulesFile: join(rulesDirectory, "common.md"),
    githubFlowRulesFile: join(rulesDirectory, "workflows", "github-flow.md"),
    instructionsFile: join(repoRoot, "generated", "AGENTS.md"),
    skillsSource: join(repoRoot, "skills"),
    packageFile: join(repoRoot, "package.json"),
  };
};

/**
 * A path the way messages show it: always with forward slashes, so one screen never mixes `\` and `/`. Windows
 * accepts forward slashes too, so a shown path can be copied into a command as it is.
 * @param {string} path the path to show
 * @returns {string} the path with forward slashes
 */
export const displayPath = (path) => path.split(sep).join("/");

/**
 * `path` relative to `folder` when it's inside it, or null when it's somewhere else. `folder` itself gives "".
 * @param {string} folder the folder `path` may be inside
 * @param {string} path the path to look up
 * @returns {string | null} `path` relative to `folder`, or null when it's outside
 */
export const relativeInside = (folder, path) => {
  const fromFolder = relative(folder, path);

  return fromFolder.startsWith("..") || isAbsolute(fromFolder) ? null : fromFolder;
};

/**
 * A path the way a person reads a location: from the home folder, so `C:\Users\me\projects\web-shop` reads as
 * `~/projects/web-shop`. Paths outside it stay absolute. Messages only: a command to copy keeps the full path.
 * @param {string} path the path to show
 * @param {string} homeDirectory the user's home folder
 * @returns {string} the path, from `~/` when it's inside the home folder, with forward slashes
 */
export const homePath = (path, homeDirectory) => {
  const fromHome = relativeInside(homeDirectory, path);

  return fromHome === null ? displayPath(path) : displayPath(fromHome ? `${HOME_PREFIX}${fromHome}` : "~");
};

/**
 * How to install the `claude-rules` command: one short line, run in this repo's folder, rather than a full path.
 * @param {Layout} layout where this repo is
 * @param {string} homeDirectory the user's home folder, to show the repo's folder from
 * @returns {string} e.g. "run  npm install -g .  once, in ~/projects/<this repo>"
 */
export const installCommand = (layout, homeDirectory) =>
  `run  npm install -g .  once, in ${homePath(layout.repoRoot, homeDirectory)}`;

/**
 * A path with a leading `~/` turned into the home folder, the way a shell reads it. Other paths come back unchanged.
 * @param {string} path the path as typed, maybe starting with `~/`
 * @param {string} homeDirectory the user's home folder
 * @returns {string} the path with `~/` replaced by the home folder
 */
export const expandHome = (path, homeDirectory) =>
  (path.startsWith(HOME_PREFIX) ? join(homeDirectory, path.slice(HOME_PREFIX.length)) : path);

/**
 * Whether `path` is `folder` or inside it. Case-insensitive on Windows, where paths are.
 * @param {string} folder the folder `path` may be inside
 * @param {string} path the path to check
 * @param {NodeJS.Platform} platform the operating system, which decides whether case matters
 * @returns {boolean} true when `path` is `folder` or below it
 */
export const isInsideFolder = (folder, path, platform) => {
  const normalise = (/** @type {string} */ text) => {
    const withoutSlash = text.replace(TRAILING_SLASHES, "");

    return platform === "win32" ? withoutSlash.toLowerCase() : withoutSlash;
  };

  const [parent, child] = [normalise(folder), normalise(path)];

  return child === parent || child.startsWith(`${parent}/`) || child.startsWith(`${parent}\\`);
};

/**
 * A warning when this repo's path has a space in it. This CLI reads an `@` path to the end of its line. Whether
 * Claude Code does the same hasn't been checked, so we warn rather than guess at an escape.
 * @param {Layout} layout where this repo is
 * @returns {string | null} the warning, or null when the path has no space
 */
export const spaceInPathWarning = (layout) =>
  layout.repoRoot.includes(" ")
    ? `This repo's path has a space in it (${displayPath(layout.repoRoot)}). Claude may not load @ imports from it. `
    + "If the rules don't load, move the projects folder to a path without spaces."
    : null;

/**
 * The `@` line that makes Claude load a file. Always forward slashes, which Claude reads on every platform and
 * which the task flow's setup guide has always used: `@C:/Users/me/projects/<this repo>/rules/react.md`.
 * @param {string} absolutePath the file Claude should load
 * @returns {string} the `@` line, e.g. `@C:/Users/me/projects/<this repo>/rules/react.md`
 */
export const toImportLine = (absolutePath) => `@${displayPath(absolutePath)}`;
