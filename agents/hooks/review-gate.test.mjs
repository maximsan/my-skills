// @ts-check
// The review gate: no PR opens, and no push lands on a PR, before review-and-fix has reviewed the commit.

import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { mkdtempSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { afterAll, beforeAll, describe, test } from "vitest";
import { BLOCK_EXIT_CODE } from "./lib/agent-event.mjs";
import {
  REVIEWED_COMMIT_FILE,
  blockReason,
  headBranch,
  isCleanMergeOfDefault,
  lastCdFolder,
  opensPullRequest,
  prFolder,
  pushTarget,
  runGit,
  unreviewedReason,
  worktreeFolder,
} from "./review-gate.mjs";

const HOOK = fileURLToPath(new URL("review-gate.mjs", import.meta.url));
const TEST_USER = ["-c", "user.name=Test", "-c", "user.email=test@example.com", "-c", "core.hooksPath=/dev/null"];

describe("opensPullRequest", () => {
  test("matches gh pr create where a command starts", () => {
    assert.ok(opensPullRequest("gh pr create --base main"));
    assert.ok(opensPullRequest("cd ~/repo && gh  pr   create"));
    assert.ok(opensPullRequest("git push; gh pr create"));
    assert.ok(opensPullRequest("git push\ngh pr create"));
    assert.ok(opensPullRequest("url=$(gh pr create --fill)"));
    assert.ok(opensPullRequest("git push | cat && gh pr create"));
  });

  test("ignores gh pr create inside a search pattern or a message", () => {
    assert.ok(!opensPullRequest("grep -n \"gh pr create\" review-gate.mjs"));
    assert.ok(!opensPullRequest("git commit -m 'run gh pr create later'"));
  });

  test("matches gh pr create after quoting or a substitution that holds a quote or a parenthesis", () => {
    assert.ok(opensPullRequest(String.raw`echo $'a\'b' ; gh pr create`));
    assert.ok(opensPullRequest(`echo "$(echo '(')" ; gh pr create`));
  });

  test("ignores gh pr create after a | inside quotes or a heredoc", () => {
    assert.ok(!opensPullRequest(String.raw`grep -rn "x\|gh pr create" skills/`));
    assert.ok(!opensPullRequest(`cat <<'EOF' > answer.md\nIt blocked the pattern "x\\|gh pr create".\nEOF`));
  });

  test("ignores other gh commands", () => {
    assert.ok(!opensPullRequest("gh pr view 762"));
    assert.ok(!opensPullRequest("gh pr edit 762 --body-file body.md"));
  });
});

describe("lastCdFolder", () => {
  test("resolves ~ to the home folder", () => {
    assert.equal(lastCdFolder("cd ~/projects/app && gh pr create", "/"), resolve(homedir(), "projects/app"));
  });

  test("resolves $HOME and ${HOME} to the home folder", () => {
    const appFolder = resolve(homedir(), "projects/app");

    assert.equal(lastCdFolder("cd $HOME/projects/app && gh pr create", "/"), appFolder);
    assert.equal(lastCdFolder("cd ${HOME}/projects/app && gh pr create", "/"), appFolder);
  });

  test("takes the last cd before gh pr create", () => {
    assert.equal(lastCdFolder("cd /a && git fetch && cd /b && gh pr create && cd /c && ls", "/"), resolve("/b"));
  });

  test("resolves a relative folder from the session folder", () => {
    assert.equal(lastCdFolder("cd sub && gh pr create", "/repo"), resolve("/repo", "sub"));
  });

  test("unquotes a folder with spaces", () => {
    assert.equal(lastCdFolder("cd \"/my repos/app\" && gh pr create", "/"), resolve("/my repos/app"));
  });

  test("is null when the command never moves", () => {
    assert.equal(lastCdFolder("gh pr create --fill", "/repo"), null);
  });
});

describe("headBranch", () => {
  test("reads --head with a space, an equals sign, or -H", () => {
    assert.equal(headBranch("gh pr create --head feat/plus-access"), "feat/plus-access");
    assert.equal(headBranch("gh pr create --head=feat/plus-access"), "feat/plus-access");
    assert.equal(headBranch("gh pr create -H feat/plus-access"), "feat/plus-access");
  });

  test("is null without a head option", () => {
    assert.equal(headBranch("gh pr create --base main"), null);
  });
});

describe("worktreeFolder", () => {
  const worktreeList = [
    "worktree /repo",
    "HEAD 1111111111111111111111111111111111111111",
    "branch refs/heads/main",
    "",
    "worktree /worktrees/plus-access",
    "HEAD 2222222222222222222222222222222222222222",
    "branch refs/heads/feat/plus-access",
    "",
  ].join("\n");

  test("finds the worktree holding the branch", () => {
    assert.equal(worktreeFolder(worktreeList, "feat/plus-access"), "/worktrees/plus-access");
  });

  test("is null for a branch no worktree holds", () => {
    assert.equal(worktreeFolder(worktreeList, "feat/other"), null);
  });
});

describe("prFolder", () => {
  const noGit = () => assert.fail("git must not run");

  test("prefers a cd over the head option", () => {
    assert.equal(prFolder("cd /b && gh pr create --head feat/x", "/a", noGit), resolve("/b"));
  });

  test("falls back to the session folder when the branch has no worktree", () => {
    const git = () => "worktree /repo\nbranch refs/heads/main\n";

    assert.equal(prFolder("gh pr create --head feat/x", "/repo", git), "/repo");
  });
});

describe("unreviewedReason", () => {
  const headCommit = "b6ae05734fd1b0c2d3e4f5a6b7c8d9e0f1a2b3c4";

  test("lets a reviewed commit through", () => {
    const reason = unreviewedReason({ folder: "/repo", headCommit, reviewedCommit: headCommit });

    assert.equal(reason, null);
  });

  test("names the commit, the folder, the skill and the last review", () => {
    const reason = unreviewedReason({ folder: "/repo", headCommit, reviewedCommit: null }) ?? "";

    assert.match(reason, /review of b6ae0573 in \/repo/);
    assert.match(reason, /review-and-fix/);
    assert.match(reason, /Last reviewed commit: none\./);
  });

  test("gives no command that would record the review", () => {
    const reason = unreviewedReason({ folder: "/repo", headCommit, reviewedCommit: null }) ?? "";

    assert.ok(!reason.includes(headCommit), reason);
    assert.ok(!reason.includes(REVIEWED_COMMIT_FILE), reason);
  });
});

describe("pushTarget", () => {
  test("reads the remote branch and the commit sent from a refspec", () => {
    assert.deepEqual(pushTarget("git push origin HEAD:feat/plus-access"), {
      source: "HEAD",
      branch: "feat/plus-access",
      folder: null,
    });
    assert.deepEqual(pushTarget("git push -u origin feat/plus-access"), {
      source: "feat/plus-access",
      branch: "feat/plus-access",
      folder: null,
    });
    assert.deepEqual(pushTarget("git push --force-with-lease origin +fix/a:refs/heads/fix/b"), {
      source: "fix/a",
      branch: "fix/b",
      folder: null,
    });
  });

  test("sends the current branch when the command names none", () => {
    assert.deepEqual(pushTarget("git push"), { source: "HEAD", branch: null, folder: null });
    assert.deepEqual(pushTarget("cd ~/repo && git push origin 2>&1 | tail -3"), {
      source: "HEAD",
      branch: null,
      folder: null,
    });
  });

  test("skips the value of a push option, and names the folder of git -C", () => {
    assert.deepEqual(pushTarget("git -C ../repo push -o ci.skip origin feat/plus-access"), {
      source: "feat/plus-access",
      branch: "feat/plus-access",
      folder: "../repo",
    });
  });

  test("ignores a push that deletes a branch", () => {
    assert.equal(pushTarget("git push origin --delete feat/plus-access"), null);
    assert.equal(pushTarget("git push origin :feat/plus-access"), null);
  });

  test("ignores a command that pushes nothing", () => {
    assert.equal(pushTarget("git status"), null);
    assert.equal(pushTarget("grep -n \"git push\" README.md"), null);
    assert.equal(pushTarget(String.raw`grep -n "x\|git push" README.md`), null);
  });
});

describe("the hook, run on a real repository", () => {
  const root = realpathSync.native(mkdtempSync(join(tmpdir(), "review-gate-")));
  const main = join(root, "main");
  const worktree = join(root, "feature");

  /**
   * Runs git as a test user.
   * @param {string} folder the folder git runs in
   * @param {...string} args git's arguments
   * @returns {string} git's trimmed output
   */
  const git = (folder, ...args) =>
    execFileSync("git", ["-C", folder, ...TEST_USER, ...args], { encoding: "utf8" }).trim();

  /**
   * Runs the hook as an agent does.
   * @param {object} event what the agent sends
   * @returns {import("node:child_process").SpawnSyncReturns<string>} the finished hook
   */
  const runHook = (event) => spawnSync(process.execPath, [HOOK], { input: JSON.stringify(event), encoding: "utf8" });

  /**
   * Writes a review record, as the review-and-fix skill does.
   * @param {string} folder the checkout
   * @param {string} commit the reviewed commit, or "" for none
   */
  const writeReview = (folder, commit) => {
    writeFileSync(join(git(folder, "rev-parse", "--absolute-git-dir"), REVIEWED_COMMIT_FILE), `${commit}\n`);
  };

  /**
   * Marks a checkout's HEAD as reviewed.
   * @param {string} folder the checkout
   */
  const recordReview = (folder) => {
    writeReview(folder, git(folder, "rev-parse", "HEAD"));
  };

  /**
   * Empties a checkout's review record.
   * @param {string} folder the checkout
   */
  const forgetReview = (folder) => {
    writeReview(folder, "");
  };

  /**
   * Claude Code's event for a shell command in the main checkout.
   * @param {string} command the shell command
   * @returns {{ cwd: string, tool_name: string, tool_input: { command: string } }} the event
   */
  const bashCall = (command) => ({ cwd: main, tool_name: "Bash", tool_input: { command } });

  beforeAll(() => {
    execFileSync("git", ["init", "-q", "-b", "main", main]);
    git(main, "commit", "-q", "--allow-empty", "-m", "first");
    git(main, "worktree", "add", "-q", "-b", "feat/plus-access", worktree);
    git(worktree, "commit", "-q", "--allow-empty", "-m", "feature");
  });

  afterAll(() => rmSync(root, { recursive: true, force: true }));

  test("ignores a command that opens no PR", () => {
    assert.equal(runHook(bashCall("git status")).status, 0);
  });

  test("ignores a tool call that is not a shell command", () => {
    assert.equal(runHook({ cwd: main, tool_name: "AskUserQuestion", tool_input: {} }).status, 0);
  });

  test("blocks an unreviewed worktree branch", () => {
    forgetReview(worktree);

    const hookRun = runHook(bashCall("gh pr create --head feat/plus-access"));

    assert.equal(hookRun.status, BLOCK_EXIT_CODE);
    assert.ok(hookRun.stderr.includes(`in ${git(worktree, "rev-parse", "--show-toplevel")} first`), hookRun.stderr);
  });

  test("blocks it in Cursor with a JSON answer", () => {
    forgetReview(worktree);

    const hookRun = runHook({
      hook_event_name: "beforeShellExecution",
      command: "gh pr create --head feat/plus-access",
      cwd: "",
      workspace_roots: [main],
    });

    assert.equal(hookRun.status, 0);
    assert.equal(JSON.parse(hookRun.stdout).permission, "deny");
  });

  test("lets a reviewed worktree branch through, found by --head", () => {
    recordReview(worktree);

    const hookRun = runHook(bashCall("gh pr create --base main --head feat/plus-access"));

    assert.equal(hookRun.status, 0, hookRun.stderr);
  });

  test("lets a reviewed worktree branch through, found by cd", () => {
    recordReview(worktree);

    const hookRun = runHook(bashCall(`cd "${worktree}" && gh pr create --fill`));

    assert.equal(hookRun.status, 0, hookRun.stderr);
  });

  test("blocks again once a commit lands after the review", () => {
    recordReview(worktree);
    git(worktree, "commit", "-q", "--allow-empty", "-m", "after review");

    assert.equal(runHook(bashCall("gh pr create --head feat/plus-access")).status, BLOCK_EXIT_CODE);
  });

  describe("a push", () => {
    /**
     * A stand-in for asking GitHub about open PRs.
     * @param {string} branch the one branch with an open PR
     * @returns {(folder: string, pushed: string) => boolean} a stand-in for asking GitHub
     */
    const openPullRequestFor = (branch) => (_folder, pushed) => pushed === branch;

    /**
     * A shell command run in the worktree.
     * @param {string} command the shell command
     * @returns {{ command: string, folder: string }} the command and its folder
     */
    const pushFrom = (command) => ({ command, folder: worktree });

    test("blocks an unreviewed commit pushed to a branch with an open PR", () => {
      forgetReview(worktree);

      const push = pushFrom("git push origin HEAD:feat/plus-access");
      const reason = blockReason(push, runGit, openPullRequestFor("feat/plus-access"));

      assert.match(reason ?? "", /Pushing to feat\/plus-access, which has an open PR, needs a review/);
    });

    test("lets a reviewed commit through", () => {
      recordReview(worktree);

      assert.equal(blockReason(pushFrom("git push"), runGit, openPullRequestFor("feat/plus-access")), null);
    });

    test("lets an unreviewed commit through to a branch without an open PR", () => {
      forgetReview(worktree);

      assert.equal(blockReason(pushFrom("git push -u origin feat/plus-access"), runGit, () => false), null);
    });
  });

  test("lets a command through outside any git checkout", () => {
    assert.equal(runHook({ ...bashCall("gh pr create"), cwd: root }).status, 0);
  });
});

describe("isCleanMergeOfDefault, on a real repository", () => {
  const folder = realpathSync.native(mkdtempSync(join(tmpdir(), "review-gate-merge-")));

  /** @type {string} */
  let reviewed;

  /**
   * Runs git in the test repo as a test user.
   * @param {...string} args git's arguments
   * @returns {string} git's trimmed output
   */
  const git = (...args) =>
    execFileSync("git", ["-C", folder, ...TEST_USER, ...args], {
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
    }).trim();

  /**
   * Writes a file and commits it.
   * @param {string} name the file to commit
   * @param {string} text the file's text
   */
  const commitFile = (name, text) => {
    writeFileSync(join(folder, name), text);
    git("add", name);
    git("commit", "-q", "-m", name);
  };

  /**
   * Starts a branch from the reviewed commit.
   * @param {string} name the branch
   */
  const branchFromReview = (name) => {
    git("checkout", "-q", "-B", name, reviewed);
  };

  /**
   * Whether HEAD is a clean merge of the default branch.
   * @returns {boolean} the answer
   */
  const isClean = () => isCleanMergeOfDefault(folder, git("rev-parse", "HEAD"), reviewed);

  beforeAll(() => {
    execFileSync("git", ["init", "-q", "-b", "main", folder]);
    commitFile("shared.txt", "first\n");
    git("checkout", "-q", "-b", "feature");
    commitFile("feature.txt", "feature\n");
    reviewed = git("rev-parse", "HEAD");
    git("checkout", "-q", "main");
    commitFile("main.txt", "main\n");
    git("update-ref", "refs/remotes/origin/HEAD", "main");
  });

  afterAll(() => rmSync(folder, { recursive: true, force: true }));

  test("passes a merge of the default branch that git made on its own", () => {
    branchFromReview("clean");
    git("merge", "-q", "--no-edit", "main");

    assert.equal(isClean(), true);
  });

  test("counts a merge with a hand edit as not clean", () => {
    branchFromReview("edited");
    git("merge", "-q", "--no-commit", "main");
    writeFileSync(join(folder, "feature.txt"), "edited during the merge\n");
    git("add", "feature.txt");
    git("commit", "-q", "--no-edit");

    assert.equal(isClean(), false);
  });

  test("counts a merge whose conflict was resolved by hand as not clean", () => {
    git("checkout", "-q", "main");
    commitFile("shared.txt", "main changed it\n");
    git("update-ref", "refs/remotes/origin/HEAD", "main");
    branchFromReview("conflict");
    commitFile("shared.txt", "feature changed it\n");
    reviewed = git("rev-parse", "HEAD");

    try {
      git("merge", "-q", "main");
    } catch {
      writeFileSync(join(folder, "shared.txt"), "resolved\n");
      git("add", "shared.txt");
      git("commit", "-q", "--no-edit");
    }

    assert.equal(isClean(), false);
  });

  test("counts a merge of a branch that is not the default as not clean", () => {
    branchFromReview("side");
    git("checkout", "-q", "-b", "other", "main~1");
    commitFile("other.txt", "other\n");
    git("checkout", "-q", "side");
    git("merge", "-q", "--no-edit", "other");

    assert.equal(isClean(), false);
  });
});
