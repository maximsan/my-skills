// @ts-check
/**
 * The push checks, run as a git hook before every push: `pnpm check` on this computer's working folder, then every
 * test of each pushed commit on Linux in a Docker container. A failure stops the push. GitHub runs its check
 * workflow only after a push to main, so this git hook is where a branch is tested on Linux. A branch is tested on
 * Windows only after it lands on main, because Windows can't run in a container on a Mac.
 *
 *   node tools/push-checks.mjs            run the push checks on the current commit
 *   node tools/push-checks.mjs --install  register the git hook in this repo's git config; `pnpm install` runs this
 *
 * Git starts the git hook with the remote's name and address as arguments, so the action is a flag git never passes.
 */

import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { isWindows } from "../cli/lib/platform.mjs";

export const DOCKER_MISSING = "Docker isn't running, so the Linux tests can't run. Start Docker Desktop, then push "
  + "again.";

/**
 * One line git gives a pre-push hook on standard input, per ref it pushes, as githooks(5) describes:
 * `<local ref> <local commit> <remote ref> <remote commit>`.
 */
const PUSHED_REF = /^\S+ (?<localCommit>[0-9a-f]+) \S+ [0-9a-f]+$/;

/** The local commit git names for a branch the push deletes: only zeros. */
const DELETED = /^0+$/;

/** The local name of the image that `tools/linux-tests.Dockerfile` builds, and that every Linux test runs in. */
export const LINUX_IMAGE = "my-skills-linux-tests";

/** The repo's git folder is mounted here, read-only, and cloned inside the container. */
const MOUNTED_GIT_FOLDER = "/repo.git";

/**
 * Inside the container: clone the mounted repo, check out the pushed commit, install the repo's dependencies with
 * the pnpm version `package.json` names, and run every test. A clone, not a copy of the folder: some tests ask git
 * for the repo's files, and a worktree's `.git` points at a folder outside the container. The clone copies every
 * object, so it also holds a commit that no branch reaches yet.
 */
const LINUX_TEST_SCRIPT = [
  `git -c safe.directory='*' clone --quiet --no-hardlinks --no-checkout ${MOUNTED_GIT_FOLDER} /tmp/work`,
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
 * The `docker build` arguments for the Linux image. Docker reuses the image it built. `--pull` checks for a newer
 * `node:26-alpine`, and a new one makes Docker run `apk add` again, which installs Alpine's current git.
 * `--provenance=false` keeps the image at one ID: without it, each build adds a new record and a new ID.
 * @param {string} repo  the repo's top folder
 * @returns {string[]} the arguments after `docker`
 */
export function linuxImageArgs(repo) {
  const tools = join(repo, "tools");
  const dockerfile = join(tools, "linux-tests.Dockerfile");

  return ["build", "--quiet", "--pull", "--provenance=false", "--tag", LINUX_IMAGE, "--file", dockerfile, tools];
}

/**
 * The `docker` arguments that run every test of `commit` on Linux, in a fresh container of the Linux image.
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
    LINUX_IMAGE,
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
 * The commits a push sends, from what git gives the pre-push hook on standard input.
 * @param {string} stdin  one line per pushed ref
 * @returns {string[]} each commit once; a deleted branch sends none
 */
export function pushedCommits(stdin) {
  const commits = stdin.split("\n").flatMap((line) => PUSHED_REF.exec(line)?.groups?.localCommit ?? [])
    .filter((commit) => !DELETED.test(commit));

  return [...new Set(commits)];
}

/**
 * Runs the push checks in order and stops at the first failure: Docker, then `pnpm check` on the working folder,
 * then the Linux image, then each pushed commit's tests on Linux. A push that sends no commit, such as one that only
 * deletes a branch, is not checked.
 * @param {{ repo: string, gitFolder: string, commits: string[], env: NodeJS.ProcessEnv, run: Runner,
 *   print: (line: string) => void }} target  the repo's top folder, its shared git folder, the commits to test, the
 *   hook's environment, and how to run a program and print a line
 * @returns {number} the exit status: 0 lets the push go on
 */
export function pushChecks({ repo, gitFolder, commits, env, run, print }) {
  if (commits.length === 0) {
    return 0;
  }

  if (run("docker", ["info"], { quiet: true }) !== 0) {
    print(DOCKER_MISSING);

    return 1;
  }

  const checked = run("pnpm", ["check"], { cwd: repo, env: withoutGitVariables(env) });

  if (checked !== 0) {
    return checked;
  }

  const built = run("docker", linuxImageArgs(repo));

  if (built !== 0) {
    return built;
  }

  for (const commit of commits) {
    const tested = run("docker", linuxTestArgs(gitFolder, commit));

    if (tested !== 0) {
      return tested;
    }
  }

  return 0;
}

/**
 * The git config entries that make the push checks a pre-push git hook, each key with its value. A named git hook,
 * set as `hook.<name>.command`, runs beside every other git hook for the same event, such as those in the global git
 * config, and replaces none of them. Git starts a git hook in the repo's top folder, so the path is relative.
 *
 * The config is shared by every worktree of the repo. A branch made before the push checks landed has no
 * `tools/push-checks.mjs`, and pushes without them. Without `node`, as in some git apps, the push goes on too, as
 * with the global git hooks.
 * @type {[string, string][]}
 */
export const HOOK_SETTINGS = [
  ["hook.push-checks.event", "pre-push"],
  [
    "hook.push-checks.command",
    "test -f tools/push-checks.mjs && command -v node >/dev/null || exit 0; exec node tools/push-checks.mjs",
  ],
];

/**
 * Runs a program with its output shown, or hidden when `quiet`. On Windows, pnpm is a `.cmd` file, which Node
 * starts only through a shell (CVE-2024-27980); every argument here is fixed, so the shell reads no outside text.
 * @type {Runner}
 */
const runForReal = (program, args, { cwd, env, quiet = false } = {}) =>
  spawnSync(program, args, { cwd, env, stdio: quiet ? "ignore" : "inherit", shell: isWindows(process.platform) })
    .status ?? 1;

/**
 * What git prints for `args`, trimmed.
 * @param {string[]} args  the git arguments
 * @returns {string} the output
 * @throws {Error} when git fails, so no check runs on an empty folder or commit
 */
function gitOutput(args) {
  const result = spawnSync("git", args, { encoding: "utf8" });

  if (result.status !== 0) {
    throw new Error(`git ${args.join(" ")} failed: ${result.stderr.trim()}`);
  }

  return result.stdout.trim();
}

/**
 * Registers the git hook. Outside a git checkout, such as an unpacked zip of the repo, there is nothing to register.
 * @returns {number} the exit status
 */
function install() {
  if (spawnSync("git", ["rev-parse", "--is-inside-work-tree"], { encoding: "utf8" }).stdout.trim() !== "true") {
    return 0;
  }

  for (const [key, value] of HOOK_SETTINGS) {
    const status = runForReal("git", ["config", "--local", "--replace-all", key, value]);

    if (status !== 0) {
      return status;
    }
  }

  return 0;
}

if (import.meta.main) {
  const [, , action] = process.argv;

  process.exitCode = action === "--install"
    ? install()
    : pushChecks({
        repo: process.cwd(),
        gitFolder: gitOutput(["rev-parse", "--path-format=absolute", "--git-common-dir"]),

        // Run by hand, from a terminal, the checks test the current commit.
        commits: process.stdin.isTTY ? [gitOutput(["rev-parse", "HEAD"])] : pushedCommits(readFileSync(0, "utf8")),
        env: process.env,
        run: runForReal,
        print: (line) => {
          console.error(line);
        },
      });
}
