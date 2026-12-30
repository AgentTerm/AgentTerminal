# AgentTerm shell integration: zsh startup shim (2 of 4). See .zshenv.
if (( ${+functions[__agentterm_user]} )); then
  __agentterm_user
  if [[ -r ${ZDOTDIR:-$HOME}/.zprofile ]]; then builtin source "${ZDOTDIR:-$HOME}/.zprofile"; fi
  __agentterm_hold
fi
