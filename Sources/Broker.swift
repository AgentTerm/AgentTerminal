import Foundation
import Darwin

// One private helper per session. Pipes contain no data on disk. The writer
// never waits indefinitely for an unresponsive or already closed window.
private func fifo(_ path: String, _ flags: Int32) -> Int32 {
    let fd = open(path, flags | O_NONBLOCK | O_CLOEXEC | O_NOFOLLOW)
    var info = stat()
    guard fd >= 0, fstat(fd, &info) == 0, (info.st_mode & S_IFMT) == S_IFIFO,
          info.st_uid == getuid(), info.st_mode & 0o077 == 0 else {
        if fd >= 0 { close(fd) }
        return -1
    }
    return fd
}

private func packet(_ fd: Int32, _ obj: Payload) -> Bool {
    guard fd >= 0, var bytes = try? JSONSerialization.data(withJSONObject: obj) else { return false }
    bytes.append(10)
    return bytes.withUnsafeBytes { buffer in
        var offset = 0
        while offset < bytes.count {
            let wrote = Darwin.write(fd, buffer.baseAddress!.advanced(by: offset), bytes.count - offset)
            if wrote > 0 { offset += wrote; continue }
            if errno == EINTR { continue }
            if errno != EAGAIN { return false }
            var p = pollfd(fd: fd, events: Int16(POLLOUT), revents: 0)
            if poll(&p, 1, 2000) <= 0 { return false }
        }
        return true
    }
}

private func listen(_ fd: Int32, readWait: Int32, _ handle: (Payload) -> Bool) {
    var buf = [UInt8](repeating: 0, count: 32768), data = Data()
    while true {
        var p = pollfd(fd: fd, events: Int16(POLLIN), revents: 0)
        let n = poll(&p, 1, readWait)
        if n < 0 && errno == EINTR { continue }
        if n < 0 { break }
        let len = Darwin.read(fd, &buf, buf.count)
        if len < 0 && (errno == EAGAIN || errno == EINTR) { continue }
        if len <= 0 { break }
        data.append(buf, count: len)
        while let end = data.firstIndex(of: 10) {
            let json = data[..<end]
            data.removeSubrange(...end)
            if let obj = try? JSONSerialization.jsonObject(with: json) as? Payload, !handle(obj) { return }
        }
        if data.count > 2_097_152 { break }
    }
}

enum Broker {
    static func stop(home: URL, id: String) throws {
        guard UUID(uuidString: id) != nil else { return }
        let fd = fifo(home.appendingPathComponent(id).appendingPathComponent("control").path, O_WRONLY)
        if fd >= 0 {
            defer { close(fd) }
            guard packet(fd, ["op":"shutdown", "client":UUID().uuidString]) else { throw AppError("停止指令发送失败") }
        } else if errno != ENOENT && errno != ENXIO { throw AppError("无法确认后台进程是否已停止。") }
    }

