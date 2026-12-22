import { readFileSync } from 'node:fs';
import { platform } from 'node:os';
import { test, expect, edit } from './fixtures.js';

const mixed = readFileSync('examples/batch.txt', 'utf8').trimEnd();
const sections = mixed.split(/\n\n(?=# \[)/);
const python = sections.filter(section => section.startsWith('# [Python]'));
const javascript = sections.filter(section => section.startsWith('# [JavaScript]'));

test.use({ viewport: { width: 1440, height: 1100 } });

async function render(page, source, count) {
    await edit(page, source);
    await page.getByRole('heading').click();
    await expect(page.locator('.output .result-label')).toHaveCount(count);
    await expect(page.locator('.cm-run-error')).toHaveCount(0);
}

for (const [name, source, count] of [
    ['python', python.join('\n\n'), 3],
    ['javascript', javascript.join('\n\n'), 3],
    ['mixed', mixed, 6],
]) {
    test(name + ' visual snapshot', async ({ page, appURL }, info) => {
        await page.goto(appURL);
        await render(page, source, count);
        const lastLine = await page.locator('.source .cm-line').last().boundingBox();
        const clip = {
            x: 0, y: 0, width: page.viewportSize().width,
            height: Math.ceil(lastLine.y + 2 * lastLine.height),
        };
        const file = name + '.png';
        if (platform() === 'darwin') {
            await expect(page).toHaveScreenshot(file, { clip });
        } else {
            await page.screenshot({ path: info.outputPath(file), clip });
        }
    });
}

async function captureSection(page, section) {
    const start = mixed.slice(0, mixed.indexOf(section)).split('\n').length - 1;
    const end = start + section.split('\n').length - 1;
    const lines = page.locator('.source .cm-line');
    const first = await lines.nth(start).boundingBox();
    const last = await lines.nth(end).boundingBox();
    const clip = {
        x: 0, y: first.y, width: page.viewportSize().width,
        height: last.y + last.height - first.y,
    };
    return page.screenshot({ clip, caret: 'hide' });
}

for (const [name, selected] of [['python', python], ['javascript', javascript]]) {
    test(name + ' sections render identically alone and interleaved', async ({ page, appURL }) => {
        await page.goto(appURL);
        const solo = sections.map(section =>
            selected.includes(section) ? section : section.replace(/[^\n]+/g, ' ')
        ).join('\n\n');

        await render(page, solo, 3);
        const baseline = [];
        for (const section of selected) baseline.push(await captureSection(page, section));

        await render(page, mixed, 6);
        for (const [i, section] of selected.entries()) {
            const actual = await captureSection(page, section);
            expect(actual.equals(baseline[i]), name + ' section ' + (i + 1)).toBe(true);
        }
    });
}
