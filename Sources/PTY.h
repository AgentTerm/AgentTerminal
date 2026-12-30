#ifndef AGENTTERM_PTY_H
#define AGENTTERM_PTY_H

#include <sys/types.h>

// Returns errno on failure. The parent owns the non-blocking master and pid.
int at_pty_start(const char *cwd, const char *program, int interactive_shell,
                 char *const environment[], unsigned short columns, unsigned short rows,
                 int *master, pid_t *child);
int at_pty_resize(int master, unsigned short columns, unsigned short rows);
int at_pty_exit(pid_t child, int *exit_code);
void at_pty_signal(int master, pid_t child, int signal_number);
#endif
