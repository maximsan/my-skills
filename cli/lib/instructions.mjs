// @ts-check
// The one instruction file: the common rules joined with one workflow file, in generated/AGENTS.md. On a Mac, Claude
// Code, Codex and OpenCode read it. Elsewhere only Claude Code does.
//
// Each agent's own place for global instructions becomes a link to it. On Windows a file link needs administrator
// rights or Developer Mode (https://code.claude.com/docs/en/memory#share-one-file-with-other-coding-tools), so
// Claude Code's CLAUDE.md there gets one line that imports it.

import { relative } from "node:path";
import { COMMAND_NAME } from "./constants.mjs";
import { displayPath, homePath, toImportLine } from "./layout.mjs";
import { hasLine } from "./text.mjs";

/** @typedef {import("./contract.mjs").Context} Context */
/** @typedef {import("./contract.mjs").CheckResult} CheckResult */
/** @typedef {import("./contract.mjs").Step} Step */

/** Windows line endings, which a rule file has in a Windows clone. */
const WINDOWS_LINE_BREAKS = /\r\n/g;

/**
 * The rule files joined into the instruction file.
 * @param {import("./layout.mjs").Layout} layout where the common rules are
 * @param {string} workflowFile the file that says how a task runs on this computer
 * @returns {string[]} their paths, common rules first
 */
const sourceFiles = (layout, workflowFile) => [layout.commonRulesFile, workflowFile];

/**
 * A rule file as the instruction file and the messages name it.
 * @param {import("./layout.mjs").Layout} layout where this repo is
 * @param {string} file the rule file
 * @returns {string} its path from the repo's top folder, e.g. "rules/common.md"
 */
const shownSource = (layout, file) => displayPath(relative(layout.repoRoot, file));

/**
 * The rule files joined into the instruction file, in words.
 * @param {import("./layout.mjs").Layout} layout where the rule files are
 * @param {string} workflowFile the workflow file joined into it
 * @returns {string} e.g. "rules/common.md and rules/workflows/github-flow.md"
 */
const describeSources = (layout, workflowFile) =>
  sourceFiles(layout, workflowFile).map((file) => shownSource(layout, file)).join(" and ");

/**
 * The first line of the instruction file. It names the files to change instead, and records which workflow is in use.
 * @param {import("./layout.mjs").Layout} layout where the rule files are
 * @param {string} workflowFile the workflow file joined into it
 * @returns {string} an HTML comment
 */
const headerLine = (layout, workflowFile) =>
  `<!-- Built by ${COMMAND_NAME} setup from ${describeSources(layout, workflowFile)}. Change those files, then run `
  + "setup again. -->";

/**
 * Whether the instruction file on this computer was joined with this workflow file, as its first line records.
 * @param {import("./layout.mjs").Layout} layout where the instruction file is
 * @param {import("./files.mjs").Files} files reads the disk
 * @param {string} workflowFile the workflow file to look for
 * @returns {boolean} true when it was
 */
export const isJoinedWith = (layout, files, workflowFile) => {
  const [firstLine] = (files.readText(layout.instructionsFile) ?? "").split("\n");

  return firstLine.includes(shownSource(layout, workflowFile));
};

/**
 * The rule file this repo should have and doesn't, as a check result.
 * @param {import("./layout.mjs").Layout} layout where the rule files are
 * @param {import("./files.mjs").Files} files reads the disk
 * @param {string} workflowFile the workflow file to join
 * @returns {CheckResult | null} the missing file and the fix, or null when both are there
 */
const missingSource = (layout, files, workflowFile) => {
  const missing = sourceFiles(layout, workflowFile).find((file) => !files.exists(file));

  return missing
    ? {
        status: "blocked",
        reason: `${displayPath(missing)} is missing from this repo`,
        fix: "Run git pull in this repo, or clone it again.",
      }
    : null;
};

/**
 * The instruction file's text, built from the rule files as they are now.
 * @param {import("./layout.mjs").Layout} layout where the rule files are
 * @param {import("./files.mjs").Files} files reads the disk
 * @param {string} workflowFile the workflow file to join
 * @returns {string} the text
 */
const joinRules = (layout, files, workflowFile) => {
  const texts = sourceFiles(layout, workflowFile).map((file) =>
    (files.readText(file) ?? "").replace(WINDOWS_LINE_BREAKS, "\n").trim());

  return `${[headerLine(layout, workflowFile), ...texts].join("\n\n")}\n`;
};

/**
 * Whether the instruction file matches the rule files.
 * @param {import("./layout.mjs").Layout} layout where the files are
 * @param {import("./files.mjs").Files} files reads the disk
 * @param {string} workflowFile the workflow file it should be joined with
 * @returns {CheckResult} done, todo, or blocked when a rule file is missing
 */
