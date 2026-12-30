import { test as base, expect } from '@playwright/test';
import { createServer } from 'vite';

export const test = base.extend({
    appURL: [async ({ browserName }, provide) => {
        const app = await createServer({
            cacheDir: 'node_modules/.vite-e2e-' + browserName,
            server: { host: '127.0.0.1', port: 0 },
        });
        try {
            await app.listen();
            await provide(app.resolvedUrls.local[0]);
        } finally {
            await app.close();
        }
    }, { scope: 'worker' }],
});

export async function edit(page, source) {
    await page.locator('.source .cm-content').click();
    await page.keyboard.press('ControlOrMeta+a');
    await page.keyboard.insertText(source);
}

export { expect };
