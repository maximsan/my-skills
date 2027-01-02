// @ts-check
// The scripted answers to `setup`'s questions, shared by every test that runs it.

export const TURN_ON = { "Turn on the task flow?": true };
export const RIGHT_FOLDER = { "Your apps live in": true };
export const GO_AHEAD = { "Go ahead?": true };

/**
 * Turns on the task flow on a computer where it is off.
 * @type {import("../../../cli/test/helpers.mjs").ScriptedAnswer[]}
 */
export const TURN_ON_TASK_FLOW = [TURN_ON, RIGHT_FOLDER, GO_AHEAD];
