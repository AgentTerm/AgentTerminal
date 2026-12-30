import AppKit
import WebKit

@main
struct AgentTerm {
    static func main() throws {
        signal(SIGPIPE, SIG_IGN)
        let args = CommandLine.arguments
        if args.count == 4 && args[1] == "--pty-helper" {
            try Broker.serve(home: URL(fileURLWithPath: args[2]), id: args[3])
            return
        }
        let app = NSApplication.shared
        let directory = FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask)[0]
            .appendingPathComponent("AgentTerm")
        do {
            let delegate = try AppDelegate(home: directory)
            app.setActivationPolicy(.regular)
            app.delegate = delegate
            withExtendedLifetime(delegate) { app.run() }
        } catch {
            NSAlert(error: error).runModal()
        }
    }
}

private final class Service {
    let state: LocalState
    let runtime: URL
    private var links: [String: SessionLink] = [:]
    private var generations: [String:String] = [:]
    private let sessions = DispatchQueue(label: "AgentTerm.sessions", qos: .userInitiated)
    private let disk = DispatchQueue(label: "AgentTerm.files", qos: .userInitiated)
    private let metadata = DispatchQueue(label: "AgentTerm.layout", qos: .userInitiated)
    private let executable = Bundle.main.executableURL!

    init(home: URL) throws {
        state = try LocalState(home)
        runtime = home.appendingPathComponent("Runtime")
    }

    func call(_ op: String, _ args: Payload, emit: @escaping (String, Payload) -> Void,
              reply: @escaping (Any?, String?) -> Void) {
        let queue: DispatchQueue
        switch op {
        case "input", "resize", "start", "terminate": queue = sessions
        case "load", "store", "authorize": queue = metadata
        default: queue = disk
        }
        queue.async { [self] in
            do {
                let value: Any
                switch op {
                case "load": value = state.load()
                case "store":
                    guard let view = args["state"] as? Payload else { throw AppError("无效布局") }
                    try state.store(view)
                    value = true
                case "authorize": value = try state.authorize(URL(fileURLWithPath: args.string("project")))
                case "start":
                    let id = try args.string("id"), token = try args.string("token")
                    let path = try metadata.sync { try state.directory(args.string("project")) }
                    let agent = try args.string("agent")
                    if let old = links.removeValue(forKey: id) { old.post(["op":"detach"]) }
                    generations[id] = token
                    links[id] = try SessionLink(home: runtime, executable: executable, id: id, project: path.path,
                        agent: agent, cols: args["cols"] as? Int ?? 90, rows: args["rows"] as? Int ?? 28) { [weak self] packet in
                        emit(token, packet)
                        if packet["exit"] != nil {
                            self?.ended(id, token)
                        }
                    }
                    value = true
                case "terminate":
                    let id = try args.string("id")
                    if let requested = args["token"] as? String, generations[id] != requested {
                        value = false
                    } else {
                        if links.removeValue(forKey: id)?.post(["op":"stop"]) != true {
                            try Broker.stop(home: runtime, id: id)
                        }
                        generations[id] = nil
                        value = true
                    }
                case "input", "resize":
                    let id = try args.string("id")
                    guard let link = links[id], let token = args["token"] as? String, generations[id] == token else {
                        throw AppError("会话已结束。")
                    }
                    if op == "input" {
                        let data = try args.string("data")
                        guard data.utf8.count <= 131072 else { throw AppError("请分段粘贴。") }
                        guard link.post(["op":op,"data":data]) else { throw AppError("终端写入失败，请重新连接。") }
                    } else {
                        guard link.post(["op":op,"cols":args["cols"] as? Int ?? 90, "rows":args["rows"] as? Int ?? 28]) else { throw AppError("终端尺寸同步失败，请重新连接。") }
                    }
                    value = true
                case "list","read","save","status","diff","stage","unstage","commit","worktree":
                    let root = try metadata.sync { try state.directory(args.string("project")) }
                    let result = try Workspace(root: root).handle(op, args)
                    if op == "worktree", let path = result as? String {
                        value = try metadata.sync { try state.authorize(URL(fileURLWithPath: path)) }
                    } else { value = result }
                default: throw AppError("不支持的操作")
                }
                DispatchQueue.main.async { reply(value, nil) }
            } catch {
                DispatchQueue.main.async { reply(nil, error.localizedDescription) }
            }
        }
    }

    private func ended(_ id: String, _ token: String) {
        sessions.async { [self] in
            if generations[id] == token { links[id] = nil; generations[id] = nil }
        }
    }

    func drain() {
        metadata.sync {}
        sessions.sync { for link in links.values { link.post(["op":"detach"]) } }
    }
}

