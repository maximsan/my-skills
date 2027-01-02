// @ts-check
// `setup` on a Mac, end to end, against a throwaway home folder. The operating system is set to macOS, so these also
// run in the Linux push checks. The task flow's own setup tests are in task-flow/cli/test/setup.test.mjs.

import assert from "node:assert/strict";
import {
  chmodSync,
  existsSync,
  lstatSync,
  mkdirSync,
  readFileSync,
  readlinkSync,
  realpathSync,
  rmSync,
  statSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { dirname, join } from "node:path";
import { setTimeout as wait } from "node:timers/promises";
import { afterEach, beforeEach, describe, test } from "vitest";
import { EXIT_CODES } from "../lib/errors.mjs";
import { TEMPORARY_SUFFIX } from "../lib/files.mjs";
import { toImportLine } from "../lib/layout.mjs";
import { isWindows } from "../lib/platform.mjs";
import { runCommand } from "../lib/runner.mjs";
import { PACKAGE_SKILLS } from "../machine-setup/package-skills.mjs";
import { setup } from "../machine-setup/setup.mjs";
import { GO_AHEAD, TURN_ON, TURN_ON_TASK_FLOW } from "../../task-flow/cli/test/answers.mjs";
import { makeContext, makeSandbox, snapshotFolder, standInCalls } from "./helpers.mjs";

/** The first Git whose hooks can be set in the global git config, which a Mac's setup asks for. */
const NEW_ENOUGH_GIT = "2.54.0";

/** How often a test looks for a file that a program it started writes. */
const POLL_MS = 20;

/** The longest a test waits for an installer to start writing. */
const INSTALL_START_MS = 10_000;

const TASK_FLOW_OFF = { "Turn on the task flow?": false };

/** @type {import("./helpers.mjs").Sandbox} */
let sandbox;

beforeEach(() => {
  sandbox = makeSandbox();
});
afterEach(() => sandbox.cleanUp());

/**
 * Runs setup as on a Mac.
 * @param {import("./helpers.mjs").ScriptedAnswer[]} answers the answers to its questions
 * @param {{ dryRun?: boolean, gitVersion?: string | null }} [options] --dry-run, and the Git version to find, or null
 *   for none
 * @returns {Promise<{ exitCode: number, output: string }>} how it ended, and everything it printed
 */
const setUpMac = async (answers, { dryRun = false, gitVersion = NEW_ENOUGH_GIT } = {}) => {
  const { context, ui } = makeContext(sandbox, { answers, options: { dryRun }, platform: "darwin", gitVersion });
  const exitCode = await runCommand(setup, context);

  return { exitCode, output: ui.text() };
};

/**
 * A path in the fake home folder.
 * @param {string} path the path after "~/", with forward slashes
 * @returns {string} the full path
 */
const inHome = (path) => join(sandbox.home, ...path.split("/"));

/**
 * Writes a file in the fake home folder, with the folders above it.
 * @param {string} path the path after "~/"
 * @param {string} text the file's text
 */
const writeInHome = (path, text) => {
  mkdirSync(dirname(inHome(path)), { recursive: true });
  writeFileSync(inHome(path), text);
};

/**
 * Makes a link in the fake home folder, with the folders above it.
 * @param {string} path where the link goes, after "~/"
 * @param {string} target what it points at
 */
const linkInHome = (path, target) => {
  mkdirSync(dirname(inHome(path)), { recursive: true });
  symlinkSync(target, inHome(path));
};

const readInHome = (/** @type {string} */ path) => readFileSync(inHome(path), "utf8");

const INSTRUCTION_FILES = [".claude/CLAUDE.md", ".codex/AGENTS.md", ".config/opencode/AGENTS.md"];
const SKILL_FOLDERS = [".agents/skills", ".claude/skills"];

/**
 * The skill's folder in the sandbox's copy of the repo.
 * @param {string} name the skill's name
 * @returns {string} the full path
 */
const repoSkill = (name) => join(sandbox.layout.skillsSource, name);

const readClaudeSettings = () => JSON.parse(readInHome(".claude/settings.json"));

// A file link needs administrator rights on Windows, and these steps never run there.
const describeMac = describe.skipIf(isWindows(process.platform));

describeMac("setup on a Mac without the package skills", () => {
  test("a fresh Mac: every agent gets the rules and the skills, and nothing in git changes", async () => {
    const { exitCode, output } = await setUpMac([TASK_FLOW_OFF, GO_AHEAD]);

    assert.equal(exitCode, EXIT_CODES.OK, output);

    const rules = readFileSync(sandbox.layout.instructionsFile, "utf8");

    assert.ok(rules.includes(readFileSync(sandbox.layout.commonRulesFile, "utf8").trim()));
    assert.ok(rules.includes(readFileSync(sandbox.layout.githubFlowRulesFile, "utf8").trim()));
    assert.ok(!rules.includes("# How a task runs: task folders and skills"), "the task flow's rules stay out");

    for (const path of INSTRUCTION_FILES) {
      assert.equal(readlinkSync(inHome(path)), sandbox.layout.instructionsFile, path);
    }

    for (const folder of SKILL_FOLDERS) {
      assert.equal(realpathSync(inHome(`${folder}/debug`)), realpathSync(repoSkill("debug")), folder);
      assert.ok(!existsSync(inHome(`${folder}/task-plan`)), "the task flow's skills stay out");
    }

    for (const name of PACKAGE_SKILLS.flatMap(({ skills }) => skills)) {
      assert.ok(existsSync(inHome(`.agents/skills/${name}/SKILL.md`)), name);
    }

    assert.ok(!existsSync(inHome(".claude/skills/skill-creator")), "Claude Code has its own");
    assert.deepEqual(readClaudeSettings(), {
      pluginConfigs: {
        "cc-plugin-agents-md@builtin": { options: { instructionFiles: "claude-md-and-agents-md" } },
      },
    });
    assert.equal(
      readInHome(".codex/config.toml"),
      `[[skills.config]]\npath = "${inHome(".agents/skills/skill-creator/SKILL.md")}"\nenabled = false\n`,
    );
    assert.equal(readFileSync(sandbox.globalGitConfig, "utf8"), "");
  });

  test("the installer gets the repo, skills and agents, with no prompts, once per repo and agents", async () => {
    await setUpMac([TASK_FLOW_OFF, GO_AHEAD]);

    const installs = standInCalls(sandbox).filter(([name]) => name === "npx").map((call) => call.join(" "));
    const mattPocockSkills = PACKAGE_SKILLS.find(({ repo }) => repo === "mattpocock/skills")?.skills.join(" ");

    assert.deepEqual(installs, [
      "npx --yes skills add anthropics/skills -g --skill frontend-design --agent claude-code codex opencode -y",
      "npx --yes skills add anthropics/skills -g --skill skill-creator --agent codex opencode -y",
      "npx --yes skills add vercel-labs/skills -g --skill find-skills --agent codex opencode -y",
      "npx --yes skills add shadcn/improve -g --skill improve --agent claude-code codex opencode -y",
      `npx --yes skills add mattpocock/skills -g --skill ${mattPocockSkills} --agent claude-code codex opencode -y`,
    ]);
  });

  test("a package skill that is there already is neither updated nor installed again", async () => {
    writeInHome(".agents/skills/tdd/SKILL.md", "an older version");

    const { exitCode, output } = await setUpMac([TASK_FLOW_OFF, GO_AHEAD]);

    assert.equal(exitCode, EXIT_CODES.OK, output);
    assert.equal(readInHome(".agents/skills/tdd/SKILL.md"), "an older version");
    assert.ok(!standInCalls(sandbox).flat().includes("tdd"));
  });

  test.each([".agents/skills/tdd", ".claude/skills/tdd"])(
    "your own folder at ~/%s, which the installer would delete, is kept and named, and the rest install",
    async (folder) => {
      writeInHome(`${folder}/notes.md`, "mine");

      const { exitCode, output } = await setUpMac([TASK_FLOW_OFF, GO_AHEAD]);

      assert.equal(exitCode, EXIT_CODES.FAILED, "it still needs you");
      assert.ok(output.includes(`~/${folder} — can't do: installing the skill of that name would delete`), output);
      assert.equal(readInHome(`${folder}/notes.md`), "mine");
      assert.ok(!standInCalls(sandbox).flat().includes("tdd"));
      assert.ok(existsSync(inHome(".claude/skills/research/SKILL.md")));
    },
  );

  test("a folder a stopped install left empty is installed again", async () => {
    mkdirSync(inHome(".agents/skills/improve"), { recursive: true });
    await setUpMac([TASK_FLOW_OFF, GO_AHEAD]);

    assert.ok(existsSync(inHome(".claude/skills/improve/SKILL.md")));
  });

  test("a failed install names the skill and the fix, the others run, and the next run retries it", async () => {
    sandbox.env.STAND_IN_MISSING_SKILLS = "frontend-design";

    const first = await setUpMac([TASK_FLOW_OFF, GO_AHEAD]);

    assert.equal(first.exitCode, EXIT_CODES.FAILED);
    assert.match(first.output, /frontend-design not installed: npx ended with exit code 0/);
    assert.match(first.output, /Fix: To see why, run {2}npx skills add anthropics\/skills -g --skill frontend-design/);
    assert.ok(existsSync(inHome(".agents/skills/tdd")));

    delete sandbox.env.STAND_IN_MISSING_SKILLS;

    const second = await setUpMac([TASK_FLOW_OFF, GO_AHEAD]);

    assert.equal(second.exitCode, EXIT_CODES.OK, second.output);
    assert.match(second.output, /^Done\.$/m);
  });

  test("an install that stops before SKILL.md is written counts as failed", async () => {
    sandbox.env.STAND_IN_HALF_INSTALLED = "improve";

    const { exitCode, output } = await setUpMac([TASK_FLOW_OFF, GO_AHEAD]);

    assert.equal(exitCode, EXIT_CODES.FAILED);
    assert.match(output, /improve not installed: npx ended with exit code 0/);
  });

  test("Ctrl+C during an install stops there, and the next run names what the installer left", async () => {
    Object.assign(sandbox.env, { STAND_IN_HALF_INSTALLED: "improve", STAND_IN_HANGS: "1" });

    const { context, ui, controller } = makeContext(sandbox, {
      answers: [TASK_FLOW_OFF, GO_AHEAD],
      platform: "darwin",
      gitVersion: NEW_ENOUGH_GIT,
    });
    const running = runCommand(setup, context);

    const deadline = Date.now() + INSTALL_START_MS;

    while (!existsSync(inHome(".agents/skills/improve/notes.md")) && Date.now() < deadline) {
      await wait(POLL_MS);
    }

    // Stops the installer even when it never wrote the file, so it can't outlive the test.
    controller.abort();

    assert.equal(await running, EXIT_CODES.STOPPED, ui.text());
    assert.match(ui.text(), /Skills from shadcn\/improve .* — stopped: the installer may have left part of a skill/);
    assert.match(ui.text(), /Skills from mattpocock\/skills .* — not run/);

    delete sandbox.env.STAND_IN_HALF_INSTALLED;

    const { output } = await setUpMac([TASK_FLOW_OFF, GO_AHEAD]);

    assert.match(output, /Fix: If ~\/\.agents\/skills\/improve is left from an install that stopped, .* delete it/);
    assert.ok(existsSync(inHome(".agents/skills/tdd/SKILL.md")), "the other skills are installed");
  });

  test("your own link in a package skill's place is replaced, the plan says where it led, and that stays", async () => {
    writeInHome("mine/improve/notes.md", "mine");
    linkInHome(".claude/skills/improve", inHome("mine/improve"));

    const { exitCode, output } = await setUpMac([TASK_FLOW_OFF, GO_AHEAD]);

    assert.equal(exitCode, EXIT_CODES.OK, output);
    assert.match(output, /replace the link ~\/\.claude\/skills\/improve, which leads to ~\/mine\/improve/);
    assert.equal(realpathSync(inHome(".claude/skills/improve")), realpathSync(inHome(".agents/skills/improve")));
    assert.equal(readInHome("mine/improve/notes.md"), "mine");
  });

  test("--dry-run shows the plan and writes nothing, even from a git worktree", async () => {
    writeFileSync(join(sandbox.repoRoot, ".git"), "gitdir: /repo/.git/worktrees/build-setup\n");
    writeInHome(".claude/CLAUDE.md", "mine\n");

    const before = snapshotFolder(sandbox.projectsDirectory);
    const homeBefore = snapshotFolder(sandbox.home);
    const { exitCode, output } = await setUpMac([TASK_FLOW_OFF], { dryRun: true });

    assert.equal(exitCode, EXIT_CODES.OK, output);
    assert.match(output, /Links to this repo's skills in ~\/\.agents\/skills\/ — link create, debug, /);
    assert.match(output, /Skills from mattpocock\/skills for Claude Code, Codex, OpenCode — install ask-matt, /);
    assert.match(output, /Dry run: nothing was changed\./);
    assert.deepEqual(snapshotFolder(sandbox.projectsDirectory), before);
    assert.deepEqual(snapshotFolder(sandbox.home), homeBefore);
    assert.deepEqual(standInCalls(sandbox).filter(([name]) => name === "npx"), []);
  });
});

describeMac("setup on a Mac that has the package skills", () => {
  beforeEach(() => {
    for (const name of PACKAGE_SKILLS.flatMap(({ skills }) => skills)) {
      writeInHome(`.agents/skills/${name}/SKILL.md`, name);
    }
  });

  test("a second run finds everything done, and changes nothing", async () => {
    await setUpMac([TASK_FLOW_OFF, GO_AHEAD]);

    const before = snapshotFolder(sandbox.home);
    const callCount = standInCalls(sandbox).length;
    const { exitCode, output } = await setUpMac([TASK_FLOW_OFF]);

    assert.equal(exitCode, EXIT_CODES.OK, output);
    assert.match(output, /Nothing to do — everything is already in place\./);
    assert.deepEqual(snapshotFolder(sandbox.home), before);
    assert.deepEqual(
      standInCalls(sandbox).slice(callCount),
      [["gh", "auth", "status", "--active", "--hostname", "github.com"]],
      "only gh's sign-in was checked again",
    );
  });

  test("hand-written files become links, after a backup beside each, and the plan names every one", async () => {
    for (const path of INSTRUCTION_FILES) {
      writeInHome(path, `my own ${path}\n`);
    }

    const { output } = await setUpMac([TASK_FLOW_OFF, GO_AHEAD]);

    for (const path of INSTRUCTION_FILES) {
      assert.ok(lstatSync(inHome(path)).isSymbolicLink(), path);
      assert.equal(readInHome(`${path}.bak`), `my own ${path}\n`);
      assert.ok(output.includes(`~/${path} — replace the file with a link to`), output);
    }
  });

  test("an instruction link that leads elsewhere is replaced, and the file it led to stays", async () => {
    writeInHome("dotfiles/AGENTS.md", "my old rules\n");
    linkInHome(".codex/AGENTS.md", inHome("dotfiles/AGENTS.md"));

    const { exitCode, output } = await setUpMac([TASK_FLOW_OFF, GO_AHEAD]);

    assert.equal(exitCode, EXIT_CODES.OK, output);
    assert.match(output, /replace the link, which leads to ~\/dotfiles\/AGENTS\.md, with one to /);
    assert.equal(readlinkSync(inHome(".codex/AGENTS.md")), sandbox.layout.instructionsFile);
    assert.equal(readInHome("dotfiles/AGENTS.md"), "my old rules\n");
    assert.ok(!existsSync(inHome(".codex/AGENTS.md.bak")), "a link needs no backup");
  });

  test("a rule changed in the repo reaches the agents on the next run", async () => {
    await setUpMac([TASK_FLOW_OFF, GO_AHEAD]);
    writeFileSync(sandbox.layout.commonRulesFile, "# A new common rule\n");

    const { output } = await setUpMac([TASK_FLOW_OFF, GO_AHEAD]);

    assert.match(output, /Instruction file in .* — build it again from rules\/common\.md and rules\/workflows/);
    assert.match(readInHome(".codex/AGENTS.md"), /# A new common rule/);
    assert.ok(!existsSync(`${sandbox.layout.instructionsFile}.bak`), "nobody edited the file, so it needs no backup");
  });

  /** @type {{ place: string, edit: (text: string) => string }[]} */
  const EDITS = [
    { place: "above the first line", edit: (text) => `My own new rule.\n${text}` },
    { place: "on the first line", edit: (text) => text.replace(" -->", " --> My own new rule.") },
    { place: "right under the first line", edit: (text) => text.replace("\n", "\nMy own new rule.\n") },
    { place: "at the end", edit: (text) => `${text}My own new rule.\n` },
  ];

  test.each(EDITS)("text added $place through an agent's link is kept in a backup", async ({ edit }) => {
    await setUpMac([TASK_FLOW_OFF, GO_AHEAD]);
    writeInHome(".claude/CLAUDE.md", edit(readInHome(".claude/CLAUDE.md")));

    const { exitCode, output } = await setUpMac([TASK_FLOW_OFF, GO_AHEAD]);

    assert.equal(exitCode, EXIT_CODES.OK, output);
    assert.match(output, /Instruction file in .* — build it again from .*, after a backup of the edited file/);
    assert.match(output, /the edited file is at .*AGENTS\.md\.bak/);
    assert.doesNotMatch(readInHome(".claude/CLAUDE.md"), /My own new rule\./);
    assert.match(readFileSync(`${sandbox.layout.instructionsFile}.bak`, "utf8"), /My own new rule\./);
  });

  test("a step that fails stops the later ones, and the next run finishes the job", async () => {
    writeInHome(".config", "a file where OpenCode's folder belongs");

    const first = await setUpMac([TASK_FLOW_OFF, GO_AHEAD]);

    assert.equal(first.exitCode, EXIT_CODES.FAILED);
    assert.match(first.output, /OpenCode's rules in .* — failed: /);
    assert.match(first.output, /Claude Code's settings in .* — not run/);
    assert.ok(!existsSync(inHome(".claude/settings.json")));

    rmSync(inHome(".config"));

    const second = await setUpMac([TASK_FLOW_OFF, GO_AHEAD]);

    assert.equal(second.exitCode, EXIT_CODES.OK, second.output);
    assert.ok(existsSync(inHome(".claude/settings.json")));
  });

  test("a rule file missing from the repo is named, and no agent is pointed at rules that can't be built", async () => {
    writeInHome(".claude/CLAUDE.md", "mine\n");
    sandbox.layout.githubFlowRulesFile = join(sandbox.repoRoot, "rules", "workflows", "gone.md");

    const { exitCode, output } = await setUpMac([TASK_FLOW_OFF, GO_AHEAD]);

    assert.equal(exitCode, EXIT_CODES.FAILED);
    assert.match(output, /gone\.md is missing from this repo/);
    assert.equal(readInHome(".claude/CLAUDE.md"), "mine\n");
  });

  test("a link that reaches the repo's skill through another link counts as done", async () => {
    linkInHome(".agents/skills/debug", repoSkill("debug"));
    linkInHome(".claude/skills/debug", inHome(".agents/skills/debug"));

    const { exitCode, output } = await setUpMac([TASK_FLOW_OFF, GO_AHEAD]);

    assert.equal(exitCode, EXIT_CODES.OK, output);
    assert.equal(readlinkSync(inHome(".claude/skills/debug")), inHome(".agents/skills/debug"));
  });

  test("a skill link that leads elsewhere is replaced, and the plan says where it led", async () => {
    linkInHome(".claude/skills/debug", inHome("old-skills/debug"));

    const { output } = await setUpMac([TASK_FLOW_OFF, GO_AHEAD]);

    assert.match(output, /replace the link debug, which leads to ~\/old-skills\/debug/);
    assert.equal(readlinkSync(inHome(".claude/skills/debug")), repoSkill("debug"));
  });

  test("a real skill folder is left alone and named, and the other steps still run", async () => {
    writeInHome(".agents/skills/review-and-fix/SKILL.md", "my old copy");
    linkInHome(".claude/skills/review-and-fix", inHome(".agents/skills/review-and-fix"));

    const { exitCode, output } = await setUpMac([TASK_FLOW_OFF, GO_AHEAD]);

    assert.equal(exitCode, EXIT_CODES.FAILED, "it still needs you");
    assert.match(output, /~\/\.agents\/skills\/review-and-fix — can't do: it's not a link to this repo's skill/);
    assert.equal(readInHome(".agents/skills/review-and-fix/SKILL.md"), "my old copy");
    assert.equal(readlinkSync(inHome(".claude/skills/review-and-fix")), repoSkill("review-and-fix"));
    assert.ok(existsSync(inHome(".agents/skills/debug")));
    assert.ok(existsSync(inHome(".agents/skills/tdd")));
  });

  test("Claude Code's settings: only frontend-design's line goes; pr, diagnosing-bugs and improve stay", async () => {
    const own = {
      model: "opus",
      pluginConfigs: {
        "mine@somewhere": { options: { a: 1 } },
        "cc-plugin-agents-md@builtin": { enabled: true, options: { other: "kept" } },
      },
      skillOverrides: {
        "frontend-design": "user-invocable-only",
        improve: "user-invocable-only",
        "mattpocock-skills:pr": "user-invocable-only",
        "mattpocock-skills:diagnosing-bugs": "user-invocable-only",
      },
    };

    writeInHome(".claude/settings.json", JSON.stringify(own));
    await setUpMac([TASK_FLOW_OFF, GO_AHEAD]);

    const keptOverrides = Object.entries(own.skillOverrides).filter(([name]) => name !== "frontend-design");

    assert.deepEqual(readClaudeSettings(), {
      model: "opus",
      pluginConfigs: {
        ...own.pluginConfigs,
        "cc-plugin-agents-md@builtin": {
          enabled: true,
          options: { other: "kept", instructionFiles: "claude-md-and-agents-md" },
        },
      },
      skillOverrides: Object.fromEntries(keptOverrides),
    });
    assert.equal(readInHome(".claude/settings.json.bak"), JSON.stringify(own));
  });

  test.each([
    ["{ \"model\": ", "it isn't valid JSON"],
    ["{ \"skillOverrides\": [] }", "its \"skillOverrides\" isn't an object"],
    ["{ \"pluginConfigs\": { \"cc-plugin-agents-md@builtin\": 1 } }", "isn't an object"],
  ])("Claude Code settings it can't read, %s, stay byte for byte, and the other steps run", async (text, reason) => {
    writeInHome(".claude/settings.json", text);

    const { exitCode, output } = await setUpMac([TASK_FLOW_OFF, GO_AHEAD]);

    assert.equal(exitCode, EXIT_CODES.FAILED);
    assert.ok(output.includes(reason), output);
    assert.match(output, /Fix: Fix ~\/\.claude\/settings\.json, then run this again\./);
    assert.equal(readInHome(".claude/settings.json"), text);
    assert.ok(lstatSync(inHome(".claude/CLAUDE.md")).isSymbolicLink());
  });

  test("Codex's settings keep every line and stay private to their owner", async () => {
    const own = "model = \"o3\"\n\n[projects.\"/a\"]\ntrust_level = \"trusted\"";

    writeInHome(".codex/config.toml", own);
    chmodSync(inHome(".codex/config.toml"), 0o600);
    await setUpMac([TASK_FLOW_OFF, GO_AHEAD]);

    assert.ok(readInHome(".codex/config.toml").startsWith(`${own}\n\n[[skills.config]]\n`));
    assert.equal(readInHome(".codex/config.toml.bak"), own);
    assert.equal(statSync(inHome(".codex/config.toml")).mode & 0o777, 0o600);
    assert.equal(statSync(inHome(".codex/config.toml.bak")).mode & 0o777, 0o600);
  });

  test("temporary files left by a killed run neither stop setup nor open up private settings", async () => {
    writeInHome(".codex/config.toml", "model = \"o3\"\n");
    chmodSync(inHome(".codex/config.toml"), 0o600);
    writeInHome(`.codex/config.toml${TEMPORARY_SUFFIX}`, "left over");
    linkInHome(`.codex/AGENTS.md${TEMPORARY_SUFFIX}`, sandbox.layout.instructionsFile);

    const { exitCode, output } = await setUpMac([TASK_FLOW_OFF, GO_AHEAD]);

    assert.equal(exitCode, EXIT_CODES.OK, output);
    assert.equal(statSync(inHome(".codex/config.toml")).mode & 0o777, 0o600);
    assert.equal(readlinkSync(inHome(".codex/AGENTS.md")), sandbox.layout.instructionsFile);
  });

  test("an entry you wrote yourself, with ~ in its path, counts as done", async () => {
    const own = "[[skills.config]] # mine\npath = '~/.agents/skills/skill-creator/SKILL.md'\nenabled = false # off\n";

    writeInHome(".codex/config.toml", own);

    const { exitCode, output } = await setUpMac([TASK_FLOW_OFF, GO_AHEAD]);

    assert.equal(exitCode, EXIT_CODES.OK, output);
    assert.equal(readInHome(".codex/config.toml"), own);
  });

  test.each([
    ["[skills]\nconfig = []\n", "in a form this tool doesn't read"],
    ["skills = { config = [] }\n\n[features]\na = true\n", "in a form this tool doesn't read"],
    ["notify = [\n  [\"a\"],\n]\nskills.config = []\n", "in a form this tool doesn't read"],
    ["notify = [\n  \"a\"\n\n[features]\nx = true\n", "a list that is never closed"],
    ["notes = \"\"\"\nnever closed\n", "a triple quote that is never closed"],
    [
      "[[skills.config]]\npath = \"~/.agents/skills/skill-creator/SKILL.md\"\nenabled = true\n",
      "doesn't turn the skill off",
    ],
  ])("Codex settings it can't change safely, %j, are left as they are, with the fix", async (text, reason) => {
    writeInHome(".codex/config.toml", text);

    const { exitCode, output } = await setUpMac([TASK_FLOW_OFF, GO_AHEAD]);

    assert.equal(exitCode, EXIT_CODES.FAILED);
    assert.ok(output.includes(reason), output);
    assert.equal(readInHome(".codex/config.toml"), text);
  });

  test("Codex settings with a closed triple quote and a bracket in a comment are read", async () => {
    const own = "notes = \"\"\"\n[[skills.config]]\n\"\"\"\nmodel = \"o3[\" # see [1\n";

    writeInHome(".codex/config.toml", own);

    const { exitCode, output } = await setUpMac([TASK_FLOW_OFF, GO_AHEAD]);

    assert.equal(exitCode, EXIT_CODES.OK, output);
    assert.ok(readInHome(".codex/config.toml").startsWith(own));
  });

  test("a setting named skills in another table is no reason to stop", async () => {
    writeInHome(".codex/config.toml", "[features]\nskills = true\n");

    const { exitCode, output } = await setUpMac([TASK_FLOW_OFF, GO_AHEAD]);

    assert.equal(exitCode, EXIT_CODES.OK, output);
    assert.match(readInHome(".codex/config.toml"), /^\[features\]\nskills = true\n\n\[\[skills\.config\]\]\n/);
  });

  test("settings files that are links stay links, and the files they lead to get the change", async () => {
    const linked = [".claude/settings.json", ".codex/config.toml"];

    writeInHome("dotfiles/settings.json", "{}");
    writeInHome("dotfiles/config.toml", "model = \"o3\"\n");
    linkInHome(".claude/settings.json", inHome("dotfiles/settings.json"));
    linkInHome(".codex/config.toml", inHome("dotfiles/config.toml"));
    await setUpMac([TASK_FLOW_OFF, GO_AHEAD]);

    for (const path of linked) {
      assert.ok(lstatSync(inHome(path)).isSymbolicLink(), path);
    }

    assert.match(readInHome("dotfiles/settings.json"), /claude-md-and-agents-md/);
    assert.match(readInHome("dotfiles/config.toml"), /\[\[skills\.config\]\]/);
  });

  test("settings links whose file doesn't exist yet stay links, and the file is made", async () => {
    linkInHome(".claude/settings.json", inHome("dotfiles/current.json"));
    linkInHome("dotfiles/current.json", inHome("dotfiles/settings.json"));
    await setUpMac([TASK_FLOW_OFF, GO_AHEAD]);

    assert.ok(lstatSync(inHome(".claude/settings.json")).isSymbolicLink());
    assert.ok(lstatSync(inHome("dotfiles/current.json")).isSymbolicLink());
    assert.match(readInHome("dotfiles/settings.json"), /claude-md-and-agents-md/);
  });

  test("a relative settings link inside a linked folder leads where the system says it does", async () => {
    mkdirSync(inHome("dotfiles/claude"), { recursive: true });
    linkInHome(".claude", inHome("dotfiles/claude"));
    linkInHome("dotfiles/claude/settings.json", "../shared/settings.json");
    await setUpMac([TASK_FLOW_OFF, GO_AHEAD]);

    assert.match(readInHome("dotfiles/shared/settings.json"), /claude-md-and-agents-md/);
    assert.match(readInHome(".claude/settings.json"), /claude-md-and-agents-md/);
  });

  test("a skills folder that is a link itself is named with the folder it leads to", async () => {
    mkdirSync(inHome("dotfiles/skills"), { recursive: true });
    linkInHome(".claude/skills", inHome("dotfiles/skills"));

    const { output } = await setUpMac([TASK_FLOW_OFF], { dryRun: true });

    assert.match(output, /skills in ~\/\.claude\/skills\/, a link to ~\/dotfiles\/skills — link/);
  });

  test("a package skill Claude Code has no working link to is linked, not installed again", async () => {
    writeInHome(".agents/skills/tdd/SKILL.md", "my edited copy");
    linkInHome(".claude/skills/research", inHome("gone/research"));

    const { output } = await setUpMac([TASK_FLOW_OFF, GO_AHEAD]);

    assert.match(output, /link .*tdd.* for Claude Code/);
    assert.equal(readInHome(".claude/skills/tdd/SKILL.md"), "my edited copy");
    assert.equal(readInHome(".claude/skills/research/SKILL.md"), "research");
    assert.deepEqual(standInCalls(sandbox).filter(([name]) => name === "npx"), []);
  });

  /** @type {{ name: string, block: () => void }[]} */
  const BLOCKED_RULES = [
    {
      name: "a folder is in the place of Claude Code's file",
      block: () => mkdirSync(inHome(".claude/CLAUDE.md"), { recursive: true }),
    },
    {
      name: "a rule file is missing from the repo",
      block: () => {
        sandbox.layout.githubFlowRulesFile = join(sandbox.repoRoot, "rules", "workflows", "gone.md");
      },
    },
  ];

  test.each(BLOCKED_RULES)("when $name, the lines that load the rules today stay", async ({ block }) => {
    const oldText = `${toImportLine(sandbox.layout.commonRulesFile)}\n`;

    writeFileSync(sandbox.layout.projectsClaudeFile, oldText);
    block();

    const { exitCode, output } = await setUpMac([TASK_FLOW_OFF, GO_AHEAD]);

    assert.equal(exitCode, EXIT_CODES.FAILED);
    assert.match(output, /Old rule lines in .* — skipped: Claude Code can't be given the instruction file yet/);
    assert.equal(readFileSync(sandbox.layout.projectsClaudeFile, "utf8"), oldText);
  });

  /** @type {{ name: string, arrange: () => { gitVersion?: string | null }, reason: RegExp, fix: RegExp }[]} */
  const STOPS = [
    {
      name: "no Git",
      arrange: () => ({ gitVersion: null }),
      reason: /Some tools this needs are missing\./,
      fix: /Fix: Install git/,
    },
    {
      name: "an old Git",
      arrange: () => ({ gitVersion: "2.53.9" }),
      reason: /git 2\.53\.9 is too old\. The global git hooks need git 2\.54 or newer/,
      fix: /Fix: Update git with {2}brew upgrade git/,
    },
    {
      name: "no gh",
      arrange: () => {
        sandbox.env.PATH = join(sandbox.root, "empty");

        return {};
      },
      reason: /gh, GitHub's command-line tool, isn't installed/,
      fix: /Fix: Run {2}brew install gh/,
    },
    {
      name: "gh signed out",
      arrange: () => {
        sandbox.env.STAND_IN_GH_CODE = "1";

        return {};
      },
      reason: /gh, GitHub's command-line tool, isn't signed in/,
      fix: /Fix: Run {2}gh auth status/,
    },
    {
      name: "a git worktree",
      arrange: () => {
        writeFileSync(join(sandbox.repoRoot, ".git"), "gitdir: /repo/.git/worktrees/build-setup\n");

        return {};
      },
      reason: /This copy of the repo is a git worktree/,
      fix: /Fix: Run setup from the main clone/,
    },
  ];

  test.each(STOPS)("$name stops setup before any question, with the fix", async ({ arrange, reason, fix }) => {
    const options = arrange();
    const before = snapshotFolder(sandbox.home);
    const { exitCode, output } = await setUpMac([], options);

    assert.equal(exitCode, EXIT_CODES.FAILED);
    assert.match(output, reason);
    assert.match(output, fix);
    assert.match(output, /Nothing was changed\./);
    assert.deepEqual(snapshotFolder(sandbox.home), before);
  });

  test("with the task flow on, its rules replace the GitHub ones, and its skills and reminder are added", async () => {
    const { exitCode, output } = await setUpMac(TURN_ON_TASK_FLOW);

    assert.equal(exitCode, EXIT_CODES.OK, output);

    const rules = readInHome(".claude/CLAUDE.md");

    assert.match(rules, /# How a task runs: task folders and skills/);
    assert.doesNotMatch(rules, /# How a task runs: GitHub branches and pull requests/);

    for (const folder of SKILL_FOLDERS) {
      assert.ok(existsSync(inHome(`${folder}/task-plan/SKILL.md`)), folder);
      assert.ok(existsSync(inHome(`${folder}/shared`)), "the task skills read ../shared/");
    }

    assert.ok(existsSync(join(sandbox.layout.skillsLink, "task-plan", "SKILL.md")), "the projects folder has them too");
    assert.match(readInHome(".claude/settings.json"), /bug-fix-reminder\.mjs/);

    const second = await setUpMac([TURN_ON]);

    assert.equal(second.exitCode, EXIT_CODES.OK, second.output);
    assert.match(second.output, /Nothing to do — everything is already in place\./);
  });

  test("turning the task flow off again puts the GitHub rules back, and unlinks nothing", async () => {
    await setUpMac(TURN_ON_TASK_FLOW);
    await setUpMac([TASK_FLOW_OFF, GO_AHEAD]);

    assert.match(readInHome(".claude/CLAUDE.md"), /# How a task runs: GitHub branches and pull requests/);

    for (const folder of SKILL_FOLDERS) {
      assert.ok(existsSync(inHome(`${folder}/task-plan`)), folder);
    }
  });

  test.each([
    { answer: "no", answers: [TASK_FLOW_OFF, GO_AHEAD] },

    // The projects folder isn't asked about: the older setup asked.
    { answer: "yes", answers: [TURN_ON, GO_AHEAD] },
  ])("after a $answer, the import lines an older setup wrote go, and your own text stays", async ({ answers }) => {
    const { commonRulesFile, taskFlowRulesFile, projectsClaudeFile } = sandbox.layout;
    const oldText = `${toImportLine(commonRulesFile)}\nMy own rule.\n${toImportLine(taskFlowRulesFile)}\nAnother.\n`;

    writeFileSync(projectsClaudeFile, oldText);

    const { exitCode, output } = await setUpMac(answers);

    assert.equal(exitCode, EXIT_CODES.OK, output);
    assert.equal(readFileSync(projectsClaudeFile, "utf8"), "My own rule.\nAnother.\n");
    assert.equal(readFileSync(`${projectsClaudeFile}.bak`, "utf8"), oldText);
  });
});
