# Playground guide

## Sections

Start a section with `# [Python]`, `# [JavaScript]` or `# [C++]`. Legacy markers such as
`#%% py` and `#%% js` still work. Code before the first marker uses the initial tab language.

Python and JavaScript each share their variables across sections within one run.
Both runners resume at the next top-level statement after ordinary runtime errors.
A failed loop or function call ends at the error. Syntax errors and JavaScript
declaration failures stop the affected section. Later sections still run.
Click a code line number to jump to the expression, or a call line number to jump to its caller.
Each edit starts a fresh run. Python and JavaScript each have a two-second execution
limit across their sections. Python and JavaScript have separate namespaces.
JavaScript runs as a script in a Node VM without browser DOM or module imports.

| Action | macOS | Linux / Windows |
| --- | --- | --- |
| Toggle Python marker | Cmd+Option+1 | Ctrl+Alt+1 |
| Toggle JavaScript marker | Cmd+Option+2 | Ctrl+Alt+2 |
| Toggle C++ marker | Cmd+Option+3 | Ctrl+Alt+3 |
| Format document with Black and Prettier | Option+Shift+F | Alt+Shift+F |
| Check syntax and trailing whitespace | Cmd+Option+F | Ctrl+Alt+F |
| Toggle comment | Cmd+/ | Ctrl+/ |

The marker shortcuts toggle the header on the current line. Existing text becomes the section title.
Press the same shortcut to restore the text or the other one to switch languages.

Type to see suggestions or press Ctrl+Space. Tab accepts the selected suggestion
and otherwise indents. Escape dismisses suggestions. Enter indents by four
spaces inside a Python block.

## Development

Run `npm start` or `npm run dev`. Vite serves the editor and the local execution
API on one port. Use `npm start -- --port 5180` to choose a different port.
Edits to either runner rerun the current document. Stop Vite with Ctrl+C.
After `npm run build`, `npm run preview` serves the built editor with the same API.

For standalone API testing only, `npm run runner` listens on loopback.
Set `RUNNER_PORT` to override its default of 4173.
For a custom Jedi and Black environment, set `PLAYGROUND_TOOLS_PYTHON` to its Python executable. The default is `.venv/bin/python`. This does not change the interpreter used for playground code.

## Code map

- `examples/batch.txt` is the editable starter and the input for snapshot tests.
- `client/App.jsx` connects the editor, output and scroll synchronization.
- `client/lib/` contains CodeMirror extensions and shortcuts.
- `client/hooks/` submits edits. `client/lib/formatOutput.js` groups results.
- `shared/sections.js` shares marker syntax between the editor and API.
- `server/server.js` handles POST /run and launches the two interpreters in `server/runners/`.
- Colocated tests and `e2e/` cover the execution pipeline and browser respectively.

See [Testing](testing.md) for setup and snapshot review.

## macOS app

The [v0.1.0 release](https://github.com/pnoebauer/multi-language-playground/releases/tag/v0.1.0)
includes a DMG for Apple silicon running macOS 27.3 or later.
Choose the DMG under **Assets**. The source archives contain no installer.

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

In a local build, Cmd+N opens a blank playground. Save as .py, .js or .playground.
Use Ctrl+Minus to go back through cursor locations across open tabs and Ctrl+Shift+Minus to go forward.
Switch tabs with Cmd+Option+Left/Right or Ctrl+Tab and Ctrl+Shift+Tab.
Use View to zoom with Cmd+Plus, Cmd+Minus and Cmd+0 (actual size).
The v0.1.0 download still uses Cmd+N for Python and Cmd+Shift+N for JavaScript. Use Cmd+O to open UTF-8 files, Cmd+S
to save, Cmd+Shift+S for Save As, Cmd+W to close a tab, and Cmd+Q to quit.
New unsaved tabs and .playground files support mixed sections. Saved .py files
use only Python and .js, .mjs and .cjs files use only JavaScript. Section
shortcuts and language switching are disabled in these single-language files.

The app stores a recovery copy of tabs, unsaved text, cursor, scroll position,
divider and output mode under ~/Library/Application Support/Multi-language Playground/.
Restoring the session uses the recovered text. Saving checks for changes on disk.

Use File → Open Examples for a new example tab. Run `npm run app:examples`
after building for a separate example session. For Vite, append `?examples` to the local URL.
Run `npm run test:app` after building to exercise three native launches
with isolated temporary files. The test substitutes paths for file pickers.

## C++20

Open a trusted `.cpp`, `.cc` or `.cxx` file, or press Cmd+Option+3 in a playground.
Each C++ section compiles independently. Put functions, classes and includes first,
then use semicolon-terminated expressions. For example:

```cpp
int twice(int x) { return 2 * x; }
twice(21);
```

A snippet displays streamable results and standard output beside each top-level call.
Both output modes use that call line. A program with its own `main()` runs as written,
with output grouped at the start of the program. Compiler errors link to the reported line.
Formatting and signature help remain Python and JavaScript features.

The runner uses the system `c++` command, allows 15 seconds to compile and two seconds
to run each program, and removes its temporary directory. Native code runs with your
account permissions. Only open files you trust.
