# AgentTerm shell integration for bash, loaded with `bash --rcfile`.
#
# Marks where each prompt, command and its output begin and end, so AgentTerm
# can show commands as blocks. It only prints invisible escape sequences:
#   OSC 133 ; A | B | C | D ; <exit status>   prompt start, prompt end,
#                                             output start, command finished
#   OSC 633 ; E ; <command line> ; <nonce>    the command line that was run
#   OSC 7 ; file://<host><path>               the working directory
# None of your files is written. Because --rcfile only applies to shells that
# are not login shells, your login files are read here in bash's own order.
# Set AGENTTERM_SHELL_INTEGRATION=0 before starting AgentTerm to turn it off.
#
# Written for AgentTerm (Apache-2.0). Loading through --rcfile, the DEBUG trap
# and PROMPT_COMMAND follow the same general approach as the MIT-licensed
# VS Code (microsoft/vscode, src/vs/workbench/contrib/terminal/common/scripts)
# and WezTerm (assets/shell-integration/wezterm.sh) scripts; no code was
# copied from them.

__agentterm_key=${AGENTTERM_SHELL_NONCE-}
__agentterm_login=${AGENTTERM_SHELL_LOGIN-}
# Programs started from here on, including nested shells, never see these.
unset AGENTTERM_SHELL_NONCE AGENTTERM_SHELL_LOGIN

# Your own startup files, at top level so their declarations stay global.
if [[ -n $__agentterm_login ]]; then
  if [[ -r /etc/profile ]]; then builtin source /etc/profile; fi
  if [[ -r ~/.bash_profile ]]; then builtin source ~/.bash_profile
  elif [[ -r ~/.bash_login ]]; then builtin source ~/.bash_login
  elif [[ -r ~/.profile ]]; then builtin source ~/.profile
  fi
elif [[ -r ~/.bashrc ]]; then
  builtin source ~/.bashrc
fi
unset __agentterm_login

if [[ $- != *i* || -n ${__agentterm_a-} ]]; then
  unset __agentterm_key
  return 0 2>/dev/null
fi

__agentterm_a='\[\e]133;A\a\]'
__agentterm_b='\[\e]133;B\a\]'
__agentterm_ran=
__agentterm_armed=
__agentterm_cwd=
__agentterm_hist=
__agentterm_out=
__agentterm_user_prompt=

__agentterm_status() { return "$1"; }

