import { test, expect } from './fixtures.js';

for (const endpoint of ['run', 'run/assist', 'run/format']) {
    test(endpoint + ' rejects a foreign origin through Vite', async ({ request, appURL }) => {
        const response = await request.post(new URL(endpoint, appURL).href, {
            headers: { Origin: 'https://example.org' },
            data: { source: '1 + 2', language: 'python' },
        });
        expect(response.status()).toBe(403);
    });
}
