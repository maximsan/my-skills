import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { chmodSync, existsSync, mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { delimiter, join } from "node:path";
import { afterEach, describe, test } from "vitest";

import {
  isInUse,
  isRecent,
  oneFolderPerRepo,
  parseWorktrees,
  foldersFromLsof,
  foldersFromProc,
  STATUS,
  statusOf,
} from "./worktree-audit.mjs";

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

/** @type {string[]} the temporary folders a test made, removed after it */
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

describe("oneFolderPerRepo", () => {
  test("keeps one folder for a repo whose worktrees sit in two searched folders", () => {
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

describe("process folders", () => {
  test("lsof's listing gives each process's folder", () => {
    const listing = "p412\nfcwd\nn/wt/one\np977\nfcwd\nn/wt/two";

    assert.deepEqual(foldersFromLsof(listing), ["/wt/one", "/wt/two"]);
    assert.deepEqual(foldersFromLsof(null), []);
  });

  // Windows makes a symbolic link only with extra rights. Root reads every folder, whatever its permissions.
  test.skipIf(process.platform === "win32" || process.getuid?.() === 0)(
    "/proc gives each process's folder, skipping a link it may not read",
    () => {
      const proc = mkdtempSync(join(tmpdir(), "worktree-audit-proc-"));

      made.push(proc);
      mkdirSync(join(proc, "412"));
      symlinkSync("/wt/one", join(proc, "412", "cwd"));
      mkdirSync(join(proc, "977"));
      symlinkSync("/wt/other-user", join(proc, "977", "cwd"));
      mkdirSync(join(proc, "self"));
      symlinkSync("/wt/self", join(proc, "self", "cwd"));
      chmodSync(join(proc, "977"), 0o000);

      try {
        assert.deepEqual(foldersFromProc(proc), ["/wt/one"]);
      } finally {
        chmodSync(join(proc, "977"), 0o755);
      }
    },
  );

  test("a missing /proc gives no folder", () => {
    assert.deepEqual(foldersFromProc(join(tmpdir(), "worktree-audit-no-proc")), []);
  });
});

// Windows makes a symbolic link only with extra rights, and finds the home folder through USERPROFILE, not HOME.
describe.skipIf(process.platform === "win32")("worktree-audit.mjs without lsof and sqlite3", () => {
  const SCRIPT = join(import.meta.dirname, "worktree-audit.mjs");
  const IN_USE_WARNING = "Warning: neither lsof nor /proc lists the running processes, so no worktree shows "
    + "\"in use\". A worktree in use may look free.";
  const CODEX_WARNING = "Warning: sqlite3 can't read ~/.codex/state_5.sqlite, so the CODEX CHAT column is empty. "
    + "A worktree with an open Codex chat may look free.";

  /**
   * A folder whose only program is `git`, for a PATH without `lsof`, `sqlite3` and `gh`.
   * @returns {string} the folder
   */
  function folderWithOnlyGit() {
    const bin = mkdtempSync(join(tmpdir(), "worktree-audit-bin-"));
    const gitFolder = (process.env.PATH ?? "").split(delimiter).find((folder) => existsSync(join(folder, "git")));

    made.push(bin);
    assert.ok(gitFolder, "git is on the PATH");
    symlinkSync(join(gitFolder, "git"), join(bin, "git"));

    return bin;
  }

  test("warns once for each column it can't fill on this system, and still prints the worktree", () => {
    const home = mkdtempSync(join(tmpdir(), "worktree-audit-home-"));
    const projects = mkdtempSync(join(tmpdir(), "worktree-audit-"));

    made.push(home, projects);
    mkdirSync(join(home, ".codex"));
    writeFileSync(join(home, ".codex", "state_5.sqlite"), "");
    makeRepo(join(projects, "app"));
    git(join(projects, "app"), ["worktree", "add", "--quiet", join(projects, "app-feature"), "-b", "feature"]);

    const { status, stdout, stderr } = spawnSync(process.execPath, [SCRIPT, projects], {
      encoding: "utf8",
      env: { ...withoutGitVariables, PATH: folderWithOnlyGit(), HOME: home },
    });
    const warnings = existsSync("/proc") ? [CODEX_WARNING] : [IN_USE_WARNING, CODEX_WARNING];

    assert.equal(status, 0);
    assert.match(stdout, /\tfeature\t/);
    assert.deepEqual(stderr.split("\n").filter(Boolean), warnings);
  });
});