# Sets __agentterm_out to the number of the newest history entry.
__agentterm_history() {
  local line
  line=$(HISTTIMEFORMAT='' builtin history 1 2>/dev/null)
  line=${line#"${line%%[![:space:]]*}"}
  __agentterm_out=${line%%[!0-9]*}
}

__agentterm_report_cwd() {
  local LC_ALL=C i ch n out=
  for (( i = 0; i < ${#PWD}; i++ )); do
    ch=${PWD:i:1}
    case $ch in
      [a-zA-Z0-9/._~-]) out+=$ch ;;
      *) builtin printf -v n '%d' "'$ch"; builtin printf -v ch '%%%02X' $(( n & 255 )); out+=$ch ;;
    esac
  done
  builtin printf '\e]7;file://%s%s\a' "${HOSTNAME//[^a-zA-Z0-9.-]/}" "$out"
}

# Before the prompt: finish the previous command, report the directory, start a prompt.
__agentterm_before() {
  if [[ -n $__agentterm_ran ]]; then
    __agentterm_ran=
    builtin printf '\e]133;D;%s\a' "$1"
  fi
  if [[ $PWD != "$__agentterm_cwd" ]]; then
    __agentterm_cwd=$PWD
    __agentterm_report_cwd
  fi
  builtin printf '\e]133;A\a'
}
# Prompt themes may rebuild PS1 at any time, so check before every prompt.
__agentterm_wrap() {
  if [[ $PS1 != *"$__agentterm_a"* ]]; then PS1="$__agentterm_a$PS1$__agentterm_b"; fi
  __agentterm_history
  __agentterm_hist=$__agentterm_out
}

# Before a command: report its text and where its output starts.
__agentterm_command() {
  local s=${1:0:8192}
  s=${s//\\/\\\\}
  s=${s//;/\\x3b}
  s=${s//$'\n'/\\x0a}
  s=${s//$'\r'/\\x0d}
  s=${s//$'\t'/\\x09}
  s=${s//$'\e'/\\x1b}
  s=${s//$'\a'/\\x07}
  s=${s//[[:cntrl:]]/}
  __agentterm_ran=1
  builtin printf '\e]633;E;%s;%s\a\e]133;C\a' "$s" "$__agentterm_key"
}

if [[ -n ${bash_preexec_imported-}${__bp_imported-} ]]; then
  # bash-preexec is loaded: use its hook arrays and leave its trap alone.
  __agentterm_bp_precmd() {
    local ret=$?
    __agentterm_before "$ret"
    __agentterm_wrap
    return "$ret"
  }
  __agentterm_bp_preexec() { __agentterm_command "$1"; }
  precmd_functions+=(__agentterm_bp_precmd)
  preexec_functions+=(__agentterm_bp_preexec)
else
  # Sets __agentterm_out to the newest history line if it was added since the last prompt.
  __agentterm_recent() {
    local line num
    line=$(HISTTIMEFORMAT='' builtin history 1 2>/dev/null)
    line=${line#"${line%%[![:space:]]*}"}
    num=${line%%[!0-9]*}
    [[ -n $num && $num != "$__agentterm_hist" ]] || return 1
    line=${line#"$num"}
    line=${line#\*}
    __agentterm_out=${line#"${line%%[![:space:]]*}"}
  }
  __agentterm_prompt() {
    local ret=$?
    # A command made only of a subshell never reaches the DEBUG trap: mark it late, without output.
    if [[ -n $__agentterm_armed ]] && __agentterm_recent; then __agentterm_command "$__agentterm_out"; fi
    __agentterm_armed=
    __agentterm_before "$ret"
    if [[ -n $__agentterm_user_prompt ]]; then
      __agentterm_status "$ret"
      builtin eval "$__agentterm_user_prompt"
    fi
    __agentterm_wrap
    __agentterm_armed=1
    return "$ret"
  }
  # Runs before every simple command; only the first one after a prompt counts.
  __agentterm_debug() {
    if [[ -n $__agentterm_armed && -z ${COMP_LINE+x}${READLINE_LINE+x} && $BASH_COMMAND != __agentterm_prompt ]]; then
      # A hook added to PROMPT_COMMAND after this script is not a command you typed.
      if [[ "${PROMPT_COMMAND[*]-}" == __agentterm_prompt || "${PROMPT_COMMAND[*]-}" != *"$BASH_COMMAND"* ]]; then
        __agentterm_armed=
        # Prefer the whole line from history when this command was recorded there.
        if __agentterm_recent; then __agentterm_command "$__agentterm_out"; else __agentterm_command "$BASH_COMMAND"; fi
      fi
    fi
    return "$1"
  }
  # A DEBUG trap of yours keeps running first, with the $_ and status it expects.
  __agentterm_take() { __agentterm_out=${3-}; }
  builtin eval "__agentterm_take $(builtin trap -p DEBUG)"
  unset -f __agentterm_take
  if [[ -n $__agentterm_out ]]; then
    builtin trap -- "$__agentterm_out"$'\n''__agentterm_debug "$?" "$_"' DEBUG
  else
    builtin trap '__agentterm_debug 0 "$_"' DEBUG
  fi
  # Keep whatever PROMPT_COMMAND your configuration set up; it runs inside ours.
  for __agentterm_out in "${PROMPT_COMMAND[@]}"; do
    __agentterm_user_prompt+=$__agentterm_out$'\n'
  done
  unset PROMPT_COMMAND
  PROMPT_COMMAND=__agentterm_prompt
  __agentterm_out=
fi
