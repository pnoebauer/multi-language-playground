import { _electron as electron, expect } from '@playwright/test';
import { mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import process from 'node:process';

const home = mkdtempSync(join(tmpdir(), 'playground-electron-'));
const executablePath = resolve('dist-mac/Playground Evaluation.app/Contents/MacOS/Playground Evaluation');
async function run(check, args = []) {
    const app = await electron.launch({
        executablePath, args: ['--user-data-dir=' + home, ...args],
        env: { ...process.env, HOME: home, CFFIXED_USER_HOME: home },
        timeout: 12000,
    });
    try {
        const page = await app.firstWindow();
        page.on('pageerror', console.error);
        const command = label => app.evaluate(({ Menu }, label) => {
            const items = Menu.getApplicationMenu().items.flatMap(menu => menu.submenu.items);
            items.find(item => item.label === label).click();
        }, label);
        await expect(page.locator('.tabs')).toBeVisible();
        await check(page, command, app);
    } finally {
        await app.close();
    }
}

await run(async (page, command, app) => {
    const source = page.locator('.source .cm-content');
    const output = page.locator('.output .cm-content');
    await expect(source).toHaveText('');
    await source.click();
    await page.keyboard.insertText('6 * 7');
    await expect(output).toContainText('42');
    await app.evaluate(({ dialog }, home) => {
        const files = [home + '/demo.py', home + '/copy.py'];
        dialog.showSaveDialogSync = () => files.shift();
        dialog.showOpenDialogSync = () => [home + '/demo.py'];
    }, home);
    await command('Save');
    await command('Save As…');
    for (const file of ['demo.py', 'copy.py']) expect(readFileSync(join(home, file), 'utf8')).toBe('6 * 7');
    await command('Close Tab');
    await command('Open…');
    await expect(output).toContainText('42');
    await command('New Tab');
    await expect(source).toHaveText('');
    await source.click();
    await page.keyboard.insertText('# [JavaScript]\nconst double = x => x * 2; double(21)');
    await expect(output).toContainText('42');
    await command('Previous Tab');
    await expect(source).toHaveText('6 * 7');
    await command('Next Tab');
    await expect(source).toContainText('double(21)');
    await command('Zoom Out');
    expect(await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].webContents.getZoomFactor())).toBeLessThan(1);
    await command('Actual Size');
    console.log('PASS files, tabs, Python, JavaScript and zoom');
});
await run(async (page, command) => {
    await expect(page.locator('.source .cm-content')).toContainText('double(21)');
    await expect(page.locator('.tabs .current')).toContainText('●');
    await command('Previous Tab');
    await expect(page.locator('.source .cm-content')).toHaveText('6 * 7');
    await page.keyboard.press('Control+Minus');
    await expect(page.locator('.source .cm-content')).toContainText('double(21)');
    await page.keyboard.press('Control+Shift+Minus');
    await expect(page.locator('.source .cm-content')).toHaveText('6 * 7');
    console.log('PASS cross-file navigation');
    console.log('PASS saved file, draft and active tab recovery');
});
await run(async (page, command) => {
    const summaries = page.locator('.output-summary');
    const details = page.locator('.output .output-details > div');
    for (const [mode, groups] of [['line', 2], ['call', 4]]) {
        await page.getByRole('combobox').selectOption(mode);
        await expect(summaries).toHaveCount(groups);
        await page.locator('.group-action').click();
        await expect(details).toHaveCount(14 - groups);
        await page.locator('.group-action').click();
        await expect(details).toHaveCount(0);
    }
    await command('New Tab');
    const editor = page.locator('.source .cm-content');
    await editor.click();
    await page.keyboard.insertText('# [Python]\nimport sys\nsys.stdout.write("hi")\n# [JavaScript]\n6 * 7');
    const output = page.locator('.output .cm-content');
    await expect(output).toContainText('hi');
    await expect(output).toContainText('42');
    await command('New Tab');
    await editor.click();
    await page.keyboard.insertText(readFileSync('examples/running-total.playground', 'utf8'));
    await expect(output.locator('.result-label')).toHaveCount(9, { timeout: 20000 });
    for (const label of ['PY', 'JS', 'C++']) {
        await expect(output).toContainText(label + ' 7');
    }
    console.log('PASS running totals in all three languages');
    console.log('PASS examples, source and call grouping, expand and collapse');
}, ['--examples']);
