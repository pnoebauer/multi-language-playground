import { test, expect, edit } from './fixtures.js';

test.beforeEach(async ({ page, appURL }) => {
    await page.goto(appURL);
});

test('Enter indents a Python function body', async ({ page }) => {
    await edit(page, '#%% py\ndef someFct(x):');
    await page.keyboard.press('Enter');
    await page.keyboard.insertText('return x * 2');
    await expect(page.locator('.source .cm-line').last()).toHaveText(/^ {4}return x \* 2$/);
});

test('section commands keep the visible line in place', async ({ page }) => {
    await edit(page, '#%% py' + '\n'.repeat(49) + '6*7' + '\n'.repeat(35));
    const line = page.locator('.source .cm-line').filter({ hasText: '6*7' });
    await line.click();
    const pane = page.locator('.source .cm-scroller');
    const top = await pane.evaluate(el => el.scrollTop);
    expect(top).toBeGreaterThan(0);
    for (const digit of [2, 1, 1, 2]) {
        await page.keyboard.press('ControlOrMeta+Alt+Digit' + digit);
        await expect(line).toHaveText(digit === 2 ? '# [JavaScript] 6*7' : /^(# \[Python\] )?6\*7$/);
        await expect(line).toBeInViewport();
        expect(await pane.evaluate(el => el.scrollTop)).toBeCloseTo(top, 0);
    }
});

test('Enter indents nested Python after a language switch', async ({ page }) => {
    await edit(page, '#%% js\n1+2\n# [Python]\ndef f(x):\n    if x:');
    await page.keyboard.press('Enter');
    await page.keyboard.insertText('return x');
    await expect(page.locator('.source .cm-line').last()).toHaveText(/^ {8}return x$/);
});

for (const [language, prefix, expected] of [
    ['Python', 'prin', 'print'],
    ['JavaScript', 'cons', 'console'],
]) {
    test(language + ' suggests completions and accepts Tab', async ({ page }) => {
        await edit(page, '# [' + language + ']\n');
        await page.keyboard.type(prefix);
        await expect(page.getByRole('listbox').getByRole('option').first().locator('.cm-completionLabel')).toHaveText(expected);
        await page.keyboard.press('Tab');
        await expect(page.locator('.source .cm-line').last()).toHaveText(expected);
    });
}

for (const [key, header, other] of [[1, 'Python', 'js'], [2, 'JavaScript', 'py']]) {
    test(header + ' shortcut switches, removes and restores markers', async ({ page }) => {
        const toggle = () => page.keyboard.press('ControlOrMeta+Alt+Digit' + key);
        const rows = page.locator('.source .cm-line');
        await edit(page, '#%% ' + other + '\n1+2');
        await page.keyboard.press('ArrowUp');
        await toggle();
        await expect(rows).toHaveText(['# [' + header + ']', '1+2']);
        await toggle();
        await expect(rows).toHaveText(['', '1+2']);
        await toggle();
        await expect(rows).toHaveText(['# [' + header + ']', '1+2']);
        await page.keyboard.press('ControlOrMeta+z');
        await expect(rows).toHaveText(['', '1+2']);
    });
}

test('toggle on the marker itself preserves the line below', async ({ page }) => {
    await edit(page, '#%% py\n1*2');
    await page.keyboard.press('ArrowUp');
    await page.keyboard.press('ControlOrMeta+Alt+Digit2');
    await expect(page.locator('.source .cm-line')).toHaveText(['# [JavaScript]', '1*2']);
    await page.keyboard.press('ControlOrMeta+Alt+Digit2');
    await expect(page.locator('.source .cm-line')).toHaveText(['', '1*2']);
});

test('Enter indents before an existing Python statement', async ({ page }) => {
    await edit(page, '# [Python]\ndef f(x):\nprint(f(2))');
    await page.keyboard.press('ArrowUp');
    await page.keyboard.press('End');
    await page.keyboard.press('Enter');
    await page.keyboard.insertText('return x*2');
    await expect(page.locator('.source .cm-line').nth(2)).toHaveText(/^ {4}return x\*2$/);
    await expect(page.locator('.output .cm-line').last()).toHaveText('PY 4');
});

test('Tab accepts a local function suggestion', async ({ page }) => {
    await edit(page, '# [Python]\ndef someFct(x):\n    return x*2\n');
    await page.keyboard.type('someF');
    await expect(page.getByRole('listbox').getByRole('option', { name: 'someFct' })).toBeVisible();
    await page.keyboard.press('Tab');
    await expect(page.locator('.source .cm-line').last()).toHaveText('someFct');
});

test('Ctrl+Space opens suggestions and Escape leaves Tab available for indentation', async ({ page }) => {
    await edit(page, '# [Python]\n');
    await page.keyboard.press('Control+Space');
    await expect(page.getByRole('listbox')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.getByRole('listbox')).toHaveCount(0);
    await page.keyboard.press('Tab');
    await expect(page.locator('.source .cm-line').last()).toHaveText(/^ {4}$/);
});

test('JavaScript still closes braces and indents the function body', async ({ page }) => {
    await edit(page, '# [JavaScript]\nfunction twice(x) ');
    await page.keyboard.type('{');
    await expect(page.locator('.source .cm-line').last()).toHaveText('function twice(x) {}');
    await page.keyboard.press('Enter');
    await page.keyboard.insertText('return x * 2;');
    await expect(page.locator('.source .cm-line').nth(2)).toHaveText(/^ {4}return x \* 2;$/);
    await expect(page.locator('.source .cm-line').last()).toHaveText('}');
});

for (const [language, indent] of [['Python', '    '], ['JavaScript', '  ']]) {
    test(language + ' guides follow nesting and stop at the outer return', async ({ page }) => {
        const code = language === 'Python'
            ? ['def outer():', 'def inner():', 'return 42', 'return inner', 'outer()()']
            : ['function outer() {', 'function inner() {', 'return 42;', '} return inner;', '} outer()();'];
        const rows = code.map((line, i) => indent.repeat([0, 1, 2, 1, 0][i]) + line);
        await edit(page, ['# [' + language + ']', ...rows].join('\n'));
        const counts = await page.locator('.source .cm-line').evaluateAll(lines =>
            lines.map(line => (getComputedStyle(line).backgroundImage.match(/linear-gradient/g) ?? []).length));
        expect(counts).toEqual([0, 0, 1, 2, 1, 0]);
    });
}

test('lint checks both languages on demand and clears stale diagnostics', async ({ page }) => {
    await edit(page, '# [Python]\nx = )\n# [JavaScript]\nconst n = ;\n42  ');
    const panel = page.locator('.cm-panel-lint');
    await expect(panel).toHaveCount(0);
    await page.keyboard.press('ControlOrMeta+Alt+f');
    await expect(panel).toContainText('Line 2');
    await expect(panel).toContainText('Line 4');
    await expect(panel).toContainText('Line 5 — Trailing whitespace');
    await page.keyboard.press('Escape');
    await edit(page, '# [Python]\nx = 2\n# [JavaScript]\nconst n = 2;');
    await expect(page.locator('.cm-lintRange')).toHaveCount(0);
    await page.keyboard.press('ControlOrMeta+Alt+f');
    await expect(panel).toContainText('No diagnostics');
});

test('Option Shift F formats mixed sections as one undoable edit', async ({ page }) => {
    const original = 'def double(x):\n  return x*2\n\n# [JavaScript]\nconst n=3+4\n# [Python]\ndouble( 2 )';
    await edit(page, original);
    const lines = page.locator('.source .cm-line');
    await page.keyboard.press('Alt+Shift+KeyF');
    await expect(lines).toHaveText(['def double(x):', /^ {4}return x \* 2$/, '', '# [JavaScript]', 'const n = 3 + 4;', '# [Python]', 'double(2)']);
    await page.keyboard.press('ControlOrMeta+z');
    expect(await lines.allTextContents()).toEqual(original.split('\n'));
});

test('Option Shift F consumes the Mac Ï key even on invalid input', async ({ page }) => {
    await edit(page, 'x = )');
    await page.locator('.source .cm-content').dispatchEvent('keydown', {
        key: 'Ï', code: 'KeyF', altKey: true, shiftKey: true, cancelable: true,
    });
    await expect(page.locator('.cm-panel-lint')).toContainText('Formatting failed');
    await expect(page.locator('.source .cm-line')).toHaveText('x = )');
});

for (const [name, code, depth] of [
    ['function', 'def f():\n    print(1)', 4],
    ['nested block', '# [JavaScript]\n1\n# [Python]\ndef f(x):\n    if x:\n        print(x)', 8],
    ['blank line', 'def f():\n    print(1)\n    ', 4],
]) {
    test('Enter keeps Python indentation after a ' + name, async ({ page }) => {
        await edit(page, code);
        await page.keyboard.press('Enter');
        await page.keyboard.insertText('x = 2');
        expect(await page.locator('.source .cm-line').last().textContent()).toBe(' '.repeat(depth) + 'x = 2');
    });
}
