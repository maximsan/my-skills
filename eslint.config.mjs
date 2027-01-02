// @ts-check
// eslint.config.mjs - lint and formatting rules for the CLI, the skills' scripts, the agent hooks, devkit, the repo's
// tools in tools/ and the dotfiles' git hooks. `pnpm lint` checks, `pnpm format` fixes.

import { constants } from "node:os";
import eslintJs from "@eslint/js";
import stylistic from "@stylistic/eslint-plugin";
import jsdoc from "eslint-plugin-jsdoc";
import globals from "globals";

const INDENT_SPACES = 2;
const MAX_LINE_LENGTH = 120;
const MIN_NAME_LENGTH = 3;

// Short names that read as words; every other name of one or two letters is short for something.
const SHORT_WORDS = ["ui"];

// Names that are short for something; spell out what they hold instead.
const UNCLEAR_NAMES = [
  "arr",
  "buf",
  "cb",
  "cfg",
  "ctx",
  "fn",
  "idx",
  "num",
  "obj",
  "opts",
  "rel",
  "res",
  "ret",
  "str",
  "tmp",
  "val",
];

// Numbers and regexes live in named module-level constants. ESLint's no-magic-numbers can't express
// this: it also flags the parts of a constant such as `2 * 60 * 1000`. So the rule is "no number
// other than 0 or 1, and no regex, inside a function".
const NO_INLINE_VALUES = [
  {
    selector: ":function Literal[regex]",
    message: "Move this regex to a named constant at the top of the file.",
  },
  {
    selector: String.raw`:function Literal[raw=/^(?![01]$)\d/]`,
    message: "Move this number to a named constant at the top of the file.",
  },
];

// Data is reached by name, not by position: `const [, scriptPath] = process.argv` or `match.groups.folder`, never
// `process.argv[1]`, `match[1]` or `items.at(1)`. A reader then knows what the value is without counting slots.
// `items.at(-1)` stays allowed: it reads as "the last item", with no slots to count.
const POSITION_MESSAGE = "Reach this by name: destructure it into a named value, or use a named regex group.";
const NO_POSITIONAL_ACCESS = [
  { selector: "MemberExpression[computed=true][property.value=type(number)]", message: POSITION_MESSAGE },
  { selector: "CallExpression[callee.property.name='at'][arguments.0.type='Literal']", message: POSITION_MESSAGE },
];

// Only the entry points talk to the process: run.mjs for the tool, each script an agent runs as a hook, each script
// a skill runs, the repo's own tools in tools/, and each global git hook in dotfiles/.git-hooks/. The rest takes the
// operating system and the home folder from the context.
const PROCESS_MESSAGE = "Take this from the command's context; only the entry points read it from the process.";
const NO_PROCESS_READS = [
  { selector: "MemberExpression[object.name='process'][property.name='platform']", message: PROCESS_MESSAGE },
  { selector: "ImportSpecifier[imported.name='homedir']", message: PROCESS_MESSAGE },
];

/**
 * Lint rules that refuse comparing with one of these texts: with `===`, in a `case`, or in a list's `.includes()`.
 * @param {string[]} texts the texts
 * @param {string} message what to write instead
 * @returns {{ selector: string, message: string }[]} the rules
 */
const refuseComparingWith = (texts, message) => {
  const literal = `Literal[value=/^(${texts.join("|")})$/]`;

  return [
    { selector: `BinaryExpression > ${literal}`, message },
    { selector: `SwitchCase > ${literal}`, message },
    { selector: `MemberExpression[property.name='includes'] > ArrayExpression > ${literal}`, message },
  ];
};

const PLATFORM_NAMES = ["win32", "darwin", "linux"];
const NO_PLATFORM_NAMES = refuseComparingWith(
  PLATFORM_NAMES,
  "Ask with isWindows() or isMac() from cli/lib/platform.mjs.",
);

// A code such as ENOENT says nothing to a reader. A constant or a function says what it means.
const NO_RAW_ERROR_CODES = refuseComparingWith(
  Object.keys(constants.errno),
  "Say what this error code means, with a named constant or a function such as devkit's isNotFound().",
);

// devkit: operating-system differences come only from the platform rules, docs/adr/0006-devkit-platform-rules-table.md.
const PLATFORM_MESSAGE = "Read operating-system differences from PLATFORM_RULES in devkit/lib/shared/platform.mjs.";
const NO_PLATFORM_CHECKS = [
  { selector: "MemberExpression[object.name='process'][property.name='platform']", message: PLATFORM_MESSAGE },
  { selector: "ImportSpecifier[imported.name='platform']", message: PLATFORM_MESSAGE },
  { selector: "CallExpression[callee.property.name='platform']", message: PLATFORM_MESSAGE },
  ...refuseComparingWith(PLATFORM_NAMES, PLATFORM_MESSAGE),
];

// devkit: the home folder comes from the run context; only processContext in devkit/lib/shared/state.mjs reads it
// from the system.
const HOME_MESSAGE = "Take the home folder from the run context (context.home).";
const NO_HOME_READS = [
  { selector: "ImportSpecifier[imported.name='homedir']", message: HOME_MESSAGE },
  { selector: "CallExpression[callee.property.name='homedir']", message: HOME_MESSAGE },
];

// Blank lines separate the logical parts of a function: declarations, blocks, and the final return.
const PADDING_LINES = [
  { blankLine: "always", prev: ["const", "let"], next: "*" },
  { blankLine: "always", prev: "*", next: ["const", "let"] },
  { blankLine: "any", prev: ["const", "let"], next: ["const", "let"] },
  { blankLine: "always", prev: "*", next: ["block-like", "return", "throw"] },
  { blankLine: "always", prev: "block-like", next: "*" },
  { blankLine: "always", prev: "import", next: "*" },
  { blankLine: "any", prev: "import", next: "import" },
];

