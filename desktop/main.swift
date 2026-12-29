import Cocoa
import WebKit

let title = "Multi-language Playground"
let app = NSApplication.shared

final class Playground: NSObject, NSApplicationDelegate, WKNavigationDelegate {
    let host = Process()
    let input = Pipe()
    let web = WKWebView()
    let window = NSWindow(contentRect: NSRect(x: 0, y: 0, width: 1180, height: 780),
                          styleMask: [.titled, .closable, .miniaturizable, .resizable],
                          backing: .buffered, defer: false)
    var address: URL?
    var workspace = Workspace()
    var exampleText: String?
    var pendingSave: Timer?
    let examples = CommandLine.arguments.contains("--examples")
    let testFolder = ProcessInfo.processInfo.environment["PLAYGROUND_TEST_ID"].flatMap(UUID.init(uuidString:)).map {
        FileManager.default.temporaryDirectory.appendingPathComponent($0.uuidString)
    }

    @objc func zoom(_ item: NSMenuItem) { adjustZoom(item.tag) }

    func adjustZoom(_ step: Int) {
        web.pageZoom = step == 0 ? 1 : min(3, max(0.5, web.pageZoom + Double(step) / 10))
    }

    @objc func cycleTab(_ item: NSMenuItem) { switchTab(item.tag) }

    func switchTab(_ step: Int) {
        let count = workspace.tabs.count
        guard count > 1 else { return }
        workspace.active = (workspace.active + step + count) % count
        showTabs()
    }

    func applicationDidFinishLaunching(_ notification: Notification) {
        let menu = NSMenu()
        let main = NSMenu()
        menu.addItem(withTitle: "", action: nil, keyEquivalent: "").submenu = main
        main.addItem(withTitle: "Quit " + title, action: #selector(NSApplication.terminate(_:)), keyEquivalent: "q")
        menu.addItem(withTitle: "", action: nil, keyEquivalent: "").submenu = fileMenu()
        let edit = NSMenu(title: "Edit")
        menu.addItem(withTitle: "", action: nil, keyEquivalent: "").submenu = edit
        for (name, action, key) in [("Undo","undo:","z"), ("Redo","redo:","Z"), ("Cut","cut:","x"),
                                    ("Copy","copy:","c"), ("Paste","paste:","v"), ("Select All","selectAll:","a")] {
            edit.addItem(withTitle: name, action: Selector(action), keyEquivalent: key)
        }
        let view = NSMenu(title: "View")
        menu.addItem(withTitle: "", action: nil, keyEquivalent: "").submenu = view
        for (name, key, step) in [("Zoom In", "+", 1), ("Zoom Out", "-", -1), ("Actual Size", "0", 0)] {
            let item = view.addItem(withTitle: name, action: #selector(zoom(_:)), keyEquivalent: key)
            item.target = self
            item.tag = step
        }
        let windows = NSMenu(title: "Window")
        menu.addItem(withTitle: "", action: nil, keyEquivalent: "").submenu = windows
        windows.addItem(withTitle: "Minimize", action: #selector(NSWindow.performMiniaturize(_:)), keyEquivalent: "m")
        windows.addItem(withTitle: "Close", action: #selector(NSWindow.performClose(_:)), keyEquivalent: "W")
        for step in [-1, 1] {
            let name = step == 1 ? "Next Tab" : "Previous Tab"
            let item = windows.addItem(withTitle: name, action: #selector(cycleTab(_:)), keyEquivalent: step == 1 ? "\t" : "\u{19}")
            item.keyEquivalentModifierMask = step == 1 ? [.control] : [.control, .shift]
            item.target = self
            item.tag = step
        }
        app.mainMenu = menu
        NSEvent.addLocalMonitorForEvents(matching: .keyDown) { [weak self] event in
            guard let self, event.window === self.window, self.window.attachedSheet == nil else { return event }
            let mods = event.modifierFlags.intersection([.command, .control, .shift, .option])
            let key = event.charactersIgnoringModifiers
            if (mods == .command || mods == [.command, .shift]) && (key == "=" || key == "+") {
                self.adjustZoom(1)
            } else if mods == [.command, .shift] && (event.specialKey == .leftArrow || event.specialKey == .rightArrow) {
                self.switchTab(event.specialKey == .leftArrow ? -1 : 1)
            } else if (mods == .control || mods == [.control, .shift]) && (key == "-" || key == "_") {
                self.switchTab(mods.contains(.shift) ? 1 : -1)
            } else { return event }
            return nil
        }
        window.title = title
        window.contentView = web
        window.center()
        window.setFrameAutosaveName("Playground")
        if testFolder == nil {
            window.makeKeyAndOrderFront(nil)
            app.activate(ignoringOtherApps: true)
        }
        web.navigationDelegate = self
        web.configuration.userContentController.add(self, name: "workspace")

        let root = Bundle.main.resourceURL!
        host.executableURL = root.appendingPathComponent("node")
        host.arguments = [root.appendingPathComponent("server.js").path, "--desktop"]
        host.currentDirectoryURL = FileManager.default.homeDirectoryForCurrentUser
        var environment = ProcessInfo.processInfo.environment
        environment["PATH"] = root.path + "/.venv/bin:/usr/bin:/bin"
        environment["PYTHONDONTWRITEBYTECODE"] = "1"
        environment["PYTHONNOUSERSITE"] = "1"
        host.environment = environment
        let output = Pipe()
        host.standardOutput = output
        host.standardInput = input
        do {
            try host.run()
            let line = String(decoding: output.fileHandleForReading.availableData, as: UTF8.self)
            guard let url = URL(string: line.trimmingCharacters(in: .whitespacesAndNewlines)),
                  url.host == "127.0.0.1" else { throw CocoaError(.executableLoad) }
            address = url
            web.load(URLRequest(url: url))
        } catch {
            NSAlert(error: error).runModal()
            app.terminate(nil)
        }
    }

    func webView(_ webView: WKWebView, decidePolicyFor action: WKNavigationAction,
                 decisionHandler: @escaping (WKNavigationActionPolicy) -> Void) {
        decisionHandler(action.request.url == address ? .allow : .cancel)
    }

    func applicationShouldTerminate(_ sender: NSApplication) -> NSApplication.TerminateReply {
        pendingSave?.invalidate()
        do { try persist(); return .terminateNow }
        catch { NSAlert(error: error).runModal(); return .terminateCancel }
    }

    func applicationShouldTerminateAfterLastWindowClosed(_ sender: NSApplication) -> Bool { true }

    func applicationWillTerminate(_ notification: Notification) {
        input.fileHandleForWriting.closeFile()
        if host.isRunning { host.terminate() }
    }
}

let delegate = Playground()
app.delegate = delegate
app.setActivationPolicy(delegate.testFolder == nil ? .regular : .accessory)
app.run()
