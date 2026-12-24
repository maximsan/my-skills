// @ts-check
// The task flow's paths stay in task-flow/, so the core and machine setup describe only what every machine uses. The
// glossary's own task flow section is the one place outside it that may name them, and the only place in the glossary
// that may name the repo's old name or a Windows path.

import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "vitest";
import { REAL_REPO_ROOT } from "./helpers.mjs";

/**
 * The paths only the task flow reads or writes when it runs: the projects folder's CLAUDE.md and skills folder, the
 * task folders, its rules file, its templates, and its skills, shared skill files and rework.
 */
const WORKFLOW_PATH = new RegExp(
  [
    String.raw`projects[/\\]CLAUDE\.md`,
    String.raw`projects[/\\]\.claude`,
    String.raw`investigations[/\\]`,
    String.raw`task-flow\.md`,
    String.raw`task-flow/(rules|templates|skills)\b`,
    String.raw`\btemplates/`,
    String.raw`\.md\.template`,
    String.raw`skills/(shared|rework|task-)`,
  ].join("|"),
);

/**
 * Files outside task-flow/ that may name a workflow path:
 * - the debug skill, which names the paths the task flow's ledger needs;
 * - the TypeScript rules, which link the TypeScript setup guide, kept with the task flow's templates;
 * - the glossary, whose task flow section may (checked on its own below);
 * - this test, which lists them;
 * - the changelog and legacy/, which record the past. Whether they count is an open question in the ticket.
 * Changesets are allowed too, as entries waiting to go into the changelog.
 */
const ALLOWED = new Set([
  "skills/debug/SKILL.md",
  "rules/typescript.md",
  "docs/GLOSSARY.md",
  "cli/test/task-flow-paths.test.mjs",
  "CHANGELOG.md",
]);

/** The glossary's own section for the task flow, from its heading to the next one. */
const TASK_FLOW_SECTION = /^## The task flow$[\s\S]*?(?=^## |(?![\s\S]))/m;

/** The repo's old name, or a Windows path such as `C:\Users` or `docs\ai\`. */
const OLD_NAME_OR_WINDOWS_PATH = /\bprompts\b|[A-Za-z0-9.%>]\\[A-Za-z0-9.<]/;

/**
 * The repo's tracked text files outside task-flow/, with forward slashes.
 * @returns {string[]} the files' paths from the repo's top folder
 */
const filesOutsideTaskFlow = () =>
  execFileSync("git", ["ls-files"], { cwd: REAL_REPO_ROOT, encoding: "utf8" })
    .split("\n")
    .filter((path) => path && !path.startsWith("task-flow/") && !path.startsWith("legacy/"))
    .filter((path) => /\.(md|mjs|json|yml|template)$/.test(path) && path !== "pnpm-lock.yaml");

test("no file outside task-flow/ names a workflow path, apart from the allowed ones", () => {
  const offenders = filesOutsideTaskFlow()
    .filter((path) => !ALLOWED.has(path) && !/^\.changeset\/.*\.md$/.test(path))
    .flatMap((path) =>
      readFileSync(join(REAL_REPO_ROOT, path), "utf8")
        .split(/\r?\n/)
        .map((line, index) => ({ line, number: index + 1 }))
        .filter(({ line }) => WORKFLOW_PATH.test(line))
        .map(({ line, number }) => `${path}:${number}: ${line.trim()}`));

  assert.deepEqual(offenders, []);
});

test("outside its task flow section, the glossary names no workflow path, no old repo name and no Windows path", () => {
  const glossary = readFileSync(join(REAL_REPO_ROOT, "docs", "GLOSSARY.md"), "utf8");

  assert.match(glossary, TASK_FLOW_SECTION, "the glossary has a task flow section");

  const offenders = glossary
    .replace(TASK_FLOW_SECTION, "")
    .split(/\r?\n/)
    .filter((line) => WORKFLOW_PATH.test(line) || OLD_NAME_OR_WINDOWS_PATH.test(line));

  assert.deepEqual(offenders, []);
});
