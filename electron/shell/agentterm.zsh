# AgentTerm shell integration for zsh.
#
# Marks where each prompt, command and its output begin and end, so AgentTerm
# can show commands as blocks. It only prints invisible escape sequences:
#   OSC 133 ; A | B | C | D ; <exit status>   prompt start, prompt end,
#                                             output start, command finished
#   OSC 633 ; E ; <command line> ; <nonce>    the command line that was run
#   OSC 7 ; file://<host><path>               the working directory
# No file is written and no option of yours is changed.
#
# Written for AgentTerm (Apache-2.0). The sequence names follow the public
# FinalTerm (OSC 133) and VS Code (OSC 633) conventions, as also used by the
# MIT-licensed VS Code and WezTerm shell integration scripts; no code was
# copied from them.

[[ -o interactive ]] || return 0
(( ${+__agentterm_key} )) && return 0

typeset -g __agentterm_key=${__agentterm_nonce-}
typeset -g __agentterm_ran= __agentterm_cwd=
typeset -g __agentterm_a=$'\e]133;A\a' __agentterm_b=$'\e]133;B\a'

__agentterm_report_cwd() {
  builtin emulate -L zsh
  builtin setopt no_multibyte
  local i ch out=
  for (( i = 0; i < ${#PWD}; i++ )); do
    ch=${PWD:$i:1}
    if [[ $ch == [a-zA-Z0-9/._~-] ]]; then
      out+=$ch
    else
      out+=%${(l:2::0:)$(( [##16] #ch ))}
    fi
  done
  builtin print -rn -- $'\e]7;file://'${HOST//[^a-zA-Z0-9.-]/}$out$'\a'
}

__agentterm_precmd() {
  local ret=$? percent=0
  [[ -o promptpercent ]] && percent=1
  builtin emulate -L zsh
  if [[ -n $__agentterm_ran ]]; then
    __agentterm_ran=
    builtin print -rn -- $'\e]133;D;'$ret$'\a'
  fi
  if [[ $PWD != $__agentterm_cwd ]]; then
    __agentterm_cwd=$PWD
    __agentterm_report_cwd
  fi
  builtin print -rn -- $__agentterm_a
  # Themes may rebuild the prompt at any time, so check before every prompt.
  if (( percent )) && [[ $PS1 != *"$__agentterm_a"* ]]; then
    PS1="%{$__agentterm_a%}$PS1%{$__agentterm_b%}"
  fi
  return $ret
}

__agentterm_preexec() {
  builtin emulate -L zsh
  __agentterm_ran=1
  local cmd=${1:-${3-}}
  cmd=${cmd:0:8192}
  cmd=${cmd//\\/\\\\}
  cmd=${cmd//;/\\x3b}
  cmd=${cmd//$'\n'/\\x0a}
  cmd=${cmd//$'\r'/\\x0d}
  cmd=${cmd//$'\t'/\\x09}
  cmd=${cmd//$'\e'/\\x1b}
  cmd=${cmd//$'\a'/\\x07}
  cmd=${cmd//[[:cntrl:]]/}
  builtin print -rn -- $'\e]633;E;'$cmd';'$__agentterm_key$'\a\e]133;C\a'
}

typeset -ga precmd_functions preexec_functions
precmd_functions+=(__agentterm_precmd)
preexec_functions+=(__agentterm_preexec)
