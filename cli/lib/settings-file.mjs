// @ts-check
// Changing a settings file that is yours: the one way every step does it.

import { homePath } from "./layout.mjs";

/**
 * Changes a settings file, after a backup beside it. The file is created when there is none.
 * @param {Pick<import("./contract.mjs").Context, "files" | "homeDirectory">} context the run's files and home folder
 * @param {string} path the settings file
 * @param {(text: string | null) => string} change makes the new text from the old, which is null when there is no file.
 *   It keeps every setting it doesn't own
 * @returns {string} what happened, for the recap
 */
export const changeSettingsFile = ({ files, homeDirectory }, path, change) => {
  const text = files.readText(path);
  const backupPath = text === null ? null : files.backUp(path);

  files.writeTextAtomic(path, change(text));

  return backupPath
    ? `the other settings are kept; the old file is at ${homePath(backupPath, homeDirectory)}`
    : "created";
};