@MainActor
private final class AppDelegate: NSObject, NSApplicationDelegate, WKScriptMessageHandlerWithReply, WKNavigationDelegate, WKUIDelegate {
    private var window: NSWindow!
    private var browser: WKWebView!
    private let service: Service
    private let index = Bundle.main.resourceURL!.appendingPathComponent("Web/index.html")
    init(home: URL) throws { service = try Service(home: home) }

    func applicationDidFinishLaunching(_ note: Notification) {
        installMenu()
        let config = WKWebViewConfiguration()
        config.websiteDataStore = .nonPersistent()
        config.userContentController.addScriptMessageHandler(self, contentWorld: .page, name: "agentterm")
        browser = WKWebView(frame: .zero, configuration: config)
        browser.underPageBackgroundColor = NSColor(white: 0.07, alpha: 1)
        browser.navigationDelegate = self
        browser.uiDelegate = self
        window = NSWindow(contentRect: NSRect(x: 0, y: 0, width: 1350, height: 840),
                          styleMask: [.titled,.closable,.miniaturizable,.resizable], backing: .buffered, defer: false)
        window.title = "AgentTerm"
        window.appearance = NSAppearance(named: .darkAqua)
        window.minSize = NSSize(width: 890, height: 540)
        window.contentView = browser
        window.isReleasedWhenClosed = false
        window.center()
        window.setFrameAutosaveName("AgentTerm.workspace")
        window.makeKeyAndOrderFront(nil)
        NSApp.activate(ignoringOtherApps: true)
        browser.loadFileURL(index, allowingReadAccessTo: index.deletingLastPathComponent())
    }

    func applicationShouldHandleReopen(_ sender: NSApplication, hasVisibleWindows flag: Bool) -> Bool {
        if !flag { window.makeKeyAndOrderFront(nil) }
        return true
    }

    func applicationShouldTerminate(_ sender: NSApplication) -> NSApplication.TerminateReply {
        guard let browser else { return .terminateNow }
        browser.evaluateJavaScript("window.agentTermHasDrafts?.() || false") { [weak self] result, _ in
            if result as? Bool == true && self?.confirm("放弃未保存的编辑并退出？", "已运行的终端仍会在后台保留。", "放弃编辑并退出") != true {
                sender.reply(toApplicationShouldTerminate: false); return
            }
            self?.service.drain()
            sender.reply(toApplicationShouldTerminate: true)
        }
        return .terminateLater
    }

    private func confirm(_ title: String, _ detail: String, _ button: String) -> Bool {
        let alert = NSAlert()
        alert.messageText = title
        alert.informativeText = detail
        alert.addButton(withTitle: button)
        alert.addButton(withTitle: "取消")
        return alert.runModal() == .alertFirstButtonReturn
    }

    func userContentController(_ controller: WKUserContentController, didReceive message: WKScriptMessage,
                               replyHandler: @escaping @MainActor (Any?, String?) -> Void) {
        guard message.frameInfo.isMainFrame, message.frameInfo.request.url?.standardizedFileURL.path == index.standardizedFileURL.path, message.frameInfo.request.url?.isFileURL == true,
              let obj = message.body as? Payload, let operation = obj["op"] as? String,
              let params = obj["args"] as? Payload, operation != "authorize" else {
            replyHandler(nil, "来源或参数错误"); return
        }
        var op = operation, args = params
        if op == "openProject" {
            let picker = NSOpenPanel()
            picker.title = "打开本地项目"
            picker.prompt = "选择项目"
            picker.canChooseFiles = false
            picker.canChooseDirectories = true
            picker.allowsMultipleSelection = false
            guard picker.runModal() == .OK, let url = picker.url,
                  confirm("信任并打开此项目？", url.path + "\n\n此目录中的终端、Git 操作及其钩子可能执行本地代码。仅打开你信任的项目。", "信任并打开") else {
                replyHandler("", nil); return
            }
            op = "authorize"
            args = ["project":url.path]
        }
        // Bound the number of in-flight writes per session. Only the FIFO
        // reader waits here, never the main thread or the input queue.
        let capacity = DispatchSemaphore(value: 12)
        service.call(op, args, emit: { [weak self] token, event in
            capacity.wait()
            DispatchQueue.main.async {
                guard let browser = self?.browser else { capacity.signal(); return }
                browser.callAsyncJavaScript("return await window.agentTermReceive(token, event)",
                    arguments: ["token":token, "event":event], in: nil, in: .page) { _ in capacity.signal() }
            }
        }, reply: replyHandler)
    }

    func webView(_ webView: WKWebView, decidePolicyFor action: WKNavigationAction,
                 decisionHandler: @escaping (WKNavigationActionPolicy) -> Void) {
        decisionHandler(action.request.url?.standardizedFileURL.path == index.standardizedFileURL.path && action.request.url?.isFileURL == true && action.targetFrame?.isMainFrame == true ? .allow : .cancel)
    }

