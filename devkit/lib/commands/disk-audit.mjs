// @ts-check
// lib/commands/disk-audit.mjs - where disk space went and what changed recently, on macOS. Reads only.
//
// Without snapshots there is no size history, so "recent" means files created or changed in the window: activity,
// which can exceed real growth when a new copy replaced an old one. Takes minutes on a full disk.

import { lstat, readdir } from "node:fs/promises";
import { join, sep } from "node:path";
import {
  DAY_MS,
  DU_TIMEOUT_MS,
  EXIT_FAILED,
  EXIT_OK,
  HELP_FLAGS,
  HOST_RULES,
  runProgram,
  SafetyError,
  tildePath,
} from "../shared/index.mjs";

const DATA_VOLUME = "/System/Volumes/Data";
const KIBIBYTE = 1024;
const GIBIBYTE = 1024 ** 3;

/** `stat.blocks` counts blocks of this size, whatever the file system's own block size. */
const STAT_BLOCK_BYTES = 512;
const WINDOWS_IN_DAYS = [7, 14];
const SHOWN_GROUPS = 15;
const SHOWN_FILES = 12;
const BIG_FILE_BYTES = GIBIBYTE;
const GROUP_DEPTH = 3;

/** Column width for a size such as `1234.5` GiB, so sizes line up. */
const SIZE_WIDTH = 6;

const WHITESPACE_RUN = /\s+/;

/** The lines of `xcrun simctl runtime list -v` worth showing: each runtime, when it was last used, and its size. */
const SIMULATOR_LINE = /^\S+ .* - |Last Used|Size:/;

/** Folders macOS hides from a terminal without Full Disk Access. */
const OFTEN_PROTECTED = [
  ".Trash",
  "Library/Mail",
  "Library/Messages",
  "Library/Application Support/MobileSync",
  "Library/Application Support/Google/Chrome",
  "Library/Safari",
  "Pictures/Photos Library.photoslibrary/originals",
];

const HELP = `Where disk space went and what changed recently, on macOS. Reads only, and takes minutes.

  devkit disk-audit

It prints free space and swap, the largest folders, what macOS hides from this terminal, what was created or
changed in the last ${WINDOWS_IN_DAYS.join(" and ")} days, files of a gibibyte or more, and the iOS simulators.
`;

/**
 * The Homebrew folder, from `brew --prefix`.
 * @returns {Promise<string | null>} the folder, or null when Homebrew isn't installed
 */
export async function homebrewFolder() {
  const prefix = await runProgram("brew", ["--prefix"]);

  return prefix.ok ? prefix.stdout.trim() : null;
}

/**
 * Everything on the data volume that sits outside the home folder.
 * @param {string | null} homebrew  the Homebrew folder, or null when Homebrew isn't installed
 * @returns {string[]} the folders to measure
 */
export function outsideHome(homebrew) {
  return [
    "/Applications",
    ...(homebrew ? [homebrew] : []),
    "/Library",
    "/private/var",
    "/private/tmp",
    "/System/Library/AssetsV2",
  ];
}

/**
 * Where a file's size is added up: `~/a/b/c`, or the first levels of its path
 * outside the home folder.
 * @param {string} path a file's absolute path
 * @param {string} home the home folder's absolute path
 * @returns {string} the group's folder, with the home folder shown as `~`
 */
export function groupOf(path, home) {
  return tildePath(path, home).split(sep).slice(0, GROUP_DEPTH + 1).join(sep);
}

/**
 * The windows a file's newest date falls in. A future date is a broken
 * timestamp, which says nothing about when the file arrived.
 * @param {number} newestDateMs the later of the file's change and creation dates, in milliseconds
 * @param {number} nowMs the time of the audit, in milliseconds
 * @param {number[]} windows days
 * @returns {number[]} the windows, in days, that the date falls in
 */
export function windowsHolding(newestDateMs, nowMs, windows) {
  const ageInDays = (nowMs - newestDateMs) / DAY_MS;

  return ageInDays < 0 ? [] : windows.filter((days) => ageInDays <= days);
}

/**
 * Sizes from `du -k` output, as [folder, bytes], largest first.
 * @param {string} duOutput what `du -k` printed: a size in kibibytes, a tab and a folder on each line
 * @returns {[string, number][]} each folder with its size in bytes
 */
export function parseDu(duOutput) {
  return duOutput.split("\n").filter(Boolean).map(folderAndBytes).sort(largestFirst);
}

