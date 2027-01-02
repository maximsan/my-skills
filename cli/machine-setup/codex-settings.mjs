// @ts-check
// The one entry `setup` adds to Codex's settings, ~/.codex/config.toml: it turns off the copy of a skill Codex already
// has built in. All functions here are pure.
//
// Node has no TOML reader, so this only looks for its own entry and adds it at the end of the file, where a new table
// is always allowed. It never edits a line that is there. Codex matches the entry by the path of the skill's SKILL.md:
// the folder's path does nothing, as tried with Codex 0.171.0.

/** Text between triple quotes, which may hold lines that look like settings. */
const MULTI_LINE_STRINGS = /"""[\s\S]*?"""|'''[\s\S]*?'''/g;

/** A triple quote left over once the closed ones are gone, so the file ends inside a string. */
const OPEN_MULTI_LINE_STRING = /"""|'''/;

/** A string on one line, whose brackets and # mean nothing. */
const STRINGS = /"(?:\\.|[^"\\])*"|'[^']*'/g;

/** A comment, once the strings are gone. */
const COMMENT = /#.*/;

/** The skill entries written as one value above the first table: `skills = …` or `skills.config = …`. */
const TOP_LEVEL_SKILLS_VALUE = /^\s*skills\s*(=|\.\s*config\s*=)/;

/** The skill entries written as one value inside the `[skills]` table. */
const CONFIG_VALUE = /^\s*config\s*=/;

/** The start of the `[skills]` table. */
const SKILLS_TABLE_START = /^\s*\[\s*skills\s*\]/;

/** The start of any table, which ends the one before it. */
const TABLE_START = /^\s*\[/;

/** The start of one skill's entry. */
const SKILL_ENTRY_START = /^\s*\[\[\s*skills\s*\.\s*config\s*\]\]/;

/** One `key = value` line of an entry, without its comment or quotes. */
const KEY_VALUE = /^\s*(?<key>\w+)\s*=\s*(?:"(?<text>[^"]*)"|'(?<literal>[^']*)'|(?<bare>[^\s#]+))/;

/**
 * What Codex's settings hold about one skill.
 * @typedef {{ kind: "off" } | { kind: "absent" } | { kind: "on" } | { kind: "unreadable", reason: string }} SkillState
 *   off: an entry turns it off. absent: no entry. on: an entry is there, and doesn't turn it off
 */

/**
 * The settings without the inner lines of lists that span several lines. Such a line can start with `[`, as the start
 * of a table does.
 * @param {string} text the settings, without multi-line strings
 * @returns {string | null} every other line, or null when a list is never closed
 */
const withoutListLines = (text) => {
  let depth = 0;

  const outside = text.split("\n").filter((line) => {
    const isOutside = depth === 0;
    const code = line.replace(STRINGS, "").replace(COMMENT, "");

    depth += code.split("[").length - code.split("]").length;

    return isOutside;
  });

  return depth === 0 ? outside.join("\n") : null;
};

/**
 * Whether the skill entries are written as one value rather than as `[[skills.config]]` tables. Adding a table would
 * then break the file.
 * @param {string} text the settings, without multi-line strings
 * @returns {boolean} true when they are
 */
const hasSkillsAsValue = (text) => {
  /** @type {RegExp | null} */
  let valueHere = TOP_LEVEL_SKILLS_VALUE;

  for (const line of text.split("\n")) {
    if (TABLE_START.test(line)) {
      valueHere = SKILLS_TABLE_START.test(line) ? CONFIG_VALUE : null;
    } else if (valueHere?.test(line)) {
      return true;
    }
  }

  return false;
};

/**
 * Every `[[skills.config]]` entry in the settings.
 * @param {string} text the settings, without multi-line strings
 * @returns {Record<string, string>[]} each entry's keys and values
 */
const readSkillEntries = (text) => {
  /** @type {Record<string, string>[]} */
  const entries = [];

  /** @type {Record<string, string> | null} */
  let entry = null;

  for (const line of text.split("\n")) {
    if (SKILL_ENTRY_START.test(line)) {
      entry = {};
      entries.push(entry);
    } else if (TABLE_START.test(line)) {
      entry = null;
    } else if (entry) {
      const { key, text: quoted, literal, bare } = line.match(KEY_VALUE)?.groups ?? {};

      if (key) {
        entry[key] = quoted ?? literal ?? bare;
      }
    }
  }

  return entries;
};

/**
 * What Codex's settings say about one skill.
 * @param {string | null} text the settings file's text, or null when there is no file
 * @param {string[]} skillPaths the ways the path of the skill's SKILL.md may be written
 * @returns {SkillState} whether it's off, on, not mentioned, or can't be told
 */
export const readCodexSkillState = (text, skillPaths) => {
  const withoutLongStrings = (text ?? "").replace(MULTI_LINE_STRINGS, "\"\"");

  if (OPEN_MULTI_LINE_STRING.test(withoutLongStrings)) {
    return { kind: "unreadable", reason: "it has a triple quote that is never closed" };
  }

  const settings = withoutListLines(withoutLongStrings);

  if (settings === null) {
    return { kind: "unreadable", reason: "it has a list that is never closed" };
  }

  if (hasSkillsAsValue(settings)) {
    return { kind: "unreadable", reason: "it lists skills in a form this tool doesn't read" };
  }

  const entry = readSkillEntries(settings).reverse().find(({ path }) => skillPaths.includes(path));

  if (!entry) {
    return { kind: "absent" };
  }

  return { kind: entry.enabled === "false" ? "off" : "on" };
};

/**
 * The entry that turns one skill off.
 * @param {string} skillPath the full path of the skill's SKILL.md
 * @returns {string} three lines of TOML
 */
export const skillOffEntry = (skillPath) =>
  `[[skills.config]]\npath = ${JSON.stringify(skillPath)}\nenabled = false\n`;

/**
 * The settings with the entry added at the end.
 * @param {string | null} text the settings file's text, or null when there is no file
 * @param {string} skillPath the full path of the skill's SKILL.md
 * @returns {string} the new text; every line that was there stays
 */
export const withSkillOff = (text, skillPath) => {
  const before = text?.trim() ? `${text}${text.endsWith("\n") ? "" : "\n"}\n` : "";

  return `${before}${skillOffEntry(skillPath)}`;
};
