// @ts-check
// The prose gate: an issue or PR body with an aside between em dashes goes back to the agent once.

import assert from "node:assert/strict";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, describe, test } from "vitest";
import { asides, blockReason, bodyFile } from "./prose-gate.mjs";

describe("asides", () => {
  test("finds a sentence with an aside between em dashes", () => {
    assert.deepEqual(asides("Intro. The fix — a small one — ships today."), ["The fix — a small one — ships today."]);
  });

  test("passes a single dash", () => {
    assert.deepEqual(asides("The fix ships today — finally."), []);
  });

  test("reads no aside in a heading, a table, a fenced block or inline code", () => {
    assert.deepEqual(asides("# a — b — c\n\n| a — b — c |\n\n```\na — b — c\n```\n\nRun `a — b — c` first."), []);
  });

  test("keeps each list item apart", () => {
    assert.deepEqual(asides("- first — item\n- second — item"), []);
  });
});

describe("bodyFile", () => {
  test("finds the body file of a gh issue or pr command", () => {
    assert.equal(bodyFile("gh issue edit 838 --body-file body.md", "/repo"), join("/repo", "body.md"));
    assert.equal(bodyFile("gh pr create -F /tmp/pr.md", "/repo"), "/tmp/pr.md");
    assert.equal(bodyFile("gh pr create --body-file=body.md", "/repo"), join("/repo", "body.md"));
    assert.equal(
      bodyFile(`gh pr create --title "a b" --body-file 'my body.md'`, "/repo"),
      join("/repo", "my body.md"),
    );
  });

  test("is null for a gh command that publishes no body", () => {
    assert.equal(bodyFile("gh issue view 838 --json body", "/repo"), null);
    assert.equal(bodyFile("git commit -F message.txt", "/repo"), null);
  });
});

describe("blockReason", () => {
  const folder = mkdtempSync(join(tmpdir(), "prose-gate-"));
  const seenTextsFile = join(folder, "state", "prose-seen");

  writeFileSync(join(folder, "body.md"), "The fix — a small one — ships today.\n");
  afterAll(() => rmSync(folder, { recursive: true, force: true }));

  test("reports an aside in a body once, then lets the same text through", () => {
    const shell = { command: "gh pr create --body-file body.md", folder };

    assert.match(blockReason(shell, seenTextsFile) ?? "", /This body has an aside between dashes/);
    assert.equal(blockReason({ command: "gh pr edit 12 --body-file body.md", folder }, seenTextsFile), null);
  });

  test("lets a command through that publishes no body", () => {
    assert.equal(blockReason({ command: "gh pr view 12", folder }, seenTextsFile), null);
  });
});
