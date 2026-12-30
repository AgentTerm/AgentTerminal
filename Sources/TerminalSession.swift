import Foundation
import Darwin

/// Owns one foreground PTY. Output callbacks receive raw byte chunks in order,
/// on a private queue. A UTF-8 codepoint may span multiple chunks.
final class TerminalSession {
    private let child: Child

    init(directory: URL, agent: String, cols: Int, rows: Int,
         onData: @escaping (Data) -> Void, onExit: @escaping (Int) -> Void) throws {
        guard directory.isFileURL, !directory.path.utf8.contains(0) else {
            throw Failure("请选择本机项目目录")
        }
        var env = ProcessInfo.processInfo.environment
        let path = Self.executablePath(in: env)
        let command: String
        switch agent {
        case "shell":
            command = "/bin/zsh"
        case "claude", "codex", "gemini":
            guard let program = path.map({ $0 + "/" + agent }).first(where: {
                FileManager.default.isExecutableFile(atPath: $0)
            }) else {
                throw Failure("未找到 \(agent) CLI，请先安装并配置 PATH，再新建会话。")
            }
            command = program
        default:
            throw Failure("不支持的终端类型")
        }

        env["TERM"] = "xterm-256color"
        env["COLORTERM"] = "truecolor"
        env["TERM_PROGRAM"] = "AgentTerm"
        env["AGENTTERM"] = "1"
        env["PWD"] = directory.path
        env["PATH"] = path.joined(separator: ":")
        if env["LANG", default: ""].isEmpty { env["LANG"] = "en_US.UTF-8" }
        for key in ["COLUMNS", "LINES", "TERM_SESSION_ID", "TERM_PROGRAM_VERSION", "TMUX", "TMUX_PANE"] {
            env.removeValue(forKey: key)
        }

        var strings = env.map { strdup($0.key + "=" + $0.value) }
        defer { strings.forEach { free($0) } }
        guard strings.allSatisfy({ $0 != nil }) else { throw Failure("无法分配终端环境变量") }
        strings.append(nil)
        var fd: Int32 = -1
        var pid: pid_t = -1
        let code = at_pty_start(directory.path, command, agent == "shell" ? 1 : 0, &strings,
                                Self.dimension(cols), Self.dimension(rows), &fd, &pid)
        guard code == 0 else {
            throw Failure("启动 \(agent) 失败：\(String(cString: strerror(code)))")
        }

        child = Child(fd: fd, pid: pid, data: onData, exit: onExit)
        child.start()
    }

    /// Finder processes often inherit only /usr/bin:/bin:/usr/sbin:/sbin.
    /// Avoid evaluating user shell scripts merely to launch an agent.
    static func executablePath(in environment: [String: String]) -> [String] {
        let home = environment["HOME"] ?? FileManager.default.homeDirectoryForCurrentUser.path
        var paths = (environment["PATH"] ?? "").split(separator: ":").map(String.init)
        paths += [home + "/.local/bin", "/opt/homebrew/bin", "/usr/local/bin", home + "/.npm-global/bin",
                  home + "/Library/pnpm", home + "/.volta/bin", home + "/.bun/bin", home + "/bin"]
        let nvm = (environment["NVM_DIR"] ?? (home + "/.nvm")) + "/versions/node"
        if nvm.hasPrefix("/"), let versions = try? FileManager.default.contentsOfDirectory(atPath: nvm) {
            paths += versions.filter { $0.hasPrefix("v") }
                .sorted { $0.compare($1, options: .numeric) == .orderedDescending }
                .map { nvm + "/" + $0 + "/bin" }
        }
        paths += ["/usr/bin", "/bin", "/usr/sbin", "/sbin"]
        var seen = Set<String>()
        return paths.filter { $0.hasPrefix("/") && !$0.contains(":") && seen.insert($0).inserted }
    }

    private static func dimension(_ value: Int) -> UInt16 { UInt16(max(1, min(4096, value))) }

    func write(_ data: Data) {
        guard !data.isEmpty else { return }
        child.queue.async { [child] in child.enqueue(data) }
    }

    func resize(cols: Int, rows: Int) {
        child.queue.async { [child] in
            guard !child.finished && !child.stopping else { return }
            _ = at_pty_resize(child.fd, Self.dimension(cols), Self.dimension(rows))
        }
    }

    func stop() { child.queue.async { [child] in child.stop() } }

    deinit { stop() }

    private struct Failure: LocalizedError {
        let errorDescription: String?
        init(_ message: String) { errorDescription = message }
    }

    /// All descriptor access and process signaling are serialized. The exit
    /// watcher keeps the state alive until the child has been reaped, even
    /// when the UI removes its session or releases the outer object.
    private final class Child {
        let queue: DispatchQueue
        let fd: Int32
        private let pid: pid_t
        private let output: (Data) -> Void
        private let exit: (Int) -> Void
        private let reader: DispatchSourceRead
        private let watcher: DispatchSourceProcess
        private let writer: DispatchSourceWrite
        private var pending = Data()
        private var watchingWrite = false
        private(set) var finished = false
        private(set) var stopping = false

