#!/usr/bin/env node
// @ts-check
// The empty-body gate. An agent runs it before each shell command, with the command as JSON on stdin. It blocks a
// `gh issue|pr create|edit|comment` command whose body file is empty, because gh then replaces the description with
// nothing.
//
// A body file that the same command writes first, as in `gh issue view 12 > f.md && …`, doesn't exist yet when the
// hook runs. So the command must check the file with `test -s f.md` before sending it.

import { existsSync, readFileSync } from "node:fs";
import { isAbsolute, join } from "node:path";
import { answerShellCall, isRunDirectly } from "./lib/agent-event.mjs";
import { bodyFiles } from "./lib/gh-body-files.mjs";
import { shellCommands, writtenFiles } from "./lib/shell-commands.mjs";

const TEST_PROGRAMS = new Set(["test", "["]);

/**
 * Whether a shell command checks that a file is not empty, with `test -s` or `[ -s … ]`.
 * @param {string} command the shell command
 * @param {string} path the file, as typed
 * @returns {boolean} true when one of its commands checks the file
 */
function checksNotEmpty(command, path) {
  return shellCommands(command).some(([program, ...args]) => {
    const optionAt = args.indexOf("-s");

    return TEST_PROGRAMS.has(program) && optionAt !== -1 && args[optionAt + 1] === path;
  });
}

/**
 * Why a shell command is blocked.
 * @param {{ command: string, folder: string }} shell the command and the folder it starts in
 * @returns {string | null} the reason, or null when its body files are safe to send
 */
export function blockReason({ command, folder }) {
  const written = writtenFiles(command);

  for (const path of bodyFiles(command)) {
    const fullPath = isAbsolute(path) ? path : join(folder, path);

    if (written.includes(path)) {
      if (!checksNotEmpty(command, path)) {
        return (
          `This command writes ${path} and then sends it as a body. If the write fails, ${path} is empty and the `
          + `description is deleted. Check it first: test -s ${path} && gh …`
        );
      }
    } else if (existsSync(fullPath) && readFileSync(fullPath, "utf8").trim() === "") {
      return `${path} is empty. Sending it as a body would delete the description.`;
    }
  }

  return null;
}

if (isRunDirectly(import.meta.url)) {
  answerShellCall(blockReason, readFileSync(0, "utf8"));
}
