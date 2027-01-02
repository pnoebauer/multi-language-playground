import Cocoa
import WebKit

extension Playground {
    @MainActor func runTests() {
        guard let testFolder else { return }
        Task { @MainActor in
            do {
                try FileManager.default.createDirectory(at: testFolder, withIntermediateDirectories: true)
                if examples {
                    try await check("document.querySelector('.output')?.innerText.includes('1 · 2 · 3') && document.querySelector('.source').innerText.includes('Welcome')")
                    let summaries = "document.querySelectorAll('.output-summary')"
                    let details = "document.querySelectorAll('.output .output-details > div')"
                    try await check("\(summaries).length === 2")
                    for groups in [2, 4] {
                        if groups == 4 {
                            try await web.evaluateJavaScript("const mode = document.querySelector('.output-title select'); mode.value = 'call'; mode.dispatchEvent(new Event('change', { bubbles: true }))")
                            try await check("\(summaries).length === 4")
                        }
                        try await web.evaluateJavaScript("document.querySelector('.group-action').click()")
                        try await check("\(details).length === \(14 - groups)")
                        try await web.evaluateJavaScript("document.querySelector('.group-action').click()")
                        try await check("\(details).length === 0")
                    }
                    print("PASS examples, source and call grouping, expand and collapse")
                } else if workspace.tabs.count == 1 {
                    checkFileLanguages()
                    checkNewTabNames()
                    try checkWorkspaceRecovery()
                    print("PASS unique tab names and unsaved workspace recovery")
                    try await check("document.querySelector('.source .cm-content')?.innerText.trim() === ''")
                    typeCode("6*7")
                    try await check("document.querySelector('.output')?.innerText.includes('42')")
                    try shortcut("s")
                    try shortcut("s", shift: true)
                    for file in ["demo.py", "copy.py"] {
                        let saved = try String(contentsOf: testFolder.appendingPathComponent(file), encoding: .utf8)
                        guard saved == "6*7" else { throw CocoaError(.fileReadCorruptFile) }
                    }
                    try shortcut("w")
                    try shortcut("o")
                    try await check("document.querySelector('.source .cm-content')?.innerText.includes('6*7')")
                    try shortcut("n")
                    try await check("document.querySelectorAll('.tabs > div').length === 3")
                    try shortcut("n")
                    try await check("document.querySelectorAll('.tabs > div').length === 4")
                    try shortcut("\u{F703}", option: true)
                    try await check("document.querySelectorAll('.tabs [aria-pressed=true]').length === 1 && document.querySelector('.tabs > div:first-child.current') !== null")
                    guard workspace.active == 0 else { print("Next tab", workspace.active); throw CocoaError(.userCancelled) }
                    try shortcut("\u{F702}", option: true)
                    guard workspace.active == 3 else { print("Previous tab", workspace.active); throw CocoaError(.userCancelled) }
                    try shortcut("-")
                    guard web.pageZoom < 1 else { throw CocoaError(.userCancelled) }
                    try shortcut("0")
                    guard web.pageZoom == 1 else { throw CocoaError(.userCancelled) }
                    try await check("document.querySelector('.current')?.innerText.includes('.playground')")
                    typeCode("# [C++]\nint triple(int n) { return n * 3; }\ntriple(7);\n# [JavaScript]\nconst double = x => x*2; double(21)")
                    try await check("document.querySelector('.output')?.innerText.includes('42')")
                    try await check("document.querySelector('.output')?.innerText.includes('21')")
                    print("PASS C++ expression in a mixed draft")
                    print("PASS blank launch, save, save as, close, open, new, Python and JS")
                } else {
                    try await check("document.querySelectorAll('.tabs > div').length === 4 && document.querySelector('.current')?.innerText.includes('●') && document.querySelector('.output')?.innerText.includes('42')")
                    try await web.evaluateJavaScript("document.querySelectorAll('.tabs > div button:first-child')[1].click()")
                    try await check("document.querySelector('.source .cm-content')?.innerText.includes('6*7')")
                    try await web.evaluateJavaScript("window.dispatchEvent(new KeyboardEvent('keydown', {code: 'Minus', ctrlKey: true}))")
                    try await check("document.querySelector('.source .cm-content')?.innerText.includes('double(21)')")
                    try await web.evaluateJavaScript("window.dispatchEvent(new KeyboardEvent('keydown', {code: 'Minus', ctrlKey: true, shiftKey: true}))")
                    try await check("document.querySelector('.source .cm-content')?.innerText.includes('6*7')")
                    print("PASS back and forward across saved file and draft")
                    print("PASS recovered draft, active tab, saved file and tab switching")
                }
                app.terminate(nil)
            } catch {
                print("FAIL", error)
                exit(1)
            }
        }
    }

    @MainActor private func typeCode(_ code: String) {
        web.callAsyncJavaScript("document.querySelector('.source .cm-content').focus(); document.execCommand('insertText', false, code)",
                                              arguments: ["code": code], in: nil, in: .page)
    }

    @MainActor private func check(_ expression: String) async throws {
        for _ in 0..<60 {
            if try await web.evaluateJavaScript(expression) as? Bool == true { return }
            try await Task.sleep(nanoseconds: 100_000_000)
        }
        print("Timed out", expression, workspace.tabs.map { $0.name })
        throw CocoaError(.validationMissingMandatoryProperty)
    }

    private func shortcut(_ key: String, shift: Bool = false, option: Bool = false) throws {
        var modifiers: NSEvent.ModifierFlags = option ? [.command, .option, .function, .numericPad] : [.command]
        if shift { modifiers.insert(.shift) }
        let event = NSEvent.keyEvent(with: .keyDown, location: .zero,
            modifierFlags: modifiers, timestamp: 0,
            windowNumber: window.windowNumber, context: nil, characters: shift ? key.uppercased() : key,
            charactersIgnoringModifiers: shift ? key.uppercased() : key, isARepeat: false, keyCode: ["\u{F702}": 123, "\u{F703}": 124, "-": 27, "0": 29, "s": 1, "n": 45, "w": 13, "o": 31][key]!)!
        guard app.mainMenu!.performKeyEquivalent(with: event) else {
            print("Failed shortcut", key, shift)
            throw CocoaError(.userCancelled)
        }
    }
}
