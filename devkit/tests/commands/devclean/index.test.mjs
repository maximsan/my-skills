// @ts-check

import { afterAll, afterEach, test, vi } from "vitest";
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { main } from "../../../lib/commands/devclean/index.mjs";
import { runCli, tempWorkspace, testContext } from "../../setup.mjs";
import { backdate, makeRepo, write } from "../../utils.mjs";

const { root: workspace, cleanup } = tempWorkspace("devclean");

afterAll(cleanup);

test("applied cleanup removes old temp entries, records the run, and --due goes quiet", async () => {
  const root = join(workspace, "cli");

  makeRepo(root, "app");

  // Windows accepts a temp folder only inside <home>\AppData\Local\Temp; the workspace, inside the system temp
  // folder, is accepted on macOS and Linux too.
  const home = join(workspace, "home");
  const tempDir = join(home, "AppData", "Local", "Temp");

  write(join(tempDir, "old.tmp"));
  backdate(join(tempDir, "old.tmp"), 30);
  write(join(tempDir, "new.tmp"));

  const stateDir = join(workspace, "state");
  const before = testContext({ cwd: root, stateDir, home, tempDir });

  assert.equal(await main(["--due"], before.context), 0);
  assert.match(before.output(), /no cleanup recorded/);

  const applied = testContext({ cwd: root, stateDir, home, tempDir });

  assert.equal(await main(["--only", "temp"], applied.context), 0, applied.output());
  assert.equal(existsSync(join(tempDir, "old.tmp")), false);
  assert.equal(existsSync(join(tempDir, "new.tmp")), true);

  const later = testContext({ cwd: root, stateDir, home, tempDir });

  assert.equal(await main(["--due"], later.context), 0);
  assert.equal(later.output(), "");
});

test("as a process: --due reminds on a fresh state, and an unknown section is refused", () => {
  const root = join(workspace, "process");
  const stateDir = join(workspace, "process-state");

  makeRepo(root, "app");

  /**
   * Run devclean as a child process in the test's repos folder.
   * @param {...string} args  command-line arguments
   * @returns {import('node:child_process').SpawnSyncReturns<string>} exit status and output
   */
  const devclean = (...args) => runCli(["devclean", ...args], { cwd: root, stateDir });

  assert.match(devclean("--due").stdout, /no cleanup recorded/);
  assert.equal(devclean("--only", "temp,home").status, 2);
});

test("the cache section offers the pnpm store and the bun cache, each through its own command", async () => {
  const root = join(workspace, "caches");
  const home = join(workspace, "caches-home");

  makeRepo(root, "app");
  write(join(home, "pnpm-store", "v11", "file"));

  // Every cache sits in the test's own folder, so the test never measures or cleans the real ones.
  vi.stubEnv("PNPM_CONFIG_STORE_DIR", join(home, "pnpm-store"));
  vi.stubEnv("BUN_INSTALL_CACHE_DIR", join(home, "bun-cache"));
  vi.stubEnv("npm_config_cache", join(home, "npm-cache"));
  vi.stubEnv("YARN_CACHE_FOLDER", join(home, "yarn-cache"));

  const { context, output } = testContext({ cwd: root, stateDir: join(workspace, "caches-state"), home });

  assert.equal(await main(["--dry-run", "--only", "cache"], context), 0, output());
  assert.match(output(), /pnpm store .*~[\\/]pnpm-store\S* -> pnpm store prune/);
  assert.match(output(), /bun cache .*(~[\\/]bun-cache -> bun pm cache rm|bun not found)/);
});

afterEach(() => {
  vi.unstubAllEnvs();
});
