// @ts-check
// Finds the files a shell command sends to gh as an issue or PR body. `prose-gate` and `empty-body-gate` read them.

import { shellCommands } from "./shell-commands.mjs";

const BODY_ACTIONS = new Set(["create", "edit", "comment"]);
const BODY_FILE_OPTIONS = new Set(["--body-file", "-F"]);
const BODY_FILE_EQUALS = "--body-file=";

/** gh reads the body from standard input when the file is `-`. */
const STANDARD_INPUT = "-";

/**
 * The body files of one gh command.
 * @param {string[]} words the command's words
 * @returns {string[]} each body file, as typed
 */
function commandBodyFiles(words) {
  const [program, group, action] = words;
  const isBodyCommand = program === "gh" && (group === "issue" || group === "pr") && BODY_ACTIONS.has(action);

  if (!isBodyCommand) {
    return [];
  }

  return words.flatMap((word, index) => {
    if (BODY_FILE_OPTIONS.has(word) && index + 1 < words.length) {
      return [words[index + 1]];
    }

    return word.startsWith(BODY_FILE_EQUALS) ? [word.slice(BODY_FILE_EQUALS.length)] : [];
  });
}

/**
 * The files a shell command sends as a body to `gh issue|pr create|edit|comment`.
 * @param {string} command the shell command
 * @returns {string[]} each body file, as typed, in the order they appear; standard input is left out
 */
export function bodyFiles(command) {
  return shellCommands(command)
    .flatMap(commandBodyFiles)
    .filter((path) => path !== STANDARD_INPUT);
}
