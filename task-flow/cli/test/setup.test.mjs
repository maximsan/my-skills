// @ts-check
// `setup` end to end, against a throwaway projects folder.

import assert from "node:assert/strict";
import {
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  realpathSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { dirname, join, sep } from "node:path";
import { afterEach, beforeEach, test } from "vitest";
import { GO_AHEAD, RIGHT_FOLDER, TURN_ON, TURN_ON_TASK_FLOW } from "./answers.mjs";
import { doctor } from "../../../cli/machine-setup/doctor.mjs";
import { setup } from "../../../cli/machine-setup/setup.mjs";
import { NOTES_MARKER } from "../lib/app-notes.mjs";
import { EXIT_CODES } from "../../../cli/lib/errors.mjs";
import { toImportLine } from "../../../cli/lib/layout.mjs";
import { isWindows } from "../../../cli/lib/platform.mjs";
import { runCommand } from "../../../cli/lib/runner.mjs";
import { makeApp, makeContext, makeSandbox, snapshotFolder, standInCalls } from "../../../cli/test/helpers.mjs";

/** @type {import("../../../cli/test/helpers.mjs").Sandbox} */
let sandbox;

beforeEach(() => {
  sandbox = makeSandbox();
  makeApp(sandbox, "web-shop");
});
afterEach(() => sandbox.cleanUp());

/**
 * The two lines an older setup wrote in projects/CLAUDE.md.
 * @returns {string} the lines
 */
const oldRuleLines = () =>
  [sandbox.layout.commonRulesFile, sandbox.layout.taskFlowRulesFile].map(toImportLine).join("\n");

/**
 * Claude Code's global instructions, in the sandbox's home folder.
 * @returns {string} the file's path
 */
const claudeInstructions = () => join(sandbox.home, ".claude", "CLAUDE.md");

/** Puts the two package skills the task flow loads in place, so setup has nothing to install. */
const putPackageSkills = () => {
  for (const name of ["tdd", "writing-for-agents"]) {
    const folder = join(sandbox.home, ".agents", "skills", name);

    mkdirSync(folder, { recursive: true });
    writeFileSync(join(folder, "SKILL.md"), name);
  }
};

/**
 * The instruction file's text.
 * @returns {string} the text
 */
const joinedRules = () => readFileSync(sandbox.layout.instructionsFile, "utf8");

/**
 * Whether a link ends up at a folder. Both sides are resolved, since macOS's temp folder is itself behind a link.
 * @param {string} link the link's path
 * @param {string} folder the folder it should reach
 * @returns {boolean} whether both lead to the same place
 */
const linksTo = (link, folder) => realpathSync(link) === realpathSync(folder);

test("a fresh computer: every step done, and the global git config untouched", async () => {
  const { context, ui } = makeContext(sandbox, { answers: TURN_ON_TASK_FLOW });
  const exitCode = await runCommand(setup, context);

  assert.equal(exitCode, EXIT_CODES.OK, ui.text());
  assert.match(ui.text(), /All 5 done\./);
  assert.match(ui.text(), /Next: add your first app: claude-rules add-app$/m);

  // A Windows checkout ends the rule files' lines with \r\n; the instruction file always uses \n.
  const commonRules = readFileSync(sandbox.layout.commonRulesFile, "utf8").replaceAll("\r\n", "\n").trim();

  assert.ok(joinedRules().includes(commonRules));
  assert.match(joinedRules(), /# How a task runs: task folders and skills/);
  assert.equal(
    readFileSync(claudeInstructions(), "utf8"),
    isWindows(process.platform) ? `${toImportLine(sandbox.layout.instructionsFile)}\n` : joinedRules(),
  );
  assert.ok(!existsSync(sandbox.layout.projectsClaudeFile), "the rules reach Claude one way only");
  assert.ok(linksTo(join(sandbox.layout.skillsLink, "debug"), join(sandbox.layout.skillsSource, "debug")));
  assert.ok(linksTo(
    join(sandbox.layout.skillsLink, "task-plan"),
    join(sandbox.layout.taskFlowSkillsSource, "task-plan"),
  ));
  assert.ok(linksTo(join(sandbox.layout.skillsLink, "shared"), join(sandbox.layout.taskFlowSkillsSource, "shared")));
  assert.equal(readFileSync(sandbox.globalGitConfig, "utf8"), "", "setup must never change git settings");
});

test("a second run finds everything already done, asks no confirmation, and doesn't repeat the rows", async () => {
  await runCommand(setup, makeContext(sandbox, { answers: TURN_ON_TASK_FLOW }).context);

  const { context, ui, scriptedAsk } = makeContext(sandbox, { answers: [TURN_ON] });

  assert.equal(await runCommand(setup, context), EXIT_CODES.OK);

  const output = ui.text();

  assert.match(output, /Nothing to do — everything is already in place\./);
  assert.equal(scriptedAsk.questions.length, 1, "the projects folder was confirmed on the first run");
  assert.match(scriptedAsk.questions.join(), /Turn on the task flow\?/, "the task flow is asked about every time");
  assert.equal(output.match(/Instruction file in/g)?.length, 1, "the rows are shown in the plan only");
  assert.doesNotMatch(output, /\n\n\nNothing to do/, "one blank line between the plan and the heading");
});

test("once an app is added, setup suggests a task instead of a first app", async () => {
  writeFileSync(join(sandbox.layout.projectsDirectory, "web-shop", "CLAUDE.local.md"), `${NOTES_MARKER}\n`);

  const { context, ui } = makeContext(sandbox, { answers: TURN_ON_TASK_FLOW });

  assert.equal(await runCommand(setup, context), EXIT_CODES.OK, ui.text());
  assert.match(ui.text(), /Next: start a task: claude-rules new-task$/m);
});

test("setup offers to add an app only while one is left to add", async () => {
  const { context } = makeContext(sandbox);

  /** @type {{ taskFlow: true, mayReplaceOtherLink: boolean }} */
  const answeredYes = { taskFlow: true, mayReplaceOtherLink: false };

  assert.equal(setup.followUp?.question(context, answeredYes), null, "not while the task flow is off");

  await runCommand(setup, makeContext(sandbox, { answers: TURN_ON_TASK_FLOW }).context);
  assert.equal(setup.followUp?.question(context, answeredYes), "Add an app now?");

  /** @type {{ taskFlow: false }} */
  const answeredNo = { taskFlow: false };

  assert.equal(setup.followUp?.question(context, answeredNo), null, "never after a no, even while it's on");

  writeFileSync(join(sandbox.layout.projectsDirectory, "web-shop", "CLAUDE.local.md"), `${NOTES_MARKER}\n`);

  assert.equal(setup.followUp?.question(context, answeredYes), null);
});

test("the lines an older setup wrote go, your own text stays, and the task flow counts as on until then", async () => {
  const oldFile = `${oldRuleLines()}\nMy own rules.\n`;

  writeFileSync(sandbox.layout.projectsClaudeFile, oldFile);

  const doctorRun = makeContext(sandbox);

  await runCommand(doctor, doctorRun.context);
  assert.match(doctorRun.ui.text(), /✖ Shared rules in ~\/\.claude\/CLAUDE\.md — not set up: /);

  // The projects folder isn't asked about: the older setup asked.
  const { context, ui } = makeContext(sandbox, { answers: [TURN_ON, GO_AHEAD] });

  assert.equal(await runCommand(setup, context), EXIT_CODES.OK, ui.text());
  assert.equal(readFileSync(sandbox.layout.projectsClaudeFile, "utf8"), "My own rules.\n");
  assert.equal(readFileSync(`${sandbox.layout.projectsClaudeFile}.bak`, "utf8"), oldFile);
});

test("the line version 1.1.0 wrote for the task flow's rules goes too", async () => {
  const oldRules = join(sandbox.repoRoot, "rules", "workflows", "task-flow.md");

  writeFileSync(sandbox.layout.projectsClaudeFile, `${toImportLine(oldRules)}\nMy own rules.\n`);
  await runCommand(setup, makeContext(sandbox, { answers: [TURN_ON, GO_AHEAD] }).context);

  assert.equal(readFileSync(sandbox.layout.projectsClaudeFile, "utf8"), "My own rules.\n");
});

test("on Windows, rule lines put in your own CLAUDE.md by hand make way for the one import line", async () => {
  mkdirSync(dirname(claudeInstructions()), { recursive: true });
  writeFileSync(claudeInstructions(), `${oldRuleLines()}\nMy own rules.\n`);

  putPackageSkills();

  const before = makeContext(sandbox, { platform: "win32" });

  await runCommand(doctor, before.context);
  assert.doesNotMatch(before.ui.text(), /The task flow is off/);

  // The projects folder isn't asked about: these lines say the task flow is on already.
  const answers = [TURN_ON, GO_AHEAD];

  await runCommand(setup, makeContext(sandbox, { answers, platform: "win32" }).context);
  assert.equal(
    readFileSync(claudeInstructions(), "utf8"),
    `${toImportLine(sandbox.layout.instructionsFile)}\nMy own rules.\n`,
  );
});

test("answering no leaves the lines an older setup wrote, since nothing else loads those rules", async () => {
  writeFileSync(sandbox.layout.projectsClaudeFile, `${oldRuleLines()}\n`);

  const { context, ui } = makeContext(sandbox, { answers: [{ "Turn on the task flow?": false }] });

  assert.equal(await runCommand(setup, context), EXIT_CODES.OK, ui.text());
  assert.equal(readFileSync(sandbox.layout.projectsClaudeFile, "utf8"), `${oldRuleLines()}\n`);
});

test("only Claude Code gets the rules, and only the two package skills the task flow loads are installed", async () => {
  await runCommand(setup, makeContext(sandbox, { answers: TURN_ON_TASK_FLOW }).context);

  assert.deepEqual(readdirSync(sandbox.home).sort(), [".agents", ".claude"], "nothing for Codex or OpenCode");
  assert.deepEqual(readdirSync(join(sandbox.home, ".agents", "skills")), ["tdd", "writing-for-agents"]);
  assert.deepEqual(standInCalls(sandbox).map(([name]) => name), ["npx"], "gh's sign-in isn't checked");
});

test("on Windows, your own CLAUDE.md gets one import line, keeps its text, and is backed up", async () => {
  mkdirSync(dirname(claudeInstructions()), { recursive: true });
  writeFileSync(claudeInstructions(), "My own rules.\n");

  const run = (/** @type {import("../../../cli/test/helpers.mjs").ScriptedAnswer[]} */ answers) =>
    runCommand(setup, makeContext(sandbox, { answers, platform: "win32" }).context);

  // npx is a .cmd file on Windows, so only Windows itself can start it in this mode.
  putPackageSkills();

  assert.equal(await run(TURN_ON_TASK_FLOW), EXIT_CODES.OK);
  assert.equal(
    readFileSync(claudeInstructions(), "utf8"),
    `${toImportLine(sandbox.layout.instructionsFile)}\nMy own rules.\n`,
  );
  assert.equal(readFileSync(`${claudeInstructions()}.bak`, "utf8"), "My own rules.\n");
  assert.equal(await run([TURN_ON]), EXIT_CODES.OK, "and a second run has nothing to do");
  assert.deepEqual(readdirSync(sandbox.home).sort(), [".agents", ".claude"], "nothing for Codex or OpenCode");
  assert.deepEqual(standInCalls(sandbox), [], "gh's sign-in isn't checked");
});

test("a rule file missing from this repo is blocked, and the message names it", async () => {
  rmSync(sandbox.layout.taskFlowRulesFile);

  const { context, ui } = makeContext(sandbox, { answers: [TURN_ON, RIGHT_FOLDER], options: { dryRun: true } });

  await runCommand(setup, context);
  assert.match(ui.text(), /task-flow\.md is missing from this repo/);
});

test("a real skills folder with files in it is never deleted: the links go in beside them", async () => {
  mkdirSync(sandbox.layout.skillsLink, { recursive: true });
  writeFileSync(join(sandbox.layout.skillsLink, "my-skill.md"), "mine");

  const { context, ui } = makeContext(sandbox, { answers: TURN_ON_TASK_FLOW });

  assert.equal(await runCommand(setup, context), EXIT_CODES.OK, ui.text());
  assert.equal(readFileSync(join(sandbox.layout.skillsLink, "my-skill.md"), "utf8"), "mine");
  assert.ok(linksTo(join(sandbox.layout.skillsLink, "debug"), join(sandbox.layout.skillsSource, "debug")));
});

test("the one link setup made before, for the whole skills folder, becomes one link per skill", async () => {
  mkdirSync(join(sandbox.projectsDirectory, ".claude"));
  symlinkSync(sandbox.layout.skillsSource, sandbox.layout.skillsLink, "junction");

  const { context, ui } = makeContext(sandbox, { answers: TURN_ON_TASK_FLOW });

  assert.equal(await runCommand(setup, context), EXIT_CODES.OK, ui.text());
  assert.match(ui.text(), /replace the one link with one link per skill/);
  assert.ok(existsSync(join(sandbox.layout.skillsSource, "debug", "SKILL.md")), "the skills it pointed at are kept");
  assert.ok(linksTo(
    join(sandbox.layout.skillsLink, "task-plan"),
    join(sandbox.layout.taskFlowSkillsSource, "task-plan"),
  ));
});

test("a link elsewhere is never replaced without a yes", async () => {
  const elsewhere = join(sandbox.root, "someone-elses-skills");

  mkdirSync(elsewhere);
  mkdirSync(join(sandbox.projectsDirectory, ".claude"));
  symlinkSync(elsewhere, sandbox.layout.skillsLink, "junction");

  const replace = { "Replace it with a link to this repo's skills?": false };
  const { context, ui } = makeContext(sandbox, { answers: [TURN_ON, RIGHT_FOLDER, replace, GO_AHEAD] });

  assert.equal(await runCommand(setup, context), EXIT_CODES.FAILED);
  assert.match(ui.text(), /not to this repo's skills/);
  assert.ok(linksTo(sandbox.layout.skillsLink, elsewhere));
});

test("after a yes, a link elsewhere becomes one link per skill, and the folder it led to stays", async () => {
  const elsewhere = join(sandbox.root, "someone-elses-skills");

  mkdirSync(elsewhere);
  writeFileSync(join(elsewhere, "notes.md"), "theirs");
  mkdirSync(join(sandbox.projectsDirectory, ".claude"));
  symlinkSync(elsewhere, sandbox.layout.skillsLink, "junction");

  const replace = { "Replace it with a link to this repo's skills?": true };
  const { context, ui } = makeContext(sandbox, { answers: [TURN_ON, RIGHT_FOLDER, replace, GO_AHEAD] });

  assert.equal(await runCommand(setup, context), EXIT_CODES.OK, ui.text());
  assert.ok(linksTo(join(sandbox.layout.skillsLink, "debug"), join(sandbox.layout.skillsSource, "debug")));
  assert.deepEqual(readdirSync(elsewhere), ["notes.md"]);
});

test("a git worktree stops setup before any question", async () => {
  writeFileSync(join(sandbox.repoRoot, ".git"), "gitdir: /repo/.git/worktrees/build-setup\n");

  const { context, ui } = makeContext(sandbox);

  assert.equal(await runCommand(setup, context), EXIT_CODES.FAILED);
  assert.match(ui.text(), /This copy of the repo is a git worktree/);
});

test("answering no to the task flow links and writes nothing, and asks nothing else", async () => {
  const before = snapshotFolder(sandbox.root);
  const { context, ui, scriptedAsk } = makeContext(sandbox, { answers: [{ "Turn on the task flow?": false }] });

  assert.equal(await runCommand(setup, context), EXIT_CODES.OK, ui.text());
  assert.match(ui.text(), /Task flow — skipped/);
  assert.equal(scriptedAsk.questions.length, 1);
  assert.match(ui.text(), /Next: check this computer: claude-rules doctor$/m);
  assert.deepEqual(snapshotFolder(sandbox.root), before);
});

test("--dry-run shows the plan and writes nothing", async () => {
  const before = snapshotFolder(sandbox.root);
  const { context, ui } = makeContext(sandbox, { answers: [TURN_ON, RIGHT_FOLDER], options: { dryRun: true } });

  assert.equal(await runCommand(setup, context), EXIT_CODES.OK);
  assert.match(ui.text(), /^ {2}1 {2}Instruction file in .* — join rules\/common\.md and task-flow\/rules\//m);
  assert.match(
    ui.text(),
    /^ {2}3 {2}Skill links in projects\/\.claude\/skills\/ — link create, debug, .*task-plan/m,
    "the plan says what it will do, once",
  );
  assert.match(ui.text(), /Dry run: nothing was changed\./);
  assert.deepEqual(snapshotFolder(sandbox.root), before);
});

test("answering 'no' to the projects folder stops before anything changes", async () => {
  const before = snapshotFolder(sandbox.root);
  const { context, ui } = makeContext(sandbox, { answers: [TURN_ON, { "Your apps live in": false }] });

  assert.equal(await runCommand(setup, context), EXIT_CODES.FAILED);
  assert.match(ui.text(), /Nothing was changed\./);
  assert.deepEqual(snapshotFolder(sandbox.root), before);
});

test("a repo path with a space in it gets a warning about @ imports", async () => {
  const spaced = makeSandbox({ folderName: "claude rules test " });

  try {
    const { context, ui } = makeContext(spaced, { answers: [TURN_ON, RIGHT_FOLDER], options: { dryRun: true } });

    await runCommand(setup, context);
    assert.match(ui.text(), /! This repo's path has a space in it .* Claude may not load @ imports from it/);
  } finally {
    spaced.cleanUp();
  }
});

/**
 * Your personal Claude Code settings file, in the sandbox's home folder.
 * @returns {string} its path
 */
const settingsFile = () => join(sandbox.home, ".claude", "settings.json");

/**
 * The sandbox's copy of the hook script, with forward slashes as the command line holds it on Windows too.
 * @returns {string} the path
 */
const scriptPath = () => sandbox.layout.bugFixReminderScript.split(sep).join("/");

/**
 * The hook entry setup writes for this sandbox.
 * @returns {object} the entry
 */
const ourEntry = () => ({ type: "command", command: `node "${scriptPath()}"`, timeout: 5 });

/**
 * Puts a settings file of yours in place before setup runs.
 * @param {string} text the file's text
 */
const writeSettings = (text) => {
  mkdirSync(dirname(settingsFile()), { recursive: true });
  writeFileSync(settingsFile(), text);
};

/**
 * The parsed settings file.
 * @returns {{ model?: string, hooks: { UserPromptSubmit: object[] } }} the settings
 */
const readSettings = () => JSON.parse(readFileSync(settingsFile(), "utf8"));

test("with no settings file, the reminder hook is the whole new file", async () => {
  await runCommand(setup, makeContext(sandbox, { answers: TURN_ON_TASK_FLOW }).context);

  assert.deepEqual(readSettings(), { hooks: { UserPromptSubmit: [{ hooks: [ourEntry()] }] } });
});

test("your own settings and hooks are kept, the old file is backed up, and a second run changes nothing", async () => {
  const own = { model: "opus", hooks: { UserPromptSubmit: [{ hooks: [{ type: "command", command: "my-hook" }] }] } };

  writeSettings(JSON.stringify(own));
  await runCommand(setup, makeContext(sandbox, { answers: TURN_ON_TASK_FLOW }).context);

  const settings = readSettings();

  assert.equal(settings.model, "opus");
  assert.deepEqual(settings.hooks.UserPromptSubmit, [...own.hooks.UserPromptSubmit, { hooks: [ourEntry()] }]);
  assert.equal(readFileSync(`${settingsFile()}.bak`, "utf8"), JSON.stringify(own));

  const { context, ui } = makeContext(sandbox, { answers: [TURN_ON] });

  assert.equal(await runCommand(setup, context), EXIT_CODES.OK);
  assert.match(ui.text(), /Nothing to do — everything is already in place\./);
});

test("an entry in the old form, with the script in args, becomes one command line", async () => {
  const old = { type: "command", command: "node", args: [sandbox.layout.bugFixReminderScript], timeout: 5 };

  writeSettings(JSON.stringify({ hooks: { UserPromptSubmit: [{ hooks: [old] }] } }));

  const { context, ui } = makeContext(sandbox, { answers: TURN_ON_TASK_FLOW });

  assert.equal(await runCommand(setup, context), EXIT_CODES.OK, ui.text());
  assert.deepEqual(readSettings(), { hooks: { UserPromptSubmit: [{ hooks: [ourEntry()] }] } });
});

test("a bare node left by Claude Code 2.1.39 beside a hand-fixed entry becomes the one entry", async () => {
  // Claude Code dropped `args` on managed Windows; the fixed entry was added beside it.
  const bare = { type: "command", command: "node", timeout: 5 };
  const groups = [{ hooks: [bare] }, { hooks: [ourEntry()] }];

  writeSettings(JSON.stringify({ model: "opus", hooks: { UserPromptSubmit: groups } }));

  const { context, ui } = makeContext(sandbox, { answers: TURN_ON_TASK_FLOW });

  assert.equal(await runCommand(setup, context), EXIT_CODES.OK, ui.text());
  assert.match(ui.text(), /keep one reminder entry and remove the copies/);
  assert.deepEqual(readSettings(), { model: "opus", hooks: { UserPromptSubmit: [{ hooks: [ourEntry()] }] } });
});

test("node with arguments of your own is your hook, and is kept", async () => {
  const own = { type: "command", command: "node", args: ["/home/me/my-hook.mjs"] };

  writeSettings(JSON.stringify({ hooks: { UserPromptSubmit: [{ hooks: [own] }] } }));
  await runCommand(setup, makeContext(sandbox, { answers: TURN_ON_TASK_FLOW }).context);

  assert.deepEqual(readSettings().hooks.UserPromptSubmit, [{ hooks: [own] }, { hooks: [ourEntry()] }]);
});

test("an entry pointing at an old copy of the script is replaced in place, never doubled", async () => {
  const old = { type: "command", command: "node", args: ["/old/place/this-repo/cli/hooks/bug-fix-reminder.mjs"] };

  writeSettings(JSON.stringify({ hooks: { UserPromptSubmit: [{ hooks: [old] }] } }));

  const { context, ui } = makeContext(sandbox, { answers: TURN_ON_TASK_FLOW });

  assert.equal(await runCommand(setup, context), EXIT_CODES.OK, ui.text());
  assert.match(ui.text(), /update the reminder's entry to this copy of the script/);
  assert.deepEqual(readSettings(), { hooks: { UserPromptSubmit: [{ hooks: [ourEntry()] }] } });
});

test("a settings file that isn't valid JSON is left byte-for-byte alone, with the fix", async () => {
  writeSettings("{ \"model\": ");

  const { context, ui } = makeContext(sandbox, { answers: TURN_ON_TASK_FLOW });

  assert.notEqual(await runCommand(setup, context), EXIT_CODES.OK);
  assert.match(ui.text(), /it isn't valid JSON, so it was left as it is/);
  assert.match(ui.text(), /Fix .*\/\.claude\/settings\.json, then run this again\./);
  assert.equal(readFileSync(settingsFile(), "utf8"), "{ \"model\": ");
});

test("a settings file saved with Windows line endings keeps them", async () => {
  writeSettings("{\r\n  \"model\": \"opus\"\r\n}\r\n");
  await runCommand(setup, makeContext(sandbox, { answers: TURN_ON_TASK_FLOW }).context);

  const text = readFileSync(settingsFile(), "utf8");

  assert.ok(text.includes(scriptPath()), "setup rewrote the file");
  assert.ok(text.includes("\r\n"));
  assert.doesNotMatch(text, /[^\r]\n/, "every line break is CRLF");
});

test("a hook entry that isn't an object leaves the file alone, rather than crashing setup", async () => {
  const text = JSON.stringify({ hooks: { UserPromptSubmit: [{ hooks: [null] }] } });

  writeSettings(text);

  const { context, ui } = makeContext(sandbox, { answers: TURN_ON_TASK_FLOW });

  assert.equal(await runCommand(setup, context), EXIT_CODES.FAILED, ui.text());
  assert.match(ui.text(), /its "hooks\.UserPromptSubmit" isn't a list of hook groups, so it was left as it is/);
  assert.equal(readFileSync(settingsFile(), "utf8"), text);
});

test("a settings file that starts with a byte-order mark is read, and keeps the mark", async () => {
  const bom = "\uFEFF";

  writeSettings(`${bom}{ "model": "opus" }\r\n`);

  const { context, ui } = makeContext(sandbox, { answers: TURN_ON_TASK_FLOW });

  assert.equal(await runCommand(setup, context), EXIT_CODES.OK, ui.text());

  const text = readFileSync(settingsFile(), "utf8");

  assert.ok(text.startsWith(`${bom}{`), "the mark stays first");
  assert.equal(JSON.parse(text.slice(bom.length)).model, "opus");
});

test("a field you added to the reminder's entry is kept, and the entry counts as up to date", async () => {
  const withMessage = { ...ourEntry(), statusMessage: "checking for bugs" };
  const text = JSON.stringify({ hooks: { UserPromptSubmit: [{ hooks: [withMessage] }] } });

  writeSettings(text);

  const { context, ui } = makeContext(sandbox, { answers: TURN_ON_TASK_FLOW });

  assert.equal(await runCommand(setup, context), EXIT_CODES.OK, ui.text());
  assert.equal(readFileSync(settingsFile(), "utf8"), text, "left byte-for-byte as it was");
  assert.equal(existsSync(`${settingsFile()}.bak`), false, "nothing to change, so nothing backed up");
});

test("copies of the reminder's entry become one; an emptied group goes, an empty one of yours stays", async () => {
  const old = {
    type: "command",
    command: "node",
    args: ["/old/this-repo/cli/hooks/bug-fix-reminder.mjs"],
    note: "mine",
  };
  const copy = { ...ourEntry(), timeout: 9 };
  const own = { type: "command", command: "my-hook" };
  const groups = [{ hooks: [old, own] }, { hooks: [copy] }, { hooks: [] }];

  writeSettings(JSON.stringify({ hooks: { UserPromptSubmit: groups } }));

  const { context, ui } = makeContext(sandbox, { answers: TURN_ON_TASK_FLOW });

  assert.equal(await runCommand(setup, context), EXIT_CODES.OK, ui.text());
  assert.match(ui.text(), /keep one reminder entry and remove the copies/);
  assert.deepEqual(readSettings().hooks.UserPromptSubmit, [
    { hooks: [{ ...ourEntry(), note: "mine" }, own] },
    { hooks: [] },
  ]);
});
