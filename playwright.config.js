import { defineConfig } from '@playwright/test';

export default defineConfig({
    projects: [
        { name: 'browser', testDir: './client', testMatch: '**/__tests__/*.spec.js' },
        { name: 'e2e', testDir: './e2e' },
    ],
    outputDir: './e2e/test-results',
    workers: 1,
    snapshotPathTemplate: '{testDir}/snapshots/{arg}{ext}',
    use: { screenshot: 'only-on-failure' },
});
