// @ts-check
// vitest.config.mjs - where the tests are. A skill with scripts keeps its tests beside them: in the skill's folder or
// its scripts folder. task-review's test is the exception, in the task flow's own tests folder. Each agent hook keeps
// its tests beside it, and so do the repo's own tools in tools/. The other parts keep theirs in their own tests folder:
// - the core and machine setup: cli/test/
// - the task flow: task-flow/cli/test/
// - devkit: devkit/tests/, in folders that mirror devkit/lib/
// - the dotfiles: dotfiles/test/

import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    include: [
      "cli/test/*.test.mjs",
      "agents/hooks/*.test.mjs",
      "agents/hooks/lib/*.test.mjs",
      "skills/*/*.test.mjs",
      "skills/*/scripts/*.test.mjs",
      "task-flow/**/*.test.mjs",
      "devkit/tests/**/*.test.mjs",
      "tools/*.test.mjs",
      "dotfiles/test/*.test.mjs",
    ],

    // cli.test.mjs stops a run of the CLI after 15 seconds. This limit is longer, so a stuck run fails with that
    // file's message. The message shows the output so far.
    testTimeout: 20_000,
  },
});
