// @ts-check

import assert from "node:assert/strict";
import { chmodSync, existsSync, mkdirSync, symlinkSync } from "node:fs";
import { delimiter, join } from "node:path";
import { afterAll, afterEach, describe, test, vi } from "vitest";
import {
  foldersFromLsof,
  foldersFromProc,
  IN_USE_WARNING,
  isInUse,
  isRecent,
  main,
  parseWorktrees,
  processFolders,
  STATUS,
  statusOf,
} from "../../lib/commands/worktree-audit.mjs";
import { tempWorkspace, testContext } from "../setup.mjs";
import { HOST_RULES } from "../../lib/shared/platform.mjs";
import { git, makeRepo, write } from "../utils.mjs";

const { root: workspace, cleanup } = tempWorkspace("worktree-audit");
const stateDir = join(workspace, "state");
const CLEAN = { inUse: false, changes: 0, merged: false, onGitHub: false, recent: false };
const NOW = Date.parse("2026-11-05T12:00:00Z");
const ON_WINDOWS = HOST_RULES.name === "win32";

afterEach(() => {
  vi.unstubAllEnvs();
});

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

describe("process folders", () => {
  test("lsof's listing gives each process's folder", () => {
    assert.deepEqual(foldersFromLsof("p412\nfcwd\nn/wt/one\np977\nfcwd\nn/wt/two"), ["/wt/one", "/wt/two"]);
    assert.deepEqual(foldersFromLsof(null), []);
  });

  // Windows ignores the read bits chmod sets, and makes a symbolic link only with extra rights. Root reads every
  // folder, whatever its permissions.
  test.skipIf(ON_WINDOWS || process.getuid?.() === 0)(
    "/proc gives each process's folder, skipping a link it may not read",
    async () => {
      const proc = join(workspace, "proc");

      mkdirSync(join(proc, "412"), { recursive: true });
      symlinkSync("/wt/one", join(proc, "412", "cwd"));
      mkdirSync(join(proc, "977"));
      symlinkSync("/wt/other-user", join(proc, "977", "cwd"));
      mkdirSync(join(proc, "self"));
      symlinkSync("/wt/self", join(proc, "self", "cwd"));
      chmodSync(join(proc, "977"), 0o000);

      try {
        assert.deepEqual(await foldersFromProc(proc), ["/wt/one"]);
      } finally {
        chmodSync(join(proc, "977"), 0o755);
      }
    },
  );

  test("a missing /proc gives no folder", async () => {
    assert.deepEqual(await foldersFromProc(join(workspace, "no-proc")), []);
  });

  // Windows makes a symbolic link only with extra rights.
  test.skipIf(ON_WINDOWS)("without lsof, reads program folders from the /proc the platform rules give", async () => {
    const links = join(workspace, "proc-links");

    mkdirSync(join(links, "412"), { recursive: true });
    symlinkSync("/wt/one", join(links, "412", "cwd"));
    vi.stubEnv("PATH", join(workspace, "no-programs"));

    assert.deepEqual([...await processFolders(links)], ["/wt/one"]);
    assert.deepEqual([...await processFolders(null)], []);
  });
});

// Windows makes a symbolic link to git only with extra rights, and runs no shell script as a program.
describe.skipIf(ON_WINDOWS)("main, by what lists the running processes", () => {
  /**
   * A folder holding a link to `git`, for a PATH without the system's own programs.
   * @param {string} bin  the folder to make
   * @returns {string} the folder
   */
  function folderWithGit(bin) {
    const gitFolder = (process.env.PATH ?? "").split(delimiter).find((folder) => existsSync(join(folder, "git")));

    assert.ok(gitFolder, "git is on the PATH");
    mkdirSync(bin, { recursive: true });
    symlinkSync(join(gitFolder, "git"), join(bin, "git"));

    return bin;
  }

  test("without lsof, warns where the platform rules name no process links, and prints the worktree", async () => {
    const root = join(workspace, "no-lsof");
    const app = makeRepo(root, "app");

    git(app, "worktree", "add", "--quiet", join(root, "app-feature"), "-b", "feature");
    vi.stubEnv("PATH", folderWithGit(join(workspace, "bin-git-only")));

    const { context, output } = testContext({ cwd: root, stateDir });

    assert.equal(await main([], context), 0, output());
    assert.match(output(), /\tfeature\t/);

    const warnings = output().split("\n").filter((line) => line === IN_USE_WARNING);

    assert.equal(warnings.length, HOST_RULES.processFolderLinks === null ? 1 : 0);
  });

  test("lsof's folders mark a worktree in use, with no warning", async () => {
    const root = join(workspace, "with-lsof");
    const app = makeRepo(root, "app");
    const busy = join(root, "app-busy");

    git(app, "worktree", "add", "--quiet", busy, "-b", "busy");

    const bin = folderWithGit(join(workspace, "bin-lsof"));

    write(join(bin, "lsof"), `#!/bin/sh\nprintf 'p412\\nfcwd\\nn%s\\n' '${busy}'\n`);
    chmodSync(join(bin, "lsof"), 0o755);
    vi.stubEnv("PATH", bin);

    const { context, output } = testContext({ cwd: root, stateDir });

    assert.equal(await main([], context), 0, output());
    assert.match(output(), new RegExp(`^${STATUS.inUse}\t.*\tbusy\t`, "m"));
    assert.doesNotMatch(output(), /Warning/);
  });
});
