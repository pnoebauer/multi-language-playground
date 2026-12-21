import { test, expect, edit } from './fixtures.js';

test.beforeEach(async ({ page, appURL }) => {
    await page.goto(appURL);
});

for (const [width, zoom] of [[1440, 0.8], [768, 1.25], [390, 1.5]]) {
    test('aligned results at width ' + width + ' and scale ' + zoom, async ({ page }) => {
        await page.setViewportSize({ width, height: 600 });
        await page.locator('main').evaluate((el, scale) => el.style.zoom = scale, zoom);
        await edit(page, '#%% py\n1/0\n\n#%% js\n3*5');
        const results = page.locator('.output .cm-line');
        await expect(results.nth(1)).toContainText('ZeroDivisionError');
        await expect(results.nth(4)).toHaveText('JS 15');
        expect(await page.evaluate(() => document.body.scrollWidth)).toBeLessThanOrEqual(width);
        for (const row of [1, 4]) {
            const left = await page.locator('.source .cm-line').nth(row).boundingBox();
            const right = await results.nth(row).boundingBox();
            expect(right.y).toBeCloseTo(left.y, 1);
            expect(right.height).toBeCloseTo(left.height, 1);
        }
    });
}

test('dragging the divider resizes the actual editor', async ({ page }) => {
    const handle = page.getByRole('separator');
    const bounds = await handle.boundingBox();
    const target = page.viewportSize().width / 2;
    await page.mouse.move(bounds.x + bounds.width / 2, bounds.y + bounds.height / 2);
    await page.mouse.down();
    await page.mouse.move(target, bounds.y + bounds.height / 2, { steps: 4 });
    await page.mouse.up();
    await expect(handle).toHaveAttribute('aria-valuenow', '50');
    expect((await page.locator('.source').boundingBox()).width).toBeCloseTo(target, 0);
});

for (const [from, to] of [['source', 'output'], ['output', 'source']]) {
    test(from + ' scrolling moves the opposite pane', async ({ page }) => {
        await edit(page, '#%% py' + '\n'.repeat(80) + '6*7');
        await expect(page.locator('.output .cm-line').last()).toHaveText('PY 42');
        const pane = name => page.locator('.' + name + ' .cm-scroller');
        const target = await pane(from).evaluate(el => {
            el.scrollTop = (el.scrollHeight - el.clientHeight) / 2;
            return el.scrollTop;
        });
        expect(target).toBeGreaterThan(0);
        await expect.poll(() => pane(to).evaluate(el => el.scrollTop)).toBe(target);
    });
}
