import { test, expect, edit } from './fixtures.js';

test.beforeEach(async ({ page, appURL }) => {
    await page.goto(appURL);
});

for (const [language, digit, comment] of [['py', 1, '#'], ['js', 2, '//']]) {
    test(language + ' shortcut toggles a marker on the current line', async ({ page }) => {
        await edit(page, '1*2');
        await page.keyboard.press('ControlOrMeta+Alt+Digit' + digit);
        const rows = page.locator('.source .cm-line');
        await expect(rows).toHaveText([language === 'py' ? '# [Python] 1*2' : '# [JavaScript] 1*2']);
        await page.keyboard.press('ControlOrMeta+Alt+Digit' + digit);
        await expect(rows).toHaveText(['1*2']);
    });

    test(language + ' comment toggle suppresses output and restores it', async ({ page }) => {
        await edit(page, '#%% ' + language + '\n6*7');
        const result = page.locator('.output .cm-line').last();
        await expect(result).toContainText('42');
        const initial = await result.textContent();
        await page.keyboard.press('ControlOrMeta+/');
        await expect(page.locator('.source .cm-line').last()).toHaveText(comment + ' 6*7');
        await expect(result).toBeEmpty();
        await page.keyboard.press('ControlOrMeta+/');
        await expect(page.locator('.source .cm-line').last()).toHaveText('6*7');
        await expect(result).toHaveText(initial);
    });
}

test('repairing an error removes the highlight and updates the same row', async ({ page }) => {
    await edit(page, '#%% py\n6/0');
    const line = page.locator('.output .cm-line').nth(1);
    await page.keyboard.press('ArrowUp');
    await expect(line).toHaveClass(/cm-run-error/);
    await expect(line).toContainText('ZeroDivisionError');
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('Backspace');
    await page.keyboard.type('2');
    await expect(line).toHaveText('PY 3.0');
    await expect(line).not.toHaveClass(/cm-run-error/);
});
