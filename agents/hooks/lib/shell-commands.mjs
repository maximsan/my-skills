// @ts-check
// Reads a shell command line the way bash and zsh split it: into simple commands, each a list of words. A gate then
// asks "is one of these commands `gh pr create`?" instead of searching the raw text, so a `|` or a `;` inside quotes,
// a heredoc's body and a comment never start a command.
//
// It reads what agents type, not every shell feature:
// - Quotes are removed from each word: '…', "…" and $'…'.
// - A heredoc's body, a comment, and a redirection with its target are dropped from the words. `writtenFiles` lists
//   the files that `>` and `>>` write.
// - A command substitution, `$(…)` or backticks, stays in its word as written, and its commands are read as commands
//   of their own, also inside double quotes, because the shell runs them.
// - Variable assignments and wrappers such as `sudo -E` or `timeout 5` are dropped from the start of a command, with
//   the wrapper's own options, so each command starts with the program it runs. A wrapper option that makes the
//   wrapper run no program, such as `command -v`, drops the command.

import { isAbsolute, join, posix } from "node:path";

/** The characters that end a simple command. */
const COMMAND_BREAKS = new Set([";", "&", "|", "(", ")", "\n"]);

/** The characters that end a word without ending the command. */
const WORD_BREAKS = new Set([" ", "\t", "<", ">"]);

/** The words that can come before the program a command runs, such as the `do` of a `for` loop. */
const LEADING_KEYWORDS = new Set(["do", "then", "else", "elif", "if", "while", "until", "!", "{"]);

/**
 * @typedef {object} Wrapper a program, such as `sudo`, that runs the program named after its own options
 * @property {Set<string>} valueOptions its options that need a value: the rest of the word, or else the next word
 * @property {Set<string>} [noProgramOptions] its options that make it run no program, such as `command -v`, which
 *   prints where the program is
 * @property {Set<string>} [commandOptions] its options whose value is the program and its arguments, such as
 *   `env -S`
 * @property {number} [operands] how many words after its options come before the program, such as `timeout`'s
 *   time limit
 */

/**
 * The wrappers, with their options as their man pages list them: macOS's, GNU's for `env`, `nice`, `timeout` and
 * `xargs`, OpenBSD's for `doas`, and zsh's `zshmisc` for `builtin`, `noglob` and `nocorrect`.
 */
const WRAPPERS = new Map(Object.entries({
  env: {
    valueOptions: new Set(["-a", "--argv0", "-u", "--unset", "-C", "--chdir", "-P", "--env0-from"]),
    commandOptions: new Set(["-S", "--split-string"]),
  },
  sudo: {
    valueOptions: new Set([
      "-C",
      "--close-from",
      "-D",
      "--chdir",
      "-g",
      "--group",
      "-h",
      "--host",
      "-p",
      "--prompt",
      "-R",
      "--chroot",
      "-T",
      "--command-timeout",
      "-U",
      "--other-user",
      "-u",
      "--user",
      "-r",
      "-t",
    ]),
    noProgramOptions: new Set([
      "-e",
      "--edit",
      "--help",
      "-l",
      "--list",
      "-K",
      "--remove-timestamp",
      "-V",
      "--version",
      "-v",
      "--validate",
    ]),
  },
  doas: { valueOptions: new Set(["-a", "-u"]), noProgramOptions: new Set(["-C", "-L"]) },
  command: { valueOptions: new Set(), noProgramOptions: new Set(["-v", "-V"]) },
  builtin: { valueOptions: new Set() },
  exec: { valueOptions: new Set(["-a"]) },
  nohup: { valueOptions: new Set() },
  time: { valueOptions: new Set() },
  nice: { valueOptions: new Set(["-n", "--adjustment"]) },
  timeout: { valueOptions: new Set(["-k", "--kill-after", "-s", "--signal"]), operands: 1 },
  caffeinate: { valueOptions: new Set(["-t", "-w"]) },
  xargs: {
    valueOptions: new Set([
      "-a",
      "--arg-file",
      "-d",
      "--delimiter",
      "-E",
      "-I",
      "-J",
      "-L",
      "-n",
      "--max-args",
      "-P",
      "--max-procs",
      "--process-slot-var",
      "-R",
      "-S",
      "-s",
      "--max-chars",
    ]),
  },
  noglob: { valueOptions: new Set() },
  nocorrect: { valueOptions: new Set() },
}));

