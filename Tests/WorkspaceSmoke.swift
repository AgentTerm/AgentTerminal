import Foundation

@main struct WorkspaceSmoke {
    static func main() throws {
        let fm = FileManager.default
        let root = fm.temporaryDirectory.appendingPathComponent("AgentTerm-Smoke-" + UUID().uuidString)
        try fm.createDirectory(at: root, withIntermediateDirectories: true)
        defer { try? fm.removeItem(at: root) }
        setenv("GIT_CONFIG_GLOBAL","/dev/null",1)
        setenv("GIT_CONFIG_NOSYSTEM","1",1)
        func git(_ args: String...) throws {
            let p = Process()
            p.executableURL = URL(fileURLWithPath:"/usr/bin/git")
            p.arguments = args
            p.currentDirectoryURL = root
            try p.run()
            p.waitUntilExit()
            precondition(p.terminationStatus == 0)
        }
        try git("init","-q")
        try git("config","user.name","AgentTerm Tests")
        try git("config","user.email","test@example.invalid")
        let module = Workspace(root:root)
        let name = "带 空格.txt"
        let filename = root.appendingPathComponent(name)
        try "首次内容\n".write(to:filename,atomically:true,encoding:.utf8)
        let file = ["path":name]
        let obj = try module.handle("read",file) as! [String:Any]
        var save = file
        save["text"]="新的内容\n"
        save["version"]=obj["version"] as? String
        _ = try module.handle("save",save)
        do { _ = try module.handle("save",save); preconditionFailure("accepted stale contents") } catch {}
        _ = try module.handle("stage",file)
        let revision = (try module.handle("status",[:]) as! [String:Any])["stagedVersion"] as! String
        _ = try module.handle("commit",["message":"Test commit","stagedVersion":revision])
        try "第三次\n".write(to:filename,atomically:true,encoding:.utf8)
        let delta = try module.handle("diff",["path":name,"staged":false]) as! String
        precondition(delta.contains("+第三次"))
        _ = try module.handle("stage",file)
        _ = try module.handle("unstage",file)
        let status = try module.handle("status",[:]) as! [String:Any]
        let files = status["files"] as! [[String:Any]]
        precondition(files.first?["unstaged"] as? Bool == true)
        let outside = root.deletingLastPathComponent()
        try fm.createSymbolicLink(at:root.appendingPathComponent("outside"),withDestinationURL:outside)
        for path in ["../",".git/","outside","/"] {
            do { _ = try module.handle("list",["path":path]); preconditionFailure("invalid path accepted") } catch {}
        }
        print("PASS project bridge contract: Unicode, stale save, Git stage/commit/diff/unstage, rejected path escape")
    }
}
