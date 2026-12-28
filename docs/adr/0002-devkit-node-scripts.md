# devkit: Node.js scripts instead of PowerShell or bash

**Context:** the scripts must work in Git Bash, PowerShell and cmd on Windows and in macOS and Linux shells, and handle junctions, long paths and child processes predictably.

**Decision:** plain `.mjs` with JSDoc types checked by `// @ts-check`, using only built-in modules.

**Consequences:** the scripts need nothing installed. The tests run with the repo's Vitest, which needs `pnpm install` once. TypeScript's type checking works without a build step. Junction handling relies on Node's `lstat`, so it needs the [one-time check on Windows](../../devkit/README.md#one-time-check-on-windows).
