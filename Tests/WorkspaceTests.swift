import Foundation
@main struct WorkspaceTests {
  static func main() throws {
    let fm = FileManager.default
    let base = fm.temporaryDirectory.appendingPathComponent(UUID().uuidString)
    let root = base.appendingPathComponent("project")
    try fm.createDirectory(at: root, withIntermediateDirectories:true)
    defer { try? fm.removeItem(at:base) }
    setenv("GIT_CONFIG_GLOBAL","/dev/null",1)
    setenv("GIT_CONFIG_NOSYSTEM","1",1)
    let workspace = Workspace(root:root,worktrees:base.appendingPathComponent("worktrees"))
    @discardableResult func call(_ op:String,_ args:[String:Any] = [:]) throws -> Any {
        try workspace.handle(op,args)
    }
    func rejected(_ op:String,_ args:[String:Any]) {
        do { try call(op,args); preconditionFailure("expected rejection: " + op) } catch {}
    }
    rejected("status",[:])
    func git(_ arguments:String...) throws {
        let proc = Process()
        proc.executableURL = URL(fileURLWithPath:"/usr/bin/git")
        proc.currentDirectoryURL = root
        proc.arguments = arguments
        try proc.run()
        proc.waitUntilExit()
        precondition(proc.terminationStatus == 0)
    }
    try git("init","-q")
    try git("config","user.name","Test")
    try git("config","user.email","agentterm@example.invalid")
    let first = ["path":"-literal[1].swift"], second = ["path":"other.txt"]
    let a = root.appendingPathComponent(first["path"]!), b = root.appendingPathComponent(second["path"]!)
    try "let value = 1\n".write(to:a,atomically:true,encoding:.utf8)
    try "other".write(to:b,atomically:true,encoding:.utf8)
    let diff = try call("diff",first) as! String
    precondition(diff.contains("+let value = 1"))
    try call("stage",first)
    try call("unstage",first)
    try call("stage",first)
    let staged = try call("diff",["path":first["path"]!,"staged":true]) as! String
    precondition(staged.contains("+let value = 1"))
    let revision = (try call("status") as! [String:Any])["stagedVersion"] as! String
    try call("stage",second)
    rejected("commit",["message":"unexpected files","stagedVersion":revision])
    try call("unstage",second)
    try call("commit",["message":"initial","stagedVersion":revision])
    print("PASS reject changed staging area during review")
    let status = try call("status") as! [String:Any]
    let files = status["files"] as! [[String:Any]]
    precondition(files.count==1 && files[0]["path"] as? String=="other.txt")
    print("PASS new file diff, literal path, unborn branch, staged-only commit")
    let wt = try call("worktree",["name":UUID().uuidString]) as! String
    let checkout = URL(fileURLWithPath:wt)
    let sibling = checkout.appendingPathComponent(first["path"]!)
    precondition(fm.fileExists(atPath:sibling.path))
    precondition(!fm.fileExists(atPath:checkout.appendingPathComponent("other.txt").path))
    try "separate".write(to:sibling,atomically:true,encoding:.utf8)
    let original = try String(contentsOf:a,encoding:.utf8)
    precondition(original=="let value = 1\n")
    try fm.removeItem(at:a)
    let deleted = try call("diff",first) as! String
    precondition(deleted.contains("-let value = 1"))
    try call("stage",first)
    print("PASS detached worktree isolation, deleted-file diff and staging")
    let deletion = (try call("status") as! [String:Any])["stagedVersion"] as! String
    try git("switch","-q","-c","another")
    rejected("commit",["message":"wrong branch","stagedVersion":deletion])
    try call("unstage",first)
    try git("restore","--",first["path"]!)
    let folder = root.appendingPathComponent("nested")
    let nested = ["path":"nested/  file name.txt"]
    try fm.createDirectory(at:folder,withIntermediateDirectories:true)
    try "nested\n".write(to:root.appendingPathComponent(nested["path"]!),atomically:true,encoding:.utf8)
    try call("stage",nested)
    let snapshot = (try call("status") as! [String:Any])["stagedVersion"] as! String
    try "staged again\n".write(to:root.appendingPathComponent(nested["path"]!),atomically:true,encoding:.utf8)
    try call("stage",nested)
    rejected("commit",["message":"stale blob","stagedVersion":snapshot])
    let latest = (try call("status") as! [String:Any])["stagedVersion"] as! String
    try fm.removeItem(at:folder)
    try call("commit",["message":"nested","stagedVersion":latest])
    print("PASS reject stale branch and blob, allow unstaged edits during review")
    let removed = try call("diff",nested) as! String
    precondition(removed.contains("-staged again"))
    try call("stage",nested)
    let removedStaged = try call("diff",["path":nested["path"]!,"staged":true]) as! String
    precondition(removedStaged.contains("-staged again"))
    try call("unstage",nested)
    rejected("stage",["path":"nested/../other.txt"])
    rejected("stage",["path":"nested"])
    try "replacement".write(to:folder,atomically:true,encoding:.utf8)
    rejected("stage",["path":"nested"])
    try fm.removeItem(at:a)
    try fm.createDirectory(at:a,withIntermediateDirectories:true)
    try "private".write(to:a.appendingPathComponent("private.txt"),atomically:true,encoding:.utf8)
    rejected("stage",first)
    let after = (try call("status") as! [String:Any])["files"] as! [[String:Any]]
    precondition(!after.contains { $0["staged"] as? Bool == true })
    print("PASS missing parent diff/stage/unstage, reject recursive directory changes")
    try Data([0,0,2]).write(to:b)
    rejected("read",second)
    try Data(repeating:65,count:2097153).write(to:b)
    rejected("read",second)
    rejected("commit",["message":"   "])
    rejected("read",["path":".git/config"])
    try fm.createSymbolicLink(at:root.appendingPathComponent("escape"),withDestinationURL:base)
    rejected("read",["path":"escape/project/other.txt"])
    rejected("stage",["path":"escape/project/other.txt"])
    print("PASS binary, large, symlink, .git and empty commit message rejection")
  }
}
