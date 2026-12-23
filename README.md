# Multi-language Playground

Write Python and JavaScript in one CodeMirror editor. Results appear beside
the lines that produced them. Use trusted local code only. The interpreters
run with your user account's permissions.

## Development

Install dependencies with `npm ci` using Node 22.13+ in the Node 22 series.
Set up Python completion and formatting once with `python3 -m venv .venv && .venv/bin/pip install -r requirements.txt`.
Run `npm start` to start both services. To run them separately use

1. `npm run runner` starts the local API and watches its Node modules.
2. `npm run dev` starts Vite. Open the local address it prints.

The editor runs automatically. Saving either interpreter in `runners/`
also reruns the current document through Vite's development connection.
A full page reload restores the starter example.

## Sections

Start a section with `# [Python]` or `# [JavaScript]`. Legacy markers such as
`#%% py` and `#%% js` still work. Code before the first marker uses the initial tab language.

Each language shares its variables across sections within one run.
A syntax or runtime error stops that section. Subsequent sections still run.
The process timeout applies to all sections of a language together.

| Action | macOS | Linux / Windows |
| --- | --- | --- |
| Toggle Python marker | Cmd+Option+1 | Ctrl+Alt+1 |
| Toggle JavaScript marker | Cmd+Option+2 | Ctrl+Alt+2 |
| Format document with Black and Prettier | Option+Shift+F | Alt+Shift+F |
| Check syntax and trailing whitespace | Cmd+Option+F | Ctrl+Alt+F |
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

## macOS app

### Install from a DMG (Apple silicon)

1. Open the DMG in Finder and drag **Multi-language Playground** onto **Applications**.
2. Eject the disk image and open the app from **Applications**.
3. If it opens normally, you're done. The app includes Node, Python 3.13,
   Jedi, Black and Prettier. No terminal commands are required.

This build is locally signed and hasn't been notarized by Apple. If macOS
can't verify the developer, first confirm that you trust the build. After
trying to open the app, go to **System Settings → Privacy & Security**.
If **Open Anyway** appears for Multi-language Playground, select it and
confirm. This approves only this app. See [Apple's instructions](https://support.apple.com/en-gb/guide/mac-help/mh40617/mac).
If macOS reports malware or a damaged app, stop.

**Only open trusted code.** It runs automatically with your account
permissions when a tab becomes active.

### Build from source (Apple silicon)

Install Xcode Command Line Tools, Node 22.13+ in the Node 22 series and uv.
From the repository root, run `npm ci` and `npm run app`. The app is at
`dist-mac/Multi-language Playground.app`. To package it, run
`bash desktop/dmg.sh`. The script verifies the DMG in `dist-mac/` and prints
its SHA-256 checksum. Move an existing same-version DMG before rebuilding.
Generated apps and disk images stay outside Git.

### Using the app

The app uses macOS WebKit and starts a private loopback server on a
dynamic port. Quit with Cmd+Q to stop it.

New sessions start with an empty Python tab. Cmd+N creates a Python tab and
Cmd+Shift+N creates a JavaScript tab. Use Cmd+O to open UTF-8 files, Cmd+S
to save, Cmd+Shift+S for Save As, Cmd+W to close a tab, and Cmd+Q to quit.
New unsaved tabs and .playground files support mixed sections. Saved .py files
use only Python and .js, .mjs and .cjs files use only JavaScript. Section
shortcuts and language switching are disabled in these single-language files.

The app stores a recovery copy of tabs, unsaved text, cursor, scroll position,
divider and output mode under ~/Library/Application Support/Multi-language Playground/.
Restoring the session uses the recovered text. Saving checks for changes on disk.

Use File → Open Examples or run `npm run app:examples` after building for
a separate example session. For Vite, append `?examples` to the local URL.
Run `npm run test:app` after building to exercise three native launches
with isolated temporary files. The test substitutes paths for file pickers.
