// @ts-check
// The task flow's functions that decide things. They take plain data and return plain data, so no folders are needed.

import assert from "node:assert/strict";
import { describe, test } from "vitest";
import {
  NOTES_MARKER,
  commandsFromScripts,
  importTargets,
  insertImportLines,
  leftoverPlaceholders,
  missingImportLines,
  renderNotes,
} from "../lib/app-notes.mjs";
import { describeImportAnswers, hasUnknownAnswers, readImportAnswers } from "../lib/claude-approvals.mjs";
import { EXCLUDE_COMMENT, missingExcludeLines, withExcludeLines } from "../lib/exclude-lines.mjs";
import { hasLine } from "../../../cli/lib/text.mjs";
import { describeProgress } from "../lib/projects-folder.mjs";
import { detectStacks, labelFromHeading } from "../lib/stacks.mjs";

/**
 * App facts for a plain app called web-shop, with some of them changed.
 * @param {Partial<import("../lib/apps.mjs").AppFacts>} overrides the facts that differ
 * @returns {import("../lib/apps.mjs").AppFacts} the full set of facts
 */
const facts = (overrides) => ({
  name: "web-shop",
  directory: "/projects/web-shop",
  rootFileNames: [],
  dependencyNames: [],
  scripts: {},
  webpackConfigs: [],
  projectClaudeMdText: null,
  projectInstructionFiles: [],
  hasAgentsFile: false,
  notesText: null,
  ...overrides,
});

const STACKS = ["microfrontend", "react", "typescript"].map((name) => ({
  name,
  label: name,
  file: `/rules/${name}.md`,
}));
const detectedNames = (/** @type {import("../lib/apps.mjs").AppFacts} */ appFacts) =>
  detectStacks(STACKS, appFacts)
    .filter((stack) => stack.reason)
    .map((stack) => stack.name);

describe("stack detection", () => {
  test("a React + TypeScript app gets both, with the reason for each", () => {
    const appFacts = facts({ dependencyNames: ["react", "typescript"] });

    assert.deepEqual(detectedNames(appFacts), ["react", "typescript"]);
    assert.equal(detectStacks(STACKS, appFacts)[1].reason, "react in package.json");
  });

  test("tsconfig.json alone means TypeScript", () => {
    assert.deepEqual(detectedNames(facts({ rootFileNames: ["tsconfig.json"] })), ["typescript"]);
  });

  test("webpack's built-in ModuleFederationPlugin means microfrontend, with no extra package", () => {
    const webpackConfigs = [{ name: "webpack.config.js", text: "new ModuleFederationPlugin({ name: 'shell' })" }];

    assert.deepEqual(detectedNames(facts({ webpackConfigs })), ["microfrontend"]);
  });

  test("a plain Java app gets nothing", () => {
    assert.deepEqual(detectedNames(facts({ rootFileNames: ["pom.xml"] })), []);
  });

  test("a stack file with no detector is offered, unticked", () => {
    const withUnknown = [...STACKS, { name: "java", label: "Java", file: "/rules/java.md" }];

    assert.equal(detectStacks(withUnknown, facts({})).find((stack) => stack.name === "java")?.reason, null);
  });

  test("the label comes from the file's heading", () => {
    assert.equal(labelFromHeading("<!-- x -->\n\n# TypeScript conventions\n", "typescript"), "TypeScript");
  });
});

