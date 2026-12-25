// @ts-check
// The scripted answers that turn on the task flow in `setup`, shared by the task flow's tests.

/**
 * Answers "yes" to setup's task flow question, the projects folder, and "Go ahead?".
 * @type {import("../../../cli/test/helpers.mjs").ScriptedAnswer[]}
 */
export const TURN_ON_TASK_FLOW = [
  { "Turn on the task flow?": true },
  { "Your apps live in": true },
  { "Go ahead?": true },
];
