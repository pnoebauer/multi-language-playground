import { test, expect, edit } from './fixtures.js';

test('history follows output links and clears forward history after another jump', async ({ page, appURL }) => {
    await page.goto(appURL);
    await edit(page, 'def greet():\n    print("Hi")\ngreet()\n42');
    const active = page.locator('.source .cm-activeLine');
    await page.getByRole('button', { name: 'Code line 2' }).click();
    await expect(active).toHaveText('print("Hi")');
    await page.keyboard.press('Control+Minus');
    await expect(active).toHaveText('42');
    await page.keyboard.press('Control+Shift+Minus');
    await expect(active).toHaveText('print("Hi")');
    await page.keyboard.press('Control+Minus');
    await page.getByRole('button', { name: 'Call line 3' }).click();
    await page.keyboard.press('Control+Shift+Minus');
    await expect(active).toHaveText('greet()');
});

test('history returns to the right line across Python and JavaScript tabs', async ({ page, appURL }) => {
    await page.addInitScript(() => {
        const tabs = ['a.py', 'b.js'].map((name, index) => ({
            id: name, name, path: name, language: index ? 'javascript' : 'python',
            text: index ? '7\n8\n9' : '1\n2\n3',
        }));
        window.webkit = { messageHandlers: { workspace: {
            postMessage({ action, id, cursor }) {
                const active = tabs.findIndex(tab => tab.id === id);
                if (action === 'ready') window.showWorkspace({ tabs, active: 0 });
                if (action === 'cursor' || action === 'navigate') tabs[active].cursor = cursor;
                if (action === 'select' || action === 'navigate') window.showWorkspace({ tabs, active });
            },
        } } };
    });
    await page.goto(appURL);
    const active = page.locator('.source .cm-activeLine');
    await page.locator('.source .cm-line').nth(1).click();
    await page.getByRole('button', { name: 'b.js', exact: true }).click();
    await expect(active).toHaveText('7');
    await page.keyboard.press('Control+Minus');
    await expect(active).toHaveText('2');
    await page.keyboard.press('Control+Shift+Minus');
    await expect(active).toHaveText('7');
});
