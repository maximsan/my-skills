// @ts-check
// The empty-body gate: an agent never sends an empty body file to gh, which would replace a description with
// nothing.

import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterAll, describe, test } from "vitest";
import { blockReason } from "./empty-body-gate.mjs";
import { BLOCK_EXIT_CODE } from "./lib/agent-event.mjs";

const HOOK = fileURLToPath(new URL("empty-body-gate.mjs", import.meta.url));
const folder = mkdtempSync(join(tmpdir(), "empty-body-gate-"));

writeFileSync(join(folder, "empty.md"), "\n");
writeFileSync(join(folder, "body.md"), "Closes #654.\n");

afterAll(() => rmSync(folder, { recursive: true, force: true }));

/**
 * Runs the hook as an agent does.
 * @param {object} event what the agent sends
 * @returns {import("node:child_process").SpawnSyncReturns<string>} the finished hook
 */
const runHook = (event) => spawnSync(process.execPath, [HOOK], { input: JSON.stringify(event), encoding: "utf8" });

describe("blockReason", () => {
  test("blocks an empty body file", () => {
    const command = "gh issue edit 654 --body-file empty.md";

    assert.match(blockReason({ command, folder }) ?? "", /empty\.md is empty/);
  });

  test("passes a body file with text, and a missing one, which gh refuses itself", () => {
    assert.equal(blockReason({ command: "gh issue edit 654 --body-file body.md", folder }), null);
    assert.equal(blockReason({ command: "gh issue edit 654 --body-file missing.md", folder }), null);
  });

  test("blocks a body file the same command writes, unless it checks it first", () => {
    const written = "gh issue view 654 --json body -q .body > f.md && gh issue edit 654 --body-file f.md";
    const checked = "gh issue view 654 --json body -q .body > f.md && test -s f.md && gh issue edit 654 -F f.md";

    assert.match(blockReason({ command: written, folder }) ?? "", /test -s f\.md/);
    assert.equal(blockReason({ command: checked, folder }), null);
    assert.equal(blockReason({ command: checked.replace("test -s f.md", "[ -s f.md ]"), folder }), null);
  });

  test("reads a > inside quotes as text, not as a write", () => {
    assert.equal(blockReason({ command: "echo \"> body.md\" && gh issue edit 654 --body-file body.md", folder }), null);
  });
});

describe("the hook", () => {
  test("blocks an empty body in Claude Code, Codex and OpenCode with exit code 2", () => {
    const command = "gh pr edit 948 --body-file empty.md";
    const hookRun = runHook({ tool_name: "Bash", tool_input: { command }, cwd: folder });

    assert.equal(hookRun.status, BLOCK_EXIT_CODE);
    assert.match(hookRun.stderr, /would delete the description/);
  });

  test("answers Cursor in JSON", () => {
    const cursorEvent = { hook_event_name: "beforeShellExecution", cwd: folder };
    const blocked = runHook({ ...cursorEvent, command: "gh pr edit 948 -F empty.md" });
    const allowed = runHook({ ...cursorEvent, command: "gh pr edit 948 -F body.md" });

    assert.equal(JSON.parse(blocked.stdout).permission, "deny");
    assert.equal(JSON.parse(allowed.stdout).permission, "allow");
  });
});
