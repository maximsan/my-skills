# oh-my-zsh
export ZSH="$HOME/.oh-my-zsh"
ZSH_THEME="robbyrussell"
zstyle ':omz:update' frequency 13
COMPLETION_WAITING_DOTS="true"
plugins=(git)
source $ZSH/oh-my-zsh.sh

# copy sha of last commit
alias lcc="git rev-parse HEAD | pbcopy"

# Homebrew's Ruby, ahead of the older Ruby that comes with macOS
export PATH="/opt/homebrew/opt/ruby/bin:$PATH"

# Homebrew's commands
export PATH="/opt/homebrew/bin:$PATH"

alias pn=pnpm

# Volta, the Node manager
export VOLTA_HOME="$HOME/.volta"
export PATH="$VOLTA_HOME/bin:$PATH"

# pyenv setup to manage python versions properly
if command -v pyenv 1>/dev/null 2>&1; then
  eval "$(pyenv init -)"
fi

# claude, codex and poetry
export PATH="$HOME/.local/bin:$PATH"

# Homebrew's sbin: helper commands of unbound and gnupg
export PATH="/opt/homebrew/sbin:$PATH"

# Flutter's global commands from pub, such as very_good
export PATH="$PATH":"$HOME/.pub-cache/bin"

## [Completion]
## Completion scripts setup. Remove the following line to uninstall
[[ -f $HOME/.dart-cli-completion/zsh-config.zsh ]] && . $HOME/.dart-cli-completion/zsh-config.zsh || true
## [/Completion]

# pnpm 12 puts global commands in ~/Library/pnpm/bin.
# ~/Library/pnpm still holds global commands from an older pnpm, such as tsc.
export PNPM_HOME="$HOME/Library/pnpm"
for pnpm_folder in "$PNPM_HOME" "$PNPM_HOME/bin"; do
  case ":$PATH:" in
    *":$pnpm_folder:"*) ;;
    *) export PATH="$pnpm_folder:$PATH" ;;
  esac
done
unset pnpm_folder
# pnpm end
