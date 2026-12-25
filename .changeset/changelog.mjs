// @ts-check
/// <reference lib="esnext.temporal" />
// How `changeset version` writes each entry into CHANGELOG.md: the date of the commit that added the changeset, then
// the changeset's text. Changesets writes the version headings itself, so a date can only go on each entry.

import { execFileSync } from "node:child_process";

/**
 * The day a commit was made.
 * @param {string | undefined} commit the commit that added the changeset; none when it isn't committed yet
 * @returns {string} the day as YYYY-MM-DD, in local time; today for a changeset not committed yet
 */
const dayOf = (commit) =>
  commit === undefined
    ? Temporal.Now.plainDateISO().toString()
    : execFileSync("git", ["log", "-1", "--date=format-local:%Y-%m-%d", "--format=%cd", commit], { encoding: "utf8" })
        .trim();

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
   * The line for a package whose dependencies changed. No package of the repo depends on another, so there are none.
   * @returns {string} nothing
   */
  getDependencyReleaseLine: () => "",
};
