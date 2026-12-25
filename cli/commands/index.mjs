// @ts-check
// Every command, in menu order, built from each part's commands: machine setup first, then the task flow. The menu,
// the argument parser and --help all read this list, so adding a command is one new file in its part plus one line in
// that part's list.
//
// Keep a command in one file; split it into <name>-questions.mjs and <name>-steps.mjs once it passes ~250 lines, as
// add-app does.

import { machineSetup } from "../machine-setup/part.mjs";
import { taskFlow } from "../../task-flow/cli/part.mjs";

/**
 * Every part, in menu order.
 * @type {import("../lib/contract.mjs").Part[]}
 */
export const PARTS = [machineSetup, taskFlow];

/**
 * Every command, in menu order.
 * @type {import("../lib/contract.mjs").Command[]}
 */
export const COMMANDS = PARTS.flatMap((part) => part.commands);

/**
 * The command with this name, or undefined if there isn't one.
 * @param {string} name the command name, as typed
 * @returns {import("../lib/contract.mjs").Command | undefined} the matching command
 */
export const findCommand = (name) => COMMANDS.find((command) => command.name === name);

/**
 * Where each part stands, for the menu's status lines. A part with no status line is left out.
 * @param {import("../lib/contract.mjs").Context} context what a part reads its status from
 * @returns {import("../lib/contract.mjs").PartStatus[]} one status per part that has one, in menu order
 */
export const readStatuses = (context) =>
  PARTS.flatMap((part) => {
    const status = part.readStatus?.(context);

    return status ? [status] : [];
  });
