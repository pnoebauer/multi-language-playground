import { test, expect } from '../../__tests__/fixtures.js';

test('trailing spaces are reported on their own line and cleared on edit', async ({ page }) => {
    await page.evaluate(async () => {
        const { lintCommands } = await import('/client/lib/lint.js');
        window.editor('# [Python]\nanswer = 42  ', lintCommands);
        window.view.focus();
    });
    await page.keyboard.press('ControlOrMeta+Alt+f');
    const warning = page.getByText('Line 2 — Trailing whitespace', { exact: true });
    await expect(warning).toBeVisible();
    await page.evaluate(() => {
        const end = window.view.state.doc.length;
        window.view.dispatch({ changes: { from: end - 2, to: end } });
    });
    await expect(warning).toHaveCount(0);
});
