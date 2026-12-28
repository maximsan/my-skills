// @ts-check
// The zsh-equals gate: a bare word starting with = never reaches zsh, which would read it as a program's path.

import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { describe, test } from "vitest";
import { BLOCK_EXIT_CODE } from "./lib/agent-event.mjs";
import { bareEqualsWords, blockReason } from "./zsh-equals-gate.mjs";

const HOOK = fileURLToPath(new URL("zsh-equals-gate.mjs", import.meta.url));

/**
 * Runs the hook as an agent does, with a given shell.
 * @param {object} event what the agent sends
 * @param {string} userShell the shell's path
 * @returns {import("node:child_process").SpawnSyncReturns<string>} the finished hook
 */
const runHook = (event, userShell) =>
  spawnSync(process.execPath, [HOOK], {
    input: JSON.stringify(event),
    encoding: "utf8",
    env: { ...process.env, SHELL: userShell },
  });

describe("bareEqualsWords", () => {
  test("finds a bare word starting with = that zsh rejects or rewrites", () => {
    assert.deepEqual(bareEqualsWords("echo ==="), ["==="]);
    assert.deepEqual(bareEqualsWords("[ a == a ] && echo ok"), ["=="]);
    assert.deepEqual(bareEqualsWords("echo =ls"), ["=ls"]);
    assert.deepEqual(bareEqualsWords("git status;echo ===|cat"), ["==="]);
  });

  test("passes words zsh leaves alone", () => {
    assert.deepEqual(bareEqualsWords("echo ="), []);
    assert.deepEqual(bareEqualsWords(`echo "===" '===' \\===`), []);
    assert.deepEqual(bareEqualsWords("echo a==b --x==y"), []);
    assert.deepEqual(bareEqualsWords(`python3 -I -c "assert s.count(o)==1, \\"o\\""`), []);
  });

  test("skips a comment, a test in [[ ]] and arithmetic in $(( ))", () => {
    assert.deepEqual(bareEqualsWords("echo hi # ==="), []);
    assert.deepEqual(bareEqualsWords("[[ a == a ]] && echo ok"), []);
    assert.deepEqual(bareEqualsWords("echo $(( 1 == 1 ))"), []);
  });

  test("skips a heredoc body but reads the line after it", () => {
    assert.deepEqual(bareEqualsWords("cat <<'EOF'\n===\nEOF"), []);
    assert.deepEqual(bareEqualsWords("cat <<EOF\n===\nEOF\necho ==="), ["==="]);
  });
});

describe("blockReason", () => {
  test("blocks only when the shell is zsh", () => {
    assert.match(blockReason({ command: "echo ===" }, "/bin/zsh") ?? "", /Quote it: '==='/);
    assert.equal(blockReason({ command: "echo ===" }, "/bin/bash"), null);
  });
});

describe("the hook", () => {
  test("blocks with exit code 2 in Claude Code, Codex and OpenCode", () => {
    const hookRun = runHook({ tool_name: "Bash", tool_input: { command: "echo ===" } }, "/bin/zsh");

    assert.equal(hookRun.status, BLOCK_EXIT_CODE);
  });

  test("answers Cursor in JSON", () => {
    const hookRun = runHook({ hook_event_name: "beforeShellExecution", command: "echo ===", cwd: "." }, "/bin/zsh");

    assert.equal(JSON.parse(hookRun.stdout).permission, "deny");
  });
});
