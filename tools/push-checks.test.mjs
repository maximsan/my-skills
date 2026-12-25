// @ts-check

import assert from "node:assert/strict";
import { describe, test } from "vitest";
import { DOCKER_MISSING, hookSettings, linuxTestArgs, pushChecks, withoutGitVariables } from "./push-checks.mjs";

const REPO = "/Users/me/projects/skills";
const GIT_FOLDER = "/Users/me/projects/skills/.git";
const COMMIT = "6122dc2f0e1d2c3b4a5968778695a4b3c2d1e0f9";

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

const target = { repo: REPO, gitFolder: GIT_FOLDER, commit: COMMIT };

describe("pushChecks", () => {
  test("stops the push with one line when Docker isn't running, before the long checks", () => {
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
      ["docker", "run"],
    ]);
    assert.deepEqual(calls[1]?.env, { PATH: "/usr/bin" });
  });
});

describe("linuxTestArgs", () => {
  test("tests the pushed commit in a fresh Node 26 container, read-only, as a user without root", () => {
    const args = linuxTestArgs(GIT_FOLDER, COMMIT);

    assert.equal(args[0], "run");
    assert.ok(args.includes("--init"), "--init cleans up finished child programs");
    assert.deepEqual(args.slice(args.indexOf("-u"), args.indexOf("-u") + 2), ["-u", "node"]);
    assert.ok(args.includes(`${GIT_FOLDER}:/repo.git:ro`));
    assert.ok(args.includes(`COMMIT=${COMMIT}`));
    assert.ok(args.includes("node:26"));
    assert.match(args.at(-1) ?? "", /pnpm" test$/);
  });
});

describe("withoutGitVariables", () => {
  test("keeps every variable but git's own", () => {
    assert.deepEqual(withoutGitVariables({ HOME: "/Users/me", GIT_DIR: ".git", GIT_WORK_TREE: "." }), {
      HOME: "/Users/me",
    });
  });
});

describe("hookSettings", () => {
  test("names the push checks as one pre-push hook in the repo's own git config", () => {
    assert.deepEqual(hookSettings(), [
      ["hook.push-checks.event", "pre-push"],
      ["hook.push-checks.command", "test -f tools/push-checks.mjs || exit 0; exec node tools/push-checks.mjs"],
    ]);
  });
});
