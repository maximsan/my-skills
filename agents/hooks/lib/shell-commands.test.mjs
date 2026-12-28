// @ts-check
// The shell command reader: a gate sees the commands a shell would run, not the raw text.

import assert from "node:assert/strict";
import { join } from "node:path";
import { describe, test } from "vitest";
import { gitSubcommand, readCommandLine, shellCommands } from "./shell-commands.mjs";

/**
 * The files a command line writes.
 * @param {string} text the command line
 * @returns {string[]} each written file, as typed
 */
const writtenFiles = (text) => readCommandLine(text).writtenFiles;

describe("shellCommands", () => {
  test("splits where a command ends", () => {
    assert.deepEqual(shellCommands("git status --short && git add -A && git commit -q"), [
      ["git", "status", "--short"],
      ["git", "add", "-A"],
      ["git", "commit", "-q"],
    ]);
    assert.deepEqual(shellCommands("git push; gh pr create\nls | tail -3"), [
      ["git", "push"],
      ["gh", "pr", "create"],
      ["ls"],
      ["tail", "-3"],
    ]);
  });

  test("keeps quoted words whole and drops the quotes", () => {
    assert.deepEqual(shellCommands(`gh pr create --title "a b" --body-file 'my body.md'`), [
      ["gh", "pr", "create", "--title", "a b", "--body-file", "my body.md"],
    ]);
  });

  test("keeps a | or a ; inside quotes in its word", () => {
    assert.deepEqual(shellCommands(String.raw`grep -rn "x\|gh pr create" skills/`), [
      ["grep", "-rn", String.raw`x\|gh pr create`, "skills/"],
    ]);
    assert.deepEqual(shellCommands("git commit -m 'run gh pr create later; then push'"), [
      ["git", "commit", "-m", "run gh pr create later; then push"],
    ]);
  });

  test("skips a heredoc body and reads the line after it", () => {
    assert.deepEqual(shellCommands("git commit -q -F - <<'EOF'\nfix: x | gh pr create\nEOF\ngit push"), [
      ["git", "commit", "-q", "-F", "-"],
      ["git", "push"],
    ]);
    assert.deepEqual(shellCommands("cat <<\\EOF\nrm -rf x\nEOF"), [["cat"]]);
  });

  test("drops a redirection and its target", () => {
    assert.deepEqual(shellCommands("cd ~/repo && git push origin 2>&1 | tail -3"), [
      ["cd", "~/repo"],
      ["git", "push", "origin"],
      ["tail", "-3"],
    ]);
    assert.deepEqual(shellCommands("gh issue view 37 --json body > body.md"), [
      ["gh", "issue", "view", "37", "--json", "body"],
    ]);
  });

  test("skips a comment", () => {
    assert.deepEqual(shellCommands("git status # then gh pr create"), [["git", "status"]]);
  });

  test("reads a command substitution as a command of its own, also in double quotes", () => {
    assert.deepEqual(shellCommands("url=$(gh pr create --fill)"), [["gh", "pr", "create", "--fill"]]);
    assert.deepEqual(shellCommands(`echo "$(gh pr create --fill)"`), [
      ["gh", "pr", "create", "--fill"],
      ["echo", "$(gh pr create --fill)"],
    ]);
    assert.deepEqual(shellCommands("git -C $(pwd) add -A"), [["pwd"], ["git", "-C", "$(pwd)", "add", "-A"]]);
  });

  test("ignores a parenthesis inside quotes when it finds a substitution's end", () => {
    assert.deepEqual(shellCommands(`echo "$(echo '(')" ; gh pr create`), [
      ["echo", "("],
      ["echo", "$(echo '(')"],
      ["gh", "pr", "create"],
    ]);
  });

  test("reads $'…' quoting, where a backslash escapes the quote", () => {
    assert.deepEqual(shellCommands(String.raw`echo $'a\'b' ; gh pr create`), [
      ["echo", "a'b"],
      ["gh", "pr", "create"],
    ]);
  });

  test("drops variable assignments and wrappers before the program", () => {
    assert.deepEqual(shellCommands("GIT_TRACE=1 git add -A && sudo git add . && env X=1 command git status"), [
      ["git", "add", "-A"],
      ["git", "add", "."],
      ["git", "status"],
    ]);
  });

  test("drops a wrapper's own options and their values", () => {
    const command = "sudo -E git add -A; sudo -u root git add -A; env -i git push; timeout 5 git push";

    assert.deepEqual(shellCommands(command), [
      ["git", "add", "-A"],
      ["git", "add", "-A"],
      ["git", "push"],
      ["git", "push"],
    ]);
  });

  test("reads $'…' inside a substitution, where a backslash escapes the quote", () => {
    assert.deepEqual(shellCommands(String.raw`echo $(echo $'a\')b') ; gh pr create`), [
      ["echo", "a')b"],
      ["echo", String.raw`$(echo $'a\')b')`],
      ["gh", "pr", "create"],
    ]);
  });

  test("reads long wrapper options, with the value in the next word or after =", () => {
    const command = "sudo --user root git add -A; sudo --user=root git add .; env --unset X git push; "
      + "nice --adjustment 5 git push; timeout --signal KILL 5 git push";

    assert.deepEqual(shellCommands(command), [
      ["git", "add", "-A"],
      ["git", "add", "."],
      ["git", "push"],
      ["git", "push"],
      ["git", "push"],
    ]);
  });

  test("reads a cluster of short options whose last letter takes the next word", () => {
    assert.deepEqual(shellCommands("sudo -Eu root git add -A; sudo -uroot git add ."), [
      ["git", "add", "-A"],
      ["git", "add", "."],
    ]);
  });

  test("reads sudo -h with the host in the next word", () => {
    assert.deepEqual(shellCommands("sudo -h host git add -A"), [["git", "add", "-A"]]);
  });

  test("drops more wrappers and their options", () => {
    const command = "sudo -R /jail git push; env -P /bin -a name git push; builtin git push; nocorrect git push; "
      + "doas -u root git push; caffeinate -t 60 git push; xargs -n 1 git push";

    assert.deepEqual(shellCommands(command), Array.from({ length: 7 }, () => ["git", "push"]));
  });

  test("finds no program when a wrapper option makes the wrapper run none", () => {
    assert.deepEqual(shellCommands("command -v git add -A; sudo -l git add -A; doas -C /etc/doas.conf git add -A"), []);
    assert.deepEqual(shellCommands("sudo --help git add -A"), []);
  });

  test("reads GNU xargs options that need a value", () => {
    assert.deepEqual(shellCommands("xargs -a files.txt git add -A; xargs -d , git add -A"), [
      ["git", "add", "-A"],
      ["git", "add", "-A"],
    ]);
  });

  test("reads the program from the value of env -S", () => {
    const command = "env -S 'git add -A'; env -S'git add' -A; env --split-string='git add -A'";

    assert.deepEqual(shellCommands(command), Array.from({ length: 3 }, () => ["git", "add", "-A"]));
  });

  test("reads a long wrapper option shortened to a start no other option shares", () => {
    assert.deepEqual(shellCommands("sudo --us root git add -A; timeout --sig KILL 5 git push"), [
      ["git", "add", "-A"],
      ["git", "push"],
    ]);
  });

  test("reads a wrapper named by its path", () => {
    assert.deepEqual(shellCommands("/usr/bin/env git add -A"), [["git", "add", "-A"]]);
  });

  test("ends a wrapper's options at --", () => {
    assert.deepEqual(shellCommands("sudo -- git add -A"), [["git", "add", "-A"]]);
  });

  test("reads an escaped $ before a quote inside a substitution as a plain quote", () => {
    assert.deepEqual(shellCommands(String.raw`echo $(echo \$'a\') ; gh pr create`), [
      ["echo", "$a\\"],
      ["echo", String.raw`$(echo \$'a\')`],
      ["gh", "pr", "create"],
    ]);
  });

  test("drops the keyword before a loop's command", () => {
    assert.deepEqual(shellCommands("for u in u1 u2; do git worktree add ../audit-$u; done"), [
      ["for", "u", "in", "u1", "u2"],
      ["git", "worktree", "add", "../audit-$u"],
      ["done"],
    ]);
  });

  test("reads a quote left open to the end", () => {
    assert.deepEqual(shellCommands(`gh pr edit 840 --title "open`), [["gh", "pr", "edit", "840", "--title", "open"]]);
  });
});

