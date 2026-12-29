import { test, expect } from './fixtures.js';

test.use({ viewport: { width: 1440, height: 2200 } });
const traversals = [
    [0, [[0,0], [1,1], [2,1]]],
    [3, [[3,0], [0,1], [1,2], [2,2]]],
    [4, [[4,0], [3,1], [1,1], [0,2], [2,2]]],
    [5, [[5,0], [4,1], [6,1], [3,2], [1,2], [0,3], [2,3]]],
];

for (const mode of ['line', 'call']) {
    test('cyclic graph visits and source links by ' + mode, async ({ page, appURL }) => {
        await page.goto(appURL + '?examples=graph');
        await page.getByRole('combobox').selectOption(mode);
        await page.getByRole('button', { name: 'Expand all results' }).click();
        const source = await page.locator('.source .cm-line').allTextContents();
        for (const [lang, statement] of [['python', 'print('], ['javascript', 'console.log(']]) {
            const producer = source.findIndex(line => line.includes(statement)) + 1;
            const visits = page.locator('.output [data-source="' + producer + '"]');
            const expected = traversals.flatMap(([start, nodes]) =>
                nodes.map(([node, depth]) => start + ' → ' + node + '  depth ' + depth));
            const label = page.locator('.result-label.' + lang).first();
            await expect(label).toHaveText(lang === 'python' ? 'PY' : 'JS');
            const offset = await label.evaluate(el =>
                el.closest('.cm-line').getBoundingClientRect().top - el.getBoundingClientRect().top);
            expect(offset).toBeGreaterThan(0);
            await expect(visits).toHaveText(expected);
            for (const [start, nodes] of traversals) {
                const call = 'bfs(' + start + ')' + (lang === 'javascript' ? ';' : '');
                const line = source.indexOf(call) + 1;
                const length = page.locator('.output [data-source="' + line + '"]');
                await expect(length).toHaveText(String(nodes.length));
                if (mode === 'line') {
                    const ref = page.locator('[data-reference="Code line ' + producer + ' · Call line ' + line + '"]');
                    await expect(ref).toHaveCount(1);
                    const height = await ref.evaluate(el => {
                        const guide = getComputedStyle(el.querySelector('.line-links'));
                        return parseFloat(guide.height) / parseFloat(getComputedStyle(el).lineHeight);
                    });
                    expect(height).toBeCloseTo(nodes.length);
                }
            }
            await visits.last().click();
            await expect(page.locator('.source .cm-activeLine')).toContainText(statement);
        }
    });
}

test('the last JavaScript visit still links back after scrolling past Python', async ({ page, appURL }) => {
    await page.setViewportSize({ width: 1100, height: 440 });
    await page.goto(appURL + '?examples=graph');
    await page.getByRole('button', { name: 'Expand all results' }).click();
    await page.locator('.output .cm-scroller').evaluate(el => el.scrollTop = el.scrollHeight);
    const last = page.locator('.output-details [data-source]').last();
    await expect(last).toHaveText('5 → 2  depth 3');
    await last.click();
    await expect(page.locator('.source .cm-activeLine')).toContainText('console.log');
    await expect(page.locator('.source .cm-activeLine')).toBeInViewport();
});
