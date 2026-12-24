// @ts-check
// Reads a shell command line the way a POSIX shell splits it: into simple commands, each a list of words. A gate
// then asks "is one of these commands `gh pr create`?" instead of searching the raw text, so a `|` or a `;` inside
// quotes, a heredoc's body and a comment never start a command.
//
// It reads what agents type, not every shell feature. Quotes are removed from each word. A heredoc's body, a comment
// and a redirection with its target are dropped. A command substitution, `$(…)` or backticks, becomes a command of
// its own, also inside double quotes, because the shell runs it.

/** The characters that end a simple command. */
const COMMAND_BREAKS = new Set([";", "&", "|", "(", ")", "`", "\n"]);

/** The characters that end a word without ending the command. */
const WORD_BREAKS = new Set([" ", "\t", "<", ">"]);

/** The words that can come before the program a command runs, such as the `do` of a `for` loop. */
const LEADING_KEYWORDS = new Set(["do", "then", "else", "elif", "if", "while", "until", "!", "{"]);

const HEREDOC_START = /^(?<operator><<(?<stripTabs>-?)[ \t]*(?<quote>['"]?)(?<delimiter>[\w.-]+)\k<quote>)/;
const HERESTRING = "<<<";
const REDIRECTION = /^(?<operator>&>>?|[<>]+[&|]?)/;
const FILE_DESCRIPTOR = /^\d+$/;
const LEADING_TABS = /^\t+/;

/** A backslash and the character it escapes; also `$(`, which opens a command substitution. */
const PAIR_LENGTH = 2;

/** In double quotes a backslash escapes only these; before any other character it stays. */
const ESCAPED_IN_DOUBLE_QUOTES = new Set(["$", "`", "\"", "\\", "\n"]);

/**
 * @typedef {object} WordRead one word read from the command line
 * @property {string} word the word, without its quotes
 * @property {number} end the index just past the word
 * @property {string[]} substitutions the text of each command substitution inside double quotes
 */

/**
 * The index of the parenthesis that closes the one before `from`.
 * @param {string} text the command line
 * @param {number} from the index just past the opening parenthesis
 * @returns {number} the index of the closing parenthesis, or the end of the text
 */
function closingParenthesis(text, from) {
  let depth = 1;
  let index = from;

  while (index < text.length) {
    const char = text[index];

    if (char === "(") {
      depth += 1;
    } else if (char === ")") {
      depth -= 1;

      if (depth === 0) {
        return index;
      }
    }

    index += 1;
  }

  return text.length;
}

/**
 * Reads the double-quoted part of a word, from just past its opening quote.
 * @param {string} text the command line
 * @param {number} from the index just past the opening quote
 * @param {string[]} substitutions collects the text of each command substitution inside the quotes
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
    } else if (char === "$" && next === "(") {
      const close = closingParenthesis(text, index + PAIR_LENGTH);

      substitutions.push(text.slice(index + PAIR_LENGTH, close));
      inner += text.slice(index, close + 1);
      index = close + 1;
    } else if (char === "`") {
      const close = text.indexOf("`", index + 1);
      const end = close === -1 ? text.length : close;

      substitutions.push(text.slice(index + 1, end));
      inner += text.slice(index, end + 1);
      index = end + 1;
    } else {
      inner += char;
      index += 1;
    }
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
      const close = text.indexOf("'", index + 1);
      const end = close === -1 ? text.length : close;

      word += text.slice(index + 1, end);
      index = end + 1;
    } else if (char === "\"") {
      const { inner, end } = readDoubleQuoted(text, index + 1, substitutions);

      word += inner;
      index = end;
    } else if (char === "\\") {
      word += text[index + 1] ?? "";
      index += PAIR_LENGTH;
    } else if (char === "$" && text[index + 1] === "(") {
      // `$(` starts a command substitution: the `(` ends this word and starts a command.
      return { word: `${word}$`, end: index + 1, substitutions };
    } else {
      word += char;
      index += 1;
    }
  }

  return { word, end: Math.min(index, text.length), substitutions };
}

/**
 * The index just past the heredoc bodies that start at `start`.
 * @param {string} text the command line
 * @param {number} start the index of the first body line
 * @param {{ delimiter: string, stripTabs: boolean }[]} heredocs the heredocs opened on the line before
 * @returns {number} the index just past the last delimiter line
 */
function pastHeredocs(text, start, heredocs) {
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
 * The simple commands in a shell command line, each as its words.
 * @param {string} text the command line
 * @returns {string[][]} each command's words, in the order they appear; the commands inside a substitution come
 *   before the command that holds them, as the shell runs them
 */
export function shellCommands(text) {
  /** @type {string[][]} */
  const commands = [];

  /** @type {string[]} */
  let current = [];

  /** @type {{ delimiter: string, stripTabs: boolean }[]} */
  let heredocs = [];
  let lastWordEnd = -1;
  let index = 0;

  const endCommand = () => {
    if (current.length > 0) {
      commands.push(current);
    }

    current = [];
  };

  /**
   * Skips blanks, then reads and drops the word there: a redirection's target.
   * @param {number} from the index after the redirection's operator
   * @returns {number} the index just past the target
   */
  const skipTarget = (from) => {
    let targetAt = from;

    while (text[targetAt] === " " || text[targetAt] === "\t") {
      targetAt += 1;
    }

    const targetChar = text[targetAt] ?? "";
    const isWordStart = targetChar !== "" && !COMMAND_BREAKS.has(targetChar) && !WORD_BREAKS.has(targetChar);

    return isWordStart ? readWord(text, targetAt).end : targetAt;
  };

  while (index < text.length) {
    const char = text[index];
    const rest = text.slice(index);
    const heredoc = rest.match(HEREDOC_START);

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
        index = skipTarget(index + HERESTRING.length);
      } else if (heredoc?.groups) {
        heredocs.push({ delimiter: heredoc.groups.delimiter, stripTabs: heredoc.groups.stripTabs === "-" });
        index += heredoc.groups.operator.length;
      } else {
        index = skipTarget(index + (rest.match(REDIRECTION)?.groups?.operator.length ?? 1));
      }
    } else if (COMMAND_BREAKS.has(char)) {
      endCommand();
      index += 1;
    } else if (WORD_BREAKS.has(char)) {
      index += 1;
    } else {
      const { word, end, substitutions } = readWord(text, index);

      if (current.length > 0 || !LEADING_KEYWORDS.has(word)) {
        current.push(word);
      }

      for (const substitution of substitutions) {
        commands.push(...shellCommands(substitution));
      }

      lastWordEnd = end;
      index = end;
    }
  }

  endCommand();

  return commands;
}
