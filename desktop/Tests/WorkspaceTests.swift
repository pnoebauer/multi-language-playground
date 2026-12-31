import Foundation

func checkWorkspaceRecovery() throws {
    var workspace = Workspace()
    workspace.create()
    workspace.create()
    workspace.tabs[1].text = "print('draft')"
    workspace.tabs[1].position = "call"
    workspace.tabs[1].cursor = 5

    let data = try JSONEncoder().encode(workspace)
    let restored = try JSONDecoder().decode(Workspace.self, from: data)
    let draft = restored.tabs[restored.active]

    precondition(draft.id == workspace.tabs[1].id, "Restore the active tab")
    precondition(draft.dirty && draft.text == workspace.tabs[1].text, "Keep unsaved edits")
    precondition(draft.position == "call" && draft.cursor == 5, "Restore the draft's view")
}

func checkNewTabNames() {
    var workspace = Workspace()
    workspace.create()
    workspace.create()
    workspace.tabs.removeFirst()
    workspace.create()

    precondition(workspace.tabs[workspace.active].name == "Untitled 1.playground",
                 "Reuse a free name without duplicating the remaining tab")
}
