// @ts-check
/**
 * The checks every push runs, as git's pre-push hook: `pnpm check` on this computer, then every test on Linux in a
 * Docker container. A failure stops the push. GitHub runs the checks on Linux, macOS and Windows only on main, so
 * this hook is where a branch is checked on Linux. Windows can't run in a container on a Mac; it is tested on main.
 *
 *   node tools/push-checks.mjs          run the checks, as the hook does
 *   node tools/push-checks.mjs install  register the hook in this repo's git config; `pnpm install` runs this
 */

import { spawnSync } from "node:child_process";

export const DOCKER_MISSING = "Docker isn't running, so the Linux tests can't run. Start Docker Desktop, then push "
  + "again.";

/** The repo's git folder is mounted here, read-only, and cloned inside the container. */
const MOUNTED_GIT_FOLDER = "/repo.git";

/**
 * Inside the container: clone the mounted repo, check out the pushed commit, install the check tools with the pnpm
 * version `package.json` names, and run every test. A clone, not a copy of the folder: some tests ask git for the
 * repo's files, and a worktree's `.git` points at a folder outside the container.
 */
const LINUX_TEST_SCRIPT = [
  `git -c safe.directory='*' clone --quiet --no-local --no-checkout ${MOUNTED_GIT_FOLDER} /tmp/work`,
  "cd /tmp/work",
  "git checkout --quiet \"$COMMIT\"",
  "pnpm=$(node -p 'require(\"./package.json\").packageManager')",
  "npx --yes \"$pnpm\" install --frozen-lockfile",
  "npx --yes \"$pnpm\" test",
].join(" && ");

/**
 * Runs a program and gives its exit status.
 * @typedef {(program: string, args: string[], options?: { cwd?: string, env?: NodeJS.ProcessEnv,
 *   quiet?: boolean }) => number} Runner
 */

/**
 * The `docker` arguments that run every test of `commit` on Linux.
 *
 * Keep `--init`: CONTRIBUTING.md's "Checks" section says why.
 * @param {string} gitFolder  the repo's shared git folder, from `git rev-parse --git-common-dir`
 * @param {string} commit  the commit to test
 * @returns {string[]} the arguments after `docker`
 */
export function linuxTestArgs(gitFolder, commit) {
  return [
    "run",
    "--rm",
    "--init",
    "-u",
    "node",
    "-e",
    `COMMIT=${commit}`,
    "-v",
    `${gitFolder}:${MOUNTED_GIT_FOLDER}:ro`,
    "node:26",
    "sh",
    "-c",
    LINUX_TEST_SCRIPT,
  ];
}

/**
 * The environment without git's own variables. Git sets them for a hook, and a test that runs git in its own
 * temporary repo would then write into this one.
 * @param {NodeJS.ProcessEnv} env  the hook's environment
 * @returns {NodeJS.ProcessEnv} the same variables, minus every `GIT_…` one
 */
export function withoutGitVariables(env) {
  return Object.fromEntries(Object.entries(env).filter(([name]) => !name.startsWith("GIT_")));
}

/**
 * Runs the push checks in order and stops at the first failure.
 * @param {{ repo: string, gitFolder: string, commit: string, env: NodeJS.ProcessEnv, run: Runner,
 *   print: (line: string) => void }} target  the repo's top folder, its shared git folder, the commit to test, the
 *   hook's environment, and how to run a program and print a line
 * @returns {number} the exit status: 0 lets the push go on
 */
export function pushChecks({ repo, gitFolder, commit, env, run, print }) {
  if (run("docker", ["info"], { quiet: true }) !== 0) {
    print(DOCKER_MISSING);

    return 1;
  }

  const checked = run("pnpm", ["check"], { cwd: repo, env: withoutGitVariables(env) });

  if (checked !== 0) {
    return checked;
  }

  return run("docker", linuxTestArgs(gitFolder, commit));
}

/**
 * The git config entries that make the push checks a pre-push hook. A named hook runs beside the hooks in the global
 * git config, and replaces none of them. Git starts a hook in the repo's top folder, so the path is relative. The
 * config is shared by every worktree of the repo, so a branch without this file pushes unchecked.
 * @returns {[string, string][]} each config key with its value
 */
export function hookSettings() {
  return [
    ["hook.push-checks.event", "pre-push"],
    ["hook.push-checks.command", "test -f tools/push-checks.mjs || exit 0; exec node tools/push-checks.mjs"],
  ];
}

/**
 * Runs a program with its output shown, or hidden when `quiet`.
 * @type {Runner}
 */
const runForReal = (program, args, { cwd, env, quiet = false } = {}) =>
  spawnSync(program, args, { cwd, env, stdio: quiet ? "ignore" : "inherit" }).status ?? 1;

/**
 * What git prints for `args`, trimmed.
 * @param {string[]} args  the git arguments
 * @returns {string} the output
 */
const gitOutput = (args) => spawnSync("git", args, { encoding: "utf8" }).stdout.trim();

/**
 * Registers the hook. Outside a git checkout, such as an unpacked zip of the repo, there is nothing to register.
 * @returns {number} the exit status
 */
function install() {
  if (gitOutput(["rev-parse", "--is-inside-work-tree"]) !== "true") {
    return 0;
  }

  for (const [key, value] of hookSettings()) {
    const status = runForReal("git", ["config", "--local", "--replace-all", key, value]);

    if (status !== 0) {
      return status;
    }
  }

  return 0;
}

if (import.meta.main) {
  const [, , action] = process.argv;

  process.exitCode = action === "install"
    ? install()
    : pushChecks({
        repo: process.cwd(),
        gitFolder: gitOutput(["rev-parse", "--path-format=absolute", "--git-common-dir"]),
        commit: gitOutput(["rev-parse", "HEAD"]),
        env: process.env,
        run: runForReal,
        print: (line) => {
          console.error(line);
        },
      });
}
