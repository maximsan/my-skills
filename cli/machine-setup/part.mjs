// @ts-check
// Machine setup, one of the tool's three parts: `setup` and `doctor`. It has no state of its own yet, so it gives the
// menu no status line.

import { doctor } from "./doctor.mjs";
import { setup } from "./setup.mjs";

/**
 * Machine setup's commands, in menu order.
 * @type {import("../lib/contract.mjs").Part}
 */
export const machineSetup = { commands: [setup, doctor] };
