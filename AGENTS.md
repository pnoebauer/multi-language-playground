# Multi-language Playground

A local React and CodeMirror editor runs trusted Python, JavaScript and C++ on each edit.
Opening or restoring a file can execute it with the user's permissions. Keep execution
local, preserve host and origin checks, and never expose the runner on a public host.

## Follow an edit

1. client/main.jsx mounts App. The browser starts empty unless ?examples is set.
   The Mac shell supplies tabs through the workspace message bridge. App owns navigation
   history across tabs. Playground remounts for each active tab and coordinates
   CodeEditor and OutputPanel. Each pane owns its CodeMirror setup and styles.
2. client/lib handles language switching, completion, formatting and navigation.
   shared/sections.js parses mixed # [Python], # [JavaScript] and # [C++] sections for both
   editor and server. Preserve original line numbers and single-language file handling.
3. server/server.js accepts POST /run, /run/assist and /run/format. server/runners/ executes each
   language separately. Python and JavaScript share state within each language. C++20 sections are separate programs. server/intelligence/
   provides completion and formatting. Keep execution limits and failure reporting.
4. useOutput submits edits through client/lib/api.js, which decodes runner events.
   formatOutput.js groups results and links by source line or call site. Use the event's
   error flag for highlighting. Changing modes moves results without changing link wording
   or targets. Preserve individual iteration selection. useScrollSync coordinates scrolling
   while disclosures.js supplies matching spacers only when synced.
5. desktop/swift/src hosts WKWebView in Swift and serves built assets with a private local Node
   server. Preserve unsaved drafts, cursor, scroll, output mode and active tab on restore.

## Work and verify

- Install a C++20 compiler. Use Node 22.13+ (22.x), Python 3.12 or 3.13. Run npm ci, python3 -m venv .venv,
  then .venv/bin/python -m pip install -r server/requirements.txt. npm start serves the editor and API together via Vite middleware.
- Only server runtime modules belong in dependencies. Vite bundles client libraries from devDependencies. The Mac build installs production dependencies only.
- Keep pure logic independent of React. Put focused behavior tests in the feature’s __tests__/ directory.
  Cover each source module and explain exceptions. Keep component styles beside the UI.
  Keep changes focused and verify each before committing.
- Install Chromium with npx playwright install --only-shell chromium.
  npm test runs Node and browser units. See docs/testing.md for test locations.
  npm run check adds lint and end-to-end tests. Review e2e/snapshots visually before updating.
- npm run build checks the production bundle. On Apple silicon with uv and Xcode command
  line tools, npm run app builds into dist-mac/. npm run test:app uses isolated sessions.
  Never test against personal drafts or commit builds, DMGs or local environments.
