# AgentTerm shell integration: zsh startup shim (3 of 4). See .zshenv.
if (( ${+functions[__agentterm_user]} )); then
  __agentterm_user
  # A system zshrc may have derived the history file from the private ZDOTDIR.
  if [[ ${HISTFILE-} == $__agentterm_dir/* ]]; then HISTFILE=${ZDOTDIR:-$HOME}/${HISTFILE:t}; fi
  if [[ -r ${ZDOTDIR:-$HOME}/.zshrc ]]; then builtin source "${ZDOTDIR:-$HOME}/.zshrc"; fi
  # After your own configuration, so the markers wrap whatever prompt it set up.
  if [[ -r ${__agentterm_dir:h}/agentterm.zsh ]]; then builtin source "${__agentterm_dir:h}/agentterm.zsh"; fi
  if [[ -o login ]]; then __agentterm_hold; else __agentterm_done; fi
fi
