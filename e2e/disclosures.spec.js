import process from 'node:process';
import { test, expect, edit } from './fixtures.js';

const example = `# [Python]
def greet(name):
    print("Hello", name)
    print("Bye", name)
greet("Ada")
greet("Lin")
6 * 7

# [JavaScript]
function greet(name) {
  console.log("Hello", name);
  console.log("Bye", name);
}
greet("Ada");
greet("Lin");
6 * 7;`;

test.use({ viewport: { width: 1260, height: 530 } });

for (const mode of ['Source line', 'Call site']) {
    test('expanded results by ' + mode, async ({ page, appURL }, info) => {
        await page.goto(appURL);
        await edit(page, example);
        await page.getByRole('combobox').selectOption({ label: mode });
        await page.getByRole('button', { name: 'Expand all results' }).click();
        await page.getByRole('heading').click();
        await expect(page.locator('.output-details:visible').filter({ hasText: /Hello|Bye/ })).toHaveCount(4);
        const file = mode === 'Source line' ? 'expanded-source.png' : 'expanded-call.png';
        if (process.platform === 'darwin') await expect(page).toHaveScreenshot(file);
        else await page.screenshot({ path: info.outputPath(file) });
    });
}
