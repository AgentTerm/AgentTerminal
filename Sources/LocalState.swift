import Foundation

struct AppError: LocalizedError {
    let message: String
    init(_ message: String) { self.message = message }
    var errorDescription: String? { message }
}

typealias Payload = [String: Any]

extension Dictionary where Key == String, Value == Any {
    func string(_ key: String) throws -> String {
        guard let value = self[key] as? String, !value.utf8.contains(0), !value.isEmpty else {
            throw AppError("缺少有效参数 " + key)
        }
        return value
    }
}

final class LocalState {
    let home: URL
    private let file: URL
    private var trusted: [String: String] = [:]
    private var layout: Payload = [:]

    init(_ root: URL) throws {
        home = root
        file = root.appendingPathComponent("state.json")
        try FileManager.default.createDirectory(at: root, withIntermediateDirectories: true, attributes: [.posixPermissions: 0o700])
        if FileManager.default.fileExists(atPath: file.path) {
            guard let obj = try JSONSerialization.jsonObject(with: Data(contentsOf: file)) as? Payload,
                  let paths = obj["trusted"] as? [String: String], let view = obj["layout"] as? Payload else {
                throw AppError("本地会话文件格式有误，已保留原文件。")
            }
            trusted = paths
            layout = view
        }
    }

    private func identity(_ url: URL) throws -> String {
        let info = try FileManager.default.attributesOfItem(atPath: url.path)
        guard info[.type] as? FileAttributeType == .typeDirectory,
              let vol = info[.systemNumber] as? NSNumber, let ino = info[.systemFileNumber] as? NSNumber else {
            throw AppError("项目目录已失效，请重新选择。")
        }
        return vol.stringValue + "/" + ino.stringValue
    }

    @discardableResult func authorize(_ url: URL) throws -> String {
        let path = url.standardizedFileURL.resolvingSymlinksInPath()
        guard path.path != "/" else { throw AppError("请选择具体项目，不能使用文件系统根目录。") }
        let id = try identity(path)
        var next = trusted
        next[path.path] = id
        try save(next, layout)
        return path.path
    }

    func directory(_ path: String) throws -> URL {
        guard let expected = trusted[path] else { throw AppError("请先在“打开项目”中选择并信任此目录。") }
        let url = URL(fileURLWithPath: path, isDirectory: true).resolvingSymlinksInPath()
        guard url.path == path, try identity(url) == expected else { throw AppError("项目路径已变更，请重新打开项目。") }
        return url
    }

    func load() -> Payload { layout }
    func store(_ view: Payload) throws { try save(trusted, view) }
    private func save(_ paths: [String: String], _ view: Payload) throws {
        let data = try JSONSerialization.data(withJSONObject: ["trusted": paths, "layout": view], options: [.sortedKeys])
        guard data.count < 4_194_304 else { throw AppError("布局数据超过 4 MiB，未保存。") }
        try data.write(to: file, options: .atomic)
        trusted = paths
        layout = view
    }
}
