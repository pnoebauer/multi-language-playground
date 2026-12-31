import { test, expect } from './fixtures.js';

test('changing the output mode preserves the active draft when notifying the Mac app', async ({ page }) => {
    await page.route('**/run', route => route.fulfill({ json: {} }));
    await page.evaluate(async () => {
        const { default: App } = await import('/client/App.jsx');
        const tab = { id: 'draft', name: 'notes.py', text: 'print(42)', saved: '', language: 'python' };
        const native = { postMessage(message) {
            if (message.action === 'edit') window.lastEdit = message;
        } };
        window.mount(App, { tab, session: { active: 0, tabs: [tab] }, native });
    });

    await page.getByRole('combobox', { name: 'Output by' }).selectOption({ label: 'Call site' });

    expect(await page.evaluate(() => window.lastEdit)).toEqual({
        action: 'edit', id: 'draft', text: 'print(42)', position: 'call',
    });
});
