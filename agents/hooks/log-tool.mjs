#!/usr/bin/env node
// @ts-check
// The tool log. An agent runs it after a skill load, a helper-agent start or a call to an outside tool, which an MCP
// server provides. The call comes as JSON on stdin. The hook hands the agent a note, so the agent tells the person,
// in its next message, what was loaded, started or called.
//
// Claude Code names the calls `Skill`, `Agent` and `mcp__<server>__<tool>`. Codex names an outside tool the same way
// and reads the same answer. Codex's docs don't say what it names a helper-agent start; issue #41's test in a real
// Codex session finds out.

import { readFileSync } from "node:fs";
import { isRunDirectly } from "./lib/agent-event.mjs";

const OUTSIDE_TOOL = /^mcp__(?<server>.+?)__(?<tool>.+)$/;
const ANNOUNCE = "Announce it to the user in one short line, under twelve words:";

/**
 * The note for one tool call.
 * @param {{ tool_name?: string, tool_input?: Record<string, unknown> }} event what the agent sent
 * @returns {string | null} the note, or null for a call that needs none
 */
export function toolNote({ tool_name: toolName = "unknown", tool_input: toolInput = {} }) {
  if (toolName === "Skill") {
    return `Skill loaded: ${toolInput.skill ?? "unknown"}. ${ANNOUNCE} the name and what it is for. Nothing else.`;
  }

  if (toolName === "Agent") {
    const kind = toolInput.subagent_type ?? "general-purpose";
    const model = toolInput.model ?? "inherit";

    return `Subagent launched: ${kind} on model ${model}. ${ANNOUNCE} the agent and what it is for. Nothing else.`;
  }

  const outsideTool = toolName.match(OUTSIDE_TOOL)?.groups;

  if (outsideTool) {
    const { server, tool } = outsideTool;

    return `MCP tool called: ${server}/${tool}. ${ANNOUNCE} the tool and what it is for. Nothing else.`;
  }

  return null;
}

/**
 * The answer that hands a note to the agent after a tool call.
 * @param {string} note the note
 * @returns {string} the answer, as JSON
 */
export function noteAnswer(note) {
  return JSON.stringify({ hookSpecificOutput: { hookEventName: "PostToolUse", additionalContext: note } });
}

if (isRunDirectly(import.meta.url)) {
  const note = toolNote(JSON.parse(readFileSync(0, "utf8")));

  if (note) {
    process.stdout.write(`${noteAnswer(note)}\n`);
  }
}
