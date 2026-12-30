#include "PTY.h"
#include <sys/ioctl.h>
#include <sys/wait.h>
#include <errno.h>
#include <fcntl.h>
#include <signal.h>
#include <spawn.h>
#include <unistd.h>
#include <util.h>

int at_pty_resize(int master, unsigned short columns, unsigned short rows) {
    struct winsize size = {.ws_row = rows, .ws_col = columns};
    return ioctl(master, TIOCSWINSZ, &size) < 0 ? errno : 0;
}

int at_pty_start(const char *cwd, const char *program, int interactive_shell,
                 char *const environment[], unsigned short columns, unsigned short rows,
                 int *master, pid_t *child) {
    int err = 0, fd = -1, report[2] = {-1, -1};
    pid_t pid = -1;
    struct winsize size = {.ws_row = rows, .ws_col = columns};
    char *args[] = {(char *)program, interactive_shell ? "-l" : NULL, "-i", NULL};
    posix_spawnattr_t attr;
    posix_spawn_file_actions_t actions;
    sigset_t all, empty;
    sigemptyset(&empty);
    sigfillset(&all);
    sigdelset(&all, SIGKILL);
    sigdelset(&all, SIGSTOP);

    // Allocate in the parent. After forkpty no Objective-C or Swift is safe.
    if ((err = posix_spawnattr_init(&attr))) return err;
    if ((err = posix_spawn_file_actions_init(&actions))) {
        posix_spawnattr_destroy(&attr);
        return err;
    }
    // SETEXEC replaces the forkpty child instead of starting a grandchild.
    // CLOEXEC_DEFAULT keeps unrelated app descriptors out of the terminal.
    if ((err = posix_spawnattr_setflags(&attr, POSIX_SPAWN_SETEXEC |
            POSIX_SPAWN_CLOEXEC_DEFAULT | POSIX_SPAWN_SETSIGDEF | POSIX_SPAWN_SETSIGMASK)) ||
        (err = posix_spawnattr_setsigdefault(&attr, &all)) ||
        (err = posix_spawnattr_setsigmask(&attr, &empty))) goto done;
    for (int i = 0; i < 3; i++) {
        if ((err = posix_spawn_file_actions_addinherit_np(&actions, i))) goto done;
    }
    if (pipe(report) < 0) { err = errno; goto done; }
    for (int i = 0; i < 2; i++) {
        if (report[i] < 3) {
            int replacement = fcntl(report[i], F_DUPFD_CLOEXEC, 3);
            if (replacement < 0) { err = errno; goto done; }
            close(report[i]);
            report[i] = replacement;
        }
        if (fcntl(report[i], F_SETFD, FD_CLOEXEC) < 0) { err = errno; goto done; }
    }
    pid = forkpty(&fd, NULL, NULL, &size);
    if (pid < 0) { err = errno; goto done; }
    if (pid == 0) {
        close(report[0]);
        if (chdir(cwd) < 0) err = errno;
        else err = posix_spawn(NULL, program, &actions, &attr, args, environment);
        while (write(report[1], &err, sizeof(err)) < 0 && errno == EINTR) {}
        _exit(127);
    }

    close(report[1]);
    report[1] = -1;
    ssize_t n;
    do { n = read(report[0], &err, sizeof(err)); } while (n < 0 && errno == EINTR);
    if (n < 0) err = errno;
    else if (n > 0 && n != sizeof(err)) err = EIO;
    if (!err && (fcntl(fd, F_SETFD, FD_CLOEXEC) < 0 ||
                 fcntl(fd, F_SETFL, O_NONBLOCK) < 0)) err = errno;
    if (err) {
        close(fd);
        kill(pid, SIGKILL);
        while (waitpid(pid, NULL, 0) < 0 && errno == EINTR) {}
    } else {
        *master = fd;
        *child = pid;
    }
done:
    if (report[0] >= 0) close(report[0]);
    if (report[1] >= 0) close(report[1]);
    posix_spawn_file_actions_destroy(&actions);
    posix_spawnattr_destroy(&attr);
    return err;
}

int at_pty_exit(pid_t child, int *exit_code) {
    int status;
    pid_t p;
    do { p = waitpid(child, &status, WNOHANG); } while (p < 0 && errno == EINTR);
    if (p == 0) return 0;
    if (p < 0) { *exit_code = -1; return 1; }
    if (WIFEXITED(status)) *exit_code = WEXITSTATUS(status);
    else if (WIFSIGNALED(status)) *exit_code = 128 + WTERMSIG(status);
    else return 0;
    return 1;
}

void at_pty_signal(int master, pid_t child, int signal_number) {
    // A shell's foreground job may have started a process group of its own.
    pid_t foreground = tcgetpgrp(master);
    if (foreground > 1 && foreground != child && foreground != getpgrp())
        kill(-foreground, signal_number);
    if (child > 1 && child != getpgrp() && kill(-child, signal_number) == -1)
        kill(child, signal_number);
}
