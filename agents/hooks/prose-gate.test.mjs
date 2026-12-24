// @ts-check
// The prose gate: a body or doc with an aside between em dashes goes back to the agent once.

import assert from "node:assert/strict";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, describe, test } from "vitest";
import { addedText, asides, blockMessage, bodyFile, proseInCall, questionText } from "./prose-gate.mjs";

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

describe("questionText", () => {
  test("puts each question and option description in its own paragraph", () => {
    const questions = [{ question: "Which?", options: [{ label: "A", description: "First." }, { label: "B" }] }];

    assert.equal(questionText(questions), "Which?\n\nFirst.");
  });
});

describe("addedText", () => {
  test("keeps only the lines the edit adds", () => {
    const anchor = "Each also takes `--source DIR --out DIR`, which is how the tests run it";

    assert.equal(addedText(anchor, `${anchor}\nA new line.`), "A new line.");
  });

  test("puts each run of added lines in its own paragraph", () => {
    assert.equal(addedText("kept", "one\nkept\ntwo"), "one\n\ntwo");
  });

  test("counts a repeated line once for each time the old text has it", () => {
    assert.equal(addedText("same", "same\nsame"), "same");
  });
});

describe("proseInCall", () => {
  test("checks only what an Edit under docs/ adds", () => {
    const event = {
      tool_name: "Edit",
      tool_input: {
        file_path: "/repo/docs/content-pipeline.md",
        old_string: "Old DIR line.",
        new_string: "Old DIR line.\nNew line.",
      },
    };

    assert.deepEqual(proseInCall(event), { label: "The text written to content-pipeline.md", text: "New line." });
  });

  test("reads a README, and ignores other Markdown outside docs/ and files that are not Markdown", () => {
    /**
     * An Edit that adds one line to a file.
     * @param {string} filePath the file
     * @returns {object} Claude Code's event for it
     */
    const edit = (filePath) => ({
      tool_name: "Edit",
      tool_input: { file_path: filePath, old_string: "", new_string: "x" },
    });

    assert.equal(proseInCall(edit("/repo/README.md"))?.text, "x");
    assert.equal(proseInCall(edit("/repo/notes.md")), null);
    assert.equal(proseInCall(edit("/repo/docs/tool.dart")), null);
  });
});

describe("blockMessage, for a body sent by a shell command", () => {
  const folder = mkdtempSync(join(tmpdir(), "prose-gate-"));
  const seenTextsFile = join(folder, "state", "prose-seen");

  writeFileSync(join(folder, "body.md"), "The fix — a small one — ships today.\n");
  afterAll(() => rmSync(folder, { recursive: true, force: true }));

  test("reports an aside once, in Codex's and in Cursor's event, then lets the same text through", () => {
    const codexCall = { tool_name: "Bash", tool_input: { command: "gh pr create --body-file body.md" }, cwd: folder };
    const cursorCall = {
      hook_event_name: "beforeShellExecution",
      command: "gh pr edit 12 --body-file body.md",
      cwd: folder,
    };

    assert.match(blockMessage(codexCall, seenTextsFile) ?? "", /This body has an aside between dashes/);
    assert.equal(blockMessage(cursorCall, seenTextsFile), null);
  });
});
