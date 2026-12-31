# AgentTerm shell integration: zsh startup shim (4 of 4). See .zshenv.
if (( ${+functions[__agentterm_user]} )); then
  __agentterm_user
  if [[ -r ${ZDOTDIR:-$HOME}/.zlogin ]]; then builtin source "${ZDOTDIR:-$HOME}/.zlogin"; fi
  __agentterm_done
fi
