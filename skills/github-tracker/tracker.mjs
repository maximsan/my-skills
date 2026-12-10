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
import { execFileSync } from "node:child_process";

import { runAsScript } from "./runs-as-script.mjs";

const USAGE = "Usage: node tracker.mjs find <word> | pickup <number>";

/**
 * How many rows one listing asks for: more than the tracker holds, so the
 * listing is the whole tracker. `gh` lists thirty unless told otherwise.
 */
export const WHOLE_TRACKER = 1000;

/**
 * Room for a whole tracker's bodies in one listing; Node's default of one
 * megabyte stopped `gh` at a few hundred issues.
 */
const WHOLE_TRACKER_BYTES = 256 * 1024 * 1024;

/** The fields of an issue the lookups read, for `gh issue list/view --json`. */
const ISSUE_FIELDS = "number,state,title,body,assignees,labels";

/** The fields of a pull request the lookups read, for `gh pr list --json`. */
const PULL_FIELDS = "number,title,headRefName,body";

/** A ticket number as typed: digits only, so `12abc` and `-5` are refused. */
const TICKET_NUMBER = /^\d+$/;

/** Wide enough for `closed`, so the titles line up. */
const STATE_WIDTH = 6;

/**
 * @typedef {object} Issue
 * @property {number} number the issue's number, as in `#846`
 * @property {string} state `OPEN` or `CLOSED`
 * @property {string} title the issue's title
 * @property {string} body the issue's description, in Markdown
 * @property {string[]} assignees logins
 * @property {string[]} labels names
 */

/**
 * @typedef {object} Pull
 * @property {number} number the pull request's number, as in `#846`
 * @property {string} title the pull request's title
 * @property {string} branch what `gh` calls `headRefName`
 * @property {string} body the pull request's description, in Markdown
 */

/**
 * Runs `gh` with `args`, which must ask for `--json`, and returns what it
 * printed, decoded. A failing `gh` throws, with its own message.
 * @param {string[]} args the `gh` arguments, such as `["issue", "list", "--json", ISSUE_FIELDS]`
 * @returns {unknown} the decoded JSON, not yet checked for shape
 */
function github(args) {
  const printed = execFileSync("gh", args, {
    encoding: "utf8",
    maxBuffer: WHOLE_TRACKER_BYTES,
    stdio: ["ignore", "pipe", "inherit"],
  });

  return JSON.parse(printed);
}

/**
 * The rows `listed` as records, through `fromJson`. A listing as long as
 * `WHOLE_TRACKER` may have been cut, and the lookup stops rather than answer
 * from part of the tracker.
 * @template T
 * @param {unknown} listed the decoded JSON array `gh` printed for a listing
 * @param {(json: Record<string, unknown>) => T} fromJson turns one row into a record, such as `issueFrom`
 * @returns {T[]} one record per row, in the listing's order
 */
export function rows(listed, fromJson) {
  const jsons = /** @type {Record<string, unknown>[]} */ (listed);

  if (jsons.length >= WHOLE_TRACKER) {
    throw new Error(`The tracker has outgrown a listing of ${WHOLE_TRACKER} rows.`);
  }

  return jsons.map(fromJson);
}

/**
 * An issue as the lookups read it, from one row `gh` printed.
 * @param {Record<string, unknown>} json one issue as `gh` printed it, with the `ISSUE_FIELDS` fields
 * @returns {Issue} the issue, with assignees as logins and labels as names
 */
export function issueFrom(json) {
  return {
    number: /** @type {number} */ (json.number),
    state: /** @type {string} */ (json.state),
    title: /** @type {string} */ (json.title),
    body: /** @type {string} */ (json.body),
    assignees: fieldOfEach(json.assignees, "login"),
    labels: fieldOfEach(json.labels, "name"),
  };
}

/**
 * A pull request as the lookups read it, from one row `gh` printed.
 * @param {Record<string, unknown>} json one pull request as `gh` printed it, with the `PULL_FIELDS` fields
 * @returns {Pull} the pull request, with its branch under `branch`
 */
function pullFrom(json) {
  return {
    number: /** @type {number} */ (json.number),
    title: /** @type {string} */ (json.title),
    branch: /** @type {string} */ (json.headRefName),
    body: /** @type {string} */ (json.body),
  };
}

/**
 * One field from each object in a list `gh` printed, such as each assignee's login.
 * @param {unknown} listed the list of objects
 * @param {string} field the name of the field to read, such as `login`
 * @returns {string[]} the field's value from each object, in order
 */
function fieldOfEach(listed, field) {
  return /** @type {Record<string, string>[]} */ (listed).map((json) => json[field]);
}

/**
 * The issues in `issues` whose title or body mentions `word` in any case, as
 * listed: newest first.
 * @param {string} word what to look for
 * @param {Issue[]} issues the issues to search
 * @returns {Issue[]} the matching issues, in their listed order
 */
export function issuesMentioning(word, issues) {
  const wanted = word.toLowerCase();

  return issues.filter(
    (issue) => issue.title.toLowerCase().includes(wanted) || issue.body.toLowerCase().includes(wanted),
  );
}

/**
 * Whether `text` holds ticket `number` as a whole number: `#846` or a
 * branch's `-846-`, never the 846 inside 1846.
 * @param {string} text where to look, such as a pull request's branch
 * @param {number} number the ticket's number
 * @returns {boolean} true when `text` holds the number with no digit on either side
 */
export function namesTicket(text, number) {
  return new RegExp(`(?<!\\d)${number}(?!\\d)`).test(text);
}

/**
 * The pull requests in `pulls` whose title, branch or body names ticket
 * `number`.
 * @param {number} number the ticket's number
 * @param {Pull[]} pulls the pull requests to search
 * @returns {Pull[]} the pull requests that name the ticket, in their listed order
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
 * `#846 open   Three checks sessions repeat by hand become programs`.
 * @param {Issue} issue the issue to print
 * @returns {string} the issue's number, state and title on one line
 */
export function issueLine(issue) {
  return `#${issue.number} ${issue.state.toLowerCase().padEnd(STATE_WIDTH)} ${issue.title}`;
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

  console.log(issueLine(issue));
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
 * Runs the lookup named on the command line.
 * @param {string[]} argv the arguments after the script's path: the lookup and its one argument
 */
export function main(argv) {
  const [lookup, argument, ...extra] = argv;

  if (argument === undefined || extra.length > 0) {
    throw new Error(USAGE);
  }

  if (lookup === "find") {
    find(argument);

    return;
  }

  if (lookup === "pickup" && TICKET_NUMBER.test(argument)) {
    pickup(Number(argument));

    return;
  }

  throw new Error(USAGE);
}

runAsScript(import.meta.url, main);
