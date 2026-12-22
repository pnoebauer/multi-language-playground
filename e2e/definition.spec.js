import { test, expect, edit } from './fixtures.js';

for (const [language, line] of [['Python', 2], ['JavaScript', 5]]) {
    test('Command-click finds the earlier ' + language + ' definition across sections', async ({ page, appURL }) => {
        await page.goto(appURL);
        await edit(page, `# [Python]
def greet():
    print("hello")
# [JavaScript]
const greet = () => console.log("hi");
# [${language}]
greet()`);
        const rows = page.locator('.source .cm-line');
        await rows.last().getByText('greet', { exact: true }).click({ modifiers: ['Meta'] });
        await expect(rows.nth(line - 1)).toHaveClass(/cm-activeLine/);
        await expect.poll(() => page.evaluate(() => window.getSelection().toString())).toBe('greet');
    });
}
