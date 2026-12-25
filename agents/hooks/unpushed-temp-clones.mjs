#!/usr/bin/env node
// @ts-check
// Warns about clones in the temp folder holding commits on no remote, because macOS may clear that folder on restart.
// - At session start, the warning goes to the agent.
// - At session end, it goes to the person, because their terminal may close before the agent could pass it on.
// - Claude Code runs it at both. Codex, Cursor and OpenCode's plugin run it only at session start.
//
// A clone with no remote is a test fixture with nowhere to push, so it is skipped. A clone whose origin is another
// temp clone counts only the commits past that origin; the origin's own commits are reported on its own line.

import { execFileSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { isRunDirectly } from "./lib/agent-event.mjs";

const TEMP_FOLDER = "/private/tmp";

/** Clones sit at `<temp>/<name>` or `<temp>/<name>/repo`. */
const DEEPEST_CLONE = 2;

/** Session scratchpads, such as `claude-501`, hold only throwaway copies. */
const SKIPPED_PREFIX = "claude-";

/** Cursor's session-start event; Claude Code and Codex name theirs `SessionStart`. */
const CURSOR_SESSION_START = "sessionStart";

/**
 * Every folder under a root holding a `.git` entry.
 * @param {string} root the folder to search
 * @param {number} [depth] how many levels down to look
 * @returns {string[]} the clone folders
 */
export function cloneFolders(root, depth = DEEPEST_CLONE) {
  if (depth === 0) {
    return [];
  }

  /** @type {import("node:fs").Dirent[]} */
  let entries;

  try {
    entries = readdirSync(root, { withFileTypes: true });
  } catch {
    return [];
  }

  return entries
    .filter((entry) => entry.isDirectory() && !entry.name.startsWith(SKIPPED_PREFIX))
    .flatMap((entry) => {
      const folder = join(root, entry.name);

      return existsSync(join(folder, ".git")) ? [folder] : cloneFolders(folder, depth - 1);
    });
}

/**
 * How many commits in a clone are on no remote.
 * @param {string} folder the clone
 * @returns {number} the count, or 0 when it has no remote or git fails
 */
export function unpushedCommits(folder) {
  /**
   * Runs git in the clone.
   * @param {...string} words git's arguments
   * @returns {string} git's trimmed output
   */
  const run = (...words) =>
    execFileSync("git", ["-C", folder, ...words], {
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
    }).trim();

  try {
    return run("remote") === "" ? 0 : Number(run("rev-list", "--count", "HEAD", "--not", "--remotes"));
  } catch {
    return 0;
  }
}

/**
 * The warning for some clones, one line per clone.
 * @param {{ folder: string, commits: number }[]} clones each clone and its unpushed commits
 * @returns {string} the warning
 */
export function warningText(clones) {
  const lines = clones.map(({ folder, commits }) => `  ${folder}: ${commits} unpushed`);

  return [
    "Temp-folder clones with commits on no remote. macOS may clear this folder on restart.",
    ...lines,
    "Push these commits to GitHub before restarting.",
  ].join("\n");
}

/**
 * Where a warning goes, and in what form, for the agent that sent the event. Cursor reads session context from JSON;
 * Claude Code and Codex from plain text.
 * @param {{ hook_event_name?: string }} event what the agent sent
 * @param {string} warning the warning
 * @returns {{ stream: "stdout" | "stderr", text: string }} the stream and the text
 */
export function delivery(event, warning) {
  if (event.hook_event_name === CURSOR_SESSION_START) {
    return { stream: "stdout", text: JSON.stringify({ additional_context: warning }) };
  }

  return { stream: event.hook_event_name === "SessionStart" ? "stdout" : "stderr", text: warning };
}

if (isRunDirectly(import.meta.url)) {
  const event = JSON.parse(readFileSync(0, "utf8"));
  const clones = cloneFolders(TEMP_FOLDER)
    .map((folder) => ({ folder, commits: unpushedCommits(folder) }))
    .filter(({ commits }) => commits > 0);

  if (clones.length > 0) {
    const { stream, text } = delivery(event, warningText(clones));

    process[stream].write(`${text}\n`);
  }
}
