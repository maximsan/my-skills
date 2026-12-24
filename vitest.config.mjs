// @ts-check
// vitest.config.mjs - where the tests are. A skill with scripts keeps its tests beside them: in the skill's folder or
// its scripts folder. task-review's test is the exception, in cli/test/.

import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    include: ["cli/test/*.test.mjs", "skills/*/*.test.mjs", "skills/*/scripts/*.test.mjs"],

    // Longer than the 15 seconds cli.test.mjs gives a run of the CLI, so a stuck run fails with that test's own
    // message, which holds the output so far.
    testTimeout: 20_000,
  },
});
