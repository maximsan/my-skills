// @ts-check
// The task flow, one of the tool's three parts: its commands, and where it stands for the menu.

import { addApp } from "./commands/add-app.mjs";
import { newTask } from "./commands/new-task.mjs";
import { taskFlowLayout } from "./lib/layout.mjs";
import { describeProgress, readSetupProgress } from "./lib/projects-folder.mjs";

/**
 * The task flow's commands, in menu order, and its status line.
 * @type {import("../../cli/lib/contract.mjs").Part}
 */
export const taskFlow = {
  commands: [addApp, newTask],
  readStatus: ({ layout, files, platform }) =>
    describeProgress(readSetupProgress(taskFlowLayout(layout), files, platform)),
};
