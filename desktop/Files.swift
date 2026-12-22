import Cocoa

extension Playground {
    func fileMenu() -> NSMenu {
        let menu = NSMenu(title: "File")
        func item(_ name: String, _ action: Selector, _ key: String) {
            let entry = menu.addItem(withTitle: name, action: action, keyEquivalent: key)
            entry.target = self
        }
        item("New Tab", #selector(newFile), "n")
        item("New JavaScript Tab", #selector(newJavaScript), "N")
        item("Open…", #selector(openFile), "o")
        item("Open Examples", #selector(openExamples), "")
        menu.addItem(.separator())
        item("Save", #selector(saveFile), "s")
        item("Save As…", #selector(saveAs), "S")
        item("Close Tab", #selector(closeFile), "w")
        return menu
    }

    @objc func newFile() { workspace.create(); showTabs() }
    @objc func newJavaScript() { workspace.create("javascript"); showTabs() }
    @objc func openExamples() { workspace.create(example: exampleText); showTabs() }
    @objc func saveFile() { _ = save(workspace.active) }
    @objc func saveAs() { _ = save(workspace.active, asNew: true) }
    @objc func closeFile() { closeTab(workspace.active) }

    func language(_ url: URL) -> String {
        ["js", "mjs", "cjs"].contains(url.pathExtension.lowercased()) ? "javascript" : "python"
    }

    @objc func openFile() {
        if let testFolder { openDocument(testFolder.appendingPathComponent("demo.py")); return }
        let panel = NSOpenPanel()
        panel.allowsMultipleSelection = true
        panel.message = "Only open trusted files. Code runs automatically with your account permissions."
        panel.prompt = "Open and Run"
        guard panel.runModal() == .OK else { return }
        for url in panel.urls { openDocument(url) }
    }

    func openDocument(_ url: URL) {
        do {
            if let index = workspace.tabs.firstIndex(where: { $0.path == url.path }) {
                workspace.active = index
            } else {
                let text = try String(contentsOf: url, encoding: .utf8)
                workspace.tabs.append(Tab(name: url.lastPathComponent, path: url.path,
                                          text: text, saved: text, language: language(url)))
                workspace.active = workspace.tabs.count - 1
            }
            showTabs()
        } catch { NSAlert(error: error).runModal() }
    }

    func save(_ index: Int, asNew: Bool = false) -> Bool {
        guard workspace.tabs.indices.contains(index) else { return false }
        let tab = workspace.tabs[index]
        var target = tab.path.map { URL(fileURLWithPath: $0) }
        if let testFolder, asNew || target == nil {
            target = testFolder.appendingPathComponent(asNew ? "copy.py" : "demo.py")
        } else if asNew || target == nil {
            let panel = NSSavePanel()
            panel.nameFieldStringValue = tab.text.contains("# [JavaScript]") && tab.path == nil
                ? "Mixed.playground" : tab.name
            guard panel.runModal() == .OK else { return false }
            target = panel.url
        }
        guard let url = target else { return false }
        do {
            if workspace.tabs.contains(where: { $0.id != tab.id && $0.path == url.path }) {
                let alert = NSAlert()
                alert.messageText = "This file is already open in another tab."
                alert.runModal()
                return false
            }
            if url.path == tab.path && (try? String(contentsOf: url, encoding: .utf8)) != tab.saved {
                let alert = NSAlert()
                alert.messageText = "The file changed on disk. Replace it with your edits?"
                alert.addButton(withTitle: "Cancel")
                alert.addButton(withTitle: "Replace")
                guard alert.runModal() == .alertSecondButtonReturn else { return false }
            }
            try tab.text.write(to: url, atomically: true, encoding: .utf8)
            workspace.tabs[index].path = url.path
            workspace.tabs[index].name = url.lastPathComponent
            workspace.tabs[index].saved = tab.text
            workspace.tabs[index].language = language(url)
            showTabs()
            return true
        } catch { NSAlert(error: error).runModal(); return false }
    }

    func closeTab(_ index: Int) {
        guard workspace.tabs.indices.contains(index) else { return }
        let tab = workspace.tabs[index]
        if tab.dirty {
            let alert = NSAlert()
            alert.messageText = "Save changes to \(tab.name)?"
            alert.addButton(withTitle: "Save")
            alert.addButton(withTitle: "Cancel")
            alert.addButton(withTitle: "Discard")
            switch alert.runModal() {
            case .alertFirstButtonReturn: guard save(index) else { return }
            case .alertThirdButtonReturn: break
            default: return
            }
        }
        workspace.tabs.remove(at: index)
        if workspace.tabs.isEmpty { workspace.create() }
        if index < workspace.active { workspace.active -= 1 }
        workspace.active = min(workspace.active, workspace.tabs.count - 1)
        showTabs()
    }
}
