import { test, expect, edit } from './fixtures.js';

test.beforeEach(async ({ page, appURL }) => {
    await page.goto(appURL);
});

const functions = {
    Python: 'def someFct(x):\n    return x * 2',
    JavaScript: 'function someFct(value) { return value * 3; }',
};

for (const language of Object.keys(functions)) {
    const python = language === 'Python';
    const other = python ? 'JavaScript' : 'Python';
    const earlier = `# [${language}]
${functions[language]}
# [${other}]
${functions[other]}
# [${language}]
`;

    test(language + ' completes the correct earlier function and displays its signature', async ({ page }) => {
        await edit(page, earlier);
        await page.keyboard.type('someF');
        const option = page.getByRole('option').filter({ hasText: 'someFct' });
        await expect(option).toHaveCount(1);
        await expect(option).toContainText(python ? '(x)' : '(value)');
        await expect(option).toContainText('line 2');
        await page.keyboard.press('Tab');
        await expect(page.locator('.source .cm-line').last()).toHaveText('someFct');
        await page.keyboard.insertText('(21)');
        await expect(page.locator('.output .cm-line').last()).toHaveText(python ? 'PY 42' : 'JS 63');
    });
}

for (const [lang, declaration, receiver] of [
    ['JavaScript', 'class TestClass { greet() { return "hello"; } }', 'new TestClass(4)'],
    ['Python', 'class TestClass:\n    def greet(self): return "hello"\nobj = TestClass()', 'obj'],
]) {
    test(lang + ' offers the method on the correct instance across sections', async ({ page }) => {
        await edit(page, `# [${lang}]\n${declaration}\n# [${lang}]\n${receiver}`);
        await page.keyboard.type('.gr');
        const options = page.getByRole('option');
        await expect(options).toHaveCount(1);
        await expect(options).toContainText('greet');
        await expect(options).toContainText('method');
        await page.keyboard.press('Tab');
        await page.keyboard.insertText('()');
        await expect(page.locator('.output .cm-line').last()).toContainText('hello');
    });
}

test('a previous Python variable is visible without leaking JavaScript or function locals', async ({ page }) => {
    await edit(page, `# [Python]
sharedTotal = 42
def calculate():
    sharedPrivate = 123
# [JavaScript]
const sharedOther = 0;
# [Python]
`);
    await page.keyboard.type('shared');
    const options = page.getByRole('option');
    await expect(options).toHaveCount(1);
    await expect(options).toContainText('sharedTotal');
    await expect(options).toContainText('variable');
});

test('JavaScript instance suggestions include fields assigned in the constructor', async ({ page }) => {
    await edit(page, '# [JavaScript]\nclass TestClass { constructor(x) { this.value = x; } }\nconst item = new TestClass(4);\nitem');
    await page.keyboard.type('.val');
    await expect(page.getByRole('option')).toContainText('value');
    await page.keyboard.press('Tab');
    await expect(page.locator('.output .cm-line').last()).toHaveText('JS 4');
});

test('console only offers methods available in the JavaScript runner', async ({ page }) => {
    await edit(page, '# [JavaScript]\nconsole');
    await page.keyboard.press('.');
    await expect(page.getByRole('option')).toHaveCount(4);
    const methods = await page.getByRole('option').allTextContents();
    expect(methods.sort()).toEqual(['error', 'info', 'log', 'warn']);
});
