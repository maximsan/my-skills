// @ts-check
// The only module that starts other programs.
//
// Every child process gets the same three protections, because a CLI that hangs "for no reason" is almost always
// waiting on a child: no keyboard input (so it can't sit on a password prompt), a timeout (so it can't run forever),
// and the run's abort signal (so Ctrl+C reaches it). Output is capped, so a runaway child can't fill memory.

import { spawn } from "node:child_process";
import { existsSync, statSync } from "node:fs";
import { delimiter, join } from "node:path";
import { isWindows } from "./platform.mjs";

/** More output than any git command here produces. Past this, output is dropped. */
const MAX_OUTPUT_CHARACTERS = 1_000_000;

/**
 * @typedef {object} ProcessResult
 * @property {number | null} code exit code, or null if the program never ran or was killed
 * @property {string} stdout what the program printed as normal output
 * @property {string} stderr what the program printed as errors; when it couldn't start, Node's error message
 * @property {boolean} timedOut the timeout fired and the program was killed
 * @property {boolean} aborted the run's signal fired (Ctrl+C) and the program was killed
 * @property {boolean} failedToStart the program couldn't be started, usually because it isn't installed
 * @property {number} durationMs how long the program ran, in milliseconds
 */

/**
 * Adds a chunk of a program's output to what was collected so far, keeping the total under the cap.
 * @param {string} text the output collected so far
 * @param {Buffer} chunk the next piece of output
 * @returns {string} the combined output, cut at the cap
 */
const appendCapped = (text, chunk) =>
  (text.length >= MAX_OUTPUT_CHARACTERS ? text : (text + chunk.toString("utf8")).slice(0, MAX_OUTPUT_CHARACTERS));

/**
 * How to stop a program: the options it has to start with, and what to do to the running program.
 * @typedef {object} StopMethod
 * @property {{ detached?: boolean }} spawnOptions options for `spawn`
 * @property {(child: import("node:child_process").ChildProcess, pid: number) => void} stop stops the program and
 *   returns at once
 */

/** @type {StopMethod} */
const STOP_PROGRAM_ONLY = {
  spawnOptions: {},
  stop: (child) => {
    child.kill();
  },
};

/** @type {StopMethod} */
const STOP_WINDOWS_TREE = {
  spawnOptions: {},
  stop: (child, pid) => {
    spawn("taskkill", ["/pid", String(pid), "/T", "/F"], { stdio: "ignore", windowsHide: true })
      .on("error", () => child.kill());
  },
};

const NO_SUCH_PROCESS = "ESRCH";
const NOT_PERMITTED = "EPERM";

/**
 * Whether stopping a process group may have failed only because its programs have ended. macOS answers "not permitted"
 * for a program that has just ended, so a group we really may not stop looks the same.
 * @param {unknown} error what process.kill threw
 * @returns {boolean} false when the error has another cause
 */
const mayHaveEnded = (error) =>
  error instanceof Error && "code" in error && (error.code === NO_SUCH_PROCESS || error.code === NOT_PERMITTED);

/** @type {StopMethod} */
const STOP_PROCESS_GROUP = {
  // Node's `detached` makes the program the leader of a new process group. What it starts joins that group.
  spawnOptions: { detached: true },
  stop: (_child, pid) => {
    const processGroup = -pid;

    try {
      process.kill(processGroup, "SIGTERM");
    } catch (error) {
      if (!mayHaveEnded(error)) {
        throw error;
      }
    }
  },
};

/**
 * Stops a program together with every program it started, such as the installer that npx starts. Otherwise they keep
 * running, and writing, after the run has moved on.
 * @param {NodeJS.Platform} platform Node's name for the operating system
 * @returns {StopMethod} what to pass runProcess as `stopMethod`
 */
export const stopWithStartedPrograms = (platform) => (isWindows(platform) ? STOP_WINDOWS_TREE : STOP_PROCESS_GROUP);

