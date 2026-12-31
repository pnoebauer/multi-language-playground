import { test, expect } from '../../__tests__/fixtures.js';

test('a saved cursor beyond the end of a shorter file restores to the last character', async ({ page }) => {
    await page.evaluate(async () => {
        const { CodeEditor } = await import('/client/components/CodeEditor.jsx');
        const tab = { id: 'notes', language: 'python', cursor: 200 };
        window.mount(CodeEditor, {
            tab, source: 'a = 1\na', mixed: false, autoFocus: true,
            onEnter() {},
        });
    });

    await expect(page.getByRole('textbox')).toBeFocused();
    await page.keyboard.type(' + 2');
    await expect(page.locator('.cm-line')).toHaveText(['a = 1', 'a + 2']);
});
