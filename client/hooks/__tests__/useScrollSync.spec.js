import { test, expect } from '../../__tests__/fixtures.js';

test('resuming sync moves output to the source without reporting a user scroll', async ({ page }) => {
    await page.evaluate(async () => {
        const { useScrollSync } = await import('/client/hooks/useScrollSync.js');
        function pane(top) {
            const element = document.createElement('div');
            element.style.cssText = 'height: 100px; overflow: auto';
            element.append(document.createElement('div'));
            element.firstChild.style.height = '400px';
            document.body.append(element);
            element.scrollTop = top;
            return { current: { view: { scrollDOM: element } } };
        }
        const editor = pane(120);
        const results = pane(30);
        const saved = [];
        function Panes() {
            window.sync = useScrollSync(editor, results, top => saved.push(top));
            return window.sync.synced ? 'synced' : 'independent';
        }
        window.positions = () => ({
            source: editor.current.view.scrollDOM.scrollTop,
            output: results.current.view.scrollDOM.scrollTop,
            saved,
        });
        window.mount(Panes);
    });

    const status = page.locator('#root');
    await expect(status).toHaveText('synced');
    await page.evaluate(() => window.sync.toggleSync(false));
    await expect(status).toHaveText('independent');
    expect(await page.evaluate(() => window.positions())).toEqual({ source: 120, output: 30, saved: [] });

    await page.evaluate(() => window.sync.toggleSync(true));
    await expect(status).toHaveText('synced');
    expect(await page.evaluate(() => window.positions())).toEqual({ source: 120, output: 120, saved: [] });
});