describe("readCommandLine", () => {
  test("finds each file a > or >> redirection writes", () => {
    assert.deepEqual(writtenFiles("gh issue view 1 > a.md && echo x >> b.md; cmd 2>err.log &>all.log"), [
      "a.md",
      "b.md",
      "err.log",
      "all.log",
    ]);
  });

  test("skips a redirection that reads, and a > inside quotes", () => {
    assert.deepEqual(writtenFiles("cat < in.md; echo \"> x.md\"; cat <<EOF\n> y.md\nEOF"), []);
  });

  test("finds a >& write to a file, and skips a copy of a file descriptor", () => {
    assert.deepEqual(writtenFiles("cmd >& out.log; cmd >&2; cmd 2>&1; cmd >&-"), ["out.log"]);
  });

  test("finds a write inside a substitution", () => {
    assert.deepEqual(writtenFiles("echo $(gh pr view 2 > c.md)"), ["c.md"]);
  });
});

describe("gitSubcommand", () => {
  test("skips git's own options, and names the folder of -C", () => {
    assert.deepEqual(gitSubcommand(["git", "-C", "../repo", "-c", "core.x=1", "--no-pager", "push", "origin"]), {
      subcommand: "push",
      args: ["origin"],
      folder: "../repo",
    });
  });

  test("skips options whose value is the next word, and reads each -C from the folder before it", () => {
    assert.equal(gitSubcommand(["git", "--namespace", "foo", "add", "-A"])?.subcommand, "add");
    assert.equal(gitSubcommand(["git", "-C", "a", "-C", "b", "push"])?.folder, join("a", "b"));
  });

  test("skips --attr-source and its value", () => {
    assert.equal(gitSubcommand(["git", "--attr-source", "HEAD", "add", "-A"])?.subcommand, "add");
  });

  test("keeps a second git -C path that starts at the home folder as written", () => {
    assert.equal(gitSubcommand(["git", "-C", "a", "-C", "~/b", "push"])?.folder, "~/b");
    assert.equal(gitSubcommand(["git", "-C", "a", "-C", "$HOME/b", "push"])?.folder, "$HOME/b");
  });

  test("is null for another program or a bare git", () => {
    assert.equal(gitSubcommand(["gh", "pr", "create"]), null);
    assert.equal(gitSubcommand(["git", "--version"]), null);
  });
});
