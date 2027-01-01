import { test, expect, edit } from './fixtures.js';

const wrappers = `# [Python]
def decorate(fn):
    def wrapped():
        print('******')
        fn()
        print('******---')
    return wrapped

@decorate
def greet():
    print('hello')
greet()

# [JavaScript]
function decorate(fn) {
  return function wrapped() {
    console.log('******');
    fn();
    console.log('******---');
  };
}
const greet = decorate(() => console.log('hello'));
greet();
# [Python]
greet()`;

test('switching views preserves wrapper call order without a second run', async ({ page, appURL }) => {
    await page.goto(appURL);
    const rows = page.locator('.output .cm-line');
    const toggle = page.getByRole('combobox', { name: 'Output by' });
    await edit(page, wrappers);
    await expect(rows.nth(10)).toHaveText('PY hello · hello');
    let requests = 0;
    page.on('request', request => { if (request.url().endsWith('/run')) requests++; });
    await toggle.selectOption('call');
    for (const [index, code] of wrappers.split('\n').entries()) {
        if (!code.startsWith('greet()')) continue;
        const lang = code.endsWith(';') ? 'JS' : 'PY';
        await expect(rows.nth(index)).toHaveText(lang + ' ****** · hello · ******---');
    }
    await expect(rows.nth(10)).toBeEmpty();
    await toggle.selectOption('line');
    await expect(rows.nth(3)).toHaveText('PY ****** · ******');
    await expect(rows.nth(10)).toHaveText('PY hello · hello');
    expect(requests).toBe(0);
});

test('restoring matched lines realigns a scrolled editor', async ({ page, appURL }) => {
    await page.goto(appURL);
    await edit(page, '# [Python]\n' + '\n'.repeat(72) + 'print("x" * 300)\n6*7');
    const toggle = page.getByRole('combobox');
    const result = page.locator('.output .cm-line').last();
    await expect(result).toHaveText('PY 42');
    await toggle.selectOption('call');
    await expect(result).toBeInViewport();
    await toggle.selectOption('line');
    await expect(result).toHaveText('PY 42');
    const source = page.locator('.source .cm-line').last();
    await expect(source).toBeInViewport();
    await expect.poll(async () => (await result.boundingBox()).y - (await source.boundingBox()).y).toBeCloseTo(0, 1);
});

for (const [mode, language, sourceText, value] of [
    ['line', 'PY', "print('hello')", 'PY hello · hello'],
    ['line', 'JS', "const greet = decorate(() => console.log('hello'));", 'JS hello'],
    ['call', 'PY', 'greet()', 'PY ****** · hello · ******---'],
    ['call', 'JS', 'greet();', 'JS ****** · hello · ******---'],
]) {
    test(language + ' links results both ways by ' + mode, async ({ page, appURL }) => {
        await page.goto(appURL);
        await edit(page, wrappers);
        await page.getByRole('combobox').selectOption(mode);
        const index = wrappers.split('\n').findLastIndex(line => line.trim() === sourceText);
        const left = page.locator('.source .cm-line');
        const right = page.locator('.output .cm-line');
        await expect(right.nth(index)).toHaveText(value);
        await left.nth(index).click();
        await expect(page.locator('.output .linked-line')).toHaveText(value);
        await expect(page.locator('.source .cm-content')).toBeFocused();
        await left.first().click();
        await expect(page.locator('.linked-line')).toHaveCount(0);
        await right.nth(index).locator('.result-label').click({ position: { x: 4, y: 6 } });
        await expect(left.nth(index)).toHaveClass(/linked-line/);
        await expect(page.locator('.output .cm-content')).toBeFocused();
    });
}

test('keyboard navigation follows results and clears when a result disappears', async ({ page, appURL }) => {
    await page.goto(appURL);
    await edit(page, '# [Python]\n3*4\n6*7');
    const linked = page.locator('.output .linked-line');
    await expect(linked).toHaveText('PY 42');
    await page.keyboard.press('ArrowUp');
    await expect(linked).toHaveText('PY 12');
    await page.keyboard.press('ControlOrMeta+/');
    await expect(page.locator('.output .cm-line').last()).toHaveText('PY 42');
    await expect(page.locator('.linked-line')).toHaveCount(0);
});

