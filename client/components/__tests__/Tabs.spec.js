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

test('editing a draft leaves the tab strip where the user scrolled it', async ({ page }) => {
    await page.evaluate(async () => {
        const { Tabs } = await import('/client/components/Tabs.jsx');
        const tabs = Array.from({ length: 20 }, (_, id) => ({ id, name: 'Document ' + id }));
        const session = { active: 0, tabs };
        window.mount(Tabs, { session, dirty: false });
        window.markDirty = () => window.rerender({ session, dirty: true });
    });

    const strip = page.getByRole('navigation');
    await strip.evaluate(element => { element.scrollLeft = 200; });
    await page.evaluate(() => window.markDirty());

    await expect(page.getByRole('button', { name: 'Document 0 ●' })).toBeAttached();
    await expect(strip).toHaveJSProperty('scrollLeft', 200);
});
