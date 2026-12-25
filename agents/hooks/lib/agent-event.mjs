// @ts-check
// How each agent sends a shell command to a hook, and how the hook answers it.
//
// Claude Code and Codex send a `Bash` tool call: the command in `tool_input.command`, the folder in `cwd`. They block
// the command on exit code 2 and show the agent the text on stderr. OpenCode runs the hooks through a plugin that
// sends the same tool call. Cursor sends `beforeShellExecution`, with the command and the folder at the top level,
// and reads a JSON answer from stdout. Without valid JSON it blocks the command, so it gets an answer on every call.

import { realpathSync } from "node:fs";
import { fileURLToPath } from "node:url";

/** The agent blocks the tool call and shows stderr to its model. */
export const BLOCK_EXIT_CODE = 2;

const CURSOR_SHELL_EVENT = "beforeShellExecution";

/**
 * @typedef {object} AgentEvent what an agent sends a hook on stdin; each agent fills only some of the fields
 * @property {string} [hook_event_name] the event's name; Cursor's shell event is `beforeShellExecution`
 * @property {string} [tool_name] the tool about to run, `Bash` for a shell command
 * @property {Record<string, unknown>} [tool_input] the tool's arguments, such as `command`
 * @property {string} [command] Cursor's shell command
 * @property {string} [cwd] the folder the agent works in
 * @property {string[]} [workspace_roots] Cursor's open folders
 */

/**
 * @typedef {object} Reply what a hook writes back, and its exit code
 * @property {"stdout" | "stderr" | null} stream where the text goes, or null for no text
 * @property {string} text the text
 * @property {number} exitCode the hook's exit code
 */

/**
 * The shell command in an agent's event.
 * @param {AgentEvent} event what the agent sent
 * @returns {{ command: string, folder: string } | null} the command and the folder it starts in, or null when the
 *   event is not a shell command
 */
export function shellCall(event) {
  const [workspaceRoot] = event.workspace_roots ?? [];
  const folder = event.cwd || workspaceRoot || process.cwd();

  if (event.hook_event_name === CURSOR_SHELL_EVENT) {
    return { command: event.command ?? "", folder };
  }

  const command = event.tool_input?.command;

  return event.tool_name === "Bash" ? { command: typeof command === "string" ? command : "", folder } : null;
}

/**
 * The answer to a shell event, in the format of the agent that sent it.
 * @param {AgentEvent} event what the agent sent
 * @param {string | null} message why the command is blocked, or null to let it run
 * @returns {Reply} the answer
 */
export function shellReply(event, message) {
  if (event.hook_event_name === CURSOR_SHELL_EVENT) {
    const answer = message
      ? { permission: "deny", user_message: message, agent_message: message }
      : { permission: "allow" };

    return { stream: "stdout", text: `${JSON.stringify(answer)}\n`, exitCode: 0 };
  }

  if (!message) {
    return { stream: null, text: "", exitCode: 0 };
  }

  return { stream: "stderr", text: `${message}\n`, exitCode: BLOCK_EXIT_CODE };
}

/**
 * Reads an agent's event from stdin, asks a hook about its shell command, and answers the agent.
 * @param {(shell: { command: string, folder: string }) => string | null} blockReason the hook's reason to block a
 *   command, or null to let it run
 * @param {string} input the event, as JSON
 */
export function answerShellCall(blockReason, input) {
  /** @type {AgentEvent} */
  let event;

  try {
    event = JSON.parse(input);
  } catch {
    // When a hook can't read its input, it lets the command run, so a broken hook never stops every command. Cursor
    // still needs a JSON answer, or it blocks the command.
    event = { hook_event_name: input.includes(CURSOR_SHELL_EVENT) ? CURSOR_SHELL_EVENT : "" };
  }

  const shell = shellCall(event);
  const reply = shellReply(event, shell && blockReason(shell));

  if (reply.stream) {
    process[reply.stream].write(reply.text);
  }

  process.exitCode = reply.exitCode;
}

/**
 * Whether a module is the script node was started with, also when node was started through a link to it.
 * @param {string} moduleUrl the module's `import.meta.url`
 * @returns {boolean} true when the module runs as a hook, not imported by a test
 */
export function isRunDirectly(moduleUrl) {
  const [, scriptPath] = process.argv;

  try {
    return realpathSync(scriptPath) === realpathSync(fileURLToPath(moduleUrl));
  } catch {
    return false;
  }
}
