// @ts-check

import assert from "node:assert/strict";
import { chmodSync } from "node:fs";
import { join } from "node:path";
import { afterAll, afterEach, describe, test, vi } from "vitest";
import {
  groupOf,
  homebrewFolder,
  outsideHome,
  parseDu,
  windowsHolding,
} from "../../lib/commands/disk-audit.mjs";
import { HOST_RULES } from "../../lib/shared/platform.mjs";
import { runCli, tempWorkspace } from "../setup.mjs";
import { write } from "../utils.mjs";

const { root: workspace, cleanup } = tempWorkspace("disk-audit");
const DAY_IN_MS = 86_400_000;
const NOW = 1_000 * DAY_IN_MS;
const ON_WINDOWS = HOST_RULES.name === "win32";

afterAll(cleanup);

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("groupOf", () => {
  // Built with the host's separator, as the audit's own walk builds them.
  const home = join("/Users", "me");

  test("keeps three levels below the home folder", () => {
    const file = join(home, ".codex", "worktrees", "one", "brewpath", "lib", "a.dart");

    assert.equal(groupOf(file, home), join("~", ".codex", "worktrees", "one"));
  });

  test("keeps three levels of a path outside it", () => {
    const folder = join("/opt", "homebrew", "Cellar", "qt", "6", "lib");

    assert.equal(groupOf(folder, home), join("/opt", "homebrew", "Cellar"));
  });

  test("reads a home-like prefix as outside", () => {
    assert.equal(groupOf(join("/Users", "meg", "a", "b", "c", "d"), home), join("/Users", "meg", "a"));
  });
});

describe("windowsHolding", () => {
  test("lists every window the date falls in", () => {
    assert.deepEqual(windowsHolding(NOW - DAY_IN_MS, NOW, [7, 14]), [7, 14]);
    assert.deepEqual(windowsHolding(NOW - 10 * DAY_IN_MS, NOW, [7, 14]), [14]);
    assert.deepEqual(windowsHolding(NOW - 20 * DAY_IN_MS, NOW, [7, 14]), []);
  });

  test("leaves out a broken future date", () => {
    assert.deepEqual(windowsHolding(NOW + 9_000 * DAY_IN_MS, NOW, [7, 14]), []);
  });
});

describe("parseDu", () => {
  test("reads kilobytes as bytes, largest first, with tabs in no folder name", () => {
    assert.deepEqual(parseDu("1\t/small\n3\t/with space\n"), [["/with space", 3072], ["/small", 1024]]);
  });

  test("is empty for empty output", () => {
    assert.deepEqual(parseDu(""), []);
  });
});

// A stand-in `brew` is a shell script, which Windows doesn't run; the disk audit runs only on macOS anyway.
describe.skipIf(ON_WINDOWS)("the Homebrew folder", () => {
  test("comes from brew --prefix, and is measured with the folders outside the home folder", async () => {
    const bin = join(workspace, "bin");
    const brew = join(bin, "brew");

    write(brew, "#!/bin/sh\necho /custom/homebrew\n");
    chmodSync(brew, 0o755);
    vi.stubEnv("PATH", `${bin}:/bin:/usr/bin`);

    const folder = await homebrewFolder();

    assert.equal(folder, "/custom/homebrew");
    assert.deepEqual(outsideHome(folder), [
      "/Applications",
      "/custom/homebrew",
      "/Library",
      "/private/var",
      "/private/tmp",
      "/System/Library/AssetsV2",
    ]);
  });

  test("is left out when Homebrew isn't installed", async () => {
    vi.stubEnv("PATH", join(workspace, "empty"));

    const folder = await homebrewFolder();

    assert.equal(folder, null);
    assert.deepEqual(outsideHome(folder), [
      "/Applications",
      "/Library",
      "/private/var",
      "/private/tmp",
      "/System/Library/AssetsV2",
    ]);
  });
});

describe("on a system other than macOS", () => {
  /** Loaded before devkit, so devkit's platform rules are Linux's on any machine. */
  const ON_LINUX = "data:text/javascript,Object.defineProperty(process, 'platform', { value: 'linux' });";

  test("devkit disk-audit prints one line saying it needs macOS and exits 1", () => {
    const { status, stdout, stderr } = runCli(["disk-audit"], {
      cwd: workspace,
      stateDir: join(workspace, "state"),
      nodeOptions: ["--import", ON_LINUX],
    });

    assert.equal(stderr, "");
    assert.equal(stdout, "disk-audit works only on macOS, and this system is linux.\n");
    assert.equal(status, 1);
  });
});
