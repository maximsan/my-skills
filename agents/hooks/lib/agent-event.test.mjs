// @ts-check
// Reading a shell command from each agent's event, and answering in that agent's format.

import assert from "node:assert/strict";
import { describe, test } from "vitest";
import { BLOCK_EXIT_CODE, shellCall, shellReply } from "./agent-event.mjs";

const CURSOR_EVENT = { hook_event_name: "beforeShellExecution", command: "ls", cwd: "", workspace_roots: ["/repo"] };

describe("shellCall", () => {
  test("reads the Bash tool call of Claude Code, Codex and OpenCode's plugin", () => {
    assert.deepEqual(shellCall({ tool_name: "Bash", tool_input: { command: "ls" }, cwd: "/repo" }), {
      command: "ls",
      folder: "/repo",
    });
  });

  test("reads a Cursor shell event, falling back to its workspace root", () => {
    assert.deepEqual(shellCall(CURSOR_EVENT), { command: "ls", folder: "/repo" });
  });

  test("is null for a call that is not a shell command", () => {
    assert.equal(shellCall({ tool_name: "Edit", tool_input: {} }), null);
  });
});

describe("shellReply", () => {
  test("blocks with exit code 2 and the reason on stderr", () => {
    assert.deepEqual(shellReply({ tool_name: "Bash" }, "why"), {
      stream: "stderr",
      text: "why\n",
      exitCode: BLOCK_EXIT_CODE,
    });
  });

  test("says nothing when the command may run", () => {
    assert.deepEqual(shellReply({ tool_name: "Bash" }, null), { stream: null, text: "", exitCode: 0 });
  });

  test("answers Cursor in JSON every time, telling both the person and the agent", () => {
    assert.deepEqual(shellReply(CURSOR_EVENT, null), {
      stream: "stdout",
      text: "{\"permission\":\"allow\"}\n",
      exitCode: 0,
    });
    assert.deepEqual(JSON.parse(shellReply(CURSOR_EVENT, "why").text), {
      permission: "deny",
      user_message: "why",
      agent_message: "why",
    });
  });
});