        init(fd: Int32, pid: pid_t, data: @escaping (Data) -> Void, exit: @escaping (Int) -> Void) {
            self.fd = fd
            self.pid = pid
            self.output = data
            self.exit = exit
            queue = DispatchQueue(label: "app.agentterm.pty.\(pid)", qos: .userInitiated)
            reader = DispatchSource.makeReadSource(fileDescriptor: fd, queue: queue)
            writer = DispatchSource.makeWriteSource(fileDescriptor: fd, queue: queue)
            watcher = DispatchSource.makeProcessSource(identifier: pid, eventMask: .exit, queue: queue)
        }

        func start() {
            // Keep the shared descriptor open until both sources have relinquished it.
            let closed = DispatchGroup()
            closed.enter()
            closed.enter()
            reader.setEventHandler { [weak self] in self?.drain() }
            reader.setCancelHandler { closed.leave() }
            writer.setEventHandler { [weak self] in self?.flush() }
            writer.setCancelHandler { closed.leave() }
            closed.notify(queue: queue) { [fd] in Darwin.close(fd) }
            watcher.setEventHandler { self.reap() }
            reader.resume()
            watcher.resume()
            // Also covers a very short-lived executable that exited before registration.
            queue.async { self.reap() }
        }

        private func drain() {
            guard !finished else { return }
            var buffer = [UInt8](repeating: 0, count: 32768)
            // Yield to queued input and window changes during continuous output.
            for _ in 0..<32 {
                let n = Darwin.read(fd, &buffer, buffer.count)
                if n > 0 {
                    output(Data(buffer.prefix(n)))
                } else if n < 0 && errno == EINTR {
                    continue
                } else {
                    if n == 0 || (errno != EAGAIN && errno != EWOULDBLOCK) {
                        // Avoid a hot read loop on EOF while waiting for exit.
                        reader.setEventHandler(handler: nil)
                        reap()
                    }
                    break
                }
            }
        }

        func enqueue(_ data: Data) {
            guard !stopping && !finished else { return }
            guard data.count <= 8 * 1024 * 1024 - pending.count else {
                output(Data("\r\n[AgentTerm] 等待写入的数据超过 8 MiB，本次输入未发送。\r\n".utf8))
                return
            }
            pending.append(data)
            if !watchingWrite { flush() }
        }

        private func flush() {
            guard !finished else { return }
            // Keep the normally writable PTY off the run loop until backpressure.
            if watchingWrite {
                writer.suspend()
                watchingWrite = false
            }
            guard !stopping else { return }
            while !pending.isEmpty {
                let n = pending.withUnsafeBytes { Darwin.write(fd, $0.baseAddress, $0.count) }
                if n > 0 {
                    pending.removeFirst(n)
                } else if n < 0 && errno == EINTR {
                    continue
                } else if n < 0 && (errno == EAGAIN || errno == EWOULDBLOCK) {
                    watchingWrite = true
                    writer.resume()
                    return
                } else {
                    pending.removeAll()
                    return
                }
            }
        }

        private var stopGroups: [pid_t] = []
        private var stopDeadline: DispatchTime = .now()

        // A process group can outlive its leader (for example, a pipeline).
        // Confirm a remaining member still belongs to this PTY's session before
        // signaling a saved group, even if the original shell has already exited.
        private func belongsToSession(_ group: pid_t) -> Bool {
            guard group > 1, group != getpgrp(), kill(-group, 0) == 0 else { return false }
            var members = [pid_t](repeating: 0, count: 16)
            let bytes = members.withUnsafeMutableBytes {
                proc_listpids(UInt32(PROC_PGRP_ONLY), UInt32(group), $0.baseAddress, Int32($0.count))
            }
            return bytes > 0 && members.contains { $0 > 1 && getsid($0) == pid }
        }

        func stop() {
            guard !finished && !stopping else { return }
            stopping = true
            pending.removeAll()
            stopGroups = [pid]
            let job = tcgetpgrp(fd)
            if job > 1 && job != pid { stopGroups.append(job) }
            stopDeadline = .now() + .milliseconds(450)
            at_pty_signal(fd, pid, SIGHUP)
            queue.asyncAfter(deadline: stopDeadline) {
                if !self.finished { at_pty_signal(self.fd, self.pid, SIGKILL) }
            }
        }

        private var reaped = false
        private func reap() {
            guard !reaped else { return }
            var code: Int32 = 0
            guard at_pty_exit(pid, &code) != 0 else { return }
            reaped = true
            drain()
            finished = true
            watcher.cancel()
            reader.cancel()
            writer.cancel()
            if !watchingWrite { writer.resume() }
            let result = Int(code)
            // Broker exits as soon as it receives this callback. Keep it alive
            // through the grace period if the shell left a job ignoring SIGHUP.
            let remaining = stopGroups.filter(belongsToSession)
            if remaining.isEmpty { exit(result); return }
            queue.asyncAfter(deadline: stopDeadline) {
                for group in remaining where self.belongsToSession(group) { kill(-group, SIGKILL) }
                self.exit(result)
            }
        }
    }
}
