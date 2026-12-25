// @ts-check

import assert from "node:assert/strict";
import { describe, test } from "vitest";
import { bodyFiles } from "./gh-body-files.mjs";

describe("bodyFiles", () => {
  test("finds every body file of a gh issue or pr command", () => {
    assert.deepEqual(bodyFiles("gh issue edit 654 --body-file body.md"), ["body.md"]);
    assert.deepEqual(bodyFiles("gh pr edit 948 -F \"pr body.md\""), ["pr body.md"]);
    assert.deepEqual(bodyFiles("gh pr create --title x --body-file=./pr-body.md"), ["./pr-body.md"]);
    assert.deepEqual(bodyFiles("test -s a.md && gh issue edit 1 -F a.md; gh pr comment 2 -F b.md"), ["a.md", "b.md"]);
  });

  test("skips standard input and other gh commands", () => {
    assert.deepEqual(bodyFiles("gh issue comment 654 --body-file -"), []);
    assert.deepEqual(bodyFiles("gh api repos/owner/repo/issues/654 -F sub_issue_id=1"), []);
    assert.deepEqual(bodyFiles("gh issue view 654 --json body"), []);
  });

  test("skips a gh command that is only quoted text", () => {
    assert.deepEqual(bodyFiles("grep -n \"gh issue edit 1 --body-file x.md\" notes.md"), []);
  });
});
