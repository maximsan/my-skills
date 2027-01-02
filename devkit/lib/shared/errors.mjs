// @ts-check
// lib/shared/errors.mjs - the refusal error and short text for caught errors.

/** A refusal: the run stops before changing anything, exit code 2. */
export class SafetyError extends Error {}

/**
 * Error code of a caught error, if any.
 * @param {unknown} err  anything a `catch` received
 * @returns {string | undefined} the code, e.g. "ENOENT"
 */
export const errorCode = (err) => /** @type {NodeJS.ErrnoException} */ (err)?.code;

/**
 * Whether a caught error has one of these codes.
 * @param {unknown} err  anything a `catch` received
 * @param {readonly string[]} codes  the codes to look for
 * @returns {boolean} true when it has one of them
 */
export const hasErrorCode = (err, codes) => codes.includes(errorCode(err) ?? "");

/**
 * Whether the file or folder isn't there.
 * @param {unknown} err  anything a `catch` received
 * @returns {boolean} true when nothing is at the path
 */
export const isNotFound = (err) => hasErrorCode(err, ["ENOENT"]);

/**
 * Whether something is already at the path of a file that had to be new.
 * @param {unknown} err  anything a `catch` received
 * @returns {boolean} true when the path is taken
 */
export const isAlreadyThere = (err) => hasErrorCode(err, ["EEXIST"]);

/**
 * Whether the operating system refused the action.
 * @param {unknown} err  anything a `catch` received
 * @returns {boolean} true when it isn't permitted
 */
export const isNotPermitted = (err) => hasErrorCode(err, ["EPERM"]);

/**
 * Short text for a caught error: its code when it has one, else its message.
 * @param {unknown} err  anything a `catch` received
 * @returns {string} text for the output and the log
 */
export const errorText = (err) => errorCode(err) ?? (err instanceof Error ? err.message : String(err));
