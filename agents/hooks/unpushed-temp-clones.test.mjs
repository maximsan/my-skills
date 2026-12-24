// @ts-check
// The temp-clone warning: commits on no remote in a folder macOS may clear get reported before they are lost.

import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, describe, test } from "vitest";
import { cloneFolders, delivery, unpushedCommits, warningText } from "./unpushed-temp-clones.mjs";

const root = realpathSync.native(mkdtempSync(join(tmpdir(), "temp-clones-")));

afterAll(() => rmSync(root, { recursive: true, force: true }));

/**
 * A new empty folder for one test.
 * @param {string} name the folder's name
 * @returns {string} its path
 */
const scratch = (name) => {
  const folder = join(root, name);

  mkdirSync(folder);

  return folder;
};

/**
 * Runs git as a test user.
 * @param {string} folder the folder git runs in
 * @param {...string} words git's arguments
 */
const git = (folder, ...words) => {
  execFileSync(
    "git",
    ["-C", folder, "-c", "user.name=t", "-c", "user.email=t@t", "-c", "core.hooksPath=/dev/null", ...words],
    { stdio: "ignore" },
  );
};

/**
 * Commits a change to one file.
 * @param {string} folder the repo
 */
function commit(folder) {
  writeFileSync(join(folder, "file.txt"), `${Math.random()}`);
  git(folder, "add", "file.txt");
  git(folder, "commit", "-m", "change");
}

describe("cloneFolders", () => {
  test("finds clones at both depths and skips session scratchpads", () => {
    const folder = scratch("depths");

    for (const clone of ["flat/.git", "wrapped.abc/repo/.git", "claude-501/copy/.git", "too/deep/repo/.git"]) {
      mkdirSync(join(folder, clone), { recursive: true });
    }

    assert.deepEqual(cloneFolders(folder).sort(), [join(folder, "flat"), join(folder, "wrapped.abc", "repo")]);
  });

  test("is empty for a folder that does not exist", () => {
    assert.deepEqual(cloneFolders(join(root, "no-such-folder")), []);
  });
});

describe("unpushedCommits", () => {
  test("counts commits past the remote", () => {
    const folder = scratch("remote");
    const origin = join(folder, "origin");
    const clone = join(folder, "clone");

    mkdirSync(origin);
    git(origin, "init", "-q");
    commit(origin);
    execFileSync("git", ["clone", "-q", origin, clone], { stdio: "ignore" });

    assert.equal(unpushedCommits(clone), 0);

    commit(clone);
    commit(clone);

    assert.equal(unpushedCommits(clone), 2);
  });

  test("is 0 for a repo with no remote", () => {
    const folder = scratch("no-remote");

    git(folder, "init", "-q");
    commit(folder);

    assert.equal(unpushedCommits(folder), 0);
  });

  test("is 0 for a folder that is not a repo", () => {
    assert.equal(unpushedCommits(scratch("not-a-repo")), 0);
  });
});

describe("delivery", () => {
  test("gives Claude Code and Codex plain text at session start", () => {
    assert.deepEqual(delivery({ hook_event_name: "SessionStart" }, "w"), { stream: "stdout", text: "w" });
  });

  test("gives Cursor JSON at session start", () => {
    assert.deepEqual(delivery({ hook_event_name: "sessionStart" }, "w"), {
      stream: "stdout",
      text: "{\"additional_context\":\"w\"}",
    });
  });

  test("tells the person at session end", () => {
    assert.deepEqual(delivery({ hook_event_name: "SessionEnd" }, "w"), { stream: "stderr", text: "w" });
  });
});

describe("warningText", () => {
  test("names each clone and its commits", () => {
    const text = warningText([{ folder: "/private/tmp/a/repo", commits: 7 }]);

    assert.match(text, /\/private\/tmp\/a\/repo: 7 unpushed/);
    assert.match(text, /before restarting/);
  });
});
