import { test, expect, edit } from './fixtures.js';

test.use({ launchOptions: { ignoreDefaultArgs: ['--hide-scrollbars'] } });

test.beforeEach(async ({ page, appURL }) => {
    await page.goto(appURL);
    await page.addStyleTag({ content: '.cm-scroller::-webkit-scrollbar { height: 1em; width: 1em }' });
});

for (const wide of ['output', 'source']) {
    test('bottom rows align when only ' + wide + ' overflows horizontally', async ({ page }) => {
        const longLine = wide === 'output' ? 'print("x" * 300)' : '# ' + 'x'.repeat(300);
        await edit(page, '# [Python]\n' + '\n'.repeat(42) + longLine + '\n6*7');
        const result = page.locator('.output .cm-line').last();
        await expect(result).toHaveText('PY 42');
        const pane = name => page.locator('.' + name + ' .cm-scroller');
        for (const name of ['source', 'output']) {
            expect(await pane(name).evaluate(el => el.scrollWidth > el.clientWidth)).toBe(name === wide);
        }
        await pane(wide).evaluate(el => { el.scrollTop = el.scrollHeight; });
        await expectAligned(page);
    });
}

test('editing at the bottom keeps the new result aligned', async ({ page }) => {
    await edit(page, '# [Python]\n' + '\n'.repeat(100) + 'print("x" * 300)');
    await expect(page.locator('.output .cm-line').last()).toContainText('xxxx');
    for (const n of [7, 8, 9, 10]) {
        await page.keyboard.press('Enter');
        await page.keyboard.type(n + '*8');
        await expect(page.locator('.output .cm-line').last()).toHaveText('PY ' + n * 8);
        await expectAligned(page);
    }
});

async function expectAligned(page) {
    const source = page.locator('.source .cm-line').last();
    const output = page.locator('.output .cm-line').last();
    await expect(source).toBeInViewport();
    await expect(output).toBeInViewport();
    await expect.poll(async () => (await source.boundingBox()).y - (await output.boundingBox()).y).toBeCloseTo(0, 1);
}

test('resizing moves horizontal overflow between panes at the bottom', async ({ page }) => {
    await page.setViewportSize({ width: 1000, height: 480 });
    await page.locator('main').evaluate(el => el.style.zoom = 1.25);
    await edit(page, '# [Python]\n' + '\n'.repeat(60) + 'print("' + 'x'.repeat(40) + '")\n6*7');
    await expect(page.locator('.output .cm-line').last()).toHaveText('PY 42');
    const handle = page.getByRole('separator');
    for (const x of [250, 750, 500]) {
        const box = await handle.boundingBox();
        await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
        await page.mouse.down();
        await page.mouse.move(x, box.y + box.height / 2, { steps: 4 });
        await page.mouse.up();
        await expect(handle).toHaveAttribute('aria-valuenow', String(x / 10));
        await expectAligned(page);
    }
});

test('decorator and JS results stay aligned after adding a trailing blank line', async ({ page }) => {
    await page.setViewportSize({ width: 860, height: 430 });
    await edit(page, '# [Python]\n' + '\n'.repeat(56) + `def dec_fct(fct):
    def wrapped_fct():
        print('******')
        fct()
        print('******---')
    return wrapped_fct

@dec_fct
def greet():
    print('hello')

greet()

# [JavaScript]
new Date()
6*7`);
    const source = page.locator('.source .cm-line');
    const output = page.locator('.output .cm-line');
    await expect(output.last()).toHaveText('JS 42');
    await page.keyboard.press('Enter');
    for (const [code, value] of [["print('hello')", 'PY hello'], ['new Date()', 'JS 20'], ['6*7', 'JS 42']]) {
        const left = source.filter({ hasText: code });
        const right = output.filter({ hasText: value.replace(' ', '  ') });
        await expect(right).toBeVisible();
        await expect.poll(async () => (await left.boundingBox()).y - (await right.boundingBox()).y).toBeCloseTo(0, 1);
    }
});

test('resizing after scrolling to the end keeps mixed results aligned', async ({ page }) => {
    await edit(page, '# [Python]\n' + '\n'.repeat(70) + 'print("x" * 300)\n# [JavaScript]\n6*7');
    await expect(page.locator('.output .cm-line').last()).toHaveText('JS 42');
    for (const height of [360, 720, 480]) {
        await page.setViewportSize({ width: 860, height });
        await page.locator('.output .cm-scroller').evaluate(el => el.scrollTop = el.scrollHeight);
        await expectAligned(page);
    }
});

test('sync hides only the source vertical bar and restores alignment', async ({ page }) => {
    await edit(page, '# [Python]' + '\n'.repeat(90) + '6*7');
    await expect(page.locator('.output .cm-line').last()).toHaveText('PY 42');
    const button = page.getByRole('checkbox', { name: 'Sync scrolling' });
    const left = page.locator('.source .cm-scroller');
    const right = page.locator('.output .cm-scroller');
    const gutter = pane => pane.evaluate(el => el.offsetWidth - el.clientWidth);
    expect(await gutter(left)).toBe(0);
    expect(await gutter(right)).toBeGreaterThan(0);
    await button.click();
    expect(await gutter(left)).toBeGreaterThan(0);
    await right.evaluate(el => el.scrollTop = 0);
    await expect.poll(() => left.evaluate(el => el.scrollTop)).toBeGreaterThan(0);
    await button.click();
    await expectAligned(page);
});
