---
"claude-rules": minor
---

The dotfiles moved here from the `my-dotfiles` repo, into `dotfiles/`, as [the decision record](docs/adr/0001-one-repo-sets-up-every-mac-and-project.md) decides.

- The files came without the old repo's history: `.zshrc`, `.zshenv`, `.gitconfig`, the two global git hooks in
  `.git-hooks/`, the `Brewfile` and the git hooks' tests.
- The git hooks' tests run in `pnpm test`.
  - Old: they ran with `node --test`, Node's built-in test runner.
- This repo's lint and type check cover the git hook scripts and their tests.
  - Old: the scripts were linted by pointing ESLint at this repo's config by hand.
- The `Brewfile` is the unedited output of `brew bundle dump`. One command refreshes it:
  `brew bundle dump --force --file dotfiles/Brewfile`.
  - Old: it listed programs the Mac no longer had, such as `nvm` and `postgresql@14`, and two taps Homebrew retired.
  - Old: it missed programs in use, such as `gh` and `postgresql@18`.
- `.zshrc` was cleaned up:
  - Old: it added 8 folders to `PATH` that don't exist. New: it adds only folders that exist.
  - Old: it ran `yarn global bin` at every shell start. New: that line is gone.
  - Old: it had an alias for the Intel copy of Homebrew. That copy can't run on an M1 Mac without Rosetta 2, Apple's
    tool that runs Intel programs. New: the alias is gone.
  - Old: it had an alias that opened `.tsx` files in WebStorm, which isn't installed. New: the alias is gone.
  - Old: it had two pnpm blocks. New: one block adds both pnpm folders.
  - Old: it wrote the home folder's full path. New: it writes `$HOME`.
