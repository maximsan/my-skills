// @ts-check
// `doctor` against a throwaway projects folder: it reports, and never changes anything.

import assert from "node:assert/strict";
import { appendFileSync, mkdirSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, beforeEach, test } from "vitest";
import { addApp } from "../commands/add-app.mjs";
import { doctor } from "../../../cli/machine-setup/doctor.mjs";
import { setup } from "../../../cli/machine-setup/setup.mjs";
import { EXIT_CODES } from "../../../cli/lib/errors.mjs";
import { runCommand } from "../../../cli/lib/runner.mjs";
import { toImportLine } from "../../../cli/lib/layout.mjs";
import { makeApp, makeContext, makeSandbox, runGit, snapshotFolder } from "../../../cli/test/helpers.mjs";
import { TURN_ON_TASK_FLOW } from "./answers.mjs";

/** @type {import("../../../cli/test/helpers.mjs").Sandbox} */
let sandbox;

beforeEach(() => {
  // With the CLI copied, the bug-fix reminder's script exists, so doctor can run it.
  sandbox = makeSandbox({ withCli: true });
});
afterEach(() => sandbox.cleanUp());

const runDoctor = async () => {
  const { context, ui } = makeContext(sandbox);
  const exitCode = await runCommand(doctor, context);

  return { exitCode, output: ui.text() };
};

/**
 * Sets up the computer and one app the normal way.
 * @param {{ files?: Record<string, string>, commit?: string[] }} [appOptions] extra files for the app, and which to
 *   commit
 * @returns {Promise<string>} the app's folder
 */
const setUpEverything = async (appOptions = {}) => {
  const directory = makeApp(sandbox, "web-shop", { packageJson: { dependencies: { react: "^18" } }, ...appOptions });

  await runCommand(setup, makeContext(sandbox, { answers: TURN_ON_TASK_FLOW }).context);
  await runCommand(addApp, makeContext(sandbox, { args: ["web-shop"], options: { yes: true } }).context);

  return directory;
};

/** The task flow on with nothing else in place, as a line from an older setup in projects/CLAUDE.md leaves it. */
const turnOnOnly = () => {
  writeFileSync(sandbox.layout.projectsClaudeFile, `${toImportLine(sandbox.layout.taskFlowRulesFile)}\n`);
};

