// @ts-check
// lib/commands/check-machine.mjs - what the machine has for a run: free disk on the volume that holds the current
// folder, and the load average against the processor cores. Fails under the disk floor. Run it first in a repo's
// check command, and by hand before a long build. Reads only.

import { statfsSync } from "node:fs";
import { availableParallelism, loadavg } from "node:os";
import { parseArgs } from "node:util";
import { EXIT_FAILED, EXIT_OK, SafetyError } from "../shared/index.mjs";

export const GIGABYTE = 1024 ** 3;

/** Under this much free disk a run stops before it starts. */
export const DEFAULT_FLOOR_GB = 4;

const HELP = `Free disk and processor load, before a long build or test run. Reads only.

  devkit check-machine [--floor-gb N] [--volume PATH]

  --floor-gb N   exit 1 when the volume has less than N GB free (default ${DEFAULT_FLOOR_GB})
  --volume PATH  a path on the disk to measure (default: the current folder)

When the load average is above the number of cores, a test can time out with no bug behind it.
`;

/**
 * @typedef {object} Machine
 * @property {number} freeDiskBytes bytes free on the volume
 * @property {number} floorBytes free bytes under which a run stops
 * @property {number} load the one-minute load average: processes that wanted to run
 * @property {number} cores processor cores
 */

/**
 * What the machine has, read once.
 * @param {{ volume: string, floorGb?: number }} options `volume`: a path on the disk to measure; `floorGb`: the free
 *   gigabytes under which a run stops
 * @returns {Machine} free disk, the disk floor, load and cores
 */
export function readMachine({ volume, floorGb = DEFAULT_FLOOR_GB }) {
  const stats = statfsSync(volume);
  const [oneMinuteLoad] = loadavg();

  return {
    freeDiskBytes: Number(stats.bavail) * Number(stats.bsize),
    floorBytes: floorGb * GIGABYTE,
    load: oneMinuteLoad,
    cores: availableParallelism(),
  };
}

/**
 * Whether free disk is under the floor, so a run should not start.
 * @param {Machine} machine free disk, the disk floor, load and cores
 * @returns {boolean} true when free disk is under the floor
 */
export function diskIsShort(machine) {
  return machine.freeDiskBytes < machine.floorBytes;
}

/**
 * More processes wanting to run than cores: a test can then run out of time
 * while other work holds the processor.
 * @param {Machine} machine free disk, the disk floor, load and cores
 * @returns {boolean} true when the load average is above the core count
 */
export function isOverloaded(machine) {
  return machine.load > machine.cores;
}

/**
 * Why a failed test in this run may not be a defect.
 * @param {Machine} machine free disk, the disk floor, load and cores
 * @returns {string} the warning, naming the load and the core count
 */
export function loadWarning(machine) {
  return (
    `load ${machine.load.toFixed(1)} on ${machine.cores} cores: a failed test `
    + "may have run out of time because other work held the processor. Rerun it "
    + "alone before reading it as a defect"
  );
}

/**
 * One line: ✗ under the disk floor, ! with more load than cores, else ✓.
 * @param {Machine} machine free disk, the disk floor, load and cores
 * @returns {string} the line to print
 */
export function report(machine) {
  const free = `${(machine.freeDiskBytes / GIGABYTE).toFixed(1)} GB`;

  if (diskIsShort(machine)) {
    const floor = machine.floorBytes / GIGABYTE;

    return `✗ machine: ${free} free, under the ${floor} GB floor: `
      + "free some disk first (the disk-audit skill finds what can go)";
  }

  if (isOverloaded(machine)) {
    return `! machine: ${free} free, ${loadWarning(machine)}`;
  }

  return `✓ machine: ${free} free, load ${machine.load.toFixed(1)} on ${machine.cores} cores`;
}

/**
 * The options, or a refusal for an unknown or malformed one.
 * @param {string[]} argv  command-line arguments after the command name
 * @returns {{ help: boolean, floorGb: number, volume: string | undefined }} the parsed options
 */
function readOptions(argv) {
  let values;

  try {
    ({ values } = parseArgs({
      args: argv,
      options: {
        "floor-gb": { type: "string", default: String(DEFAULT_FLOOR_GB) },
        volume: { type: "string" },
        help: { type: "boolean", short: "h", default: false },
      },
    }));
  } catch (err) {
    throw new SafetyError(`${err instanceof Error ? err.message : String(err)}\n\n${HELP}`);
  }

  const floorGb = Number(values["floor-gb"]);

  if (Number.isNaN(floorGb) || floorGb <= 0) {
    throw new SafetyError(`--floor-gb needs a number of gigabytes above 0, not "${values["floor-gb"]}".`);
  }

  return { help: values.help, floorGb, volume: values.volume };
}

/**
 * Prints the machine's report and says whether the run may go on.
 * @param {string[]} argv  command-line arguments after the command name
 * @param {import('../shared/index.mjs').RunContext} context  the current folder and where output goes
 * @returns {Promise<number>} the exit code: 1 under the disk floor, else 0
 */
export async function main(argv, context) {
  const { help, floorGb, volume = context.cwd } = readOptions(argv);

  if (help) {
    context.print(HELP);

    return EXIT_OK;
  }

  const machine = readMachine({ volume, floorGb });

  context.print(report(machine));

  return diskIsShort(machine) ? EXIT_FAILED : EXIT_OK;
}
