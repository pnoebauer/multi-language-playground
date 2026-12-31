import { test, expect } from '../../__tests__/fixtures.js';

test('a slow earlier run cannot replace the latest result', async ({ page }) => {
    await page.evaluate(async () => {
        const { useOutput } = await import('/client/hooks/useOutput.js');
        const pending = new Map();
        window.fetch = async (_, request) => {
            const { source } = JSON.parse(request.body);
            const reply = Promise.withResolvers();
            pending.set(source, reply);
            return reply.promise;
        };

        function Results({ source }) {
            return useOutput(source, 'line', 'python', new Set(), null, false).text;
        }

        window.hasRun = source => pending.has(source);
        window.finish = (source, text) => {
            const events = [{ line: 1, text }];
            pending.get(source).resolve(Response.json({ python: { stdout: JSON.stringify({ events }) } }));
        };
        window.mount(Results, { source: '2+2' });
    });

    await page.waitForFunction(() => window.hasRun('2+2'));
    await page.evaluate(() => window.rerender({ source: '2+3' }));
    await page.waitForFunction(() => window.hasRun('2+3'));
    await page.evaluate(() => window.finish('2+3', '5'));
    await expect(page.locator('#root')).toHaveText('PY 5');

    await page.evaluate(() => window.finish('2+2', '4'));
    await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
    await expect(page.locator('#root')).toHaveText('PY 5');
});
