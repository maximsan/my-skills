---
"claude-rules": minor
---

The dotfiles moved here from the `my-dotfiles` repo, into `dotfiles/`, as [the decision record](docs/adr/0001-one-repo-sets-up-every-mac-and-project.md) decides.

- The files came without the old repo's history: `.zshrc`, `.zshenv`, `.gitconfig`, the two global git hooks in
  `.git-hooks/`, the `Brewfile` and the hooks' tests.
- The hooks' tests run in `pnpm test`, and the hook scripts and their tests are linted and type-checked with the rest
  of the repo.
  - Old: Node's built-in test runner ran them, and the scripts borrowed this repo's lint config by hand.
- The `Brewfile` is the unedited output of `brew bundle dump`, so a refresh is one command.
  - Old: it listed programs the Mac no longer had, such as `nvm` and `postgresql@14`, and two retired taps. It missed
    programs in use, such as `gh` and `postgresql@18`.
- `.zshrc` adds only folders that exist to `PATH`, and uses `$HOME` instead of the home folder's full path.
  - Old: it added 8 folders that don't exist and ran `yarn global bin` at every shell start. It had an alias for an
    Intel Homebrew that can't run on an M1 Mac without Rosetta 2, and one that opened `.tsx` files in WebStorm, which
    isn't installed. It had two pnpm blocks; one now adds both pnpm folders.
