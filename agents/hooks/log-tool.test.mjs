// @ts-check
// The tool log: after a skill load, a helper-agent start or an outside tool call, the agent is told to announce it.

import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { describe, test } from "vitest";
import { toolNote } from "./log-tool.mjs";

const HOOK = fileURLToPath(new URL("log-tool.mjs", import.meta.url));

/**
 * Runs the hook as an agent does.
 * @param {object} event what the agent sends
 * @returns {import("node:child_process").SpawnSyncReturns<string>} the finished hook
 */
const runHook = (event) => spawnSync(process.execPath, [HOOK], { input: JSON.stringify(event), encoding: "utf8" });

describe("toolNote", () => {
  test("names a loaded skill", () => {
    assert.match(toolNote({ tool_name: "Skill", tool_input: { skill: "tdd" } }) ?? "", /^Skill loaded: tdd\. Announce/);
  });

  test("names a helper agent and its model", () => {
    const note = toolNote({ tool_name: "Agent", tool_input: { subagent_type: "web-fetch" } }) ?? "";

    assert.match(note, /^Subagent launched: web-fetch on model inherit\./);
  });

  test("names an outside tool's server and tool", () => {
    const note = toolNote({ tool_name: "mcp__claude-artifacts__read_artifact" }) ?? "";

    assert.match(note, /^MCP tool called: claude-artifacts\/read_artifact\./);
  });

  test("gives no note for any other tool", () => {
    assert.equal(toolNote({ tool_name: "Bash", tool_input: { command: "ls" } }), null);
  });
});

describe("the hook", () => {
  test("hands the note to the agent as context after the tool call", () => {
    const hookRun = runHook({ tool_name: "mcp__easel__chart", tool_input: {} });

    assert.deepEqual(JSON.parse(hookRun.stdout), {
      hookSpecificOutput: {
        hookEventName: "PostToolUse",
        additionalContext:
          "MCP tool called: easel/chart. Announce it to the user in one short line, under twelve words: the tool and "
          + "what it is for. Nothing else.",
      },
    });
  });

  test("prints nothing for any other tool", () => {
    assert.equal(runHook({ tool_name: "Read", tool_input: {} }).stdout, "");
  });
});
