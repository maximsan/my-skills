#!/usr/bin/env node
// @ts-check
// The prose gate. It stops prose about to reach a person when a sentence holds an aside between two em dashes, the
// one writing rule a script catches reliably.
//
// Codex, Cursor and OpenCode run it before each shell command. For them it checks the body file of a
// `gh issue|pr create|edit|comment --body-file` command. Claude Code doesn't run it. The other checks read Claude
// Code's tool calls: the text of an AskUserQuestion, and Markdown written under a `docs/` folder or to a README (for
// an Edit, only the lines it adds).
//
// Findings go back to the agent once per text: the same text sent again passes, so a wrong finding never traps it.
// The texts already reported are kept, as hashes, in state/prose-seen beside this file, which git ignores.

import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { basename, dirname, isAbsolute, join } from "node:path";
import { fileURLToPath } from "node:url";
import { shellCall, shellReply } from "./lib/agent-event.mjs";
import { shellCommands } from "./lib/shell-commands.mjs";

const SEEN_TEXTS_KEPT = 500;
const SHOWN_CHARACTERS = 100;
const BODY_ACTIONS = new Set(["create", "edit", "comment"]);
const BODY_FILE_OPTIONS = new Set(["--body-file", "-F"]);
const FENCED_BLOCK = /^```[\s\S]*?^```/gm;
const NOT_PROSE_LINE = /^[#|>].*$/gm;
const INLINE_CODE = /`[^`]*`/g;
const BLOCK_BREAK = /\n\s*\n|\n(?=\s*(?:[-*+]|\d+\.)\s)/;
const WHITESPACE_RUN = /\s+/g;
const SENTENCE_BREAK = /(?<=[.?!])\s+/;
const ASIDE_DASH = "—";

/** Two em dashes in one sentence enclose an aside. */
const ASIDE_DASHES = 2;

/**
 * The file a gh command publishes as a body.
 * @param {string} command the shell command
 * @param {string} folder the folder the command runs in
 * @returns {string | null} the body file's path, or null when no command publishes one
 */
export function bodyFile(command, folder) {
  for (const words of shellCommands(command)) {
    const [program, group, action] = words;
    const optionAt = words.findIndex((word, index) => BODY_FILE_OPTIONS.has(word) && index + 1 < words.length);
    const isBodyCommand = program === "gh" && (group === "issue" || group === "pr") && BODY_ACTIONS.has(action);

    if (isBodyCommand && optionAt !== -1) {
      const path = words[optionAt + 1];

      return isAbsolute(path) ? path : join(folder, path);
    }
  }

  return null;
}

/**
 * Every question and option description, one paragraph each.
 * @param {{ question?: string, options?: { description?: string }[] }[]} questions AskUserQuestion's questions
 * @returns {string} the text
 */
export function questionText(questions) {
  return questions
    .flatMap((question) => [question.question, ...(question.options ?? []).map((option) => option.description)])
    .filter(Boolean)
    .join("\n\n");
}

/**
 * The lines an edit adds, each run of them its own paragraph, so the lines an edit only repeats to find its place
 * are not checked.
 * @param {string} oldText the text the edit replaces
 * @param {string} newText the text it writes
 * @returns {string} the added lines
 */
export function addedText(oldText, newText) {
  const unmatchedOldLines = new Map();

  for (const line of oldText.split("\n")) {
    unmatchedOldLines.set(line, (unmatchedOldLines.get(line) ?? 0) + 1);
  }

  /** @type {string[][]} */
  const runs = [[]];

  for (const line of newText.split("\n")) {
    const unmatched = unmatchedOldLines.get(line) ?? 0;

    if (unmatched > 0) {
      unmatchedOldLines.set(line, unmatched - 1);
      runs.push([]);
    } else {
      runs.at(-1)?.push(line);
    }
  }

  return runs
    .filter((run) => run.length > 0)
    .map((run) => run.join("\n"))
    .join("\n\n");
}

/**
 * @typedef {object} ToolInput the fields of Claude Code's tool calls this gate reads
 * @property {{ question?: string, options?: { description?: string }[] }[]} [questions] AskUserQuestion's questions
 * @property {string} [file_path] the file a Write or an Edit changes
 * @property {string} [old_string] the text an Edit replaces
 * @property {string} [new_string] the text an Edit writes
 */

/**
 * The prose a tool call is about to send or has written, with a label for it.
 * @param {import("./lib/agent-event.mjs").AgentEvent} event what the agent sent
 * @returns {{ label: string, text: string } | null} the prose, or null when the call carries none
 */
export function proseInCall(event) {
  const given = /** @type {ToolInput} */ (event.tool_input ?? {});
  const shell = shellCall(event);

  if (shell) {
    const path = bodyFile(shell.command, shell.folder);

    return path && existsSync(path) ? { label: "This body", text: readFileSync(path, "utf8") } : null;
  }

  if (event.tool_name === "AskUserQuestion") {
    return { label: "This question", text: questionText(given.questions ?? []) };
  }

  const written = given.file_path ?? "";
  const isDoc = written.includes("/docs/") || basename(written) === "README.md";

  if (!["Write", "Edit"].includes(event.tool_name ?? "") || !written.endsWith(".md") || !isDoc) {
    return null;
  }

  const label = `The text written to ${basename(written)}`;

  if (event.tool_name === "Edit") {
    return { label, text: addedText(given.old_string ?? "", given.new_string ?? "") };
  }

  return existsSync(written) ? { label, text: readFileSync(written, "utf8") } : null;
}

/**
 * Whether this is the first time a text is seen; records it.
 * @param {string} text the text
 * @param {string} seenTextsFile the file that keeps the hashes of the texts already reported
 * @returns {boolean} true the first time
 */
function firstSight(text, seenTextsFile) {
  const digest = createHash("sha256").update(text).digest("hex");

  mkdirSync(dirname(seenTextsFile), { recursive: true });

  const seenText = existsSync(seenTextsFile) ? readFileSync(seenTextsFile, "utf8") : "";
  const seen = seenText.split(WHITESPACE_RUN).filter(Boolean);

  if (seen.includes(digest)) {
    return false;
  }

  writeFileSync(seenTextsFile, `${[...seen, digest].slice(-SEEN_TEXTS_KEPT).join("\n")}\n`);

  return true;
}

/**
 * Every sentence of Markdown prose that holds an aside between em dashes. Headings, tables, quotes, fenced blocks
 * and inline code are not prose.
 * @param {string} text the Markdown
 * @returns {string[]} the sentences
 */
export function asides(text) {
  return text
    .replace(FENCED_BLOCK, "")
    .replace(NOT_PROSE_LINE, "")
    .replace(INLINE_CODE, " ")
    .split(BLOCK_BREAK)
    .flatMap((block) => block.replace(WHITESPACE_RUN, " ").trim().split(SENTENCE_BREAK))
    .filter((sentence) => sentence.split(ASIDE_DASH).length - 1 >= ASIDE_DASHES);
}

/**
 * The message for a blocked call.
 * @param {import("./lib/agent-event.mjs").AgentEvent} event what the agent sent
 * @param {string} seenTextsFile the file that keeps the hashes of the texts already reported
 * @returns {string | null} the message, or null when the call may go ahead
 */
export function blockMessage(event, seenTextsFile) {
  const prose = proseInCall(event);

  if (!prose?.text) {
    return null;
  }

  const found = asides(prose.text);

  if (found.length === 0 || !firstSight(prose.text, seenTextsFile)) {
    return null;
  }

  const isFileWrite = ["Write", "Edit"].includes(event.tool_name ?? "");
  const keep = isFileWrite ? "leave the file as it is" : "send the same text again";

  return [
    `${prose.label} has an aside between dashes. Give each fact its own sentence:`,
    ...found.map((sentence) => `  ${sentence.slice(0, SHOWN_CHARACTERS)}`),
    `Rewrite it, or ${keep} to keep it.`,
  ].join("\n");
}

const [, scriptPath] = process.argv;

if (scriptPath === fileURLToPath(import.meta.url)) {
  const event = JSON.parse(readFileSync(0, "utf8"));
  const seenTextsFile = fileURLToPath(new URL("state/prose-seen", import.meta.url));
  const reply = shellReply(event, blockMessage(event, seenTextsFile));

  if (reply.stream) {
    process[reply.stream].write(reply.text);
  }

  process.exitCode = reply.exitCode;
}
