import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, test } from "vitest";

/** Loaded before the script, so the script sees a Linux system on any machine. */
const ON_LINUX = "data:text/javascript,Object.defineProperty(process, 'platform', { value: 'linux' });";

/** Long enough for a script that stops at once; a script that starts its audit runs far longer. */
const STOP_MS = 20_000;

/**
 * Runs one of the skill's scripts as its own process on a pretend Linux system.
 * @param {string} script the script's file name, such as `disk-audit.mjs`
 * @param {string[]} args the script's arguments
 * @returns {{status: number | null, stdout: string, stderr: string}} the exit code and what the script printed
 */
function runOnLinux(script, args) {
  const { status, stdout, stderr } = spawnSync(
    process.execPath,
    ["--import", ON_LINUX, join(import.meta.dirname, script), ...args],
    { encoding: "utf8", timeout: STOP_MS },
  );

  return { status, stdout, stderr };
}

describe("on a system other than macOS", () => {
  test("disk-audit.mjs prints one line saying it needs macOS and exits 1", () => {
    const { status, stdout, stderr } = runOnLinux("disk-audit.mjs", []);

    assert.equal(stdout, "");
    assert.equal(stderr, "disk-audit.mjs works only on macOS, and this system is linux.\n");
    assert.equal(status, 1);
  }, STOP_MS * 2);

  test("worktree-audit.mjs prints one line saying it needs macOS and exits 1", () => {
    const root = mkdtempSync(join(tmpdir(), "worktree-audit-"));

    try {
      const { status, stdout, stderr } = runOnLinux("worktree-audit.mjs", [root]);

      assert.equal(stdout, "");
      assert.equal(stderr, "worktree-audit.mjs works only on macOS, and this system is linux.\n");
      assert.equal(status, 1);
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  }, STOP_MS * 2);
});
