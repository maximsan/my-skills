/**
 * Starts a script's `main` when Node was started with that script, and not
 * when a test imports it. Setup links each skill folder into
 * `~/.agents/skills/` by itself, so one skill's script can't import a file
 * from another skill. Each skill with scripts keeps an identical copy of this
 * file, and a test checks the copies match.
 */
import { realpathSync } from "node:fs";
import { fileURLToPath } from "node:url";

/**
 * Whether the module at `importMetaUrl` is the script Node was started with,
 * rather than an import. Both paths are compared with links followed, so a
 * script started through a symlink counts.
 * @param {string} importMetaUrl the calling module's `import.meta.url`
 * @returns {boolean} true when Node was started with that module
 */
export function runsAsScript(importMetaUrl) {
  const [, started] = process.argv;

  try {
    return started !== undefined && realpathSync(started) === realpathSync(fileURLToPath(importMetaUrl));
  } catch {
    // A start path that isn't a file means this module was imported.
    return false;
  }
}

/**
 * Runs `main` with the command-line arguments when Node was started with the
 * module at `importMetaUrl`. A thrown error prints its message alone and sets
 * exit code 1; otherwise the exit code is what `main` returns, or 0.
 * @param {string} importMetaUrl the calling module's `import.meta.url`
 * @param {(argv: string[]) => number | void} main the script's work, given the arguments after its path
 */
export function runAsScript(importMetaUrl, main) {
  if (!runsAsScript(importMetaUrl)) {
    return;
  }

  const [, , ...args] = process.argv;

  try {
    process.exitCode = main(args) ?? 0;
  } catch (error) {
    console.error(error instanceof Error ? error.message : String(error));
    process.exitCode = 1;
  }
}
