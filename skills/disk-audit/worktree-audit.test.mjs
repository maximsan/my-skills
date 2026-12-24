import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, test } from "vitest";

import { isInUse, isRecent, oneFolderPerRepo, parseWorktrees, STATUS, statusOf } from "./worktree-audit.mjs";

const CLEAN = { inUse: false, changes: 0, merged: false, onGitHub: false, recent: false };
const NOW = Date.parse("2026-11-05T12:00:00Z");

describe("parseWorktrees", () => {
  test("reads a branch, a detached worktree and a stale record", () => {
    const porcelain = [
      "worktree /repo\nHEAD aaa\nbranch refs/heads/main\n",
      "worktree /wt/one\nHEAD bbb\nbranch refs/heads/feat/one\n",
      "worktree /wt/two\nHEAD ccc\ndetached\n",
      "worktree /tmp/gone\nHEAD ddd\ndetached\nprunable gitdir file points to non-existent location\n",
    ].join("\n");

    assert.deepEqual(parseWorktrees(porcelain), [
      { folder: "/repo", branch: "main", prunable: false },
      { folder: "/wt/one", branch: "feat/one", prunable: false },
      { folder: "/wt/two", branch: null, prunable: false },
      { folder: "/tmp/gone", branch: null, prunable: true },
    ]);
  });

  test("is empty when git printed nothing", () => {
    assert.deepEqual(parseWorktrees(""), []);
  });
});

describe("statusOf", () => {
  test("a running process outranks everything", () => {
    assert.equal(statusOf({ inUse: true, changes: 3, merged: true, onGitHub: true, recent: true }), STATUS.inUse);
  });

  test("uncommitted changes outrank a merged commit", () => {
    assert.equal(statusOf({ ...CLEAN, changes: 1, merged: true }), STATUS.changes);
  });

  test("a merged commit whose branch left GitHub is merged", () => {
    assert.equal(statusOf({ ...CLEAN, merged: true }), STATUS.merged);
  });

  test("a branch tip on GitHub is pushed", () => {
    assert.equal(statusOf({ ...CLEAN, onGitHub: true }), STATUS.pushed);
  });

  test("a commit GitHub does not have is unpushed", () => {
    assert.equal(statusOf(CLEAN), STATUS.unpushed);
  });

  test("a just-started worktree on a commit in main is recent, not merged", () => {
    assert.equal(statusOf({ ...CLEAN, merged: true, onGitHub: true, recent: true }), STATUS.recent);
  });

  test("unpushed work stays unpushed however recent it is", () => {
    assert.equal(statusOf({ ...CLEAN, recent: true }), STATUS.unpushed);
  });
});

describe("isRecent", () => {
  test("counts a date inside the window", () => {
    assert.ok(isRecent("2026-11-01", NOW));
  });

  test("leaves out an older date", () => {
    assert.ok(!isRecent("2026-10-22", NOW));
  });
});

describe("isInUse", () => {
  test("matches the folder and folders inside it", () => {
    assert.ok(isInUse("/wt/one", new Set(["/wt/one"])));
    assert.ok(isInUse("/wt/one", new Set(["/wt/one/lib"])));
  });

  test("ignores a folder that only shares a prefix", () => {
    assert.ok(!isInUse("/wt/one", new Set(["/wt/one-more"])));
  });
});

describe("oneFolderPerRepo", () => {
  /** @type {string[]} */
  const made = [];

  afterEach(() => {
    for (const folder of made.splice(0)) {
      rmSync(folder, { recursive: true, force: true });
    }
  });

  /** A `GIT_DIR` set by a git hook around the tests would point these commands at the outer repo. */
  const withoutGitVariables = Object.fromEntries(
    Object.entries(process.env).filter(([name]) => !name.startsWith("GIT_")),
  );

  /**
   * Runs `git` in `folder`, with an author set so a commit works on a machine without one.
   * @param {string} folder the folder to run it in
   * @param {string[]} args the `git` arguments
   */
  function git(folder, args) {
    execFileSync("git", ["-c", "user.name=test", "-c", "user.email=test@example.com", ...args], {
      cwd: folder,
      env: withoutGitVariables,
      stdio: "ignore",
    });
  }

  /**
   * A new repo with one commit, in `folder`.
   * @param {string} folder where the repo goes
   */
  function makeRepo(folder) {
    mkdirSync(folder);
    git(folder, ["init", "--quiet"]);
    git(folder, ["commit", "--quiet", "--allow-empty", "--message", "start"]);
  }

  test("a linked worktree adds no second folder, also under another searched folder", () => {
    const projects = mkdtempSync(join(tmpdir(), "worktree-audit-"));
    const codexWorktrees = mkdtempSync(join(tmpdir(), "worktree-audit-"));

    made.push(projects, codexWorktrees);
    makeRepo(join(projects, "app"));
    git(join(projects, "app"), ["worktree", "add", "--quiet", join(projects, "app-feature"), "-b", "feature"]);
    git(join(projects, "app"), ["worktree", "add", "--quiet", join(codexWorktrees, "app-fix"), "-b", "fix"]);

    assert.deepEqual(oneFolderPerRepo([codexWorktrees, projects]), [join(codexWorktrees, "app-fix")]);
  });

  test("two repos give two folders", () => {
    const root = mkdtempSync(join(tmpdir(), "worktree-audit-"));

    made.push(root);
    makeRepo(join(root, "app"));
    makeRepo(join(root, "site"));

    assert.deepEqual(oneFolderPerRepo([root]).sort(), [join(root, "app"), join(root, "site")]);
  });
});
