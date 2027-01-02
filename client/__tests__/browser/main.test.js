import { test, expect } from '../fixtures.js';

test('Mac startup waits for the saved workspace before executing any code', async ({ page }) => {
    const runs = [];
    await page.route('**/run', route => {
        runs.push(route.request().postDataJSON().source);
        return route.fulfill({ json: {} });
    });
    await page.evaluate(async () => {
        const workspace = { postMessage(message) {
            if (message.action === 'ready') window.ready = true;
        } };
        window.webkit = { messageHandlers: { workspace } };
        await import('/client/main.jsx');
    });
    expect(await page.evaluate(() => window.ready)).toBe(true);
    expect(runs).toEqual([]);

    await page.evaluate(() => window.showWorkspace({ active: 1, tabs: [
        { id: 'inactive', name: 'first.py', text: 'first()', language: 'python' },
        { id: 'active', name: 'second.py', text: 'second()', language: 'python' },
    ] }));
    await expect.poll(() => runs).toContain('second()');
    expect(runs).not.toContain('first()');
});
