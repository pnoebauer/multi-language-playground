import { test as base, expect } from '../../e2e/fixtures.js';

export { expect };
export const test = base.extend({
    page: async ({ page, appURL }, provide) => {
        await page.goto(appURL + 'client/__tests__/unit.html');
        await provide(page);
    },
});
