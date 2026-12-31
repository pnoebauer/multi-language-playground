import { test, expect } from '../../__tests__/fixtures.js';

async function showTwoPrints(page, expanded) {
    await page.evaluate(async open => {
        const { disclosures } = await import('/client/lib/disclosures.js');
        const { linkedLine } = await import('/client/lib/linkedLine.js');
        const { formatOutput } = await import('/client/lib/formatOutput.js');
        const events = [
            { line: 2, call: 4, text: 'Hello' },
            { line: 3, call: 4, text: 'Goodbye' },
        ];
        const source = 'def greet():\n    print("Hello")\n    print("Goodbye")\ngreet()';
        const results = { python: { stdout: JSON.stringify({ events }) } };
        const expandedLines = new Set(open ? [4] : []);
        const { text, groups } = formatOutput(source, results, 'call', expandedLines);
        window.editor(text, [linkedLine, disclosures(groups, expandedLines, () => {})]);
    }, expanded);
}

test('a collapsed call lists both print locations and one shared call location', async ({ page }) => {
    await showTwoPrints(page, false);

    await expect(page.getByRole('button', { name: 'Code line 2' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Code line 3' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Call line 4' })).toHaveCount(1);
});

test('expanding a call gives each print its own link back to the caller', async ({ page }) => {
    await showTwoPrints(page, true);

    await expect(page.getByRole('button', { name: 'Call line 4' })).toHaveCount(2);
    await expect(page.getByRole('button', { name: /Collapse 2 outputs/ })).toHaveAttribute('aria-expanded', 'true');
});
