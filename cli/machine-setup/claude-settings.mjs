// @ts-check
// Your personal Claude Code settings, ~/.claude/settings.json: parsing the file's text and building its new text. It
// also holds the two settings that setup changes on a Mac: Claude Code reads AGENTS.md beside CLAUDE.md, and loads the
// frontend-design skill without being asked. The bug-fix reminder's entry is in
// task-flow/cli/lib/reminder-settings.mjs. All functions here are pure.
//
// The file is yours: Claude Code and you both write to it. So only setup's own entries are ever changed, everything
// else stays as it is, and a file that isn't valid JSON is left alone.

import { join } from "node:path";
import { LINE_FEED } from "../lib/text.mjs";

const INDENT = 2;

/** The byte-order mark Windows PowerShell 5.1 puts at the start of a UTF-8 file. JSON.parse refuses it. */
const BOM = "\uFEFF";
const LEADING_BOM = /^\uFEFF/;

/**
 * Where your personal Claude Code settings live.
 * @param {string} homeDirectory your home folder
 * @returns {string} e.g. C:/Users/me/.claude/settings.json
 */
export const claudeSettingsFile = (homeDirectory) => join(homeDirectory, ".claude", "settings.json");

/**
 * Whether a value is a plain JSON object, rather than an array, null or a primitive.
 * @param {unknown} value a parsed JSON value
 * @returns {value is Record<string, unknown>} true for an object
 */
export const isObject = (value) => typeof value === "object" && value !== null && !Array.isArray(value);

/**
 * The settings file as a JSON object, or why it can't be read as one.
 * @param {string | null} text the settings file's text, or null when there is no file
 * @returns {{ settings: Record<string, unknown> } | { reason: string }} the settings, empty when there is no file, or
 *   the reason
 */
export const parseClaudeSettings = (text) => {
  if (text === null) {
    return { settings: {} };
  }

  /** @type {unknown} */
  let parsed;

  try {
    parsed = JSON.parse(text.replace(LEADING_BOM, ""));
  } catch {
    return { reason: "it isn't valid JSON" };
  }

  return isObject(parsed) ? { settings: parsed } : { reason: "it isn't a JSON object" };
};

/**
 * The check result for a settings file that can't be changed safely.
 * @param {string} reason why, from parseClaudeSettings or a check of the settings' shape
 * @param {string} shownPath the settings file, as messages show it
 * @returns {import("../lib/contract.mjs").CheckResult} blocked, with the fix
 */
export const unreadableSettings = (reason, shownPath) => ({
  status: "blocked",
  reason: `${reason}, so it was left as it is`,
  fix: `Fix ${shownPath}, then run this again.`,
});

/**
 * Settings as the file's new text, with the old text's line endings and byte-order mark.
 * @param {Record<string, unknown>} settings the settings to write
 * @param {string | null} oldText the file's text before, or null when there was no file
 * @returns {string} the new text
 */
export const toSettingsText = (settings, oldText) => {
  const json = `${JSON.stringify(settings, null, INDENT)}\n`;
  const withLineEndings = oldText?.includes("\r\n") ? json.replace(LINE_FEED, "\r\n") : json;

  return oldText?.startsWith(BOM) ? `${BOM}${withLineEndings}` : withLineEndings;
};

/** The settings key of Claude Code's built-in plugin that reads AGENTS.md. */
const AGENTS_FILE_PLUGIN = "cc-plugin-agents-md@builtin";

/** The value that makes Claude Code read a project's AGENTS.md beside its CLAUDE.md. */
const READ_BOTH_FILES = "claude-md-and-agents-md";

/** The skill whose typed-only setting `setup` removes, so Claude Code loads it on its own. */
const SELF_LOADING_SKILL = "frontend-design";

/**
 * The settings that carry the rules, once checked to have the shape they are changed in.
 * @typedef {{ pluginConfigs?: Record<string, { options?: Record<string, unknown> }>,
 *   skillOverrides?: Record<string, unknown> } & Record<string, unknown>} RulesSettings
 */

