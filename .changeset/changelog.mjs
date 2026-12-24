// @ts-check
// How `changeset version` writes each entry into CHANGELOG.md: the date of the commit that added the changeset, then
// the changeset's text. Changesets writes the version headings itself, so a date can only go on each entry.

import { execFileSync } from "node:child_process";

/** An ISO timestamp starts with the day, YYYY-MM-DD, which is this many characters. */
const DAY_LENGTH = 10;

/**
 * The day a commit was made.
 * @param {string | undefined} commit the commit that added the changeset; none when it isn't committed yet
 * @returns {string} the day as YYYY-MM-DD; today for a changeset not committed yet
 */
const dayOf = (commit) =>
  commit === undefined
    ? new Date().toISOString().slice(0, DAY_LENGTH)
    : execFileSync("git", ["log", "-1", "--format=%cs", commit], { encoding: "utf8" }).trim();

export default {
  /**
   * One entry: its first line after the date, and any further lines indented under it.
   * @param {{ summary: string, commit?: string }} changeset the changeset Changesets passes in
   * @returns {string} the entry, as a Markdown list item
   */
  getReleaseLine: (changeset) => {
    const [firstLine, ...moreLines] = changeset.summary.split("\n").map((line) => line.trimEnd());
    const indented = moreLines.map((line) => (line === "" ? "" : `  ${line}`));

    return [`- ${dayOf(changeset.commit)}: ${firstLine}`, ...indented].join("\n");
  },

  /**
   * The line for a package whose dependencies changed. The repo is one package, so there are none.
   * @returns {string} nothing
   */
  getDependencyReleaseLine: () => "",
};
