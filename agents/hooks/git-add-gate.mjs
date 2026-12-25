#!/usr/bin/env node
// @ts-check
// The git-add gate. An agent runs it before each shell command, with the command as JSON on stdin. It blocks a
// `git add` that stages everything, such as `git add -A`, `git add --all` or `git add .`.
//
// Other sessions leave work in a shared tree, so a sweep stages files that are not this session's. The rule: stage
// each file by its path.

import { readFileSync } from "node:fs";
import { answerShellCall, isRunDirectly } from "./lib/agent-event.mjs";
import { gitSubcommand, shellCommands } from "./lib/shell-commands.mjs";

const SHORT_OPTIONS = /^-[a-zA-Z]+$/;

/**
 * Whether one argument of `git add` asks it to stage everything.
 * @param {string} arg the argument
 * @returns {boolean} true for `--all`, `.`, `./`, or short options that hold `A`
 */
function stagesEverything(arg) {
  if (arg === "--all" || arg === "." || arg === "./") {
    return true;
  }

  return SHORT_OPTIONS.test(arg) && arg.includes("A");
}

/**
 * Every `git add` in a shell command that stages everything.
 * @param {string} command the shell command
 * @returns {string[]} each such `git add`, its words joined by spaces
 */
export function sweepingAdds(command) {
  return shellCommands(command)
    .filter((words) => {
      const git = gitSubcommand(words);

      return git?.subcommand === "add" && git.args.some(stagesEverything);
    })
    .map((words) => words.join(" "));
}

/**
 * Why a shell command is blocked.
 * @param {{ command: string }} shell the command
 * @returns {string | null} the reason, or null to let the command run
 */
export function blockReason({ command }) {
  const adds = sweepingAdds(command);

  if (adds.length === 0) {
    return null;
  }

  return (
    `${adds.join(", ")} stages every change in the tree, including other sessions' work. `
    + "Run `git status --short`, then stage each file that is yours by its path."
  );
}

if (isRunDirectly(import.meta.url)) {
  answerShellCall(blockReason, readFileSync(0, "utf8"));
}