test("while the task flow is off, doctor checks the tools, says it's off, and finds no task flow problem", async () => {
  const { exitCode, output } = await runDoctor();

  assert.notEqual(exitCode, EXIT_CODES.FAILED, output);
  assert.match(output, /^Check everything works\n {2}Changes nothing\.\n\nLooking around/m, "a one-line header");
  assert.match(output, /The task flow is off\./);
  assert.match(output, /Task flow — skipped: it's off, so nothing of it is checked/);
  assert.doesNotMatch(output, /Shared rules|Skill links|Bug-fix reminder|Apps/);
});

test("with the task flow on and nothing else in place, everything that's missing is a problem with a fix", async () => {
  turnOnOnly();

  const { exitCode, output } = await runDoctor();

  assert.equal(exitCode, EXIT_CODES.FAILED);
  assert.match(output, /✖ Shared rules in ~\/\.claude\/CLAUDE\.md — not set up: the file doesn't exist yet/);
  assert.match(output, /Fix: Run claude-rules setup\./);
  assert.match(output, /✖ Skill links in .* — not set up/);
  assert.match(output, /✖ Apps — not set up: no app is set up yet/);
  assert.match(output, /Fix the ✖ lines above, then run the same command again\./);
});

test("the bug-fix reminder is missing before setup, with setup as the fix, and OK after it", async () => {
  turnOnOnly();

  const before = await runDoctor();

  assert.match(before.output, /Bug-fix reminder in .*\/\.claude\/settings\.json — not set up: add the reminder/);
  assert.match(before.output, /Fix: Run claude-rules setup\./);

  rmSync(sandbox.layout.projectsClaudeFile);
  await setUpEverything();

  const after = await runDoctor();

  assert.match(
    after.output,
    /✔ Bug-fix reminder in .* — the reminder runs on each message, .*; a test message got the reminder/,
  );
});

test("a reminder entry that is right but can't run is a problem, with where to see its error", async () => {
  // As on a managed Windows environment: the settings entry checked out, while the hook failed on every message.
  sandbox.cleanUp();
  sandbox = makeSandbox();
  await setUpEverything();

  const { exitCode, output } = await runDoctor();

  assert.equal(exitCode, EXIT_CODES.FAILED, output);
  assert.match(output, /✖ Bug-fix reminder .* — problem: the entry is right, but running it, it failed: /);
  assert.match(output, /it failed: Error: Cannot find module/, "the error's own line, not where Node threw it");
  assert.match(output, /Fix: Start Claude with claude --debug, send a message, and look for UserPromptSubmit/);
});

test("after setup and add-app, the app is kept out of git, and its unfilled notes are left to Claude", async () => {
  await setUpEverything();

  const { exitCode, output } = await runDoctor();

  assert.match(output, /✔ Shared rules in .* — the common rules and the task flow's rules are there/);
  assert.match(output, /✔ App web-shop — kept out of git: CLAUDE\.local\.md, docs\/ai\/, the skill links/);
  assert.match(output, /Claude fills in the rest of CLAUDE\.local\.md on its first task here/);
  assert.doesNotMatch(output, /App web-shop — worth a look/, "unfilled notes aren't a warning");
  assert.notEqual(exitCode, EXIT_CODES.FAILED);
});

test("an app whose exclude lines were removed is not set up, with add-app as the fix", async () => {
  const directory = await setUpEverything();

  writeFileSync(join(directory, ".git", "info", "exclude"), "");

  const { exitCode, output } = await runDoctor();

  assert.equal(exitCode, EXIT_CODES.FAILED);
  assert.match(
    output,
    new RegExp(
      String.raw`✖ App web-shop — not set up: add CLAUDE\.local\.md, docs/ai/, `
      + String.raw`the skill links in \.claude/skills/ to \.git/info/exclude`,
    ),
  );
  assert.match(output, /Fix: Run claude-rules add-app web-shop/);
});

test("a skill added to this repo after add-app leaves the app not set up, with add-app as the fix", async () => {
  await setUpEverything();
  mkdirSync(join(sandbox.layout.skillsSource, "brand-new"));
  writeFileSync(join(sandbox.layout.skillsSource, "brand-new", "SKILL.md"), "---\nname: brand-new\n---\n");

  const { exitCode, output } = await runDoctor();

  assert.equal(exitCode, EXIT_CODES.FAILED);
  assert.match(output, /✖ App web-shop — not set up/);
  assert.match(output, /· link 1 skill/);
  assert.match(output, /Fix: Run claude-rules add-app web-shop/);
});

test("an app whose docs/ai is committed in the app's repo is fine, the same way add-app sees it", async () => {
  await setUpEverything({ files: { "docs/ai/NOTES.md": "Committed.\n" }, commit: ["docs/ai/NOTES.md"] });

  const { output } = await runDoctor();

  assert.match(output, /App web-shop — kept out of git: CLAUDE\.local\.md, the skill links/);
  assert.match(output, /docs\/ai\/ is committed in the app's repo — left alone/);
});

test("committed notes fail doctor, and the fix says how to stop tracking them", async () => {
  const directory = await setUpEverything();

  runGit(["add", "-f", "CLAUDE.local.md"], directory, sandbox.env);
  runGit(["commit", "-q", "-m", "notes"], directory, sandbox.env);

  const { exitCode, output } = await runDoctor();

  assert.equal(exitCode, EXIT_CODES.FAILED);
  assert.match(output, /CLAUDE\.local\.md is committed to the repo/);
  assert.match(output, /Stop tracking it, keeping the file: git rm --cached CLAUDE\.local\.md, commit that, /);
  assert.match(output, /commit that, then run claude-rules add-app web-shop again\./);
});

test("a No to Claude's import question fails doctor, names the app, and drops the fallback note", async () => {
  const directory = await setUpEverything();

  writeFileSync(
    join(sandbox.home, ".claude.json"),
    JSON.stringify({
      projects: {
        [directory]: { hasClaudeMdExternalIncludesApproved: false, hasClaudeMdExternalIncludesWarningShown: true },
      },
    }),
  );

  const { exitCode, output } = await runDoctor();

  assert.equal(exitCode, EXIT_CODES.FAILED);
  assert.match(output, /✖ Rules allowed in Claude Code — problem: you chose No in web-shop, so the files its @/);
  assert.match(output, /Fix: Close Claude\. In .*\.claude\.json, under "projects"/);
  assert.doesNotMatch(output, /Not checked:/, "the file answered, so the reminder isn't needed");
});

test("without Claude Code's state file, the question is a can't-tell row, and the reminder stays", async () => {
  await setUpEverything();

  const { output } = await runDoctor();

  assert.match(output, /– Rules allowed in Claude Code — skipped: can't tell/);
  assert.match(output, /Not checked: whether you chose Yes when Claude asked to load the rules/);
});

test("the shared investigations and docs folders aren't counted as apps", async () => {
  await setUpEverything();
  mkdirSync(join(sandbox.layout.projectsDirectory, "investigations", "web-shop", "ORD-1"), { recursive: true });
  mkdirSync(join(sandbox.layout.projectsDirectory, "docs"));

  const { output } = await runDoctor();

  assert.match(output, /Apps set up: 1 of 1/);
});

test("a repo path with a space is a warning about @ imports, not a line that points at nothing", async () => {
  sandbox.cleanUp();
  sandbox = makeSandbox({ folderName: "claude rules test " });
  await setUpEverything();

  const { output } = await runDoctor();

  assert.match(output, /! Shared rules in .* — worth a look: This repo's path has a space in it/);
  assert.doesNotMatch(output, /point at nothing/);
});

test("a rule changed in the repo since setup is not set up, with setup as the fix", async () => {
  await setUpEverything();
  writeFileSync(sandbox.layout.commonRulesFile, "# A new common rule\n");

  const { output } = await runDoctor();

  assert.match(output, /✖ Shared rules in .* — not set up: a rule changed since it was built/);
});

test("rules someone edited are reported, even when the text went above the first line", async () => {
  await setUpEverything();

  const rules = readFileSync(sandbox.layout.instructionsFile, "utf8");

  writeFileSync(sandbox.layout.instructionsFile, `My own new rule.\n${rules}`);

  const { output } = await runDoctor();

  assert.match(output, /✖ Shared rules in .* — not set up: someone edited it since it was built/);
});

test("a line of your own in projects/CLAUDE.md that points at nothing is a problem", async () => {
  await setUpEverything();
  writeFileSync(sandbox.layout.projectsClaudeFile, "@gone.md\n");

  const { output } = await runDoctor();

  assert.match(output, /these @ lines in projects\/CLAUDE\.md point at nothing: gone\.md/);
});

test("doctor never writes anything", async () => {
  await setUpEverything();

  const before = snapshotFolder(sandbox.root);

  const { output } = await runDoctor();

  assert.match(output, /App web-shop/, "every check ran");
  assert.deepEqual(snapshotFolder(sandbox.root), before);
});

test("a link elsewhere at the projects-level skills folder is pointed out, for setup to ask about", async () => {
  const elsewhere = join(sandbox.root, "other-skills");

  mkdirSync(elsewhere);
  mkdirSync(join(sandbox.projectsDirectory, ".claude"));
  symlinkSync(elsewhere, sandbox.layout.skillsLink, "junction");
  turnOnOnly();

  const { output } = await runDoctor();

  assert.match(output, /Skill links in .* — problem: it's a link to .*other-skills/);
});

test("an app's rule line that points at nothing fails doctor", async () => {
  const directory = await setUpEverything();

  appendFileSync(join(directory, "CLAUDE.local.md"), "\n@gone.md\n");

  const { exitCode, output } = await runDoctor();

  assert.equal(exitCode, EXIT_CODES.FAILED, output);
  assert.match(output, /App web-shop — problem: these @ lines point at nothing: gone\.md/);
});

test("notes the app's .gitignore un-ignores fail doctor", async () => {
  const directory = await setUpEverything();

  writeFileSync(join(directory, ".gitignore"), "!CLAUDE.local.md\n");

  const { exitCode, output } = await runDoctor();

  assert.equal(exitCode, EXIT_CODES.FAILED, output);
  assert.match(output, /App web-shop — problem: CLAUDE\.local\.md is un-ignored by \.gitignore:1/);
});

test("a reminder that runs but prints nothing is a problem", async () => {
  await setUpEverything();
  writeFileSync(sandbox.layout.bugFixReminderScript, "");

  const { exitCode, output } = await runDoctor();

  assert.equal(exitCode, EXIT_CODES.FAILED, output);
  assert.match(output, /running it, it ran but didn't print the reminder/);
});

test("an app git can't read is one problem row, and the other checks still show", async () => {
  const directory = await setUpEverything();

  writeFileSync(join(directory, ".git", "config"), "[core\n");

  const { exitCode, output } = await runDoctor();

  assert.equal(exitCode, EXIT_CODES.FAILED, output);
  assert.match(output, /✖ App web-shop — problem: git can't read the repository/);
  assert.match(output, /Rules allowed in Claude Code/);
});

test("a No for the projects folder fails doctor", async () => {
  await setUpEverything();
  writeFileSync(join(sandbox.home, ".claude.json"), JSON.stringify({ projects: { [sandbox.projectsDirectory]: {
    hasClaudeMdExternalIncludesApproved: false,
    hasClaudeMdExternalIncludesWarningShown: true,
  } } }));

  const { exitCode, output } = await runDoctor();

  assert.equal(exitCode, EXIT_CODES.FAILED, output);
  assert.match(output, /you chose No in projects/);
});

test("doctor lists Node, Git and the command", async () => {
  const { output } = await runDoctor();

  assert.match(output, /✔ Node \d+ or newer — v/);
  assert.match(output, /✔ git — \d/);
  assert.match(output, /! The claude-rules command — worth a look: not installed/);
});

test("a skill link left from a moved repo fails doctor", async () => {
  await setUpEverything();
  symlinkSync(join(sandbox.layout.skillsSource, "gone"), join(sandbox.layout.skillsLink, "gone"), "junction");

  const { exitCode, output } = await runDoctor();

  assert.equal(exitCode, EXIT_CODES.FAILED, output);
  assert.match(output, /Skill links in .* — problem: 1 link not to this repo's skills: gone/);
});
