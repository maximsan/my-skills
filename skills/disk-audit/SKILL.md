---
name: disk-audit
description: "Audit disk space on macOS, and audit worktrees on any system, then propose a cleanup. Use when the disk is nearly full, a free-disk check fails, the user asks what takes space or grew, asks which worktrees can go, before a long build or test run, or when a test suite fails under load."
---

# Disk audit

The skill runs three commands of devkit, the owner's command-line tool for the folder that holds their repos:
`disk-audit`, `worktree-audit` and `check-machine`. They only read. Where `devkit` isn't on the path yet, run each
one as `node "$(realpath ~/.agents/skills/disk-audit)/../../devkit/index.mjs" <command>`.

`devkit disk-audit` works only on macOS, because it reads macOS folders and runs macOS tools. On another system it
prints one line saying it needs macOS.

`devkit worktree-audit` works on any system. It finds the folder each running program works in with `lsof`, a tool
that lists open files, or on Linux from `/proc`. When `lsof` and `/proc` both name no folder, as on Windows, it warns
that a worktree in use may look free.

Measure first, verify each candidate, ask, then delete and measure again.

## Steps

1. **Measure.** Run this in the background, because it takes minutes:

   ```bash
   devkit disk-audit
   ```

   Done when you can name what fills the disk, what grew, and how much stayed unmeasured.

2. **Sort the worktrees:**

   ```bash
   devkit worktree-audit [folder holding your repos ...]
   ```

   It searches the current folder, or the folders named, down to each repo at any depth. Done when each worktree has
   a status. The section Worktree statuses below says which statuses are candidates.

3. **Look for a project's own cleaner.** Each repo may already have one: search its `tool/` and `scripts/` folders and its `docs/` for disk or cache cleaning, and read the rules it enforces on worktree location. Prefer that tool over a hand-made command. Done when every repo holding a large candidate is checked.

4. **Verify every candidate** against the traps below, in the same turn you call it safe. Done when each candidate has a checked reason it is safe, or moves to the list that needs the owner's decision.

5. **Ask.** Show one list of rebuildable items and one of items that need a judgement, each with its size and what the owner loses. Delete only what the owner picks.

6. **Delete and report.** Read `df` before and after each group, and report those real differences as the saving. Name any estimate that missed, and confirm the affected tools still run.

## Before a long build or test run

```bash
devkit check-machine [--floor-gb 4] [--volume <path>]
```

It prints the free disk and the load average: how many processes wanted a processor core in the last minute. It exits 1 when free disk is under the floor.

- The default floor is 4 GB, a guess that covers one mobile app build.
- When the load average is above the number of cores, a test can time out with no bug behind it. Rerun a failed test alone before you treat it as a bug.

## Worktree statuses

Inactive means nothing was added to or removed from the worktree's top folder in the last 7 days: the audit reads
that folder's change date.

- `merged`: inactive, and the work is in the default branch or in a merged pull request. The strongest candidate.
- `pushed, not merged`: inactive and recoverable from GitHub, but possibly unfinished research or an open pull request. The owner decides.
- `recent`, `unpushed`, `has changes`, `in use`: keep the folder. A `recent` worktree may have just started, on a commit already in the default branch.
- Remove with `git worktree remove <folder>`, without `--force`, so git refuses a folder holding changes. The branch stays.

## Traps

- **An updater process is running.** A `ShipIt` or similar process may be waiting to install the files you found. Read its state file and its process list before calling an update download a leftover.
- **Temp-folder clones.** `/private/tmp` may hold the only copy of an agent's commits, and `origin` there can be another temp clone. Have those commits pushed before any restart.
- **Swap.** A restart returns swap space, so advise it only after the temp clones are safe.
- **Shared disk blocks.** `du` counts blocks shared between clones of a file in full. Deleting `node_modules` or a package store can free far less than `du` showed, so treat those sizes as a ceiling.
- **Simulators.** `simctl` reports a smaller size than a deleted runtime can free, because part of it sits in protected folders.
- **History.** `~/.codex/sessions`, `~/.claude/projects` and app databases such as Cursor's `state.vscdb` hold conversations. List them as kept.
- **Personal folders.** Report sizes for `Documents`, `Pictures` and `Movies`, and leave each decision about them to the owner.
- **Squash merges.** A squash merge puts a branch's work into the default branch as one new commit.
  - Git then reports the branch's last commit as missing from the default branch, though its work landed.
  - Before removing the worktree, prove the work landed by comparing files: `git diff --quiet <branch> origin/main -- <files>`.
  - Claude Code's tool for leaving a worktree, ExitWorktree, still calls those commits unmerged. Pass it
    `discard_changes: true`.
  - A branch renamed with `git branch -m` stays after its worktree is removed. Delete that branch by hand.
- **Unmeasured space.** Name the protected folders `devkit disk-audit` lists. The owner can read them in System Settings, under General, then Storage.
