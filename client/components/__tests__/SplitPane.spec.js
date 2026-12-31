import { test, expect } from '../../__tests__/fixtures.js';

test('keyboard resizing keeps the editor usable at the narrowest split', async ({ page }) => {
    await page.evaluate(async () => {
        const { SplitPane } = await import('/client/components/SplitPane.jsx');
        window.mount(SplitPane, { left: 'Code', right: 'Results', initialWidth: 16 });
    });
    const divider = page.getByRole('separator');

    await divider.press('ArrowLeft');
    await divider.press('ArrowLeft');
    await expect(divider).toHaveAttribute('aria-valuenow', '15');

    await divider.press('ArrowRight');
    await expect(divider).toHaveAttribute('aria-valuenow', '16');
});
