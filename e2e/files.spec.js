import { test, expect } from './fixtures.js';

for (const [name, language, text, output] of [
    ['main.py', 'python', '# [JavaScript]\nprint(6*7)', 'PY 42'],
    ['main.js', 'javascript', 'const s = `\n# [Python]\n`;\n6*7;', 'JS 42'],
    ['main.cpp', 'python', 'int twice(int x) { return 2 * x; }\ntwice(21);', 'C++ 42'],
    ['mixed.playground', 'python', '# [JavaScript]\n6*7;', 'JS 42'],
]) {
    test(name + ' respects file type for execution and markers', async ({ page, appURL }) => {
        await page.addInitScript(tab => {
            window.webkit = { messageHandlers: { workspace: {
                postMessage({ action }) {
                    if (action === 'ready') window.showWorkspace({ active: 0, tabs: [tab] });
                },
            } } };
        }, { id: name, path: '/tmp/' + name, name, language, text });
        await page.goto(appURL);
        await expect(page.locator('.output .cm-line').last()).toHaveText(output);
        const lines = page.locator('.source .cm-line');
        await lines.last().click();
        for (const digit of [1, 2, 3]) {
            await page.keyboard.press('ControlOrMeta+Alt+Digit' + digit);
            if (name.endsWith('.playground')) {
                await expect(lines.last()).toHaveText(['# [Python] 6*7;', '# [JavaScript] 6*7;', '# [C++] 6*7;'][digit - 1]);
            } else {
                expect(await lines.allTextContents()).toEqual(text.split('\n'));
            }
        }
    });
}