describe("app notes", () => {
  const template = [
    NOTES_MARKER,
    "# <Project name>",
    "## Rules for this app",
    "",
    "<stack rules>",
    "",
    "## Commands",
    "",
    "```",
    "<build>",
    "<run one test>       the command that saves the most time",
    "<lint>               e.g. npx eslint .",
    "```",
    "- <folder> — <what's in it>",
    "",
  ].join("\n");

  test("fills the name, the rules and the commands it can, and leaves the rest for you", () => {
    const commands = commandsFromScripts({ build: "vite build", lint: "eslint ." }, "npm");
    const notes = renderNotes(template, {
      projectName: "web-shop",
      importLines: ["@/rules/react.md"],
      commands,
      commandsLiveInProjectFile: false,
    });

    assert.match(notes, /^# web-shop$/m);
    assert.match(notes, /^@\/rules\/react\.md$/m);
    assert.match(notes, /^npm run build$/m);
    assert.match(notes, /^npm run lint$/m, "the e.g. hint goes with the placeholder");
    assert.deepEqual(leftoverPlaceholders(notes, template), ["<run one test>", "<folder>", "<what's in it>"]);
  });

  test("points at the project's CLAUDE.md when it already lists commands", () => {
    const notes = renderNotes(template, {
      projectName: "x",
      importLines: [],
      commands: new Map(),
      commandsLiveInProjectFile: true,
    });

    assert.match(notes, /See the project's own `CLAUDE.md`\./);
    assert.doesNotMatch(notes, /<build>/);
  });

  test("uses the app's package manager", () => {
    assert.equal(commandsFromScripts({ test: "vitest" }, "pnpm").get("<run all tests>"), "pnpm test");
  });

  test("adds only missing rule lines, under the rules heading, and keeps CRLF line endings", () => {
    const existing = `${NOTES_MARKER}\r\n## Rules for this app\r\n\r\n@/rules/react.md\r\n\r\nMy own notes.\r\n`;
    const missing = missingImportLines(existing, ["@/rules/react.md", "@/rules/typescript.md"], "linux");

    assert.deepEqual(missing, ["@/rules/typescript.md"]);

    const updated = insertImportLines(existing, missing);

    assert.ok(updated.includes("@/rules/typescript.md\r\n@/rules/react.md\r\n"));
    assert.ok(updated.includes("My own notes."));
    assert.doesNotMatch(updated.replace(/\r\n/g, ""), /\n/, "no bare LF was introduced");
  });

  test("a path holding $& or $` goes under the rules heading exactly as written", () => {
    const line = "@/Users/a$&b/projects/this-repo/rules/react.md";
    const updated = insertImportLines(`${NOTES_MARKER}\n## Rules for this app\n\n## Commands\n`, [line]);

    assert.equal(updated, `${NOTES_MARKER}\n## Rules for this app\n\n${line}\n## Commands\n`);
  });

  test("a notes file someone else wrote gets our marker and the lines at the top, and keeps everything else", () => {
    const updated = insertImportLines("My notes.\n", ["@/rules/react.md"]);

    assert.equal(updated, `${NOTES_MARKER}\n@/rules/react.md\n\nMy notes.\n`);
  });

  test("imports inside code fences don't count, as Claude skips them", () => {
    assert.deepEqual(importTargets("@a.md\n```\n@b.md\n```\n  @c.md\n"), ["a.md", "c.md"]);
  });

  test("an import path is read to the end of its line, so a space doesn't cut it short", () => {
    assert.deepEqual(importTargets("@C:/Users/Jo Smith/projects/this-repo/rules/common.md  \n"), [
      "C:/Users/Jo Smith/projects/this-repo/rules/common.md",
    ]);
  });

  test("a project name with $ in it goes into the notes as it is", () => {
    const notes = renderNotes(template, {
      projectName: "shop-$&-$1",
      importLines: [],
      commands: new Map(),
      commandsLiveInProjectFile: false,
    });

    assert.match(notes, /^# shop-\$&-\$1$/m);
  });

  test("on Windows, a rule line that differs only in case is already there, and isn't added twice", () => {
    const existing = `${NOTES_MARKER}\n@c:/users/me/projects/this-repo/rules/react.md\n`;
    const line = "@C:/Users/me/projects/this-repo/rules/react.md";

    assert.deepEqual(missingImportLines(existing, [line], "win32"), []);
    assert.deepEqual(missingImportLines(existing, [line], "linux"), [line]);
    assert.equal(hasLine(existing, line, "win32"), true);
    assert.equal(hasLine(existing, line, "linux"), false);
  });
});

describe("Claude Code's import question", () => {
  const FOLDERS = [
    { name: "one-app", path: "C:\\Users\\me\\projects\\one-app" },
    { name: "web-shop", path: "C:\\Users\\me\\projects\\one-app\\web-shop" },
    { name: "admin", path: "C:\\Users\\me\\projects\\one-app\\admin" },
  ];

  /**
   * Claude Code's state file with these entries under "projects".
   * @param {Record<string, unknown>} projects the entries, by folder path
   * @returns {string} the file's text
   */
  const stateFile = (projects) => JSON.stringify({ numStartups: 3, projects });

  const readFrom = (/** @type {Record<string, unknown>} */ projects) =>
    readImportAnswers(stateFile(projects), FOLDERS, "win32");

  const answered = (/** @type {boolean} */ approved, /** @type {boolean} */ shown) => ({
    hasClaudeMdExternalIncludesApproved: approved,
    hasClaudeMdExternalIncludesWarningShown: shown,
  });

  test("Yes, No and never asked are read from each folder's entry, whatever its slashes and case", () => {
    const text = stateFile({
      "c:/users/me/projects/one-app/web-shop": answered(true, true),
      "C:/Users/me/projects/one-app/admin/": answered(false, true),
    });

    assert.deepEqual(readImportAnswers(text, FOLDERS, "win32"), {
      kind: "read",
      answers: [
        { name: "one-app", answer: "not-asked" },
        { name: "web-shop", answer: "yes" },
        { name: "admin", answer: "no" },
      ],
    });
  });

  test("a No blocks, names the folder, and says how to get the question back", () => {
    const answers = readFrom({ "C:/Users/me/projects/one-app/admin": answered(false, true) });
    const result = describeImportAnswers(answers, "~/.claude.json");

    assert.equal(result.status, "blocked");
    assert.match(result.reason ?? "", /you chose No in admin/);
    assert.match(result.fix ?? "", /set "hasClaudeMdExternalIncludesApproved" and .* to false/);
  });

  test("folders never asked are normal, and only counted", () => {
    const answers = readFrom({ "C:/Users/me/projects/one-app/web-shop": answered(true, true) });

    assert.deepEqual(describeImportAnswers(answers, "~/.claude.json"), {
      status: "done",
      reason: "allowed in 1 folder; not asked in 2 folders",
    });
  });

  test("a missing or unexpected file means can't tell, never a failure", () => {
    for (const text of [null, "not json", JSON.stringify({ other: {} })]) {
      const answers = readImportAnswers(text, FOLDERS, "win32");

      assert.equal(describeImportAnswers(answers, "~/.claude.json").status, "skipped", String(text));
      assert.equal(hasUnknownAnswers(answers), true);
    }

    const odd = readFrom({ "C:/Users/me/projects/one-app": { other: 1 } });

    assert.equal(describeImportAnswers(odd, "~/.claude.json").status, "skipped");
    assert.equal(hasUnknownAnswers(odd), true);
  });
});

describe("exclude lines", () => {
  test("adds only what's missing, under the comment, and keeps existing lines", () => {
    const existing = "# git's own comment\n*.log\ndocs/ai/\n";
    const wanted = ["CLAUDE.local.md", "docs/ai/", "investigations/"];
    const missing = missingExcludeLines(existing, wanted);

    assert.deepEqual(missing, ["CLAUDE.local.md", "investigations/"]);

    const updated = withExcludeLines(existing, missing);

    assert.ok(updated.startsWith(existing));
    assert.ok(updated.endsWith(`\n${EXCLUDE_COMMENT}\nCLAUDE.local.md\ninvestigations/\n`));
    assert.deepEqual(missingExcludeLines(updated, wanted), []);
  });

  test("a file with an older wording of our comment doesn't get a second one", () => {
    const older
      = "# added by claude-rules: keeps your personal Claude notes out of commits. "
        + "Like .gitignore, but only for this clone. See prompts/v2/SETUP.md\nCLAUDE.local.md\n";

    assert.equal(withExcludeLines(older, ["investigations/"]), `${older}investigations/\n`);
  });

  test("a file with no trailing newline still gets clean lines", () => {
    assert.equal(withExcludeLines("*.log", ["CLAUDE.local.md"]), `*.log\n\n${EXCLUDE_COMMENT}\nCLAUDE.local.md\n`);
  });
});

describe("the menu's status line", () => {
  test("the default is always the obvious next command", () => {
    const progress = { isOn: true, isSetUp: true, appCount: 3, addedAppCount: 0 };

    assert.equal(describeProgress({ ...progress, isSetUp: false }).nextCommand, "setup");
    assert.equal(describeProgress(progress).nextCommand, "add-app");
    assert.equal(describeProgress({ ...progress, addedAppCount: 1 }).nextCommand, "new-task");
  });

  test("while the task flow is off, it says so and suggests nothing", () => {
    const status = describeProgress({ isOn: false, isSetUp: false, appCount: 3, addedAppCount: 0 });

    assert.match(status.status, /the task flow is off/);
    assert.equal(status.nextCommand, undefined);
  });
});
