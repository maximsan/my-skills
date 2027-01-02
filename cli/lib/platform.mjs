// @ts-check
// Questions about the operating system. ESLint refuses comparisons with Node's own names for the systems elsewhere.

/** Node's name for every Windows, 64-bit included. */
const WINDOWS = "win32";

/** Node's name for macOS. */
const MACOS = "darwin";

/**
 * Whether the operating system is Windows.
 * @param {NodeJS.Platform} platform Node's name for the operating system
 * @returns {boolean} true on Windows
 */
export const isWindows = (platform) => platform === WINDOWS;

/**
 * Whether the operating system is macOS.
 * @param {NodeJS.Platform} platform Node's name for the operating system
 * @returns {boolean} true on a Mac
 */
export const isMac = (platform) => platform === MACOS;

/**
 * A path in the form two paths are compared in. Windows ignores the case of letters in a path.
 * @param {string} path the path, or a line that holds one
 * @param {NodeJS.Platform} platform Node's name for the operating system
 * @returns {string} the path in lower case on Windows, unchanged elsewhere
 */
export const toComparablePath = (path, platform) => (isWindows(platform) ? path.toLowerCase() : path);
