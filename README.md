# Multi-language Playground

Write Python and JavaScript in one CodeMirror editor. Results appear beside
the lines that produced them. Use trusted local code only. The interpreters
run with your user account's permissions.

## Development

Install dependencies with `npm ci` using Node 22.13+ in the Node 22 series.
Set up Python completion once with `python3 -m venv .venv && .venv/bin/pip install -r requirements.txt`.
Run `npm start` to start both services. To run them separately use

1. `npm run runner` starts the local API and watches its Node modules.
2. `npm run dev` starts Vite. Open the local address it prints.

The editor runs automatically. Saving either interpreter in `runners/`
also reruns the current document through Vite's development connection.
A full page reload restores the starter example.

## Sections

Start a section with `# [Python]` or `# [JavaScript]`. Legacy markers such as
`#%% py` and `#%% js` still work. Text before the first marker is ignored.

Each language shares its variables across sections within one run.
A syntax or runtime error stops that section. Subsequent sections still run.
The process timeout applies to all sections of a language together.

| Action | macOS | Linux / Windows |
| --- | --- | --- |
| Toggle Python marker | Cmd+Option+1 | Ctrl+Alt+1 |
| Toggle JavaScript marker | Cmd+Option+2 | Ctrl+Alt+2 |
| Toggle comment | Cmd+/ | Ctrl+/ |

Shortcuts toggle the header on the current line. Existing text becomes the section title.
Press the same shortcut to restore the text or the other one to switch languages.

Type to see suggestions or press Ctrl+Space. Tab accepts the selected suggestion
and otherwise indents. Escape dismisses suggestions. Enter indents by four
spaces inside a Python block.

## Code map

- `examples/batch.txt` is the editable starter and the input for snapshot tests.
- `src/App.jsx` connects the editor, output and scroll synchronization.
- `src/editor/` contains the section parser, shortcuts and split pane.
- `src/output/` submits edits, formats rows and highlights values.
- `src/sections.js` shares marker syntax between the editor and API.
- `server.js` handles POST /run and launches the two interpreters in `runners/`.
- `test/` and `e2e/` cover the execution pipeline and browser respectively.

See [Testing](TESTING.md) for setup and snapshot review.
