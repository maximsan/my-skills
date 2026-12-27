# Dotfiles

The shell and git settings for a Mac, and the programs it needs:

- `.zshrc` and `.zshenv`: zsh settings.
- `.gitconfig`: git settings, including the global git hooks below.
- `.git-hooks/`: the two global git hook scripts.
- `Brewfile`: every program Homebrew installed on the Mac.
- `tests/`: the git hooks' tests. They run in `pnpm test`.

## Git hooks

`hook.*` entries in `.gitconfig` run two scripts from `.git-hooks/` in every repo, as well as the repo's own hooks. They
need Git 2.54 or later; older Git skips them silently. Without `node` on the PATH, they let git continue.

- `strip-ai-attribution.mjs` removes AI `Co-Authored-By:` lines and "Generated with", "by" or "using" lines, and keeps
  human co-authors. Inside Claude Code it adds a `Claude-Session-Id:` line.
- `branch-name-rule.mjs` refuses branch names outside `<type>/<lowercase-with-dashes>` in maximsan's GitHub repos.

## Steps to bootstrap a new Mac

1. Install Apple's Command Line Tools, which are prerequisites for Git and Homebrew.

```zsh
xcode-select --install
```

2. Clone this repo.

3. Link the files into the home folder, from the repo's top folder. Until
   [`claude-rules setup` links them](https://github.com/maximsan/my-skills/issues/41), link them by hand:

```zsh
ln -s "$PWD/dotfiles/.zshrc" ~/.zshrc
ln -s "$PWD/dotfiles/.gitconfig" ~/.gitconfig
# Git settings that stay on this Mac, such as work folders, go in ~/.gitconfig.local. It is in no repo.
touch ~/.gitconfig.local
ln -s "$PWD/dotfiles/.zshenv" ~/.zshenv
ln -s "$PWD/dotfiles/.git-hooks" ~/.git-hooks
```

4. Install Homebrew, followed by the software listed in the Brewfile.

```zsh
# Install Homebrew
/bin/bash -c "$(curl -fsSL https://raw.githubusercontent.com/Homebrew/install/HEAD/install.sh)"

# Install the programs in the Brewfile
brew bundle --file dotfiles/Brewfile
```

## Refresh the Brewfile

Run this from the repo's top folder after installing or removing a program. It replaces the Brewfile with what the
Mac has installed now.

```zsh
brew bundle dump --force --file dotfiles/Brewfile
```

## TODO List

- Learn how to use [`defaults`](https://macos-defaults.com/#%F0%9F%99%8B-what-s-a-defaults-command) to record and restore System Preferences and other macOS configurations.
- Organize these growing steps into multiple script files.
- Automate symlinking and run script files with a bootstrapping tool like [Dotbot](https://github.com/anishathalye/dotbot).
- Revisit the list in [`.zshrc`](.zshrc) to customize the shell.
- Make a checklist of steps to decommission your computer before wiping your hard drive.
- Create a [bootable USB installer for macOS](https://support.apple.com/en-us/HT201372).
- Integrate other cloud services into your Dotfiles process (Dropbox, Google Drive, etc.).
- Find inspiration and examples in other Dotfiles repositories at [dotfiles.github.io](https://dotfiles.github.io/).
