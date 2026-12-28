# Dotfiles

The shell and git settings for a Mac, and the programs it needs:

- `.zshrc` and `.zshenv`: zsh settings.
- `.gitconfig`: git settings, including the global git hooks below.
- `.git-hooks/`: the two global git hook scripts.
- `Brewfile`: the programs Homebrew installed on the Mac, written by `brew bundle dump`.
- `test/`: the git hooks' tests. They run in `pnpm test`.

## Git hooks

The `[hook ...]` sections in `.gitconfig` run two scripts from `.git-hooks/` in every repo. Each repo's own hooks
still run too.

- The sections need Git 2.54 or later. Older Git skips them without a message.
- Without `node` on the PATH, the sections skip the scripts, and git carries on.

- `strip-ai-attribution.mjs` removes AI `Co-Authored-By:` lines and "Generated with", "by" or "using" lines, and keeps
  human co-authors. Inside Claude Code it adds a `Claude-Session-Id:` line.
- `branch-name-rule.mjs` refuses branch names outside `<type>/<lowercase-with-dashes>` in maximsan's GitHub repos.

## Steps to bootstrap a new Mac

1. Install Apple's Command Line Tools, which are prerequisites for Git and Homebrew.

```zsh
xcode-select --install
```

2. Clone this repo.

3. Link the dotfiles into the home folder by hand, from the repo's top folder. Later, `claude-rules setup`, the
   command that sets up a Mac, will make these links; see
   [Build setup](https://github.com/maximsan/my-skills/issues/41).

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

5. Install oh-my-zsh, which `.zshrc` loads, and Volta, the Node manager. The flags stop both installers from
   changing the linked `.zshrc`.

```zsh
sh -c "$(curl -fsSL https://raw.githubusercontent.com/ohmyzsh/ohmyzsh/master/tools/install.sh)" "" --unattended --keep-zshrc
curl https://get.volta.sh | bash -s -- --skip-setup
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
- Make a checklist of steps to decommission your computer before wiping your hard drive.
- Create a [bootable USB installer for macOS](https://support.apple.com/en-us/HT201372).
- Integrate other cloud services into your Dotfiles process (Dropbox, Google Drive, etc.).
- Find inspiration and examples in other Dotfiles repositories at [dotfiles.github.io](https://dotfiles.github.io/).
