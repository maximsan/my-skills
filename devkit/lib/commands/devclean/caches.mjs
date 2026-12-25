// @ts-check
// lib/commands/devclean/caches.mjs - the cache section: the npm cache, the Yarn 1 cache, the pnpm store and the bun
// cache, cleaned only through their own commands.

import {
  lastLine,
  measure,
  runShell,
  skippedItem,
  tildePath,
  YARN_BERRY_MAJOR,
  yarnMajor,
} from "../../shared/index.mjs";

/** @typedef {import('../../shared/index.mjs').PlanItem} PlanItem */

const CACHE_TIMEOUT_MS = 10 * 60 * 1000;

const CACHE_COMMANDS = Object.freeze({
  npmLocation: "npm config get cache",
  npmClean: "npm cache clean --force",
  yarnLocation: "yarn cache dir",
  yarnClean: "yarn cache clean",
  pnpmLocation: "pnpm store path",

  // Removes only the packages no project on this machine uses.
  pnpmClean: "pnpm store prune",
  bunLocation: "bun pm cache",
  bunClean: "bun pm cache rm",
});

/**
 * Package manager caches, cleaned only through their own commands. Commands run from your home
 * folder, never from the temp folder, where anyone can drop files.
 * @param {string} home  the run context's home folder
 * @returns {Promise<PlanItem[]>} one plan line per cache
 */
export async function planCaches(home) {
  /**
   * Plan line for one cache.
   * @param {string} name  label in the plan
   * @param {string} dir  where the cache lives, for its size
   * @param {string} command  the package manager's own clean command
   * @returns {Promise<PlanItem>} the plan line
   */
  const cacheItem = async (name, dir, command) => ({
    name,
    detail: `${tildePath(dir, home)} -> ${command}`,
    bytes: await measure(dir).then((tree) => tree.bytes, () => null),
    skip: null,
    run: () => runShell(command, { cwd: home, timeout: CACHE_TIMEOUT_MS }),
  });

  /**
   * Plan line for a cache whose manager prints its folder.
   * @param {string} manager  the package manager, as named when it is missing
   * @param {string} name  label in the plan
   * @param {string} location  the manager's command that prints the cache's folder
   * @param {string} command  the manager's own clean command
   * @returns {Promise<PlanItem>} the plan line, skipped when the manager is not installed
   */
  const locatedItem = async (manager, name, location, command) => {
    const found = await runShell(location, { cwd: home });

    if (!found.ok) {
      return skippedItem(name, `${manager} not found`);
    }

    return cacheItem(name, lastLine(found.stdout.trim()), command);
  };

  const items = [await locatedItem("npm", "npm cache", CACHE_COMMANDS.npmLocation, CACHE_COMMANDS.npmClean)];
  const major = await yarnMajor(home);

  if (major === null) {
    items.push(skippedItem("yarn cache", "yarn not found"));
  } else if (major < YARN_BERRY_MAJOR) {
    const yarnCache = await runShell(CACHE_COMMANDS.yarnLocation, { cwd: home });

    items.push(await cacheItem("yarn cache", lastLine(yarnCache.output), CACHE_COMMANDS.yarnClean));
  } else {
    // Yarn 2+ keeps a per-project cache (.yarn/cache) that may be committed (zero-installs): never clean it from here.
    items.push(skippedItem(`yarn ${major} cache`, "per-project and possibly committed; left alone"));
  }

  items.push(
    await locatedItem("pnpm", "pnpm store", CACHE_COMMANDS.pnpmLocation, CACHE_COMMANDS.pnpmClean),
    await locatedItem("bun", "bun cache", CACHE_COMMANDS.bunLocation, CACHE_COMMANDS.bunClean),
  );

  return items;
}
