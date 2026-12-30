import Foundation
import CryptoKit

final class Workspace {
    private let root: URL
    private let fm = FileManager.default
    private let limit = 2 * 1024 * 1024
    private let trees: URL
    init(root: URL, worktrees: URL? = nil) {
        self.root = root.standardizedFileURL.resolvingSymlinksInPath()
        self.trees = worktrees ?? FileManager.default.urls(for:.applicationSupportDirectory, in:.userDomainMask)[0].appendingPathComponent("AgentTerm/Worktrees")
    }
    private struct Failure: LocalizedError {
        var errorDescription: String?
        init(_ message: String) { errorDescription = message }
    }
    private func file(_ path: String, gitFile: Bool = false) throws -> URL {
        if path.isEmpty { return root }
        var url = root
        let parts = path.components(separatedBy: "/")
        for (i, segment) in parts.enumerated() {
            guard !["", ".", "..", ".git"].contains(segment.lowercased()), !segment.utf8.contains(0) else { throw Failure("无效的相对路径。") }
            url.appendPathComponent(segment)
            let attrs: [FileAttributeKey:Any]
            do { attrs = try fm.attributesOfItem(atPath: url.path) }
            catch {
                // A tracked file may have disappeared along with its parents.
                // Still validate the remaining components, including "..".
                if gitFile && (error as NSError).code == NSFileReadNoSuchFileError { continue }
                throw error
            }
            guard let kind = attrs[.type] as? FileAttributeType, kind == .typeDirectory || kind == .typeRegular,
                  url.resolvingSymlinksInPath().path.hasPrefix(root.path + "/") else { throw Failure("此路径指向链接或特殊文件，无法打开。") }
            if gitFile && i == parts.count - 1 && kind == .typeDirectory {
                throw Failure("此路径是目录。为避免批量更改，请在终端处理。")
            }
        }
        return url
    }
    private func data(_ url: URL) throws -> Data {
        let attrs = try fm.attributesOfItem(atPath:url.path)
        guard attrs[.type] as? FileAttributeType == .typeRegular else { throw Failure("请选择文本文件。") }
        let handle = try FileHandle(forReadingFrom:url)
        defer { try? handle.close() }
        let bytes = try handle.read(upToCount:limit + 1) ?? Data()
        guard bytes.count <= limit, !bytes.contains(0), String(data:bytes,encoding:.utf8) != nil else { throw Failure("只支持不超过 2 MiB 的 UTF-8 文本。") }
        return bytes
    }

    private func version(_ content: Data) -> String { Data(SHA256.hash(data:content)).base64EncodedString() }

    private func git(_ argv:[String], accepted:Set<Int32> = [0]) throws -> String {
        let proc = Process(), pipe = Pipe()
        proc.executableURL = URL(fileURLWithPath:"/usr/bin/git")
        proc.arguments = ["--literal-pathspecs","--no-pager","-c","color.ui=false","-c","core.quotePath=false"] + argv
        proc.currentDirectoryURL = root
        var env = ProcessInfo.processInfo.environment
        for key in ["GIT_DIR","GIT_WORK_TREE","GIT_INDEX_FILE","GIT_COMMON_DIR","GIT_OBJECT_DIRECTORY","GIT_PREFIX"] { env[key] = nil }
        env["GIT_TERMINAL_PROMPT"] = "0"
        env["GIT_OPTIONAL_LOCKS"] = "0"
        proc.environment = env
        proc.standardOutput = pipe
        proc.standardInput = FileHandle.nullDevice
        let err = Pipe()
        proc.standardError = err
        try proc.run()
        let timeout = DispatchWorkItem { if proc.isRunning { proc.terminate() } }
        DispatchQueue.global().asyncAfter(deadline:.now()+30, execute:timeout)
        defer { timeout.cancel() }
        let group = DispatchGroup()
        let errorBuffer = NSMutableData()
        group.enter()
        DispatchQueue.global().async {
            defer { group.leave() }
            while let chunk = try? err.fileHandleForReading.read(upToCount:16384), !chunk.isEmpty {
                if errorBuffer.length < 8192 { errorBuffer.append(chunk) }
            }
        }
        var bytes = Data()
        while let block = try pipe.fileHandleForReading.read(upToCount:65536), !block.isEmpty {
            if bytes.count <= limit { bytes.append(block) }
        }
        proc.waitUntilExit()
        group.wait()
        guard bytes.count <= limit else { throw Failure("Git 输出超过 2 MiB，请缩小范围。") }
        guard accepted.contains(proc.terminationStatus) else {
            let cause = String(decoding:errorBuffer as Data,as:UTF8.self).trimmingCharacters(in:.whitespacesAndNewlines)
            throw Failure(cause.isEmpty ? "Git 命令未能完成" : cause)
        }
        return String(decoding: bytes,as:UTF8.self)
    }

