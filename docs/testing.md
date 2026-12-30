# Testing

Follow the [local setup](../README.md#run-locally) through the Python dependency
installation, then run `npx playwright install --only-shell chromium` once.
Use `npm run check` to run lint, Node tests and Playwright. The GitHub
Actions workflow runs the same checks on pushes and pull requests.

| Command | Scope |
| --- | --- |
| `npm run lint` | JavaScript and JSX |
| `npm test` | Section parsing, formatting, interpreter processes and HTTP requests |
| `npm run test:e2e` | Chromium with an isolated Vite dev server and real loopback API |
| `npx playwright test e2e/parity.spec.js` | Standalone versus mixed rendering |

No running development services or production build are required. To inspect
release chunk sizes separately, use `npm run build`. This writes to `dist/`.

## Mac app

On Apple silicon, follow the [build instructions](guide.md#build-from-source-apple-silicon)
and run `npm run test:app`. The native checks use a temporary session and
exercise Python and JavaScript execution, saving, reopening, recovery and both
output modes. They run without taking focus. They do not test Gatekeeper or
the real file picker.

For a packaging check, build the DMG, mount it in Finder and verify that the
app, Applications shortcut and installation instructions are present.
Test the installed copy after ejecting the image. Check that opening examples
and switching output modes work without a running development server.

## Reviewing snapshots

Open [Python](../e2e/snapshots/python.png), [JavaScript](../e2e/snapshots/javascript.png)
or [mixed](../e2e/snapshots/mixed.png) to review the code and results side by side.

On macOS, Playwright compares the rendered app with those three PNGs.
For intentional changes run
`npx playwright test e2e/parity.spec.js --update-snapshots` on macOS,
inspect the images and rerun without the update flag.

Linux CI uploads its own screenshots as `playground-screenshots` because
font rendering differs across operating systems. On both platforms, tests
also compare each section pixel for pixel with the same section running
alone at the same position.

Layout tests use CSS zoom, not browser preference changes.
