// @ts-check

import assert from "node:assert/strict";
import { dirname, join } from "node:path";
import { describe, test } from "vitest";
import {
  DOCKER_MISSING,
  HOOK_SETTINGS,
  LINUX_IMAGE,
  linuxImageArgs,
  linuxTestArgs,
  pushChecks,
  pushedCommits,
  withoutGitVariables,
} from "./push-checks.mjs";

// This repo, and two of its commits.
const REPO = dirname(import.meta.dirname);
const GIT_FOLDER = join(REPO, ".git");
const COMMIT = "6122dc2ae56821b4ff87f7720cd83dae2a3599a9";

/**
 * A stand-in for running programs: records each call and answers with the exit status `statusOf` gives.
 * @param {(program: string, args: string[]) => number} statusOf  the exit status of each call
 * @returns {{ calls: { program: string, args: string[], env: NodeJS.ProcessEnv | undefined }[], printed: string[],
 *   run: import('./push-checks.mjs').Runner, print: (line: string) => void }} the calls and lines so far, and the
 *   stand-ins to pass
 */
function recorder(statusOf) {
  /** @type {{ program: string, args: string[], env: NodeJS.ProcessEnv | undefined }[]} */
  const calls = [];

  /** @type {string[]} */
  const printed = [];

  return {
    calls,
    printed,

    /**
     * Records the call.
     * @type {import('./push-checks.mjs').Runner}
     */
    run: (program, args, options) => {
      calls.push({ program, args, env: options?.env });

      return statusOf(program, args);
    },

    /**
     * Records the line.
     * @param {string} line  a line the checks print
     */
    print: (line) => {
      printed.push(line);
    },
  };
}

const OTHER_COMMIT = "01d2364516c94b2e45aac59b08f5c0ee481dbbc6";
const NO_COMMIT = "0".repeat(COMMIT.length);
const target = { repo: REPO, gitFolder: GIT_FOLDER, commits: [COMMIT] };

describe("pushChecks", () => {
  test("stops the push with one line when Docker isn't running, before pnpm check", () => {
    const { calls, printed, run, print } = recorder((program) => (program === "docker" ? 1 : 0));

    assert.equal(pushChecks({ ...target, run, print, env: {} }), 1);
    assert.deepEqual(printed, [DOCKER_MISSING]);
    assert.deepEqual(calls.map(({ program, args }) => [program, args[0]]), [["docker", "info"]]);
  });

  test("stops the push when pnpm check fails, without the Linux run", () => {
    const { calls, run, print } = recorder((program) => (program === "pnpm" ? 2 : 0));

    assert.equal(pushChecks({ ...target, run, print, env: {} }), 2);
    assert.deepEqual(calls.map(({ program }) => program), ["docker", "pnpm"]);
  });

  test("runs nothing when the push only deletes branches", () => {
    const { calls, run, print } = recorder(() => 0);

    assert.equal(pushChecks({ ...target, commits: [], run, print, env: {} }), 0);
    assert.deepEqual(calls, []);
  });

  test("tests each pushed commit on Linux, and stops at the first that fails", () => {
    const { calls, run, print } = recorder((program, args) => (args.includes(`COMMIT=${COMMIT}`) ? 1 : 0));

    const commits = [OTHER_COMMIT, COMMIT, "f".repeat(COMMIT.length)];

    assert.equal(pushChecks({ ...target, commits, run, print, env: {} }), 1);
    assert.deepEqual(calls.filter(({ args }) => args[0] === "run").length, 2);
  });

  test("stops the push when the Linux image can't be built, before any Linux run", () => {
    const { calls, run, print } = recorder((program, args) => (program === "docker" && args[0] === "build" ? 3 : 0));

    assert.equal(pushChecks({ ...target, run, print, env: {} }), 3);
    assert.equal(calls.filter(({ args }) => args[0] === "run").length, 0);
  });

  test("stops the push when the Linux tests fail", () => {
    const { run, print } = recorder((program, args) => (program === "docker" && args[0] === "run" ? 1 : 0));

    assert.equal(pushChecks({ ...target, run, print, env: {} }), 1);
  });

  test("runs pnpm check without git's variables, then the Linux tests, and lets the push go on", () => {
    const { calls, run, print } = recorder(() => 0);
    const env = { PATH: "/usr/bin", GIT_DIR: "/elsewhere/.git", GIT_INDEX_FILE: "/elsewhere/index" };

    assert.equal(pushChecks({ ...target, run, print, env }), 0);
    assert.deepEqual(calls.map(({ program, args }) => [program, args[0]]), [
      ["docker", "info"],
      ["pnpm", "check"],
      ["docker", "build"],
      ["docker", "run"],
    ]);
    assert.deepEqual(calls[1]?.env, { PATH: "/usr/bin" });
  });
});

