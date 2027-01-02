# Multi-language Playground

Run Python, JavaScript and C++ in the same document. As you type, each result
appears beside the code that produced it. Compare two implementations or
follow a loop across several function calls.

**[Download for Mac](https://github.com/pnoebauer/multi-language-playground/releases/download/v0.1.0/Playground-0.1.0-arm64.dmg)** · Apple silicon · macOS 27.3+ · [Installation guide](docs/guide.md#macos-app)

![Python and JavaScript count from 1 to 3 and 1 to 4, with results beside each call](docs/count.png)

## Try the example

1. Choose **File → Open Examples** in the Mac app, or open [the local demo](http://localhost:5173/?examples) after starting the browser version below.
2. Switch **Output by** from **Source line** to **Call site**. The seven numbers beside each print statement split into two groups, as shown above.
3. Change `count(4)` to `count(5)`. Expand the result with the arrow, then click `5` to highlight the line that printed it.

Use ⌘⌥1 for Python, ⌘⌥2 for JavaScript and ⌘⌥3 for C++. Try the
[running total](examples/running-total.playground) in [all three languages](http://localhost:5173/?examples=total).

C++ requires a C++20 compiler on your PATH (`xcode-select --install` on Mac).
Build from source for C++. The v0.1.0 download supports Python and JavaScript.

## Run locally

Use Node.js 22.13+ in the 22.x series and Python 3.12 or 3.13 on macOS or Linux.

> **Only open trusted code.** The playground runs edits and restored files
> automatically with your account permissions. Keep the runner on localhost.

```sh
git clone https://github.com/pnoebauer/multi-language-playground.git
cd multi-language-playground
npm ci
python3 -m venv .venv
.venv/bin/python -m pip install -r server/requirements.txt
npm start
```

Open the URL printed by Vite, usually [localhost:5173](http://localhost:5173).
Reloading clears browser edits. Stop Vite with Ctrl+C.

## Mac app

The Apple silicon app adds tabs, file saving and session recovery.
Open the DMG, drag the app to Applications and eject the disk image.
The build is locally signed and has not been notarized by Apple.

To build from source with Xcode Command Line Tools and `uv` installed, run `npm run app` after
`npm ci`. Open `dist-mac/Multi-language Playground.app`.

[Mac installation](docs/guide.md#macos-app) · [Keyboard shortcuts](docs/guide.md#sections) · [More examples](examples/) · [Testing](docs/testing.md)