/**
 * The settings with the parts `setup` changes for the rules checked, or why they can't be changed safely.
 * @param {string | null} text the settings file's text, or null when there is no file
 * @returns {{ settings: RulesSettings } | { reason: string }} the settings, or the reason
 */
const parseRulesSettings = (text) => {
  const result = parseClaudeSettings(text);

  if ("reason" in result) {
    return result;
  }

  const { pluginConfigs, skillOverrides } = result.settings;
  const plugin = isObject(pluginConfigs) ? pluginConfigs[AGENTS_FILE_PLUGIN] : undefined;
  const options = isObject(plugin) ? plugin.options : undefined;
  const shapes = [
    { name: "pluginConfigs", value: pluginConfigs },
    { name: `pluginConfigs.${AGENTS_FILE_PLUGIN}`, value: plugin },
    { name: `pluginConfigs.${AGENTS_FILE_PLUGIN}.options`, value: options },
    { name: "skillOverrides", value: skillOverrides },
  ];
  const wrong = shapes.find(({ value }) => value !== undefined && !isObject(value));

  return wrong
    ? { reason: `its "${wrong.name}" isn't an object` }
    : { settings: /** @type {RulesSettings} */ (result.settings) };
};

/**
 * Whether Claude Code reads a project's AGENTS.md beside its CLAUDE.md.
 * @param {string | null} text the settings file's text, or null when there is no file
 * @returns {boolean} true when the settings say so
 */
export const readsAgentsFile = (text) => {
  const parsed = parseRulesSettings(text);

  return "settings" in parsed
    && parsed.settings.pluginConfigs?.[AGENTS_FILE_PLUGIN]?.options?.instructionFiles === READ_BOTH_FILES;
};

/**
 * Whether the settings carry the rules, as a check result for setup's plan.
 * @param {string | null} text the settings file's text, or null when there is no file
 * @param {string} shownPath the settings file, as messages show it
 * @returns {import("../lib/contract.mjs").CheckResult} done, todo with what will change, or blocked
 */
export const checkRulesSettings = (text, shownPath) => {
  const parsed = parseRulesSettings(text);

  if ("reason" in parsed) {
    return unreadableSettings(parsed.reason, shownPath);
  }

  const { skillOverrides } = parsed.settings;
  const work = [
    ...(readsAgentsFile(text) ? [] : ["read a project's AGENTS.md beside its CLAUDE.md"]),
    ...(skillOverrides && SELF_LOADING_SKILL in skillOverrides
      ? [`let ${SELF_LOADING_SKILL} load on its own, by removing its line from skillOverrides`]
      : []),
  ];

  return work.length > 0
    ? { status: "todo", reason: work.join("; ") }
    : { status: "done", reason: `AGENTS.md is read beside CLAUDE.md, and ${SELF_LOADING_SKILL} loads on its own` };
};

/**
 * The settings text with the settings that carry the rules in place. Call it only when checkRulesSettings isn't
 * blocked.
 * @param {string | null} text the settings file's text, or null when there is no file
 * @returns {string} the new text; every other setting is kept
 */
export const withRulesSettings = (text) => {
  const parsed = parseRulesSettings(text);

  if ("reason" in parsed) {
    throw new Error(`Can't change the settings: ${parsed.reason}.`);
  }

  const { settings } = parsed;

  settings.pluginConfigs ??= {};
  settings.pluginConfigs[AGENTS_FILE_PLUGIN] ??= {};
  settings.pluginConfigs[AGENTS_FILE_PLUGIN].options ??= {};
  settings.pluginConfigs[AGENTS_FILE_PLUGIN].options.instructionFiles = READ_BOTH_FILES;
  delete settings.skillOverrides?.[SELF_LOADING_SKILL];

  return toSettingsText(settings, text);
};