export const checkJoinedRules = (layout, files, workflowFile) => {
  const blocked = missingSource(layout, files, workflowFile);

  if (blocked) {
    return blocked;
  }

  const sources = describeSources(layout, workflowFile);
  const existing = files.readText(layout.instructionsFile);

  if (existing === joinRules(layout, files, workflowFile)) {
    return { status: "done", reason: `it matches ${sources}` };
  }

  return existing === null
    ? { status: "todo", reason: "the file doesn't exist yet", action: `join ${sources} into it` }
    : { status: "todo", reason: "a rule changed since it was built", action: `build it again from ${sources}` };
};

/**
 * Whether one agent reads the instruction file.
 * @param {Pick<Context, "layout" | "files" | "platform" | "homeDirectory">} context the run's layout, files, operating
 *   system and home folder
 * @param {import("./agent-paths.mjs").InstructionPlace} place where the agent reads its instructions
 * @returns {CheckResult} done, todo with what setup will do, or blocked when a folder is in the way
 */
export const checkInstructionPlace = ({ layout, files, platform, homeDirectory }, { path }) => {
  const shownTarget = homePath(layout.instructionsFile, homeDirectory);
  const found = files.inspectPath(path);

  if (found.kind === "directory") {
    return {
      status: "blocked",
      reason: "a folder is there, where the agent expects a file",
      fix: `Move or delete ${homePath(path, homeDirectory)}, then run setup again.`,
    };
  }

  if (found.kind === "link" && files.isSamePath(files.realPath(path) ?? found.target, layout.instructionsFile)) {
    return { status: "done", reason: `it leads to ${shownTarget}` };
  }

  if (platform === "win32") {
    const line = toImportLine(layout.instructionsFile);

    if (hasLine(files.readText(path), line, platform)) {
      return { status: "done", reason: `it imports ${shownTarget}` };
    }

    return found.kind === "missing"
      ? {
          status: "todo",
          reason: "the file doesn't exist yet",
          action: `create it, with one line that imports ${shownTarget}`,
        }
      : {
          status: "todo",
          reason: `it doesn't import ${shownTarget}`,
          action: `add one line that imports ${shownTarget}, after a backup beside it`,
        };
  }

  switch (found.kind) {
    case "missing":
      return { status: "todo", reason: "the file doesn't exist yet", action: `link it to ${shownTarget}` };
    case "link":
      return {
        status: "todo",
        reason: `it leads to ${homePath(found.target, homeDirectory)}`,
        action: `replace the link, which leads to ${homePath(found.target, homeDirectory)}, with one to ${shownTarget}`,
      };
    default:
      return {
        status: "todo",
        reason: `it's a file of its own, not a link to ${shownTarget}`,
        action: `replace the file with a link to ${shownTarget}, after a backup beside it`,
      };
  }
};

/**
 * Points one agent's instructions at the instruction file: a link, or an import line on Windows.
 * @param {Context} context the run's layout, files and operating system
 * @param {import("./agent-paths.mjs").InstructionPlace} place where the agent reads its instructions
 * @returns {string} what happened to the file that was there
 */
const pointPlaceAtRules = ({ layout, files, platform, homeDirectory }, { path }) => {
  // On Windows the line is added to the text that is there, through a link too, so that text is always backed up.
  const hasTextToKeep = platform === "win32" ? files.exists(path) : files.inspectPath(path).kind === "file";
  const backupPath = hasTextToKeep ? files.backUp(path) : null;
  const detail = backupPath ? `; the old file is at ${homePath(backupPath, homeDirectory)}` : "";

  if (platform === "win32") {
    files.writeTextAtomic(path, `${toImportLine(layout.instructionsFile)}\n${files.readText(path) ?? ""}`);

    return `import line added${detail}`;
  }

  files.createFileLink(layout.instructionsFile, path);

  return `linked${detail}`;
};

/**
 * The step that points one agent at the instruction file.
 * @param {Context} context everything the step uses
 * @param {import("./agent-paths.mjs").InstructionPlace} place where the agent reads its instructions
 * @returns {Step} the step
 */
export const instructionPlaceStep = (context, place) => ({
  title: `${place.agent}'s rules in ${homePath(place.path, context.homeDirectory)}`,
  check: () => checkInstructionPlace(context, place),
  apply: () => pointPlaceAtRules(context, place),
});

/**
 * The steps that give agents this repo's rules: build the instruction file, then point each agent at it. When a rule
 * file is missing from this repo, only that is reported: no agent should be pointed at a file that can't be built.
 * @param {Context} context everything the steps use
 * @param {string} workflowFile the workflow file to join with the common rules
 * @param {import("./agent-paths.mjs").InstructionPlace[]} places where each agent reads its instructions
 * @returns {Step[]} the steps, in order
 */
export const instructionSteps = (context, workflowFile, places) => {
  const { layout, files, homeDirectory } = context;

  /** @type {Step} */
  const join = {
    title: `Instruction file in ${homePath(layout.instructionsFile, homeDirectory)}`,
    check: () => checkJoinedRules(layout, files, workflowFile),
    apply: () => files.writeTextAtomic(layout.instructionsFile, joinRules(layout, files, workflowFile)),
  };

  if (missingSource(layout, files, workflowFile)) {
    return [join];
  }

  return [
    join,
    ...places.map((place) => instructionPlaceStep(context, place)),
  ];
};
