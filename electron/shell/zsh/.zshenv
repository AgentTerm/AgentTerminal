# AgentTerm shell integration: zsh startup shim (1 of 4).
#
# AgentTerm starts zsh with ZDOTDIR pointing at this directory so that command
# markers can be installed without touching any of your own files. Each shim
# puts your ZDOTDIR back, reads your own startup file in zsh's normal order,
# and only then lets zsh continue with the next shim. Nothing is written.
#
# Written for AgentTerm (Apache-2.0). The ZDOTDIR hand-over is the same idea
# as the MIT-licensed VS Code shell integration (microsoft/vscode,
# src/vs/workbench/contrib/terminal/common/scripts); no code was copied.
# Set AGENTTERM_SHELL_INTEGRATION=0 before starting AgentTerm to turn it off.

typeset -g __agentterm_dir=${ZDOTDIR-}
typeset -g __agentterm_nonce=${AGENTTERM_SHELL_NONCE-}
typeset -g __agentterm_user_set=${+AGENTTERM_USER_ZDOTDIR}
typeset -g __agentterm_user_zdotdir=${AGENTTERM_USER_ZDOTDIR-}
typeset -g __agentterm_user_export=1
# Programs started from here on, including nested shells, never see these.
unset AGENTTERM_SHELL_NONCE AGENTTERM_USER_ZDOTDIR

# Put your ZDOTDIR back exactly as it was (or as your own files last left it).
__agentterm_user() {
  if (( __agentterm_user_set )); then
    if (( __agentterm_user_export )); then
      typeset -gx ZDOTDIR=$__agentterm_user_zdotdir
    else
      typeset -g +x ZDOTDIR=$__agentterm_user_zdotdir
    fi
  else
    unset ZDOTDIR
  fi
}
# Remember what your file left behind, then point zsh at the next shim.
# The private value is never exported.
__agentterm_hold() {
  if [[ ! -o rcs ]]; then __agentterm_done; return; fi
  __agentterm_user_set=${+ZDOTDIR}
  __agentterm_user_zdotdir=${ZDOTDIR-}
  if [[ ${(t)ZDOTDIR-} == *export* ]]; then __agentterm_user_export=1; else __agentterm_user_export=0; fi
  typeset -g +x ZDOTDIR=$__agentterm_dir
}
# Leave no trace of the hand-over.
__agentterm_done() {
  unset __agentterm_dir __agentterm_nonce __agentterm_user_set __agentterm_user_zdotdir __agentterm_user_export
  unfunction __agentterm_user __agentterm_hold __agentterm_done 2>/dev/null
}

__agentterm_user
if [[ -n $__agentterm_dir && ! ${ZDOTDIR:-$HOME} -ef $__agentterm_dir && -r ${ZDOTDIR:-$HOME}/.zshenv ]]; then
  builtin source "${ZDOTDIR:-$HOME}/.zshenv"
fi
if [[ -o interactive && -n $__agentterm_dir ]]; then
  __agentterm_hold
else
  __agentterm_done
fi