    func webViewWebContentProcessDidTerminate(_ webView: WKWebView) {
        webView.loadFileURL(index, allowingReadAccessTo: index.deletingLastPathComponent())
    }

    func webView(_ webView: WKWebView, runJavaScriptAlertPanelWithMessage text: String, initiatedByFrame frame: WKFrameInfo, completionHandler: @escaping () -> Void) {
        let alert = NSAlert()
        alert.messageText = text
        alert.runModal()
        completionHandler()
    }

    func webView(_ webView: WKWebView, runJavaScriptConfirmPanelWithMessage text: String, initiatedByFrame frame: WKFrameInfo, completionHandler: @escaping (Bool) -> Void) {
        completionHandler(confirm(text, "", "确定"))
    }

    func webView(_ webView: WKWebView, runJavaScriptTextInputPanelWithPrompt text: String, defaultText: String?,
                 initiatedByFrame frame: WKFrameInfo, completionHandler: @escaping (String?) -> Void) {
        let alert = NSAlert()
        alert.messageText = text
        let input = NSTextField(string: defaultText ?? "")
        input.frame = NSRect(x: 0, y: 0, width: 340, height: 24)
        alert.accessoryView = input
        alert.window.initialFirstResponder = input
        alert.addButton(withTitle:"确定")
        alert.addButton(withTitle:"取消")
        completionHandler(alert.runModal() == .alertFirstButtonReturn ? input.stringValue : nil)
    }

    @objc private func command(_ item: NSMenuItem) {
        guard let action = item.representedObject as? String else { return }
        window.makeKeyAndOrderFront(nil)
        browser.callAsyncJavaScript("window.dispatchEvent(new CustomEvent('menu',{detail:action}))",
                                    arguments: ["action":action], in: nil, in: .page, completionHandler: nil)
    }

    @objc private func showAbout() {
        let credits = NSMutableAttributedString()
        let paragraph = NSMutableParagraphStyle()
        paragraph.alignment = .center
        paragraph.paragraphSpacing = 7
        for message in [
            "Run coding agents side by side, reconnect to live shells, and review Git changes on macOS.",
            "在 macOS 上并排运行编程助手、重连仍在运行的终端，并审阅 Git 更改。",
            "Apache License 2.0  ·  xterm.js (MIT)"
        ] {
            credits.append(NSAttributedString(string: message + "\n", attributes: [
                .paragraphStyle: paragraph, .font: NSFont.systemFont(ofSize: 12),
                .foregroundColor: NSColor.labelColor
            ]))
        }
        NSApp.orderFrontStandardAboutPanel(options: [.credits: credits])
    }

    private func installMenu() {
        let bar = NSMenu()
        NSApp.mainMenu = bar
        func menu(_ title: String) -> NSMenu {
            let m = NSMenu(title: title)
            let parent = NSMenuItem(title: title, action:nil, keyEquivalent:"")
            bar.addItem(parent)
            parent.submenu = m
            return m
        }
        func add(_ m: NSMenu, _ title: String, _ key: String, _ id: String, shift: Bool = false) {
            let item = m.addItem(withTitle: title, action: #selector(command(_:)), keyEquivalent: key)
            item.representedObject = id
            item.target = self
            if shift { item.keyEquivalentModifierMask = [.command,.shift] }
        }
        let appMenu = menu("AgentTerm")
        appMenu.addItem(withTitle: "About AgentTerm", action: #selector(showAbout), keyEquivalent: "").target = self
        appMenu.addItem(.separator())
        appMenu.addItem(withTitle: "隐藏 AgentTerm", action: #selector(NSApplication.hide(_:)), keyEquivalent: "h")
        appMenu.addItem(withTitle: "退出并保留后台会话", action: #selector(NSApplication.terminate(_:)), keyEquivalent: "q")
        let file = menu("会话")
        add(file,"打开项目…","o","open")
        add(file,"新建会话…","n","new")
        add(file,"重命名…","r","rename",shift:true)
        add(file,"移除会话…","w","close",shift:true)
        file.addItem(withTitle:"关闭窗口", action:#selector(NSWindow.performClose(_:)), keyEquivalent:"w")
        let edit = menu("编辑")
        for (title,action,key) in [("撤销","undo:","z"),("剪切","cut:","x"),("复制","copy:","c"),("粘贴","paste:","v"),("全选","selectAll:","a")] {
            edit.addItem(withTitle:title, action:NSSelectorFromString(action), keyEquivalent:key)
        }
        add(edit,"保存文件","s","save")
        add(edit,"终端内查找","f","find")
        let view = menu("显示")
        add(view,"搜索会话","k","search")
        add(view,"切换项目栏","b","left")
        add(view,"切换工具栏","j","right")
        add(view,"并排显示","d","split")
        add(view,"项目文件","e","file",shift:true)
        add(view,"审阅更改","g","review",shift:true)
    }
}