    static func serve(home: URL, id: String) throws {
        guard UUID(uuidString: id) != nil else { throw AppError("无效会话编号") }
        signal(SIGPIPE, SIG_IGN)
        let dir = home.appendingPathComponent(id)
        let lock = open(dir.appendingPathComponent("owner").path, O_CREAT | O_RDWR | O_NOFOLLOW | O_CLOEXEC, 0o600)
        guard lock >= 0, flock(lock, LOCK_EX | LOCK_NB) == 0 else { throw AppError("会话已在运行") }
        let path = dir.appendingPathComponent("control").path
        if mkfifo(path, 0o600) != 0 && errno != EEXIST { throw AppError("无法建立会话管道") }
        let pipe = fifo(path, O_RDWR)
        guard pipe >= 0 else { throw AppError("无法接收会话输入") }

        let queue = DispatchQueue(label: "AgentTerm.broker.output")
        var output: Int32 = -1, history = Data(), active = ""
        var terminal: TerminalSession?
        var root = "", agent = ""
        func disconnect() { if output >= 0 { close(output); output = -1 } }
        func emit(_ fields: Payload) {
            if output >= 0 && !packet(output, fields) { disconnect() }
        }
        func consume(_ data: Data) {
            history.append(data)
            if history.count > 524288 { history = Data(history.suffix(393216)) }
            emit(["data": data.base64EncodedString()])
        }
        func finish(_ code: Int, _ error: String? = nil) -> Never {
            unlink(path)
            if let error { emit(["error": error]) }
            emit(["exit": code])
            disconnect()
            exit(0)
        }
        // Remove abandoned bootstrap helpers even if a client failed before attaching.
        queue.asyncAfter(deadline: .now() + 12) { if terminal == nil { finish(1) } }
        listen(pipe, readWait: -1) { obj in
            queue.sync {
                guard let op = obj["op"] as? String, let token = obj["client"] as? String,
                      UUID(uuidString: token) != nil else { return }
                let cols = max(2, min(1000, obj["cols"] as? Int ?? 90))
                let rows = max(1, min(500, obj["rows"] as? Int ?? 28))
                if op == "attach", let requested = obj["project"] as? String, let kind = obj["agent"] as? String {
                    let out = fifo(dir.appendingPathComponent(token).path, O_WRONLY)
                    if out < 0 { return }
                    if terminal != nil && (root != requested || agent != kind) {
                        _ = packet(out, ["error": "运行中的会话与项目或 Agent 不匹配。","exit": 127])
                        close(out)
                        return
                    }
                    emit(["exit": -1])
                    disconnect()
                    output = out
                    active = token
                    if let terminal {
                        emit(["replay": history.base64EncodedString()])
                        terminal.resize(cols: cols, rows: rows)
                    } else {
                        root = requested
                        agent = kind
                        do {
                            terminal = try TerminalSession(directory: URL(fileURLWithPath: root), agent: agent,
                                cols: cols, rows: rows, onData: { data in queue.sync { consume(data) } },
                                onExit: { code in queue.sync { finish(code) } })
                        } catch { finish(127, error.localizedDescription) }
                    }
                    emit(["ready": true])
                } else if op == "shutdown" { terminal?.stop() } else if token == active {
                    switch op {
                    case "input":
                        if let str = obj["data"] as? String, let data = Data(base64Encoded: str) { terminal?.write(data) }
                    case "resize": terminal?.resize(cols: cols, rows: rows)
                    case "detach": emit(["exit": -1]); disconnect()
                    case "stop": terminal?.stop()
                    default: break
                    }
                }
            }
            return true
        }
        terminal?.stop()
        unlink(path)
    }
}

final class SessionLink {
    private let client = UUID().uuidString
    private var control: Int32 = -1
    private let queue = DispatchQueue(label: "AgentTerm.broker.input")
    private var closed = false

    init(home: URL, executable: URL, id: String, project: String, agent: String, cols: Int, rows: Int,
         receive: @escaping (Payload) -> Void) throws {
        guard UUID(uuidString: id) != nil else { throw AppError("会话编号必须为 UUID") }
        let dir = home.appendingPathComponent(id)
        try FileManager.default.createDirectory(at: dir, withIntermediateDirectories: true, attributes: [.posixPermissions: 0o700])
        let path = dir.appendingPathComponent("control").path
        control = fifo(path, O_WRONLY)
        if control < 0 {
            let process = Process()
            process.executableURL = executable
            process.arguments = ["--pty-helper", home.path, id]
            process.standardInput = FileHandle.nullDevice
            process.standardOutput = FileHandle.nullDevice
            process.standardError = FileHandle.nullDevice
            try process.run()
            for _ in 0..<250 {
                usleep(10000)
                control = fifo(path, O_WRONLY)
                if control >= 0 { break }
            }
        }
        guard control >= 0 else { throw AppError("无法连接终端守护进程。") }
        let reply = dir.appendingPathComponent(client).path
        guard mkfifo(reply, 0o600) == 0 else { throw AppError("无法创建终端输出通道") }
        let reader = fifo(reply, O_RDONLY)
        guard reader >= 0, packet(control, ["op": "attach", "client": client, "project": project, "agent": agent, "cols": cols, "rows": rows]) else {
            if reader >= 0 { close(reader) }
            unlink(reply)
            throw AppError("终端进程连接失败。")
        }
        DispatchQueue.global(qos: .userInitiated).async {
            defer { close(reader); unlink(reply) }
            var ended = false
            listen(reader, readWait: 5000) { event in
                if event["ready"] != nil { unlink(reply) }
                if event["exit"] != nil { ended = true }
                receive(event)
                return !ended
            }
            if !ended { receive(["exit": -1]) }
        }
    }

    @discardableResult func post(_ payload: Payload) -> Bool {
        queue.sync {
            guard !closed else { return false }
            var message = payload
            message["client"] = client
            let sent = packet(control, message)
            if !sent || ["stop","detach"].contains(message["op"] as? String ?? "") {
                closed = true
                close(control)
                control = -1
            }
            return sent
        }
    }
    deinit { if control >= 0 { close(control) } }
}
