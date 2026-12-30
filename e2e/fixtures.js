import { test as base, expect } from '@playwright/test';
import { once } from 'node:events';
import { createServer } from 'vite';
import { server } from '../server/server.js';

export const test = base.extend({
    appURL: [async ({ browserName }, provide) => {
        server.listen(0, '127.0.0.1');
        await once(server, 'listening');
        const runner = 'http://127.0.0.1:' + server.address().port;
        const app = await createServer({
            cacheDir: 'node_modules/.vite-e2e-' + browserName,
            server: { host: '127.0.0.1', port: 0, proxy: { '/run': { target: runner, changeOrigin: false } } },
        });
        try {
            await app.listen();
            await provide(app.resolvedUrls.local[0]);
        } finally {
            await app.close();
            server.close();
        }
    }, { scope: 'worker' }],
});

export async function edit(page, source) {
    await page.locator('.source .cm-content').click();
    await page.keyboard.press('ControlOrMeta+a');
    await page.keyboard.insertText(source);
}

export { expect };
