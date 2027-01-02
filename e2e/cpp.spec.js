import { readFileSync } from 'node:fs';
import { test, expect, edit } from './fixtures.js';

const example = readFileSync('examples/running-total.playground', 'utf8').trimEnd();

test.beforeEach(async ({ page, appURL }) => {
    await page.goto(appURL);
});

test('the third shortcut toggles C++ without adding a line or losing the title', async ({ page }) => {
    await edit(page, '# [JavaScript] Stack');
    const rows = page.locator('.source .cm-line');
    for (const expected of ['# [C++] Stack', 'Stack', '# [C++] Stack']) {
        await page.keyboard.press('ControlOrMeta+Alt+Digit3');
        await expect(rows).toHaveText([expected]);
    }
});

test('the same running total stays beside each method call in all three languages', async ({ page }, info) => {
    await page.setViewportSize({ width: 1280, height: 910 });
    await edit(page, example);
    await page.getByRole('heading').click();
    const output = page.locator('.output .cm-line');
    const calls = example.split('\n').flatMap((code, index) => code.startsWith('total.add') ? [index] : []);
    await expect(page.locator('.result-label')).toHaveCount(9, { timeout: 20000 });
    for (const [index, line] of calls.entries()) {
        const label = ['PY', 'JS', 'C++'][Math.floor(index / 3)];
        await expect(output.nth(line)).toHaveText(label + ' ' + [3, 2, 7][index % 3]);
        const code = await page.locator('.source .cm-line').nth(line).boundingBox();
        expect((await output.nth(line).boundingBox()).y).toBeCloseTo(code.y, 1);
    }
    await page.screenshot({ caret: 'hide', path: info.outputPath('running-total.png') });
});

test('a C++ compile failure does not suppress Python, JavaScript or the next C++ section', async ({ page }) => {
    await edit(page, '# [C++]\nunknown();\n# [Python]\n3**3\n# [JavaScript]\n2**3\n# [C++]\n6*7;');
    const rows = page.locator('.output .cm-line');
    await expect(rows.nth(1)).toContainText('unknown', { timeout: 20000 });
    await expect(rows.nth(1)).toHaveClass(/cm-run-error/);
    await expect(rows.nth(3)).toHaveText('PY 27');
    await expect(rows.nth(5)).toHaveText('JS 8');
    await expect(rows.nth(7)).toHaveText('C++ 42');
});
