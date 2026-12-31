import { test, expect } from '../../__tests__/fixtures.js';

async function showToolbar(page, props) {
    await page.evaluate(async options => {
        const { Toolbar } = await import('/client/components/Toolbar.jsx');
        window.mount(Toolbar, options);
    }, props);
}

test('expansion is unavailable when every line has only one result', async ({ page }) => {
    await showToolbar(page, { canExpand: false });
    await expect(page.getByRole('button', { name: 'Expand all results' })).toBeDisabled();
});

test('once every group is open the toolbar offers to collapse them', async ({ page }) => {
    await showToolbar(page, { canExpand: true, allExpanded: true });
    await expect(page.getByRole('button', { name: 'Collapse all results' })).toBeEnabled();
});
