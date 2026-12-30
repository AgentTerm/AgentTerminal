import Foundation
import Darwin

private func require(_ condition: Bool, _ explain: String) throws {
    if !condition { throw AppError(explain) }
}
final class Probe {
    let ready = DispatchSemaphore(value: 0)
    let exited = DispatchSemaphore(value: 0)
    private let lock = NSLock()
    private var bytes = Data()
    var code = -99
    func receive(_ packet: Payload) {
        lock.lock()
        defer { lock.unlock() }
        for key in ["replay", "data"] {
            if let str = packet[key] as? String, let data = Data(base64Encoded: str) { bytes.append(data) }
        }
        if packet["ready"] != nil { ready.signal() }
        if let num = packet["exit"] as? Int { code = num; exited.signal() }
        if let text = packet["error"] as? String { print(text) }
    }
    func waitFor(_ text: String) throws {
        for _ in 0..<250 {
            lock.lock()
            let match = String(decoding: bytes, as: UTF8.self).contains(text)
            lock.unlock()
            if match { return }
            usleep(20000)
        }
        throw AppError("Missing output " + text)
    }
}

@main struct BrokerTests {
    static func main() throws {
        signal(SIGPIPE, SIG_IGN)
        let args = CommandLine.arguments
        if args.count == 4 && args[1] == "--pty-helper" {
            alarm(20)
            try Broker.serve(home: URL(fileURLWithPath: args[2]), id: args[3]); return
        }
        let root = FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString)
        defer { try? FileManager.default.removeItem(at: root) }
        let db = try LocalState(root)
        let path = try db.authorize(root)
        try db.store(["test": 42])
        let next = try LocalState(root)
        try require(next.load()["test"] as? Int == 42, "layout lost")
        _ = try next.directory(path)
        var refused = false
        do { _ = try next.directory("/tmp") } catch { refused = true }
        try require(refused, "unknown path accepted")
        print("PASS local authorization & persistence")
        setenv("ZDOTDIR", path, 1)
        setenv("HISTFILE", "/dev/null", 1)
        let id = UUID().uuidString
        func launch(_ probe: Probe) throws -> SessionLink {
            let link = try SessionLink(home: root, executable: URL(fileURLWithPath: ProcessInfo.processInfo.environment["AT_TEST_BINARY"] ?? args[0]), id: id, project: path,
                                       agent: "shell", cols: 105, rows: 29, receive: probe.receive)
            try require(probe.ready.wait(timeout: .now()+5) == .success, "no attach handshake")
            return link
        }
        let first = Probe(), a = try launch(first)
        defer { a.post(["op":"stop"]) }
        func input(_ link: SessionLink, _ text: String) {
            link.post(["op":"input", "data":Data(text.utf8).base64EncodedString()])
        }
        input(a, "export AGENTTERM_DEMO=持久; echo START-$AGENTTERM_DEMO; stty size\n")
        try first.waitFor("START-持久")
        try first.waitFor("29 105")
        a.post(["op":"detach"])
        try require(first.exited.wait(timeout: .now()+4) == .success, "did not detach")
        let second = Probe(), b = try launch(second)
        defer { b.post(["op":"stop"]) }
        try second.waitFor("START-持久")
        input(b, "echo RETURN-$AGENTTERM_DEMO; exit 23\n")
        try second.waitFor("RETURN-持久")
        try require(second.exited.wait(timeout: .now()+4) == .success && second.code == 23, "wrong exit code")
        print("PASS broker: real shell, resize, detach, replay, reconnect, process state, exit 23")

        let probe = Probe(), attached = try launch(probe)
        defer { try? Broker.stop(home: root, id: id) }
        // The shell exits on HUP before this foreground job does. A detached
        // broker must still force-stop it before reporting the session gone.
        input(attached, "/bin/sh -c 'trap \"\" HUP; echo $$ > job.pid; echo JOB-$$; exec /bin/sleep 12'\n")
        let jobFile = root.appendingPathComponent("job.pid")
        var job: pid_t?
        for _ in 0..<200 {
            if let value = try? String(contentsOf: jobFile, encoding: .utf8),
               let pid = pid_t(value.trimmingCharacters(in: .whitespacesAndNewlines)), pid > 1 {
                job = pid
                break
            }
            usleep(10000)
        }
        guard let job else { throw AppError("foreground job did not start") }
        try probe.waitFor("JOB-\(job)")
        try require(getpgid(job) == job, "expected a separate foreground group")
        attached.post(["op": "detach"])
        try require(probe.exited.wait(timeout:.now()+4) == .success, "detach acknowledgement missing")
        try Broker.stop(home: root, id: id)
        let control = root.appendingPathComponent(id).appendingPathComponent("control").path
        for _ in 0..<100 where FileManager.default.fileExists(atPath: control) { usleep(20000) }
        try require(!FileManager.default.fileExists(atPath: control), "detached shell left alive")
        for _ in 0..<100 where kill(job, 0) == 0 { usleep(10000) }
        try require(kill(job, 0) == -1 && errno == ESRCH, "foreground job survived shell exit")
        try Broker.stop(home: root, id: id)
        print("PASS stop detached session, foreground job ignoring HUP, and repeat stop")
    }
}
