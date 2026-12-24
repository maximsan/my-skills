// @ts-check

import assert from "node:assert/strict";
import { join } from "node:path";
import { afterAll, describe, test } from "vitest";
import {
  isInUse,
  isRecent,
  main,
  parseWorktrees,
  STATUS,
  statusOf,
} from "../../lib/commands/worktree-audit.mjs";
import { tempWorkspace, testContext } from "../setup.mjs";
import { git, makeRepo } from "../utils.mjs";

const { root: workspace, cleanup } = tempWorkspace("worktree-audit");
const stateDir = join(workspace, "state");
const CLEAN = { inUse: false, changes: 0, merged: false, onGitHub: false, recent: false };
const NOW = Date.parse("2026-11-05T12:00:00Z");

afterAll(cleanup);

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

describe("main", () => {
  /**
   * The rows main printed after its header, one per worktree.
   * @param {string} output  everything main printed
   * @returns {string[]} the rows
   */
  const rowsOf = (output) => output.split("\n").slice(1).filter((line) => line.includes("\t"));

  test("lists each worktree once, for a repo deep below the current folder with worktrees in two folders", async () => {
    const projects = join(workspace, "projects");
    const elsewhere = join(workspace, "elsewhere");
    const app = makeRepo(join(projects, "group", "team", "area"), "app");

    git(app, "worktree", "add", "--quiet", join(projects, "group", "team", "area", "app-feature"), "-b", "feature");
    git(app, "worktree", "add", "--quiet", join(elsewhere, "app-fix"), "-b", "fix");

    const { context, output } = testContext({ cwd: projects, stateDir });

    assert.equal(await main([elsewhere, projects], context), 0, output());

    const [header] = output().split("\n");
    const rows = rowsOf(output());

    assert.equal(header, ["STATUS", "GB", "TOUCHED", "BRANCH", "FOLDER"].join("\t"));
    assert.equal(rows.length, 2, output());
    assert.equal(rows.filter((row) => /\tfeature\t.*app-feature$/.test(row)).length, 1, output());
    assert.equal(rows.filter((row) => /\tfix\t.*app-fix$/.test(row)).length, 1, output());
  });

  test("searches the current folder when no folder is named", async () => {
    const projects = join(workspace, "current");
    const site = makeRepo(join(projects, "one", "two"), "site");

    git(site, "worktree", "add", "--quiet", join(projects, "one", "site-draft"), "-b", "draft");

    const { context, output } = testContext({ cwd: projects, stateDir });

    assert.equal(await main([], context), 0, output());
    assert.deepEqual(rowsOf(output()).map((row) => row.split("\t").at(-2)), ["draft"]);
  });

  test("audits the repo whose top folder is the current folder, with a worktree in a dot-folder", async () => {
    const tool = makeRepo(join(workspace, "own"), "tool");

    git(tool, "worktree", "add", "--quiet", join(tool, ".claude", "worktrees", "spike"), "-b", "spike");

    const { context, output } = testContext({ cwd: tool, stateDir });

    assert.equal(await main([], context), 0, output());
    assert.deepEqual(rowsOf(output()).map((row) => row.split("\t").at(-2)), ["spike"]);
  });

  test("two repos give the worktrees of both", async () => {
    const root = join(workspace, "two-repos");
    const app = makeRepo(root, "app");
    const site = makeRepo(root, "site");

    git(app, "worktree", "add", "--quiet", join(root, "app-one"), "-b", "one");
    git(site, "worktree", "add", "--quiet", join(root, "site-two"), "-b", "two");

    const { context, output } = testContext({ cwd: root, stateDir });

    assert.equal(await main([], context), 0, output());
    assert.deepEqual(rowsOf(output()).map((row) => row.split("\t").at(-2)).sort(), ["one", "two"]);
  });
});
