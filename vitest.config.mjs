// @ts-check
// vitest.config.mjs - where the tests are. A skill with scripts keeps its tests beside them: in the skill's folder or
// its scripts folder. task-review's test is the exception, in cli/test/. Each agent hook keeps its tests beside it.

import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    include: [
      "cli/test/*.test.mjs",
      "agents/hooks/*.test.mjs",
      "agents/hooks/lib/*.test.mjs",
      "skills/*/*.test.mjs",
      "skills/*/scripts/*.test.mjs",
    ],

    // cli.test.mjs stops a run of the CLI after 15 seconds. This limit is longer, so a stuck run fails with that
    // file's message. The message shows the output so far.
    testTimeout: 20_000,
  },
});