/**
 * One line of `du -k` output as [folder, bytes].
 * @param {string} line a size in kibibytes, a tab and a folder
 * @returns {[string, number]} the folder with its size in bytes
 */
function folderAndBytes(line) {
  const separator = line.indexOf("\t");

  return [line.slice(separator + 1), Number(line.slice(0, separator)) * KIBIBYTE];
}

/**
 * Orders [path, bytes] pairs from the most bytes to the fewest.
 * @param {[string, number]} left one pair
 * @param {[string, number]} right the pair it is compared with
 * @returns {number} below zero when `left` holds more bytes, so it sorts first
 */
function largestFirst([, leftBytes], [, rightBytes]) {
  return rightBytes - leftBytes;
}

/**
 * A size in gibibytes with one decimal, right-aligned so a column of sizes lines up.
 * @param {number} bytes the size in bytes
 * @returns {string} the size in gibibytes, without the unit
 */
const gibibytes = (bytes) => `${(bytes / GIBIBYTE).toFixed(1)}`.padStart(SIZE_WIDTH);

/**
 * Sizes of the folders `duArgs` name. `du` exits non-zero at a protected folder but still
 * prints the rest, so its exit code is no failure here.
 * @param {string[]} duArgs the arguments after `du -xk`: options such as `-d 1`, then folders
 * @returns {Promise<[string, number][]>} each folder with its size in bytes, largest first
 */
async function folderSizes(duArgs) {
  const { stdout } = await runProgram("du", ["-xk", ...duArgs], { timeout: DU_TIMEOUT_MS });

  return parseDu(stdout);
}

/**
 * The report's parts, each printing through the run context.
 * @param {import('../shared/index.mjs').RunContext} context  the home folder, output and status line
 * @param {string | null} homebrew  the Homebrew folder, or null when Homebrew isn't installed
 * @returns {{ freeSpace: () => Promise<number>, folders: (usedBytes: number) => Promise<void>,
 *   protectedFolders: () => Promise<void>, activity: () => Promise<void>, simulators: () => Promise<void> }} the
 *   parts, in the order the report prints them
 */
