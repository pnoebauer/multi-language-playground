# Testing

After `npm ci`, run `npx playwright install --only-shell chromium` once.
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

## Reviewing snapshots

Open [Python](e2e/snapshots/python.png), [JavaScript](e2e/snapshots/javascript.png)
or [mixed](e2e/snapshots/mixed.png) to review the code and results side by side.

On macOS, Playwright compares the rendered app with those three PNGs.
For intentional changes run
`npx playwright test e2e/parity.spec.js --update-snapshots` on macOS,
inspect the images and rerun without the update flag.

Linux CI uploads its own screenshots as `playground-screenshots` because
font rendering differs across operating systems. On both platforms, tests
also compare each section pixel for pixel with the same section running
alone at the same position.

Layout tests use CSS zoom, not browser preference changes.