for (const synced of [true, false]) {
    test('loop outputs stay aligned through expansion with sync ' + synced, async ({ page, appURL }) => {
        await page.goto(appURL);
        await page.setViewportSize({ width: 1100, height: 440 });
        if (!synced) await page.getByRole('checkbox', { name: 'Sync scrolling' }).click();
        await edit(page, '\n'.repeat(60) + `for i in range(3):
    print(i)
# [JavaScript]
for (let i = 0; i < 3; i++) console.log(i * 2);
6 * 7`);
        const right = page.locator('.output .cm-line').last();
        const left = page.locator('.source .cm-line').last();
        await expect(right).toHaveText('JS 42');
        const bottom = async () => {
            await page.locator('.cm-scroller').evaluateAll(nodes => nodes.forEach(el => el.scrollTop = el.scrollHeight));
            await expect.poll(async () => (await left.boundingBox()).y - (await right.boundingBox()).y).toBeCloseTo(0, 1);
        };
        await bottom();
        await page.getByRole('button', { name: 'Expand all results' }).click();
        await expect(page.locator('.output-details:not([aria-hidden]) > div')).toHaveText(['1', '2', '2', '4']);
        await expect(page.locator('.source .output-details')).toHaveCount(synced ? 2 : 0);
        await bottom();
        await page.getByRole('button', { name: /3 outputs/ }).first().click();
        await expect(page.locator('.output .output-details > div')).toHaveText(['2', '4']);
        await bottom();
        await page.getByRole('button', { name: /3 outputs/ }).last().click();
        await expect(page.locator('.output-details')).toHaveCount(0);
        await bottom();
    });
}

test('wrapper output identifies each print in execution order', async ({ page, appURL }) => {
    await page.goto(appURL);
    await edit(page, wrappers);
    await page.getByRole('combobox').selectOption('call');
    await page.getByRole('button', { name: 'Expand all results' }).click();
    for (const [call, before, greeting, after] of [[12, 4, 11, 6], [23, 17, 22, 19], [25, 4, 11, 6]]) {
        const rows = page.locator('.output .cm-line, .output-details > div').filter({
            has: page.getByRole('button', { name: 'Call line ' + call, exact: true }),
        });
        await expect(rows).toHaveCount(3);
        await expect(rows.first()).not.toHaveAttribute('title');
        await expect(rows.locator('[data-source]')).toHaveText(['******', 'hello', '******---']);
        for (const [index, line] of [before, greeting, after].entries()) {
            await expect(rows.nth(index).getByRole('button', { name: 'Code line ' + line, exact: true })).toBeVisible();
        }
    }
});

test('a multiline print preserves empty lines and stays open on rerun', async ({ page, appURL }) => {
    await page.goto(appURL);
    await edit(page, 'print("first\\n\\nlast")');
    await page.getByRole('button', { name: /3 lines/ }).click();
    const rows = page.locator('.output .output-details > div');
    await expect(rows).toHaveText(['', 'last']);
    await edit(page, 'print("first\\n\\nchanged")');
    await expect(rows).toHaveText(['', 'changed']);
});

test('a later exception is visible even before expansion', async ({ page, appURL }) => {
    await page.goto(appURL);
    await edit(page, 'print(1); 1/0');
    await page.keyboard.press('Enter');
    await page.getByRole('button', { name: /2 outputs · error/ }).click();
    await expect(page.locator('.output-details .cm-run-error')).toContainText('ZeroDivisionError');
});

test('typing keeps the toolbar stable while the runner is busy and after an error', async ({ page, appURL }) => {
    await page.setViewportSize({ width: 820, height: 500 });
    await page.goto(appURL);
    await edit(page, 'print(1); print(2)');
    const expand = page.getByRole('button', { name: 'Expand all results' });
    await expect(expand).toBeEnabled();
    const sync = page.getByRole('checkbox', { name: 'Sync scrolling' });
    const initial = await sync.boundingBox();
    const pending = Promise.withResolvers();
    await page.route('**/run', pending.resolve, { times: 1 });
    await page.keyboard.press('Backspace');
    const request = await pending.promise;
    await expect(expand).toBeEnabled();
    await expect(page.locator('.output .cm-line')).toHaveText('PY 1 · 2');
    await request.continue();
    await expect(expand).toBeDisabled();
    await expect(page.locator('.output .cm-line')).toBeEmpty();
    await page.keyboard.press('Enter');
    await expect(page.locator('.output .cm-line').first()).toContainText('SyntaxError');
    expect(await sync.boundingBox()).toEqual(initial);
});

