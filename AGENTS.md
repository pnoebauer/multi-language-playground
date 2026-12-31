# Multi-language Playground

A local React and CodeMirror editor runs trusted Python and JavaScript on each edit.
Opening or restoring a file can execute it with the user's permissions. Keep execution
local, preserve host and origin checks, and never expose the runner on a public host.

## Follow an edit

1. client/main.jsx mounts App for the active tab. The browser starts empty unless
   ?examples is set. The Mac shell supplies tabs through the workspace message bridge.
2. client/lib handles language switching, completion, formatting and navigation.
   shared/sections.js parses mixed # [Python] and # [JavaScript] sections for both
   editor and server. Preserve original line numbers and single-language file handling.
3. server/server.js accepts POST /run, /run/assist and /run/format. server/runners/ executes each
   language separately with shared state across its sections in one run. server/intelligence/
   provides completion and formatting. Keep execution limits and failure reporting.
4. client/hooks submits edits. client/lib/formatOutput.js groups events by source line or call site. Changing modes moves results
   without changing link wording or targets. Preserve individual iteration selection,
   independent scrolling and matching row heights when synced.
5. desktop/Sources hosts WKWebView in Swift and serves built assets with a private local Node
   server. Preserve unsaved drafts, cursor, scroll, output mode and active tab on restore.

## Work and verify

- Use Node 22.13+ (22.x), Python 3.12 or 3.13. Run npm ci, python3 -m venv .venv,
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
