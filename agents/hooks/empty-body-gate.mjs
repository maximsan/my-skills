#!/usr/bin/env node
// @ts-check
// The empty-body gate. An agent runs it before each shell command, with the command as JSON on stdin. A body file is
// the file a `gh issue` or `gh pr` command reads its description from, given with `--body-file` or `-F`. The gate
// blocks a `create`, `edit` or `comment` whose body file is empty, because gh then replaces the description with
// nothing.
//
// A body file that the same command writes first, as in `gh issue view 12 > f.md && …`, doesn't exist yet when the
// hook runs. So the command must check the file with `test -s f.md` before sending it.

import { existsSync, readFileSync, statSync } from "node:fs";
import { resolve } from "node:path";
import { answerShellCall, isRunDirectly } from "./lib/agent-event.mjs";
import { bodyFiles } from "./lib/gh-body-files.mjs";
import { readCommandLine } from "./lib/shell-commands.mjs";

/** The commands that check a file is not empty, each with the word that closes it: none, `]` or `]]`. */
const NOT_EMPTY_CHECKS = new Map([
  ["test", ""],
  ["[", "]"],
  ["[[", "]]"],
]);

/**
 * Whether one command checks that a file is not empty.
 * @param {string[]} words the command's words
 * @param {string} fullPath the file's absolute path
 * @param {string} folder the folder the command runs in
 * @returns {boolean} true for `test -s`, `[ -s … ]` or `[[ -s … ]]` on the file, with nothing else in the command
 */
function checksNotEmpty([program, option, path, ...closing], fullPath, folder) {
  const expectedClosing = NOT_EMPTY_CHECKS.get(program);

  return (
    expectedClosing !== undefined
    && option === "-s"
    && path !== undefined
    && resolve(folder, path) === fullPath
    && closing.join(" ") === expectedClosing
  );
}

/**
 * Why a shell command is blocked.
 * @param {{ command: string, folder: string }} shell the command and the folder it starts in
 * @returns {string | null} the reason, or null when its body files are safe to send
 */
export function blockReason({ command, folder }) {
  const { commands, writtenFiles } = readCommandLine(command);
  const written = new Set(writtenFiles.map((path) => resolve(folder, path)));

  for (const path of bodyFiles(commands)) {
    const fullPath = resolve(folder, path);

    if (written.has(fullPath)) {
      if (!commands.some((words) => checksNotEmpty(words, fullPath, folder))) {
        return (
          `This command writes ${path} and then sends it as a body. If the write fails, ${path} is empty and the `
          + `description is deleted. Check it first: test -s ${path} && gh …`
        );
      }
    } else if (existsSync(fullPath) && statSync(fullPath).isFile() && readFileSync(fullPath, "utf8").trim() === "") {
      return `${path} is empty. Sending it as a body would delete the description.`;
    }
  }

  return null;
}

if (isRunDirectly(import.meta.url)) {
  answerShellCall(blockReason, readFileSync(0, "utf8"));
}
