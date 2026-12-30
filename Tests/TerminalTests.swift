import Foundation
import Darwin

@main
private enum TerminalTests {
    private final class Recorder {
        var data = Data()
        var exits: [Int] = []
        let done = DispatchSemaphore(value: 0)
        func receive(_ bytes: Data) { data.append(bytes) }
        func finish(_ code: Int) { exits.append(code); done.signal() }
        func wait() -> String {
            precondition(done.wait(timeout: .now() + 8) == .success, "terminal did not exit")
            precondition(exits.count == 1)
            return String(decoding: data, as: UTF8.self).replacingOccurrences(of: "\r", with: "")
        }
    }

    static func main() throws {
        let fm = FileManager.default
        let root = fm.temporaryDirectory.appendingPathComponent("AgentTerm 测试 ' " + UUID().uuidString)
        try fm.createDirectory(at: root, withIntermediateDirectories: false)
        defer { try? fm.removeItem(at: root) }
        setenv("HOME", root.path, 1)
        setenv("ZDOTDIR", root.path, 1)
        setenv("PATH", "/usr/bin:/bin", 1)
        unsetenv("NVM_DIR")
        let versions = root.appendingPathComponent(".nvm/versions/node")
        for v in ["v9.0.0", "v20.1.2"] {
            try fm.createDirectory(at: versions.appendingPathComponent(v + "/bin"), withIntermediateDirectories: true)
        }
        let search = TerminalSession.executablePath(in: ["HOME": root.path, "PATH": ".:relative:/bin:/bin"])
        precondition(search.allSatisfy { $0.hasPrefix("/") } && search.filter { $0 == "/bin" }.count == 1)
        precondition(search.contains(root.path + "/.local/bin") && search.contains("/opt/homebrew/bin"))
        precondition(search.first { $0.contains("/.nvm/") }!.hasSuffix("v20.1.2/bin"))
        print("PASS Finder PATH, safe resolution and numeric nvm versions")

        for (dir, agent) in [(root, "shell;echo invalid"), (root.appendingPathComponent("missing"), "shell")] {
            do {
                let t = try TerminalSession(directory: dir, agent: agent, cols: 80, rows: 24,
                                            onData: { _ in }, onExit: { _ in })
                t.stop()
                preconditionFailure("Invalid request accepted")
            } catch {
                precondition(!error.localizedDescription.isEmpty)
            }
        }
        print("PASS invalid agent and missing working directory rejected")

        let rec = Recorder()
        let shell = try TerminalSession(directory: root, agent: "shell", cols: 80, rows: 24,
                                        onData: rec.receive, onExit: rec.finish)
        shell.resize(cols: 108, rows: 41)
        shell.write(Data("stty size; tty; echo \"$AGENTTERM $TERM\"; printf '%s%s\\n' 中文 终端; test -t 0 && test -t 1 && test -t 2 && test \"$PWD\" = \"$HOME\" && exit 37; exit 5\r".utf8))
        let output = rec.wait()
        precondition(rec.exits == [37], output)
        precondition(output.contains("41 108\n") && output.contains("/dev/tty"), output)
        precondition(output.contains("1 xterm-256color\n") && output.contains("中文终端\n"), output)
        shell.stop()
        shell.write(Data("no-op".utf8))
        print("PASS interactive zsh, real PTY, working directory, resize, Unicode and exit code")

        // Stub scripts isolate CLI routing from installed programs and credentials.
        let bin = root.appendingPathComponent(".local/bin")
        try fm.createDirectory(at: bin, withIntermediateDirectories: true)
        for agent in ["claude", "codex", "gemini"] {
            let url = bin.appendingPathComponent(agent)
            let script = "#!/bin/sh\n[ \"$#\" -eq 0 ] || exit 9\n/bin/stty size\necho STUB-\(agent)\nexit 7\n"
            try script.write(to: url, atomically: true, encoding: .utf8)
            try fm.setAttributes([.posixPermissions: 0o700], ofItemAtPath: url.path)
        }
        // Keep the fake bin first even on a machine with globally installed CLIs.
        setenv("PATH", bin.path + ":/usr/bin:/bin", 1)
        precondition(ProcessInfo.processInfo.environment["PATH"]?.hasPrefix(bin.path) == true)
        for agent in ["claude", "codex", "gemini"] {
            let stub = Recorder()
            let t = try TerminalSession(directory: root, agent: agent, cols: 100, rows: 35,
                                        onData: stub.receive, onExit: stub.finish)
            let output = withExtendedLifetime(t) { stub.wait() }
            precondition(output.contains("STUB-" + agent) && output.contains("35 100"), output)
            precondition(stub.exits == [7], output)
        }
        print("PASS all three CLI routes with isolated stubs, initial size and short-lived children")

        let stress = bin.appendingPathComponent("codex")
        let script = """
        #!/bin/sh
        /bin/stty raw -echo || exit 4
        printf 'READY'
        /bin/sleep 0.1
        exec /usr/bin/head -c 262144
        """
        try script.write(to: stress, atomically: true, encoding: .utf8)
        try fm.setAttributes([.posixPermissions: 0o700], ofItemAtPath: stress.path)
        let streams = [Recorder(), Recorder()]
        let sessions = try streams.map { stream -> (TerminalSession, DispatchSemaphore) in
            let ready = DispatchSemaphore(value: 0)
            let session = try TerminalSession(directory: root, agent: "codex", cols: 120, rows: 45,
                onData: { data in
                    stream.receive(data)
                    if stream.data.count == 5 { ready.signal() }
                }, onExit: stream.finish)
            return (session, ready)
        }
        for (i, item) in sessions.enumerated() {
            precondition(item.1.wait(timeout: .now() + 5) == .success)
            item.0.write(Data(repeating: UInt8(65 + i), count: 262144))
        }
        withExtendedLifetime(sessions) {
            for (i, stream) in streams.enumerated() {
                _ = stream.wait()
                precondition(stream.exits == [0])
                precondition(stream.data == Data("READY".utf8) + Data(repeating: UInt8(65 + i), count: 262144))
            }
        }
        print("PASS two concurrent PTYs, 256 KiB each, partial writes, drain and isolation")

        // Force the stop timeout while a large pending write is blocked in the PTY.
        try "#!/bin/sh\ntrap '' HUP\n/bin/stty raw -echo\nprintf WAIT\nexec /bin/sleep 10\n"
            .write(to: stress, atomically: true, encoding: .utf8)
        try fm.setAttributes([.posixPermissions: 0o700], ofItemAtPath: stress.path)
        let blocked = Recorder()
        let waiting = DispatchSemaphore(value: 0)
        let blockedSession = try TerminalSession(directory: root, agent: "codex", cols: 80, rows: 24,
            onData: { data in
                blocked.receive(data)
                if blocked.data.count == 4 { waiting.signal() }
            }, onExit: blocked.finish)
        precondition(waiting.wait(timeout: .now() + 5) == .success)
        blockedSession.write(Data(repeating: 65, count: 262144))
        blockedSession.stop()
        _ = blocked.wait()
        precondition(blocked.exits == [128 + Int(SIGKILL)])
        print("PASS forced stop for a blocked session ignoring hangup")

        let stopped = Recorder()
        let t = try TerminalSession(directory: root, agent: "shell", cols: 90, rows: 30,
                                    onData: stopped.receive, onExit: stopped.finish)
        t.stop()
        t.stop()
        _ = stopped.wait()
        precondition(stopped.exits.first != -1)
        let released = Recorder()
        var disposable: TerminalSession? = try TerminalSession(directory: root, agent: "shell",
            cols: 90, rows: 30, onData: released.receive, onExit: released.finish)
        disposable?.resize(cols: 0, rows: -1)
        disposable = nil
        _ = released.wait()
        precondition(released.exits.first != -1)
        print("PASS explicit stop, repeated stop and release")
    }
}
