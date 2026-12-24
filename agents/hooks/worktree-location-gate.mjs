#!/usr/bin/env node
// @ts-check
// The worktree location gate. An agent runs it before each shell command, as `node <this file> <agent>`, with the
// command as JSON on stdin. It blocks a `git worktree add` that puts the worktree anywhere but directly in the agent's
// own folder in the main checkout: `.claude/worktrees/`, `.codex/worktrees/`, `.cursor/worktrees/` or
// `.opencode/worktrees/`.
//
// Claude Code, Codex and OpenCode send the same event, so the agent's name comes as the one argument. The apps' own
// worktrees, such as Codex's in ~/.codex/worktrees/, are made without a shell command, so this gate never sees them.

import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, isAbsolute, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { answerShellCall } from "./lib/agent-event.mjs";
import { shellCommands } from "./lib/shell-commands.mjs";

/** Each agent's own folder in a project. */
export const AGENT_FOLDERS = new Map([
  ["claude", ".claude"],
  ["codex", ".codex"],
  ["cursor", ".cursor"],
  ["opencode", ".opencode"],
]);

/** The commands that move the shell to another folder for what follows. */
const FOLDER_CHANGES = new Set(["cd", "pushd"]);

/** The `git` options before the subcommand that take the next word as their value. */
const GIT_OPTIONS_WITH_VALUE = new Set(["-C", "-c"]);

/** The `git worktree add` options that take the next word as their value. */
const ADD_OPTIONS_WITH_VALUE = new Set(["-b", "-B", "--reason"]);

/** Such an option and its value. */
const OPTION_AND_VALUE = 2;

const HOME_PREFIX = /^(?:~|\$HOME|\$\{HOME\})(?=\/)/;

/** An exit code that reports a broken hook setup without blocking the command. */
const SETUP_ERROR_EXIT_CODE = 1;

/**
 * The path a `git worktree add` command names, and whether its `git -C` option moves git to another folder first.
 * @param {string[]} words one command's words
 * @returns {{ path: string, changesFolder: boolean } | null} the path, or null for any other command
 */
function worktreeAdd(words) {
  const [program] = words;
  let changesFolder = false;
  let index = 1;

  if (program !== "git") {
    return null;
  }

  while (index < words.length && words[index].startsWith("-")) {
    changesFolder = changesFolder || words[index] === "-C";
    index += GIT_OPTIONS_WITH_VALUE.has(words[index]) ? OPTION_AND_VALUE : 1;
  }

  const [subcommand, action, ...afterAdd] = words.slice(index);

  if (subcommand !== "worktree" || action !== "add") {
    return null;
  }

  let skipNext = false;

  for (const word of afterAdd) {
    if (skipNext) {
      skipNext = false;
    } else if (ADD_OPTIONS_WITH_VALUE.has(word)) {
      skipNext = true;
    } else if (!word.startsWith("-")) {
      return { path: word, changesFolder };
    }
  }

  return null;
}

/**
 * Why one worktree's path is blocked.
 * @param {{ path: string, folderChanged: boolean, workingDirectory: string, home: string, worktreesFolder: string }}
 *   placement the path as written, whether the folder changed before it, and the folders it is checked against
 * @returns {string | null} the reason, or null when the worktree lands directly in the worktrees folder
 */
function placementBlockReason({ path, folderChanged, workingDirectory, home, worktreesFolder }) {
  const usePath = `Use the full path ${join(worktreesFolder, "<name>")}.`;
  const expanded = path.replace(HOME_PREFIX, home);

  if (expanded.includes("$")) {
    return `The worktree path "${path}" uses a variable, so it cannot be checked. ${usePath}`;
  }

  if (!isAbsolute(expanded) && folderChanged) {
    return (
      `The command changes folder before \`git worktree add\`, so the relative path "${path}" cannot be checked. `
      + usePath
    );
  }

  const landing = resolve(workingDirectory, expanded);

  if (dirname(landing) === resolve(worktreesFolder)) {
    return null;
  }

  return `The worktree would land at ${landing}, not directly in ${worktreesFolder}. ${usePath}`;
}

/**
 * Why a shell command is blocked.
 * @param {{ command: string, workingDirectory: string, home: string, worktreesFolder: string }} check the command,
 *   the folder it starts in, the home folder, and the one folder worktrees may go in
 * @returns {string | null} the reason, or null when every worktree it adds lands directly in the worktrees folder
 */
export function worktreeBlockReason({ command, workingDirectory, home, worktreesFolder }) {
  let folderChanged = false;

  for (const words of shellCommands(command)) {
    const [program] = words;
    const add = worktreeAdd(words);

    if (FOLDER_CHANGES.has(program)) {
      folderChanged = true;
    } else if (add) {
      const reason = placementBlockReason({
        path: add.path,
        folderChanged: folderChanged || add.changesFolder,
        workingDirectory,
        home,
        worktreesFolder,
      });

      if (reason) {
        return reason;
      }
    }
  }

  return null;
}

/**
 * The main checkout of the repo a folder belongs to.
 * @param {string} folder a folder in the repo
 * @returns {string | null} the main checkout's folder, or null outside a git checkout
 */
export function mainCheckout(folder) {
  try {
    const commonDir = execFileSync("git", ["-C", folder, "rev-parse", "--path-format=absolute", "--git-common-dir"], {
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
    }).trim();

    return dirname(resolve(commonDir));
  } catch {
    return null;
  }
}

const [, scriptPath, agent = ""] = process.argv;

if (scriptPath === fileURLToPath(import.meta.url)) {
  const agentFolder = AGENT_FOLDERS.get(agent);

  if (agentFolder) {
    answerShellCall(({ command, folder }) => {
      // Outside a git checkout there is no worktree to place, so the command may run.
      const checkout = command.includes("worktree") ? mainCheckout(folder) : null;

      return checkout
        ? worktreeBlockReason({
            command,
            workingDirectory: folder,
            home: homedir(),
            worktreesFolder: join(checkout, agentFolder, "worktrees"),
          })
        : null;
    }, readFileSync(0, "utf8"));
  } else {
    process.stderr.write(`Name the agent as the one argument: ${[...AGENT_FOLDERS.keys()].join(", ")}.\n`);
    process.exitCode = SETUP_ERROR_EXIT_CODE;
  }
}
