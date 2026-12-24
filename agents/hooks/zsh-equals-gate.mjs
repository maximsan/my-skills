#!/usr/bin/env node
// @ts-check
// The zsh-equals gate. An agent runs it before each shell command, with the command as JSON on stdin. When the shell
// is zsh, it blocks a command holding a bare word that starts with `=`, such as `echo ===`.
//
// zsh reads `=name` as the path of the program `name`: `=ls` becomes `/bin/ls`, and `===` fails with "== not found".
// A quoted word is safe. This gate keeps its own reader instead of lib/shell-commands.mjs, because it must know
// whether a word was quoted, and zsh expands nothing inside `[[ ]]` and `(( ))`.

import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { answerShellCall } from "./lib/agent-event.mjs";

const WORD_BREAKS = new Set([" ", "\t", "\n", ";", "&", "|", "(", ")", "<", ">", "`"]);
const HEREDOC_START = /^(?<operator><<(?<stripTabs>-?)\s*(?<quote>['"]?)(?<delimiter>[\w.-]+)\k<quote>)/;
const LEADING_TABS = /^\t+/;
const ZSH_PATH_END = "/zsh";

/** A backslash and the character it escapes. */
const ESCAPE_LENGTH = 2;

/** zsh expands nothing inside these, so `[[ a == b ]]` and `$(( a == b ))` are safe. */
const UNEXPANDED_PAIRS = [
  { open: "[[", close: "]]" },
  { open: "((", close: "))" },
];

/**
 * The index of the newline ending the line that holds `from`.
 * @param {string} command the shell command
 * @param {number} from an index in the line
 * @returns {number} the newline's index, or the end of the command
 */
function lineEnd(command, from) {
  const newlineAt = command.indexOf("\n", from);

  return newlineAt === -1 ? command.length : newlineAt;
}

/**
 * The index just past the heredoc bodies that start at `start`.
 * @param {string} command the shell command
 * @param {number} start the index of the first body line
 * @param {{ delimiter: string, stripTabs: boolean }[]} heredocs the heredocs opened on the line before
 * @returns {number} the index just past the last delimiter line
 */
function pastHeredocs(command, start, heredocs) {
  let index = start;

  for (const { delimiter, stripTabs } of heredocs) {
    while (index < command.length) {
      const end = lineEnd(command, index);
      const line = command.slice(index, end);

      index = end + 1;

      if ((stripTabs ? line.replace(LEADING_TABS, "") : line) === delimiter) {
        break;
      }
    }
  }

  return index;
}

/**
 * The index just past `close`, searched from `from`.
 * @param {string} command the shell command
 * @param {string} close the closing characters
 * @param {number} from where the search starts
 * @returns {number} the index just past them, or the end of the command
 */
function pastClose(command, close, from) {
  const closeAt = command.indexOf(close, from);

  return closeAt === -1 ? command.length : closeAt + close.length;
}

/**
 * The index of the quote closing the one at `open`. A backslash inside double quotes escapes the next character.
 * @param {string} command the shell command
 * @param {number} open the index of the opening quote
 * @returns {number} the closing quote's index, or the end of the command
 */
function quoteEnd(command, open) {
  const quote = command[open];
  let index = open + 1;

  while (index < command.length && command[index] !== quote) {
    index += quote === "\"" && command[index] === "\\" ? ESCAPE_LENGTH : 1;
  }

  return Math.min(index, command.length);
}

/**
 * Every bare word in a shell command that starts with `=` and has more after it.
 * @param {string} command the shell command
 * @returns {string[]} the words, as zsh would read them
 */
export function bareEqualsWords(command) {
  /** @type {string[]} */
  const found = [];

  /** @type {string | null} */
  let word = null;
  let startsBareEquals = false;

  /** @type {{ delimiter: string, stripTabs: boolean }[]} */
  let heredocs = [];

  const endWord = () => {
    if (word !== null && startsBareEquals && word.length > 1) {
      found.push(word);
    }

    word = null;
  };

  let index = 0;

  while (index < command.length) {
    const char = command[index];
    const pair = UNEXPANDED_PAIRS.find(({ open }) => command.startsWith(open, index));
    const heredoc = command.slice(index).match(HEREDOC_START);

    if (word === null && char === "#") {
      index = lineEnd(command, index);
    } else if (pair && (word === null || word === "$")) {
      endWord();
      index = pastClose(command, pair.close, index + pair.open.length);
    } else if (heredoc?.groups) {
      endWord();
      heredocs.push({ delimiter: heredoc.groups.delimiter, stripTabs: heredoc.groups.stripTabs === "-" });
      index += heredoc.groups.operator.length;
    } else if (char === "\n" && heredocs.length > 0) {
      endWord();
      index = pastHeredocs(command, index + 1, heredocs);
      heredocs = [];
    } else if (WORD_BREAKS.has(char)) {
      endWord();
      index += 1;
    } else {
      if (word === null) {
        word = "";
        startsBareEquals = char === "=";
      }

      if (char === "'" || char === "\"") {
        const end = quoteEnd(command, index);

        word += command.slice(index + 1, end);
        index = end + 1;
      } else if (char === "\\") {
        word += command.slice(index + 1, index + ESCAPE_LENGTH);
        index += ESCAPE_LENGTH;
      } else {
        word += char;
        index += 1;
      }
    }
  }

  endWord();

  return found;
}

/**
 * Why a shell command is blocked.
 * @param {{ command: string }} shell the command
 * @param {string} userShell the path of the shell the agent runs commands in
 * @returns {string | null} the reason, or null to let the command run
 */
export function blockReason({ command }, userShell) {
  const words = userShell.endsWith(ZSH_PATH_END) ? bareEqualsWords(command) : [];

  if (words.length === 0) {
    return null;
  }

  const quoted = words.map((equalsWord) => `'${equalsWord}'`).join(", ");

  return (
    `zsh reads a bare word starting with = as a program's path, so ${words.join(", ")} `
    + `would fail with "not found" or become a path. Quote it: ${quoted}.`
  );
}

const [, scriptPath] = process.argv;

if (scriptPath === fileURLToPath(import.meta.url)) {
  answerShellCall((shell) => blockReason(shell, process.env.SHELL ?? ""), readFileSync(0, "utf8"));
}