describe("linuxImageArgs", () => {
  test("builds the Linux image from the Dockerfile in tools/, on the newest base image", () => {
    const args = linuxImageArgs(REPO);

    assert.equal(args[0], "build");
    assert.ok(args.includes("--pull"), "--pull fetches a newer node:26-alpine, and with it a newer git");
    assert.deepEqual(args.slice(args.indexOf("--tag"), args.indexOf("--tag") + 2), ["--tag", LINUX_IMAGE]);

    const dockerfile = join(REPO, "tools", "linux-tests.Dockerfile");

    assert.deepEqual(args.slice(args.indexOf("--file"), args.indexOf("--file") + 2), ["--file", dockerfile]);
    assert.equal(args.at(-1), join(REPO, "tools"));
  });
});

describe("linuxTestArgs", () => {
  test("tests the pushed commit in a fresh container of the Linux image, read-only, as a user without root", () => {
    const args = linuxTestArgs(GIT_FOLDER, COMMIT);

    assert.equal(args[0], "run");
    assert.ok(args.includes("--init"), "--init cleans up finished child programs");
    assert.deepEqual(args.slice(args.indexOf("-u"), args.indexOf("-u") + 2), ["-u", "node"]);
    assert.ok(args.includes(`${GIT_FOLDER}:/repo.git:ro`));
    assert.ok(args.includes(`COMMIT=${COMMIT}`));
    assert.ok(args.includes(LINUX_IMAGE));
    assert.match(args.at(-1) ?? "", /pnpm" test$/);
  });
});

describe("pushedCommits", () => {
  test("names each commit git pushes, once, and leaves out a deleted branch", () => {
    const stdin = [
      `refs/heads/feat/move-devkit ${COMMIT} refs/heads/feat/move-devkit ${OTHER_COMMIT}`,
      `refs/heads/fix/old ${NO_COMMIT} refs/heads/fix/old ${OTHER_COMMIT}`,
      `refs/tags/v1 ${COMMIT} refs/tags/v1 ${NO_COMMIT}`,
      "",
    ].join("\n");

    assert.deepEqual(pushedCommits(stdin), [COMMIT]);
  });

  test("is empty when git names nothing to push", () => {
    assert.deepEqual(pushedCommits(""), []);
  });
});

describe("withoutGitVariables", () => {
  test("keeps every variable but git's own", () => {
    assert.deepEqual(withoutGitVariables({ HOME: "/Users/me", GIT_DIR: ".git", GIT_WORK_TREE: "." }), {
      HOME: "/Users/me",
    });
  });
});

describe("HOOK_SETTINGS", () => {
  test("names the push checks as one pre-push hook, run only where the tool and node exist", () => {
    assert.deepEqual(HOOK_SETTINGS, [
      ["hook.push-checks.event", "pre-push"],
      [
        "hook.push-checks.command",
        "test -f tools/push-checks.mjs && command -v node >/dev/null || exit 0; exec node tools/push-checks.mjs",
      ],
    ]);
  });
});