function reportParts({ home, print, progress }, homebrew) {
  /**
   * Prints the title of the next part of the report.
   * @param {string} title the part's subject, such as `Largest folders`
   */
  const heading = (title) => {
    print(`\n== ${title}`);
  };

  /**
   * Prints one line per folder or file: its size in gibibytes, then its path.
   * @param {[string, number][]} sizes each path with its size in bytes
   */
  const printSizes = (sizes) => {
    for (const [folder, bytes] of sizes) {
      print(`${gibibytes(bytes)} GiB  ${tildePath(folder, home)}`);
    }
  };

  /**
   * Prints free and used space on the data volume, and what swap uses.
   * @returns {Promise<number>} the bytes in use on the data volume
   */
  const freeSpace = async () => {
    heading("Free space");

    const [, volumeLine = ""] = (await runProgram("df", ["-k", DATA_VOLUME])).stdout.split("\n");
    const [, , used, free] = volumeLine.split(WHITESPACE_RUN);
    const usedBytes = Number(used) * KIBIBYTE;

    print(`${gibibytes(Number(free) * KIBIBYTE)} GiB free, ${gibibytes(usedBytes)} GiB used on the data volume`);

    const swap = (await runProgram("sysctl", ["-n", "vm.swapusage"])).stdout.trim();

    print(`Swap, memory moved to disk, uses the same free space: ${swap}`);

    return usedBytes;
  };

  /**
   * Prints the largest folders, and how much of the used space they leave unmeasured.
   * @param {number} usedBytes the bytes in use on the data volume
   */
  const folders = async (usedBytes) => {
    progress.start("Measuring folders");

    const homeSizes = await folderSizes(["-d", "1", home]);
    const outside = [];

    for (const folder of outsideHome(homebrew)) {
      const [folderSize] = await folderSizes(["-s", folder]);

      if (folderSize) {
        outside.push(folderSize);
      }
    }

    const measured = [...outside, ...homeSizes.filter(([folder]) => folder === home)];

    heading("Largest folders");
    printSizes([...homeSizes.filter(([folder]) => folder !== home).slice(0, SHOWN_GROUPS), ...outside]);
    heading("Inside ~/Library");
    printSizes((await folderSizes(["-d", "2", join(home, "Library")])).slice(1, SHOWN_GROUPS + 1));

    const unmeasured = usedBytes - measured.reduce((sum, [, bytes]) => sum + bytes, 0);

    print(`\n${gibibytes(unmeasured)} GiB used but unmeasured. Likely the protected folders below.`);
  };

  const protectedFolders = async () => {
    heading("Protected from this terminal");

    for (const folder of OFTEN_PROTECTED) {
      try {
        await readdir(join(home, folder));
      } catch (error) {
        if (error instanceof Error && "code" in error && error.code === "EPERM") {
          print(`~/${folder}`);
        }
      }
    }
  };

  const activity = async () => {
    progress.start("Walking recent activity");

    /** @type {Map<number, Map<string, number>>} window in days to the bytes each group gained in it */
    const totals = new Map(WINDOWS_IN_DAYS.map((days) => [days, new Map()]));
    const seen = new Set();

    /** @type {[string, number][]} */
    const bigFiles = [];
    const now = Date.now();
    const pending = [home, ...(homebrew ? [homebrew] : []), "/private/tmp", "/private/var/folders"];

    for (let folder = pending.pop(); folder !== undefined; folder = pending.pop()) {
      const entries = await readdir(folder, { withFileTypes: true }).catch(() => []);

      pending.push(...entries.filter((entry) => entry.isDirectory()).map((entry) => join(folder, entry.name)));

      const files = entries.filter((entry) => entry.isFile()).map((entry) => join(folder, entry.name));

      // A folder's files are read together: one at a time, the wait per file adds up.
      const stats = await Promise.all(files.map((path) => lstat(path).catch(() => null)));

      for (const [index, stat] of stats.entries()) {
        const path = files[index];

        if (stat) {
          // A hard link is the same disk space, so it counts once.
          const identity = `${stat.dev}:${stat.ino}`;

          if (!seen.has(identity)) {
            seen.add(identity);

            const bytes = stat.blocks * STAT_BLOCK_BYTES;
            const holding = windowsHolding(Math.max(stat.mtimeMs, stat.birthtimeMs), now, WINDOWS_IN_DAYS);

            for (const days of holding) {
              const groups = totals.get(days);

              if (groups) {
                const group = groupOf(path, home);

                groups.set(group, (groups.get(group) ?? 0) + bytes);
              }
            }

            if (bytes >= BIG_FILE_BYTES) {
              bigFiles.push([path, bytes]);
            }
          }
        }
      }
    }

    for (const [days, groups] of totals) {
      const largest = [...groups].sort(largestFirst);
      const total = largest.reduce((sum, [, bytes]) => sum + bytes, 0);

      heading(`Created or changed in ${days} days: ${gibibytes(total).trim()} GiB`);
      printSizes(largest.slice(0, SHOWN_GROUPS));
    }

    heading("Files of a gibibyte or more");
    printSizes(bigFiles.sort(largestFirst).slice(0, SHOWN_FILES));
  };

  const simulators = async () => {
    heading("iOS simulators");

    const { stdout } = await runProgram("xcrun", ["simctl", "runtime", "list", "-v"]);

    print(stdout.split("\n").filter((line) => SIMULATOR_LINE.test(line)).join("\n"));
  };

  return { freeSpace, folders, protectedFolders, activity, simulators };
}

/**
 * Prints the disk report. On a system without the macOS folders and tools it reads, prints one line instead.
 * @param {string[]} argv  command-line arguments after the command name
 * @param {import('../shared/index.mjs').RunContext} context  the home folder, output and status line
 * @returns {Promise<number>} the exit code: 1 off macOS, else 0
 */
export async function main(argv, context) {
  if (argv.some((arg) => HELP_FLAGS.includes(arg))) {
    context.print(HELP);

    return EXIT_OK;
  }

  if (argv.length > 0) {
    throw new SafetyError(`disk-audit takes no arguments, not "${argv.join(" ")}".\n\n${HELP}`);
  }

  // Elsewhere the data volume, `sysctl vm.swapusage` and `xcrun simctl` are missing, so every part would be empty.
  if (!HOST_RULES.diskAuditTools) {
    context.print(`${context.command} works only on macOS, and this system is ${HOST_RULES.name}.`);

    return EXIT_FAILED;
  }

  const parts = reportParts(context, await homebrewFolder());

  await parts.folders(await parts.freeSpace());
  await parts.protectedFolders();
  await parts.activity();
  await parts.simulators();
  context.progress.stop();

  return EXIT_OK;
}
