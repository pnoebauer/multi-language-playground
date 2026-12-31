import { test, expect } from '../../__tests__/fixtures.js';

test('saving the active tab clears its dot without hiding unsaved edits in another tab', async ({ page }) => {
    await page.evaluate(async () => {
        const { Tabs } = await import('/client/components/Tabs.jsx');
        const session = { active: 0, tabs: [
            { id: 'a', name: 'saved.py', dirty: true },
            { id: 'b', name: 'draft.js', dirty: true },
        ] };
        window.mount(Tabs, { session, dirty: false });
    });

    await expect(page.getByRole('button', { name: 'saved.py', exact: true })).toHaveAttribute('aria-pressed', 'true');
    await expect(page.getByRole('button', { name: 'draft.js ●' })).toBeVisible();
});
