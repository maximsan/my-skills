# devkit: lockfile-exact installs only

**Context:** a bulk install must not change lockfiles or pick a package manager by guesswork.

**Decision:** `npm ci`, `yarn install --frozen-lockfile` or `--immutable`, `pnpm install --frozen-lockfile`, `bun install --frozen-lockfile`; ambiguous repos, such as one with lockfiles of two managers, are skipped with the reason.

**Consequences:** repos without a lockfile need one manual install first.

Sources: [npm ci](https://docs.npmjs.com/cli/v11/commands/npm-ci), [Yarn 1 install](https://classic.yarnpkg.com/en/docs/cli/install), [Yarn install (2+)](https://yarnpkg.com/cli/install), [pnpm install](https://pnpm.io/cli/install), [bun install](https://bun.com/docs/pm/cli/install).
