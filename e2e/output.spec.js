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
