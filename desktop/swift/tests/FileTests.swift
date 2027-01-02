import Foundation

extension Playground {
    func checkFileLanguages() {
        for name in ["main.js", "module.mjs", "module.cjs", "UPPER.JS"] {
            precondition(language(URL(fileURLWithPath: name)) == "javascript",
                         "Recognize JavaScript file \(name)")
        }
        precondition(language(URL(fileURLWithPath: "main.py")) == "python",
                     "Open Python files as Python")
    }
}