for (const [lang, code, error] of [
    ['py', 'print("Error: sample"); 1/0', 'ZeroDivisionError'],
    ['js', 'console.log("Error: sample"); missing()', 'ReferenceError'],
]) {
    test(lang + ' reveals the error only after leaving the edited line', async ({ page, appURL }) => {
        await page.goto(appURL);
        await edit(page, '#%% ' + lang + '\n' + code);
        const row = page.locator('.output .cm-line').nth(1);
        await expect(row).toHaveText(lang.toUpperCase() + ' Error: sample');
        await page.keyboard.press('ArrowLeft');
        await expect(row).not.toContainText(error);
        await page.keyboard.press('ArrowUp');
        await expect(row).toContainText(error);
        await page.keyboard.press('ArrowDown');
        await expect(row).toContainText(error);
    });
}

test('a new line keeps expanded results visible throughout the run', async ({ page, appURL }) => {
    await page.goto(appURL);
    await edit(page, 'print(1); print(2)\n6*7');
    await page.getByRole('button', { name: 'Expand all results' }).click();
    const collapse = page.getByRole('button', { name: 'Collapse all results' });
    const details = page.locator('.output .output-details');
    await expect(details).toHaveText('2');
    await page.locator('.source .cm-line').last().click();
    await page.keyboard.press('End');
    const initial = await collapse.boundingBox();
    const pending = Promise.withResolvers();
    await page.route('**/run', pending.resolve, { times: 1 });
    await page.keyboard.press('Enter');
    const request = await pending.promise;
    await expect(collapse).toBeEnabled();
    await expect(details).toHaveText('2');
    expect(await collapse.boundingBox()).toEqual(initial);
    await request.continue();
    await page.keyboard.press('ArrowUp');
    await expect(details).toHaveText('2');
    await collapse.click();
    await expect(details).toHaveCount(0);
});

for (const [lang, caller, producer] of [['Python', 12, 11], ['JavaScript', 23, 22]]) {
    for (const open of [false, true]) {
        test(lang + ' follows the exact print in ' + (open ? 'expanded' : 'collapsed') + ' calls', async ({ page, appURL }) => {
            await page.goto(appURL);
            await edit(page, wrappers);
            await page.getByRole('combobox').selectOption('call');
            const row = page.locator('.output .cm-line').nth(caller - 1);
            if (open) await row.getByRole('button', { name: /Expand/ }).click();
            const hello = open ? page.locator('.output-details [data-source="' + producer + '"]') : row.getByText('hello', { exact: true });
            await hello.click();
            if (open) await expect(page.locator('.output .linked-line')).toHaveText('hello');
            await expect(page.locator('.source .cm-activeLine')).toHaveText(wrappers.split('\n')[producer - 1].trim());
            expect(await page.evaluate(() => window.getSelection().toString().trim())).toBe(wrappers.split('\n')[producer - 1].trim());
        });
    }
}

for (const [language, definition, call] of [
    ['Python', 'def greet():\n    for name in ["Ada", "Lin"]:\n        print(name)', 'greet()'],
    ['JavaScript', 'function greet() {\n    for (const name of ["Ada","Lin"])\n        console.log(name);\n}', 'greet();'],
]) {
    test(language + ' groups consecutive iterations by caller', async ({ page, appURL }) => {
        await page.goto(appURL);
        const first = definition.split('\n').length + 2;
        await edit(page, ['# [' + language + ']', definition, call, '6 * 7', '', call].join('\n'));
        await page.getByRole('button', { name: 'Expand all results' }).click();
        await expect(page.locator('.output .output-details > div')).toHaveText(['Lin', 'Ada', 'Lin']);
        const callers = page.getByRole('button', { name: /^Call line / });
        await expect(callers).toHaveCount(2);
        await expect(callers.first()).toHaveAccessibleName('Call line ' + first);
        await expect(callers.last()).toHaveAccessibleName('Call line ' + (first + 3));
        await callers.last().click();
        await expect(page.locator('.source .cm-line').nth(first + 2)).toHaveClass(/linked-line/);
        const producers = page.getByRole('button', { name: 'Code line 4', exact: true });
        await expect(producers).toHaveCount(2);
        await producers.last().click();
        await expect(page.locator('.source .cm-activeLine')).toHaveText(definition.split('\n')[2].trim());
    });
}