export default [
  // scripts/ holds repo tools, such as the zip packer, not part of the CLI. Worktrees under .claude/ are other
  // checkouts of this repo: eslint doesn't read .gitignore, so it would lint them as part of this one.
  // devkit's tools/ holds one-off diagnostics, run by hand.
  { ignores: ["node_modules/", "scripts/", ".claude/worktrees/", "devkit/tools/"] },
  eslintJs.configs.recommended,
  jsdoc.configs["flat/recommended-typescript-flavor-error"],
  stylistic.configs.customize({
    indent: INDENT_SPACES,
    quotes: "double",
    semi: true,
    jsx: false,
    arrowParens: true,
    braceStyle: "1tbs",
    commaDangle: "always-multiline",
    quoteProps: "as-needed",
  }),
  {
    languageOptions: { globals: globals.node },
    settings: { jsdoc: { mode: "typescript" } },
    rules: {
      // Every body in braces, and a brace body never on one line: `return` always starts its own line.
      curly: ["error", "all"],
      "@stylistic/brace-style": ["error", "1tbs", { allowSingleLine: false }],
      "@stylistic/max-statements-per-line": ["error", { max: 1 }],
      "@stylistic/max-len": ["error", { code: MAX_LINE_LENGTH, ignoreUrls: true }],
      "@stylistic/padding-line-between-statements": ["error", ...PADDING_LINES],

      // A comment sits on its own line above the code it explains, after a blank line.
      "@stylistic/line-comment-position": ["error", { position: "above" }],
      "@stylistic/lines-around-comment": ["error", {
        beforeLineComment: true,
        allowBlockStart: true,
        allowObjectStart: true,
        allowArrayStart: true,
        allowClassStart: true,
      }],

      "id-length": ["error", { min: MIN_NAME_LENGTH, properties: "never", exceptions: SHORT_WORDS }],
      "id-denylist": ["error", ...UNCLEAR_NAMES],
      "no-restricted-syntax": [
        "error",
        ...NO_INLINE_VALUES,
        ...NO_POSITIONAL_ACCESS,
        ...NO_PROCESS_READS,
        ...NO_PLATFORM_NAMES,
        ...NO_RAW_ERROR_CODES,
      ],

      // Every exported function has a doc comment: other files use it without reading its body.
      // A function used only in its own file gets one only when its name and code don't explain it.
      "jsdoc/require-jsdoc": ["error", {
        publicOnly: true,
        require: { FunctionDeclaration: true },
        contexts: ["VariableDeclarator > ArrowFunctionExpression", "VariableDeclarator > FunctionExpression"],
      }],
      "jsdoc/require-description": "error",

      // Types are checked by `pnpm typecheck`, which knows Node's types; this rule doesn't.
      "jsdoc/no-undefined-types": "off",
    },
  },
  {
    files: [
      "cli/run.mjs",
      "agents/hooks/*.mjs",
      "skills/*/*.mjs",
      "skills/*/scripts/*.mjs",
      "task-flow/**/hooks/*.mjs",
      "task-flow/**/scripts/*.mjs",
      "tools/*.mjs",
      "dotfiles/.git-hooks/*.mjs",
    ],
    rules: {
      "no-restricted-syntax": [
        "error",
        ...NO_INLINE_VALUES,
        ...NO_POSITIONAL_ACCESS,
        ...NO_PLATFORM_NAMES,
        ...NO_RAW_ERROR_CODES,
      ],
    },
  },
  {
    // Tests keep fixture values and expected-output patterns inline, where they read best, and may ask the
    // process which operating system they run on.
    files: [
      "cli/test/**/*.mjs",
      "agents/**/*.test.mjs",
      "skills/**/*.test.mjs",
      "task-flow/**/test/*.mjs",
      "tools/*.test.mjs",
      "dotfiles/test/*.mjs",
    ],
    rules: {
      "no-restricted-syntax": ["error", ...NO_PLATFORM_NAMES, ...NO_RAW_ERROR_CODES],

      // Vitest runs the tests and never calls a hook registered with Node's runner, so such a check never runs.
      "no-restricted-imports": ["error", { name: "node:test", message: "Import test functions from vitest." }],
    },
  },
  {
    files: ["devkit/**/*.mjs"],
    rules: {
      "no-restricted-syntax": [
        "error",
        ...NO_INLINE_VALUES,
        ...NO_POSITIONAL_ACCESS,
        ...NO_PLATFORM_CHECKS,
        ...NO_HOME_READS,
        ...NO_RAW_ERROR_CODES,
      ],
    },
  },
  {
    files: ["devkit/lib/shared/state.mjs"],
    rules: {
      "no-restricted-syntax": [
        "error",
        ...NO_INLINE_VALUES,
        ...NO_POSITIONAL_ACCESS,
        ...NO_PLATFORM_CHECKS,
        ...NO_RAW_ERROR_CODES,
      ],
    },
  },
  {
    // devkit's tests keep fixture values inline too, but take the operating system from the platform rules. Its test
    // helpers, such as setup.mjs, follow the full rules.
    files: ["devkit/tests/**/*.test.mjs"],
    rules: {
      "no-restricted-syntax": ["error", ...NO_PLATFORM_CHECKS, ...NO_RAW_ERROR_CODES],
      "no-restricted-imports": ["error", { name: "node:test", message: "Import test functions from vitest." }],
    },
  },
];
