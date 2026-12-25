// @ts-check

import assert from "node:assert/strict";
import { describe, test } from "vitest";
import { bodyFiles } from "./gh-body-files.mjs";
import { shellCommands } from "./shell-commands.mjs";

/**
 * The body files of a command line.
 * @param {string} command the command line
 * @returns {string[]} each body file, as typed
 */
const bodyFilesOf = (command) => bodyFiles(shellCommands(command));

describe("bodyFiles", () => {
  test("finds every body file of a gh issue or pr command", () => {
    assert.deepEqual(bodyFilesOf("gh issue edit 654 --body-file body.md"), ["body.md"]);
    assert.deepEqual(bodyFilesOf("gh pr edit 948 -F \"pr body.md\""), ["pr body.md"]);
    assert.deepEqual(bodyFilesOf("gh pr create --title x --body-file=./pr-body.md"), ["./pr-body.md"]);
    assert.deepEqual(bodyFilesOf("test -s a.md && gh issue edit 1 -F a.md; gh pr comment 2 -F b.md"), ["a.md", "b.md"]);
  });

  test("skips standard input and other gh commands", () => {
    assert.deepEqual(bodyFilesOf("gh issue comment 654 --body-file -"), []);
    assert.deepEqual(bodyFilesOf("gh api repos/owner/repo/issues/654 -F sub_issue_id=1"), []);
    assert.deepEqual(bodyFilesOf("gh issue view 654 --json body"), []);
  });

  test("skips a gh command that is only quoted text", () => {
    assert.deepEqual(bodyFilesOf("grep -n \"gh issue edit 1 --body-file x.md\" notes.md"), []);
  });
});