for (const sync of [true, false]) {
    test('unequal caller groups keep the last label and following rows aligned, sync ' + sync, async ({ page, appURL }) => {
        await page.goto(appURL);
        if (!sync) await page.getByRole('checkbox', { name: 'Sync scrolling' }).uncheck();
        await edit(page, `def show(n):
    for i in range(n):
        print(i)
show(2)
show(3)
show(1)
6*7`);
        await page.getByRole('button', { name: 'Expand all results' }).click();
        const callers = page.getByRole('button', { name: /^Call line / });
        await expect(callers).toHaveCount(3);
        await expect(callers.last()).toHaveAccessibleName('Call line 6');
        await expect(page.getByRole('button', { name: 'Code line 3', exact: true })).toHaveCount(3);
        const values = page.locator('.output [data-source]');
        await expect(values).toHaveText(['0','1','0','1','2','0','42']);
        const boxes = await page.evaluate(() => Array.from(document.querySelectorAll('.output [data-source]'), node => {
            const range = document.createRange();
            range.selectNodeContents(node);
            return range.getBoundingClientRect().toJSON();
        }));
        for (const box of boxes) expect(box.x).toBeCloseTo(boxes[0].x, 1);
        const step = boxes[1].y - boxes[0].y;
        for (const index of [2, 5]) expect(boxes[index].y - boxes[index-1].y).toBeCloseTo(step * 1.5, 1);
        const source = page.locator('.source .cm-line').last();
        const result = page.locator('.output .cm-line').last();
        if (!sync) {
            await expect(page.locator('.source .output-details')).toHaveCount(0);
            expect((await result.boundingBox()).y).toBeGreaterThan((await source.boundingBox()).y);
            await page.getByRole('checkbox', { name: 'Sync scrolling' }).check();
        }
        await expect.poll(async () => (await result.boundingBox()).y - (await source.boundingBox()).y).toBeCloseTo(0, 1);
    });
}

for (const [language, loop] of [
    ['Python', 'for i in range(1, 10):\n    print([i, "item", True])'],
    ['JavaScript', 'for (let i = 1; i < 10; i++) {\n    console.log([i, "item", true]);\n}'],
]) {
    test(language + ' highlights every expanded value like the first', async ({ page, appURL }) => {
        await page.goto(appURL);
        await edit(page, '# [' + language + ']\n' + loop);
        await page.getByRole('button', { name: 'Expand all results' }).click();
        const output = page.locator('.output');
        await expect(output.locator('.result-string')).toHaveCount(9);
        await expect(output.locator('.result-literal')).toHaveCount(18);
        for (const selector of ['.result-string', '.result-literal']) {
            const colours = await page.evaluate(css => Array.from(
                document.querySelectorAll('.output ' + css), node => getComputedStyle(node).color
            ), selector);
            expect(new Set(colours).size).toBe(1);
        }
    });
}

for (const mode of ['line', 'call']) {
    test('direct loops show one line indicator per expanded group in ' + mode + ' mode', async ({ page, appURL }) => {
        await page.goto(appURL);
        await page.getByRole('combobox').selectOption(mode);
        await edit(page, `# [Python]
for i in range(3):
    print(i)

# [JavaScript]
for (let i = 1; i < 10; i++) {
    console.log(i);
}`);
        await page.getByRole('button', { name: 'Expand all results' }).click();
        for (const [line, count] of [[3, 3], [7, 9]]) {
            const indicator = page.getByRole('button', { name: 'Code line ' + line, exact: true });
            await expect(indicator).toHaveCount(1);
            const rows = await indicator.evaluate(node => {
                const guide = getComputedStyle(node.parentElement);
                return parseFloat(guide.height) / parseFloat(guide.lineHeight);
            });
            expect(rows).toBeCloseTo(count);
        }
    });
}

