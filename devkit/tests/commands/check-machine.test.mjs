// @ts-check

import assert from "node:assert/strict";
import { join } from "node:path";
import { afterAll, describe, test } from "vitest";
import {
  DEFAULT_FLOOR_GB,
  GIGABYTE,
  diskIsShort,
  isOverloaded,
  main,
  readMachine,
  report,
} from "../../lib/commands/check-machine.mjs";
import { SafetyError } from "../../lib/shared/index.mjs";
import { tempWorkspace, testContext } from "../setup.mjs";

const { root: workspace, cleanup } = tempWorkspace("check-machine");
const stateDir = join(workspace, "state");
const floorBytes = DEFAULT_FLOOR_GB * GIGABYTE;

afterAll(cleanup);

describe("readMachine", () => {
  test("reads this machine: some disk free, some cores, a load", () => {
    const machine = readMachine({ volume: workspace });

    assert.ok(machine.freeDiskBytes > 0);
    assert.ok(machine.cores > 0);
    assert.ok(machine.load >= 0);
    assert.equal(machine.floorBytes, floorBytes);
  });

  test("a floor in gigabytes becomes bytes", () => {
    assert.equal(readMachine({ volume: workspace, floorGb: 1 }).floorBytes, GIGABYTE);
  });
});

describe("report", () => {
  test("a disk under the floor fails the run", () => {
    const machine = { freeDiskBytes: floorBytes - 1, floorBytes, load: 1, cores: 10 };

    assert.equal(diskIsShort(machine), true);
    assert.match(report(machine), /^✗ machine: 4\.0 GB free, under the 4 GB floor/);
  });

  // The load this Mac showed on 24 October 2026 while a suite ran beside it.
  test("more load than cores warns that a failed test may have run out of time", () => {
    const machine = { freeDiskBytes: floorBytes, floorBytes, load: 13.5, cores: 10 };

    assert.equal(diskIsShort(machine), false);
    assert.equal(isOverloaded(machine), true);
    assert.match(report(machine), /^! machine: 4\.0 GB free, load 13\.5 on 10 cores/);
  });

  test("a machine with free disk and low load passes", () => {
    const machine = { freeDiskBytes: floorBytes, floorBytes, load: 5.7, cores: 10 };

    assert.equal(report(machine), "✓ machine: 4.0 GB free, load 5.7 on 10 cores");
  });
});

describe("main", () => {
  test("prints one line for the current folder's disk, and exits 1 under the floor", async () => {
    const { context, output } = testContext({ cwd: workspace, stateDir });

    // No disk has a million gigabytes free.
    assert.equal(await main(["--floor-gb", "1000000"], context), 1);
    assert.match(output(), /^✗ machine: [\d.]+ GB free, under the 1000000 GB floor/);
  });

  test("a floor that is not a number above 0 is refused", async () => {
    const { context } = testContext({ cwd: workspace, stateDir });

    await assert.rejects(main(["--floor-gb", "0"], context), SafetyError);
  });
});