const ASSIGNMENT = /^[A-Za-z_]\w*=/;
const HEREDOC_START = /^(?<operator><<(?<stripTabs>-?)[ \t]*\\?(?<quote>['"]?)(?<delimiter>[\w.-]+)\k<quote>)/;
const HERESTRING = "<<<";
const REDIRECTION = /^(?<operator>&>>?|[<>]+[&|]?)/;
const FILE_DESCRIPTOR = /^\d+$/;
const LEADING_TABS = /^\t+/;

/** git's own options that take the next word as their value, before the subcommand. */
const GIT_OPTIONS_WITH_VALUE = new Set([
  "-C",
  "-c",
  "--git-dir",
  "--work-tree",
  "--namespace",
  "--config-env",
  "--attr-source",
]);

/** A path that starts at the home folder: `~`, `$HOME` or `${HOME}`. */
export const HOME_START = /^(?:~|\$HOME|\$\{HOME\})(?=$|\/)/;

/** A backslash and the character it escapes; also `$(` and `$'`. */
const PAIR_LENGTH = 2;

/** An option and its value, as two words. */
const OPTION_AND_VALUE = 2;

/** In double quotes a backslash escapes only these; before any other character it stays. */
const ESCAPED_IN_DOUBLE_QUOTES = new Set(["$", "`", "\"", "\\", "\n"]);

/**
 * @typedef {object} WordRead one word read from the command line
 * @property {string} word the word, without its quotes
 * @property {number} end the index just past the word
 * @property {string[]} substitutions the text inside each command substitution in the word
 */

/**
 * @typedef {object} Heredoc a heredoc opened on a command line
 * @property {string} delimiter the line that ends its body
 * @property {boolean} stripTabs whether `<<-` strips leading tabs from its lines
 */

/**
 * The index just past a quoted span.
 * @param {string} text the command line
 * @param {number} open the index of the opening quote
 * @param {boolean} escapes whether a backslash escapes the next character, as in "…" and $'…'
 * @returns {number} the index just past the closing quote, or the end of the text
 */
function pastQuote(text, open, escapes) {
  const quote = text[open];
  let index = open + 1;

  while (index < text.length && text[index] !== quote) {
    index += escapes && text[index] === "\\" ? PAIR_LENGTH : 1;
  }

  return Math.min(index + 1, text.length);
}

/**
 * The index of the `)` that closes a `$(`, skipping quoted text, escapes and nested parentheses.
 * @param {string} text the command line
 * @param {number} from the index just past the `$(`
 * @returns {number} the index of the closing parenthesis, or the end of the text
 */
function substitutionClose(text, from) {
  let depth = 1;
  let index = from;

  while (index < text.length) {
    const char = text[index];

    if (char === "$" && text[index + 1] === "'") {
      // In $'…' a backslash escapes the quote, as it does in "…".
      index = pastQuote(text, index + 1, true);
    } else if (char === "'" || char === "\"") {
      index = pastQuote(text, index, char === "\"");
    } else if (char === "\\") {
      index += PAIR_LENGTH;
    } else {
      if (char === "(") {
        depth += 1;
      } else if (char === ")") {
        depth -= 1;
      }

      if (depth === 0) {
        return index;
      }

      index += 1;
    }
  }

  return text.length;
}

/**
 * Reads a command substitution, `$(…)` or backticks, that starts at `start`.
 * @param {string} text the command line
 * @param {number} start the index of the `$` or the opening backtick
 * @returns {{ written: string, inner: string, end: number }} the substitution as written, the commands inside it,
 *   and the index just past it
 */
function readSubstitution(text, start) {
  if (text[start] === "`") {
    const close = text.indexOf("`", start + 1);
    const end = close === -1 ? text.length : close;

    return { written: text.slice(start, end + 1), inner: text.slice(start + 1, end), end: end + 1 };
  }

  const close = substitutionClose(text, start + PAIR_LENGTH);

  return { written: text.slice(start, close + 1), inner: text.slice(start + PAIR_LENGTH, close), end: close + 1 };
}

/**
 * Whether a command substitution starts at `index`.
 * @param {string} text the command line
 * @param {number} index an index in it
 * @returns {boolean} true at a backtick or a `$(`
 */
const startsSubstitution = (text, index) => text[index] === "`" || (text[index] === "$" && text[index + 1] === "(");

/**
 * Reads the double-quoted part of a word, from just past its opening quote.
 * @param {string} text the command line
 * @param {number} from the index just past the opening quote
 * @param {string[]} substitutions collects the commands inside each command substitution
 * @returns {{ inner: string, end: number }} the text inside the quotes, and the index just past the closing quote
 */
function readDoubleQuoted(text, from, substitutions) {
  let inner = "";
  let index = from;

  while (index < text.length && text[index] !== "\"") {
    const char = text[index];
    const next = text[index + 1] ?? "";

    if (char === "\\" && ESCAPED_IN_DOUBLE_QUOTES.has(next)) {
      inner += next;
      index += PAIR_LENGTH;
    } else if (startsSubstitution(text, index)) {
      const substitution = readSubstitution(text, index);

      substitutions.push(substitution.inner);
      inner += substitution.written;
      index = substitution.end;
    } else {
      inner += char;
      index += 1;
    }
  }

  return { inner, end: index + 1 };
}

/**
 * Reads the inside of $'…', where a backslash escapes the next character.
 * @param {string} text the command line
 * @param {number} from the index just past the `$'`
 * @returns {{ inner: string, end: number }} the text inside the quotes, and the index just past the closing quote
 */
function readDollarQuoted(text, from) {
  let inner = "";
  let index = from;

  while (index < text.length && text[index] !== "'") {
    const escaped = text[index] === "\\";

    inner += escaped ? (text[index + 1] ?? "") : text[index];
    index += escaped ? PAIR_LENGTH : 1;
  }

  return { inner, end: index + 1 };
}

/**
 * Reads one word, starting at a character that is not a break.
 * @param {string} text the command line
 * @param {number} start the index of the word's first character
 * @returns {WordRead} the word
 */
function readWord(text, start) {
  /** @type {string[]} */
  const substitutions = [];
  let word = "";
  let index = start;

  while (index < text.length && !COMMAND_BREAKS.has(text[index]) && !WORD_BREAKS.has(text[index])) {
    const char = text[index];

    if (char === "'") {
      const end = pastQuote(text, index, false);

      word += text.slice(index + 1, end - 1);
      index = end;
    } else if (char === "$" && text[index + 1] === "'") {
      const { inner, end } = readDollarQuoted(text, index + PAIR_LENGTH);

      word += inner;
      index = end;
    } else if (char === "\"") {
      const { inner, end } = readDoubleQuoted(text, index + 1, substitutions);

      word += inner;
      index = end;
    } else if (startsSubstitution(text, index)) {
      const substitution = readSubstitution(text, index);

      substitutions.push(substitution.inner);
      word += substitution.written;
      index = substitution.end;
    } else if (char === "\\") {
      word += text[index + 1] ?? "";
      index += PAIR_LENGTH;
    } else {
      word += char;
      index += 1;
    }
  }

  return { word, end: Math.min(index, text.length), substitutions };
}

/**
 * The heredoc that opens at the start of some text.
 * @param {string} rest the command line from the `<<` on
 * @returns {(Heredoc & { length: number }) | null} the heredoc and the length of its operator, or null
 */
export function heredocAt(rest) {
  const groups = rest.match(HEREDOC_START)?.groups;

  return groups
    ? { delimiter: groups.delimiter, stripTabs: groups.stripTabs === "-", length: groups.operator.length }
    : null;
}

/**
 * The index just past the heredoc bodies that start at `start`.
 * @param {string} text the command line
 * @param {number} start the index of the first body line
 * @param {Heredoc[]} heredocs the heredocs opened on the line before
 * @returns {number} the index just past the last delimiter line
 */
export function pastHeredocs(text, start, heredocs) {
  let index = start;

  for (const { delimiter, stripTabs } of heredocs) {
    while (index < text.length) {
      const newlineAt = text.indexOf("\n", index);
      const end = newlineAt === -1 ? text.length : newlineAt;
      const line = text.slice(index, end);

      index = end + 1;

      if ((stripTabs ? line.replace(LEADING_TABS, "") : line) === delimiter) {
        break;
      }
    }
  }

  return index;
}

/**
 * @typedef {object} OptionRead one wrapper option, read from a command's words
 * @property {string} name the option's full name, such as `-u` or `--user`
 * @property {number} length how many words the option and its value take up
 * @property {string | null} value the option's value, or null when it has none
 */

/**
 * Whether a wrapper's option needs a value.
 * @param {string} name the option's full name
 * @param {Wrapper} wrapper the wrapper
 * @returns {boolean} true when the option needs a value
 */
const needsValue = (name, wrapper) => wrapper.valueOptions.has(name) || Boolean(wrapper.commandOptions?.has(name));

/**
 * The full name of a long option, which the wrappers also accept shortened to any start no other option shares.
 * @param {string} typed the option as typed, without its `=value`, such as `--us`
 * @param {Wrapper} wrapper the wrapper
 * @returns {string} the option's full name, such as `--user`; the typed name when no known option, or more than
 *   one, starts with it
 */
function longOptionName(typed, wrapper) {
  const known = [
    ...wrapper.valueOptions,
    ...(wrapper.noProgramOptions ?? []),
    ...(wrapper.commandOptions ?? []),
  ].filter((name) => name.startsWith("--"));

  if (known.includes(typed)) {
    return typed;
  }

  const matches = known.filter((name) => name.startsWith(typed));

  const [match] = matches;

  return matches.length === 1 ? match : typed;
}

/**
 * Reads the wrapper option that starts at one of a command's words.
 * @param {string[]} words the command's words
 * @param {number} index the index of the option's word, such as `-u`, `-Eu`, `--user` or `--user=root`
 * @param {Wrapper} wrapper the wrapper the option belongs to
 * @returns {OptionRead} the option
 */
function readOption(words, index, wrapper) {
  const word = words[index];
  const nextWord = words[index + 1] ?? null;

  if (word.startsWith("--")) {
    const [typed, ...afterEquals] = word.split("=");
    const name = longOptionName(typed, wrapper);

    if (!needsValue(name, wrapper)) {
      return { name, length: 1, value: null };
    }

    return afterEquals.length > 0
      ? { name, length: 1, value: afterEquals.join("=") }
      : { name, length: OPTION_AND_VALUE, value: nextWord };
  }

  // In `-Eu root`, `-u` needs a value. The letters after `u` are the value; with none, the next word is.
  const letters = [...word.slice(1)];

  for (const [position, letter] of letters.entries()) {
    const name = `-${letter}`;
    const rest = letters.slice(position + 1).join("");

    if (wrapper.noProgramOptions?.has(name)) {
      return { name, length: 1, value: null };
    }

    if (needsValue(name, wrapper)) {
      return rest ? { name, length: 1, value: rest } : { name, length: OPTION_AND_VALUE, value: nextWord };
    }
  }

  return { name: word, length: 1, value: null };
}

/**
 * A command's words from the program it runs on: without the keywords, variable assignments and wrappers before it.
 * @param {string[]} words the command's words
 * @returns {string[]} the program and its arguments; an empty list when a wrapper option, such as `command -v`,
 *   makes the wrapper run no program
 */
function fromProgram(words) {
  /** @type {Wrapper | undefined} */
  let wrapper;
  let optionsEnded = false;
  let operandsLeft = 0;
  let index = 0;

  while (index < words.length) {
    const word = words[index];
    const isOption = wrapper && !optionsEnded && word.startsWith("-");

    if (LEADING_KEYWORDS.has(word) || ASSIGNMENT.test(word)) {
      index += 1;
    } else if (WRAPPERS.has(posix.basename(word))) {
      wrapper = WRAPPERS.get(posix.basename(word));
      optionsEnded = false;
      operandsLeft = wrapper?.operands ?? 0;
      index += 1;
    } else if (isOption && word === "--") {
      optionsEnded = true;
      index += 1;
    } else if (isOption && wrapper) {
      const option = readOption(words, index, wrapper);

      if (wrapper.noProgramOptions?.has(option.name)) {
        return [];
      }

      if (wrapper.commandOptions?.has(option.name) && option.value !== null) {
        // `env -S 'git add -A'` splits its value into the program and its first arguments.
        return fromProgram([...shellCommands(option.value).flat(), ...words.slice(index + option.length)]);
      }

      index += option.length;
    } else if (operandsLeft > 0) {
      operandsLeft -= 1;
      index += 1;
    } else {
      break;
    }
  }

  return words.slice(index);
}

/**
 * @typedef {object} CommandLine a shell command line, read
 * @property {string[][]} commands each simple command's words, in the order they appear; the commands inside a
 *   substitution come before the command that holds them, as the shell runs them
 * @property {string[]} writtenFiles each file a `>` or `>>` redirection writes, in the order they appear
 */

/**
 * Reads a shell command line into its simple commands and the files it writes.
 * @param {string} text the command line
 * @returns {CommandLine} the command line, read
 */
function readCommandLine(text) {
  /** @type {string[][]} */
  const commands = [];

  /** @type {string[]} */
  const writes = [];

  /** @type {string[]} */
  let current = [];

  /** @type {Heredoc[]} */
  let heredocs = [];
  let lastWordEnd = -1;
  let index = 0;

  const endCommand = () => {
    const command = fromProgram(current);

    if (command.length > 0) {
      commands.push(command);
    }

    current = [];
  };

  /**
   * Skips blanks, then reads the word there, a redirection's target, and leaves it out of the command's words.
   * @param {number} from the index after the redirection's operator
   * @returns {{ target: string | null, end: number }} the target, or null when no word follows, and the index just
   *   past it
   */
  const readTarget = (from) => {
    let targetAt = from;

    while (text[targetAt] === " " || text[targetAt] === "\t") {
      targetAt += 1;
    }

    const targetChar = text[targetAt] ?? "";
    const isWordStart = targetChar !== "" && !COMMAND_BREAKS.has(targetChar) && !WORD_BREAKS.has(targetChar);

    if (!isWordStart) {
      return { target: null, end: targetAt };
    }

    const { word, end } = readWord(text, targetAt);

    return { target: word, end };
  };

  while (index < text.length) {
    const char = text[index];
    const rest = text.slice(index);
    const heredoc = heredocAt(rest);

    if (char === "#" && lastWordEnd !== index) {
      const newlineAt = text.indexOf("\n", index);

      index = newlineAt === -1 ? text.length : newlineAt;
    } else if (char === "\n") {
      endCommand();
      index = heredocs.length > 0 ? pastHeredocs(text, index + 1, heredocs) : index + 1;
      heredocs = [];
    } else if (char === "<" || char === ">" || (char === "&" && text[index + 1] === ">")) {
      if (lastWordEnd === index && FILE_DESCRIPTOR.test(current.at(-1) ?? "")) {
        current.pop();
      }

      if (rest.startsWith(HERESTRING)) {
        index = readTarget(index + HERESTRING.length).end;
      } else if (heredoc) {
        heredocs.push(heredoc);
        index += heredoc.length;
      } else {
        const operator = rest.match(REDIRECTION)?.groups?.operator ?? char;
        const { target, end } = readTarget(index + operator.length);

        // `>&2` copies a file descriptor; it writes no file.
        if (target !== null && operator.includes(">") && !operator.endsWith("&")) {
          writes.push(target);
        }

        index = end;
      }
    } else if (COMMAND_BREAKS.has(char)) {
      endCommand();
      index += 1;
    } else if (WORD_BREAKS.has(char)) {
      index += 1;
    } else {
      const { word, end, substitutions } = readWord(text, index);

      current.push(word);

      for (const substitution of substitutions) {
        const inner = readCommandLine(substitution);

        commands.push(...inner.commands);
        writes.push(...inner.writtenFiles);
      }

      lastWordEnd = end;
      index = end;
    }
  }

  endCommand();

  return { commands, writtenFiles: writes };
}

/**
 * The simple commands in a shell command line, each as its words.
 * @param {string} text the command line
 * @returns {string[][]} each command's words, in the order they appear; the commands inside a substitution come
 *   before the command that holds them, as the shell runs them
 */
export const shellCommands = (text) => readCommandLine(text).commands;

/**
 * The files a shell command line writes with a `>` or `>>` redirection.
 * @param {string} text the command line
 * @returns {string[]} each file, as typed, in the order they appear
 */
export const writtenFiles = (text) => readCommandLine(text).writtenFiles;

/**
 * The git subcommand a command runs, after git's own options.
 * @param {string[]} words one command's words
 * @returns {{ subcommand: string, args: string[], folder: string | null } | null} the subcommand, the words after it,
 *   and the folder `git -C` names; null when the command isn't git or names no subcommand
 */
export function gitSubcommand(words) {
  const [program, ...afterGit] = words;

  /** @type {string | null} */
  let folder = null;
  let index = 0;

  if (program !== "git") {
    return null;
  }

  while (index < afterGit.length && afterGit[index].startsWith("-")) {
    const option = afterGit[index];

    if (option === "-C") {
      // Each -C is read from the folder of the one before it.
      const next = afterGit[index + 1] ?? "";

      folder = folder && !isAbsolute(next) && !HOME_START.test(next) ? join(folder, next) : next;
    }

    index += GIT_OPTIONS_WITH_VALUE.has(option) ? OPTION_AND_VALUE : 1;
  }

  const [subcommand, ...args] = afterGit.slice(index);

  return subcommand ? { subcommand, args, folder } : null;
}
