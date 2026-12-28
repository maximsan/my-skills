// @ts-check
// The git-add gate: an agent stages its own files by path, never every change in the tree.

import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync, symlinkSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterAll, describe, test } from "vitest";
import { sweepingAdds } from "./git-add-gate.mjs";
import { BLOCK_EXIT_CODE } from "./lib/agent-event.mjs";

const HOOK = fileURLToPath(new URL("git-add-gate.mjs", import.meta.url));

/**
 * Runs the hook as an agent does.
 * @param {object} event what the agent sends
 * @returns {import("node:child_process").SpawnSyncReturns<string>} the finished hook
 */
const runHook = (event) => spawnSync(process.execPath, [HOOK], { input: JSON.stringify(event), encoding: "utf8" });

describe("sweepingAdds", () => {
  test("finds a git add that stages everything", () => {
    assert.deepEqual(sweepingAdds("git add -A"), ["git add -A"]);
    assert.deepEqual(sweepingAdds("git add --all"), ["git add --all"]);
    assert.deepEqual(sweepingAdds("git add ."), ["git add ."]);
    assert.deepEqual(sweepingAdds("git add -A lib test docs analysis_options.yaml"), [
      "git add -A lib test docs analysis_options.yaml",
    ]);
    assert.deepEqual(sweepingAdds("git -C ../repo add -Av"), ["git -C ../repo add -Av"]);
    assert.deepEqual(sweepingAdds("git status --short && git add -A && git commit -q"), ["git add -A"]);
    assert.deepEqual(sweepingAdds("env X=1 git add -A"), ["git add -A"]);
    assert.deepEqual(sweepingAdds("sudo git add ."), ["git add ."]);
    assert.deepEqual(sweepingAdds("git -C $(pwd) add -A"), ["git -C $(pwd) add -A"]);
  });

  test("passes a git add that names its paths", () => {
    assert.deepEqual(sweepingAdds("git add lib/app/app_router.dart docs/CHANGELOG.md"), []);
    assert.deepEqual(sweepingAdds("git add -p lib/app/app.dart"), []);
    assert.deepEqual(sweepingAdds("git add ./lib/app/app.dart"), []);
  });

  test("passes commands that only mention git add", () => {
    assert.deepEqual(sweepingAdds("git log --oneline -1"), []);
    assert.deepEqual(sweepingAdds("grep -n \"git add -A\" CLAUDE.md"), []);
    assert.deepEqual(sweepingAdds("echo git-add -A"), []);
    assert.deepEqual(sweepingAdds(String.raw`grep -n "x\|git add -A" CLAUDE.md`), []);
  });
});

describe("the hook", () => {
  test("blocks a sweep in Claude Code, Codex and OpenCode with exit code 2", () => {
    const hookRun = runHook({ tool_name: "Bash", tool_input: { command: "git add -A" }, cwd: "." });

    assert.equal(hookRun.status, BLOCK_EXIT_CODE);
    assert.match(hookRun.stderr, /stage each file that is yours by its path/);
  });

  test("answers Cursor in JSON", () => {
    const blocked = runHook({ hook_event_name: "beforeShellExecution", command: "git add .", cwd: "." });
    const allowed = runHook({ hook_event_name: "beforeShellExecution", command: "git add README.md", cwd: "." });

    assert.equal(JSON.parse(blocked.stdout).permission, "deny");
    assert.equal(JSON.parse(allowed.stdout).permission, "allow");
  });

  test("ignores a tool call that is not a shell command", () => {
    assert.equal(runHook({ tool_name: "Edit", tool_input: {} }).status, 0);
  });
});

describe("the hook, started in other ways", () => {
  const root = mkdtempSync(join(tmpdir(), "git-add-gate-"));
  const linkedFolder = join(root, "hooks");

  // A junction needs no administrator rights on Windows; elsewhere the type is ignored.
  symlinkSync(dirname(HOOK), linkedFolder, "junction");
  afterAll(() => rmSync(root, { recursive: true, force: true }));

  test("still blocks when node is started through a link to the hooks folder", () => {
    const hookRun = spawnSync(process.execPath, [join(linkedFolder, "git-add-gate.mjs")], {
      input: JSON.stringify({ tool_name: "Bash", tool_input: { command: "git add -A" }, cwd: "." }),
      encoding: "utf8",
    });

    assert.equal(hookRun.status, BLOCK_EXIT_CODE);
  });

  test("lets the command run on input it can't read, and still answers Cursor in JSON", () => {
    const brokenCursorEvent = "{\"hook_event_name\":\"beforeShellExecution\",";
    const hookRun = spawnSync(process.execPath, [HOOK], { input: brokenCursorEvent, encoding: "utf8" });

    assert.equal(hookRun.status, 0);
    assert.equal(JSON.parse(hookRun.stdout).permission, "allow");
  });
});
