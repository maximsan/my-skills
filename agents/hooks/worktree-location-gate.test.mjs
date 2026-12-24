// @ts-check
// The worktree location gate: a worktree an agent makes with a shell command goes directly in that agent's own
// folder in the main checkout. The commands come from Claude Code sessions in a real project; the paths are
// generalised.

import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { mkdtempSync, realpathSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { afterAll, describe, test } from "vitest";
import { BLOCK_EXIT_CODE } from "./lib/agent-event.mjs";
import { worktreeBlockReason } from "./worktree-location-gate.mjs";

const HOOK = fileURLToPath(new URL("worktree-location-gate.mjs", import.meta.url));

// The paths as an agent types them, and as Node resolves them on this system.
const HOME_TYPED = "/Users/owner";
const MAIN_TYPED = `${HOME_TYPED}/projects/my/app`;
const HOME = resolve(HOME_TYPED);
const WORKTREES = resolve(MAIN_TYPED, ".claude/worktrees");
const ADDED_IN_PLACE = ".claude/worktrees/worktree-location-hook";

/**
 * The gate's reason for a command, run in the main checkout unless another folder is given.
 * @param {string} command the shell command
 * @param {string} [workingDirectory] the folder it starts in
 * @returns {string} the reason, or "" when the command may run
 */
const reasonFor = (command, workingDirectory = resolve(MAIN_TYPED)) =>
  worktreeBlockReason({ command, workingDirectory, home: HOME, worktreesFolder: WORKTREES }) ?? "";

describe("worktreeBlockReason", () => {
  test("allows a worktree in .claude/worktrees", () => {
    const command = `git worktree add -b chore/worktree-location-hook ${ADDED_IN_PLACE} origin/main`;

    assert.equal(reasonFor(command), "");
  });

  test("blocks a worktree beside the main checkout", () => {
    const command
      = "git fetch -q origin && git worktree add -b feat/plus-access"
        + " ~/projects/my/app-worktrees/plus-access origin/main"
        + " && ls ~/projects/my/app-worktrees/";

    assert.ok(reasonFor(command).includes(join(WORKTREES, "<name>")), reasonFor(command));
  });

  test("resolves a relative path against the session folder", () => {
    const command
      = "git worktree add -q -b refactor/audit-stack ../app-worktrees/audit-stack origin/main"
        + " && cd ../app-worktrees/audit-stack";

    assert.ok(reasonFor(command).includes(resolve(HOME_TYPED, "projects/my/app-worktrees/audit-stack")));
  });

  test("still checks git -C with a full path", () => {
    const command
      = `git -C ${MAIN_TYPED} worktree add --detach ${HOME_TYPED}/projects/my/app-worktrees/main-check`
        + " origin/main";

    assert.notEqual(reasonFor(command), "");
  });

  test("blocks a path built from a variable until it is written out", () => {
    const command
      = "for u in u1-comments u2-position; do git worktree add -q -b refactor/audit-$u ../app-worktrees/audit-$u"
        + " refactor/audit-cleanups && echo ok $u; done";

    assert.match(reasonFor(command), /uses a variable/);
  });

  test("blocks a relative path after a change of folder", () => {
    const command
      = `cd ${MAIN_TYPED}/.claude/worktrees/app-icon && git worktree add --detach ../scratch-main origin/main`;

    assert.match(reasonFor(command), /changes folder/);
  });

  test("allows a git log that searches for worktree add", () => {
    assert.equal(reasonFor("git log --oneline --grep \"worktree add\""), "");
  });

  test("allows a commit whose message says worktree add", () => {
    const command = "git commit -q -F - <<'EOF'\nchore: block a git worktree add outside .claude/worktrees/\nEOF";

    assert.equal(reasonFor(command), "");
  });

  test("reads grep -C as no change of folder", () => {
    const command
      = "grep -n -C 2 \"worktree add\" docs/quality-checks.md && git worktree add -b chore/worktree-location-hook"
        + " .claude/worktrees/worktree-location-hook origin/main";

    assert.equal(reasonFor(command), "");
  });

  test("blocks a worktree inside another worktree", () => {
    const command = "git worktree add --detach .claude/worktrees/isolation-test origin/main";

    assert.match(reasonFor(command, join(WORKTREES, "worktree-location-hook")), /not directly in/);
  });

  test("blocks a relative path after a cd inside parentheses, or after a pushd", () => {
    const add = "git worktree add .claude/worktrees/isolation-test origin/main";

    assert.match(reasonFor(`(cd ${HOME_TYPED}/projects/my && ${add})`), /changes folder/);
    assert.match(reasonFor(`pushd ${HOME_TYPED}/projects/my && ${add}`), /changes folder/);
  });
});

describe("the hook, run on a real repository", () => {
  const root = realpathSync.native(mkdtempSync(join(tmpdir(), "worktree-gate-")));

  execFileSync("git", ["init", "-q", root]);
  afterAll(() => rmSync(root, { recursive: true, force: true }));

  /**
   * Runs the hook as an agent does.
   * @param {string[]} args the hook's arguments
   * @param {object} event what the agent sends
   * @returns {import("node:child_process").SpawnSyncReturns<string>} the finished hook
   */
  const runHook = (args, event) =>
    spawnSync(process.execPath, [HOOK, ...args], { input: JSON.stringify(event), encoding: "utf8" });

  /**
   * The Bash tool call that adds a worktree from the repo's top folder.
   * @param {string} path the worktree's path
   * @returns {object} the event
   */
  const addWorktree = (path) => ({
    tool_name: "Bash",
    tool_input: { command: `git worktree add -b feat/x ${path} origin/main` },
    cwd: root,
  });

  test("lets each agent add a worktree in its own folder", () => {
    assert.equal(runHook(["claude"], addWorktree(".claude/worktrees/x")).status, 0);
    assert.equal(runHook(["codex"], addWorktree(".codex/worktrees/x")).status, 0);
    assert.equal(runHook(["opencode"], addWorktree(".opencode/worktrees/x")).status, 0);
  });

  test("blocks a worktree in another agent's folder", () => {
    const hookRun = runHook(["codex"], addWorktree(".claude/worktrees/x"));

    assert.equal(hookRun.status, BLOCK_EXIT_CODE);
    assert.ok(hookRun.stderr.includes(join(root, ".codex", "worktrees")), hookRun.stderr);
  });

  test("answers Cursor in JSON", () => {
    const event = { hook_event_name: "beforeShellExecution", command: "git worktree add ../x", cwd: root };

    assert.equal(JSON.parse(runHook(["cursor"], event).stdout).permission, "deny");
  });

  test("reports a missing agent name without blocking the command", () => {
    const hookRun = runHook([], addWorktree("../x"));

    assert.equal(hookRun.status, 1);
    assert.match(hookRun.stderr, /Name the agent/);
  });
});