for (const mode of ['line', 'call']) {
    for (const language of ['Python', 'JavaScript']) {
        test(language + ' keeps the clicked iteration highlighted in ' + mode, async ({ page, appURL }) => {
            const python = language === 'Python';
            const loop = python ? 'for i in range(1, 10):\n    print(i)' :
                'for (let i = 1; i < 10; i++) {\n    console.log(i);\n}';
            await page.goto(appURL);
            await edit(page, '# [' + language + ']\n' + loop + '\n6 * 7');
            await page.getByRole('combobox').selectOption(mode);
            await page.getByRole('button', { name: 'Expand all results' }).click();
            const values = page.locator('.output [data-source="3"]');
            const selected = page.locator('.output .linked-line');
            for (const i of [5, 9, 1, 2]) {
                await values.nth(i - 1).click();
                await expect(selected).toHaveCount(1);
                await expect(selected).toHaveText(i === 1 ? /1$/ : String(i));
                await expect(page.locator('.source .cm-activeLine')).toHaveText(loop.split('\n')[1].trim());
            }
            await page.keyboard.press('ArrowLeft');
            await page.keyboard.press('ArrowUp');
            await expect(selected).toHaveCount(0);
        });
    }
}

const separatedCalls = `# [Python]
def greet(name):
    print("Hi", name)

6 * 7
greet("Ada")

# [JavaScript]
function greet(name) {
    console.log("Hi", name);
}

6 * 7
greet("Lin");`;

for (const mode of ['line', 'call']) {
    test('jump to either the producer or caller in ' + mode, async ({ page, appURL }) => {
        await page.goto(appURL);
        await edit(page, separatedCalls);
        await page.getByRole('combobox').selectOption(mode);
        for (const line of [6, 3, 14, 10]) {
            const prefix = [6, 14].includes(line) ? 'Call line ' : 'Code line ';
            await page.getByRole('button', { name: prefix + line, exact: true }).click({
                position: { x: 3, y: 6 },
            });
            await expect(page.locator('.source .cm-line').nth(line - 1)).toHaveClass(/linked-line/);
        }
    });

    test('single results identify their code and align in ' + mode, async ({ page, appURL }) => {
        await page.goto(appURL);
        await edit(page, separatedCalls);
        await page.getByRole('combobox').selectOption(mode);
        const rows = page.locator('.output .cm-line').filter({ has: page.getByRole('button', { name: /^Code line / }) });
        await expect(rows).toHaveCount(4);
        for (const [code, call, value] of [[3, 6, 'Hi Ada'], [5, 5, '42'], [10, 14, 'Hi Lin'], [13, 13, '42']]) {
            const result = rows.filter({ has: page.getByRole('button', { name: 'Code line ' + code, exact: true }) });
            const caller = result.getByRole('button', { name: /^Call line / });
            if (code === call) await expect(caller).toHaveCount(0);
            else await expect(caller).toHaveAccessibleName('Call line ' + call);
            await expect(result).toContainText(value);
            const source = page.locator('.source .cm-line').nth((mode === 'line' ? code : call) - 1);
            await expect.poll(async () => (await result.boundingBox()).y - (await source.boundingBox()).y).toBeCloseTo(0, 1);
        }
    });
}

test('the global disclosure reflects partially expanded results', async ({ page, appURL }) => {
    await page.goto(appURL);
    await edit(page, 'print(1); print(2)\nprint(3); print(4)');
    const all = page.getByRole('button', { name: 'Expand all results' });
    await page.getByRole('button', { name: 'Expand 2 outputs on line 1' }).click();
    const initial = await all.boundingBox();
    await all.click();
    await expect(page.locator('.output .output-details')).toHaveCount(2);
    const collapse = page.getByRole('button', { name: 'Collapse all results' });
    expect(await collapse.boundingBox()).toEqual(initial);
    await collapse.click();
    await expect(page.locator('.output .output-details')).toHaveCount(0);
});

