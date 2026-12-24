#!/usr/bin/env node
// @ts-check
// The prose gate. Codex, Cursor and OpenCode run it before each shell command, with the command as JSON on stdin. It
// checks the body file of a `gh issue|pr create|edit|comment --body-file` command, and blocks the command when a
// sentence holds an aside between two em dashes. That is the one writing rule a script catches reliably.
//
// Claude Code doesn't run it: [Review the agent hooks](https://github.com/maximsan/my-skills/issues/15) keeps it off
// there. So the checks that read only Claude Code's tool calls were left out: the text of an AskUserQuestion, and
// Markdown written under a `docs/` folder or to a README.
//
// A finding goes back to the agent once per text: the same text sent again passes, so a wrong finding never traps
// it. The texts already reported are kept, as hashes, in state/prose-seen beside this file, which git ignores.

import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, isAbsolute, join } from "node:path";
import { fileURLToPath } from "node:url";
import { answerShellCall, isRunDirectly } from "./lib/agent-event.mjs";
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
 * Why a shell command is blocked.
 * @param {{ command: string, folder: string }} shell the command and the folder it runs in
 * @param {string} seenTextsFile the file that keeps the hashes of the texts already reported
 * @returns {string | null} the reason, or null when the command may run
 */
export function blockReason({ command, folder }, seenTextsFile) {
  const path = bodyFile(command, folder);
  const text = path && existsSync(path) ? readFileSync(path, "utf8") : "";
  const found = asides(text);

  if (found.length === 0 || !firstSight(text, seenTextsFile)) {
    return null;
  }

  return [
    "This body has an aside between dashes. Give each fact its own sentence:",
    ...found.map((sentence) => `  ${sentence.slice(0, SHOWN_CHARACTERS)}`),
    "Rewrite it, or send the same text again to keep it.",
  ].join("\n");
}

if (isRunDirectly(import.meta.url)) {
  const seenTextsFile = fileURLToPath(new URL("state/prose-seen", import.meta.url));

  answerShellCall((shell) => blockReason(shell, seenTextsFile), readFileSync(0, "utf8"));
}
