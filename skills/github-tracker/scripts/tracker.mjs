#!/usr/bin/env node
/**
 * Two lookups on the repo's GitHub tracker, each in one or two `gh` calls:
 * - `find <word>`: every issue, open or closed, whose title or body mentions
 *   the word. The duplicate check before an issue is created.
 * - `pickup <number>`: the ticket's state, assignee and labels, and the open
 *   pull requests that name it. The check before the first edit on a ticket.
 *
 * Usage: node tracker.mjs find <word> | pickup <number>, run inside the checkout.
 */
import {
  ISSUE_FIELDS,
  PULL_FIELDS,
  WHOLE_TRACKER,
  github,
  issueFrom,
  mentions,
  namesTicket,
  pullFrom,
  rows,
} from "./github.mjs";
import { runsAsScript } from "./runs-as-script.mjs";

const USAGE = "Usage: node tracker.mjs find <word> | pickup <number>";

/** Wide enough for `closed`, so the titles line up. */
const STATE_WIDTH = 6;

const DECIMAL = 10;

/**
 * The issues in `issues` whose title or body mentions `word`, as listed:
 * newest first.
 * @param {string} word what to look for, in any case
 * @param {import('./github.mjs').Issue[]} issues the issues to search
 * @returns {import('./github.mjs').Issue[]} the matching issues, in their listed order
 */
export function issuesMentioning(word, issues) {
  return issues.filter((issue) => mentions(issue.title, word) || mentions(issue.body, word));
}

/**
 * `#846 open   Three checks sessions repeat by hand become programs`.
 * @param {import('./github.mjs').Issue} issue the issue to print
 * @returns {string} the issue's number, state and title on one line
 */
export function issueLine(issue) {
  return `#${issue.number} ${issue.state.toLowerCase().padEnd(STATE_WIDTH)} ${issue.title}`;
}

/**
 * The pull requests in `pulls` whose title, branch or body names ticket
 * `number`.
 * @param {number} number the ticket's number
 * @param {import('./github.mjs').Pull[]} pulls the pull requests to search
 * @returns {import('./github.mjs').Pull[]} the pull requests that name the ticket, in their listed order
 */
export function pullsNaming(number, pulls) {
  return pulls.filter(
    (pull) =>
      namesTicket(pull.title, number)
      || namesTicket(pull.branch, number)
      || namesTicket(pull.body, number),
  );
}

/**
 * Prints every issue that mentions `word`.
 * @param {string} word what to look for, in any case
 */
function find(word) {
  const issues = rows(
    github(["issue", "list", "--state", "all", "--limit", String(WHOLE_TRACKER), "--json", ISSUE_FIELDS]),
    issueFrom,
  );
  const found = issuesMentioning(word, issues);

  if (found.length === 0) {
    console.log(`No issue mentions "${word}".`);
  }

  for (const issue of found) {
    console.log(issueLine(issue));
  }
}

/**
 * Prints ticket `number`'s state, assignee and labels, and the open pull
 * requests that name it.
 * @param {number} number the ticket's number
 */
function pickup(number) {
  const issue = issueFrom(
    /** @type {Record<string, unknown>} */ (github(["issue", "view", String(number), "--json", ISSUE_FIELDS])),
  );
  const pulls = rows(
    github(["pr", "list", "--state", "open", "--limit", String(WHOLE_TRACKER), "--json", PULL_FIELDS]),
    pullFrom,
  );
  const naming = pullsNaming(number, pulls);

  console.log(`#${issue.number} ${issue.state.toLowerCase()} ${issue.title}`);
  console.log(`assignee: ${listed(issue.assignees, "nobody")}`);
  console.log(`labels: ${listed(issue.labels, "none")}`);
  console.log("open pull requests naming it:");

  if (naming.length === 0) {
    console.log("  none");
  }

  for (const pull of naming) {
    console.log(`  #${pull.number} ${pull.title} (${pull.branch})`);
  }
}

/**
 * A list for one line of the report: the values joined by commas, or `none` when there are none.
 * @param {string[]} values the names to print, such as assignee logins
 * @param {string} none what to print for an empty list
 * @returns {string} the text to print
 */
function listed(values, none) {
  return values.length === 0 ? none : values.join(", ");
}

/**
 * Runs the lookup named on the command line.
 * @param {string[]} argv the command-line arguments after the script's path: the lookup and its one argument
 * @returns {number} the exit code: 0 once the report is printed
 */
export function main(argv) {
  const [lookup, argument, ...extra] = argv;

  if (argument === undefined || extra.length > 0) {
    throw new Error(USAGE);
  }

  if (lookup === "find") {
    find(argument);

    return 0;
  }

  const number = Number.parseInt(argument, DECIMAL);

  if (lookup !== "pickup" || Number.isNaN(number)) {
    throw new Error(USAGE);
  }

  pickup(number);

  return 0;
}

if (runsAsScript(import.meta.url)) {
  try {
    process.exitCode = main(process.argv.slice(2));
  } catch (error) {
    console.error(error instanceof Error ? error.message : String(error));
    process.exitCode = 1;
  }
}