test('focused output hides its caret and still allows selection', async ({ page, appURL }) => {
    await page.goto(appURL);
    await edit(page, '6 * 7');
    const output = page.locator('.output .cm-content');
    await expect(output).toContainText('42');
    await output.click();
    await expect(output).toBeFocused();
    await expect(page.locator('.output .cm-cursor')).toBeHidden();
    await expect(output).toHaveCSS('caret-color', 'rgba(0, 0, 0, 0)');
    await page.keyboard.press('ControlOrMeta+a');
    expect(await page.evaluate(() => window.getSelection().toString())).toContain('42');
});

test('references align within an expanded call without shifting other results', async ({ page, appURL }) => {
    await page.goto(appURL);
    await edit(page, `def greet(name):
    print("Hello", name)
    print("Goodbye", name)
greet("Ada")
6 * 7`);
    await page.getByRole('combobox').selectOption('call');
    const last = page.locator('.line-links').last();
    await expect(last).toBeVisible();
    const before = (await last.boundingBox()).x;
    await page.getByRole('button', { name: 'Expand all results' }).click();
    const links = page.locator('.line-links');
    await expect(links).toHaveCount(3);
    await expect.poll(() => links.evaluateAll(nodes => {
        const [first, second, last] = nodes.map(node => node.getBoundingClientRect().x);
        return [first === second, last];
    })).toEqual([true, before]);
});

for (const [language, print, fail] of [
    ['Python', 'print("Error: sample")', 'class OutOfStock(Exception): pass\nraise OutOfStock("empty")'],
    ['JavaScript', 'console.log("Error: sample");', 'throw Object.assign(new Error("empty"), {name: "OutOfStock"});'],
]) {
    test(language + ' distinguishes printed error messages from custom exceptions', async ({ page, appURL }) => {
        await page.goto(appURL);
        await edit(page, ['# [' + language + ']', print, fail, '6 * 7'].join('\n'));

        const results = page.locator('.output .cm-line');
        await expect(results.last()).toContainText('42');
        await expect(results.nth(1)).toContainText('Error: sample');
        await expect(results.nth(1)).not.toHaveClass(/cm-run-error/);
        await expect(results.filter({ hasText: 'OutOfStock: empty' })).toHaveClass(/cm-run-error/);
    });
}

for (const [language, first, slow, ok, failed] of [
    ['JavaScript', '6 * 7', 'setInterval(() => {}, 1000);', 'PY', 'JS'],
    ['Python', '# [JavaScript]\n6 * 7;', 'import time; time.sleep(5)', 'JS', 'PY'],
]) {
    test(language + ' timeout stays with its own section in both output modes', async ({ page, appURL }) => {
        await page.goto(appURL);
        const lines = [first, '# [' + language + ']', '', slow].join('\n');
        await edit(page, lines);
        const rows = page.locator('.output .cm-line');
        const success = rows.nth(first.split('\n').length - 1);
        const timeout = rows.last();
        for (const mode of ['line', 'call']) {
            await page.getByRole('combobox').selectOption(mode);
            await expect(timeout).toContainText(failed + ' Error: execution exceeded');
            await expect(success).toHaveText(ok + ' 42');
            await timeout.getByRole('button', { name: 'Code line ' + lines.split('\n').length }).click();
            await expect(page.locator('.source .cm-activeLine')).toHaveText(slow);
        }
    });
}

for (const [language, log] of [['Python', 'print'], ['JavaScript', 'console.log']]) {
    test(language + ' references clear wide text and align after expansion', async ({ page, appURL }) => {
        await page.goto(appURL);
        await edit(page, `# [${language}]
${log}("é"); ${log}("東京東京東京東京東京東京")`);
        const output = page.locator('.output');
        const values = output.locator('[data-source]');
        const gap = () => output.evaluate(panel => {
            const link = panel.querySelector('.line-links');
            const last = [...panel.querySelectorAll('[data-source]')].at(-1);
            return link.getBoundingClientRect().left - last.getBoundingClientRect().right;
        });

        await expect(values).toHaveCount(2);
        await expect.poll(gap).toBeGreaterThan(0);

        await page.getByRole('button', { name: 'Expand all results' }).click();
        await expect(output.locator('.output-details')).toBeVisible();
        await expect.poll(gap).toBeGreaterThan(0);
    });
}
