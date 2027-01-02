# Testing

Install a C++20 compiler and follow the [local setup](../README.md#run-locally) through the Python dependency
installation, then run `npx playwright install --only-shell chromium` once.
Use `npm run check` to run lint, Node tests and Playwright. The GitHub
Actions workflow runs the same checks on pushes and pull requests.

| Command | Scope |
| --- | --- |
| `npm run lint` | JavaScript and JSX |
| `npm test` | Node tests plus isolated client tests in headless Chromium |
| `npx playwright test --project=browser` | Client units that need React, CodeMirror or browser events |
| `npm run test:e2e` | Chromium with an isolated Vite dev server and real loopback API |
| `npx playwright test e2e/parity.spec.js` | Standalone versus mixed rendering |

## Where tests live

- Look in a feature’s `__tests__/` for the matching source filename.
  For example, `node --test client/lib/__tests__/format.test.js` checks that
  a late formatter reply cannot erase newer typing.
- Node runs units in each feature’s `__tests__/*.test.js`. Playwright runs
  `client/__tests__/browser/*.test.js` in Chromium
  using `client/__tests__/unit.html`. The app and startup specs exercise their
  immediate dependencies with a simulated Mac bridge.
- `e2e/*.spec.js` runs the assembled playground. Keep expected PNGs in `e2e/snapshots/`.
  Playwright writes temporary results and failure screenshots to the ignored
  `e2e/test-results/` directory. CI collects PNGs there.
- `desktop/swift/tests/` covers the Mac shell, files and workspace. The private server test is in `desktop/__tests__/`.
  The language runners and Python tools are tested through their process interfaces.

Name each test for one observable outcome. Use representative inputs, and
assert what should remain true if the implementation changes. Keep layout
checks in the browser and session checks in the isolated Mac test workspace.

The check command builds the desktop assets before testing the private server. To inspect
release chunk sizes separately, use `npm run build`. This writes to `dist/`.

## Mac app

On Apple silicon, follow the [build instructions](guide.md#build-from-source-apple-silicon)
and run `npm run test:app`. This clones the built bundle into a temporary
directory, compiles the test executable there and signs the copy locally.
The production executable excludes the Swift tests. The checks use a temporary session and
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

Check the [three-language running total](../e2e/snapshots/running-total.png) for aligned method calls.
Compare [expanded source lines](../e2e/snapshots/expanded-source.png) and
[expanded call sites](../e2e/snapshots/expanded-call.png). The same greetings
move between the print statements and their callers. Both links must still
point to the same lines.

Playwright compares screenshot pixels against tracked PNGs on macOS and Linux.
Linux baselines live in `e2e/snapshots/linux/`. Missing images fail the test.
For intentional changes run
`npx playwright test e2e/parity.spec.js e2e/disclosures.spec.js e2e/cpp.spec.js --update-snapshots=all` on the target platform,
inspect the images and rerun without the update flag.

CI uploads failures and image diffs as `playground-screenshots`. On both platforms, tests
also compare each section pixel for pixel with the same section running
alone at the same position.

Layout tests use CSS zoom, not browser preference changes.

## Tauri comparison on Apple silicon

Follow the Mac setup above and install stable Rust with Cargo. Run `npm run app:tauri` then `npm run test:tauri`.
After building, run `cargo test --release --manifest-path desktop/tauri/Cargo.toml` for workspace tests.
The evaluation uses its own app identifier. Tests use temporary profiles.
The default `npm run app` still builds Swift.
