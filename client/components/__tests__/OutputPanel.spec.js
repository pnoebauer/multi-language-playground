import { test, expect } from '../../__tests__/fixtures.js';

test('the code and call links jump to different lines for the same output', async ({ page }) => {
    await page.evaluate(async () => {
        const { OutputPanel } = await import('/client/components/OutputPanel.jsx');
        const { formatOutput } = await import('/client/lib/formatOutput.js');
        const source = 'def greet():\n    print("Hi")\ngreet()';
        const python = { events: [{ line: 2, call: 3, text: 'Hi' }] };
        window.jumps = [];
        window.mount(OutputPanel, {
            ...formatOutput(source, { python }, 'call'),
            expanded: new Set(),
            onToggle() {},
            onReveal(line) { window.jumps.push(line); },
        });
    });

    await page.getByRole('button', { name: 'Code line 2' }).click();
    expect(await page.evaluate(() => window.jumps)).toEqual([2]);
    await page.getByRole('button', { name: 'Call line 3' }).click();
    expect(await page.evaluate(() => window.jumps)).toEqual([2, 3]);
});
