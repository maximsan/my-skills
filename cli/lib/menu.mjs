// @ts-check
// The menu `claude-rules` opens with no command: a pick list of the commands, then Help and Quit, with the suggested
// next command highlighted. Each part says where it stands; the menu only shows it.

/** @typedef {import("./contract.mjs").PartStatus} PartStatus */

/** The menu's own entries after the commands, with the letter typed for each where the list falls back to typing. */
export const MENU_EXTRAS = {
  help: { key: "h", label: "Help", hint: "What each command does, and how to run it without the menu." },
  quit: { key: "q", label: "Quit" },
};

/**
 * The menu's items: one per command, then Help and Quit. Where the list is typed, a command's key is its number.
 * @param {import("./contract.mjs").Command[]} commands every command, in menu order
 * @returns {import("./picker.mjs").PickItem[]} the items, in menu order
 */
export const menuItems = (commands) => [
  ...commands.map((command) => ({ label: command.title, hint: command.summary })),
  MENU_EXTRAS.help,
  MENU_EXTRAS.quit,
];

/**
 * The menu's place for the suggested next command: the first one a part suggests. It is found by name, so the order of
 * the commands stays the only thing that decides where each command sits. With no suggestion, the menu opens on its
 * first item.
 * @param {import("./contract.mjs").Command[]} commands every command, in menu order
 * @param {PartStatus[]} statuses where each part stands
 * @returns {number} the command's place in the menu, counting from 0
 */
export const suggestedIndex = (commands, statuses) => {
  const nextCommand = statuses.find((status) => status.nextCommand)?.nextCommand;

  return Math.max(0, commands.findIndex((command) => command.name === nextCommand));
};

/**
 * The lines above the menu: its name, and one status line for each part that has one.
 * @param {PartStatus[]} statuses where each part stands
 * @returns {string[]} the lines to print
 */
export const renderMenuStatus = (statuses) => [
  "Claude rules & skills — setup",
  ...statuses.map((status) => `Status: ${status.status}`),
];
