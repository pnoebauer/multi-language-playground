import Cocoa
import WebKit

struct Tab: Codable {
    var id = UUID().uuidString
    var name: String
    var path: String?
    var text = ""
    var saved = ""
    var position = "line"
    var cursor = 0
    var scrollTop: Double?
    var split: Int?
    var language: String = "python"
    var dirty: Bool { text != saved }
}

struct Workspace: Codable {
    var tabs: [Tab] = []
    var active = 0

    mutating func create(example: String? = nil) {
        let ext = "playground"
        var n = 1
        while tabs.contains(where: { $0.name == "Untitled \(n).\(ext)" }) { n += 1 }
        tabs.append(Tab(name: example == nil ? "Untitled \(n).\(ext)" : "Examples.playground",
                        text: example ?? ""))
        active = tabs.count - 1
    }
}

extension Playground: WKScriptMessageHandler {
    var sessionFile: URL {
        let support = FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask)[0]
        let folder = testFolder ?? support.appendingPathComponent("Multi-language Playground")
        return folder.appendingPathComponent(examples ? "examples.json" : "session.json")
    }

    func persist() throws {
        guard !workspace.tabs.isEmpty else { return }
        try FileManager.default.createDirectory(at: sessionFile.deletingLastPathComponent(),
                                                withIntermediateDirectories: true, attributes: [.posixPermissions: 0o700])
        try JSONEncoder().encode(workspace).write(to: sessionFile, options: .atomic)
    }

    func scheduleSave() {
        pendingSave?.invalidate()
        pendingSave = Timer.scheduledTimer(withTimeInterval: 0.3, repeats: false) { [weak self] _ in
            do { try self?.persist() } catch { NSAlert(error: error).runModal() }
        }
    }

    func showTabs() {
        let current = workspace.tabs[workspace.active]
        window.title = current.name + " — " + title
        window.isDocumentEdited = current.dirty
        let tabs = workspace.tabs.map { tab -> [String: Any] in
            var item: [String: Any] = ["id": tab.id, "name": tab.name, "dirty": tab.dirty,
                                      "path": tab.path ?? "", "language": tab.language]
            if tab.id == current.id {
                item["text"] = tab.text
                item["saved"] = tab.saved
                item["position"] = tab.position
                item["cursor"] = tab.cursor
                item["scrollTop"] = tab.scrollTop ?? 0
                item["split"] = tab.split ?? 62
            }
            return item
        }
        web.callAsyncJavaScript("window.showWorkspace({tabs, active})",
            arguments: ["tabs": tabs, "active": workspace.active], in: nil, in: .page)
        scheduleSave()
    }

    func userContentController(_ controller: WKUserContentController, didReceive message: WKScriptMessage) {
        guard message.frameInfo.isMainFrame, message.frameInfo.request.url == address,
              let data = message.body as? [String: Any], let action = data["action"] as? String else { return }
        if action == "ready" {
            exampleText = data["example"] as? String
            do {
                if FileManager.default.fileExists(atPath: sessionFile.path) {
                    let restored = try JSONDecoder().decode(Workspace.self, from: Data(contentsOf: sessionFile))
                    guard restored.tabs.indices.contains(restored.active) else { throw CocoaError(.fileReadCorruptFile) }
                    workspace = restored
                } else {
                    workspace.create(example: examples ? exampleText : nil)
                }
                showTabs()
                #if TESTING
                if testFolder != nil { runTests() }
                #endif
            } catch {
                NSAlert(error: error).runModal()
                app.terminate(nil)
            }
            return
        }
        if action == "new" { newFile(); return }
        guard let index = workspace.tabs.firstIndex(where: { $0.id == data["id"] as? String }) else { return }
        switch action {
        case "edit":
            guard let text = data["text"] as? String else { return }
            workspace.tabs[index].text = text
            workspace.tabs[index].position = data["position"] as? String ?? "line"
            window.isDocumentEdited = workspace.tabs[workspace.active].dirty
            scheduleSave()
        case "scroll":
            workspace.tabs[index].scrollTop = data["top"] as? Double
            scheduleSave()
        case "resize":
            workspace.tabs[index].split = data["width"] as? Int
            scheduleSave()
        case "cursor":
            workspace.tabs[index].cursor = data["cursor"] as? Int ?? 0
            scheduleSave()
        case "navigate":
            guard let cursor = data["cursor"] as? Int else { return }
            workspace.tabs[index].cursor = cursor
            workspace.tabs[index].scrollTop = nil
            workspace.active = index
            showTabs()
        case "select": workspace.active = index; showTabs()
        case "close": closeTab(index)
        default: break
        }
    }
}