    // Read the displayed paths, branch, HEAD and staged blob IDs from the same
    // Git invocation. Ignore unstaged edits in the commit confirmation token.
    private func gitStatus(path: String? = nil) throws -> (files: [[String:Any]], branch: String, stagedVersion: String) {
        let raw = try git(["status", "--porcelain=v2", "--branch", "--no-ahead-behind",
                           "-z", "--no-renames", "--untracked-files=all"] + (path.map { ["--", $0] } ?? []))
        var files: [[String:Any]] = [], branch = "HEAD", staged = Data()
        for record in raw.split(separator: "\0") {
            if record.hasPrefix("# ") {
                let prefix = "# branch.head "
                if record.hasPrefix(prefix) {
                    let name = String(record.dropFirst(prefix.count))
                    if name != "(detached)" { branch = name }
                } else if !record.hasPrefix("# branch.oid ") { continue }
                staged.append(contentsOf: record.utf8)
                staged.append(0)
            } else if record.hasPrefix("? ") {
                files.append(["path":String(record.dropFirst(2)), "staged":false, "unstaged":true, "kind":"?"])
            } else {
                // Porcelain v2: ordinary records have eight metadata fields,
                // unmerged records ten. The final path may itself contain spaces.
                let conflict = record.hasPrefix("u ")
                let count = conflict ? 10 : 8
                let fields = record.split(separator:" ", maxSplits:count, omittingEmptySubsequences:false)
                guard (conflict || record.hasPrefix("1 ")), fields.count == count + 1,
                      fields[1].count == 2, let x = fields[1].first, let y = fields[1].last else {
                    throw Failure("无法解析 Git 状态，请在终端核对更改。")
                }
                files.append(["path":String(fields[count]), "staged":x != ".", "unstaged":y != ".", "kind":String(y == "." ? x : y)])
                if x != "." {
                    // mI (index mode), hI (index blob) and path, or the conflict record.
                    let key = conflict ? String(record) : "\(x) \(fields[4]) \(fields[7]) \(fields[8])"
                    staged.append(contentsOf: key.utf8)
                    staged.append(0)
                }
            }
        }
        return (files, branch, version(staged))
    }

    func handle(_ op:String,_ args:[String:Any]) throws -> Any {
        let path = args["path"] as? String ?? ""
        switch op {
        case "list":
            let url = try file(path)
            let names = try fm.contentsOfDirectory(atPath:url.path).sorted()
            return names.filter { ![".git",".DS_Store"].contains($0) }.compactMap { name -> [String:Any]? in
                let rel = path.isEmpty ? name : path+"/"+name
                guard let kind = (try? fm.attributesOfItem(atPath:url.appendingPathComponent(name).path))?[.type] as? FileAttributeType, kind == .typeDirectory || kind == .typeRegular else { return nil }
                return ["path":rel,"name":name,"dir":kind == .typeDirectory]
            }.sorted { ($0["dir"] as? Bool == true) && ($1["dir"] as? Bool == false) }
        case "read":
            let bytes = try data(file(path))
            return ["text":String(decoding:bytes,as:UTF8.self), "version":version(bytes)]
        case "save":
            let url = try file(path)
            guard let text=args["text"] as? String, text.utf8.count <= limit, !text.utf8.contains(0) else { throw Failure("无效或过大的文本。") }
            guard try version(data(url)) == args["version"] as? String else { throw Failure("文件已在外部更改。请先保留你的编辑，再重新读取文件。") }
            let bytes = Data(text.utf8)
            try bytes.write(to:url,options:.atomic)
            return ["version":version(bytes)]
        default: break
        }
        guard try git(["rev-parse","--show-prefix"]) == "\n" else { throw Failure("请打开 Git 仓库根目录。") }
        switch op {
        case "status":
            let status = try gitStatus()
            return ["files":status.files, "branch":status.branch, "stagedVersion":status.stagedVersion] as [String:Any]
        case "diff","stage","unstage":
            guard !path.isEmpty else { throw Failure("请选择文件。") }
            _ = try file(path,gitFile:true)
            if op != "diff" {
                // Even literal pathspecs match descendants if a directory
                // was replaced with a regular file (or vice versa).
                let matches = try gitStatus(path:path).files
                guard !matches.isEmpty, matches.allSatisfy({ $0["path"] as? String == path }) else {
                    throw Failure("该路径已变化或涉及多个文件，请刷新后核对或在终端处理。")
                }
                _ = try git((op == "stage" ? ["add"] : ["reset","-q"]) + ["--",path])
                return true
            }
            let staged=args["staged"] as? Bool == true
            let base = ["diff","--no-color","--no-ext-diff","--no-textconv","--no-renames"]
            if !staged, !(try git(["ls-files","--others","--exclude-standard","--",path])).isEmpty {
                return try git(base+["--no-index","--","/dev/null",path],accepted:[0,1])
            }
            return try git(base + (staged ? ["--cached"]:[]) + ["--",path])
        case "commit":
            guard let message=args["message"] as? String, !message.trimmingCharacters(in:.whitespacesAndNewlines).isEmpty, !message.utf8.contains(0) else { throw Failure("请填写有效提交信息。") }
            guard let expected = args["stagedVersion"] as? String, try gitStatus().stagedVersion == expected else {
                throw Failure("分支、HEAD 或暂存区已变化，请刷新后重新核对提交内容。")
            }
            _ = try git(["commit","-m",message])
            return true
        case "worktree":
            try fm.createDirectory(at:trees,withIntermediateDirectories:true)
            let dest = trees.appendingPathComponent(UUID().uuidString)
            _ = try git(["worktree","add","--detach",dest.path,"HEAD"])
            return dest.path
        default: throw Failure("未支持的工作区操作")
        }
    }
}