/**
 * Runs a program and resolves with what happened. A missing program, a timeout and Ctrl+C are all reported in the
 * result, so callers decide what each one means for their step. It rejects only when stopping the program fails.
 * @param {string} command the program to run, e.g. "git"
 * @param {string[]} args the arguments to pass it
 * @param {{ cwd: string, timeoutMs: number, signal?: AbortSignal, env?: NodeJS.ProcessEnv, input?: string,
 *   shell?: boolean, stopMethod?: StopMethod }} options the folder to run it in, how long it may take, the run's abort
 *   signal, its environment variables, text for its standard input (empty by default), whether to run `command` as one
 *   line for the system's shell, as Claude Code runs a hook, and how to stop it (only the program itself by default)
 * @returns {Promise<ProcessResult>} what happened, once the program has ended
 */
export const runProcess = (
  command,
  args,
  { cwd, timeoutMs, signal, env = process.env, input, shell = false, stopMethod = STOP_PROGRAM_ONLY },
) =>
  new Promise((resolvePromise, rejectPromise) => {
    const startedAt = Date.now();
    let stdout = "";
    let stderr = "";
    let timedOut = false;
    let settled = false;

    const child = spawn(command, args, {
      cwd,
      env,
      shell,
      stdio: ["pipe", "pipe", "pipe"],
      windowsHide: true,
      ...stopMethod.spawnOptions,
    });

    // Input is closed straight after `input`, so a program that asks for more, such as a password, reads the end and
    // gives up instead of waiting. A program that exits before reading it all makes the write fail; its exit code
    // still says what happened.
    child.stdin.on("error", () => {});
    child.stdin.end(input ?? "");

    const stop = () => {
      const hasStarted = child.pid !== undefined;

      try {
        if (hasStarted) {
          stopMethod.stop(child, child.pid);
        }
      } catch (error) {
        rejectPromise(error);
      }

      // A program that ignores the signal keeps its output open, so 'close' may come much later.
      child.stdout.destroy();
      child.stderr.destroy();
      finish({ code: null });
    };

    const timer = setTimeout(() => {
      timedOut = true;
      stop();
    }, timeoutMs);

    /**
     * Resolves the promise with the result, once.
     * @param {{ code: number | null, failedToStart?: boolean }} outcome the exit code, and whether the program never
     *   started
     */
    const finish = ({ code, failedToStart = false }) => {
      // 'error' and 'close' can both fire for one child; only the first one counts.
      if (settled) {
        return;
      }

      settled = true;
      clearTimeout(timer);
      signal?.removeEventListener("abort", stop);
      resolvePromise({
        code,
        stdout,
        stderr,
        timedOut,
        aborted: Boolean(signal?.aborted),
        failedToStart,
        durationMs: Date.now() - startedAt,
      });
    };

    child.stdout.on("data", (chunk) => {
      stdout = appendCapped(stdout, chunk);
    });
    child.stderr.on("data", (chunk) => {
      stderr = appendCapped(stderr, chunk);
    });
    child.on("error", (error) => {
      stderr ||= error.message;
      finish({ code: null, failedToStart: true });
    });
    child.on("close", (code) => finish({ code }));

    if (signal?.aborted) {
      stop();
    } else {
      signal?.addEventListener("abort", stop, { once: true });
    }
  });

/**
 * Finds a program on PATH the way the shell would, including Windows' `.cmd`/`.exe` variants.
 * @param {string} name the program's name, e.g. "git"
 * @param {{ env: NodeJS.ProcessEnv, platform: NodeJS.Platform }} options  the environment, which holds PATH, and
 *   the operating system, which decides the file extensions tried
 * @returns {string | null} the full path, or null if it isn't on PATH
 */
export const findExecutable = (name, { env, platform }) => {
  const directories = (env.PATH ?? env.Path ?? "").split(delimiter).filter(Boolean);
  const extensions = isWindows(platform) ? ["", ...(env.PATHEXT ?? ".COM;.EXE;.BAT;.CMD").split(";")] : [""];

  for (const directory of directories) {
    for (const extension of extensions) {
      const candidate = join(directory, `${name}${extension.toLowerCase()}`);

      if (existsSync(candidate) && statSync(candidate).isFile()) {
        return candidate;
      }
    }
  }

  return null;
};
